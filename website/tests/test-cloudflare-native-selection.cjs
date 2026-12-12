const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {build,buildSelection}=require('../scripts/build-cloudflare.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');
const endpoint='https://script.google.com/macros/s/synthetic_native_selection_1234567890/exec';
const runtime='https://go.liftnest.workers.dev/api/trips/china/runtime';
const publicTrip=require('../scripts/export-policy.cjs').projectExport({trips:{example:importTrip(snapshot().example,'example')}}).trips.example;
publicTrip.sections.overview.dataFeed={endpoint};
const china=JSON.parse(JSON.stringify(publicTrip));china.sections.overview.scheduleEditor={endpoint};
const entry=key=>({key,code:key==='china'?'CNTEST':'JPTEST',name:key,nameZh:'示例',flag:'',timezone:'Asia/Shanghai',href:key==='japan'?'/':'/china/'});
const packet=()=>({ok:true,v:1,trip:'china',mode:'active',authority:'d1',revision:3,version:'11111111-1111-4111-8111-111111111111',stored:{checksum:'a'.repeat(64),runtimeChecksum:digest(china)},runtime:china,source:{revision:2,version:'22222222-2222-4222-8222-222222222222',publicDigest:'b'.repeat(64)}});
function source({fail=false,corrupt=false}={}){
 const calls=[];
 return {calls,fetchImpl:async(url,options={})=>{
  calls.push(url===runtime?'china-native':new URL(url).searchParams.has('catalog')?'catalog':new URL(url).searchParams.get('trip'));
  assert.notEqual(options.method,'POST','No archived China getEditor');
  if(url===runtime){
   if(fail)return new Response('unavailable',{status:503});
   const value=packet();if(corrupt)value.stored.runtimeChecksum='0'.repeat(64);
   return new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});
  }
  const params=new URL(url).searchParams,now=new Date().toISOString();
  assert.notEqual(params.get('trip'),'china','Never read archived China Google content');
  return new Response(JSON.stringify(params.has('catalog')?{v:1,ok:true,checkedAt:now,registry:[entry('japan'),entry('china')],pastTrips:[]}:
   {v:1,ok:true,contract:1,trip:'japan',revision:digest(publicTrip),checkedAt:now,changedAt:now,data:publicTrip}));
 }};
}
(async()=>{
 assert.deepEqual(buildSelection([]),{});
 const selected=buildSelection(['--native-china']);
 assert.deepEqual({...selected.tripRuntimeAuthorities},{china:runtime});
 assert.equal(Object.isFrozen(selected.tripRuntimeAuthorities),true);
 for(const args of [['--native-china','https://other.invalid'],['--native-china','--native-china'],['--native-china=other'],['--unknown'],null])assert.throws(()=>buildSelection(args));
 const wrangler=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../wrangler.jsonc'),'utf8'));
 assert.ok(wrangler.build.command.endsWith('node website/scripts/build-cloudflare.cjs --native-china'),'Ordinary production builds must select native China');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-native-selection-'));
 try{
  const image=path.join(directory,'image');fs.writeFileSync(image,'synthetic image');
  const assets=Object.values(china.images).filter(a=>a.path.startsWith('/')).map(a=>({source:image,relative:a.path.slice(1)}));
  const output=path.join(directory,'site'),good=source();
  const receipt=await build({...selected,url:endpoint,output,assets,commit:'1'.repeat(40),fetchImpl:good.fetchImpl});
  assert.deepEqual(good.calls,['catalog','japan','china-native','catalog']);
  assert.deepEqual(receipt.tripAuthorities,{japan:'google-feed',china:'d1-whole-trip'});
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output,'trips.json'))).trips.china,china);
  assert.equal(JSON.parse(fs.readFileSync(path.join(output,'schedule-options.json'))).trips.china,undefined);
  const previous=fs.readFileSync(path.join(output,'trips.json'));
  for(const failure of [{fail:true},{corrupt:true}]){
   const bad=source(failure);await assert.rejects(build({...selected,url:endpoint,output,assets,fetchImpl:bad.fetchImpl}));
   assert.deepEqual(bad.calls,['catalog','japan','china-native']);
   assert.deepEqual(fs.readFileSync(path.join(output,'trips.json')),previous,'Unavailable or corrupt native runtime preserves last successful build');
  }
  const invalid=cp.spawnSync(process.execPath,[path.resolve(__dirname,'../scripts/build-cloudflare.cjs'),'--native-china','--verify-live','https://other.invalid'],{encoding:'utf8',env:{...process.env,EMILIE_FEED_ENDPOINT:'invalid'}});
  assert.equal(invalid.status,1);assert.match(invalid.stderr,/checking app release preparation/);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
 console.log('Production native China selection: fixed CLI/hosting route, unchanged Japan feed, no China Google/editor fallback, strict checksum validation and retained output pass. No remote writes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
