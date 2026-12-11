// Inactive PRIVATE owner service. No routes/auth transport, source fetches,
// activation, schema install, result reset or editor UI. Optional native Registry
// proof pinning does not activate global Registry authority.
import sourceTools from'../scripts/trip-source-store.cjs';
import scheduleAuthority from'../scripts/entity-schedule-authority.cjs';
import registryRows from'../scripts/registry-trips.cjs';
import itineraryDiff from'../scripts/itinerary-diff.cjs';
import {createRegistryStore} from './registry.mjs';
import bookingTools from '../scripts/booking-source.cjs';
import sourceImporter from'../scripts/import-website-data.cjs';
import managedTools from'../scripts/managed-catalog-source.cjs';
import managedReconciliation from'../scripts/managed-catalog-reconcile.cjs';
import {createManagedCatalogStore,managedCatalogDigest}from'./managed-catalog.mjs';
import {createTripRuntimeBinding}from'./trip-runtime-binding.mjs';
import {prepareCatalogProvenanceInsert}from'./catalog-provenance.mjs';
const check=(v,code='trip_source_owner_invalid')=>{if(!v)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k));
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),rev=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['constructor','prototype'].includes(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
function json(v,seen=new Set(),depth=0){check(depth<=100);if(v===null||typeof v==='string'||typeof v==='boolean')return;if(typeof v==='number'){check(Number.isFinite(v)&&!Object.is(v,-0));return;}check(v&&typeof v==='object'&&!seen.has(v)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(v)));seen.add(v);const ds=Object.getOwnPropertyDescriptors(v);check(Reflect.ownKeys(v).every(k=>typeof k==='string'&&(Array.isArray(v)&&k==='length'||ds[k].enumerable&&Object.hasOwn(ds[k],'value'))));if(Array.isArray(v)){const ks=Object.keys(v);check(ks.length===v.length&&ks.every((k,i)=>k===String(i)));}for(const k of Object.keys(v)){check(!['__proto__','prototype','constructor'].includes(k));json(ds[k].value,seen,depth+1);}seen.delete(v);}
function copy(v){json(v);const wire=JSON.stringify(v);check(new TextEncoder().encode(wire).length<=sourceTools.MAX_BYTES);return JSON.parse(wire);}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function catalogExpected(v){if(v===null)return;check(exact(v,['revision','version','checksum','runtimeChecksum','sourceRevision','managedRevision','mode'])&&rev(v.revision)&&uuid(v.version)&&hex(v.checksum)&&hex(v.runtimeChecksum)&&rev(v.sourceRevision)&&rev(v.managedRevision)&&['prepared','active','paused'].includes(v.mode));}
function expectedCatalog(h){return h?{revision:h.revision,version:h.version,checksum:h.checksum,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,managedRevision:h.managed.revision,mode:h.mode}:null;}
function sourceMetadata(h){return{revision:h.revision,version:h.version,digest:h.digest};}
function catalogMetadata(h){return{revision:h.revision,version:h.version,checksum:h.checksum,runtimeChecksum:h.runtimeChecksum,mode:h.mode};}
function validateRequest(request){
 check(exact(request,['v','trip','operationId','expected','packet','sourceProvenance','publicProvenance','evidence','managed','includePublicFlightDetails',...(Object.hasOwn(request,'catalogProvenance')?['catalogProvenance']:[])])&&request.v===1&&slug(request.trip)&&typeof request.operationId==='string'&&/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(request.operationId)&&typeof request.includePublicFlightDetails==='boolean');
 if(Object.hasOwn(request,'catalogProvenance'))check(exact(request.catalogProvenance,['registryRevision'])&&rev(request.catalogProvenance.registryRevision));
 check(exact(request.expected,['source','catalog']));const s=request.expected.source;check(s===null||exact(s,['revision','digest'])&&rev(s.revision)&&hex(s.digest));catalogExpected(request.expected.catalog);
 check(object(request.sourceProvenance)&&!Object.hasOwn(request.sourceProvenance,'ownerIntake'),'trip_source_owner_reserved_provenance');check(object(request.evidence)&&hex(request.evidence.evidenceDigest)&&hex(request.evidence.reviewDigest)&&request.evidence.evidenceDigest===request.sourceProvenance.evidenceDigest&&request.evidence.reviewDigest===request.sourceProvenance.reviewDigest,'trip_source_owner_evidence_required');
 check(object(request.managed));
 if(Object.hasOwn(request.managed,'reconciliation')){
  check(exact(request.managed,['reconciliation'])&&exact(request.managed.reconciliation,['review'])&&request.expected.source!==null&&request.expected.catalog!==null&&Object.hasOwn(request,'catalogProvenance'));
  const review=request.managed.reconciliation.review;check(object(review)&&review.evidenceDigest===request.evidence.evidenceDigest&&review.reviewDigest===request.evidence.reviewDigest,'trip_source_owner_evidence_required');
 }else check(Object.keys(request.managed).every(k=>['generatedTranslations','manualTranslations','translationBaseline'].includes(k)));
 const p=request.publicProvenance;check(exact(p,['feedRevision','checkedAt','changedAt'])&&hex(p.feedRevision));for(const k of['checkedAt','changedAt'])check(typeof p[k]==='string'&&Number.isFinite(Date.parse(p[k]))&&new Date(p[k]).toISOString()===p[k]);check(p.changedAt<=p.checkedAt);
}
/** commit(request,{context}) accepts an immutable, explicitly reviewed packet.
 * authorizeOwner(context,{operation,trip,operationId}) and
 * validateEvidence(evidence,{requestDigest,request,operation,phase}) MUST consult
 * trusted external auth/review evidence. Neither may infer approval from input.
 * db.batch MUST be native transactional, never a sequential SQL facade. */
