const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {load,write,build,verifyPublication}=require('../scripts/build-cloudflare.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');
const endpoint='https://script.google.com/macros/s/synthetic_cloudflare_feed_1234567890/exec';
const now=()=>new Date().toISOString();
const trip=require('../scripts/export-policy.cjs').projectExport({trips:{example:importTrip(snapshot().example,'example')}}).trips.example;trip.sections.overview.dataFeed={endpoint};
const catalog=()=>({v:1,ok:true,checkedAt:now(),registry:[{key:'example',code:'TEST1',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Tokyo',href:'/'}],pastTrips:[]});
const reply=(data,key='example')=>{const stamp=now();return {v:1,ok:true,contract:1,trip:key,revision:digest(data),checkedAt:stamp,changedAt:stamp,data};};
const blankEntry={key:'blank',code:'BLANK',name:'Blank draft',nameZh:'草稿',flag:'',timezone:'Asia/Singapore',href:'/blank/'};
const workbook=require('../scripts/new-trip-workbook.cjs'),profiles=require('../scripts/registry-users.cjs');
const blankSpec={slug:'blank',code:'BLANK',name:'Blank draft',nameZh:'草稿',start:'2099-01-01',end:'2099-01-05',timezone:'Asia/Singapore',flag:'',participants:['avery']};
const sharedProfiles={Users:[profiles.headers.Users,['avery','Avery','艾维','']],'Profile media':[profiles.headers['Profile media']]};
const retrievedAt=now(),draftInput={trip:'blank',registry:[require('../scripts/registry-sheet.cjs').headers,workbook.registryRow(blankSpec,'synthetic-private-draft-workbook',retrievedAt)],sharedProfiles,sheets:workbook.prepare(blankSpec,sharedProfiles).sheets,retrievedAt};
const blankTrip=require('../scripts/public-draft-trip.cjs').compile(draftInput,{endpoint,allowed:['blank']}).data;
function mock({badTrip,badCatalog,changedCatalog,drafts=false,changedDrafts=false,badDraft,seen=[],html=false}={}){let catalogs=0;return async url=>{
 const params=new URL(url).searchParams;seen.push(params.get('catalog')?'catalog':params.get('trip'));let body;
 if(params.get('catalog')){catalogs++;body=badCatalog??catalog();if(drafts)body.drafts=[{...blankEntry}];if(changedCatalog&&catalogs===2)body.registry[0].name='New name';if(changedDrafts&&catalogs===2)body.drafts[0].name='Changed draft';}
 else body=params.get('trip')==='blank'?(badDraft??reply(structuredClone(blankTrip),'blank')):(badTrip??reply(structuredClone(trip)));
 return {ok:true,headers:{get:()=>null},text:async()=>html?'<html>Sign in</html>':JSON.stringify(body)};
};}
(async()=>{
 const workerConfig=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../wrangler.jsonc'),'utf8'));
 assert.ok(workerConfig.compatibility_flags.includes('nodejs_compat'));
 assert.ok(workerConfig.compatibility_flags.includes('fetch_redirect_error'),'Provider fetches retain redirect rejection in the Worker runtime');
 const good=await load(endpoint,{fetchImpl:mock()});assert.equal(good.data.registry.length,1);assert.equal(good.data.trips.example.sections.overview.dataFeed.endpoint,endpoint);
 // Retry only the documented read-only lock response, with a bounded delay.
 const busy={v:1,ok:false,error:'busy'},response=body=>({ok:true,headers:{get:()=>null},text:async()=>JSON.stringify(body)});
 for(const scope of ['catalog','example']){
  const waits=[],seenBusy=[],normal=mock();let attempts=0;
  const retried=await load(endpoint,{delayImpl:async ms=>waits.push(ms),fetchImpl:async url=>{
   const p=new URL(url).searchParams,key=p.has('catalog')?'catalog':p.get('trip');
   if(key===scope&&attempts++<2){seenBusy.push(url);return response(busy);}
   return normal(url);
  }});
  assert.equal(retried.data.registry.length,1);assert.deepEqual(waits,[2000,4000]);assert.equal(seenBusy[0],seenBusy[1]);
 }
 let busyCalls=0;const exhaustedWaits=[];
 await assert.rejects(load(endpoint,{delayImpl:async ms=>exhaustedWaits.push(ms),fetchImpl:async()=>{busyCalls++;return response(busy);}}),/busy after five attempts/);
 assert.equal(busyCalls,5);assert.deepEqual(exhaustedWaits,[2000,4000,8000,16000]);
 for(const body of [{v:1,ok:false,error:'source_changed'},{v:1,ok:false,error:'validation_blocked'},{...busy,unexpected:true},null]){
  let calls=0;
  await assert.rejects(load(endpoint,{delayImpl:async()=>assert.fail('Invalid responses must not retry'),fetchImpl:async()=>{calls++;return response(body);}}));
  assert.equal(calls,1);
 }
 await assert.rejects(load('https://example.org/feed',{fetchImpl:mock()}),/stable Google/);
 await assert.rejects(load(endpoint,{fetchImpl:mock({html:true})}),/JSON/);
 await assert.rejects(load(endpoint,{fetchImpl:mock({badTrip:{v:1,ok:false,error:'validation_blocked'}})}));
 const broken=reply(structuredClone(trip));broken.revision='0'.repeat(64);
 await assert.rejects(load(endpoint,{fetchImpl:mock({badTrip:broken})}),/digest/);
 const privateTrip=structuredClone(trip);privateTrip.sections.bookings.hotel.confirmationEmail='private@example.invalid';
 await assert.rejects(load(endpoint,{fetchImpl:mock({badTrip:reply(privateTrip)})}));
 for(const field of ['privateUsers','fullSource','workbook']){
  const unknown=structuredClone(trip);unknown[field]=[{email:'private@example.invalid'}];
  await assert.rejects(load(endpoint,{fetchImpl:mock({badTrip:reply(unknown)})}),/Unknown public trip/);
 }
 const mailbox=structuredClone(trip);mailbox.sections.bookings.flights[0].travellers[0].ticket='https://mail.google.com/mail/#all/private';
 await assert.rejects(load(endpoint,{fetchImpl:mock({badTrip:reply(mailbox)})}));
 const stale=reply(structuredClone(trip));stale.checkedAt='2020-01-01T00:00:00Z';
 await assert.rejects(load(endpoint,{fetchImpl:mock({badTrip:stale})}),/stale/);
 await assert.rejects(load(endpoint,{fetchImpl:mock({changedCatalog:true})}),/Registry changed/);
 const seen=[];const withDraft=await load(endpoint,{fetchImpl:mock({drafts:true,seen})});
 assert.deepEqual(seen,['catalog','example','blank','catalog']);
 assert.deepEqual(withDraft.data.registry.map(e=>[e.key,e.href]),[['example','/'],['blank','/blank/']]);
 assert.equal(withDraft.data.trips.blank.days.length,5);assert.ok(withDraft.data.trips.blank.days.every(d=>d.stops.length===0));
 assert.equal(withDraft.data.trips.blank.sections.overview.quiz,undefined);assert.equal(withDraft.data.trips.blank.sections.overview.scheduleEditor,undefined);
 await assert.rejects(load(endpoint,{fetchImpl:mock({drafts:true,changedDrafts:true})}),/Registry changed/);
 await assert.rejects(load(endpoint,{fetchImpl:mock({drafts:true,badDraft:{v:1,ok:false,error:'not_ready'}})}));
 const privateDraft=structuredClone(blankTrip);privateDraft.privateUsers=[{email:'private@example.invalid'}];
 await assert.rejects(load(endpoint,{fetchImpl:mock({drafts:true,badDraft:reply(privateDraft,'blank')})}),/Unknown public trip/);
 const nativeEndpoint='https://travel.example/api/trips/example/runtime';
 const nativeData=JSON.parse(JSON.stringify(trip));nativeData.sections.overview.scheduleEditor={endpoint};
 const nativePacket=()=>({ok:true,v:1,trip:'example',mode:'active',authority:'d1',revision:3,version:'11111111-1111-4111-8111-111111111111',stored:{checksum:'a'.repeat(64),runtimeChecksum:digest(nativeData)},runtime:structuredClone(nativeData),source:{revision:2,version:'22222222-2222-4222-8222-222222222222',publicDigest:'b'.repeat(64)}});
 const nativeRequests=[];
 function nativeFetch(change=()=>{}){const google=mock({drafts:true});return async(url,options={})=>{
  nativeRequests.push([url,options.method??'GET']);
  if(url===nativeEndpoint){const p=nativePacket();change(p);return new Response(JSON.stringify(p),{headers:{'content-type':'application/json'}});}
  assert.notEqual(new URL(url).searchParams.get('trip'),'example','Selected trip must never read Google feed');
  assert.notEqual(options.method,'POST','Selected trip must never call Google getEditor');
  return google(url);
 };}
 const mixed=await load(endpoint,{tripRuntimeAuthorities:{example:nativeEndpoint},fetchImpl:nativeFetch()});
 assert.deepEqual(mixed.data.trips.example,nativeData);assert.deepEqual(mixed.data.trips.blank,withDraft.data.trips.blank);
 assert.equal(mixed.reads[0].authority,'d1-whole-trip');assert.equal(mixed.reads[0].catalog.revision,3);assert.equal(mixed.reads[0].source.revision,2);
 assert.equal(mixed.reads[0].scheduling,'unavailable_pending_d1_writer');assert.equal(mixed.scheduleOptions.trips.example,undefined);
 assert.deepEqual(nativeRequests.map(([url])=>url===nativeEndpoint?'native':new URL(url).searchParams.has('catalog')?'catalog':new URL(url).searchParams.get('trip')),['catalog','native','blank','catalog']);
 for(const change of [p=>p.stored.runtimeChecksum='0'.repeat(64),p=>p.trip='other',p=>{p.runtime.privateUsers=['private'];p.stored.runtimeChecksum=digest(p.runtime);},p=>{p.runtime.sections.bookings.hotel.confirmationEmail='private@example.invalid';p.stored.runtimeChecksum=digest(p.runtime);}])await assert.rejects(load(endpoint,{tripRuntimeAuthorities:{example:nativeEndpoint},fetchImpl:nativeFetch(change)}));
 for(const authorities of [{missing:'https://travel.example/api/trips/missing/runtime'},{example:'https://travel.example/api/trips/other/runtime'},{example:nativeEndpoint+'?x=1'},{example:'http://travel.example/api/trips/example/runtime'},{example:'https://x:y@travel.example/api/trips/example/runtime'},[]])await assert.rejects(load(endpoint,{tripRuntimeAuthorities:authorities,fetchImpl:nativeFetch()}));
 let fallbackCalls=0;await assert.rejects(load(endpoint,{tripRuntimeAuthorities:{example:nativeEndpoint},fetchImpl:async(url,options)=>{if(url===nativeEndpoint)return new Response('unavailable',{status:503});fallbackCalls++;return nativeFetch()(url,options);}}));assert.equal(fallbackCalls,1,'Native failure may read initial catalog but never fallback');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-pages-'));
 try{
  const source=path.join(dir,'asset');fs.writeFileSync(source,'synthetic image');
  const assets=Object.values(trip.images).filter(a=>a.path.startsWith('/')).map(a=>({source,relative:a.path.slice(1)}));
  const output=path.join(dir,'site');
  const receipt=write(good,output,{assets,commit:'1'.repeat(40)});assert.equal(receipt.sourceAuthority,'validated-public-google-feed');
  assert.ok(fs.readFileSync(path.join(output,'index.html'),'utf8').includes('<meta name="app-code-sha" content="'+receipt.codeSha+'">'),'Page update baseline is bound to its exact generated build receipt');
  assert.ok(fs.readFileSync(path.join(output,'_headers'),'utf8').includes('/build-info.json\n  Cache-Control: no-store'),'Update check identity cannot use an ordinary stale cache');
  assert.ok(fs.existsSync(path.join(output,'index.html')));assert.ok(fs.existsSync(path.join(output,'trips.json')));
  assert.throws(()=>write(good,output,{assets,requirePreparedAppRelease:true}),/requires a prepared/,'Production render refuses a missing frozen version');
  assert.throws(()=>write(good,output,{assets,commit:'1'.repeat(40),requirePreparedAppRelease:true,previousAppRelease:receipt.appRelease,appRelease:{...receipt.appRelease,version:'9.0.0'}}),/predecessor bump plan/,'Same-artifact retry cannot substitute a different version');
  const versioned=await build({url:endpoint,output:path.join(dir,'versioned'),assets,commit:'3'.repeat(40),fetchImpl:mock(),requirePreparedAppRelease:true,previousAppRelease:receipt.appRelease});
  assert.equal(versioned.appRelease.version,'1.0.1','Verified predecessor feeds the automatic production preparation hook');
  assert.equal(fs.existsSync(path.join(output,'scripts')),false);assert.equal(fs.existsSync(path.join(output,'.private')),false);
  const before=fs.readFileSync(path.join(output,'trips.json'),'utf8');
  await assert.rejects(build({url:endpoint,output,assets,delayImpl:async()=>{},fetchImpl:async()=>response(busy)}),/busy after five attempts/);
  assert.equal(fs.readFileSync(path.join(output,'trips.json'),'utf8'),before,'Exhausted busy retries preserve the last good output');
  assert.throws(()=>write(good,path.resolve(__dirname,'..'),{assets}),/Output must/);
  assert.throws(()=>write(good,path.resolve(__dirname,'../..'),{assets}),/Output must/);
  const unowned=path.join(dir,'personal');fs.mkdirSync(unowned);fs.writeFileSync(path.join(unowned,'keep.txt'),'keep');
  assert.throws(()=>write(good,unowned,{assets}),/not owned/);assert.equal(fs.readFileSync(path.join(unowned,'keep.txt'),'utf8'),'keep');
  assert.throws(()=>write(good,output,{assets:[]}),/image is missing/);
  assert.equal(fs.readFileSync(path.join(output,'trips.json'),'utf8'),before,'Invalid build must retain last successful output');
  assert.throws(()=>write(good,output,{assets:[{source,relative:'../secret'}]}),/Unsafe/);
  assert.throws(()=>write(good,output,{assets:[{source,relative:'trips.json'}]}),/Generated/);
  assert.equal(fs.readFileSync(path.join(output,'trips.json'),'utf8'),before);
  await assert.rejects(build({url:endpoint,output,assets,fetchImpl:mock({drafts:true,badDraft:{v:1,ok:false,error:'not_ready'}})}));
  assert.equal(fs.readFileSync(path.join(output,'trips.json'),'utf8'),before,'Failed draft feed preserves the last good active-trip output');
  const mixedReceipt=write(mixed,output,{assets,commit:'2'.repeat(40),previousAppRelease:receipt.appRelease});
  assert.equal(receipt.appRelease.version,'1.0.0');assert.equal(mixedReceipt.appRelease.version,'1.0.1','A distinct production artifact defaults to a patch release');
  assert.ok(fs.readFileSync(path.join(output,'index.html'),'utf8').includes('ATLAS · v1.0.1 · made by LIFTNEST'),'Footer uses the frozen receipt version');
  assert.equal(mixedReceipt.sourceAuthority,'validated-public-mixed-trip-authorities');
  assert.deepEqual(mixedReceipt.tripAuthorities,{example:'d1-whole-trip',blank:'google-feed'});
  const live=await verifyPublication({output,url:'https://travel.example/',fetchImpl:async url=>{const relative=new URL(url).pathname.slice(1);return new Response(fs.readFileSync(path.join(output,relative.endsWith('.json')?relative:relative+'index.html')));}});
  assert.equal(live.state,'live_verified');
  const savedInfo=fs.readFileSync(path.join(output,'build-info.json'),'utf8');
  await assert.rejects(build({url:endpoint,output,assets,tripRuntimeAuthorities:{example:nativeEndpoint},fetchImpl:nativeFetch(p=>p.stored.runtimeChecksum='0'.repeat(64))}));
  assert.equal(fs.readFileSync(path.join(output,'build-info.json'),'utf8'),savedInfo,'Native failure retains last mixed build');
  const tampered=JSON.parse(savedInfo);tampered.tripAuthorities.blank='d1-whole-trip';fs.writeFileSync(path.join(output,'build-info.json'),JSON.stringify(tampered));
  await assert.rejects(verifyPublication({output,url:'https://travel.example/',fetchImpl:()=>assert.fail('Invalid local candidate must not request network')}),/authorities differ/);
  fs.writeFileSync(path.join(output,'build-info.json'),savedInfo);
  const draftReceipt=write(withDraft,output,{assets,commit:'1'.repeat(40)});
  assert.deepEqual(draftReceipt.trips,['example','blank']);
  assert.ok(fs.existsSync(path.join(output,'blank/index.html')));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output,'trips.json'),'utf8')).trips.blank,blankTrip);
 }finally{fs.rmSync(dir,{recursive:true});}
 console.log('Cloudflare build: public feed/schema/privacy/identity/freshness validation, changing Registry refusal, isolated assets, and atomic last-good output passed. No deployment.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
