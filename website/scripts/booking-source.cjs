// Pure owner-only preparation. No store, endpoint, authority switch or IO.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const entity=require('./entity-sheet-source.cjs');
const reader=require('./workbook-normalized-reader.cjs');
const managed=require('./managed-catalog-source.cjs');
const owned=['bookings','bookingChecklist','stays'];
const excludedTables=['Planning Items','Planning Sources','Deferred Items','Deferred Sources'];
const clone=value=>structuredClone(value);
function exact(value,keys,label){assert.ok(value&&typeof value==='object'&&!Array.isArray(value),label);assert.deepEqual(Object.keys(value).sort(),keys.slice().sort(),label);}
function hash(value){assert.match(value??'',/^[a-f0-9]{64}$/,'Expected SHA-256');}
function revision(value){assert.ok(Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER,'Invalid revision');}
function sections(model){return Object.fromEntries(owned.filter(name=>Object.hasOwn(model.sections,name)).map(name=>[name,clone(model.sections[name])]));}
function options(value,trip){
 exact(value,['registry','source','expectedHead','provenance','managed','includePublicFlightDetails'],'Unexpected booking preparation options');
 exact(value.registry,['trip','revision','digest'],'Unexpected Registry binding');assert.equal(value.registry.trip,trip);revision(value.registry.revision);hash(value.registry.digest);
 exact(value.source,['workbook','manifestDigest','capturedAt'],'Unexpected source binding');assert.ok(typeof value.source.workbook==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(value.source.workbook),'Invalid workbook identity');hash(value.source.manifestDigest);assert.ok(typeof value.source.capturedAt==='string'&&new Date(value.source.capturedAt).toISOString()===value.source.capturedAt,'Invalid source capture time');
 if(value.expectedHead!==null){exact(value.expectedHead,['revision','digest'],'Unexpected booking head');revision(value.expectedHead.revision);hash(value.expectedHead.digest);}
 exact(value.provenance,['evidenceDigest','reviewDigest'],'Unexpected booking provenance');hash(value.provenance.evidenceDigest);hash(value.provenance.reviewDigest);
 if(Object.hasOwn(value.managed,'reconciliation')){
  exact(value.managed,['current','reconciliation'],'Unexpected reconciled managed options');
  exact(value.managed.reconciliation,['beforeRuntime','review',...(Object.hasOwn(value.managed.reconciliation,'checklistSourceReview')?['checklistSourceReview']:[])],'Unexpected reconciliation context');
  assert.ok(value.managed.current,'Reconciliation requires current native managed head');
 }else exact(value.managed,['current',...(Object.hasOwn(value.managed,'generatedTranslations')?['generatedTranslations']:[]),...(Object.hasOwn(value.managed,'manualTranslations')?['manualTranslations']:[]),...(Object.hasOwn(value.managed,'translationBaseline')?['translationBaseline']:[])],'Unexpected managed preparation options');
 if(value.managed.current!==null){exact(value.managed.current,['v','trip','mode','revision','payload'],'Unexpected managed head');assert.equal(value.managed.current.v,1);revision(value.managed.current.revision);}
 assert.equal(typeof value.includePublicFlightDetails,'boolean');
 assert.deepEqual(value,JSON.parse(JSON.stringify(value)),'Booking context must be serialized JSON');
}
function families(packet){
 const result={};
 for(const name of ['flights','stays','bookingRecords']){
  assert.ok(packet.manifest.families[name],'Missing original booking family: '+name);
  result[name]=reader.hydrate(packet.manifest.families[name],packet.tables);
 }
 // Keep the original stable bindings, but do not take ownership of adjacent
 // planning/deferred records. Existing decoder expects their empty headers.
 const records=result.bookingRecords;
 records.bindings.sections=Object.fromEntries(Object.entries(records.bindings.sections).filter(([name])=>['bookings','bookingChecklist'].includes(name)));
 for(const table of excludedTables){records.tables[table]=[clone(require('./workbook-booking-records.cjs').headers[table])];records.bindings.tables[table]={};}
 return result;
}
// Only existing catalog media may satisfy portable source validation. Callers in
// owners supply the freshly native-verified current catalog, never a new source.
function currentStoredAssetPaths(current){
 const images=current?.payload?.runtime?.images;
 assert.ok(images&&typeof images==='object'&&!Array.isArray(images),'Current catalog images required');
 const stored=/^\/(?:[\w-]+\/)*[\w-]+\.(?:avif|gif|jpe?g|png|svg|webp)$/i;
 // An immutable same-repository dist URL names the same site asset. Current
 // catalog evidence may retain that URL while the source compiler uses its
 // canonical /images path. Derive aliases only from the verified current
 // catalog, never from incoming source, and keep original images untouched.
 const pinned=/^https:\/\/raw\.githubusercontent\.com\/leslie1991-cpu\/travel-agent\/[a-f0-9]{40}\/website\/dist(\/images\/(?:[\w-]+\/)*[\w-]+\.(?:avif|gif|jpe?g|png|svg|webp))$/;
 const paths=[...new Set(Object.values(images).flatMap(image=>{
  const path=image?.path;if(typeof path!=='string')return [];
  if(stored.test(path))return [path];
  const alias=path.match(pinned);return alias?[alias[1]]:[];
 }))];
 assert.ok(paths.length<=4096,'Current stored asset limit');
 return Object.freeze(paths);
}
function prepare(sourcePacket,context,{storedAssetPaths}={}){
 // Full normalized compile includes schema, privacy, unknown-field and every
 // itinerary/flight/stay/checklist reference check before extracting ownership.
 const compiled=entity.compile(sourcePacket,{storedAssetPaths}),trip=sourcePacket.manifest.trip;
 options(context,trip);
 assert.equal(context.source.manifestDigest,sourcePacket.scheduling?.rootManifest??digest(sourcePacket.manifest),'Reviewed source root differs');
 const privateSections=sections(compiled.source),stages=families(sourcePacket);
 const decoded=require('./workbook-booking-records.cjs').decodeTables(stages.bookingRecords);
 const flightPatches=require('./workbook-flights.cjs').decodeTables(stages.flights,stages.flights);
 const stayPatches=require('./workbook-stays.cjs').decodeTables(stages.stays,stages.stays);
 for(const patch of [...flightPatches,...stayPatches]){
  if(patch.path.length===0)decoded[patch.section]=patch.value;
  else{decoded[patch.section]??={};assert.equal(patch.path.length,1);decoded[patch.section][patch.path[0]]=patch.value;}
 }
 assert.deepEqual(decoded,privateSections,'Original booking codecs do not reconstruct complete private source');
 const dependencies=clone(compiled.source);for(const name of owned)delete dependencies.sections[name];
 // The reader may carry absent optional image keys as undefined internally;
 // use its existing JSON wire projection for the public catalog verifier.
 const runtime=JSON.parse(JSON.stringify(compiled.public.trips[trip])),publicSections=sections(runtime);
 // Optional owner-only composition: derive the exact managed replacement from
 // independently bound before/after review, never handpatch a prepared packet.
 // verify() recomputes this same derivation against the real current head.
 // Resolve only when invoked: the reconciler shares refresh primitives whose
 // existing preparation module imports booking-source. Avoid capturing partial
 // CommonJS exports when any of these pure entry points is loaded first.
 const reconcile=context.managed.reconciliation;
 if(reconcile)managed.validatePublicRuntime(runtime,{trip,includePublicFlightDetails:context.includePublicFlightDetails});
 const publicPayload=reconcile
  ?require('./managed-catalog-reconcile.cjs').reconcileManagedCatalog(reconcile.beforeRuntime,runtime,context.managed.current,{trip,review:reconcile.review,...(Object.hasOwn(reconcile,'checklistSourceReview')?{checklistSourceReview:reconcile.checklistSourceReview}:{})}).payload
  :managed.prepareManagedPayload(runtime,{trip,...context.managed,includePublicFlightDetails:context.includePublicFlightDetails});
 assert.deepEqual(sections(publicPayload.runtime),publicSections,'Managed refresh changed booking projection');
 const body={v:1,scope:'private-booking-source',trip,context:clone(context),source:{packetDigest:digest(sourcePacket),sourceDigest:compiled.sourceDigest,contextDigest:digest(dependencies)},private:{sections:privateSections,families:stages},bookingDigest:digest(privateSections),public:{sections:publicSections,projectionDigest:digest(publicSections),managed:publicPayload,expectedManagedHeadDigest:context.managed.current===null?null:digest(context.managed.current)}};
 return {...body,digest:digest(body)};
}
function verify(packet,sourcePacket,context,options){
 exact(packet,['v','scope','trip','context','source','private','bookingDigest','public','digest'],'Unexpected booking packet');
 assert.deepEqual(packet,prepare(sourcePacket,context,options),'Booking packet/source/context changed');return true;
}
module.exports={prepare,verify,currentStoredAssetPaths};
