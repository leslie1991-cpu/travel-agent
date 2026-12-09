// Actual SQLite owner service and full archive verifier, synthetic captures only.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRegistryOwner,createRegistryStore} from '../worker/registry.mjs';
import {createRegistryOwnerService} from '../worker/registry-owner.mjs';
import {createD1Store} from '../worker/d1-store.mjs';
import {createRuntime} from '../worker/index.mjs';
const require=createRequire(import.meta.url),source=require('../scripts/managed-registry-source.cjs');
const {fixture:archive,makeIntent,makeRouteIntent,routeDigest,verifiedAt}=require('./test-registry-owner-updates.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const secret='ab'.repeat(32),administrator='admin@example.test',now=()=>Date.parse(verifiedAt);
async function fixture({active=true}={}){
 const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0007_registry.sql',import.meta.url),'utf8'));
 const snapshot=source.prepareRegistrySnapshot(archive()),owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:source.verifyRegistrySnapshot,now});
 await owner.prepare(snapshot,{expectedRevision:null});if(active)await owner.transition({from:'prepared',to:'active',expectedRevision:0});
 const results=createD1Store(db);await results.commit('quiz','example',null,{v:1,resultsEpoch:2,rows:[{sentinel:'real-result-preserved'}]});
 const service=createRegistryOwnerService(db,{secret,administrator,now}),intent=makeIntent(snapshot);
 const request=(method='GET',input,headers={})=>new Request('https://travel.test/api/internal/registry/owner/'+(method==='GET'?'new-trip-context':'new-trip-draft'),{method,headers:{Authorization:'Bearer '+secret,...(input?{'Content-Type':'application/json'}:{}),...headers},...(input?{body:JSON.stringify(input)}:{})});
 const post=(patch={},headers={})=>service.draft(request('POST',{v:1,expectedRevision:1,intent,...patch},headers));
 return {db,snapshot,owner,results,service,intent,request,post,store:createRegistryStore(db,{now})};
}
async function journey(run,options){const h=await fixture(options);try{await run(h);}finally{h.db.close();}}
async function json(response,status=200){assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('access-control-allow-origin'),null);return response.json();}
test('private context is canonical, coherent and excludes raw archive, routes, attendance and results',async()=>journey(async h=>{
 const writes=h.db.batches.length,value=await json(await h.service.context(h.request()));
 assert.deepEqual(Object.keys(value).sort(),['media','mode','ok','registry','revision','trips','users','v']);assert.deepEqual(value.trips,h.snapshot.projection.trips);
 for(const text of ['Unknown existing metadata','real-result-preserved','Service routes','unconfirmed','manifestDigest'])assert.equal(JSON.stringify(value).includes(text),false);
 assert.equal(h.db.batches.length,writes);
}));
test('separate owner configuration/authentication precedes all database and body reads',async()=>journey(async h=>{
 for(const headers of [{Authorization:''},{Authorization:'Bearer '+'f'.repeat(64)},{Origin:'https://travel.test'},{'Sec-Fetch-Site':'same-origin'}]){const reads=h.db.queries.length;await json(await h.service.context(h.request('GET',null,headers)),403);assert.equal(h.db.queries.length,reads);}
 for(const options of [{},{secret,administrator:'INVALID'},{secret:'a'.repeat(63),administrator}]){const reads=h.db.queries.length;await json(await createRegistryOwnerService(h.db,options).context(h.request()),503);assert.equal(h.db.queries.length,reads);}
 const reads=h.db.queries.length;await json(await h.service.draft(h.request('GET')),405);assert.equal(h.db.queries.length,reads);
 await json(await h.service.context(new Request(h.request().url+'?token='+secret,{headers:{Authorization:'Bearer '+secret}})),400);
}));
test('one exact draft delta, lost response retry and later Registry revision preserve original archive and real epoch2 results',async()=>journey(async h=>{
 const before=await h.results.load('quiz','example'),first=await json(await h.post());assert.equal(first.replayed,false);assert.equal(first.revision,2);
 const head=await h.store.status(),saved=(await h.owner.readArchiveSnapshot({revision:head.snapshotRevision})).snapshot;
 assert.deepEqual(saved.archive.registry,h.snapshot.archive.registry);assert.deepEqual(saved.archive.participants,h.snapshot.archive.participants);
 assert.deepEqual(saved.projection.routes,h.snapshot.projection.routes);assert.equal(saved.projection.trips.at(-1).recordType,'draft');assert.equal(saved.projection.memberships.at(-1).participation,'planned');
 const writes=h.db.batches.length,retry=await json(await h.post());assert.equal(retry.replayed,true);assert.deepEqual(retry.receipt,first.receipt);assert.equal(h.db.batches.length,writes);
 await h.owner.transition({from:'active',to:'paused',expectedRevision:2});await h.owner.transition({from:'paused',to:'active',expectedRevision:3});
 assert.equal((await json(await h.post())).revision,4);assert.deepEqual(await h.results.load('quiz','example'),before);
}));
test('stale new operations and wrong binding/template/request evidence cannot mutate Registry',async()=>journey(async h=>{
 for(const patch of [{expectedRevision:0},{intent:{...h.intent,binding:{...h.intent.binding,administrator:'other@example.test'}}},{intent:{...h.intent,templateDigest:'0'.repeat(64)}},{intent:{...h.intent,requestDigest:'0'.repeat(64)}},{extra:true}]){
  const writes=h.db.batches.length,response=await h.post(patch);assert.notEqual(response.status,200);assert.equal(h.db.batches.length,writes);assert.equal((await h.store.status()).revision,1);const raw=await response.text();assert.equal(raw.includes(secret),false);assert.equal(raw.includes('other@example.test'),false);
 }
}));
test('strict request size and JSON boundaries reject without source reads',async()=>journey(async h=>{
 for(const body of ['{','x'.repeat(131073)]){const reads=h.db.queries.length;await json(await h.service.draft(new Request(h.request('POST',{}),{body})),body.length>131072?413:400);assert.equal(h.db.queries.length,reads);}
 const reads=h.db.queries.length;await json(await h.service.draft(h.request('POST',{v:1},{'Content-Type':'text/plain'})),400);assert.equal(h.db.queries.length,reads);
}));
test('prepared and paused Registry states never activate themselves or acknowledge writes',async()=>{
 await journey(async h=>{const writes=h.db.batches.length;await json(await h.service.context(h.request()),503);await json(await h.post(),503);assert.equal(h.db.batches.length,writes);assert.equal((await h.store.status()).mode,'prepared');},{active:false});
 await journey(async h=>{await h.owner.transition({from:'active',to:'paused',expectedRevision:1});const writes=h.db.batches.length;await json(await h.post(),503);assert.equal(h.db.batches.length,writes);});
});
test('revision changes during private context composition reject instead of returning a mixed authority',async()=>journey(async h=>{
 let changed=false;h.db.beforeRead=sql=>{if(!changed&&sql.includes('registry_archive_chunks')){changed=true;h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');}};
 await json(await h.service.context(h.request()),503);assert.equal(changed,true);
}));
test('actual router mounts only narrow private owner methods with independent configuration',async()=>journey(async h=>{
 const runtime=createRuntime(),env={REGISTRY_D1:'active',TRAVEL_DB:h.db,REGISTRY_OWNER_TOKEN:secret,REGISTRY_OWNER_ADMINISTRATOR:administrator,ASSETS:{fetch:()=>{throw Error('No assets');}}};
 const invoke=request=>runtime(request,env);const value=await json(await invoke(h.request()));assert.equal(value.registry,h.snapshot.source.registryId);
 const saved=await json(await invoke(h.request('POST',{v:1,expectedRevision:1,intent:h.intent})));assert.equal(saved.receipt.workbook,h.intent.workbook);
 const reads=h.db.queries.length;env.REGISTRY_SOURCE_READ_TOKEN=secret;await json(await invoke(h.request()),503);assert.equal(h.db.queries.length,reads);delete env.REGISTRY_SOURCE_READ_TOKEN;
 delete env.REGISTRY_OWNER_TOKEN;await json(await invoke(h.request()),503);assert.equal(h.db.queries.length,reads);
 env.REGISTRY_D1='inactive';await json(await invoke(h.request()),503);assert.equal(h.db.queries.length,reads);
 assert.equal((await invoke(new Request('https://travel.test/api/internal/registry/owner/archive'))).status,404);
}));
function routeRequest(h,input,token=secret){return new Request('https://travel.test/api/internal/registry/owner/reviewed-route',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(input||{v:1,expectedRevision:1,intent:makeRouteIntent(h.snapshot)})});}
test('reviewed route uses actual SQLite CAS and exact immutable retry without changing results or original archive',async()=>journey(async h=>{
 const before=await h.results.load('quiz','example'),intent=makeRouteIntent(h.snapshot),input={v:1,expectedRevision:1,intent};
 const first=await json(await h.service.reviewedRoute(routeRequest(h,input)));assert.equal(first.replayed,false);assert.equal(first.revision,2);assert.deepEqual(first.route,intent.afterRoute);
 let head=await h.store.status(),saved=(await h.owner.readArchiveSnapshot({revision:head.snapshotRevision})).snapshot;
 assert.deepEqual(saved.archive.registry,h.snapshot.archive.registry);assert.deepEqual(saved.archive.participants,h.snapshot.archive.participants);assert.deepEqual(saved.projection.memberships,h.snapshot.projection.memberships);
 const next=makeRouteIntent(saved,{attempt:'synthetic-route-attempt-0002'});next.afterRoute.manifestDigest='f'.repeat(64);next.review.afterManifest=next.afterRoute.manifestDigest;next.evidence.reviewDigest=digest(next.review);next.requestDigest=routeDigest(next);
 await json(await h.service.reviewedRoute(routeRequest(h,{v:1,expectedRevision:2,intent:next})));
 const writes=h.db.batches.length,replay=await json(await h.service.reviewedRoute(routeRequest(h,input)));assert.equal(replay.replayed,true);assert.deepEqual(replay.receipt,first.receipt);assert.deepEqual(replay.route,next.afterRoute);assert.equal(replay.revision,3);assert.equal(h.db.batches.length,writes);assert.deepEqual(await h.results.load('quiz','example'),before);
}));
test('reviewed route authenticates before body/reads and rejects stale, altered or broad mutations',async()=>journey(async h=>{
 const good=makeRouteIntent(h.snapshot);
 const denied=routeRequest(h);denied.headers.set('Authorization','Bearer '+'f'.repeat(64));let reads=h.db.queries.length;await json(await h.service.reviewedRoute(denied),403);assert.equal(h.db.queries.length,reads);
 for(const input of [{v:1,expectedRevision:0,intent:good},{v:1,expectedRevision:1,intent:{...good,workbook:'different-workbook'}},{v:1,expectedRevision:1,intent:{...good,binding:{...good.binding,administrator:'other@example.test'}}},{v:1,expectedRevision:1,intent:{...good,afterRoute:{...good.afterRoute,finance:'unreviewed'}}},{v:1,expectedRevision:1,intent:good,extra:true}]){
  const writes=h.db.batches.length,response=await h.service.reviewedRoute(routeRequest(h,input));assert.notEqual(response.status,200);assert.equal(h.db.batches.length,writes);assert.equal((await h.store.status()).revision,1);
 }
 const invalid=routeRequest(h);reads=h.db.queries.length;await json(await h.service.reviewedRoute(new Request(invalid,{body:'x'.repeat(131073)})),413);assert.equal(h.db.queries.length,reads);
 await h.owner.transition({from:'active',to:'paused',expectedRevision:1});const writes=h.db.batches.length;await json(await h.service.reviewedRoute(routeRequest(h)),503);assert.equal(h.db.batches.length,writes);
}));
test('reviewed route router enforces distinct write credentials and never exposes owner operations with read credential',async()=>journey(async h=>{
 const routeSecret='cd'.repeat(32),readSecret='ef'.repeat(32),runtime=createRuntime(),env={REGISTRY_D1:'active',TRAVEL_DB:h.db,REGISTRY_ROUTE_TOKEN:routeSecret,REGISTRY_OWNER_TOKEN:secret,REGISTRY_SOURCE_READ_TOKEN:readSecret,REGISTRY_OWNER_ADMINISTRATOR:administrator};
 for(const token of [secret,readSecret]){const reads=h.db.queries.length;await json(await runtime(routeRequest(h,undefined,token),env),403);assert.equal(h.db.queries.length,reads);}
 const newTrip=h.request();newTrip.headers.set('Authorization','Bearer '+routeSecret);await json(await runtime(newTrip,env),403);
 for(const value of [secret,readSecret,undefined]){env.REGISTRY_ROUTE_TOKEN=value;const reads=h.db.queries.length;await json(await runtime(routeRequest(h,undefined,value||routeSecret),env),503);assert.equal(h.db.queries.length,reads);}
 env.REGISTRY_ROUTE_TOKEN=routeSecret;const first=await json(await runtime(routeRequest(h,undefined,routeSecret),env));assert.deepEqual(first.route,makeRouteIntent(h.snapshot).afterRoute);
}));
test('reviewed route refuses to acknowledge a head that changes after successful CAS',async()=>journey(async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");};
 await json(await h.service.reviewedRoute(routeRequest(h)),503);assert.equal((await h.store.status()).mode,'paused');
 const head=await h.store.status(),saved=(await h.owner.readArchiveSnapshot({revision:head.snapshotRevision})).snapshot;
 assert.deepEqual(saved.projection.routes[0],makeRouteIntent(h.snapshot).afterRoute);
}));
