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
const {fixture:archive,makeIntent,makeRouteIntent,makeBoundsIntent,routeDigest,verifiedAt}=require('./test-registry-owner-updates.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const {baseline:financeBaseline,makeFinanceIntent}=require('./test-registry-finance-provider.cjs');
const secret='ab'.repeat(32),administrator='admin@example.test',now=()=>Date.parse(verifiedAt);
async function fixture({active=true,finance=false}={}){
 const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0007_registry.sql',import.meta.url),'utf8'));
 const snapshot=finance?financeBaseline():source.prepareRegistrySnapshot(archive()),owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:source.verifyRegistrySnapshot,now});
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

// Bounds service and private router journeys use synthetic source only.
function boundsRequest(h,input,headers={}){return new Request('https://travel.test/api/internal/registry/owner/trip-bounds',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json',...headers},body:JSON.stringify(input??{v:1,expectedRevision:1,intent:makeBoundsIntent(h.snapshot)})});}
async function savedSnapshot(h){const head=await h.store.status();return (await h.owner.readArchiveSnapshot({revision:head.snapshotRevision})).snapshot;}
test('trusted bounds service appends one reviewed operation and preserves original captures, memberships and real results',async()=>{
 for(const utc of [false,true])await journey(async h=>{
  const before=await h.results.load('quiz','example'),intent=makeBoundsIntent(h.snapshot,{utc}),input={v:1,expectedRevision:1,intent};
  const first=await json(await h.service.tripBounds(boundsRequest(h,input)));assert.equal(first.replayed,false);assert.equal(first.revision,2);assert.deepEqual(first.trip,intent.afterTrip);
  assert.deepEqual(Object.keys(first).sort(),['mode','ok','receipt','replayed','revision','sourceDigest','trip','v']);
  const saved=await savedSnapshot(h);assert.equal(first.sourceDigest,saved.source.digest);assert.deepEqual(saved.archive.registry,h.snapshot.archive.registry);assert.deepEqual(saved.archive.participants,h.snapshot.archive.participants);
  assert.deepEqual(saved.projection,{...h.snapshot.projection,trips:[intent.afterTrip,...h.snapshot.projection.trips.slice(1)]});assert.deepEqual(await h.results.load('quiz','example'),before);
 });
});
test('bounds immutable retries preserve interleaved route and draft operations and return latest trip dates',async()=>journey(async h=>{
 const intent=makeBoundsIntent(h.snapshot),input={v:1,expectedRevision:1,intent},first=await json(await h.service.tripBounds(boundsRequest(h,input)));
 let snapshot=await savedSnapshot(h);const route=makeRouteIntent(snapshot);await json(await h.service.reviewedRoute(routeRequest(h,{v:1,expectedRevision:2,intent:route})));
 snapshot=await savedSnapshot(h);await json(await h.post({expectedRevision:3,intent:makeIntent(snapshot)}));
 snapshot=await savedSnapshot(h);const next=makeBoundsIntent(snapshot,{end:'2026-12-28',attempt:'synthetic-bounds-attempt-0002'});await json(await h.service.tripBounds(boundsRequest(h,{v:1,expectedRevision:4,intent:next})));
 const saved=await savedSnapshot(h),writes=h.db.batches.length,retry=await json(await h.service.tripBounds(boundsRequest(h,input)));assert.equal(retry.replayed,true);assert.deepEqual(retry.receipt,first.receipt);assert.equal(retry.revision,5);assert.deepEqual(retry.trip,next.afterTrip);assert.equal(h.db.batches.length,writes);assert.deepEqual(await savedSnapshot(h),saved);
}));
test('bounds authentication, method and body limits precede database access',async()=>journey(async h=>{
 for(const headers of [{Authorization:''},{Authorization:'Bearer '+'f'.repeat(64)},{Origin:'https://travel.test'},{'Sec-Fetch-Site':'same-origin'}]){const reads=h.db.queries.length;await json(await h.service.tripBounds(boundsRequest(h,undefined,headers)),403);assert.equal(h.db.queries.length,reads);}
 const reads=h.db.queries.length;await json(await h.service.tripBounds(h.request()),405);assert.equal(h.db.queries.length,reads);
 for(const options of [{},{secret,administrator:'INVALID'},{secret:'a'.repeat(63),administrator}]){const n=h.db.queries.length;await json(await createRegistryOwnerService(h.db,options).tripBounds(boundsRequest(h)),503);assert.equal(h.db.queries.length,n);}
 for(const [body,status]of [['{',400],['x'.repeat(131073),413]]){const n=h.db.queries.length;await json(await h.service.tripBounds(new Request(boundsRequest(h),{body})),status);assert.equal(h.db.queries.length,n);}
 const n=h.db.queries.length;await json(await h.service.tripBounds(boundsRequest(h,undefined,{'Content-Type':'text/plain'})),400);assert.equal(h.db.queries.length,n);
}));
test('bounds stale versions, changed metadata and review/source evidence reject without writes',async()=>journey(async h=>{
 const good=makeBoundsIntent(h.snapshot);
 const mutations=[v=>v.binding.administrator='other@example.test',v=>v.binding.registry='synthetic_other_registry_0001',v=>v.afterTrip.name='Not a date edit',v=>v.afterTrip.timezone='UTC',v=>v.review.beforeSourceDigest='0'.repeat(64),v=>v.review.afterProjectionDigest='0'.repeat(64),v=>v.review.reviewOwner='other@example.test',v=>v.utcBounds={before:{start:'invented',endExclusive:'invented'},after:{start:'invented',endExclusive:'invented'}}];
 const inputs=[{v:1,expectedRevision:0,intent:good},{v:1,expectedRevision:1,intent:good,extra:true},...mutations.map(m=>{const intent=structuredClone(good);m(intent);intent.requestDigest=routeDigest(intent);return{v:1,expectedRevision:1,intent};})];
 for(const input of inputs){const writes=h.db.batches.length,response=await h.service.tripBounds(boundsRequest(h,input));assert.notEqual(response.status,200);assert.equal(h.db.batches.length,writes);assert.equal((await h.store.status()).revision,1);assert.deepEqual(await savedSnapshot(h),h.snapshot);const raw=await response.text();assert.equal(raw.includes(secret),false);assert.equal(raw.includes('other@example.test'),false);}
 // A valid request must be renewed after any unrelated accepted journal entry.
 await json(await h.service.reviewedRoute(routeRequest(h)));const writes=h.db.batches.length;await json(await h.service.tripBounds(boundsRequest(h,{v:1,expectedRevision:2,intent:good})),409);assert.equal(h.db.batches.length,writes);
}));
test('bounds uncertain response after actual CAS reconciles by exact retry without appending twice',async()=>journey(async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('Synthetic lost completion acknowledgement');};
 await json(await h.service.tripBounds(boundsRequest(h)),503);assert.equal((await h.store.status()).revision,2);const saved=await savedSnapshot(h),writes=h.db.batches.length;
 const retry=await json(await h.service.tripBounds(boundsRequest(h)));assert.equal(retry.replayed,true);assert.equal(retry.revision,2);assert.equal(h.db.batches.length,writes);assert.deepEqual(await savedSnapshot(h),saved);
}));
test('bounds prepared/paused states and post-CAS authority changes cannot receive a success acknowledgement',async()=>{
 await journey(async h=>{const writes=h.db.batches.length;await json(await h.service.tripBounds(boundsRequest(h)),503);assert.equal(h.db.batches.length,writes);},{active:false});
 await journey(async h=>{await h.owner.transition({from:'active',to:'paused',expectedRevision:1});const writes=h.db.batches.length;await json(await h.service.tripBounds(boundsRequest(h)),503);assert.equal(h.db.batches.length,writes);});
 await journey(async h=>{h.db.afterBatch=()=>{h.db.afterBatch=null;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");};await json(await h.service.tripBounds(boundsRequest(h)),503);assert.equal((await h.store.status()).mode,'paused');assert.equal((await savedSnapshot(h)).projection.trips[0].end,'2026-12-27');});
});
test('bounds router requires its own credential and keeps read, route and draft privileges isolated',async()=>journey(async h=>{
 const boundsSecret='12'.repeat(32),routeSecret='34'.repeat(32),readSecret='56'.repeat(32),runtime=createRuntime();
 const env={REGISTRY_D1:'active',TRAVEL_DB:h.db,REGISTRY_BOUNDS_TOKEN:boundsSecret,REGISTRY_ROUTE_TOKEN:routeSecret,REGISTRY_OWNER_TOKEN:secret,REGISTRY_SOURCE_READ_TOKEN:readSecret,REGISTRY_OWNER_ADMINISTRATOR:administrator};
 const request=token=>boundsRequest(h,undefined,{Authorization:'Bearer '+token});
 for(const token of [secret,routeSecret,readSecret]){const reads=h.db.queries.length;await json(await runtime(request(token),env),403);assert.equal(h.db.queries.length,reads);}
 for(const target of [h.request(),h.request('POST',{v:1,expectedRevision:1,intent:h.intent}),routeRequest(h)]){target.headers.set('Authorization','Bearer '+boundsSecret);const reads=h.db.queries.length;await json(await runtime(target,env),403);assert.equal(h.db.queries.length,reads);}
 for(const value of [undefined,secret,routeSecret,readSecret]){env.REGISTRY_BOUNDS_TOKEN=value;const reads=h.db.queries.length;assert.equal((await runtime(request(value||boundsSecret),env)).status,503);assert.equal(h.db.queries.length,reads);}
 env.REGISTRY_BOUNDS_TOKEN=boundsSecret;env.REGISTRY_D1='inactive';let reads=h.db.queries.length;assert.equal((await runtime(request(boundsSecret),env)).status,503);assert.equal(h.db.queries.length,reads);
 env.REGISTRY_D1='active';const first=await json(await runtime(request(boundsSecret),env));assert.equal(first.replayed,false);assert.deepEqual(first.trip,makeBoundsIntent(h.snapshot).afterTrip);
 const writes=h.db.batches.length,retry=await json(await runtime(request(boundsSecret),env));assert.equal(retry.replayed,true);assert.equal(h.db.batches.length,writes);
}));


function migrationEnv(h,patch={}){return{REGISTRY_D1:'inactive',REGISTRY_OWNER_MIGRATIONS:'active',TRAVEL_DB:h.db,REGISTRY_ROUTE_TOKEN:'34'.repeat(32),REGISTRY_BOUNDS_TOKEN:'12'.repeat(32),REGISTRY_OWNER_TOKEN:secret,REGISTRY_SOURCE_READ_TOKEN:'56'.repeat(32),REGISTRY_OWNER_ADMINISTRATOR:administrator,...patch};}
function migrationRequest(h,kind,input,token){return kind==='bounds'?boundsRequest(h,input,{Authorization:'Bearer '+token}):routeRequest(h,input,token);}
test('narrow migration flag performs SQLite bounds and route CAS while global consumers remain off, preserving later retries and results',async()=>journey(async h=>{
 const runtime=createRuntime(),env=migrationEnv(h),before=await h.results.load('quiz','example');
 const bounds=makeBoundsIntent(h.snapshot),boundsInput={v:1,expectedRevision:1,intent:bounds};
 const first=await json(await runtime(migrationRequest(h,'bounds',boundsInput,env.REGISTRY_BOUNDS_TOKEN),env));assert.equal(first.replayed,false);assert.equal(first.revision,2);
 let snapshot=await savedSnapshot(h);const route=makeRouteIntent(snapshot),routeInput={v:1,expectedRevision:2,intent:route};
 const routed=await json(await runtime(migrationRequest(h,'route',routeInput,env.REGISTRY_ROUTE_TOKEN),env));assert.equal(routed.replayed,false);assert.deepEqual(routed.route,route.afterRoute);
 snapshot=await savedSnapshot(h);const later=makeBoundsIntent(snapshot,{end:'2026-12-28',attempt:'synthetic-narrow-bounds-0002'});
 await json(await runtime(migrationRequest(h,'bounds',{v:1,expectedRevision:3,intent:later},env.REGISTRY_BOUNDS_TOKEN),env));
 const saved=await savedSnapshot(h),writes=h.db.batches.length;
 const retriedBounds=await json(await runtime(migrationRequest(h,'bounds',boundsInput,env.REGISTRY_BOUNDS_TOKEN),env));assert.equal(retriedBounds.replayed,true);assert.deepEqual(retriedBounds.receipt,first.receipt);assert.deepEqual(retriedBounds.trip,later.afterTrip);assert.equal(retriedBounds.revision,4);
 const retriedRoute=await json(await runtime(migrationRequest(h,'route',routeInput,env.REGISTRY_ROUTE_TOKEN),env));assert.equal(retriedRoute.replayed,true);assert.deepEqual(retriedRoute.receipt,routed.receipt);assert.deepEqual(retriedRoute.route,route.afterRoute);assert.equal(h.db.batches.length,writes);
 assert.deepEqual(saved.archive.registry,h.snapshot.archive.registry);assert.deepEqual(saved.archive.participants,h.snapshot.archive.participants);assert.deepEqual(saved.projection.memberships,h.snapshot.projection.memberships);assert.deepEqual(await savedSnapshot(h),saved);assert.deepEqual(await h.results.load('quiz','example'),before);assert.equal(env.REGISTRY_D1,'inactive');
}));
test('narrow owner flag never enables public discovery, roster, source reads or new-trip paths',async()=>journey(async h=>{
 const runtime=createRuntime(),env=migrationEnv(h);
 for(const [path,status]of [['/api/registry',404],['/api/trips/example/roster',404],['/api/internal/registry/metadata',503],['/api/internal/registry/catalog',503],['/api/internal/registry/trips/example/website',503],['/api/internal/registry/drafts/draft',503]]){
  const reads=h.db.queries.length,writes=h.db.batches.length,response=await runtime(new Request('https://travel.test'+path,{headers:{Authorization:'Bearer '+env.REGISTRY_SOURCE_READ_TOKEN}}),env);assert.equal(response.status,status,path);assert.equal(response.headers.get('access-control-allow-origin'),null);assert.equal(h.db.queries.length,reads,path);assert.equal(h.db.batches.length,writes,path);
 }
 for(const request of [h.request(),h.request('POST',{v:1,expectedRevision:1,intent:h.intent})]){const reads=h.db.queries.length;assert.equal((await runtime(request,env)).status,503);assert.equal(h.db.queries.length,reads);}
}));
test('narrow migration switch must be exactly active and route credentials remain isolated before SQL',async()=>journey(async h=>{
 const runtime=createRuntime(),env=migrationEnv(h);
 for(const value of [undefined,'inactive','invalid',true])for(const kind of ['route','bounds']){const testEnv={...env,REGISTRY_OWNER_MIGRATIONS:value},token=kind==='route'?env.REGISTRY_ROUTE_TOKEN:env.REGISTRY_BOUNDS_TOKEN,reads=h.db.queries.length;assert.equal((await runtime(migrationRequest(h,kind,undefined,token),testEnv)).status,503);assert.equal(h.db.queries.length,reads);}
 for(const kind of ['route','bounds']){const field=kind==='route'?'REGISTRY_ROUTE_TOKEN':'REGISTRY_BOUNDS_TOKEN',token=env[field];
  for(const other of [env.REGISTRY_OWNER_TOKEN,env.REGISTRY_SOURCE_READ_TOKEN,env[kind==='route'?'REGISTRY_BOUNDS_TOKEN':'REGISTRY_ROUTE_TOKEN']]){const reads=h.db.queries.length;assert.equal((await runtime(migrationRequest(h,kind,undefined,other),env)).status,403);assert.equal(h.db.queries.length,reads);}
  for(const value of [undefined,'a'.repeat(63),env.REGISTRY_OWNER_TOKEN,env.REGISTRY_SOURCE_READ_TOKEN,env[kind==='route'?'REGISTRY_BOUNDS_TOKEN':'REGISTRY_ROUTE_TOKEN']]){const reads=h.db.queries.length;assert.equal((await runtime(migrationRequest(h,kind,undefined,value||token),{...env,[field]:value})).status,503);assert.equal(h.db.queries.length,reads);}
  for(const headers of [{Origin:'https://travel.test'},{'Sec-Fetch-Site':'same-origin'}]){const request=migrationRequest(h,kind,undefined,token);for(const [name,value]of Object.entries(headers))request.headers.set(name,value);const reads=h.db.queries.length;assert.equal((await runtime(request,env)).status,403);assert.equal(h.db.queries.length,reads);}
  const request=migrationRequest(h,kind,undefined,token),reads=h.db.queries.length;assert.equal((await runtime(new Request(request.url+'?token='+token,request),env)).status,400);assert.equal(h.db.queries.length,reads);
 }
}));
test('narrow migration transport cannot activate prepared or paused authority',async()=>{
 for(const active of [false,true])await journey(async h=>{if(active)await h.owner.transition({from:'active',to:'paused',expectedRevision:1});const mode=(await h.store.status()).mode,runtime=createRuntime(),env=migrationEnv(h),writes=h.db.batches.length;
  for(const kind of ['route','bounds'])assert.equal((await runtime(migrationRequest(h,kind,undefined,env[kind==='route'?'REGISTRY_ROUTE_TOKEN':'REGISTRY_BOUNDS_TOKEN']),env)).status,503);
  assert.equal((await h.store.status()).mode,mode);assert.equal(h.db.batches.length,writes);
 },{active});
});
test('narrow migration router recovers exact lost CAS acknowledgements without duplicate writes or result changes',async()=>{
 for(const kind of ['route','bounds'])await journey(async h=>{const runtime=createRuntime(),env=migrationEnv(h),token=env[kind==='route'?'REGISTRY_ROUTE_TOKEN':'REGISTRY_BOUNDS_TOKEN'],input={v:1,expectedRevision:1,intent:kind==='route'?makeRouteIntent(h.snapshot):makeBoundsIntent(h.snapshot)},before=await h.results.load('quiz','example');
  h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('Synthetic lost CAS acknowledgement');};
  assert.equal((await runtime(migrationRequest(h,kind,input,token),env)).status,503);assert.equal((await h.store.status()).revision,2);const saved=await savedSnapshot(h),writes=h.db.batches.length;
  const retry=await json(await runtime(migrationRequest(h,kind,input,token),env));assert.equal(retry.replayed,true);assert.equal(retry.revision,2);assert.equal(h.db.batches.length,writes);assert.deepEqual(await savedSnapshot(h),saved);assert.deepEqual(await h.results.load('quiz','example'),before);
 });
});

// Finance relocation appends only the already-reviewed provider flag. The
// synthetic parity digests below are integrity fixtures, not live parity proof.
function financeRequest(h,input,headers={}){return new Request('https://travel.test/api/internal/registry/owner/finance-provider',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json',...headers},body:JSON.stringify(input??{v:1,expectedRevision:1,intent:makeFinanceIntent(h.snapshot)})});}
function repinFinance(intent){intent.review.beforeRouteDigest=digest(intent.beforeRoute);intent.review.afterRouteDigest=digest(intent.afterRoute);intent.review.parityDigest=digest(intent.parity);intent.requestDigest=routeDigest(intent);return intent;}
test('finance provider commits one exact journal delta and preserves original captures, roster, pins and epoch2 results',async()=>journey(async h=>{
 const before=await h.results.load('quiz','example'),intent=makeFinanceIntent(h.snapshot),input={v:1,expectedRevision:1,intent};
 const first=await json(await h.service.financeProvider(financeRequest(h,input)));assert.equal(first.replayed,false);assert.equal(first.revision,2);assert.equal(first.receipt.kind,'finance-provider');assert.deepEqual(first.route,intent.afterRoute);
 assert.deepEqual(Object.keys(first).sort(),['mode','ok','receipt','replayed','revision','route','sourceDigest','v']);
 const saved=await savedSnapshot(h);assert.equal(first.sourceDigest,saved.source.digest);assert.deepEqual(saved.archive.registry,h.snapshot.archive.registry);assert.deepEqual(saved.archive.participants,h.snapshot.archive.participants);
 assert.deepEqual(saved.projection,{...h.snapshot.projection,routes:[intent.afterRoute]});assert.deepEqual(await h.results.load('quiz','example'),before);
 const writes=h.db.batches.length,retry=await json(await h.service.financeProvider(financeRequest(h,input)));assert.equal(retry.replayed,true);assert.deepEqual(retry.receipt,first.receipt);assert.equal(h.db.batches.length,writes);
},{finance:true}));
test('finance lost CAS acknowledgement reconciles after a later source pin without duplicate writes or restoring the old route',async()=>journey(async h=>{
 const input={v:1,expectedRevision:1,intent:makeFinanceIntent(h.snapshot)},before=await h.results.load('quiz','example');
 h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('Synthetic lost CAS acknowledgement');};
 await json(await h.service.financeProvider(financeRequest(h,input)),503);assert.equal((await h.store.status()).revision,2);
 const snapshot=await savedSnapshot(h),later=makeRouteIntent(snapshot);await json(await h.service.reviewedRoute(routeRequest(h,{v:1,expectedRevision:2,intent:later})));
 const saved=await savedSnapshot(h),writes=h.db.batches.length,lateService=createRegistryOwnerService(h.db,{secret,administrator,now:()=>Date.parse('2036-01-01T00:00:00.000Z')});
 const retry=await json(await lateService.financeProvider(financeRequest(h,input)));assert.equal(retry.replayed,true);assert.equal(retry.revision,3);assert.deepEqual(retry.route,later.afterRoute);assert.equal(retry.route.finance.provider,'prism');assert.equal(h.db.batches.length,writes);assert.deepEqual(await savedSnapshot(h),saved);assert.deepEqual(await h.results.load('quiz','example'),before);
},{finance:true}));
test('finance first commit rejects stale revision/proof, invalid parity and otherwise digest-valid broad route edits without writes',async()=>journey(async h=>{
 const good=makeFinanceIntent(h.snapshot),mutations=[v=>v.afterRoute.manifestDigest='f'.repeat(64),v=>v.afterRoute.finance.sheet='Other',v=>v.afterRoute.finance.provider='other',v=>v.parity.prismAggregateDigest='f'.repeat(64),v=>v.review.reviewOwner='other@example.test',v=>v.binding.administrator='other@example.test'];
 const inputs=[{v:1,expectedRevision:0,intent:good},{v:1,expectedRevision:1,intent:good,extra:true},...mutations.map(m=>{const intent=structuredClone(good);m(intent);repinFinance(intent);return{v:1,expectedRevision:1,intent};})];
 for(const input of inputs){const writes=h.db.batches.length,response=await h.service.financeProvider(financeRequest(h,input));assert.notEqual(response.status,200);assert.equal(h.db.batches.length,writes);assert.deepEqual(await savedSnapshot(h),h.snapshot);const raw=await response.text();assert.equal(raw.includes(secret),false);assert.equal(raw.includes('other@example.test'),false);}
 const staleService=createRegistryOwnerService(h.db,{secret,administrator,now:()=>now()+16*60000}),writes=h.db.batches.length;await json(await staleService.financeProvider(financeRequest(h)),409);assert.equal(h.db.batches.length,writes);assert.equal((await h.store.status()).revision,1);
},{finance:true}));
test('finance owner authentication, method, JSON and size boundaries precede database reads',async()=>journey(async h=>{
 for(const headers of [{Authorization:''},{Authorization:'Bearer '+'f'.repeat(64)},{Origin:'https://travel.test'},{'Sec-Fetch-Site':'same-origin'}]){const reads=h.db.queries.length;await json(await h.service.financeProvider(financeRequest(h,undefined,headers)),403);assert.equal(h.db.queries.length,reads);}
 let reads=h.db.queries.length;await json(await h.service.financeProvider(new Request(financeRequest(h).url,{headers:{Authorization:'Bearer '+secret}})),405);assert.equal(h.db.queries.length,reads);
 for(const [body,status]of [['{',400],['x'.repeat(131073),413]]){reads=h.db.queries.length;await json(await h.service.financeProvider(new Request(financeRequest(h),{body})),status);assert.equal(h.db.queries.length,reads);}
 reads=h.db.queries.length;await json(await h.service.financeProvider(financeRequest(h,undefined,{'Content-Type':'text/plain'})),400);assert.equal(h.db.queries.length,reads);
},{finance:true}));
test('finance migration router uses owner credential only while public Registry and unrelated owner APIs remain inactive',async()=>journey(async h=>{
 const runtime=createRuntime(),env=migrationEnv(h),before=await h.results.load('quiz','example');
 const intent=makeFinanceIntent(h.snapshot);intent.parity.checkedAt=new Date().toISOString();intent.review.approvedAt=intent.parity.checkedAt;repinFinance(intent);
 for(const token of [env.REGISTRY_ROUTE_TOKEN,env.REGISTRY_BOUNDS_TOKEN,env.REGISTRY_SOURCE_READ_TOKEN]){const reads=h.db.queries.length;await json(await runtime(financeRequest(h,undefined,{Authorization:'Bearer '+token}),env),403);assert.equal(h.db.queries.length,reads);}
 for(const value of [undefined,'a'.repeat(63),env.REGISTRY_ROUTE_TOKEN,env.REGISTRY_BOUNDS_TOKEN,env.REGISTRY_SOURCE_READ_TOKEN]){const reads=h.db.queries.length;await json(await runtime(financeRequest(h),{...env,REGISTRY_OWNER_TOKEN:value}),503);assert.equal(h.db.queries.length,reads);}
 for(const value of [undefined,'inactive','invalid',true]){const reads=h.db.queries.length;await json(await runtime(financeRequest(h),{...env,REGISTRY_OWNER_MIGRATIONS:value}),503);assert.equal(h.db.queries.length,reads);}
 for(const headers of [{Origin:'https://travel.test'},{'Sec-Fetch-Site':'same-origin'}]){const reads=h.db.queries.length;await json(await runtime(financeRequest(h,undefined,headers),env),403);assert.equal(h.db.queries.length,reads);}
 const first=await json(await runtime(financeRequest(h,{v:1,expectedRevision:1,intent}),env));assert.equal(first.replayed,false);assert.deepEqual(first.route,intent.afterRoute);assert.equal(env.REGISTRY_D1,'inactive');
 for(const [path,status]of [['/api/registry',404],['/api/trips/example/roster',404],['/api/internal/registry/metadata',503],['/api/internal/registry/catalog',503]]){const reads=h.db.queries.length;assert.equal((await runtime(new Request('https://travel.test'+path,{headers:{Authorization:'Bearer '+env.REGISTRY_SOURCE_READ_TOKEN}}),env)).status,status);assert.equal(h.db.queries.length,reads);}
 for(const request of [h.request(),h.request('POST',{v:1,expectedRevision:1,intent:h.intent})]){const reads=h.db.queries.length;assert.equal((await runtime(request,env)).status,503);assert.equal(h.db.queries.length,reads);}
 assert.deepEqual(await h.results.load('quiz','example'),before);
},{finance:true}));
test('finance cannot activate prepared/paused authority or acknowledge a head changed after CAS',async()=>{
 for(const active of [false,true])await journey(async h=>{if(active)await h.owner.transition({from:'active',to:'paused',expectedRevision:1});const mode=(await h.store.status()).mode,writes=h.db.batches.length;await json(await h.service.financeProvider(financeRequest(h)),503);assert.equal((await h.store.status()).mode,mode);assert.equal(h.db.batches.length,writes);},{active,finance:true});
 await journey(async h=>{h.db.afterBatch=()=>{h.db.afterBatch=null;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");};await json(await h.service.financeProvider(financeRequest(h)),503);assert.equal((await h.store.status()).mode,'paused');assert.equal((await savedSnapshot(h)).projection.routes[0].finance.provider,'prism');},{finance:true});
});
