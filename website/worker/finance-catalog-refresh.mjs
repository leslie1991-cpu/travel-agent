// Unmounted owner capability. No network, source writes, activation or result IO.
// Owner evidence supplies fresh same-revision PRISM/source parity. This module
// checks its exact approved bytes and performs only the finance catalog refresh.
import catalogSource from '../scripts/managed-catalog-source.cjs';
import financeSource from '../scripts/prism-finance-source.cjs';
import {createManagedCatalogStore,managedCatalogDigest} from './managed-catalog.mjs';
import {createCatalogProvenance} from './catalog-provenance.mjs';
import {createRegistryStore} from './registry.mjs';
const check=(v,code='finance_refresh_invalid')=>{if(!v)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>check(object(v)&&Object.keys(v).sort().join()===keys.slice().sort().join());
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const copy=v=>JSON.parse(JSON.stringify(v));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const equal=async(a,b)=>await managedCatalogDigest(a)===await managedCatalogDigest(b);
const rawDigest=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(v=>v.toString(16).padStart(2,'0')).join('');
const columns={
 managed_catalog_versions:['trip','version','revision','source_revision','managed_revision','source_digest','managed_digest','checksum','runtime_checksum','byte_length','chunk_count'],
 managed_catalog_chunks:['trip','version','position','data'],
 managed_catalog_provenance:['trip','version','revision','runtime_checksum','source_revision','source_digest','managed_revision','managed_digest','bound_registry_revision','feed_revision','checked_at','changed_at','checksum']
};
const expectedCatalog=h=>({revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision});
const expectedProof=(h,r,p)=>({catalogRevision:h.revision,version:h.version,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,sourceDigest:h.source.digest,managedRevision:h.managed.revision,managedDigest:h.managed.digest,registryRevision:r.revision,provenanceRevision:p});
const pFinanceNull=p=>p.finance===null;
const validateRuntime=(runtime,context)=>catalogSource.verifyManagedRuntime(runtime,context,{includePublicFlightDetails:true});
function provenanceValue(v){
 exact(v,['feedRevision','checkedAt','changedAt']);check(hex(v.feedRevision));
 for(const key of ['checkedAt','changedAt'])check(typeof v[key]==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v[key])&&Number.isFinite(Date.parse(v[key]))&&new Date(v[key]).toISOString()===v[key]);
 check(v.changedAt<=v.checkedAt);
}
function versionRow(h){const raw=JSON.stringify(h.payload);return {trip:h.trip,version:h.version,source_revision:h.source.revision,managed_revision:h.managed.revision,source_digest:h.source.digest,managed_digest:h.managed.digest,checksum:h.checksum,runtime_checksum:h.runtimeChecksum,byte_length:new TextEncoder().encode(raw).length};}
export function createFinanceCatalogRefresh(db,{authorizeOwner,validateEvidence}={}){
 check(typeof db?.prepare==='function'&&typeof db?.batch==='function'&&typeof authorizeOwner==='function'&&typeof validateEvidence==='function');
 const store=createManagedCatalogStore(db,{validateRuntime});
 async function rows(sql,params=[]){const result=await db.prepare(sql).bind(...params).all();check(result?.success===true&&Array.isArray(result.results),'finance_refresh_unavailable');return result.results;}
 async function registry(packet){
  const r=packet.registry;const found=await rows("SELECT h.revision,h.snapshot_revision,s.archive_hash,s.projection_hash,s.source_hash FROM registry_head h JOIN registry_snapshots s ON s.revision=h.snapshot_revision WHERE h.singleton=1 AND h.mode='active'");
  check(found.length===1&&await equal(found[0],{revision:r.revision,snapshot_revision:r.snapshotRevision,archive_hash:r.archiveHash,projection_hash:r.projectionHash,source_hash:r.sourceHash}),'finance_refresh_registry_changed');
  const route=await createRegistryStore(db).route(packet.trip);check(route.revision===r.revision&&(pFinanceNull(packet)?route.route?.finance===null:route.route?.finance?.provider==='prism'),'finance_refresh_provider_required');
 }
 async function coherent(p,head){
  const r=p.registry,result=await rows("SELECT 1 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version CROSS JOIN registry_head r JOIN registry_snapshots s ON s.revision=r.snapshot_revision WHERE h.trip=? AND h.mode='active' AND h.revision=? AND h.version=? AND v.checksum=? AND r.singleton=1 AND r.mode='active' AND r.revision=? AND r.snapshot_revision=? AND s.archive_hash=? AND s.projection_hash=? AND s.source_hash=?",[p.trip,head.revision,head.version,head.checksum,r.revision,r.snapshotRevision,r.archiveHash,r.projectionHash,r.sourceHash]);
  check(result.length===1,'finance_refresh_stale');
 }
 async function inventory(trip){
  const value={};for(const [table,keys]of Object.entries(columns)){value[table]=await rows(`SELECT ${keys.join(',')} FROM ${table} WHERE trip=? ORDER BY version${table==='managed_catalog_chunks'?',position':''}`,[trip]);}
  check(value.managed_catalog_versions.length>=1&&value.managed_catalog_versions.length<=2&&value.managed_catalog_chunks.length<=514&&value.managed_catalog_provenance.length<=3,'finance_refresh_residue');
  for(const v of value.managed_catalog_versions){
   const chunks=value.managed_catalog_chunks.filter(c=>c.version===v.version);check(chunks.length===v.chunk_count&&chunks.every((c,i)=>c.position===i),'finance_refresh_residue');
   const raw=chunks.map(c=>c.data).join('');check(new TextEncoder().encode(raw).length===v.byte_length&&await rawDigest(raw)===v.checksum,'finance_refresh_residue');
   const payload=JSON.parse(raw);check(payload.trip===trip&&payload.source.revision===v.source_revision&&payload.source.digest===v.source_digest&&payload.managed.revision===v.managed_revision&&payload.managed.digest===v.managed_digest&&await managedCatalogDigest(payload.runtime)===v.runtime_checksum,'finance_refresh_residue');
   validateRuntime(payload.runtime,{trip,source:payload.source,managed:payload.managed,bundle:payload.bundle});
  }
  check(value.managed_catalog_chunks.every(c=>value.managed_catalog_versions.some(v=>v.version===c.version)),'finance_refresh_residue');return value;
 }
 const retained=i=>({versions:i.managed_catalog_versions,provenance:i.managed_catalog_provenance});
 async function verifyProvenance(row,version,registryRevision){
  check(row&&version&&row.revision===0&&row.runtime_checksum===version.runtime_checksum&&row.source_revision===version.source_revision&&row.source_digest===version.source_digest&&row.managed_revision===version.managed_revision&&row.managed_digest===version.managed_digest&&rev(row.bound_registry_revision)&&row.bound_registry_revision<=registryRevision,'finance_refresh_residue');
  provenanceValue({feedRevision:row.feed_revision,checkedAt:row.checked_at,changedAt:row.changed_at});
  check(await managedCatalogDigest({v:1,trip:row.trip,version:row.version,revision:0,runtimeChecksum:row.runtime_checksum,source:{revision:row.source_revision,digest:row.source_digest},managed:{revision:row.managed_revision,digest:row.managed_digest},boundRegistryRevision:row.bound_registry_revision,feedRevision:row.feed_revision,checkedAt:row.checked_at,changedAt:row.changed_at})===row.checksum,'finance_refresh_residue');
 }
 // Every predicate and table/column name is fixed here. Exact row counts plus
 // each captured row guard fence even chunk bytes and cleanup residue in the
 // SAME native transaction as the inherited commit/bind batch.
 function fenced(packet,head,observed){
  return {prepare:db.prepare.bind(db),async batch(statements){
   const guards=[],tokens=[],add=(condition,params)=>{const token=crypto.randomUUID();tokens.push(token);guards.push(db.prepare(`INSERT INTO managed_catalog_guards(token,accepted) SELECT ?,CASE WHEN ${condition} THEN 1 ELSE 0 END`).bind(token,...params));};
   const r=packet.registry;
   add("EXISTS(SELECT 1 FROM registry_head h JOIN registry_snapshots s ON s.revision=h.snapshot_revision WHERE h.singleton=1 AND h.mode='active' AND h.revision=? AND h.snapshot_revision=? AND s.archive_hash=? AND s.projection_hash=? AND s.source_hash=?)",[r.revision,r.snapshotRevision,r.archiveHash,r.projectionHash,r.sourceHash]);
   add("EXISTS(SELECT 1 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version WHERE h.trip=? AND h.mode='active' AND h.revision=? AND h.version=? AND v.checksum=?)",[packet.trip,head.revision,head.version,head.checksum]);
   for(const [table,keys]of Object.entries(columns)){
    add(`(SELECT count(*) FROM ${table} WHERE trip=?)=?`,[packet.trip,observed[table].length]);
    const size=table==='managed_catalog_chunks'?8:1;for(let start=0;start<observed[table].length;start+=size){const group=observed[table].slice(start,start+size);add(group.map(()=>`EXISTS(SELECT 1 FROM ${table} WHERE ${keys.map(k=>k+' IS ?').join(' AND ')})`).join(' AND '),group.flatMap(row=>keys.map(k=>row[k])));}
   }
   let replies;try{replies=await db.batch([...guards,...statements,...tokens.map(token=>db.prepare('DELETE FROM managed_catalog_guards WHERE token=?').bind(token))]);}catch(error){if(String(error?.message).includes('managed_catalog_cas'))throw Error('finance_refresh_stale');throw error;}
   check(Array.isArray(replies)&&replies.length===guards.length+statements.length+tokens.length&&replies.every(r=>r?.success===true),'finance_refresh_outcome_unknown');return replies.slice(guards.length,guards.length+statements.length);
  }};
 }
 async function packetValue(input,context,operation){
  // Strict serialization/depth/accessor validation happens synchronously before
  // either injected authority can yield or mutate the caller's input.
  const digestPromise=managedCatalogDigest(input),p=freeze(copy(input)),digest=await digestPromise;
  exact(p,['v','trip','registry','current','retained','inventoryDigest','finance','translationBaseline','payloadDigest','provenance','provenanceDigest']);check(p.v===1&&typeof p.trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(p.trip));
  check(new TextEncoder().encode(JSON.stringify(p)).length<=20*1024*1024,'finance_refresh_limit');
  check(await authorizeOwner(context,{operation,digest})===true,'finance_refresh_owner_required');check(await validateEvidence(p,{operation,digest})===true,'finance_refresh_evidence_required');
  exact(p.registry,['revision','snapshotRevision','archiveHash','projectionHash','sourceHash']);check(rev(p.registry.revision)&&rev(p.registry.snapshotRevision)&&p.registry.snapshotRevision<=p.registry.revision&&['archiveHash','projectionHash','sourceHash'].every(k=>hex(p.registry[k])));
  exact(p.current,['v','trip','mode','revision','version','checksum','runtimeChecksum','source','managed','payload']);check(p.current.v===1&&p.current.trip===p.trip&&p.current.mode==='active'&&rev(p.current.revision)&&typeof p.current.version==='string'&&/^[a-f0-9-]{36}$/.test(p.current.version));
  check(await rawDigest(JSON.stringify(p.current.payload))===p.current.checksum&&await managedCatalogDigest(p.current.payload.runtime)===p.current.runtimeChecksum);check(await equal(p.current.source,p.current.payload.source)&&await equal(p.current.managed,p.current.payload.managed));
  validateRuntime(p.current.payload.runtime,{trip:p.trip,source:p.current.source,managed:p.current.managed,bundle:p.current.payload.bundle});
  exact(p.retained,['versions','provenance']);check(Array.isArray(p.retained.versions)&&p.retained.versions.length>=1&&p.retained.versions.length<=2&&Array.isArray(p.retained.provenance)&&p.retained.provenance.length===p.retained.versions.length);
  for(const [key,table]of [['versions','managed_catalog_versions'],['provenance','managed_catalog_provenance']])for(const row of p.retained[key]){exact(row,columns[table]);check(row.trip===p.trip);}
  check(new Set(p.retained.versions.map(v=>v.version)).size===p.retained.versions.length&&new Set(p.retained.provenance.map(v=>v.version)).size===p.retained.provenance.length);
  const base=p.retained.versions.find(v=>v.version===p.current.version);check(base,'finance_refresh_residue');const expected=versionRow(p.current);for(const key of Object.keys(expected))check(base[key]===expected[key],'finance_refresh_residue');check(rev(base.revision)&&base.revision<=p.current.revision&&p.retained.versions.every(v=>v.version===base.version||v.revision<base.revision),'finance_refresh_residue');
  for(const v of p.retained.versions)await verifyProvenance(p.retained.provenance.find(row=>row.version===v.version),v,p.registry.revision);
  check(hex(p.inventoryDigest)&&await managedCatalogDigest(p.retained)===p.inventoryDigest);provenanceValue(p.provenance);check(hex(p.provenanceDigest)&&await managedCatalogDigest(p.provenance)===p.provenanceDigest);
  const hasFinance=Object.hasOwn(p.current.payload.runtime.sections,'finances');check(pFinanceNull(p)?!hasFinance:hasFinance,'finance_refresh_no_finance_source');
  const runtime=copy(p.current.payload.runtime);if(!pFinanceNull(p))runtime.sections.finances=financeSource.project(p.finance,p.trip);
  const payload=catalogSource.prepareManagedPayload(runtime,{trip:p.trip,current:p.current,...(p.translationBaseline===null?{}:{translationBaseline:p.translationBaseline}),includePublicFlightDetails:true});
  check(await equal(payload.bundle.records,p.current.payload.bundle.records),'finance_refresh_managed_changed');
  const before=copy(p.current.payload.runtime),after=copy(payload.runtime);delete before.sections.finances;delete after.sections.finances;check(await equal(before,after),'finance_refresh_nonfinance_changed');
  check(hex(p.payloadDigest)&&await managedCatalogDigest(payload)===p.payloadDigest,'finance_refresh_payload_changed');return {packet:p,payload,digest,noOp:await equal(payload,p.current.payload)};
 }
 async function original(p){
  await registry(p);const current=await store.readRuntime(p.trip);check(current?.mode==='active'&&await equal(current,p.current),'finance_refresh_current_changed');
  const observed=await inventory(p.trip);check(await equal(retained(observed),p.retained),'finance_refresh_residue');await coherent(p,current);return {current,observed};
 }
 async function target(p,payload){
  await registry(p);const head=await store.readRuntime(p.trip);check(head?.mode==='active'&&head.revision===p.current.revision+1&&head.version!==p.current.version&&await equal(head.payload,payload),'finance_refresh_target_changed');
  const observed=await inventory(p.trip),versions=observed.managed_catalog_versions,proofs=observed.managed_catalog_provenance;
  check(versions.length===2&&versions.some(v=>v.version===head.version)&&await equal(versions.find(v=>v.version===p.current.version),p.retained.versions.find(v=>v.version===p.current.version)),'finance_refresh_residue');
  for(const v of versions)check([p.current.version,head.version].includes(v.version),'finance_refresh_residue');
  const recorded=proofs.find(v=>v.version===head.version);
  for(const old of p.retained.provenance){const actual=proofs.find(v=>v.version===old.version);check(actual?await equal(actual,old):old.version!==p.current.version&&!!recorded,'finance_refresh_residue');}
  for(const row of proofs)check(row.version===head.version||p.retained.provenance.some(v=>v.version===row.version),'finance_refresh_residue');
  if(recorded){await verifyProvenance(recorded,versions.find(v=>v.version===head.version),p.registry.revision);check(recorded.bound_registry_revision===p.registry.revision&&recorded.feed_revision===p.provenance.feedRevision&&recorded.checked_at===p.provenance.checkedAt&&recorded.changed_at===p.provenance.changedAt,'finance_refresh_provenance_changed');}
  await coherent(p,head);return {head,observed,recorded};
 }
 async function complete(state,{reconciled}){
  const {packet:p,payload,digest}=state,{head,observed,recorded}=await target(p,payload);
  const proof=createCatalogProvenance(fenced(p,head,observed),{authorizeOwner:async()=>true,validateEvidence:async()=>true});
  try{await proof.bind(p.trip,expectedProof(head,p.registry,recorded?0:null),p.provenance);}catch(error){if(['catalog_provenance_stale','finance_refresh_stale'].includes(error.message))throw error;throw Error('finance_refresh_outcome_unknown');}
  const final=await target(p,payload);check(final.recorded&&final.observed.managed_catalog_provenance.length===2,'finance_refresh_residue');
  const provenance=await proof.readActive(p.trip,expectedProof(final.head,p.registry,0));await coherent(p,final.head);
  return {v:1,ok:true,trip:p.trip,digest,reconciled,noOp:false,head:{revision:final.head.revision,version:final.head.version,checksum:final.head.checksum},provenance};
 }
 async function execute(input,{context}={}){
  const state=await packetValue(input,context,'finance-refresh'),{packet:p,payload,noOp,digest}=state;
  const {current,observed}=await original(p);
  if(noOp){
   const proof=createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}),provenance=await proof.readActive(p.trip,expectedProof(current,p.registry,0));
   await original(p);return {v:1,ok:true,trip:p.trip,digest,reconciled:false,noOp:true,head:{revision:current.revision,version:current.version,checksum:current.checksum},provenance};
  }
  try{await createManagedCatalogStore(fenced(p,current,observed),{validateRuntime}).commit(p.trip,expectedCatalog(current),payload);}catch(error){if(['finance_refresh_stale','stale'].includes(error.message))throw error;throw Error('finance_refresh_outcome_unknown');}
  return complete(state,{reconciled:false});
 }
 async function reconcile(input,{context}={}){
  const state=await packetValue(input,context,'finance-refresh-reconcile');check(!state.noOp,'finance_refresh_noop_requires_execute');
  // Inspection resumes only the exact already committed target. It never calls
  // catalog.commit, generates another version or retries an unknown batch.
  return complete(state,{reconciled:true});
 }
 return {execute,reconcile};
}
