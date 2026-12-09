// Synthetic complete captures and blank-workbook evidence only. Export fixtures
// for the separately owned Worker service tests without running these tests.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {digest}=require('../scripts/itinerary-diff.cjs');
const source=require('../scripts/managed-registry-source.cjs'),owner=require('../scripts/registry-owner-updates.cjs'),workbook=require('../scripts/new-trip-workbook.cjs');
const registry=require('../scripts/registry-trips.cjs'),sheet=require('../scripts/registry-sheet.cjs'),profiles=require('../scripts/registry-users.cjs'),routes=require('../scripts/registry-service-routes.cjs');
const copy=structuredClone,registryId='synthetic_registry_workbook_0001',pin='a'.repeat(64),verifiedAt='2026-12-08T07:00:00.000Z';
function fixture(){
 const staged=registry.stage([['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],['example','EX','Example','示例','','Asia/Singapore','synthetic-trip-workbook']],[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename'],['older','OLD','Older','过去','','2020-01','older.pdf']],{now:0,tripDates:{example:{start:'2026-12-25',end:'2026-12-26'}}});
 const tables={Trips:[sheet.headers,...staged.rows.slice(1).map((row,i)=>[...row,...(i===0?['2026-12-24T16:00:00Z','2026-12-26T16:00:00Z']:['',''])])],Users:[profiles.headers.Users,['alex','Alex','亚力',''],['departed','Departed','旧成员','']],'Profile media':[profiles.headers['Profile media']],'Service routes':[routes.prismHeaders,['example','normalized-entity-tables-v1','Source layout','',pin,'Finance','B2','Disabled','Enabled','Disabled','Paused','prism']],'Trip Registry':registry.legacyRows(registry.read(staged.rows)).registry,'Past Trips':registry.legacyRows(registry.read(staged.rows)).pastTrips,'Website Schema':[['Field','Contract'],['Existing','保留']],Extra:[['Unknown existing metadata'],['keep exactly'],[],['',false,0,'manual Chinese 人工']]};
 tables.Trips[1][5]='Past';
 const metadata={spreadsheetId:registryId,properties:{timeZone:'UTC'},sheets:Object.entries(tables).map(([title,rows],index)=>({properties:{sheetId:index+1,title,gridProperties:{rowCount:rows.length,columnCount:rows[0].length}},retained:{hidden:false}}))};
 const values={spreadsheetId:registryId,valueRanges:Object.entries(tables).map(([name,rows])=>({range:"'"+name+"'!A1:Z1000",majorDimension:'ROWS',values:rows}))},formulas=copy(values);formulas.valueRanges.find(v=>v.range.includes("'Trip Registry'")).values=[tables['Trip Registry'][0],[sheet.compatibility['Trip Registry']]];
 return {registry:{metadata,values,formulas},participants:{example:{trip:'example',rows:[profiles.headers.Participants,['alex','2','unconfirmed'],['departed','1','attended']],manifestDigest:pin,reviewedBasePin:pin,source:'compact authoritative section',preservedEvidence:{notes:'Do not infer attendance'}}}};
}
function makeIntent(snapshot,patch={}){
 const value={attempt:'synthetic-owner-attempt-0001',binding:{administrator:'admin@example.test',registry:registryId},spec:{slug:'new-trip',code:'NEW',name:'New trip',nameZh:'新旅程',start:'2027-01-01',end:'2027-01-03',timezone:'Asia/Singapore',flag:'',participants:['alex','new-person']},newUsers:[{id:'new-person',name:'=Literal name',nameZh:'新人'}],workbook:'synthetic_new_workbook_0001',...copy(patch)};
 const users=[...snapshot.projection.users.map(u=>[u.id,u.name,u.nameZh,u.portrait]),...value.newUsers.map(u=>[u.id,u.name,u.nameZh,''])],media=snapshot.projection.media.map(m=>[m.id,m.url,m.alt,m.altZh,m.credit,m.sourceUrl]);
 const prepared=workbook.prepare(value.spec,{Users:[profiles.headers.Users,...users],'Profile media':[profiles.headers['Profile media'],...media]}),literal=Object.fromEntries(Object.entries(prepared.sheets).map(([name,rows])=>[name,rows.map(row=>row.map(cell=>cell===null?'':String(cell)))]));
 return {...value,requestDigest:digest({spec:value.spec,newUsers:value.newUsers,binding:value.binding}),templateDigest:digest(literal)};
}
function routeDigest(value){return digest(Object.fromEntries(Object.entries(value).filter(([key])=>!['attempt','requestDigest'].includes(key))));}
function makeRouteIntent(snapshot,patch={}){
 const beforeRoute=copy(snapshot.projection.routes[0]),afterRoute={...beforeRoute,manifestDigest:'b'.repeat(64)};
 const review={version:1,trip:beforeRoute.trip,beforeManifest:beforeRoute.manifestDigest,afterManifest:afterRoute.manifestDigest,beforeDigest:'c'.repeat(64),afterDigest:'d'.repeat(64),approval:{beforeDigest:'c'.repeat(64),afterDigest:'d'.repeat(64),approvedBy:'Synthetic owner',approvedAt:verifiedAt,changes:[{id:'plan:synthetic-stop',reason:'Explicit reviewed source update'}]}};
 const value={attempt:'synthetic-route-attempt-0001',binding:{administrator:'admin@example.test',registry:registryId},trip:beforeRoute.trip,workbook:beforeRoute.workbook,beforeRoute,afterRoute,review,history:[],actors:[],evidence:{beforeStateDigest:'1'.repeat(64),afterStateDigest:'2'.repeat(64),firstReadDigest:'3'.repeat(64),secondReadDigest:'4'.repeat(64),reviewDigest:digest(review),reviewOwner:'admin@example.test',reviewFile:'synthetic_review_file_0001',stagedBeforeFile:'synthetic_before_file_0001',stagedAfterFile:'synthetic_after_file_0001'},...copy(patch)};
 value.evidence.reviewDigest=digest(value.review);value.requestDigest=routeDigest(value);return value;
}
// Shape/integrity-valid retained journal for pin-chain tests. Full source
// operation replay remains the existing owner's separately tested acceptance.
function journal(beforeManifest,afterManifest,{index=0,actor='e'.repeat(64),state='committed'}={}){
 const request={v:1,trip:'example',attempt:'synthetic-schedule-'+String(index).padStart(6,'0'),before:'5'.repeat(64),action:{kind:'apply',operations:[{id:'synthetic-stop',kind:'skip'}]}};
 const record={v:2,kind:'structural-schedule',id:request.attempt,trip:'example',actor,requestHash:digest({request,actor}),createdAt:verifiedAt,request,operations:request.action.operations,inverse:[{id:'synthetic-stop',kind:'restore'}],undoOf:'',transition:{beforeSourceRevision:request.before,afterSourceRevision:'6'.repeat(64),beforeManifest,afterManifest,beforeDigest:'7'.repeat(64),afterDigest:'8'.repeat(64)},guards:[{table:'Plan',after:'9'.repeat(64)}]};
 return {...record,proof:digest(record),state};
}
function makeBoundsIntent(snapshot,{start,end,utc=false,attempt='synthetic-bounds-attempt-0001'}={}){
 const beforeTrip=copy(snapshot.projection.trips[0]),afterTrip={...beforeTrip,start:start??beforeTrip.start,end:end??'2026-12-27'};
 const derived=record=>({start:workbook.midnightUTC(record.start,record.timezone),endExclusive:workbook.midnightUTC(new Date(Date.parse(record.end+'T00:00:00Z')+86400000).toISOString().slice(0,10),record.timezone)});
 const afterProjection=copy(snapshot.projection);afterProjection.trips[0]=afterTrip;
 const value={attempt,binding:{administrator:'admin@example.test',registry:registryId},trip:beforeTrip.key,workbook:beforeTrip.spreadsheet,beforeTrip,afterTrip,utcBounds:utc?{before:derived(beforeTrip),after:derived(afterTrip)}:null,review:{v:1,trip:beforeTrip.key,workbook:beforeTrip.spreadsheet,beforeSourceDigest:snapshot.source.digest,beforeProjectionDigest:digest(snapshot.projection),afterProjectionDigest:digest(afterProjection),reviewOwner:'admin@example.test',reviewFile:'synthetic_bounds_review_0001',approvedAt:verifiedAt}};
 value.requestDigest=routeDigest(value);return value;
}
function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
function run(){
 test('reviewed date-only and UTC-backed bounds preserve all archive, roster, routes, profiles and stored statuses',()=>{
  for(const utc of [false,true]){
   const base=source.prepareRegistrySnapshot(fixture()),before=copy(base),input=makeBoundsIntent(base,{utc}),inputBefore=copy(input);freeze(base);freeze(input);
   const result=owner.appendTripBounds(base,input,{verifiedAt});assert.equal(result.replayed,false);assert.deepEqual(base,before);assert.deepEqual(input,inputBefore);
   assert.deepEqual(result.snapshot.archive.registry,before.archive.registry);assert.deepEqual(result.snapshot.archive.participants,before.archive.participants);
   assert.deepEqual(result.snapshot.projection,{...before.projection,trips:[input.afterTrip,...before.projection.trips.slice(1)]});
   assert.equal(result.snapshot.projection.trips[0].status,'Past');assert.equal(source.verifyRegistrySnapshot(result.snapshot),true);
   assert.deepEqual(result.snapshot.archive.ownerUpdates.entries,[{kind:'trip-bounds',...input,verifiedAt}]);
   assert.equal(result.receipt.beforeSourceDigest,base.source.digest);assert.equal(result.receipt.beforeTripDigest,digest(input.beforeTrip));assert.equal(result.receipt.afterTripDigest,digest(input.afterTrip));assert.equal(result.receipt.reviewDigest,digest(input.review));assert.equal(result.receipt.operationDigest,digest(result.snapshot.archive.ownerUpdates.entries[0]));
   assert.deepEqual(owner.findTripBounds(result.snapshot,input),result.receipt);assert.equal(owner.findTripBounds(base,input),null);
  }
 });
 test('bounds derive actual local midnights across DST and reject wrong inclusive or fixed-offset helpers',()=>{
  const archive=fixture();for(const capture of [archive.registry.values,archive.registry.formulas]){
   const row=capture.valueRanges.find(v=>v.range.startsWith("'Trips'")).values[1];row[3]='2027-03-13';row[4]='2027-03-14';row[11]='America/New_York';row[14]='2027-03-13T05:00:00Z';row[15]='2027-03-15T04:00:00Z';
   capture.valueRanges.find(v=>v.range.startsWith("'Trip Registry'")).values[1][5]='America/New_York';
  }
  // The original formula-only compatibility projection remains formula-only.
  archive.registry.formulas.valueRanges.find(v=>v.range.startsWith("'Trip Registry'")).values[1]=[sheet.compatibility['Trip Registry']];
  const base=source.prepareRegistrySnapshot(archive),input=makeBoundsIntent(base,{end:'2027-03-15',utc:true});
  assert.equal(input.utcBounds.before.endExclusive,'2027-03-15T04:00:00Z');assert.equal(input.utcBounds.after.endExclusive,'2027-03-16T04:00:00Z');assert.equal(source.verifyRegistrySnapshot(owner.appendTripBounds(base,input,{verifiedAt}).snapshot),true);
  for(const value of ['2027-03-15T04:00:00Z','2027-03-16T05:00:00Z','2027-03-16T04:00:00.000Z']){const bad=copy(input);bad.utcBounds.after.endExclusive=value;bad.requestDigest=routeDigest(bad);assert.throws(()=>owner.appendTripBounds(base,bad,{verifiedAt}),/bounds_utc/);}
 });
 test('date-only bounds reject nonexistent local midnight rather than inventing an end-exclusive instant',()=>{
  const archive=fixture();for(const capture of [archive.registry.values,archive.registry.formulas]){
   const row=capture.valueRanges.find(v=>v.range.startsWith("'Trips'")).values[1];row[3]='2011-12-27';row[4]='2011-12-28';row[11]='Pacific/Apia';row[14]='2011-12-27T10:00:00Z';row[15]='2011-12-29T10:00:00Z';
  }
  archive.registry.values.valueRanges.find(v=>v.range.startsWith("'Trip Registry'")).values[1][5]='Pacific/Apia';
  const base=source.prepareRegistrySnapshot(archive),input=makeBoundsIntent(base,{end:'2011-12-29'});assert.equal(input.utcBounds,null);
  assert.throws(()=>owner.appendTripBounds(base,input,{verifiedAt}),/midnight/);
 });
 test('bounds reject unrelated trip, metadata, membership and timezone edits even with rehashed requests',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeBoundsIntent(base),before=copy(base);
  for(const mutate of [v=>v.afterTrip.key='other',v=>v.afterTrip.code='OTHER',v=>v.afterTrip.name='Changed',v=>v.afterTrip.nameZh='改变',v=>v.afterTrip.status='Upcoming',v=>v.afterTrip.timezone='UTC',v=>v.afterTrip.recordType='archive',v=>v.afterTrip.spreadsheet='synthetic_other_workbook_0001',v=>v.afterTrip.filename='other.pdf',v=>v.afterTrip.flag='X',v=>v.afterTrip.month='2027-01',v=>v.afterTrip.websiteState='Not added',v=>v.afterTrip.participants=[],v=>v.memberships=[],v=>v.afterTrip=null,v=>v.afterTrip.start='2026-12-28',v=>v.afterTrip.end='2026-02-30',v=>v.afterTrip.end='2100-01-01',v=>v.afterTrip.end='',v=>v.afterTrip={...v.beforeTrip}]){
   const bad=copy(input);mutate(bad);bad.requestDigest=routeDigest(bad);assert.throws(()=>owner.appendTripBounds(base,bad,{verifiedAt}));
  }
  assert.deepEqual(base,before);
 });
 test('bounds evidence rejects unknown fields, invalid review bindings and every stale or invented digest',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeBoundsIntent(base,{utc:true});
  for(const mutate of [v=>v.review.beforeSourceDigest='0'.repeat(64),v=>v.review.beforeProjectionDigest='0'.repeat(64),v=>v.review.afterProjectionDigest='0'.repeat(64),v=>v.review.reviewOwner='other@example.test',v=>v.review.reviewFile='bad',v=>v.review.approvedAt='2026-12-08T07:01:01.000Z',v=>v.review.approvedAt='2026-02-30T00:00:00.000Z',v=>v.review.token='secret',v=>v.review.trip='other',v=>v.review.workbook='synthetic_other_workbook_0001',v=>v.review.v=2,v=>v.binding.registry='synthetic_other_registry_0001',v=>v.binding.administrator='other@example.test',v=>v.binding.role='owner',v=>v.trip='other',v=>v.workbook='synthetic_other_workbook_0001',v=>v.utcBounds.before.start='2026-12-25T00:00:00Z',v=>delete v.utcBounds.before,v=>v.utcBounds.after.extra=true,v=>v.utcBounds=[],v=>delete v.utcBounds]){
   const bad=copy(input);mutate(bad);bad.requestDigest=routeDigest(bad);assert.throws(()=>owner.appendTripBounds(base,bad,{verifiedAt}));
  }
  const bad=copy(input);bad.requestDigest='0'.repeat(64);assert.throws(()=>owner.appendTripBounds(base,bad,{verifiedAt}),/request_digest/);
  assert.throws(()=>owner.appendTripBounds(base,input,{verifiedAt:'invalid'}));
 });
 test('exact snapshot CAS requires renewal after unrelated drafts or routes; interleaved retries preserve all newer suffixes',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeBoundsIntent(base),draftInput=makeIntent(base),draft=owner.appendNewTripDraft(base,draftInput,{verifiedAt});
  assert.throws(()=>owner.appendTripBounds(draft.snapshot,input,{verifiedAt}),/source_stale/);
  const renewed=makeBoundsIntent(draft.snapshot),first=owner.appendTripBounds(draft.snapshot,renewed,{verifiedAt}),routeInput=makeRouteIntent(first.snapshot),routed=owner.appendReviewedRoute(first.snapshot,routeInput,{verifiedAt});
  const secondInput=makeBoundsIntent(routed.snapshot,{end:'2026-12-28',attempt:'synthetic-bounds-attempt-0002'}),second=owner.appendTripBounds(routed.snapshot,secondInput,{verifiedAt});
  const retry=owner.appendTripBounds(second.snapshot,renewed,{verifiedAt:'2036-01-01T00:00:00.000Z'});assert.equal(retry.replayed,true);assert.deepEqual(retry.snapshot,second.snapshot);assert.deepEqual(retry.receipt,first.receipt);assert.equal(second.receipt.index,3);
  assert.deepEqual(owner.findNewTripDraft(second.snapshot,draftInput),draft.receipt);assert.deepEqual(owner.findReviewedRoute(second.snapshot,routeInput),routed.receipt);assert.deepEqual(second.snapshot.archive.ownerUpdates.entries.slice(0,3),routed.snapshot.archive.ownerUpdates.entries);
  assert.throws(()=>owner.appendTripBounds(routed.snapshot,makeBoundsIntent(first.snapshot,{end:'2026-12-29',attempt:'synthetic-bounds-attempt-0003'}),{verifiedAt}),/source_stale/);
 });
 test('bounds retries and full replay reject changed attempts, reordered history, corruption or unproven after projections',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeBoundsIntent(base),first=owner.appendTripBounds(base,input,{verifiedAt});
  const changed=copy(input);changed.review.reviewFile='synthetic_other_review_0001';changed.requestDigest=routeDigest(changed);assert.throws(()=>owner.appendTripBounds(first.snapshot,changed,{verifiedAt}),/attempt_conflict/);
  const route=makeRouteIntent(base,{attempt:input.attempt});assert.throws(()=>owner.appendReviewedRoute(first.snapshot,route,{verifiedAt}),/attempt_conflict/);const routed=owner.appendReviewedRoute(base,route,{verifiedAt});assert.throws(()=>owner.appendTripBounds(routed.snapshot,input,{verifiedAt}),/attempt_conflict/);
  const draft=makeIntent(base,{attempt:input.attempt});assert.throws(()=>owner.appendNewTripDraft(first.snapshot,draft,{verifiedAt}));
  const next=owner.appendTripBounds(first.snapshot,makeBoundsIntent(first.snapshot,{start:'2026-12-24',end:'2026-12-28',attempt:'synthetic-bounds-attempt-0002'}),{verifiedAt});
  for(const mutate of [a=>a.ownerUpdates.entries.reverse(),a=>a.ownerUpdates.entries[0].afterTrip.end='2026-12-29',a=>a.ownerUpdates.entries[0].verifiedAt='invalid',a=>a.ownerUpdates.entries.push(copy(a.ownerUpdates.entries[0])),a=>a.ownerUpdates.entries[0].kind='trip-replace']){const bad=copy(next.snapshot.archive);mutate(bad);assert.throws(()=>source.prepareRegistrySnapshot(bad));}
  const fake=copy(next.snapshot);fake.projection.memberships[0].participation='planned';assert.throws(()=>owner.findTripBounds(fake,input));
 });
 test('bounds and finance journals compose sequentially while stale proposals cannot overwrite the newer provider',()=>{
  const {baseline,makeFinanceIntent}=require('./test-registry-finance-provider.cjs'),base=baseline(),oldBounds=makeBoundsIntent(base),finInput=makeFinanceIntent(base),fin=owner.appendFinanceProvider(base,finInput,{verifiedAt});
  assert.throws(()=>owner.appendTripBounds(fin.snapshot,oldBounds,{verifiedAt}),/source_stale/);
  const input=makeBoundsIntent(fin.snapshot),bounds=owner.appendTripBounds(fin.snapshot,input,{verifiedAt});assert.equal(bounds.snapshot.projection.routes[0].finance.provider,'prism');assert.deepEqual(owner.findFinanceProvider(bounds.snapshot,finInput),fin.receipt);assert.deepEqual(bounds.snapshot.archive.ownerUpdates.entries[0],fin.snapshot.archive.ownerUpdates.entries[0]);
  const reverseBounds=owner.appendTripBounds(base,oldBounds,{verifiedAt}),reverse=owner.appendFinanceProvider(reverseBounds.snapshot,makeFinanceIntent(reverseBounds.snapshot),{verifiedAt});assert.deepEqual(owner.findTripBounds(reverse.snapshot,oldBounds),reverseBounds.receipt);assert.deepEqual(reverse.snapshot.projection.trips,bounds.snapshot.projection.trips);
  const conflicting=makeFinanceIntent(base,{attempt:oldBounds.attempt});assert.throws(()=>owner.appendFinanceProvider(reverseBounds.snapshot,conflicting,{verifiedAt}),/attempt_conflict/);
 });
 test('native RegistryOwner CAS stores bounded revisions, preserves suffix and refuses stale concurrent writes',async()=>{
  const {createMockD1}=await import('./helpers/mock-d1.mjs'),{createRegistryOwner}=await import('../worker/registry.mjs'),fs=require('node:fs'),path=require('node:path');
  const db=createMockD1();try{
   db.sqlite.exec(fs.readFileSync(path.join(__dirname,'../worker/migrations/0007_registry.sql'),'utf8'));
   const store=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:source.verifyRegistrySnapshot}),base=source.prepareRegistrySnapshot(fixture());
   await store.prepare(base,{expectedRevision:null});await store.transition({from:'prepared',to:'active',expectedRevision:0});
   const changed=owner.appendTripBounds(base,makeBoundsIntent(base,{utc:true}),{verifiedAt});await store.commit(changed.snapshot,{expectedRevision:1});
   assert.deepEqual((await store.readArchiveSnapshot({revision:2})).snapshot,changed.snapshot);
   const newer=owner.appendTripBounds(changed.snapshot,makeBoundsIntent(changed.snapshot,{end:'2026-12-28',attempt:'synthetic-bounds-attempt-0002'}),{verifiedAt});await store.commit(newer.snapshot,{expectedRevision:2});
   await assert.rejects(()=>store.commit(changed.snapshot,{expectedRevision:2}),/stale/);assert.deepEqual((await store.readArchiveSnapshot({revision:3})).snapshot,newer.snapshot);
  }finally{db.close();}
 });
 test('append preserves the full original capture, original statuses/order/routes and adds only one unrenderable draft/user/membership',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),before=copy(base),input=makeIntent(base);freeze(base);freeze(input);const result=owner.appendNewTripDraft(base,input,{verifiedAt});
  assert.equal(result.replayed,false);assert.deepEqual(base,before);assert.deepEqual(result.snapshot.archive.registry,before.archive.registry);assert.deepEqual(result.snapshot.archive.participants,before.archive.participants);assert.deepEqual(result.snapshot.projection.routes,before.projection.routes);assert.deepEqual(result.snapshot.projection.media,before.projection.media);
  assert.deepEqual(result.snapshot.projection.trips.slice(0,-1),before.projection.trips);assert.equal(result.snapshot.projection.trips[0].status,'Past');assert.equal(result.snapshot.projection.trips.at(-1).recordType,'draft');assert.equal(result.snapshot.projection.trips.at(-1).status,'Upcoming');assert.deepEqual(result.snapshot.projection.users.slice(0,-1),before.projection.users);assert.deepEqual(result.snapshot.projection.users.at(-1),{id:'new-person',name:'=Literal name',nameZh:'新人',portrait:''});
  assert.deepEqual(result.snapshot.projection.memberships.slice(0,before.projection.memberships.length),before.projection.memberships);assert.deepEqual(result.snapshot.projection.memberships.slice(-2),[{trip:'new-trip',user:'alex',order:1,participation:'planned'},{trip:'new-trip',user:'new-person',order:2,participation:'planned'}]);
  assert.equal(Object.hasOwn(result.snapshot.archive.participants,'new-trip'),false);assert(!JSON.stringify(result.snapshot.archive.ownerUpdates).includes('manifestDigest'));assert.equal(source.verifyRegistrySnapshot(result.snapshot),true);assert.equal(result.snapshot.source.digest,digest(result.snapshot.archive));
  assert.deepEqual(Object.keys(result.receipt).sort(),['v','kind','attempt','requestDigest','trip','workbook','templateDigest','operationDigest','index'].sort());assert.equal(result.receipt.index,0);assert.equal(result.receipt.operationDigest,digest(result.snapshot.archive.ownerUpdates.entries[0]));
 });
 test('exact retry returns the same immutable evidence/receipt without appending or changing verifiedAt/status',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeIntent(base),first=owner.appendNewTripDraft(base,input,{verifiedAt}),retry=owner.appendNewTripDraft(first.snapshot,input,{verifiedAt:'2028-01-01T00:00:00.000Z'});
  assert.equal(retry.replayed,true);assert.deepEqual(retry.snapshot,first.snapshot);assert.deepEqual(retry.receipt,first.receipt);assert.deepEqual(owner.findNewTripDraft(first.snapshot,input),first.receipt);retry.snapshot.archive.ownerUpdates.entries[0].spec.name='Changed';assert.equal(first.snapshot.archive.ownerUpdates.entries[0].spec.name,'New trip');
 });
 test('ordered append preserves every previous operation and returns original receipt after a later trip is added',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),firstInput=makeIntent(base),first=owner.appendNewTripDraft(base,firstInput,{verifiedAt}),secondInput=makeIntent(first.snapshot,{attempt:'synthetic-owner-attempt-0002',workbook:'synthetic_new_workbook_0002',spec:{...firstInput.spec,slug:'second-trip',code:'SECOND',participants:['departed','new-person']},newUsers:[]}),second=owner.appendNewTripDraft(first.snapshot,secondInput,{verifiedAt:'2027-01-02T00:00:00.000Z'});
  assert.equal(second.receipt.index,1);assert.deepEqual(second.snapshot.archive.ownerUpdates.entries.slice(0,1),first.snapshot.archive.ownerUpdates.entries);assert.deepEqual(second.snapshot.projection.trips.map(t=>t.key),['example','older','new-trip','second-trip']);assert.equal(second.snapshot.projection.trips.at(-1).status,'Current');assert.deepEqual(owner.findNewTripDraft(second.snapshot,firstInput),first.receipt);assert.equal(source.verifyRegistrySnapshot(second.snapshot),true);
 });
 test('same attempt cannot change request/binding/workbook/template and every new namespace collision fails without mutation',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeIntent(base),first=owner.appendNewTripDraft(base,input,{verifiedAt}),before=copy(first.snapshot);
  for(const change of [v=>v.workbook='synthetic_other_workbook_0001',v=>v.spec.name='Changed',v=>v.newUsers[0].name='Changed',v=>v.binding.administrator='other@example.test',v=>v.templateDigest='b'.repeat(64)]){const bad=copy(input);change(bad);bad.requestDigest=digest({spec:bad.spec,newUsers:bad.newUsers,binding:bad.binding});assert.throws(()=>owner.appendNewTripDraft(first.snapshot,bad,{verifiedAt}));}
  for(const patch of [{spec:{...input.spec,slug:'example'}},{spec:{...input.spec,code:'EX'}},{workbook:'synthetic-trip-workbook'},{workbook:'synthetic_new_workbook_0001',spec:{...input.spec,slug:'older'}}]){const bad=makeIntent(base,patch);assert.throws(()=>owner.appendNewTripDraft(base,bad,{verifiedAt}));}
  const bad=copy(input);bad.newUsers=[{id:'alex',name:'Overwrite','nameZh':'覆盖'}];bad.requestDigest=digest({spec:bad.spec,newUsers:bad.newUsers,binding:bad.binding});assert.throws(()=>owner.appendNewTripDraft(base,bad,{verifiedAt}),/user_conflict/);assert.deepEqual(first.snapshot,before);
 });
 test('strict evidence rejects private/unknown fields, dishonest template/binding/digest, malformed timestamps and unsupported operations',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeIntent(base),first=owner.appendNewTripDraft(base,input,{verifiedAt});
  for(const change of [v=>v.token='secret',v=>v.workbook=['synthetic_new_workbook_0001'],v=>v.requestDigest='a'.repeat(64),v=>v.templateDigest='a'.repeat(64),v=>v.binding.registry='synthetic_other_registry_0001',v=>v.newUsers[0].role='owner',v=>v.spec.participants.push('alex')]){const bad=copy(input);change(bad);assert.throws(()=>owner.appendNewTripDraft(base,bad,{verifiedAt}));}
  for(const value of [undefined,null,'2026-12-08','2026-02-30T00:00:00.000Z','2026-12-08T07:00:00Z',Date.now()])assert.throws(()=>owner.appendNewTripDraft(base,input,{verifiedAt:value}));
  for(const change of [a=>a.ownerUpdates.baseDigest='0'.repeat(64),a=>a.ownerUpdates.v=2,a=>a.ownerUpdates.entries[0].kind='profile-update',a=>a.ownerUpdates.entries[0].roles=['owner'],a=>a.ownerUpdates.entries.push(copy(a.ownerUpdates.entries[0])),a=>a.ownerUpdates.entries[0].templateDigest='0'.repeat(64),a=>a.ownerUpdates.entries[0].spec.name='Rewritten',a=>a.ownerUpdates.entries=[]]){const invalid=copy(first.snapshot.archive);change(invalid);assert.throws(()=>source.prepareRegistrySnapshot(invalid));}
 });
 test('replay rejects an unproven changed projection or original capture and exact retries never reset display profiles',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeIntent(base),first=owner.appendNewTripDraft(base,input,{verifiedAt});
  for(const change of [p=>p.users[0].name='Later name without provenance',p=>p.users.at(-1).nameZh='无来源',p=>p.memberships.at(-1).participation='attended',p=>p.trips.at(-1).recordType='trip',p=>p.routes=[]]){const invalid=copy(first.snapshot);change(invalid.projection);assert.throws(()=>owner.findNewTripDraft(invalid,input));}
  const archive=copy(first.snapshot.archive);archive.registry.metadata.properties.custom='Changed base';assert.throws(()=>source.prepareRegistrySnapshot(archive),/base_digest/);
  const changedBase=fixture();changedBase.registry.values.valueRanges.find(r=>r.range.startsWith("'Users'")).values[1][1]='Current valid Alex';changedBase.registry.formulas.valueRanges.find(r=>r.range.startsWith("'Users'")).values[1][1]='Current valid Alex';const current=source.prepareRegistrySnapshot(changedBase),currentInput=makeIntent(current),created=owner.appendNewTripDraft(current,currentInput,{verifiedAt}),retry=owner.appendNewTripDraft(created.snapshot,currentInput,{verifiedAt});assert.equal(retry.snapshot.projection.users[0].name,'Current valid Alex');
  assert.throws(()=>owner.replayOwnerUpdates({...base.projection,users:[]},first.snapshot.archive.ownerUpdates,{baseArchive:base.archive,registryId}),/base_projection/);
 });
 test('existing captured drafts and their original source evidence remain ordered and untouched',()=>{
  const archive=fixture(),spec={slug:'old-draft',code:'DRAFT',name:'Original draft',nameZh:'原有草稿',start:'2027-02-01',end:'2027-02-02',timezone:'Asia/Singapore',flag:'',participants:['departed']},row=workbook.registryRow(spec,'synthetic_existing_draft_0001',0);row[5]='Current';
  for(const capture of [archive.registry.values,archive.registry.formulas])capture.valueRanges.find(part=>part.range.startsWith("'Trips'")).values.push(copy(row));
  archive.participants['old-draft']={trip:'old-draft',rows:[profiles.headers.Participants,['departed',3,'unconfirmed']],manifestDigest:pin,reviewedBasePin:pin,source:'Existing reviewed captured draft roster'};
  const base=source.prepareRegistrySnapshot(archive),result=owner.appendNewTripDraft(base,makeIntent(base),{verifiedAt});assert.deepEqual(result.snapshot.projection.trips.map(t=>[t.key,t.status,t.recordType]),[['example','Past','trip'],['older','Past','archive'],['old-draft','Current','draft'],['new-trip','Upcoming','draft']]);assert.deepEqual(result.snapshot.archive.participants['old-draft'],archive.participants['old-draft']);assert.deepEqual(result.snapshot.projection.memberships.filter(m=>m.trip==='old-draft'),[{trip:'old-draft',user:'departed',order:3,participation:'unconfirmed'}]);
 });
 test('canonical adapter preserves stored status and leaves legacy sixteen-column validation unchanged',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeIntent(base),row=workbook.registryRow(input.spec,input.workbook,Date.parse(verifiedAt)),canonical=workbook.canonicalRegistryRow(input.spec,input.workbook,Date.parse(verifiedAt));assert.equal(row.length,16);assert.equal(canonical.length,14);assert.deepEqual(canonical,row.slice(0,14));canonical[5]='Past';assert.equal(workbook.validateCanonicalRegistry([workbook.canonicalRegistryHeaders,canonical],{now:0})[0].status,'Past');assert.throws(()=>workbook.validateRegistry([workbook.canonicalRegistryHeaders,canonical]));assert.equal(workbook.validateRegistry([workbook.registryHeaders,row]).length,1);
 });
 test('strict bounded append limits refuse oversized evidence without pruning original captures or operations',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeIntent(base),first=owner.appendNewTripDraft(base,input,{verifiedAt});
  const many=copy(first.snapshot.archive);many.ownerUpdates.entries=Array(owner.MAX_OWNER_UPDATES+1).fill(many.ownerUpdates.entries[0]);assert.throws(()=>source.prepareRegistrySnapshot(many),/evidence_limit/);
  const bad=copy(input);bad.spec.participants=Array.from({length:13},(_,i)=>'person-'+i);bad.requestDigest=digest({spec:bad.spec,newUsers:bad.newUsers,binding:bad.binding});assert.throws(()=>owner.appendNewTripDraft(base,bad,{verifiedAt}));
  const unsupported=copy(first.snapshot.archive);unsupported.ownerUpdates.entries[0].readBack='x'.repeat(65536);assert.throws(()=>source.prepareRegistrySnapshot(unsupported));assert.deepEqual(first.snapshot.archive.registry,base.archive.registry);
 });
 test('reviewed route changes only the manifest pin and preserves all original captures, data, flags and order',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),before=copy(base),input=makeRouteIntent(base);freeze(base);freeze(input);
  const result=owner.appendReviewedRoute(base,input,{verifiedAt});assert.equal(result.replayed,false);assert.deepEqual(base,before);
  assert.deepEqual(result.snapshot.archive.registry,before.archive.registry);assert.deepEqual(result.snapshot.archive.participants,before.archive.participants);
  assert.deepEqual(result.snapshot.projection,{...before.projection,routes:[input.afterRoute]});assert.equal(source.verifyRegistrySnapshot(result.snapshot),true);
  assert.deepEqual(result.snapshot.archive.ownerUpdates.entries[0],{kind:'reviewed-route',...input,verifiedAt});
  assert.deepEqual(result.receipt,{v:1,kind:'reviewed-route',attempt:input.attempt,requestDigest:input.requestDigest,trip:'example',workbook:input.workbook,beforeManifest:pin,afterManifest:'b'.repeat(64),reviewDigest:digest(input.review),operationDigest:digest(result.snapshot.archive.ownerUpdates.entries[0]),index:0});
  assert.deepEqual(owner.findReviewedRoute(result.snapshot,input),result.receipt);assert.equal(owner.findReviewedRoute(base,input),null);
 });
 test('exact reviewed-route retries survive later pins and interleaved drafts without rolling current authority back',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),one=makeRouteIntent(base),first=owner.appendReviewedRoute(base,one,{verifiedAt}),draftInput=makeIntent(first.snapshot),draft=owner.appendNewTripDraft(first.snapshot,draftInput,{verifiedAt});
  const two=makeRouteIntent(draft.snapshot,{attempt:'synthetic-route-attempt-0002'});two.afterRoute.manifestDigest='f'.repeat(64);two.review.afterManifest=two.afterRoute.manifestDigest;two.evidence.reviewDigest=digest(two.review);two.requestDigest=routeDigest(two);
  const second=owner.appendReviewedRoute(draft.snapshot,two,{verifiedAt}),retry=owner.appendReviewedRoute(second.snapshot,one,{verifiedAt:'2028-01-01T00:00:00.000Z'});
  assert.equal(retry.replayed,true);assert.deepEqual(retry.receipt,first.receipt);assert.deepEqual(retry.snapshot,second.snapshot);assert.equal(retry.snapshot.projection.routes[0].manifestDigest,'f'.repeat(64));assert.equal(second.receipt.index,2);
  assert.deepEqual(owner.findNewTripDraft(second.snapshot,draftInput),draft.receipt);assert.deepEqual(second.snapshot.archive.ownerUpdates.entries.slice(0,2),draft.snapshot.archive.ownerUpdates.entries);
  const unchanged=makeRouteIntent(second.snapshot,{attempt:'synthetic-route-attempt-0003'});unchanged.afterRoute.manifestDigest=unchanged.beforeRoute.manifestDigest;unchanged.review.afterManifest=unchanged.beforeRoute.manifestDigest;unchanged.evidence.reviewDigest=digest(unchanged.review);unchanged.requestDigest=routeDigest(unchanged);
  const contentOnly=owner.appendReviewedRoute(second.snapshot,unchanged,{verifiedAt});assert.deepEqual(contentOnly.snapshot.projection,second.snapshot.projection);assert.equal(contentOnly.snapshot.archive.ownerUpdates.entries.length,4);
 });
 test('journal-derived current pin is validated from retained root, including ordered checkpoints and actors',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeRouteIntent(base),effective='f'.repeat(64);
  input.history=[journal(pin,effective),journal(effective,pin,{index:1}),journal(pin,effective,{index:2})];input.actors=['e'.repeat(64)];input.review.beforeManifest=effective;input.evidence.reviewDigest=digest(input.review);input.requestDigest=routeDigest(input);
  const result=owner.appendReviewedRoute(base,input,{verifiedAt});assert.deepEqual(result.snapshot.archive.ownerUpdates.entries[0].history,input.history);assert.deepEqual(result.snapshot.archive.participants,base.archive.participants);
  for(const mutate of [v=>v.history[0].proof='0'.repeat(64),v=>v.history.push(copy(v.history[0])),v=>v.actors=['0'.repeat(64)],v=>v.history[2].trip='other',v=>v.history=[],v=>v.actors=[],v=>v.history[2]=journal('0'.repeat(64),effective,{index:2})]){
   const bad=copy(input);mutate(bad);bad.requestDigest=routeDigest(bad);assert.throws(()=>owner.appendReviewedRoute(base,bad,{verifiedAt}));
  }
  const noHistory=makeRouteIntent(base);noHistory.actors=['e'.repeat(64)];noHistory.requestDigest=routeDigest(noHistory);assert.throws(()=>owner.appendReviewedRoute(base,noHistory,{verifiedAt}),/history/);
 });
 test('route scope, private evidence, review bindings and source baseline reject all unapproved changes',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeRouteIntent(base),before=copy(base);
  for(const mutate of [v=>v.afterRoute.quiz='Enabled',v=>v.afterRoute.reviewState='Ready',v=>v.afterRoute.finance.provider='other',v=>v.afterRoute.workbook='synthetic_other_workbook_0001',v=>v.afterRoute.trip='other',v=>v.afterRoute.registry='synthetic_other_registry_0001',v=>v.afterRoute.manifestSheet='Changed',v=>v.afterRoute.tablePrefix='Changed',v=>v.afterRoute.sourceFormat='other',v=>v.afterRoute.extra='unknown',v=>v.beforeRoute.manifestDigest='0'.repeat(64),v=>v.review.afterManifest='0'.repeat(64),v=>v.review.trip='other',v=>v.review.approval.afterDigest='0'.repeat(64),v=>v.evidence.reviewOwner='other@example.test',v=>v.evidence.reviewDigest='0'.repeat(64),v=>v.evidence.reviewFile='not-a-file',v=>v.evidence.beforeStateDigest='not-a-digest',v=>v.evidence.token='private',v=>v.binding.registry='synthetic_other_registry_0001',v=>v.trip='other',v=>v.workbook='synthetic_other_workbook_0001',v=>v.requestDigest='0'.repeat(64)]){
   const bad=copy(input);mutate(bad);if(bad.requestDigest===input.requestDigest)bad.requestDigest=routeDigest(bad);assert.throws(()=>owner.appendReviewedRoute(base,bad,{verifiedAt}));
  }
  assert.deepEqual(base,before);
 });
 test('same attempt binds immutable route evidence across operation kinds, retaining later authorities',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeRouteIntent(base),first=owner.appendReviewedRoute(base,input,{verifiedAt}),before=copy(first.snapshot);
  for(const mutate of [v=>v.review.approval.approvedBy='Changed reviewer',v=>v.evidence.afterStateDigest='0'.repeat(64),v=>v.evidence.stagedAfterFile='synthetic_different_file_0001',v=>v.binding.administrator='other@example.test',v=>v.afterRoute.manifestDigest='0'.repeat(64)]){
   const bad=copy(input);mutate(bad);bad.evidence.reviewDigest=digest(bad.review);bad.requestDigest=routeDigest(bad);assert.throws(()=>owner.appendReviewedRoute(first.snapshot,bad,{verifiedAt}));
  }
  const draft=makeIntent(base,{attempt:input.attempt});assert.throws(()=>owner.appendNewTripDraft(first.snapshot,draft,{verifiedAt}));const created=owner.appendNewTripDraft(base,draft,{verifiedAt});assert.throws(()=>owner.appendReviewedRoute(created.snapshot,input,{verifiedAt}));
  assert.deepEqual(first.snapshot,before);
 });
 test('full replay rejects route suffix corruption, reordered operations and fabricated projections',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeRouteIntent(base),first=owner.appendReviewedRoute(base,input,{verifiedAt}),next=makeRouteIntent(first.snapshot,{attempt:'synthetic-route-attempt-0002'});next.afterRoute.manifestDigest='f'.repeat(64);next.review.afterManifest='f'.repeat(64);next.evidence.reviewDigest=digest(next.review);next.requestDigest=routeDigest(next);
  const second=owner.appendReviewedRoute(first.snapshot,next,{verifiedAt});
  for(const mutate of [a=>a.ownerUpdates.entries.reverse(),a=>a.ownerUpdates.entries[1].afterRoute.quiz='Enabled',a=>a.ownerUpdates.entries[1].evidence.afterStateDigest='0'.repeat(64),a=>a.ownerUpdates.entries[1].kind='route-admin',a=>a.ownerUpdates.entries.push(copy(a.ownerUpdates.entries[0]))]){const bad=copy(second.snapshot.archive);mutate(bad);assert.throws(()=>source.prepareRegistrySnapshot(bad));}
  const bad=copy(second.snapshot);bad.projection.routes[0].manifestDigest=pin;assert.throws(()=>owner.findReviewedRoute(bad,input));
 });
 test('route evidence limits reject oversized journals/reviews and preserve every prior record without pruning',()=>{
  const base=source.prepareRegistrySnapshot(fixture()),input=makeRouteIntent(base),first=owner.appendReviewedRoute(base,input,{verifiedAt}),oversized=makeRouteIntent(base);
  oversized.review.approval.changes=Array.from({length:40},(_,i)=>({id:'synthetic-'+i,reason:'x'.repeat(4000)}));oversized.evidence.reviewDigest=digest(oversized.review);oversized.requestDigest=routeDigest(oversized);assert.throws(()=>owner.appendReviewedRoute(base,oversized,{verifiedAt}),/evidence_limit/);
  const many=copy(first.snapshot.archive);many.ownerUpdates.entries=Array(owner.MAX_OWNER_UPDATES+1).fill(many.ownerUpdates.entries[0]);assert.throws(()=>source.prepareRegistrySnapshot(many),/evidence_limit/);
  const longJournal=makeRouteIntent(base);longJournal.history=Array.from({length:1001},(_,index)=>journal(pin,pin,{index}));longJournal.actors=['e'.repeat(64)];longJournal.requestDigest=routeDigest(longJournal);assert.throws(()=>owner.appendReviewedRoute(base,longJournal,{verifiedAt}));
  assert.deepEqual(first.snapshot.archive.registry,base.archive.registry);assert.deepEqual(first.snapshot.archive.participants,base.archive.participants);
 });
}
module.exports={makeBoundsIntent,fixture,makeIntent,makeRouteIntent,routeDigest,verifiedAt};if(require.main===module)run();
