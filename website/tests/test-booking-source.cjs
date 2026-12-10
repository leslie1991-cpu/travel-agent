const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const booking=require('../scripts/booking-source.cjs');
const clone=structuredClone;
function source(rows){
 const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'];
 const stages=Object.fromEntries(names.map(name=>[name,families[name].prepare(rows,'example')]));
 const {manifest,tables}=reader.prepare(rows,'example',stages);
 return {sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(row=>row[11]==='finances')[12])};
}
function context(packet){return {registry:{trip:'example',revision:3,digest:digest('registry')},source:{workbook:'synthetic-workbook',manifestDigest:digest(packet.manifest),capturedAt:'2026-12-09T00:00:00.000Z'},expectedHead:null,provenance:{evidenceDigest:digest('evidence'),reviewDigest:digest('review')},managed:{current:null},includePublicFlightDetails:true};}
function change(rows,name,fn){const row=rows.find(r=>r[11]===name),value=JSON.parse(row[12]);fn(value);row[12]=JSON.stringify(value);}
function config(rows,name,value){const row=Array(30).fill('');row[11]=name;row[12]=JSON.stringify(value);rows.push(row);}
const rows=tripRows(0);
config(rows,'bookingChecklist',{asOf:'2098-12-01',items:[{id:'cancelled-example',category:'food',name:['Cancelled reservation','已取消预订'],date:'2099-01-01',status:'cancelled',bookingOpens:null,record:null,documents:[{name:['Confirmation','确认'],status:'missing'}]},{id:'flight-example',category:'flight',name:['Flight','航班'],date:'2099-01-01',status:'pending_confirmation',record:{kind:'flight',date:'2099-01-01',number:JSON.parse(rows.find(r=>r[11]==='bookings')[12]).flights[0].number},documents:null}],categoryOrder:null,completionRules:null});
config(rows,'planning',{items:[{id:'kept-plan',name:['Retained plan','保留计划'],status:'deferred',reason:['Later','稍后'],sources:['https://example.org/planning']}]});
let packet=source(rows),ctx=context(packet),before=clone({packet,ctx}),prepared=booking.prepare(packet,ctx);
assert.equal(booking.verify(prepared,packet,ctx),true);assert.deepEqual({packet,ctx},before,'No input mutation');
assert.deepEqual(prepared.private.sections,((model)=>Object.fromEntries(['bookings','bookingChecklist','stays'].map(name=>[name,model.sections[name]])))(require('../scripts/entity-sheet-source.cjs').compile(packet).source));
assert.ok(JSON.stringify(prepared.private).includes('private-metadata-payment'));
assert.ok(!JSON.stringify(prepared.public).includes('private-metadata-payment'));
assert.ok(!JSON.stringify(prepared.public).includes('private-voucher.pdf'));
assert.equal(prepared.private.sections.bookingChecklist.items[0].status,'cancelled');
assert.equal(prepared.private.sections.bookingChecklist.items[0].documents[0].status,'missing');
assert.equal(prepared.private.sections.bookingChecklist.items[1].documents,null);
assert.ok(!Object.hasOwn(prepared.private.sections,'planning'));
for(const name of ['Planning Items','Planning Sources','Deferred Items','Deferred Sources'])assert.equal(prepared.private.families.bookingRecords.tables[name].length,1);
assert.deepEqual(prepared.private.families.flights.bindings,packet.manifest.families.flights.bindings);
assert.deepEqual(prepared.private.families.stays.bindings,packet.manifest.families.stays.bindings);
for(const mutate of [v=>v.extra=true,v=>v.private.sections.bookings.flights.reverse(),v=>v.private.families.flights.bindings.extra={},v=>v.private.families.stays.tables.Stays[0].push('Unknown'),v=>v.public.sections.bookings.hotel.voucher='private',v=>v.source.contextDigest=digest('other'),v=>v.context.registry.revision++,v=>v.digest=digest('bad')]){const invalid=clone(prepared);mutate(invalid);assert.throws(()=>booking.verify(invalid,packet,ctx));}
for(const mutate of [v=>v.registry.revision++,v=>v.expectedHead={revision:1,digest:digest('newer')},v=>v.source.capturedAt='2026-12-09T01:00:00.000Z',v=>v.provenance.reviewDigest=digest('different')]){const newer=clone(ctx);mutate(newer);assert.throws(()=>booking.verify(prepared,packet,newer));}
assert.throws(()=>booking.prepare(packet,{...ctx,unexpected:true}));
assert.throws(()=>booking.prepare(packet,{...ctx,includePublicFlightDetails:false}),'Existing public flight-detail exception must be explicitly enabled');
assert.throws(()=>booking.prepare(packet,{...ctx,source:{...ctx.source,manifestDigest:digest('wrong')}}));
// Nullable parents, empty lists, absent fields and private document references
// remain distinct. Original URLs are neither fetched nor rewritten.
for(const value of [null,[]]){const next=clone(rows);change(next,'bookings',b=>{b.hotel=null;b.documents=value;b.paymentReceipts=[];delete b.flights[0].travellers[0].checkedBaggage;});const p=source(next),result=booking.prepare(p,context(p));assert.deepEqual(result.private.sections.bookings.documents,value);assert.equal(result.private.sections.bookings.hotel,null);assert.ok(!Object.hasOwn(result.private.sections.bookings.flights[0].travellers[0],'checkedBaggage'));}
const docs=clone(rows);change(docs,'bookings',b=>{b.documents=[{name:['Private itinerary','私人行程'],category:'hotel',status:'available',url:'https://drive.google.com/file/d/synthetic-doc/view'}];});const dp=source(docs),dr=booking.prepare(dp,context(dp));assert.equal(dr.private.sections.bookings.documents[0].url,'https://drive.google.com/file/d/synthetic-doc/view');assert.ok(!JSON.stringify(dr.public).includes('synthetic-doc'));
const absent=clone(rows);change(absent,'bookings',b=>{delete b.documents;delete b.paymentReceipts;});const ap=source(absent),ar=booking.prepare(ap,context(ap));assert.ok(!Object.hasOwn(ar.private.sections.bookings,'documents'));assert.ok(!Object.hasOwn(ar.private.sections.bookings,'paymentReceipts'));
const staleTables=clone(packet);staleTables.tables.Passengers[1][staleTables.tables.Passengers[0].indexOf('Flight ID')]='orphan';assert.throws(()=>booking.prepare(staleTables,ctx));
// Full source/dependency validation is retained, rather than checking only the
// extracted three sections. Unknown source fields and orphan links refuse.
for(const mutate of [r=>change(r,'bookings',b=>b.extra='unknown'),r=>change(r,'bookingChecklist',c=>c.items[1].record.number='UNKNOWN')]){const bad=clone(rows);mutate(bad);assert.throws(()=>source(bad));}
const changed=clone(rows);change(changed,'bookings',b=>b.flights[0].route='Changed departure → Sample airport');const cp=source(changed),cc=context(cp);cc.expectedHead={revision:0,digest:prepared.bookingDigest};cc.managed.current={v:1,trip:'example',mode:'active',revision:3,payload:prepared.public.managed};
const updated=booking.prepare(cp,cc);assert.equal(updated.public.managed.source.revision,prepared.public.managed.source.revision+1);assert.notEqual(updated.public.managed.source.digest,prepared.public.managed.source.digest);assert.equal(updated.public.expectedManagedHeadDigest,digest(cc.managed.current));assert.throws(()=>booking.verify(prepared,cp,cc));
const managedRuntime=clone(prepared.public.managed.runtime);managedRuntime.sections.arrival['2099-01-01'].cityGuide.overview[0]+=' Current managed reading.';
const currentManaged=require('../scripts/managed-catalog-source.cjs').prepareManagedPayload(managedRuntime,{trip:'example',includePublicFlightDetails:true});
const retainedContext=clone(cc);retainedContext.managed.current.payload=currentManaged;
const retained=booking.prepare(cp,retainedContext);assert.match(retained.public.managed.runtime.sections.arrival['2099-01-01'].cityGuide.overview[0],/Current managed reading/,'Booking update preserves current managed values over stale source');
const prose=clone(rows);prose[1][9]+=' changed context';const pp=source(prose);assert.throws(()=>booking.verify(prepared,pp,context(pp)));
console.log('Pure booking packet passed: full private/public roundtrip, stable original families, privacy/documents/nulls/cancelled records, dependency validation, strict context/head drift and coherent managed refresh; no IO or writes.');

