// Synthetic evidence only. Pure digest validation never certifies hosted parity.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {digest}=require('../scripts/itinerary-diff.cjs');
const source=require('../scripts/managed-registry-source.cjs'),owner=require('../scripts/registry-owner-updates.cjs');
const {fixture,makeIntent,makeRouteIntent,routeDigest,verifiedAt}=require('./test-registry-owner-updates.cjs');
const copy=structuredClone;
function baseline(){
 const archive=fixture();
 for(const capture of ['values','formulas'])archive.registry[capture].valueRanges.find(row=>row.range.startsWith("'Service routes'")).values[1][11]='';
 return source.prepareRegistrySnapshot(archive);
}
function requestDigest(value){return digest(Object.fromEntries(Object.entries(value).filter(([key])=>!['attempt','requestDigest'].includes(key))));}
function makeFinanceIntent(snapshot,patch={}){
 const beforeRoute=copy(snapshot.projection.routes[0]),afterRoute=copy(beforeRoute);afterRoute.finance.provider='prism';
 const parity={v:1,trip:beforeRoute.trip,workbook:beforeRoute.workbook,provider:'prism',currency:'SGD',revision:91,checkedAt:verifiedAt,configDigest:'1'.repeat(64),headerDigest:'2'.repeat(64),queryDigest:'3'.repeat(64),firstReadDigest:'4'.repeat(64),secondReadDigest:'5'.repeat(64),sheetsAggregateDigest:'6'.repeat(64),prismAggregateDigest:'6'.repeat(64)};
 const review={v:1,trip:beforeRoute.trip,workbook:beforeRoute.workbook,beforeRouteDigest:digest(beforeRoute),afterRouteDigest:digest(afterRoute),parityDigest:digest(parity),reviewOwner:'admin@example.test',reviewFile:'synthetic_finance_review_0001',approvedAt:verifiedAt};
 const value={attempt:'synthetic-finance-attempt-0001',binding:{administrator:'admin@example.test',registry:snapshot.source.registryId},trip:beforeRoute.trip,workbook:beforeRoute.workbook,beforeRoute,afterRoute,review,parity,...copy(patch)};
 value.requestDigest=requestDigest(value);return value;
}
function repin(value){value.review.beforeRouteDigest=digest(value.beforeRoute);value.review.afterRouteDigest=digest(value.afterRoute);value.review.parityDigest=digest(value.parity);value.requestDigest=requestDigest(value);return value;}
function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
function run(){
 test('only absent-to-prism is appended; original capture, sibling routes, flags, pins, Chinese and roster remain exact',()=>{
  const base=baseline(),before=copy(base),input=makeFinanceIntent(base),inputBefore=copy(input);freeze(base);freeze(input);
  const result=owner.appendFinanceProvider(base,input,{verifiedAt});assert.equal(result.replayed,false);assert.deepEqual(base,before);assert.deepEqual(input,inputBefore);
  assert.equal(JSON.stringify(result.snapshot.archive.registry),JSON.stringify(before.archive.registry));assert.equal(JSON.stringify(result.snapshot.archive.participants),JSON.stringify(before.archive.participants));
  assert.deepEqual(result.snapshot.projection,{...before.projection,routes:[input.afterRoute]});assert.equal(source.verifyRegistrySnapshot(result.snapshot),true);
  assert.deepEqual(result.snapshot.archive.ownerUpdates.entries,[{kind:'finance-provider',...input,verifiedAt}]);
  assert.deepEqual(result.receipt,{v:1,kind:'finance-provider',attempt:input.attempt,requestDigest:input.requestDigest,trip:input.trip,workbook:input.workbook,beforeRouteDigest:digest(input.beforeRoute),afterRouteDigest:digest(input.afterRoute),parityDigest:digest(input.parity),operationDigest:digest(result.snapshot.archive.ownerUpdates.entries[0]),index:0});
  assert.equal(owner.findFinanceProvider(base,input),null);assert.deepEqual(owner.findFinanceProvider(result.snapshot,input),result.receipt);
 });
 test('exact retry remains deterministic years later, preserving later reviewed pin and interleaved draft suffix',()=>{
  const base=baseline(),input=makeFinanceIntent(base),first=owner.appendFinanceProvider(base,input,{verifiedAt});
  const draftInput=makeIntent(first.snapshot),draft=owner.appendNewTripDraft(first.snapshot,draftInput,{verifiedAt});
  const routeInput=makeRouteIntent(draft.snapshot),later=owner.appendReviewedRoute(draft.snapshot,routeInput,{verifiedAt});
  const retry=owner.appendFinanceProvider(later.snapshot,input,{verifiedAt:'2036-01-01T00:00:00.000Z'});
  assert.equal(retry.replayed,true);assert.deepEqual(retry.receipt,first.receipt);assert.deepEqual(retry.snapshot,later.snapshot);
  assert.equal(retry.snapshot.projection.routes[0].finance.provider,'prism');assert.equal(retry.snapshot.projection.routes[0].manifestDigest,'b'.repeat(64));assert.deepEqual(later.snapshot.archive.ownerUpdates.entries.slice(0,2),draft.snapshot.archive.ownerUpdates.entries);
  assert.deepEqual(owner.findNewTripDraft(later.snapshot,draftInput),draft.receipt);assert.deepEqual(owner.findReviewedRoute(later.snapshot,routeInput),later.receipt);
 });
 test('finance update may follow existing reviewed-route and draft journals without altering history',()=>{
  const base=baseline(),route=owner.appendReviewedRoute(base,makeRouteIntent(base),{verifiedAt}),draft=owner.appendNewTripDraft(route.snapshot,makeIntent(route.snapshot),{verifiedAt});
  const input=makeFinanceIntent(draft.snapshot),next=owner.appendFinanceProvider(draft.snapshot,input,{verifiedAt});
  assert.equal(next.receipt.index,2);assert.deepEqual(next.snapshot.archive.ownerUpdates.entries.slice(0,2),draft.snapshot.archive.ownerUpdates.entries);assert.equal(next.snapshot.projection.routes[0].manifestDigest,'b'.repeat(64));
 });
 test('nonempty retained scheduling history, actors and original roster evidence remain byte-exact',()=>{
  const base=baseline(),route=makeRouteIntent(base),actor='e'.repeat(64),effective='f'.repeat(64),pin=route.beforeRoute.manifestDigest;
  const request={v:1,trip:'example',attempt:'synthetic-schedule-000001',before:'5'.repeat(64),action:{kind:'apply',operations:[{id:'synthetic-stop',kind:'skip'}]}};
  const record={v:2,kind:'structural-schedule',id:request.attempt,trip:'example',actor,requestHash:digest({request,actor}),createdAt:verifiedAt,request,operations:request.action.operations,inverse:[{id:'synthetic-stop',kind:'restore'}],undoOf:'',transition:{beforeSourceRevision:request.before,afterSourceRevision:'6'.repeat(64),beforeManifest:pin,afterManifest:effective,beforeDigest:'7'.repeat(64),afterDigest:'8'.repeat(64)},guards:[{table:'Plan',after:'9'.repeat(64)}]};
  route.history=[{...record,proof:digest(record),state:'committed'}];route.actors=[actor];route.review.beforeManifest=effective;route.evidence.reviewDigest=digest(route.review);route.requestDigest=routeDigest(route);
  const prior=owner.appendReviewedRoute(base,route,{verifiedAt}),next=owner.appendFinanceProvider(prior.snapshot,makeFinanceIntent(prior.snapshot),{verifiedAt});
  assert.equal(JSON.stringify(next.snapshot.archive.ownerUpdates.entries[0]),JSON.stringify(prior.snapshot.archive.ownerUpdates.entries[0]));assert.deepEqual(next.snapshot.archive.participants,base.archive.participants);assert.equal(source.verifyRegistrySnapshot(next.snapshot),true);
 });
 test('old reviewed-route remains strictly manifest-only and cannot smuggle provider activation',()=>{
  const base=baseline(),route=makeRouteIntent(base);route.afterRoute.finance=copy(route.afterRoute.finance);route.afterRoute.finance.provider='prism';route.requestDigest=routeDigest(route);
  assert.throws(()=>owner.appendReviewedRoute(base,route,{verifiedAt}),/route_scope/);
 });
 test('all sibling route changes, provider replacements/removals/null finance and reordered bytes are refused even when rehashed',()=>{
  const base=baseline(),input=makeFinanceIntent(base),before=copy(base);
  for(const mutate of [v=>v.afterRoute.finance.provider='sheet',v=>delete v.afterRoute.finance.provider,v=>v.afterRoute.finance.sheet='Changed',v=>v.afterRoute.finance.cell='C3',v=>v.afterRoute.finance.extra=true,v=>v.afterRoute.finance=null,v=>v.beforeRoute.finance=null,v=>v.beforeRoute.finance.provider='prism',v=>v.beforeRoute.finance.provider='other',v=>v.afterRoute.manifestDigest='0'.repeat(64),v=>v.afterRoute.quiz='Enabled',v=>v.afterRoute.dinner='Disabled',v=>v.afterRoute.lunch='Enabled',v=>v.afterRoute.reviewState='Reviewed',v=>v.afterRoute.tablePrefix='Changed',v=>v.afterRoute.manifestSheet='Changed',v=>v.afterRoute.sourceFormat='other',v=>v.afterRoute.registry='synthetic_other_registry_0001',v=>v.afterRoute.workbook='synthetic_other_workbook_0001',v=>v.afterRoute.trip='other',v=>v.afterRoute.extra=true,v=>v.afterRoute.finance={cell:v.afterRoute.finance.cell,sheet:v.afterRoute.finance.sheet,provider:'prism'},v=>v.afterRoute=Object.fromEntries(Object.entries(v.afterRoute).reverse())]){
   const bad=copy(input);mutate(bad);repin(bad);assert.throws(()=>owner.appendFinanceProvider(base,bad,{verifiedAt}));
  }
  const activated=owner.appendFinanceProvider(base,input,{verifiedAt}),second=makeFinanceIntent(activated.snapshot,{attempt:'synthetic-finance-attempt-0002'});assert.throws(()=>owner.appendFinanceProvider(activated.snapshot,second,{verifiedAt}));assert.deepEqual(base,before);
 });
 test('review binds exact routes, exact parity, trip/workbook and owner, with strict private evidence exclusions',()=>{
  const base=baseline(),input=makeFinanceIntent(base);
  for(const mutate of [v=>v.review.beforeRouteDigest='0'.repeat(64),v=>v.review.afterRouteDigest='0'.repeat(64),v=>v.review.parityDigest='0'.repeat(64),v=>v.review.reviewOwner='other@example.test',v=>v.review.reviewFile='bad',v=>v.review.trip='other',v=>v.review.workbook='synthetic_other_workbook_0001',v=>v.review.v=2,v=>v.review.token='secret',v=>v.binding.administrator='other@example.test',v=>v.binding.registry='synthetic_other_registry_0001',v=>v.binding.extra=true,v=>v.trip='other',v=>v.workbook='synthetic_other_workbook_0001',v=>v.extra='unknown']){const bad=copy(input);mutate(bad);bad.requestDigest=requestDigest(bad);assert.throws(()=>owner.appendFinanceProvider(base,bad,{verifiedAt}));}
  const bad=copy(input);bad.requestDigest='0'.repeat(64);assert.throws(()=>owner.appendFinanceProvider(base,bad,{verifiedAt}),/request_digest/);
 });
 test('parity binds stable nonnegative revision and identical signed-SGD aggregate digests, never assertion booleans or ledger rows',()=>{
  const base=baseline(),input=makeFinanceIntent(base);
  for(const mutate of [v=>v.parity.prismAggregateDigest='0'.repeat(64),v=>v.parity.sheetsAggregateDigest='invalid',v=>v.parity.revision=-1,v=>v.parity.revision=1.5,v=>v.parity.revision='91',v=>v.parity.revision=Number.MAX_SAFE_INTEGER+1,v=>v.parity.currency='CNY',v=>v.parity.provider='sheet',v=>v.parity.v=2,v=>v.parity.trip='other',v=>v.parity.workbook='synthetic_other_workbook_0001',v=>v.parity.firstReadDigest='invalid',v=>v.parity.secondReadDigest='invalid',v=>v.parity.configDigest='invalid',v=>v.parity.headerDigest='invalid',v=>v.parity.queryDigest='invalid',v=>v.parity.rows=[],v=>v.parity.match=true]){const bad=copy(input);mutate(bad);repin(bad);assert.throws(()=>owner.appendFinanceProvider(base,bad,{verifiedAt}));}
 });
 test('freshness is relative to original verifiedAt; stale/future/malformed captures and approvals are rejected',()=>{
  const base=baseline(),input=makeFinanceIntent(base);
  for(const mutate of [v=>v.parity.checkedAt='2026-12-08T06:44:59.000Z',v=>v.parity.checkedAt='2026-12-08T07:01:01.000Z',v=>v.parity.checkedAt='invalid',v=>v.parity.checkedAt='2026-12-08T07:00:00Z',v=>v.review.approvedAt='2026-12-08T06:58:59.000Z',v=>v.review.approvedAt='2026-12-08T07:01:01.000Z',v=>v.review.approvedAt='invalid']){const bad=copy(input);mutate(bad);repin(bad);assert.throws(()=>owner.appendFinanceProvider(base,bad,{verifiedAt}));}
  assert.throws(()=>owner.appendFinanceProvider(base,input,{verifiedAt:'2026-12-08T07:15:00.001Z'}),/freshness/);assert.throws(()=>owner.appendFinanceProvider(base,input,{verifiedAt:'invalid'}));
  const next=owner.appendFinanceProvider(base,input,{verifiedAt:'2026-12-08T07:15:00.000Z'});assert.equal(source.verifyRegistrySnapshot(next.snapshot),true);
 });
 test('same attempt cannot change parity/review/binding or cross operation kinds; no mutation on rejection',()=>{
  const base=baseline(),input=makeFinanceIntent(base),first=owner.appendFinanceProvider(base,input,{verifiedAt}),before=copy(first.snapshot);
  for(const mutate of [v=>v.parity.revision++,v=>v.parity.configDigest='f'.repeat(64),v=>v.review.reviewFile='synthetic_other_review_0001',v=>v.binding.administrator=v.review.reviewOwner='other@example.test']){const bad=copy(input);mutate(bad);repin(bad);assert.throws(()=>owner.appendFinanceProvider(first.snapshot,bad,{verifiedAt}),/attempt_conflict/);}
  const draft=makeIntent(base,{attempt:input.attempt});assert.throws(()=>owner.appendNewTripDraft(first.snapshot,draft,{verifiedAt}));const created=owner.appendNewTripDraft(base,draft,{verifiedAt});assert.throws(()=>owner.appendFinanceProvider(created.snapshot,input,{verifiedAt}),/attempt_conflict/);
  const route=makeRouteIntent(base,{attempt:input.attempt});assert.throws(()=>owner.appendReviewedRoute(first.snapshot,route,{verifiedAt}),/attempt_conflict/);const routed=owner.appendReviewedRoute(base,route,{verifiedAt});assert.throws(()=>owner.appendFinanceProvider(routed.snapshot,input,{verifiedAt}),/attempt_conflict/);assert.deepEqual(first.snapshot,before);
 });
 test('replay rejects corrupted/reordered/duplicated suffix, stale route and fabricated projection',()=>{
  const base=baseline(),input=makeFinanceIntent(base),first=owner.appendFinanceProvider(base,input,{verifiedAt}),draft=owner.appendNewTripDraft(first.snapshot,makeIntent(first.snapshot),{verifiedAt});
  for(const mutate of [a=>a.ownerUpdates.entries[0].parity.revision++,a=>a.ownerUpdates.entries[0].afterRoute.finance.cell='C3',a=>a.ownerUpdates.entries[0].verifiedAt='2026-12-08T08:00:00.000Z',a=>a.ownerUpdates.entries[0].kind='generic-route',a=>a.ownerUpdates.entries.push(copy(a.ownerUpdates.entries[0])),a=>a.ownerUpdates.entries[0].review.extra=true]){const bad=copy(draft.snapshot.archive);mutate(bad);assert.throws(()=>source.prepareRegistrySnapshot(bad));}
  // Non-overlapping drafts commute; overlapping reviewed route order must not.
  const route=owner.appendReviewedRoute(first.snapshot,makeRouteIntent(first.snapshot),{verifiedAt}),reordered=copy(route.snapshot.archive);reordered.ownerUpdates.entries.reverse();assert.throws(()=>source.prepareRegistrySnapshot(reordered),/route_stale/);
  const routed=owner.appendReviewedRoute(base,makeRouteIntent(base),{verifiedAt});assert.throws(()=>owner.appendFinanceProvider(routed.snapshot,input,{verifiedAt}),/route_stale/);
  const fake=copy(first.snapshot);delete fake.projection.routes[0].finance.provider;assert.throws(()=>owner.findFinanceProvider(fake,input));
 });
 test('existing evidence/archive limits apply without pruning source or journal records',()=>{
  const base=baseline(),input=makeFinanceIntent(base),first=owner.appendFinanceProvider(base,input,{verifiedAt});
  const many=copy(first.snapshot.archive);many.ownerUpdates.entries=Array(owner.MAX_OWNER_UPDATES+1).fill(many.ownerUpdates.entries[0]);assert.throws(()=>source.prepareRegistrySnapshot(many),/evidence_limit/);
  const oversized=copy(input);oversized.review.reviewFile='x'.repeat(150000);oversized.requestDigest=requestDigest(oversized);assert.throws(()=>owner.appendFinanceProvider(base,oversized,{verifiedAt}));assert.deepEqual(first.snapshot.archive.registry,base.archive.registry);
 });
 test('native RegistryOwner CAS accepts the journal through existing validation and rejects a stale concurrent source commit',async()=>{
  const {createMockD1}=await import('./helpers/mock-d1.mjs'),{createRegistryOwner}=await import('../worker/registry.mjs'),fs=require('node:fs'),path=require('node:path');
  const db=createMockD1();try{
   db.sqlite.exec(fs.readFileSync(path.join(__dirname,'../worker/migrations/0007_registry.sql'),'utf8'));
   const store=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:source.verifyRegistrySnapshot}),base=baseline();await store.prepare(base,{expectedRevision:null});await store.transition({from:'prepared',to:'active',expectedRevision:0});
   const changed=owner.appendFinanceProvider(base,makeFinanceIntent(base),{verifiedAt});await store.commit(changed.snapshot,{expectedRevision:1});
   const read=await store.readArchiveSnapshot({revision:2});assert.deepEqual(read.snapshot,changed.snapshot);
   await assert.rejects(()=>store.commit(base,{expectedRevision:1}),/stale/);assert.deepEqual((await store.readArchiveSnapshot({revision:2})).snapshot,changed.snapshot);
  }finally{db.close();}
 });
}
module.exports={baseline,makeFinanceIntent,requestDigest};if(require.main===module)run();
