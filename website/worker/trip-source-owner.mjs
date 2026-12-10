// Inactive PRIVATE owner service. No routes/auth transport, source fetches,
// activation, schema install, result reset, editor UI or global Registry reads.
import sourceTools from'../scripts/trip-source-store.cjs';
import managedTools from'../scripts/managed-catalog-source.cjs';
import {createManagedCatalogStore,managedCatalogDigest}from'./managed-catalog.mjs';
import {createTripRuntimeBinding}from'./trip-runtime-binding.mjs';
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
 check(exact(request,['v','trip','operationId','expected','packet','sourceProvenance','publicProvenance','evidence','managed','includePublicFlightDetails'])&&request.v===1&&slug(request.trip)&&typeof request.operationId==='string'&&/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(request.operationId)&&typeof request.includePublicFlightDetails==='boolean');
 check(exact(request.expected,['source','catalog']));const s=request.expected.source;check(s===null||exact(s,['revision','digest'])&&rev(s.revision)&&hex(s.digest));catalogExpected(request.expected.catalog);
 check(object(request.sourceProvenance)&&!Object.hasOwn(request.sourceProvenance,'ownerIntake'),'trip_source_owner_reserved_provenance');check(object(request.evidence)&&hex(request.evidence.evidenceDigest)&&hex(request.evidence.reviewDigest)&&request.evidence.evidenceDigest===request.sourceProvenance.evidenceDigest&&request.evidence.reviewDigest===request.sourceProvenance.reviewDigest,'trip_source_owner_evidence_required');
 check(object(request.managed)&&Object.keys(request.managed).every(k=>['generatedTranslations','manualTranslations','translationBaseline'].includes(k)));
 const p=request.publicProvenance;check(exact(p,['feedRevision','checkedAt','changedAt'])&&hex(p.feedRevision));for(const k of['checkedAt','changedAt'])check(typeof p[k]==='string'&&Number.isFinite(Date.parse(p[k]))&&new Date(p[k]).toISOString()===p[k]);check(p.changedAt<=p.checkedAt);
}
/** commit(request,{context}) accepts an immutable, explicitly reviewed packet.
 * authorizeOwner(context,{operation,trip,operationId}) and
 * validateEvidence(evidence,{requestDigest,request,operation,phase}) MUST consult
 * trusted external auth/review evidence. Neither may infer approval from input.
 * db.batch MUST be native transactional, never a sequential SQL facade. */
