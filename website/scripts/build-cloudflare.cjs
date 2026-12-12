// Static hosting only. Fetch approved public projections; never fetch raw Sheets
// or require Google credentials on the build host. Failed builds retain output.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {validateCatalog}=require('./site-catalog.cjs');
const {endpoint}=require('./service-deployment.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {validatePublic}=require('./workbook-normalized-reader.cjs');
const schema=require('./website-schema.cjs');
const {renderPages}=require('./import-website-data.cjs');
const {optimizeBrowserPage}=require('./optimize-browser-page.cjs');
const {prepareAppRelease,validateAppRelease,appReleaseFingerprint}=require('./prepare-app-release.cjs');
const root=path.resolve(__dirname,'..');
// The generated header contract is checked before source capture as well as
// written to the artifact. No management response is rewritten or normalized.
function publicationHeaders(){
 return {raw:'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/build-info.json\n  Cache-Control: no-store\n/trips.json\n  Cache-Control: no-cache\n/schedule-options.json\n  Cache-Control: no-cache\n',parsed:{version:2,rules:{
  '/*':{set:{'referrer-policy':'strict-origin-when-cross-origin','x-content-type-options':'nosniff'},unset:[]},
  '/build-info.json':{set:{'cache-control':'no-store'},unset:[]},
  '/trips.json':{set:{'cache-control':'no-cache'},unset:[]},
  '/schedule-options.json':{set:{'cache-control':'no-cache'},unset:[]}
 }}};
}
function preflightAssetHeaders(previousRuntime){
 const result={stage:'asset-runtime-headers',outcome:'invalid_or_missing'};
 try{
  const {isDeepStrictEqual}=require('node:util'),current=publicationHeaders(),legacy=publicationHeaders();
  legacy.raw=legacy.raw.replace('/build-info.json\n  Cache-Control: no-store\n','');delete legacy.parsed.rules['/build-info.json'];
  const assets=previousRuntime?.assets;
  assert.ok(assets&&typeof assets==='object'&&!Array.isArray(assets));
  const prior=[current,legacy].find(candidate=>candidate.raw===assets.raw_headers&&isDeepStrictEqual(candidate.parsed,assets.headers));
  assert.ok(prior,'Unknown raw/parsed asset-header contract');
  result.previousRuntimeSHA256=digest(previousRuntime);
  const expected={...previousRuntime,assets:{...assets,raw_headers:current.raw,headers:current.parsed}};
  result.expectedRuntimeSHA256=digest(expected);
  result.outcome=prior.raw===current.raw?'matches':'generated_headers_changed';
 }catch{}
 return result;
}

const GOOGLE_AUTHORITY='validated-public-google-feed',MIXED_AUTHORITY='validated-public-mixed-trip-authorities';
const builderAuthority=value=>[GOOGLE_AUTHORITY,MIXED_AUTHORITY].includes(value);
function fresh(value,now=Date.now()){
 assert.ok(typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(value)&&Number.isFinite(Date.parse(value))&&Date.parse(value)>=now-15*60000&&Date.parse(value)<=now+60000,'Feed timestamp is stale or invalid');
}
function validateTrip(reply,key,url){
 const allowed=['v','ok','contract','trip','revision','checkedAt','changedAt','data'];
 assert.ok(reply&&Object.keys(reply).every(k=>allowed.includes(k))&&reply.v===1&&reply.ok===true&&reply.contract===1&&reply.trip===key&&reply.data,'Invalid public feed response');
 fresh(reply.checkedAt);assert.ok(typeof reply.changedAt==='string'&&Number.isFinite(Date.parse(reply.changedAt))&&Date.parse(reply.changedAt)<=Date.parse(reply.checkedAt),'Invalid feed change time');
 assert.match(reply.revision??'',/^[a-f0-9]{64}$/);assert.equal(digest(reply.data),reply.revision,'Feed content digest mismatch');
 assert.deepEqual(Object.keys(reply.data).sort(),['days','images','schedules','sections'],'Unknown public trip fields');
 assert.equal(reply.data.sections?.overview?.dataFeed?.endpoint,url,'Trip feed binding changed');
 return validateRuntime(reply.data,key,reply.revision);
}
function validateRuntime(data,key,expectedDigest=digest(data)){
 const source={trips:{[key]:data}},publicData=projectExport(source);
 assert.equal(digest(publicData.trips[key]),expectedDigest,'Feed contains non-public fields');
 validatePublic(publicData,{includePublicFlightDetails:true});
 schema.sectionKeys(data.sections,key);schema.timelineTiming(data,key);
 schema.bilingualTitles(data,key);schema.dailyTopics(data,key);
 schema.participantImages(data,key,{release:true});schema.bookingRecords(data,key,{release:true});
 return data;
}
function runtimeAuthorities(input){
 assert.ok(input&&typeof input==='object'&&!Array.isArray(input)&&[Object.prototype,null].includes(Object.getPrototypeOf(input)),'Invalid trip runtime authorities');
 const result=Object.create(null);
 for(const key of Reflect.ownKeys(input)){
  assert.ok(typeof key==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(key)&&!['constructor','prototype'].includes(key),'Invalid runtime trip');
  const descriptor=Object.getOwnPropertyDescriptor(input,key);assert.ok(descriptor.enumerable&&Object.hasOwn(descriptor,'value')&&typeof descriptor.value==='string','Invalid runtime endpoint');
  const target=new URL(descriptor.value);publicationOrigin(target.origin);
  assert.ok(target.href===descriptor.value&&target.pathname==='/api/trips/'+key+'/runtime'&&!target.search&&!target.hash&&!target.username&&!target.password,'Invalid runtime endpoint');
  result[key]=target.href;
 }
 return Object.freeze(result);
}
function buildSelection(args){
 assert.ok(Array.isArray(args)&&(args.length===0||args.length===1&&args[0]==='--native-china'),'Expected only --native-china for a production build');
 return args.length?{tripRuntimeAuthorities:runtimeAuthorities({china:'https://go.liftnest.workers.dev/api/trips/china/runtime'})}:{};
}

async function load(url,{fetchImpl=fetch,timeoutMs=180000,onStage=()=>{},delayImpl=ms=>new Promise(resolve=>setTimeout(resolve,ms)),tripRuntimeAuthorities={}}={}){
 const authorities=runtimeAuthorities(tripRuntimeAuthorities),base=endpoint(url);
 const request=async params=>{
  const target=new URL(base);for(const [key,value]of Object.entries(params))target.searchParams.set(key,value);
  for(let attempt=0;attempt<5;attempt++){
   const response=await fetchImpl(target.href,{headers:{accept:'application/json'},signal:AbortSignal.timeout(timeoutMs)});
   assert.ok(response.ok,'Public Google feed is unavailable');
   // Cap responses before JSON parsing; errors never include their body or URL.
   assert.ok(!response.headers?.get('content-length')||Number(response.headers.get('content-length'))<=16*1024*1024,'Public feed response too large');
   const body=await response.text();assert.ok(Buffer.byteLength(body)<=16*1024*1024,'Public feed response too large');
   let reply;try{reply=JSON.parse(body);}catch{throw Error('Public Google feed did not return JSON');}
   // The read-only service can be briefly locked by another reader. Retry only
   // its exact busy envelope, never validation/source errors or unknown fields.
   const busy=reply&&Object.keys(reply).sort().join()==='error,ok,v'&&reply.v===1&&reply.ok===false&&reply.error==='busy';
   if(!busy)return reply;
   assert.ok(attempt<4,'Public Google feed remained busy after five attempts');
   await delayImpl(2000*2**attempt);
  }
 };
 onStage('reading public trip catalog');
 const first=validateCatalog(await request({v:'1',catalog:'1'}));fresh(first.checkedAt);
 const entries=[...first.registry,...(first.drafts??[])];
 assert.ok(Object.keys(authorities).every(key=>entries.some(entry=>entry.key===key)),'Runtime authority trip absent from catalog');
 const trips={},reads=[],scheduleOptions={v:1,trips:{}};
 // Existing Google service has a shared lock: keep requests sequential.
 for(const entry of entries){
  if(Object.hasOwn(authorities,entry.key)){
   onStage('reading '+entry.key+' native runtime');
   const target=new URL(authorities[entry.key]);
   const client=require('../src/trip-runtime-client.js')({trip:entry.key,active:true,origin:target.origin,endpoint:target.href,fetchImpl,timeoutMs:Math.min(timeoutMs,60000),validateRuntime:(data,{trip})=>validateRuntime(data,trip)});
   const {packet,data}=await client.load(),checkedAt=new Date().toISOString();
   trips[entry.key]=data;
   reads.push({trip:entry.key,authority:'d1-whole-trip',checkedAt,revision:packet.stored.runtimeChecksum,
    catalog:{revision:packet.revision,version:packet.version,...packet.stored},source:packet.source,
    ...(packet.provenance?{provenance:packet.provenance}:{}),scheduling:'unavailable_pending_d1_writer'});
   // Preserve source editor fields/controls; never fetch options from its archived
   // Google writer or invent a model for a D1 writer that is not implemented.
   continue;
  }
  onStage('reading '+entry.key+' feed');
  const reply=await request({v:'1',trip:entry.key});
  onStage('validating '+entry.key+' feed');
  trips[entry.key]=validateTrip(reply,entry.key,base.href);reads.push({trip:entry.key,checkedAt:reply.checkedAt,revision:reply.revision});
  const editor=trips[entry.key].sections.overview.scheduleEditor;
  if(editor){
   onStage('reading '+entry.key+' scheduling options');
   const response=await fetchImpl(endpoint(editor.endpoint).href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({v:1,action:'getEditor',trip:entry.key}),signal:AbortSignal.timeout(timeoutMs)});
   assert.ok(response.ok,'Read-only scheduling options are unavailable');const body=await response.text();assert.ok(Buffer.byteLength(body)<=4*1024*1024,'Scheduling response too large');
   let model;try{const value=JSON.parse(body);assert.equal(value.v,1);assert.equal(value.ok,true);model=value.result;}catch{throw Error('Invalid read-only scheduling response');}
   scheduleOptions.trips[entry.key]=require('../src/schedule-options.js').project(model,trips[entry.key],entry.key,reply.revision,digest(require('../src/schedule-options.js').identity(trips[entry.key])));
  }
 }
 onStage('rechecking public trip catalog');
 const second=validateCatalog(await request({v:'1',catalog:'1'}));fresh(second.checkedAt);
 const content=c=>({registry:c.registry,pastTrips:c.pastTrips,...(c.drafts?{drafts:c.drafts}:{})});
 assert.equal(digest(content(first)),digest(content(second)),'Public Registry changed during build');
 const sourceVerifiedAt=reads.map(r=>r.checkedAt).sort()[0];
 const data={registry:[...second.registry,...(second.drafts??[])],pastTrips:second.pastTrips,trips,
  updated:sourceVerifiedAt.slice(0,10),sourceVerified:true,sourceVerifiedAt,lastSuccessfulRefreshAt:sourceVerifiedAt,
  sourceDigest:digest({catalog:content(second),reads})};
 checkPrivacy(data,{includePublicFlightDetails:true});return {data,reads,scheduleOptions};
}
function trackedAssets(){
 const repo=path.dirname(root),files=cp.execFileSync('git',['ls-files','-z','--','website/dist'],{cwd:repo,encoding:'utf8'}).split('\0').filter(Boolean);
 return files.map(file=>({source:path.join(repo,file),relative:file.slice('website/dist/'.length)}));
}
function write({data,reads,scheduleOptions={v:1,trips:{}}},output,{appRelease,previousAppRelease=null,releaseBump,requirePreparedAppRelease=false,assets=trackedAssets(),template=fs.readFileSync(path.join(root,'src/index.html'),'utf8'),commit=process.env.CF_PAGES_COMMIT_SHA||process.env.WORKERS_CI_COMMIT_SHA||cp.execFileSync('git',['rev-parse','HEAD'],{cwd:path.dirname(root),encoding:'utf8'}).trim()}={}){
 assert.match(commit??'',/^[a-f0-9]{40}$/,'Expected exact build commit');
 assert.ok(!requirePreparedAppRelease||appRelease,'Production render requires a prepared app release plan');
 const releaseId=appReleaseFingerprint({data,scheduleOptions},commit);
 appRelease=appRelease?validateAppRelease(appRelease):prepareAppRelease({releaseId,previous:previousAppRelease,...(releaseBump?{bump:releaseBump}:{})});
 assert.equal(appRelease.releaseId,releaseId,'Frozen app release differs from prepared artifact');
 if(previousAppRelease)assert.deepEqual(appRelease,prepareAppRelease({releaseId,previous:previousAppRelease,...(releaseBump?{bump:releaseBump}:{})}),'Frozen app release differs from predecessor bump plan');
 output=path.resolve(output);assert.notEqual(output,path.join(root,'dist'),'Do not replace tracked assets');
 const repo=path.dirname(root),inside=(base,target)=>target===base||target.startsWith(base+path.sep);
 assert.ok(output===path.join(root,'cloudflare-dist')||!inside(repo,output)&&!inside(output,repo),'Output must be the dedicated build directory or outside the repository');
 if(fs.existsSync(output)){
  let prior;try{prior=JSON.parse(fs.readFileSync(path.join(output,'build-info.json'),'utf8'));}catch{}
  assert.ok(prior?.v===1&&builderAuthority(prior.sourceAuthority),'Refusing to replace a directory not owned by this builder');
 }
 const parent=path.dirname(output);fs.mkdirSync(parent,{recursive:true});
 const stage=fs.mkdtempSync(path.join(parent,'.cloudflare-stage-'));
 try{
  for(const asset of assets){
   const relative=asset.relative;assert.ok(relative&&!path.isAbsolute(relative)&&!relative.split(/[\\/]/).some(p=>p==='..'||p==='.'||p.startsWith('.')),'Unsafe static asset path');
   assert.ok(!/(?:^|\/)(?:index\.html|trips\.json|_headers|_redirects)$/.test(relative),'Generated content cannot be a source asset');
   assert.ok(fs.lstatSync(asset.source).isFile(),'Asset must be a regular file');
   const target=path.join(stage,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(asset.source,target);
  }
  for(const [file,html]of renderPages(data,template.replace('<!--APP_BUILD_IDENTITY-->',()=>'<meta name="app-code-sha" content="'+commit+'">'),{appReleaseVersion:appRelease.version})){
   const relative=path.relative(path.join(root,'dist'),file);assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'Unsafe generated page path');
   const target=path.join(stage,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,optimizeBrowserPage(html));
  }
  fs.writeFileSync(path.join(stage,'trips.json'),JSON.stringify(data));
  assert.ok(Object.keys(scheduleOptions).sort().join()==='trips,v'&&scheduleOptions.v===1&&scheduleOptions.trips&&Object.keys(scheduleOptions.trips).every(key=>data.trips[key]&&require('../src/schedule-options.js').validate(scheduleOptions.trips[key],data.trips[key],key)),'Invalid scheduling options projection');
  fs.writeFileSync(path.join(stage,'schedule-options.json'),JSON.stringify(scheduleOptions));
  fs.writeFileSync(path.join(stage,'_headers'),publicationHeaders().raw);
  const files=[];const visit=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())visit(file);else{assert.ok(entry.isFile(),'Non-file static output');assert.ok(fs.statSync(file).size<=25*1024*1024,'Static asset exceeds Pages Free size limit');files.push(file);}}};visit(stage);
  assert.ok(files.length+1<=20000,'Static output exceeds Pages Free file limit');
  for(const trip of Object.values(data.trips))for(const asset of Object.values(trip.images))if(asset.path.startsWith('/')){
   const resolved=path.resolve(stage,'.'+asset.path);assert.ok(resolved.startsWith(stage+path.sep)&&fs.existsSync(resolved)&&fs.statSync(resolved).isFile(),'Referenced local image is missing');
  }
  const mixed=reads.some(read=>read.authority==='d1-whole-trip');
  const receipt={v:1,codeSha:commit,appRelease,builtAt:new Date().toISOString(),sourceAuthority:mixed?MIXED_AUTHORITY:GOOGLE_AUTHORITY,
   ...(mixed?{tripAuthorities:Object.fromEntries(reads.map(read=>[read.trip,read.authority??'google-feed']))}:{}),
   sourceVerifiedAt:data.sourceVerifiedAt,sourceDigest:data.sourceDigest,trips:data.registry.map(e=>e.key),reads,
   publicSnapshotDigest:digest(data),scheduleOptionsDigest:digest(scheduleOptions),fileCount:files.length+1,browserVerified:false};
  fs.writeFileSync(path.join(stage,'build-info.json'),JSON.stringify(receipt));
  const previous=output+'.previous-'+process.pid;
  assert.ok(!fs.existsSync(previous),'Previous build swap is unresolved');
  if(fs.existsSync(output))fs.renameSync(output,previous);
  try{fs.renameSync(stage,output);}catch(error){if(fs.existsSync(previous))fs.renameSync(previous,output);throw error;}
  if(fs.existsSync(previous))fs.rmSync(previous,{recursive:true});
  return receipt;
 }finally{if(fs.existsSync(stage))fs.rmSync(stage,{recursive:true});}
}
async function build({url=process.env.EMILIE_FEED_ENDPOINT,output=path.join(root,'cloudflare-dist'),...options}={}){
 if(process.env.EMILIE_APP_RELEASE_FILE&&!options.appRelease)options.appRelease=JSON.parse(fs.readFileSync(process.env.EMILIE_APP_RELEASE_FILE,'utf8'));
 if(process.env.EMILIE_APP_RELEASE_PREVIOUS_FILE&&!Object.hasOwn(options,'previousAppRelease'))options.previousAppRelease=require('./prepare-app-release.cjs').previousRelease(JSON.parse(fs.readFileSync(process.env.EMILIE_APP_RELEASE_PREVIOUS_FILE,'utf8')));
 if(process.env.EMILIE_APP_RELEASE_BUMP&&!options.releaseBump)options.releaseBump=process.env.EMILIE_APP_RELEASE_BUMP;
 assert.ok(!options.requirePreparedAppRelease||options.appRelease||Object.hasOwn(options,'previousAppRelease'),'Production build requires a frozen release plan or verified predecessor receipt');
 const prepared=await load(url,options);options.onStage?.('rendering and validating static files');
 if(options.requirePreparedAppRelease&&!options.appRelease){
  const commit=options.commit||process.env.CF_PAGES_COMMIT_SHA||process.env.WORKERS_CI_COMMIT_SHA||cp.execFileSync('git',['rev-parse','HEAD'],{cwd:path.dirname(root),encoding:'utf8'}).trim();
  options.commit=commit;
  options.appRelease=prepareAppRelease({releaseId:appReleaseFingerprint(prepared,commit),previous:options.previousAppRelease,...(options.releaseBump?{bump:options.releaseBump}:{})});
 }
 return write(prepared,output,options);
}
function publicModelShape(data){
 const object=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
 const allowed=['registry','pastTrips','trips','updated','sourceVerified','sourceVerifiedAt','lastSuccessfulRefreshAt','sourceDigest'];
 assert.ok(object(data)&&Reflect.ownKeys(data).every(key=>{
  const descriptor=Object.getOwnPropertyDescriptor(data,key);
  return typeof key==='string'&&allowed.includes(key)&&descriptor.enumerable&&Object.hasOwn(descriptor,'value')&&descriptor.value!==undefined;
 }),'Invalid public model fields');
 assert.ok(Object.hasOwn(data,'registry')&&Array.isArray(data.registry)&&Object.hasOwn(data,'pastTrips')&&Array.isArray(data.pastTrips)&&Object.hasOwn(data,'trips')&&object(data.trips),'Public model requires registry, pastTrips and trips');
 const ids=entries=>{
  assert.ok(entries.every(entry=>object(entry)&&typeof entry.key==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(entry.key)),'Invalid public model trip identity');
  const keys=entries.map(entry=>entry.key);assert.equal(new Set(keys).size,keys.length,'Duplicate public model trip identity');return keys.sort();
 };
 const tripKeys=Reflect.ownKeys(data.trips);
 assert.ok(tripKeys.every(key=>typeof key==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(key)&&Object.getOwnPropertyDescriptor(data.trips,key).enumerable&&object(data.trips[key])),'Invalid public model trips');
 assert.deepEqual(ids(data.registry),tripKeys.sort(),'Registry must exactly cover public model trips');ids(data.pastTrips);
 return data;
}
// Facts only: changes are reported, never approved or normalized away.
function comparePublicModels(before,after){
 publicModelShape(before);publicModelShape(after);
 const pair=(oldValue,freshValue)=>{const oldDigest=digest(oldValue),freshDigest=digest(freshValue);return{oldDigest,freshDigest,unchanged:oldDigest===freshDigest};};
 const keys=[...new Set([...Object.keys(before.trips),...Object.keys(after.trips)])].sort();
 const trips=keys.map(trip=>{const change=pair(before.trips[trip],after.trips[trip]);return{trip,...change,status:!Object.hasOwn(before.trips,trip)?'added':!Object.hasOwn(after.trips,trip)?'removed':change.unchanged?'unchanged':'changed'};});
 const fields=[...new Set([...Object.keys(before),...Object.keys(after)])].sort().map(field=>({field,...pair(before[field],after[field])}));
 return{v:1,scope:'public-model-comparison',...pair(before,after),registry:{...pair(before.registry,after.registry),oldCount:before.registry.length,freshCount:after.registry.length},
  pastTrips:{...pair(before.pastTrips,after.pastTrips),oldCount:before.pastTrips.length,freshCount:after.pastTrips.length},trips,
  changedTopLevelFields:fields.filter(field=>!field.unchanged).map(field=>field.field),fields,
  addedTrips:trips.filter(trip=>trip.status==='added').map(trip=>trip.trip),removedTrips:trips.filter(trip=>trip.status==='removed').map(trip=>trip.trip),changedTrips:trips.filter(trip=>trip.status==='changed').map(trip=>trip.trip),
  remoteWrites:0,sourceSaveVerified:false,runtimeVerified:false,browserVerified:false};
}
function publicationCandidate(output){
 const directory=path.resolve(output),read=file=>{
  const target=path.join(directory,file);
  assert.ok(fs.lstatSync(target).isFile()&&!fs.lstatSync(target).isSymbolicLink(),'Expected regular candidate file');
  assert.ok(fs.statSync(target).size<=32*1024*1024,'Candidate file too large');
  return fs.readFileSync(target);
 };
 const infoBytes=read('build-info.json'),info=JSON.parse(infoBytes),dataBytes=read('trips.json'),data=JSON.parse(dataBytes),optionsBytes=read('schedule-options.json'),options=JSON.parse(optionsBytes);
 publicModelShape(data);
 assert.ok(info?.v===1&&builderAuthority(info.sourceAuthority),'Expected existing Cloudflare builder receipt');
 assert.match(info.codeSha??'',/^[a-f0-9]{40}$/);
 assert.match(info.sourceDigest??'',/^[a-f0-9]{64}$/);
 assert.equal(info.publicSnapshotDigest,digest(data),'Candidate snapshot differs from build receipt');
 assert.equal(info.scheduleOptionsDigest,digest(options),'Candidate scheduling options differ from build receipt');
 if(info.appRelease){validateAppRelease(info.appRelease);assert.equal(info.appRelease.releaseId,appReleaseFingerprint({data,scheduleOptions:options},info.codeSha),'Candidate release fingerprint differs');}
 assert.equal(info.sourceDigest,data.sourceDigest,'Candidate source identity differs');
 assert.equal(info.sourceVerifiedAt,data.sourceVerifiedAt,'Candidate source observation differs');
 assert.ok(Array.isArray(data.registry)&&data.registry.length>0,'Missing candidate Registry');
 assert.deepEqual(info.trips,data.registry.map(entry=>entry.key),'Candidate trip list differs');
 if(info.sourceAuthority===MIXED_AUTHORITY){
  assert.ok(Array.isArray(info.reads)&&info.reads.length===info.trips.length,'Invalid mixed authority reads');
  const authorities=Object.fromEntries(info.reads.map(read=>[read.trip,read.authority??'google-feed']));
  assert.deepEqual(Object.keys(authorities).sort(),info.trips.slice().sort(),'Invalid mixed authority trip list');
  assert.deepEqual(info.tripAuthorities,authorities,'Candidate trip authorities differ');
  assert.ok(Object.values(authorities).includes('d1-whole-trip')&&Object.values(authorities).every(value=>['d1-whole-trip','google-feed'].includes(value)),'Invalid mixed authority selection');
  for(const read of info.reads)if(read.authority==='d1-whole-trip'){
   assert.equal(read.revision,digest(data.trips[read.trip]),'Native runtime digest differs');
   assert.equal(read.catalog?.runtimeChecksum,read.revision,'Native catalog digest differs');
   assert.equal(read.scheduling,'unavailable_pending_d1_writer','Unexpected native scheduling state');
   assert.ok(!Object.hasOwn(options.trips,read.trip),'Native runtime must not use legacy scheduling options');
  }
 }

 const files=[{path:'/build-info.json',bytes:infoBytes},{path:'/trips.json',bytes:dataBytes},{path:'/schedule-options.json',bytes:optionsBytes}],routes=new Set(['/']);
 for(const entry of data.registry){
  assert.match(entry.href??'',/^\/(?:[a-z0-9-]+\/)?$/,'Invalid candidate route');
  routes.add(entry.href);
 }
 for(const route of routes){const bytes=read(route.slice(1)+'index.html');if(info.appRelease){assert.ok(bytes.includes(Buffer.from('ATLAS · v'+info.appRelease.version+' · made by LIFTNEST')),'Page footer differs from frozen app release');assert.ok(bytes.includes(Buffer.from('<meta name="app-code-sha" content="'+info.codeSha+'">')),'Page code identity differs from frozen app release');}files.push({path:route,bytes});}
 return {info,files};
}
function inspectPreparedBuild(output){
 const {info,files}=publicationCandidate(output),hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 return{v:1,scope:'prepared-build',state:'prepared_build_verified',codeSha:info.codeSha,sourceAuthority:info.sourceAuthority,sourceDigest:info.sourceDigest,publicSnapshotDigest:info.publicSnapshotDigest,scheduleOptionsDigest:info.scheduleOptionsDigest,
  generatedFiles:files.map(file=>({path:file.path,sha256:hash(file.bytes),bytes:file.bytes.length})),
  methods:[],remoteWrites:0,liveVerified:false,sourceSaveVerified:false,runtimeVerified:false,browserVerified:false};
}
function publicationOrigin(value){
 const url=new URL(value);
 assert.ok(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&url.pathname==='/'&&!url.search&&!url.hash,'Expected public HTTPS origin without credentials or parameters');
 return url;
}
// Reconcile an uncertain deployment using public GETs, never by replaying it.
// A matching build-info alone cannot detect stale HTML or a mixed asset tree.
async function verifyPublication({output=path.join(root,'cloudflare-dist'),url,fetchImpl=globalThis.fetch,timeoutMs=15000}={}){
 const origin=publicationOrigin(url),{info,files}=publicationCandidate(output);
 assert.ok(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=60000,'Invalid publication check timeout');
 const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 const result={v:1,scope:'static-publication',startedAt:new Date().toISOString(),origin:origin.origin,
  candidate:{codeSha:info.codeSha,sourceDigest:info.sourceDigest,publicSnapshotDigest:info.publicSnapshotDigest},
  state:'verification_failed',checks:[],methods:['GET'],remoteWrites:0,
  sourceSaveVerified:false,runtimeVerified:false,browserVerified:false};
 // Pin local bytes once. The final receipt read detects a deployment changing
 // during the check; neither a timeout nor a mismatch authorizes another write.
 for(const file of [...files,files[0]]){
  const check={path:file.path,expectedSha256:hash(file.bytes),status:null,outcome:'request_failed'};
  result.checks.push(check);
  try{
   const response=await fetchImpl(new URL(file.path,origin).href,{method:'GET',redirect:'error',cache:'no-store',headers:{accept:file.path.endsWith('.json')?'application/json':'text/html','Cache-Control':'no-cache'},signal:AbortSignal.timeout(timeoutMs)});
   check.status=response.status;
   if(!response.ok){check.outcome='http_error';break;}
   const length=response.headers?.get('content-length');
   if(length&&(!/^\d+$/.test(length)||Number(length)>32*1024*1024)){check.outcome='response_too_large';break;}
   const chunks=[];let size=0;
   for await(const chunk of response.body){size+=chunk.length;if(size>32*1024*1024){await response.body.cancel?.().catch(()=>{});throw Error('Response too large');}chunks.push(Buffer.from(chunk));}
   const bytes=Buffer.concat(chunks);check.actualSha256=hash(bytes);
   if(check.actualSha256!==check.expectedSha256){
    check.outcome='content_mismatch';
    if(result.checks.length===1){
     try{const actual=JSON.parse(bytes);if(/^[a-f0-9]{40}$/.test(actual?.codeSha)&&/^[a-f0-9]{64}$/.test(actual?.sourceDigest)){
      result.observed={codeSha:actual.codeSha,sourceDigest:actual.sourceDigest};
      if(actual.codeSha!==info.codeSha||actual.sourceDigest!==info.sourceDigest)result.state='different_release';
     }}catch{}
    }
    break;
   }
   check.outcome='matches';
  }catch{break;}
 }
 if(result.checks.length===files.length+1&&result.checks.every(check=>check.outcome==='matches'))result.state='live_verified';
 result.checkedAt=new Date().toISOString();
 result.nextAction=result.state==='live_verified'?'no_static_redeploy_needed':result.state==='different_release'?'owner_review_live_release':'inspect_before_retry';
 return result;
}
function receiptTarget(value){
 const file=path.resolve(value),parent=path.dirname(file);
 assert.ok(!fs.existsSync(file),'Receipt already exists; retain original evidence');
 assert.ok(fs.realpathSync(parent)===parent&&(fs.statSync(parent).mode&0o077)===0,'Receipt parent must be an existing private directory');
 for(let dir=parent;;dir=path.dirname(dir)){
  assert.ok(!fs.existsSync(path.join(dir,'.git')),'Keep publication receipts outside Git');
  if(path.dirname(dir)===dir)break;
 }
 return file;
}
function preflightToolchain({directory=path.join(root,'release-toolchain'),run=cp.spawnSync,nodeVersion=process.versions.node,timeoutMs=10000}={}){
 const result={v:1,scope:'local-release-toolchain',checkedAt:new Date().toISOString(),state:'blocked',checks:[],remoteWrites:0,releaseCertified:false};
 let stage='node';
 try{
  assert.match(nodeVersion,/^24\./,'Node24 required');
  assert.ok(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000);
  result.nodeVersion=nodeVersion;result.checks.push({stage,outcome:'matches'});
  stage='pinned-packages';
  directory=fs.realpathSync(directory);
  const read=file=>JSON.parse(fs.readFileSync(path.join(directory,file),'utf8'));
  const spec=read('package.json'),lockBytes=fs.readFileSync(path.join(directory,'package-lock.json')),lock=JSON.parse(lockBytes);
  assert.deepEqual(spec,JSON.parse(fs.readFileSync(path.join(root,'release-toolchain/package.json'),'utf8')),'Toolchain spec differs from reviewed repository');
  assert.ok(lockBytes.equals(fs.readFileSync(path.join(root,'release-toolchain/package-lock.json'))),'Toolchain lock differs from reviewed repository');
  assert.equal(lock.lockfileVersion,3);assert.deepEqual(lock.packages[''].devDependencies,spec.devDependencies);
  for(const name of ['wrangler','esbuild']){
   assert.match(spec.devDependencies[name],/^\d+\.\d+\.\d+$/);
   assert.equal(lock.packages['node_modules/'+name].version,spec.devDependencies[name]);
   assert.equal(read('node_modules/'+name+'/package.json').version,spec.devDependencies[name]);
  }
  const wrangler=read('node_modules/wrangler/package.json');
  assert.equal(wrangler.dependencies.esbuild,spec.devDependencies.esbuild);
  assert.equal(wrangler.main,'wrangler-dist/cli.js','Unexpected Wrangler entry');
  const cli=path.join(directory,'node_modules/wrangler',wrangler.main);assert.ok(fs.lstatSync(cli).isFile());
  const {createRequire}=require('node:module'),resolver=createRequire(path.join(directory,'package.json'));
  // Probe the dependency actually resolved by Wrangler's CLI, including its
  // own nested node_modules lookup. A stale nested install must not pass.
  const modulePath=createRequire(cli).resolve('esbuild');
  assert.equal(fs.realpathSync(modulePath),fs.realpathSync(resolver.resolve('esbuild')),'Wrangler uses an unexpected nested bundler');
  const binary=createRequire(modulePath).resolve('@esbuild/'+process.platform+'-'+process.arch+'/'+(process.platform==='win32'?'esbuild.exe':'bin/esbuild'));
  for(const file of [modulePath,binary])assert.ok(fs.realpathSync(file).startsWith(directory+path.sep+'node_modules'+path.sep),'Installed tool must belong to pinned directory');
  result.versions={wrangler:spec.devDependencies.wrangler,esbuild:spec.devDependencies.esbuild};
  result.lockDigest=crypto.createHash('sha256').update(lockBytes).digest('hex');
  result.binaryDigest=crypto.createHash('sha256').update(fs.readFileSync(binary)).digest('hex');
  result.checks.push({stage,outcome:'matches'});
  // No credentials or inherited ESBUILD_BINARY_PATH reach this local-only probe.
  const env=Object.fromEntries(['PATH','TMPDIR','TEMP','TMP','SYSTEMROOT','WINDIR'].filter(key=>process.env[key]!==undefined).map(key=>[key,process.env[key]]));
  env.ESBUILD_BINARY_PATH=binary;
  const options={cwd:directory,env,encoding:'utf8',timeout:timeoutMs,maxBuffer:65536,stdio:['pipe','pipe','pipe']};
  const checkRun=(command,args)=>{
   const probe=run(command,args,options);
   if(probe.error||probe.signal||probe.status!==0){
    const failure={stage,outcome:probe.error?.code==='ETIMEDOUT'?'timed_out':probe.signal?'process_killed':'process_failed'};
    if(['SIGKILL','SIGTERM','SIGABRT'].includes(probe.signal))failure.signal=probe.signal;
    result.checks.push(failure);return null;
   }
   return String(probe.stdout??'').trim();
  };
  stage='native-bundler-version';
  const version=checkRun(binary,['--version']);if(version===null)return result;
  assert.equal(version,spec.devDependencies.esbuild);result.checks.push({stage,outcome:'matches'});
  stage='native-bundler-compile';
  const source='const e=require(process.argv[1]);const r=e.buildSync({stdin:{contents:"export const ready = true;",sourcefile:"preflight.mjs"},bundle:true,format:"esm",platform:"browser",write:false,logLevel:"silent"});if(e.version!==process.argv[2]||r.outputFiles.length!==1||!r.outputFiles[0].contents.length)process.exit(1);process.stdout.write("compiled");';
  const compiled=checkRun(process.execPath,['-e',source,modulePath,spec.devDependencies.esbuild]);if(compiled===null)return result;
  assert.equal(compiled,'compiled');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(binary)).digest('hex'),result.binaryDigest);
  result.checks.push({stage,outcome:'matches'});result.state='ready';
 }catch{result.checks.push({stage,outcome:'invalid_or_missing'});}
 return result;
}
// Small fixed local journeys that caught the last release's integration
// failures. This is an early check, never a replacement for exact-candidate CI.
function preflightRelease({previousRuntime,directory,run=cp.spawnSync,nodeVersion=process.versions.node,timeoutMs=10000}={}){
 const started=performance.now(),result={v:1,scope:'local-release-prechecks',checkedAt:new Date().toISOString(),state:'blocked',checks:[],remoteWrites:0,releaseCertified:false};
 const finish=()=>({...result,elapsedMs:Math.round(performance.now()-started)});
 const tools=preflightToolchain({directory,run,nodeVersion,timeoutMs});result.toolchain=tools;
 if(tools.state!=='ready')return finish();
 const headers=preflightAssetHeaders(previousRuntime);result.checks.push(headers);
 if(headers.outcome!=='matches')return finish();
 const checks=[['repository-docs',path.join(root,'../scripts/check-repository-docs.cjs')],['result-poll',path.join(root,'tests/test-app-result-poll.cjs')],['native-selection',path.join(root,'tests/test-cloudflare-native-selection.cjs')],['static-publication',path.join(root,'tests/test-cloudflare-publication.cjs')]];
 const env=Object.fromEntries(['PATH','TMPDIR','TEMP','TMP','SYSTEMROOT','WINDIR'].filter(key=>process.env[key]!==undefined).map(key=>[key,process.env[key]]));
 for(const [stage,file]of checks){
  const start=performance.now();let probe;
  try{probe=run(process.execPath,[file],{cwd:path.dirname(root),env,encoding:'utf8',timeout:timeoutMs,maxBuffer:65536,stdio:['ignore','pipe','pipe']});}catch{probe={status:1};}
  const outcome=probe.error?.code==='ETIMEDOUT'?'timed_out':probe.signal?'process_killed':probe.error||probe.status!==0?'process_failed':'matches';
  result.checks.push({stage,outcome,elapsedMs:Math.round(performance.now()-start)});
  if(outcome!=='matches')return finish();
 }
 result.state='ready';return finish();
}
if(require.main===module){
 if(process.argv.length>2&&process.argv[2]!=='--native-china'){
  (async()=>{
   const args=process.argv.slice(2),values={};
   const releasePreflight=args[0]==='--preflight-release',preflight=releasePreflight||args[0]==='--preflight';if(preflight)args.shift();
   assert.ok(args.length%2===0,'Expected --verify-live <origin> --output <candidate> [--receipt <private-file>]');
   for(let i=0;i<args.length;i+=2){assert.ok((preflight?['--receipt','--toolchain-dir',...(releasePreflight?['--previous-version']:[])]:['--verify-live','--output','--receipt']).includes(args[i])&&!Object.hasOwn(values,args[i]),'Unknown or duplicate publication argument');values[args[i]]=args[i+1];}
   assert.ok(preflight||values['--verify-live']&&values['--output'],'Expected live origin and exact prepared output');
   const receipt=values['--receipt']?receiptTarget(values['--receipt']):null;
   let previousRuntime;
   if(releasePreflight){
    assert.ok(values['--previous-version'],'Verified predecessor version receipt required');
    const previous=JSON.parse(fs.readFileSync(values['--previous-version'],'utf8'));
    assert.ok(previous?.success===true&&previous.result?.resources?.script_runtime,'Expected existing management version GET receipt');previousRuntime=previous.result.resources.script_runtime;
   }
   const toolOptions={...(values['--toolchain-dir']?{directory:values['--toolchain-dir']}:{})};
   const result=releasePreflight?preflightRelease({...toolOptions,previousRuntime}):preflight?preflightToolchain(toolOptions):await verifyPublication({url:values['--verify-live'],output:values['--output']});
   if(receipt)fs.writeFileSync(receipt,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
   console.log(JSON.stringify(result));if(result.state!==(preflight?'ready':'live_verified'))process.exitCode=1;
  })().catch(()=>{console.error('Release check did not complete. Check arguments, candidate files and private receipt destination. No remote writes performed.');process.exitCode=1;});
 }else{
 let stage='checking app release preparation';
 const started=performance.now();let stageStarted=started;
 const finishStage=passed=>{
  const now=performance.now();console.log(JSON.stringify({timing:'cloudflare-stage',stage,passed,elapsedMs:Math.round(now-stageStarted),totalMs:Math.round(now-started)}));stageStarted=now;
 };
 Promise.resolve().then(()=>build({...buildSelection(process.argv.slice(2)),requirePreparedAppRelease:true,onStage:value=>{finishStage(true);stage=value;console.log('Cloudflare build: '+stage);}})).then(r=>{
  finishStage(true);console.log(JSON.stringify({built:true,trips:r.trips,files:r.fileCount,sourceAuthority:r.sourceAuthority,elapsedMs:Math.round(performance.now()-started)}));
 }).catch(error=>{
  finishStage(false);
  const kind=['TimeoutError','AbortError'].includes(error?.name)?error.name:error?.code==='ERR_ASSERTION'?'validation failed':'request or build failed';
  console.error('Cloudflare build blocked while '+stage+' ('+kind+'). Previous deployment is unchanged.');process.exitCode=1;
 });
 }
}
module.exports={load,write,build,buildSelection,validateTrip,inspectPreparedBuild,comparePublicModels,verifyPublication,preflightToolchain,preflightRelease,preflightAssetHeaders};
