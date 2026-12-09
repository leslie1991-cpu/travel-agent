// Quiz-scoped D1 ownership only; independent of global Registry/content flags.
// No source/provider/ASSETS fallback, result writes or authority activation.
import {createRegistryStore} from './registry.mjs';
import {createRegistryContext} from './registry-context.mjs';
import {createManagedCatalogStore,managedCatalogDigest,MAX_MANAGED_CATALOG_BYTES} from './managed-catalog.mjs';
import {createManagedRuntime} from './managed-runtime.mjs';
import {validatePublicRuntime,verifyManagedRuntime} from './managed-validation.mjs';
import {verifyCatalogProvenanceSnapshot} from './catalog-provenance.mjs';
const check=value=>{if(!value)throw Error('quiz_catalog_unavailable');};
const copy=value=>JSON.parse(JSON.stringify(value));
function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
export function quizCatalogFlag(env={}){check(env.QUIZ_CATALOG_D1===undefined||['inactive','active'].includes(env.QUIZ_CATALOG_D1));return env.QUIZ_CATALOG_D1==='active';}
const snapshotSQL=`SELECT h.trip,h.mode,h.revision AS catalog_revision,h.version,v.checksum AS catalog_checksum,v.runtime_checksum,v.source_revision,v.source_digest,v.managed_revision,v.managed_digest,
 r.mode AS registry_mode,r.revision AS registry_revision,r.snapshot_revision,r.previous_revision,s.source_hash AS registry_source_hash,s.archive_hash AS registry_archive_hash,s.projection_hash AS registry_projection_hash,s.discovery_hash AS registry_discovery_hash,
 p.revision AS provenance_revision,p.runtime_checksum AS provenance_runtime_checksum,p.source_revision AS provenance_source_revision,p.source_digest AS provenance_source_digest,p.managed_revision AS provenance_managed_revision,p.managed_digest AS provenance_managed_digest,p.bound_registry_revision,p.feed_revision,p.checked_at,p.changed_at,p.checksum
 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version
 CROSS JOIN registry_head r JOIN registry_snapshots s ON s.revision=r.snapshot_revision
 LEFT JOIN managed_catalog_provenance p ON p.trip=h.trip AND p.version=h.version
 WHERE h.trip=? AND r.singleton=1 LIMIT 2`;
export function createQuizCatalog(db){
 check(db&&typeof db.prepare==='function');
 const registry=createRegistryStore(db),context=createRegistryContext(registry);
 const managed=createManagedRuntime({enabled:true,store:createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),loadRegistry:context.loadRoster,validateRuntime:validatePublicRuntime});
 async function snapshot(trip){const result=await db.prepare(snapshotSQL).bind(trip).all();check(result?.success===true&&Array.isArray(result.results)&&result.results.length===1);return freeze(copy(result.results[0]));}
 async function load(trip){
  try{
   check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&!['constructor','prototype'].includes(trip));
   const initial=await snapshot(trip);check(initial.mode==='active'&&initial.registry_mode==='active');
   const found=await registry.trip(trip);check(found.trip?.recordType==='trip'&&found.trip.key===trip&&found.revision===initial.registry_revision);
   const route=await registry.route(trip,'quiz');check(route.route&&route.revision===initial.registry_revision);
   const loaded=await managed.load(trip);check(loaded.mode==='active'&&loaded.rosterRevision===initial.registry_revision&&loaded.revision===initial.catalog_revision&&loaded.version===initial.version&&loaded.stored.checksum===initial.catalog_checksum);
   await verifyCatalogProvenanceSnapshot(initial,trip,{catalogRevision:loaded.revision,version:loaded.version,runtimeChecksum:loaded.stored.runtimeChecksum,sourceRevision:loaded.source.revision,sourceDigest:loaded.source.digest,managedRevision:loaded.managed.revision,managedDigest:loaded.managed.digest,registryRevision:loaded.rosterRevision,provenanceRevision:0});
   const runtime=freeze(copy(loaded.runtime));check(runtime.sections.overview.quiz&&Array.isArray(runtime.sections.overview.participants)&&runtime.sections.overview.participants.length>0);
   const body={v:1,ok:true,trip,revision:loaded.revision,version:loaded.version,rosterRevision:loaded.rosterRevision,quiz:copy(runtime.sections.overview.quiz),bank:copy(runtime.sections.quiz??{}),participants:copy(runtime.sections.overview.participants)};
   const catalog=freeze({...body,digest:await managedCatalogDigest(body)});check(new TextEncoder().encode(JSON.stringify(catalog)).length<=MAX_MANAGED_CATALOG_BYTES);
   const entry=freeze(copy(found.trip));
   // Final application await jointly pins catalog/version, Registry/snapshot
   // and signed source provenance after all runtime validation and hashing.
   const final=await snapshot(trip);check(JSON.stringify(final)===JSON.stringify(initial));return {entry,runtime,catalog};
  }catch{throw Error('quiz_catalog_unavailable');}
 }
 return {load};
}
