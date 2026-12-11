const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {load,write,inspectPreparedBuild,comparePublicModels,verifyPublication}=require('../scripts/build-cloudflare.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');
const endpoint='https://script.google.com/macros/s/synthetic_publication_feed_1234567890/exec';
const trip=require('../scripts/export-policy.cjs').projectExport({trips:{example:importTrip(snapshot().example,'example')}}).trips.example;
trip.sections.overview.dataFeed={endpoint};
const origin='https://publication.example.invalid';
const script=path.resolve(__dirname,'../scripts/build-cloudflare.cjs');
(async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-publication-'));
 try{
  const now=new Date().toISOString(),entry={key:'example',code:'TEST1',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Tokyo',href:'/'};
  const prepared=await load(endpoint,{fetchImpl:async url=>new Response(JSON.stringify(new URL(url).searchParams.has('catalog')?
   {v:1,ok:true,checkedAt:now,registry:[entry,{...entry,key:'second',code:'TEST2',href:'/second/'}],pastTrips:[]}:
   {v:1,ok:true,contract:1,trip:new URL(url).searchParams.get('trip'),revision:digest(trip),checkedAt:now,changedAt:now,data:trip}))});
  const image=path.join(directory,'image');fs.writeFileSync(image,'synthetic image');
  const assets=Object.values(trip.images).filter(a=>a.path.startsWith('/')).map(a=>({source:image,relative:a.path.slice(1)}));
  const output=path.join(directory,'site');write(prepared,output,{assets,commit:'1'.repeat(40)});
  assert.equal(typeof inspectPreparedBuild,'function');assert.equal(typeof comparePublicModels,'function');
  const oldFetch=globalThis.fetch;globalThis.fetch=()=>assert.fail('Offline inspection/comparison must not request network');
  try{
   const inspected=inspectPreparedBuild(output);
   assert.equal(inspected.state,'prepared_build_verified');assert.equal(inspected.codeSha,'1'.repeat(40));
   assert.equal(inspected.liveVerified,false);assert.equal(inspected.sourceSaveVerified,false);assert.equal(inspected.runtimeVerified,false);assert.equal(inspected.browserVerified,false);assert.equal(inspected.remoteWrites,0);assert.deepEqual(inspected.methods,[]);
   assert.deepEqual(inspected.generatedFiles.map(file=>file.path),['/build-info.json','/trips.json','/schedule-options.json','/','/second/']);
   assert.ok(inspected.generatedFiles.every(file=>/^[a-f0-9]{64}$/.test(file.sha256)&&file.bytes>0&&!Object.hasOwn(file,'body')));
   assert.doesNotMatch(JSON.stringify(inspected),/synthetic_publication_feed|TEST01|<html/i);
   const before=JSON.parse(fs.readFileSync(path.join(output,'trips.json'))),clone=value=>structuredClone(value),same=comparePublicModels(before,clone(before));
   assert.equal(same.unchanged,true);assert.equal(same.oldDigest,digest(before));assert.deepEqual(same.changedTopLevelFields,[]);assert.deepEqual(same.changedTrips,[]);assert.equal(same.pastTrips.oldCount,0);
   const changed=clone(before);changed.trips.example.days[0].title='PRIVATE-MODEL-SENTINEL';
   const difference=comparePublicModels(before,changed);assert.equal(difference.unchanged,false);assert.deepEqual(difference.changedTrips,['example']);assert.deepEqual(difference.changedTopLevelFields,['trips']);assert.equal(difference.registry.unchanged,true);assert.equal(difference.pastTrips.unchanged,true);assert.doesNotMatch(JSON.stringify(difference),/PRIVATE-MODEL-SENTINEL/);
   const metadata=clone(before);metadata.updated='different-observation';const metadataChange=comparePublicModels(before,metadata);assert.equal(metadataChange.unchanged,false);assert.deepEqual(metadataChange.changedTrips,[]);assert.deepEqual(metadataChange.changedTopLevelFields,['updated']);
   const removed=clone(before);delete removed.trips.second;assert.throws(()=>comparePublicModels(before,removed),/exactly cover/);removed.registry=removed.registry.filter(entry=>entry.key!=='second');const removal=comparePublicModels(before,removed);assert.deepEqual(removal.removedTrips,['second']);assert.equal(removal.unchanged,false);
   const added=clone(before);added.registry.push({...entry,key:'third'});added.trips.third=clone(added.trips.example);assert.deepEqual(comparePublicModels(before,added).addedTrips,['third']);
   const archived=clone(before);archived.pastTrips=[{key:'previous',name:'PRIVATE-ARCHIVE-SENTINEL'}];const archiveChange=comparePublicModels(before,archived);assert.equal(archiveChange.pastTrips.unchanged,false);assert.equal(archiveChange.pastTrips.freshCount,1);assert.deepEqual(archiveChange.changedTopLevelFields,['pastTrips']);assert.doesNotMatch(JSON.stringify(archiveChange),/PRIVATE-ARCHIVE-SENTINEL/);
   for(const mutate of [value=>{delete value.pastTrips;},value=>{delete value.registry;},value=>{delete value.trips;},value=>{value.pastTrips={};},value=>{value.registry=null;},value=>{value.trips=[];},value=>{delete value.pastTrips;value.archives=[];},value=>{value.registry.push(clone(value.registry[0]));},value=>{value.pastTrips=[{key:'old'},{key:'old'}];},value=>{value.trips.example=[];},value=>{value.unexpected='PRIVATE-FIELD-SENTINEL';}]){const invalid=clone(before);mutate(invalid);assert.throws(()=>comparePublicModels(before,invalid));}
   assert.throws(()=>comparePublicModels(null,before));assert.throws(()=>inspectPreparedBuild(path.join(directory,'missing')));
  }finally{globalThis.fetch=oldFetch;}
  const files=new Map(['/build-info.json','/trips.json','/schedule-options.json','/','/second/'].map(route=>[route,fs.readFileSync(path.join(output,route.endsWith('/')?route.slice(1)+'index.html':route.slice(1)))]));
  function server(change=()=>{}){
   const calls=[];
   const fetchImpl=async(url,options)=>{
    const route=new URL(url).pathname;calls.push({url,options,route});
    assert.equal(new URL(url).origin,origin);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
    assert.deepEqual(Object.keys(options.headers).sort(),['Cache-Control','accept']);
    return change(route,calls.length)??new Response(files.get(route));
   };
   return {calls,fetchImpl};
  }
  const good=server(),verified=await verifyPublication({url:origin,output,fetchImpl:good.fetchImpl});
  assert.equal(verified.state,'live_verified');assert.equal(verified.nextAction,'no_static_redeploy_needed');
  assert.equal(verified.remoteWrites,0);assert.equal(verified.sourceSaveVerified,false);assert.equal(verified.runtimeVerified,false);assert.equal(verified.browserVerified,false);
  assert.deepEqual(good.calls.map(c=>c.route),['/build-info.json','/trips.json','/schedule-options.json','/','/second/','/build-info.json']);
  // A dropped deployment ACK needs only GET reconciliation, even on repetition.
  assert.equal((await verifyPublication({url:origin,output,fetchImpl:server().fetchImpl})).state,'live_verified');
  const before=fs.readFileSync(path.join(output,'build-info.json'));
  const other=JSON.parse(before);other.codeSha='2'.repeat(40);
  const old=server(route=>route==='/build-info.json'?new Response(JSON.stringify(other)):undefined);
  const stale=await verifyPublication({url:origin,output,fetchImpl:old.fetchImpl});
  assert.equal(stale.state,'different_release');assert.equal(stale.nextAction,'owner_review_live_release');assert.equal(old.calls.length,1);
  // Same code can still have different source: never call it the chosen release.
  const otherSource=JSON.parse(before);otherSource.sourceDigest='3'.repeat(64);
  assert.equal((await verifyPublication({url:origin,output,fetchImpl:server(()=>new Response(JSON.stringify(otherSource))).fetchImpl})).state,'different_release');
  for(const route of ['/trips.json','/schedule-options.json','/','/second/']){
   const mixed=await verifyPublication({url:origin,output,fetchImpl:server(p=>p===route?new Response('stale content'):undefined).fetchImpl});
   assert.equal(mixed.state,'verification_failed');assert.equal(mixed.checks.at(-1).path,route);assert.equal(mixed.checks.at(-1).outcome,'content_mismatch');
  }
  const changed=await verifyPublication({url:origin,output,fetchImpl:server((route,n)=>route==='/build-info.json'&&n>1?new Response(JSON.stringify(other)):undefined).fetchImpl});
  assert.equal(changed.state,'verification_failed','Deployment change during check is not a verified mixed release');
  for(const response of [()=>new Response('login',{status:403}),()=>new Response('redirect',{status:302}),()=>new Response('<html>sign in</html>'),()=>new Response('large',{headers:{'content-length':String(33*1024*1024)}}),()=>{throw Error('private transport error secret');}]){
   const failed=await verifyPublication({url:origin,output,fetchImpl:server(response).fetchImpl});
   assert.equal(failed.state,'verification_failed');assert.equal(failed.checks.length,1);assert.ok(!JSON.stringify(failed).includes('secret'));
  }
  const oversized=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(33*1024*1024));controller.close();}});
  assert.equal((await verifyPublication({url:origin,output,fetchImpl:server(()=>new Response(oversized)).fetchImpl})).state,'verification_failed');
  for(const url of ['http://publication.example.invalid','https://user:pass@publication.example.invalid','https://publication.example.invalid/?token=secret','https://publication.example.invalid/china/']){
   await assert.rejects(verifyPublication({url,output,fetchImpl:()=>assert.fail('Invalid target must not send requests')}),/HTTPS origin/);
  }
  const tripsFile=path.join(output,'trips.json'),originalTrips=fs.readFileSync(tripsFile);fs.writeFileSync(tripsFile,JSON.stringify({...prepared.data,updated:'2099-01-01'}));
  assert.throws(()=>inspectPreparedBuild(output),/snapshot differs/);
  await assert.rejects(verifyPublication({url:origin,output,fetchImpl:()=>assert.fail('Tampered candidate must block before GET')}),/snapshot differs/);
  fs.writeFileSync(tripsFile,originalTrips);
  // A self-consistent receipt cannot hide the wrong archive key. Both offline
  // and live verification share the strict prepared-model gate before requests.
  const infoFile=path.join(output,'build-info.json'),infoBefore=fs.readFileSync(infoFile),missingArchive=JSON.parse(originalTrips);delete missingArchive.pastTrips;
  fs.writeFileSync(tripsFile,JSON.stringify(missingArchive));fs.writeFileSync(infoFile,JSON.stringify({...JSON.parse(infoBefore),publicSnapshotDigest:digest(missingArchive)}));
  try{assert.throws(()=>inspectPreparedBuild(output),/pastTrips/);await assert.rejects(verifyPublication({url:origin,output,fetchImpl:()=>assert.fail('Missing archive must block before GET')}),/pastTrips/);}finally{fs.writeFileSync(tripsFile,originalTrips);fs.writeFileSync(infoFile,infoBefore);}
  const localReceipt=path.join(output,'build-info.json');fs.renameSync(localReceipt,localReceipt+'.original');fs.symlinkSync(localReceipt+'.original',localReceipt);
  await assert.rejects(verifyPublication({url:origin,output,fetchImpl:()=>assert.fail('Symlink candidate must block before GET')}),/regular/);
  fs.unlinkSync(localReceipt);fs.renameSync(localReceipt+'.original',localReceipt);
  assert.deepEqual(fs.readFileSync(localReceipt),before,'Verification never rewrites the candidate');
  // CLI argument/evidence errors must fail before network and retain originals.
  const receipt=path.join(directory,'receipt.json');fs.writeFileSync(receipt,'original',{mode:0o600});
  for(const args of [['--verify-live',origin,'--output',output,'--receipt',receipt],['--verify-live',origin,'--output',output,'--receipt',path.join(path.dirname(__dirname),'.private-receipt.json')],['--force','yes'],['--verify-live',origin,'--verify-live',origin,'--output',output]]){
   const r=cp.spawnSync(process.execPath,[script,...args],{encoding:'utf8'});assert.equal(r.status,1);assert.ok(!r.stdout);assert.ok(!r.stderr.includes(directory));
  }
  assert.equal(fs.readFileSync(receipt,'utf8'),'original');
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
 console.log('Publication inspection/comparison and reconciliation: offline export, real archive/Registry coverage, whole-model changes, compact digests, exact static files/routes, repeated GET-only recovery, stale/mixed releases, bounded failures and private receipts pass. No deployment or personal writes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
