// Static hosting only. Fetch approved public projections; never fetch raw Sheets
// or require Google credentials on the build host. Failed builds retain output.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {validateCatalog}=require('./site-catalog.cjs');
const {endpoint}=require('./service-deployment.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {validatePublic}=require('./workbook-normalized-reader.cjs');
const schema=require('./website-schema.cjs');
const {renderPages}=require('./import-website-data.cjs');
const root=path.resolve(__dirname,'..');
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
 const source={trips:{[key]:reply.data}},publicData=projectExport(source);
 assert.equal(digest(publicData.trips[key]),reply.revision,'Feed contains non-public fields');
 validatePublic(publicData,{includePublicFlightDetails:true});
 schema.sectionKeys(reply.data.sections,key);schema.timelineTiming(reply.data,key);
 schema.bilingualTitles(reply.data,key);schema.dailyTopics(reply.data,key);
 schema.participantImages(reply.data,key,{release:true});schema.bookingRecords(reply.data,key,{release:true});
 return reply.data;
}
async function load(url,{fetchImpl=fetch,timeoutMs=180000,onStage=()=>{},delayImpl=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const base=endpoint(url);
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
 const trips={},reads=[],scheduleOptions={v:1,trips:{}};
 // Existing Google service has a shared lock: keep requests sequential.
 for(const entry of [...first.registry,...(first.drafts??[])]){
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
function write({data,reads,scheduleOptions={v:1,trips:{}}},output,{assets=trackedAssets(),template=fs.readFileSync(path.join(root,'src/index.html'),'utf8'),commit=process.env.CF_PAGES_COMMIT_SHA||process.env.WORKERS_CI_COMMIT_SHA||cp.execFileSync('git',['rev-parse','HEAD'],{cwd:path.dirname(root),encoding:'utf8'}).trim()}={}){
 assert.match(commit??'',/^[a-f0-9]{40}$/,'Expected exact build commit');
 output=path.resolve(output);assert.notEqual(output,path.join(root,'dist'),'Do not replace tracked assets');
 const repo=path.dirname(root),inside=(base,target)=>target===base||target.startsWith(base+path.sep);
 assert.ok(output===path.join(root,'cloudflare-dist')||!inside(repo,output)&&!inside(output,repo),'Output must be the dedicated build directory or outside the repository');
 if(fs.existsSync(output)){
  let prior;try{prior=JSON.parse(fs.readFileSync(path.join(output,'build-info.json'),'utf8'));}catch{}
  assert.ok(prior?.v===1&&prior.sourceAuthority==='validated-public-google-feed','Refusing to replace a directory not owned by this builder');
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
  for(const [file,html]of renderPages(data,template)){
   const relative=path.relative(path.join(root,'dist'),file);assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'Unsafe generated page path');
   const target=path.join(stage,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,html);
  }
  fs.writeFileSync(path.join(stage,'trips.json'),JSON.stringify(data));
  assert.ok(Object.keys(scheduleOptions).sort().join()==='trips,v'&&scheduleOptions.v===1&&scheduleOptions.trips&&Object.keys(scheduleOptions.trips).every(key=>data.trips[key]&&require('../src/schedule-options.js').validate(scheduleOptions.trips[key],data.trips[key],key)),'Invalid scheduling options projection');
  fs.writeFileSync(path.join(stage,'schedule-options.json'),JSON.stringify(scheduleOptions));
  fs.writeFileSync(path.join(stage,'_headers'),'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/trips.json\n  Cache-Control: no-cache\n/schedule-options.json\n  Cache-Control: no-cache\n');
  const files=[];const visit=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())visit(file);else{assert.ok(entry.isFile(),'Non-file static output');assert.ok(fs.statSync(file).size<=25*1024*1024,'Static asset exceeds Pages Free size limit');files.push(file);}}};visit(stage);
  assert.ok(files.length+1<=20000,'Static output exceeds Pages Free file limit');
  for(const trip of Object.values(data.trips))for(const asset of Object.values(trip.images))if(asset.path.startsWith('/')){
   const resolved=path.resolve(stage,'.'+asset.path);assert.ok(resolved.startsWith(stage+path.sep)&&fs.existsSync(resolved)&&fs.statSync(resolved).isFile(),'Referenced local image is missing');
  }
  const receipt={v:1,codeSha:commit,builtAt:new Date().toISOString(),sourceAuthority:'validated-public-google-feed',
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
 const prepared=await load(url,options);options.onStage?.('rendering and validating static files');return write(prepared,output,options);
}
if(require.main===module){
 let stage='checking feed configuration';
 const started=performance.now();let stageStarted=started;
 const finishStage=passed=>{
  const now=performance.now();console.log(JSON.stringify({timing:'cloudflare-stage',stage,passed,elapsedMs:Math.round(now-stageStarted),totalMs:Math.round(now-started)}));stageStarted=now;
 };
 build({onStage:value=>{finishStage(true);stage=value;console.log('Cloudflare build: '+stage);}}).then(r=>{
  finishStage(true);console.log(JSON.stringify({built:true,trips:r.trips,files:r.fileCount,sourceAuthority:r.sourceAuthority,elapsedMs:Math.round(performance.now()-started)}));
 }).catch(error=>{
  finishStage(false);
  const kind=['TimeoutError','AbortError'].includes(error?.name)?error.name:error?.code==='ERR_ASSERTION'?'validation failed':'request or build failed';
  console.error('Cloudflare build blocked while '+stage+' ('+kind+'). Previous deployment is unchanged.');process.exitCode=1;
 });
}
module.exports={load,write,build,validateTrip};