export function createTripSourceOwner(db,{authorizeOwner,validateEvidence}={}){
 check(db?.prepare&&db?.batch&&typeof authorizeOwner==='function'&&typeof validateEvidence==='function');const source=sourceTools.createTripSourceStore(db),binding=createTripRuntimeBinding(db);
 async function commit(input,{context}={}){
  try{
   const request=freeze(copy(input));validateRequest(request);const{trip,operationId}=request,requestDigest=await managedCatalogDigest(request);
   async function authorize(operation,phase){check(await authorizeOwner(context,{operation,trip,operationId})===true,'trip_source_owner_unauthorized');check(await validateEvidence(request.evidence,{requestDigest,request,operation,phase})===true,'trip_source_owner_evidence_required');}
   await authorize('commit','before-read');
   const sourcePayload=sourceTools.prepare(request.packet,{trip,provenance:{...request.sourceProvenance,ownerIntake:{v:1,requestDigest}},includePublicFlightDetails:request.includePublicFlightDetails});
   const catalogStore=()=>createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managedTools.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:request.includePublicFlightDetails})});
   async function coherent(saved,replayed){
    // Reconciliation NEVER writes/rebinds. It only acknowledges this source
    // operation if BOTH current heads still match one committed native binding.
    const initial=await binding.readBindingSnapshot(trip);check(initial&&initial.source.version===saved.version&&initial.source.revision===saved.revision&&initial.source.digest===saved.digest&&initial.source.publicDigest===saved.payload.digests.public,'trip_source_owner_superseded');
    const currentSource=await source.load(trip),currentCatalog=await catalogStore().load(trip);check(currentSource&&currentSource.version===saved.version&&currentSource.digest===saved.digest&&currentCatalog,'trip_source_owner_superseded');
    managedTools.verifyManagedRuntime(currentCatalog.payload.runtime,{trip,source:currentCatalog.source,managed:currentCatalog.managed,bundle:currentCatalog.payload.bundle},{includePublicFlightDetails:request.includePublicFlightDetails});
    check(initial.catalog.revision===currentCatalog.revision&&initial.catalog.version===currentCatalog.version&&initial.catalog.checksum===currentCatalog.checksum&&initial.catalog.runtimeChecksum===currentCatalog.runtimeChecksum&&initial.catalog.mode===currentCatalog.mode&&same(initial.provenance,request.publicProvenance),'trip_source_owner_superseded');
    await authorize('reconcile','before-final-read');const result={v:1,trip,operationId,requestDigest,replayed,source:sourceMetadata(saved),catalog:catalogMetadata(currentCatalog),sourceAndCatalogBound:true};
    const final=await binding.readBindingSnapshot(trip);check(same(final,initial),'trip_source_owner_superseded');return result;
   }
   // Existing immutable operation lookup only; never create a second source
   // record merely to discover whether an unknown native batch committed.
   const prior=await db.prepare('SELECT version FROM trip_source_versions WHERE trip=? AND operation_id=?').bind(trip,operationId).all();check(prior?.success===true&&Array.isArray(prior.results)&&prior.results.length<=1);
   if(prior.results.length){const saved=await source.loadVersion(trip,prior.results[0].version);check(saved&&saved.payload.provenance.ownerIntake?.v===1&&saved.payload.provenance.ownerIntake.requestDigest===requestDigest,'trip_source_owner_idempotency_conflict');return await coherent(saved,true);}
   const current=await catalogStore().load(trip);check(same(expectedCatalog(current),request.expected.catalog),'trip_source_owner_stale');
   // Compiler objects contain intentional undefined optional display slots; the
   // existing managed intake contract consumes their actual serialized wire projection.
   const publicBase=JSON.parse(JSON.stringify(sourceTools.projectPublic(sourcePayload,trip).trips[trip]));
   const managedPayload=managedTools.prepareManagedPayload(publicBase,{trip,current,...request.managed,includePublicFlightDetails:request.includePublicFlightDetails});
   const plan=await source.prepareCommit(trip,request.expected.source,sourcePayload,{operationId});
   if(plan.replayed){check(plan.saved.payload.provenance.ownerIntake?.requestDigest===requestDigest,'trip_source_owner_idempotency_conflict');return await coherent(plan.saved,true);}
   const unchanged=current&&managedPayload.source.digest===current.source.digest&&managedPayload.managed.digest===current.managed.digest&&await managedCatalogDigest(managedPayload.runtime)===current.runtimeChecksum;
   function catalogGuard(){const token=crypto.randomUUID(),e=request.expected.catalog,condition=e===null?'NOT EXISTS(SELECT 1 FROM managed_catalog_heads WHERE trip=?)':'EXISTS(SELECT 1 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version WHERE h.trip=? AND h.revision=? AND h.version=? AND h.mode=? AND v.checksum=? AND v.runtime_checksum=? AND v.source_revision=? AND v.managed_revision=?)';return{before:db.prepare('INSERT INTO trip_runtime_guards(token,accepted) SELECT ?,CASE WHEN '+condition+' THEN 1 ELSE 0 END').bind(token,trip,...(e===null?[]:[e.revision,e.version,e.mode,e.checksum,e.runtimeChecksum,e.sourceRevision,e.managedRevision])),after:db.prepare('DELETE FROM trip_runtime_guards WHERE token=?').bind(token)};}
   if(unchanged){
    const guard=catalogGuard();await authorize('commit','immediate-pre-batch');const statements=[guard.before,...plan.before,...binding.plan(plan.next,current,request.publicProvenance),...plan.after,guard.after];let results;try{results=await db.batch(statements);}catch(error){throw Error(/trip_source_cas|trip_runtime_cas|managed_catalog_cas/.test(String(error?.message))?'trip_source_owner_stale':'trip_source_owner_save_unknown');}check(results?.length===statements.length&&results.every(r=>r?.success===true)&&results[1+plan.headIndex].meta?.changes===1,'trip_source_owner_save_unknown');
   }else{
    const guard=catalogGuard(),store=createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managedTools.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:request.includePublicFlightDetails}),transactionCompanion:async({next})=>{await authorize('commit','immediate-pre-batch');return{before:[guard.before,...plan.before],after:[...binding.plan(plan.next,next,request.publicProvenance),...plan.after,guard.after]};}});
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
