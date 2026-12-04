const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {load,write}=require('../scripts/build-cloudflare.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');
const endpoint='https://script.google.com/macros/s/synthetic_cloudflare_feed_1234567890/exec';
const now=()=>new Date().toISOString();
const trip=require('../scripts/export-policy.cjs').projectExport({trips:{example:importTrip(snapshot().example,'example')}}).trips.example;trip.sections.overview.dataFeed={endpoint};
const catalog=()=>({v:1,ok:true,checkedAt:now(),registry:[{key:'example',code:'TEST1',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Tokyo',href:'/'}],pastTrips:[]});
const reply=data=>({v:1,ok:true,contract:1,trip:'example',revision:digest(data),checkedAt:now(),changedAt:now(),data});
function mock({badTrip,badCatalog,changedCatalog,html=false}={}){let catalogs=0;return async url=>{
 const params=new URL(url).searchParams;let body;
 if(params.get('catalog')){catalogs++;body=badCatalog??catalog();if(changedCatalog&&catalogs===2)body.registry[0].name='New name';}
 else body=badTrip??reply(structuredClone(trip));
 return {ok:true,headers:{get:()=>null},text:async()=>html?'<html>Sign in</html>':JSON.stringify(body)};
};}
(async()=>{
 const good=await load(endpoint,{fetchImpl:mock()});assert.equal(good.data.registry.length,1);assert.equal(good.data.trips.example.sections.overview.dataFeed.endpoint,endpoint);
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
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-pages-'));
 try{
  const source=path.join(dir,'asset');fs.writeFileSync(source,'synthetic image');
  const assets=Object.values(trip.images).filter(a=>a.path.startsWith('/')).map(a=>({source,relative:a.path.slice(1)}));
  const output=path.join(dir,'site');
  const receipt=write(good,output,{assets,commit:'1'.repeat(40)});assert.equal(receipt.sourceAuthority,'validated-public-google-feed');
  assert.ok(fs.existsSync(path.join(output,'index.html')));assert.ok(fs.existsSync(path.join(output,'trips.json')));
  assert.equal(fs.existsSync(path.join(output,'scripts')),false);assert.equal(fs.existsSync(path.join(output,'.private')),false);
  const before=fs.readFileSync(path.join(output,'trips.json'),'utf8');
  assert.throws(()=>write(good,path.resolve(__dirname,'..'),{assets}),/Output must/);
  assert.throws(()=>write(good,path.resolve(__dirname,'../..'),{assets}),/Output must/);
  const unowned=path.join(dir,'personal');fs.mkdirSync(unowned);fs.writeFileSync(path.join(unowned,'keep.txt'),'keep');
  assert.throws(()=>write(good,unowned,{assets}),/not owned/);assert.equal(fs.readFileSync(path.join(unowned,'keep.txt'),'utf8'),'keep');
  assert.throws(()=>write(good,output,{assets:[]}),/image is missing/);
  assert.equal(fs.readFileSync(path.join(output,'trips.json'),'utf8'),before,'Invalid build must retain last successful output');
  assert.throws(()=>write(good,output,{assets:[{source,relative:'../secret'}]}),/Unsafe/);
  assert.throws(()=>write(good,output,{assets:[{source,relative:'trips.json'}]}),/Generated/);
  assert.equal(fs.readFileSync(path.join(output,'trips.json'),'utf8'),before);
 }finally{fs.rmSync(dir,{recursive:true});}
 console.log('Cloudflare build: public feed/schema/privacy/identity/freshness validation, changing Registry refusal, isolated assets, and atomic last-good output passed. No deployment.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
