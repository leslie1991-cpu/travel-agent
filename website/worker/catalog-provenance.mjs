// Owner-attested original source provenance, never a new source fetch or clock.
// Composition callers supply the exact managed-runtime/Registry snapshot they
// loaded. A D1 read keeps the original source timestamps, however old they are.
import {managedCatalogDigest} from './managed-catalog.mjs';
const check=(value,code='catalog_provenance_invalid')=>{if(!value)throw Error(code);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const keys=['catalogRevision','version','runtimeChecksum','sourceRevision','sourceDigest','managedRevision','managedDigest','registryRevision','provenanceRevision'];
const copy=v=>JSON.parse(JSON.stringify(v));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
function expectedValue(trip,expected){
 check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&exact(expected,keys));
 check(['catalogRevision','sourceRevision','managedRevision','registryRevision'].every(key=>revision(expected[key]))&&[null,0].includes(expected.provenanceRevision));
 check(typeof expected.version==='string'&&/^[a-f0-9-]{36}$/.test(expected.version)&&['runtimeChecksum','sourceDigest','managedDigest'].every(key=>hex(expected[key])));
}
function provenanceValue(value){
 check(exact(value,['feedRevision','checkedAt','changedAt'])&&hex(value.feedRevision));
 for(const key of ['checkedAt','changedAt'])check(typeof value[key]==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value[key])&&Number.isFinite(Date.parse(value[key]))&&new Date(value[key]).toISOString()===value[key]);
 check(value.changedAt<=value.checkedAt);
}
const columns=`h.trip,h.mode,h.revision AS catalog_revision,h.version,v.runtime_checksum,v.source_revision,v.source_digest,v.managed_revision,v.managed_digest,r.mode AS registry_mode,r.revision AS registry_revision,p.revision AS provenance_revision,p.runtime_checksum AS provenance_runtime_checksum,p.source_revision AS provenance_source_revision,p.source_digest AS provenance_source_digest,p.managed_revision AS provenance_managed_revision,p.managed_digest AS provenance_managed_digest,p.bound_registry_revision,p.feed_revision,p.checked_at,p.changed_at,p.checksum`;
const snapshotSQL=`SELECT ${columns} FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version CROSS JOIN registry_head r LEFT JOIN managed_catalog_provenance p ON p.trip=h.trip AND p.version=h.version WHERE h.trip=? AND r.singleton=1 LIMIT 2`;
function matches(row,trip,e,active){
 check(row&&row.trip===trip&&row.version===e.version&&row.catalog_revision===e.catalogRevision&&row.runtime_checksum===e.runtimeChecksum&&row.source_revision===e.sourceRevision&&row.source_digest===e.sourceDigest&&row.managed_revision===e.managedRevision&&row.managed_digest===e.managedDigest,'catalog_provenance_stale');
 check((active?row.mode==='active':['prepared','active'].includes(row.mode))&&row.registry_mode==='active'&&row.registry_revision===e.registryRevision,'catalog_provenance_stale');
}
function signed(row){return {v:1,trip:row.trip,version:row.version,revision:row.provenance_revision,runtimeChecksum:row.provenance_runtime_checksum,source:{revision:row.provenance_source_revision,digest:row.provenance_source_digest},managed:{revision:row.provenance_managed_revision,digest:row.provenance_managed_digest},boundRegistryRevision:row.bound_registry_revision,feedRevision:row.feed_revision,checkedAt:row.checked_at,changedAt:row.changed_at};}
function publicValue(row){return {v:1,trip:row.trip,version:row.version,catalogRevision:row.catalog_revision,registryRevision:row.registry_revision,provenanceRevision:row.provenance_revision,source:{revision:row.source_revision,digest:row.source_digest},managed:{revision:row.managed_revision,digest:row.managed_digest},feedRevision:row.feed_revision,checkedAt:row.checked_at,changedAt:row.changed_at};}
async function verify(row){
 check(row.provenance_revision===0&&row.provenance_runtime_checksum===row.runtime_checksum&&row.provenance_source_revision===row.source_revision&&row.provenance_source_digest===row.source_digest&&row.provenance_managed_revision===row.managed_revision&&row.provenance_managed_digest===row.managed_digest&&revision(row.bound_registry_revision)&&row.bound_registry_revision<=row.registry_revision,'catalog_provenance_unavailable');
 provenanceValue({feedRevision:row.feed_revision,checkedAt:row.checked_at,changedAt:row.changed_at});check(hex(row.checksum)&&await managedCatalogDigest(signed(row))===row.checksum,'catalog_provenance_unavailable');
}
// Read-only verifier for an already captured trusted native snapshot. It does
// not read, authorize or write; callers must perform a final coherent read after
// this asynchronous signature check before accepting their own composition.
export async function verifyCatalogProvenanceSnapshot(input,trip,expected){
 const row=freeze(copy(input)),e=freeze(copy(expected));expectedValue(trip,e);
 matches(row,trip,e,true);await verify(row);return publicValue(row);
}
// Trusted statement builder for a caller's SAME native catalog transaction.
// It validates/signs evidence but neither authorizes nor executes a mutation.
export async function prepareCatalogProvenanceInsert(db,trip,input,provenance){
 const e=freeze(copy(input)),value=freeze(copy(provenance));expectedValue(trip,e);provenanceValue(value);check(e.provenanceRevision===null);
 const signedValue={v:1,trip,version:e.version,revision:0,runtimeChecksum:e.runtimeChecksum,source:{revision:e.sourceRevision,digest:e.sourceDigest},managed:{revision:e.managedRevision,digest:e.managedDigest},boundRegistryRevision:e.registryRevision,...value};
 const checksum=await managedCatalogDigest(signedValue);
 return {checksum,statement:db.prepare('INSERT INTO managed_catalog_provenance VALUES(?,?,0,?,?,?,?,?,?,?,?,?,?)').bind(trip,e.version,e.runtimeChecksum,e.sourceRevision,e.sourceDigest,e.managedRevision,e.managedDigest,e.registryRevision,value.feedRevision,value.checkedAt,value.changedAt,checksum)};
}
export function createCatalogProvenance(db,{authorizeOwner,validateEvidence}={}){
 check(db?.prepare&&db?.batch&&typeof authorizeOwner==='function'&&typeof validateEvidence==='function');
 async function snapshot(trip){const result=await db.prepare(snapshotSQL).bind(trip).all();check(result?.success===true&&Array.isArray(result.results)&&result.results.length===1,'catalog_provenance_unavailable');return result.results[0];}
 async function finalRead(trip,e,active,original){
  const latest=await snapshot(trip);matches(latest,trip,e,active);check(same(latest,original),'catalog_provenance_stale');
  // Final coherent query pairs provenance, catalog head and Registry revision.
  // No application await follows these comparisons or the public projection.
  return publicValue(latest);
 }
 async function readActive(trip,input){
  const e=copy(input);expectedValue(trip,e);const row=await snapshot(trip);matches(row,trip,e,true);await verify(row);return finalRead(trip,e,true,row);
 }
 async function bind(trip,input,provenance,{context}={}){
  const e=freeze(copy(input)),value=freeze(copy(provenance));expectedValue(trip,e);provenanceValue(value);
  check(await authorizeOwner(context,{operation:'bind',trip})===true,'catalog_provenance_owner_required');
  check(await validateEvidence(value,{trip,expected:e,operation:'bind'})===true,'catalog_provenance_evidence_required');
  const row=await snapshot(trip);matches(row,trip,e,false);
  if(row.provenance_revision!==null){
   check(e.provenanceRevision===row.provenance_revision,'catalog_provenance_stale');await verify(row);
   check(row.feed_revision===value.feedRevision&&row.checked_at===value.checkedAt&&row.changed_at===value.changedAt,'catalog_provenance_immutable');return finalRead(trip,e,false,row);
  }
  check(e.provenanceRevision===null,'catalog_provenance_stale');
  const prepared=await prepareCatalogProvenanceInsert(db,trip,e,value),checksum=prepared.checksum,token=crypto.randomUUID();
  const guard=db.prepare(`INSERT INTO managed_catalog_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(
   SELECT 1 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version CROSS JOIN registry_head r
   WHERE h.trip=? AND h.version=? AND h.revision=? AND h.mode IN ('prepared','active') AND v.runtime_checksum=? AND v.source_revision=? AND v.source_digest=? AND v.managed_revision=? AND v.managed_digest=? AND r.singleton=1 AND r.mode='active' AND r.revision=?
   AND NOT EXISTS(SELECT 1 FROM managed_catalog_provenance p WHERE p.trip=h.trip AND p.version=h.version)) THEN 1 ELSE 0 END`).bind(token,trip,e.version,e.catalogRevision,e.runtimeChecksum,e.sourceRevision,e.sourceDigest,e.managedRevision,e.managedDigest,e.registryRevision);
  try{const results=await db.batch([guard,prepared.statement,db.prepare('DELETE FROM managed_catalog_provenance WHERE trip=? AND NOT EXISTS(SELECT 1 FROM managed_catalog_versions v WHERE v.trip=managed_catalog_provenance.trip AND v.version=managed_catalog_provenance.version)').bind(trip),db.prepare('DELETE FROM managed_catalog_guards WHERE token=?').bind(token)]);check(results?.length===4&&results.every(r=>r.success===true)&&results[1].meta?.changes===1,'catalog_provenance_save_unknown');}catch(error){throw Error(String(error.message).includes('managed_catalog_cas')?'catalog_provenance_stale':'catalog_provenance_save_unknown');}
  const saved=await snapshot(trip);matches(saved,trip,e,false);await verify(saved);check(saved.checksum===checksum,'catalog_provenance_save_unknown');return finalRead(trip,e,false,saved);
 }
 return {bind,readActive};
}