export function createTripSourceOwner(db,{authorizeOwner,validateEvidence,storedAssetPaths}={}){return createSourceWriter(db,{authorizeOwner,validateEvidence,storedAssetPaths});}
// Shared atomic writer, private to this module. The family policy is constructed
// only below from the typed command and independently constrained engine output.
function createSourceWriter(db,{authorizeOwner,validateEvidence,storedAssetPaths,schedulePolicy}={}){
 check(db?.prepare&&db?.batch&&(schedulePolicy||typeof authorizeOwner==='function'&&typeof validateEvidence==='function'));sourceImporter.validateStoredAssetPaths(storedAssetPaths);const capability=Object.freeze(storedAssetPaths===undefined?{}:{storedAssetPaths:Object.freeze(storedAssetPaths.slice())}),source=sourceTools.createTripSourceStore(db,capability),binding=createTripRuntimeBinding(db);
 async function commit(input,{context}={}){
  try{
   const request=freeze(copy(input));if(!schedulePolicy)validateRequest(request);const{trip,operationId}=request,requestDigest=await managedCatalogDigest(request);
   async function authorize(operation,phase){if(schedulePolicy){check(operation!=='setMode'&&requestDigest===schedulePolicy.requestDigest&&trip===schedulePolicy.trip&&operationId===schedulePolicy.operationId&&schedulePolicy.enabledTrips.includes(trip)&&schedulePolicy.historicalTrips.includes(trip)&&schedulePolicy.allowedIds.includes(schedulePolicy.command.operation.id),'trip_source_owner_unauthorized');}else{check(await authorizeOwner(context,{operation,trip,operationId})===true,'trip_source_owner_unauthorized');check(await validateEvidence(request.evidence,{requestDigest,request,operation,phase})===true,'trip_source_owner_evidence_required');}}
   await authorize('commit','before-read');
   const sourcePayload=sourceTools.prepare(request.packet,{trip,provenance:{...request.sourceProvenance,...(schedulePolicy?{scheduleIntake:{v:1,requestDigest}}:{ownerIntake:{v:1,requestDigest}})},includePublicFlightDetails:request.includePublicFlightDetails},capability);
   const opted=Object.hasOwn(request,'catalogProvenance'),registryRevision=request.catalogProvenance?.registryRevision;
   const proofExpected=(c,r)=>({catalogRevision:c.revision,version:c.version,runtimeChecksum:c.runtimeChecksum,sourceRevision:c.source.revision,sourceDigest:c.source.digest,managedRevision:c.managed.revision,managedDigest:c.managed.digest,registryRevision:r,provenanceRevision:null});
   async function takeProof(c,saved=null){
    const result=await db.prepare(`SELECT r.mode AS registry_mode,r.revision AS registry_revision,p.*,
     h.mode AS catalog_mode,h.revision AS catalog_revision,h.version AS catalog_version,v.checksum AS catalog_checksum,v.runtime_checksum AS catalog_runtime_checksum,
     v.source_revision AS catalog_source_revision,v.source_digest AS catalog_source_digest,v.managed_revision AS catalog_managed_revision,v.managed_digest AS catalog_managed_digest,
     s.revision AS live_source_revision,s.version AS live_source_version,s.digest AS live_source_digest,sv.public_digest AS live_source_public_digest,
     b.source_revision AS bound_source_revision,b.source_version AS bound_source_version,b.source_digest AS bound_source_digest,b.source_public_digest AS bound_source_public_digest,
     b.catalog_revision AS bound_catalog_revision,b.catalog_version AS bound_catalog_version,b.catalog_checksum AS bound_catalog_checksum,b.runtime_checksum AS bound_runtime_checksum,b.provenance_json AS bound_provenance_json
     FROM registry_head r CROSS JOIN managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version
     LEFT JOIN managed_catalog_provenance p ON p.trip=h.trip AND p.version=h.version
     LEFT JOIN trip_source_heads s ON s.trip=h.trip LEFT JOIN trip_source_versions sv ON sv.trip=s.trip AND sv.version=s.version
     LEFT JOIN trip_runtime_bindings b ON b.trip=h.trip WHERE r.singleton=1 AND h.trip=?`).bind(trip).all();
    check(result?.success===true&&Array.isArray(result.results)&&result.results.length===1,'trip_source_owner_superseded');const row=result.results[0];
    check(row.registry_mode==='active'&&rev(row.registry_revision)&&row.registry_revision>=registryRevision&&row.catalog_mode===c.mode&&row.catalog_revision===c.revision&&row.catalog_version===c.version&&row.catalog_checksum===c.checksum&&row.catalog_runtime_checksum===c.runtimeChecksum&&row.catalog_source_revision===c.source.revision&&row.catalog_source_digest===c.source.digest&&row.catalog_managed_revision===c.managed.revision&&row.catalog_managed_digest===c.managed.digest,'trip_source_owner_superseded');
    if(saved){check(row.live_source_revision===saved.revision&&row.live_source_version===saved.version&&row.live_source_digest===saved.digest&&row.live_source_public_digest===saved.payload.digests.public&&row.bound_source_revision===saved.revision&&row.bound_source_version===saved.version&&row.bound_source_digest===saved.digest&&row.bound_source_public_digest===saved.payload.digests.public&&row.bound_catalog_revision===c.revision&&row.bound_catalog_version===c.version&&row.bound_catalog_checksum===c.checksum&&row.bound_runtime_checksum===c.runtimeChecksum&&same(JSON.parse(row.bound_provenance_json),request.publicProvenance),'trip_source_owner_superseded');}return row;
   }
   async function verifyProof(c,{exactRegistry=false,saved=null}={}){const row=await takeProof(c,saved);check(!exactRegistry||row.registry_revision===registryRevision,'trip_source_owner_stale');check(row.revision===0&&row.runtime_checksum===c.runtimeChecksum&&row.source_revision===c.source.revision&&row.source_digest===c.source.digest&&row.managed_revision===c.managed.revision&&row.managed_digest===c.managed.digest&&rev(row.bound_registry_revision)&&row.bound_registry_revision<=row.registry_revision,'trip_source_owner_superseded');const signed=await prepareCatalogProvenanceInsert(db,trip,proofExpected(c,row.bound_registry_revision),{feedRevision:row.feed_revision,checkedAt:row.checked_at,changedAt:row.changed_at});check(signed.checksum===row.checksum,'trip_source_owner_superseded');return row;}
   function registryGuard(proof=null){const token=crypto.randomUUID();return{before:db.prepare(`INSERT INTO trip_runtime_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM registry_head r WHERE r.singleton=1 AND r.mode='active' AND r.revision=?)`+(proof?` AND EXISTS(SELECT 1 FROM managed_catalog_provenance p WHERE p.trip=? AND p.version=? AND p.checksum=? AND p.revision=? AND p.runtime_checksum=? AND p.source_revision=? AND p.source_digest=? AND p.managed_revision=? AND p.managed_digest=? AND p.bound_registry_revision=? AND p.feed_revision=? AND p.checked_at=? AND p.changed_at=?)`:'')+` THEN 1 ELSE 0 END`).bind(token,registryRevision,...(proof?[trip,proof.version,proof.checksum,proof.revision,proof.runtime_checksum,proof.source_revision,proof.source_digest,proof.managed_revision,proof.managed_digest,proof.bound_registry_revision,proof.feed_revision,proof.checked_at,proof.changed_at]:[])),after:db.prepare('DELETE FROM trip_runtime_guards WHERE token=?').bind(token)};}
   const catalogStore=()=>createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managedTools.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:request.includePublicFlightDetails})});
   async function coherent(saved,replayed){
    // Reconciliation NEVER writes/rebinds. It only acknowledges this source
    // operation if BOTH current heads still match one committed native binding.
    const initial=await binding.readBindingSnapshot(trip);check(initial&&initial.source.version===saved.version&&initial.source.revision===saved.revision&&initial.source.digest===saved.digest&&initial.source.publicDigest===saved.payload.digests.public,'trip_source_owner_superseded');
    const currentSource=await source.load(trip),currentCatalog=await catalogStore().load(trip);check(currentSource&&currentSource.version===saved.version&&currentSource.digest===saved.digest&&currentCatalog,'trip_source_owner_superseded');
    managedTools.verifyManagedRuntime(currentCatalog.payload.runtime,{trip,source:currentCatalog.source,managed:currentCatalog.managed,bundle:currentCatalog.payload.bundle},{includePublicFlightDetails:request.includePublicFlightDetails});
    check(initial.catalog.revision===currentCatalog.revision&&initial.catalog.version===currentCatalog.version&&initial.catalog.checksum===currentCatalog.checksum&&initial.catalog.runtimeChecksum===currentCatalog.runtimeChecksum&&initial.catalog.mode===currentCatalog.mode&&same(initial.provenance,request.publicProvenance),'trip_source_owner_superseded');
    const proof=opted?await verifyProof(currentCatalog,{saved}):null;
    await authorize('reconcile','before-final-read');const result={v:1,trip,operationId,requestDigest,replayed,source:sourceMetadata(saved),catalog:catalogMetadata(currentCatalog),sourceAndCatalogBound:true};
    const final=await binding.readBindingSnapshot(trip);check(same(final,initial),'trip_source_owner_superseded');if(opted)check(same(await takeProof(currentCatalog,saved),proof),'trip_source_owner_superseded');return result;
   }
   // Existing immutable operation lookup only; never create a second source
   // record merely to discover whether an unknown native batch committed.
   const prior=await db.prepare('SELECT version FROM trip_source_versions WHERE trip=? AND operation_id=?').bind(trip,operationId).all();check(prior?.success===true&&Array.isArray(prior.results)&&prior.results.length<=1);
   if(prior.results.length){const saved=await source.loadVersion(trip,prior.results[0].version);check(saved&&(schedulePolicy?saved.payload.provenance.scheduleIntake:saved.payload.provenance.ownerIntake)?.v===1&&(schedulePolicy?saved.payload.provenance.scheduleIntake:saved.payload.provenance.ownerIntake).requestDigest===requestDigest,'trip_source_owner_idempotency_conflict');return await coherent(saved,true);}
   const current=await catalogStore().load(trip);check(same(expectedCatalog(current),request.expected.catalog),'trip_source_owner_stale');
   let managedPayload;
   if(schedulePolicy){
    managedPayload=copy(schedulePolicy.managedPayload);
   }else{
    // Only owner intake consumes this wire projection. Typed scheduling already
    // supplies its independently constrained managed payload. Optional undefined
    // display slots require the serialized wire projection for owner intake.
    // Source preparation and prepareCommit retain their full validations.
    const publicBase=JSON.parse(JSON.stringify(sourceTools.projectPublic(sourcePayload,trip,capability).trips[trip]));
    if(Object.hasOwn(request.managed,'reconciliation')){
     // The reviewed three-way preimage comes only from the native private source.
     // The same source/catalog/Registry CAS below still guards the final batch.
     const previous=await source.load(trip),expected=request.expected.source;check(previous&&previous.revision===expected.revision&&previous.digest===expected.digest,'trip_source_owner_stale');
     const beforeRuntime=JSON.parse(JSON.stringify(sourceTools.projectPublic(previous.payload,trip,capability).trips[trip]));
     managedPayload=managedReconciliation.reconcileManagedCatalog(beforeRuntime,publicBase,current,{trip,review:request.managed.reconciliation.review}).payload;
    }else managedPayload=managedTools.prepareManagedPayload(publicBase,{trip,current,...request.managed,includePublicFlightDetails:request.includePublicFlightDetails});
   }
   const plan=await source.prepareCommit(trip,request.expected.source,sourcePayload,{operationId});
   if(plan.replayed){check((schedulePolicy?plan.saved.payload.provenance.scheduleIntake:plan.saved.payload.provenance.ownerIntake)?.requestDigest===requestDigest,'trip_source_owner_idempotency_conflict');return await coherent(plan.saved,true);}
   const unchanged=current&&managedPayload.source.digest===current.source.digest&&managedPayload.managed.digest===current.managed.digest&&await managedCatalogDigest(managedPayload.runtime)===current.runtimeChecksum;
   function catalogGuard(){const token=crypto.randomUUID(),e=request.expected.catalog,condition=e===null?'NOT EXISTS(SELECT 1 FROM managed_catalog_heads WHERE trip=?)':'EXISTS(SELECT 1 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version WHERE h.trip=? AND h.revision=? AND h.version=? AND h.mode=? AND v.checksum=? AND v.runtime_checksum=? AND v.source_revision=? AND v.managed_revision=?)';return{before:db.prepare('INSERT INTO trip_runtime_guards(token,accepted) SELECT ?,CASE WHEN '+condition+' THEN 1 ELSE 0 END').bind(token,trip,...(e===null?[]:[e.revision,e.version,e.mode,e.checksum,e.runtimeChecksum,e.sourceRevision,e.managedRevision])),after:db.prepare('DELETE FROM trip_runtime_guards WHERE token=?').bind(token)};}
   if(unchanged){
    const guard=catalogGuard(),proof=opted?await verifyProof(current,{exactRegistry:true}):null,rg=opted?registryGuard(proof):null;await authorize('commit','immediate-pre-batch');const statements=[...(rg?[rg.before]:[]),guard.before,...plan.before,...binding.plan(plan.next,current,request.publicProvenance),...plan.after,guard.after,...(rg?[rg.after]:[])];let results;try{results=await db.batch(statements);}catch(error){throw Error(/trip_source_cas|trip_runtime_cas|managed_catalog_cas/.test(String(error?.message))?'trip_source_owner_stale':'trip_source_owner_save_unknown');}check(results?.length===statements.length&&results.every(r=>r?.success===true)&&results[(rg?2:1)+plan.headIndex].meta?.changes===1,'trip_source_owner_save_unknown');
   }else{
    const guard=catalogGuard(),store=createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managedTools.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:request.includePublicFlightDetails}),transactionCompanion:async({next})=>{const rg=opted?registryGuard():null,provenance=opted?await prepareCatalogProvenanceInsert(db,trip,proofExpected(next,registryRevision),request.publicProvenance):null;await authorize('commit','immediate-pre-batch');return{before:[...(rg?[rg.before]:[]),guard.before,...plan.before],after:[...(provenance?[provenance.statement,db.prepare('DELETE FROM managed_catalog_provenance WHERE trip=? AND NOT EXISTS(SELECT 1 FROM managed_catalog_versions v WHERE v.trip=managed_catalog_provenance.trip AND v.version=managed_catalog_provenance.version)').bind(trip)]:[]),...binding.plan(plan.next,next,request.publicProvenance),...plan.after,guard.after,...(rg?[rg.after]:[])]};}});
    try{await store.commit(trip,request.expected.catalog===null?null:{revision:request.expected.catalog.revision,sourceRevision:request.expected.catalog.sourceRevision,managedRevision:request.expected.catalog.managedRevision},managedPayload);}catch(error){throw Error(/^(stale)$|trip_source_cas|trip_runtime_cas|managed_catalog_cas/.test(String(error?.message))?'trip_source_owner_stale':String(error?.message).startsWith('trip_source_owner_')?error.message:'trip_source_owner_save_unknown');}
   }
   let saved;try{saved=await plan.readback();}catch{throw Error('trip_source_owner_save_unknown');}return await coherent(saved,false);
  }catch(error){const code=String(error?.message);throw Error(/^trip_source_owner_(?:invalid|reserved_provenance|evidence_required|unauthorized|stale|idempotency_conflict|superseded|save_unknown)$/.test(code)?code:code==='trip_source_stale'?'trip_source_owner_stale':code==='trip_source_idempotency_conflict'?'trip_source_owner_idempotency_conflict':'trip_source_owner_invalid');}
 }
 async function setMode(input,{context}={}){
  try{
   const request=freeze(copy(input));
   check(exact(request,['v','trip','operationId','expected','mode','evidence','includePublicFlightDetails'])&&request.v===1&&slug(request.trip)&&typeof request.operationId==='string'&&/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(request.operationId)&&['active','paused'].includes(request.mode)&&typeof request.includePublicFlightDetails==='boolean');
   check(exact(request.expected,['source','catalog','provenance']));const e=request.expected,c=e.catalog,s=e.source,p=e.provenance;
   check(exact(s,['revision','version','digest','publicDigest'])&&rev(s.revision)&&uuid(s.version)&&hex(s.digest)&&hex(s.publicDigest));catalogExpected(c);check(c!==null&&c.mode!==request.mode&&rev(c.revision+1));
   check(exact(p,['feedRevision','checkedAt','changedAt'])&&hex(p.feedRevision));for(const k of['checkedAt','changedAt'])check(typeof p[k]==='string'&&Number.isFinite(Date.parse(p[k]))&&new Date(p[k]).toISOString()===p[k]);check(p.changedAt<=p.checkedAt);
   check(object(request.evidence)&&hex(request.evidence.evidenceDigest)&&hex(request.evidence.reviewDigest),'trip_source_owner_evidence_required');
   const{trip,operationId}=request,requestDigest=await managedCatalogDigest(request),nextCatalog={...c,mode:request.mode,revision:c.revision+1};
   async function authorize(phase){check(await authorizeOwner(context,{operation:'set-mode',trip,operationId})===true,'trip_source_owner_unauthorized');check(await validateEvidence(request.evidence,{requestDigest,request,operation:'set-mode',phase})===true,'trip_source_owner_evidence_required');}
   const matches=(b,wanted)=>b&&same({revision:b.source.revision,version:b.source.version,digest:b.source.digest,publicDigest:b.source.publicDigest},s)&&same(expectedCatalog(b.catalog),wanted)&&same(b.provenance,p);
   async function snapshot(){try{return await binding.readBindingSnapshot(trip);}catch{throw Error('trip_source_owner_superseded');}}
   await authorize('before-read');const initial=await snapshot();check(matches(initial,c)||matches(initial,nextCatalog),'trip_source_owner_stale');
   const currentSource=await source.load(trip),store=createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managedTools.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:request.includePublicFlightDetails})}),currentCatalog=await store.load(trip);
   check(currentSource&&currentSource.version===s.version&&currentSource.revision===s.revision&&currentSource.digest===s.digest&&currentSource.payload.digests.public===s.publicDigest&&currentCatalog&&same(expectedCatalog(currentCatalog),expectedCatalog(initial.catalog)),'trip_source_owner_superseded');
   managedTools.verifyManagedRuntime(currentCatalog.payload.runtime,{trip,source:currentCatalog.source,managed:currentCatalog.managed,bundle:currentCatalog.payload.bundle},{includePublicFlightDetails:request.includePublicFlightDetails});
   const replayed=matches(initial,nextCatalog);
   if(!replayed){
    await authorize('immediate-pre-batch');const token=crypto.randomUUID();
    // Guard the original coherent binding, both heads and approved provenance
    // before changing mode. Binding replacement participates in this same batch.
    const guard=db.prepare(`INSERT INTO trip_runtime_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(
     SELECT 1 FROM trip_runtime_bindings b JOIN trip_source_heads s ON s.trip=b.trip
     JOIN trip_source_versions sv ON sv.trip=s.trip AND sv.version=s.version
     JOIN managed_catalog_heads c ON c.trip=b.trip JOIN managed_catalog_versions cv ON cv.trip=c.trip AND cv.version=c.version
     WHERE b.trip=? AND s.revision=? AND s.version=? AND s.digest=? AND sv.public_digest=?
     AND b.source_revision=s.revision AND b.source_version=s.version AND b.source_digest=s.digest AND b.source_public_digest=sv.public_digest
     AND c.revision=? AND c.version=? AND c.mode=? AND cv.checksum=? AND cv.runtime_checksum=? AND cv.source_revision=? AND cv.managed_revision=?
     AND b.catalog_revision=c.revision AND b.catalog_version=c.version AND b.catalog_checksum=cv.checksum AND b.runtime_checksum=cv.runtime_checksum
     AND json_extract(b.provenance_json,'$.feedRevision')=? AND json_extract(b.provenance_json,'$.checkedAt')=? AND json_extract(b.provenance_json,'$.changedAt')=?) THEN 1 ELSE 0 END`).bind(token,trip,s.revision,s.version,s.digest,s.publicDigest,c.revision,c.version,c.mode,c.checksum,c.runtimeChecksum,c.sourceRevision,c.managedRevision,p.feedRevision,p.checkedAt,p.changedAt);
    const next={...currentCatalog,mode:request.mode,revision:nextCatalog.revision},statements=[guard,db.prepare('UPDATE managed_catalog_heads SET mode=?,revision=? WHERE trip=?').bind(request.mode,nextCatalog.revision,trip),...binding.plan(currentSource,next,p),db.prepare('DELETE FROM trip_runtime_guards WHERE token=?').bind(token)];
    let results;try{results=await db.batch(statements);}catch(error){throw Error(/trip_runtime_cas/.test(String(error?.message))?'trip_source_owner_stale':'trip_source_owner_save_unknown');}check(results?.length===statements.length&&results.every(r=>r?.success===true)&&results[1].meta?.changes===1,'trip_source_owner_save_unknown');
   }
   const accepted=await snapshot();check(matches(accepted,nextCatalog),'trip_source_owner_superseded');await authorize('before-final-read');check(same(await snapshot(),accepted),'trip_source_owner_superseded');
   return{v:1,trip,operationId,requestDigest,replayed,source:sourceMetadata(currentSource),catalog:{...catalogMetadata(currentCatalog),mode:request.mode,revision:nextCatalog.revision},sourceAndCatalogBound:true};
  }catch(error){const code=String(error?.message);throw Error(/^trip_source_owner_(?:invalid|reserved_provenance|evidence_required|unauthorized|stale|idempotency_conflict|superseded|save_unknown)$/.test(code)?code:'trip_source_owner_invalid');}
 }
 return{commit,setMode};
}

