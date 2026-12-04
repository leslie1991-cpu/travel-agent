const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {load,write,build}=require('../scripts/build-cloudflare.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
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
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-pages-'));
 try{
  const source=path.join(dir,'asset');fs.writeFileSync(source,'synthetic image');
  const assets=Object.values(trip.images).filter(a=>a.path.startsWith('/')).map(a=>({source,relative:a.path.slice(1)}));
  const output=path.join(dir,'site');
  const receipt=write(good,output,{assets,commit:'1'.repeat(40)});assert.equal(receipt.sourceAuthority,'validated-public-google-feed');
  assert.ok(fs.existsSync(path.join(output,'index.html')));assert.ok(fs.existsSync(path.join(output,'trips.json')));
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
  const draftReceipt=write(withDraft,output,{assets,commit:'1'.repeat(40)});
  assert.deepEqual(draftReceipt.trips,['example','blank']);
  assert.ok(fs.existsSync(path.join(output,'blank/index.html')));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output,'trips.json'),'utf8')).trips.blank,blankTrip);
 }finally{fs.rmSync(dir,{recursive:true});}
 console.log('Cloudflare build: public feed/schema/privacy/identity/freshness validation, changing Registry refusal, isolated assets, and atomic last-good output passed. No deployment.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
