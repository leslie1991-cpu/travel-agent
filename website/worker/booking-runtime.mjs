// Inactive read-only composition over an already validated managed runtime.
// No private packet/chunk reads, owner callbacks, routes, writes or fallback.
import {managedCatalogDigest,MAX_MANAGED_CATALOG_BYTES} from './managed-catalog.mjs';
import {verifyCatalogProvenanceSnapshot} from './catalog-provenance.mjs';
const check=value=>{if(!value)throw Error('booking_unavailable');};
const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const uuid=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');
const copy=value=>JSON.parse(JSON.stringify(value));
function freeze(value){if(object(value)||Array.isArray(value)){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
const columns=`b.mode AS booking_mode,b.revision AS booking_revision,b.version AS booking_version,b.booking_digest,b.public_digest,
 bv.revision AS booking_version_revision,bv.booking_digest AS version_booking_digest,bv.public_digest AS version_public_digest,
 bv.packet_digest,bv.checksum AS booking_checksum,bv.source_digest AS booking_source_digest,bv.context_digest,bv.registry_revision AS booking_registry_revision,bv.registry_digest AS booking_registry_digest,bv.byte_length AS booking_bytes,bv.chunk_count AS booking_chunks,
 h.trip,h.mode,h.revision AS catalog_revision,h.version,v.revision AS catalog_version_revision,v.checksum AS catalog_checksum,v.runtime_checksum,v.source_revision,v.source_digest,v.managed_revision,v.managed_digest,
 r.mode AS registry_mode,r.revision AS registry_revision,r.snapshot_revision,r.previous_revision,rs.source_hash AS registry_source_hash,rs.archive_hash AS registry_archive_hash,rs.projection_hash AS registry_projection_hash,rs.discovery_hash AS registry_discovery_hash,json_extract(rs.source_json,'$.digest') AS registry_digest,
 p.revision AS provenance_revision,p.runtime_checksum AS provenance_runtime_checksum,p.source_revision AS provenance_source_revision,p.source_digest AS provenance_source_digest,p.managed_revision AS provenance_managed_revision,p.managed_digest AS provenance_managed_digest,p.bound_registry_revision,p.feed_revision,p.checked_at,p.changed_at,p.checksum`;
// All authority metadata is captured in ONE native snapshot, including the last
// read after hashing/signature validation. Never select a private packet/chunk.
const snapshotSQL=`SELECT ${columns} FROM booking_heads b
 JOIN booking_versions bv ON bv.trip=b.trip AND bv.version=b.version
 JOIN managed_catalog_heads h ON h.trip=b.trip
 JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version
 CROSS JOIN registry_head r JOIN registry_snapshots rs ON rs.revision=r.snapshot_revision
 LEFT JOIN managed_catalog_provenance p ON p.trip=h.trip AND p.version=h.version
 WHERE b.trip=? AND r.singleton=1 LIMIT 2`;
function metadata(row,trip){
 check(row.trip===trip&&row.booking_mode==='active'&&row.mode==='active'&&row.registry_mode==='active');
 check(['booking_revision','booking_version_revision','catalog_revision','catalog_version_revision','source_revision','managed_revision','registry_revision','snapshot_revision','booking_registry_revision'].every(k=>revision(row[k])));
 check(row.booking_version_revision<=row.booking_revision&&row.catalog_version_revision<=row.catalog_revision&&row.booking_registry_revision<=row.registry_revision);
 check(uuid(row.booking_version)&&uuid(row.version));
 check(['booking_digest','public_digest','version_booking_digest','version_public_digest','packet_digest','booking_checksum','booking_source_digest','context_digest','booking_registry_digest','catalog_checksum','runtime_checksum','source_digest','managed_digest','registry_source_hash','registry_archive_hash','registry_projection_hash','registry_discovery_hash','registry_digest'].every(k=>hex(row[k])));
 check(row.booking_digest===row.version_booking_digest&&row.public_digest===row.version_public_digest);
 check(Number.isSafeInteger(row.booking_bytes)&&row.booking_bytes>0&&row.booking_bytes<=32*1024*1024&&Number.isInteger(row.booking_chunks)&&row.booking_chunks>=1&&row.booking_chunks<=513);
 check(row.previous_revision===null||revision(row.previous_revision));
}
function matchesManaged(row,value,trip){
 check(exact(value,['v','trip','mode','revision','version','source','managed','stored','rosterRevision','runtime'])&&value.v===1&&value.trip===trip&&value.mode==='active'&&object(value.runtime)&&object(value.runtime.sections)&&exact(value.stored,['checksum','runtimeChecksum'])&&exact(value.source,['revision','digest'])&&exact(value.managed,['revision','digest']));
 check(value.revision===row.catalog_revision&&value.version===row.version&&value.stored.checksum===row.catalog_checksum&&value.stored.runtimeChecksum===row.runtime_checksum&&value.source.revision===row.source_revision&&value.source.digest===row.source_digest&&value.managed.revision===row.managed_revision&&value.managed.digest===row.managed_digest&&value.rosterRevision===row.registry_revision);
}
/** compose(db,{loadManaged}) -> {load(trip)}.
 * loadManaged is the trusted existing managed.load validator, including public
 * schema/privacy, full catalog hashes and current Registry roster composition.
 * This adapter preserves its envelope exactly; private metadata stays internal.
 */
export function compose(db,{loadManaged}={}){
 check(typeof db?.prepare==='function'&&typeof loadManaged==='function');
 async function snapshot(trip){const result=await db.prepare(snapshotSQL).bind(trip).all();check(result?.success===true&&Array.isArray(result.results)&&result.results.length===1);return freeze(copy(result.results[0]));}
 async function load(trip){
  try{
   check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&!['constructor','prototype'].includes(trip));
   const initial=await snapshot(trip);metadata(initial,trip);
   const value=freeze(copy(await loadManaged(trip)));matchesManaged(initial,value,trip);
   check(new TextEncoder().encode(JSON.stringify(value.runtime)).length<=MAX_MANAGED_CATALOG_BYTES);
   const sections=Object.fromEntries(['bookings','bookingChecklist','stays'].filter(k=>Object.hasOwn(value.runtime.sections,k)).map(k=>[k,value.runtime.sections[k]]));
   check(await managedCatalogDigest(sections)===initial.public_digest);
   await verifyCatalogProvenanceSnapshot(initial,trip,{catalogRevision:value.revision,version:value.version,runtimeChecksum:value.stored.runtimeChecksum,sourceRevision:value.source.revision,sourceDigest:value.source.digest,managedRevision:value.managed.revision,managedDigest:value.managed.digest,registryRevision:value.rosterRevision,provenanceRevision:0});
   // Last application await. The single native snapshot jointly pins every
   // authority checked above; no asynchronous validation follows this query.
   const final=await snapshot(trip);check(JSON.stringify(final)===JSON.stringify(initial));
   return value;
  }catch{throw Error('booking_unavailable');}
 }
 return {load};
}