// This is a typed family-link policy boundary, not the private owner transport.
// It never accepts a packet, actor, inverse or asserted review from a browser.
export function createTripScheduleWriter(db,{enabledTrips=[],historicalTrips=[],allowedIds=[],storedAssetPaths,now=Date.now}={}){
 const enabled=freeze(copy(enabledTrips)),historical=freeze(copy(historicalTrips)),ids=freeze(copy(allowedIds));
 scheduleAuthority.familyHistoryTrips(enabled);scheduleAuthority.familyHistoryTrips(historical);
 check(enabled.every(t=>historical.includes(t))&&ids.length<=100&&new Set(ids).size===ids.length&&ids.every(slug));
 sourceImporter.validateStoredAssetPaths(storedAssetPaths);
 const binding=createTripRuntimeBinding(db),catalog=createManagedCatalogStore(db,{validateRuntime:managedTools.verifyManagedRuntime});
 const digest=itineraryDiff.digest;
 function validate(command){
  check(exact(command,['v','trip','attempt','base','operation'])&&command.v===1&&slug(command.trip)&&typeof command.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(command.attempt),'schedule_invalid');
  check(exact(command.base,['revision','version','publicDigest'])&&rev(command.base.revision)&&uuid(command.base.version)&&hex(command.base.publicDigest),'schedule_invalid');
  check(exact(command.operation,['id','kind'])&&slug(command.operation.id)&&['skip','restore'].includes(command.operation.kind),'schedule_invalid');
  check(enabled.includes(command.trip)&&historical.includes(command.trip)&&ids.includes(command.operation.id),'schedule_unavailable');
 }
 const publicSource=s=>({revision:s.revision,version:s.version,publicDigest:s.payload.digests.public});
 async function registryFence(trip){try{return await binding.readRegistryBindingSnapshot(trip);}catch{throw Error('schedule_conflict');}}
 async function coherent(trip,s,c,registry){
  const snapshot=await registryFence(trip),b=snapshot.binding;check(same(snapshot.registry,registry),'schedule_conflict');
  check(b?.source&&b.catalog.mode==='active'&&b.source.revision===s.revision&&b.source.version===s.version&&b.source.digest===s.digest&&b.source.publicDigest===s.payload.digests.public&&b.catalog.revision===c.revision&&b.catalog.version===c.version&&b.catalog.checksum===c.checksum&&b.catalog.runtimeChecksum===c.runtimeChecksum,'schedule_conflict');
  return snapshot;
 }
 async function apply(input){
  const command=freeze(copy(input));validate(command);
  const{trip,attempt,operation}=command;
  const currentCatalog=await catalog.load(trip);check(currentCatalog,'schedule_unavailable');
  // Both retry and no-op acknowledgements depend on a current, active Registry
  // route; the final combined query fences it with both source/catalog heads.
  const boundary=await registryFence(trip);let registry;try{registry=await createRegistryStore(db,{now}).sourceTrip(trip);}catch{throw Error('schedule_unavailable');}
  check(registry.revision===boundary.registry.revision&&registry.trip?.key===trip&&registry.route?.workbook,'schedule_conflict');
  const paths=storedAssetPaths===undefined?bookingTools.currentStoredAssetPaths(currentCatalog):storedAssetPaths;sourceImporter.validateStoredAssetPaths(paths);
  const capability=Object.freeze({storedAssetPaths:Object.freeze(paths.slice())}),source=sourceTools.createTripSourceStore(db,capability);
  const actor=scheduleAuthority.familyActor(trip),commandDigest=digest(command),operationId='family-schedule:'+digest({trip,attempt});
  // Reconcile BEFORE proposal: a committed journal already contains this ID,
  // and its packet digest necessarily differs from the original command base.
  const prior=await db.prepare('SELECT version FROM trip_source_versions WHERE trip=? AND operation_id=?').bind(trip,operationId).all();
  check(prior?.success===true&&Array.isArray(prior.results)&&prior.results.length<=1,'schedule_recovery');
  if(prior.results.length){
   const saved=await source.loadVersion(trip,prior.results[0].version),proof=saved?.payload.provenance.schedule;
   check(proof?.actor===actor&&proof.requestDigest===commandDigest&&same(proof.command,command),'schedule_conflict');
   const current=await source.load(trip),c=currentCatalog;check(current&&c&&current.version===saved.version&&current.digest===saved.digest,'schedule_conflict');
   check(registry.route.workbook===saved.payload.provenance.sourceBinding.workbook,'schedule_conflict');
   const b=await coherent(trip,current,c,boundary.registry);check(same(await registryFence(trip),b),'schedule_conflict');
   return{v:1,ok:true,trip,attempt,status:'saved',replayed:true,source:publicSource(saved),operation:copy(operation)};
  }
  const current=await source.load(trip),c=currentCatalog;check(current&&c,'schedule_unavailable');
  const b=await coherent(trip,current,c,boundary.registry);check(same(publicSource(current),command.base),'schedule_conflict');
  const packet=current.payload.packet;
  check(registry.trip?.key===trip&&registry.route?.workbook===current.payload.provenance.sourceBinding.workbook&&rev(registry.revision),'schedule_unavailable');
  const a={record:registry.trip,route:registry.route};
  const allowedActors=packet.scheduling?.actors??[actor];check(allowedActors.includes(actor),'schedule_unavailable');
  const r=a.record,rows=[registryRows.headers,[r.code,r.name,r.nameZh,r.start,r.end,r.status,r.websiteState,r.spreadsheet,r.filename,r.key,r.flag,r.timezone,r.month,r.recordType]];
  const instant=now();check(Number.isFinite(instant),'schedule_unavailable');
  const context={workbook:a.route.workbook,registryTrips:rows,now:instant,actor,allowedActors,publicFlightDetails:current.payload.policy.includePublicFlightDetails,...capability};
  let prepared;try{prepared=managedReconciliation.prepareScheduledCatalog(packet,{v:1,trip,attempt,before:digest(packet),operation},context,c);}catch{throw Error('schedule_conflict');}
  check(same(await registryFence(trip),b),'schedule_conflict');
  // Zero-write no-op: this ACK is not a durable attempt receipt. Committed
  // attempts have immutable identity; clients retire an acknowledged no-op ID.
  if(prepared.proposal.status==='unchanged')return{v:1,ok:true,trip,attempt,status:'unchanged',replayed:false,source:publicSource(current),operation:copy(operation)};
  const next=prepared.proposal.packet,stamp=new Date(instant).toISOString();
  const request={v:1,trip,operationId,expected:{source:{revision:current.revision,digest:current.digest},catalog:expectedCatalog(c)},packet:next,
   sourceProvenance:{v:1,trip,capturedAt:stamp,sourceBinding:{workbook:a.route.workbook,manifestDigest:digest(next.manifest)},schedule:{v:1,actor,requestDigest:commandDigest,command}},
   publicProvenance:{feedRevision:digest(prepared.payload.runtime),checkedAt:stamp,changedAt:stamp},managed:{},includePublicFlightDetails:current.payload.policy.includePublicFlightDetails,catalogProvenance:{registryRevision:registry.revision}};
  const policy=freeze({trip,operationId,command,enabledTrips:enabled,historicalTrips:historical,allowedIds:ids,managedPayload:prepared.payload,requestDigest:await managedCatalogDigest(request)});
  const writer=createSourceWriter(db,{...capability,schedulePolicy:policy});
  try{await writer.commit(request);}catch(error){throw Error(/stale|superseded|idempotency/.test(error.message)?'schedule_conflict':error.message==='trip_source_owner_save_unknown'?'schedule_recovery':'schedule_unavailable');}
  const saved=await source.load(trip),latest=await catalog.load(trip);check(saved&&latest&&saved.operationId===operationId,'schedule_conflict');
  const final=await coherent(trip,saved,latest,boundary.registry);check(same(await registryFence(trip),final),'schedule_conflict');
  return{v:1,ok:true,trip,attempt,status:'saved',replayed:false,source:publicSource(saved),operation:copy(operation)};
 }
 return{apply};
}