// Explicit owner reconciliation supports changed managed text/checklist while
// retaining the real native current-head digest and normal source verification.
const reconcile=require('../scripts/managed-catalog-reconcile.cjs');
const runtimeOf=p=>JSON.parse(JSON.stringify(require('../scripts/entity-sheet-source.cjs').compile(p).public.trips.example));
function reviewedContext(p,current,beforeRuntime){
 const c=context(p);c.managed.current=clone(current);
 const afterRuntime=runtimeOf(p),review={...reconcile.describeManagedReconciliation(beforeRuntime,afterRuntime,current,{trip:'example'}),evidenceDigest:digest('scoped-source-evidence'),reviewDigest:digest('independent-review')};
 const r={beforeRuntime:clone(beforeRuntime),review};
 if(digest(beforeRuntime.sections.bookingChecklist??null)!==digest(afterRuntime.sections.bookingChecklist??null))r.checklistSourceReview={v:1,trip:'example',beforeChecklistDigest:digest(beforeRuntime.sections.bookingChecklist??null),afterChecklistDigest:digest(afterRuntime.sections.bookingChecklist??null),reviewDigest:digest('checklist-review')};
 c.managed.reconciliation=r;return c;
}
const reviewRows=clone(rows);change(reviewRows,'arrival 2099-01-01',v=>v.cityGuide.overview[0]+=' Reviewed new guide.');change(reviewRows,'bookingChecklist',v=>v.items[1].status='confirmed');
const reviewSource=source(reviewRows),originalRuntime=runtimeOf(packet),realCurrent={v:1,trip:'example',mode:'active',revision:4,payload:prepared.public.managed};
const reviewContext=reviewedContext(reviewSource,realCurrent,originalRuntime),reviewPrepared=booking.prepare(reviewSource,reviewContext);
assert.equal(booking.verify(reviewPrepared,reviewSource,reviewContext),true);
assert.match(reviewPrepared.public.managed.runtime.sections.arrival['2099-01-01'].cityGuide.overview[0],/Reviewed new guide/);
assert.equal(reviewPrepared.public.sections.bookingChecklist.items[1].status,'confirmed');
assert.equal(reviewPrepared.public.expectedManagedHeadDigest,digest(realCurrent));
for(const mutate of [c=>c.managed.reconciliation.review.managedDelta=[],c=>c.managed.reconciliation.review.afterRuntimeDigest=digest('bad'),c=>delete c.managed.reconciliation.checklistSourceReview,c=>c.managed.reconciliation.unreviewed=true,c=>c.managed.generatedTranslations=[],c=>c.managed.current=null,c=>c.includePublicFlightDetails=false]){const bad=clone(reviewContext);mutate(bad);assert.throws(()=>booking.prepare(reviewSource,bad));}
const protectedRows=clone(reviewRows);change(protectedRows,'bookings',v=>v.flights[0].route='Protected flight change → Airport');
const protectedSource=source(protectedRows),protectedContext=reviewedContext(protectedSource,realCurrent,originalRuntime);assert.throws(()=>booking.prepare(protectedSource,protectedContext),/Protected section/);
const handpatched=clone(reviewPrepared);handpatched.public.managed.runtime.sections.arrival['2099-01-01'].cityGuide.overview[0]+=' Unreviewed';assert.throws(()=>booking.verify(handpatched,reviewSource,reviewContext));
// Run the real booking store composition with SQLite/native batch. Its ordinary
// verifier rederives the reconciled payload and commits catalog+bookings+proof
// together while keeping booking authority PREPARED.
(async()=>{
 const {readFileSync}=require('node:fs');
 const {createMockD1}=await import('./helpers/mock-d1.mjs');
 const {createBookingRecords}=await import('../worker/booking-records.mjs');
 const {createManagedCatalogStore}=await import('../worker/managed-catalog.mjs');
 const {createCatalogProvenance}=await import('../worker/catalog-provenance.mjs');
 const db=createMockD1();
 try{
  for(const f of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(require('node:path').join(__dirname,'../worker/migrations',f),'utf8'));
  db.sqlite.prepare('INSERT INTO registry_snapshots VALUES(0,?,?,?,?,?,?,?,0)').run(JSON.stringify({registryId:'synthetic-registry-identity',digest:ctx.registry.digest}),'b'.repeat(64),'c'.repeat(64),1,1,'d'.repeat(64),'e'.repeat(64));db.sqlite.exec("INSERT INTO registry_head VALUES(1,'active',3,0,NULL)");
  const validateRuntime=(r,c)=>require('../scripts/managed-catalog-source.cjs').verifyManagedRuntime(r,c,{includePublicFlightDetails:true});
  const catalog=createManagedCatalogStore(db,{validateRuntime});let head=await catalog.commit('example',null,prepared.public.managed);head=await catalog.setMode('example',{revision:head.revision,sourceRevision:head.source.revision,managedRevision:head.managed.revision},'active');
  const proof={feedRevision:digest('feed'),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'},provenance=createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});
  await provenance.bind('example',{catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:3,provenanceRevision:null},proof);
  const nativeSource=JSON.parse(JSON.stringify(reviewSource)),nativeHead={v:1,trip:'example',mode:head.mode,revision:head.revision,payload:head.payload},nativeContext=reviewedContext(nativeSource,nativeHead,originalRuntime),nativePacket=booking.prepare(nativeSource,nativeContext);
  const store=createBookingRecords(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true,validatePacket:(p,s,c)=>booking.verify(p,s,c),loadSource:async()=>({sourcePacket:nativeSource,context:nativeContext}),validateRuntime,validateActivation:async()=>true});
  const beforeBatches=db.batches.length,saved=await store.commit(nativePacket,{provenance:proof});
  assert.equal(db.batches.length,beforeBatches+1);assert.equal(saved.mode,'prepared');
  const afterHead=await catalog.load('example');assert.deepEqual(afterHead.payload,nativePacket.public.managed);assert.equal(afterHead.mode,'active');
  const bound=await provenance.readActive('example',{catalogRevision:afterHead.revision,version:afterHead.version,runtimeChecksum:afterHead.runtimeChecksum,sourceRevision:afterHead.source.revision,sourceDigest:afterHead.source.digest,managedRevision:afterHead.managed.revision,managedDigest:afterHead.managed.digest,registryRevision:3,provenanceRevision:0});assert.equal(bound.feedRevision,proof.feedRevision);
  assert.deepEqual((await store.load('example')).packet,nativePacket);
  console.log('Reconcile-aware booking preparation passed exact review/checklist/real-head guards and one SQLite atomic catalog+booking+provenance journey.');
 }finally{db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

// Cold processes prove either public pure entry point can be preloaded first;
// same-process cache state previously hid a circular partial-exports failure.
if(process.env.EMILIE_BOOKING_LOAD_ORDER_CHILD!=='1'){
 const {spawnSync}=require('node:child_process'),path=require('node:path');
 for(const [preload,test]of [['prepare-source-catalog-refresh.cjs','test-managed-catalog-reconcile.cjs'],['managed-catalog-reconcile.cjs','test-booking-source.cjs']]){
  const result=spawnSync(process.execPath,['-r',path.join(__dirname,'../scripts',preload),path.join(__dirname,test)],{encoding:'utf8',env:{...process.env,EMILIE_BOOKING_LOAD_ORDER_CHILD:'1'},timeout:30000});
  assert.equal(result.status,0,'Cold load order '+preload+': '+result.stdout+result.stderr);
 }
 console.log('Cold-process refresh-first and reconciler-first load-order regressions passed.');
}

// Pinned same-repository media URLs already in the current catalog authorize
// their exact local asset alias without changing URLs or consulting a filesystem.
const revision='a'.repeat(40),prefix='https://raw.githubusercontent.com/leslie1991-cpu/travel-agent/'+revision+'/website/dist',asset='/images/jp3/kobe-2.webp';
const aliasCurrent={payload:{runtime:{images:{one:{path:prefix+asset},duplicate:{path:asset},external:{path:'https://example.org/other.webp'}}}}},aliasBefore=clone(aliasCurrent);
const aliases=booking.currentStoredAssetPaths(aliasCurrent);assert.deepEqual(aliases,[asset]);assert(Object.isFrozen(aliases));assert.deepEqual(aliasCurrent,aliasBefore,'No canonical URL rewrite');
for(const url of [prefix.replace('raw.githubusercontent.com','example.org')+asset,prefix.replace('leslie1991-cpu','another-owner')+asset,prefix.replace('/travel-agent/','/another-repo/')+asset,prefix.replace(revision,'main')+asset,prefix.replace(revision,'a'.repeat(39))+asset,prefix+asset+'?v=1',prefix+asset+'#x',prefix+'/images/../secret.webp',prefix+'/images/%2e%2e/secret.webp',prefix+'/images//extra.webp',prefix+'/images/./extra.webp',prefix.replace('https://','https://user@')+asset,prefix.replace('https://','http://')+asset,prefix.replace('.com/','.com:443/')+asset,prefix+'/other/secret.webp'])assert.deepEqual(booking.currentStoredAssetPaths({payload:{runtime:{images:{test:{path:url}}}}}),[],'Unrelated/unpinned/ambiguous URLs grant no local authority: '+url);
const aliasImages=Object.fromEntries(Object.entries(prepared.public.managed.runtime.images).map(([key,image])=>[key,{...image,path:image.path?.startsWith('/images/')?prefix+image.path:image.path}]));
const portablePaths=booking.currentStoredAssetPaths({payload:{runtime:{images:aliasImages}}});
const filesystem=require('node:fs'),originalExists=filesystem.existsSync;let filesystemCalls=0;filesystem.existsSync=()=>{filesystemCalls++;throw Error('Unexpected portable asset filesystem access');};
try{
 const entitySource=require('../scripts/entity-sheet-source.cjs');
 const portable=entitySource.compile(packet,{storedAssetPaths:portablePaths});
 const originalPaths=Object.freeze(Object.values(prepared.public.managed.runtime.images).map(x=>x.path).filter(x=>x.startsWith('/')));
 assert.equal(digest(portable.source),digest(entitySource.compile(packet,{storedAssetPaths:originalPaths}).source));
 assert.equal(filesystemCalls,0);
}finally{filesystem.existsSync=originalExists;}

assert.throws(()=>require('../scripts/entity-sheet-source.cjs').compile(packet,{storedAssetPaths:Object.freeze([])}),/outside trusted/,'Alias support cannot authorize paths absent from current catalog');
console.log('Pinned catalog media aliases passed: canonical same-repo path, no URL mutation/filesystem, strict unrelated/branch/traversal rejection and portable source compilation.');
