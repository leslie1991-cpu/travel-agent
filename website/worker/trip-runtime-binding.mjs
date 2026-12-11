// Trusted owner composition only. No routes, source fetches or implicit writes.
const check=value=>{if(!value)throw Error('trip_runtime_binding_invalid');};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v);
function provenance(value){
 check(value&&Object.keys(value).sort().join()==='changedAt,checkedAt,feedRevision');
 check(hex(value.feedRevision)&&[value.checkedAt,value.changedAt].every(v=>typeof v==='string'&&Number.isFinite(Date.parse(v)))&&Date.parse(value.changedAt)<=Date.parse(value.checkedAt));
 return JSON.stringify(value);
}
export const tripRuntimeBindingSchema=`
CREATE TABLE IF NOT EXISTS trip_runtime_bindings (
 trip TEXT PRIMARY KEY,
 source_revision INTEGER NOT NULL CHECK(source_revision>=0), source_version TEXT NOT NULL,
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64), source_public_digest TEXT NOT NULL CHECK(length(source_public_digest)=64),
 catalog_revision INTEGER NOT NULL CHECK(catalog_revision>=0), catalog_version TEXT NOT NULL,
 catalog_checksum TEXT NOT NULL CHECK(length(catalog_checksum)=64), runtime_checksum TEXT NOT NULL CHECK(length(runtime_checksum)=64),
 provenance_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trip_runtime_guards (
 token TEXT PRIMARY KEY, accepted INTEGER NOT NULL CONSTRAINT trip_runtime_cas CHECK(accepted=1)
);`;
export function createTripRuntimeBinding(db){
 check(db?.prepare&&db?.batch);
 // Execute this plan in the SAME native batch as both head changes. A failed
 // guard aborts the complete transaction; no sequential SQL facade is valid.
 function plan(source,catalog,proof){
  check(slug(source?.trip)&&source.trip===catalog?.trip&&rev(source.revision)&&uuid(source.version)&&hex(source.digest)&&hex(source.payload?.digests?.public));
  check(rev(catalog.revision)&&uuid(catalog.version)&&hex(catalog.checksum)&&hex(catalog.runtimeChecksum));
  const trip=source.trip,token=crypto.randomUUID(),proofJSON=provenance(proof);
  const values=[trip,source.revision,source.version,source.digest,source.payload.digests.public,catalog.revision,catalog.version,catalog.checksum,catalog.runtimeChecksum,proofJSON];
  return [db.prepare(`INSERT INTO trip_runtime_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(
   SELECT 1 FROM trip_source_heads s JOIN trip_source_versions sv ON sv.trip=s.trip AND sv.version=s.version
   JOIN managed_catalog_heads c ON c.trip=s.trip JOIN managed_catalog_versions cv ON cv.trip=c.trip AND cv.version=c.version
   WHERE s.trip=? AND s.revision=? AND s.version=? AND s.digest=? AND sv.public_digest=?
   AND c.revision=? AND c.version=? AND cv.checksum=? AND cv.runtime_checksum=?) THEN 1 ELSE 0 END`).bind(token,...values.slice(0,-1)),
   db.prepare(`INSERT INTO trip_runtime_bindings(trip,source_revision,source_version,source_digest,source_public_digest,catalog_revision,catalog_version,catalog_checksum,runtime_checksum,provenance_json)
   VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(trip) DO UPDATE SET source_revision=excluded.source_revision,source_version=excluded.source_version,source_digest=excluded.source_digest,source_public_digest=excluded.source_public_digest,catalog_revision=excluded.catalog_revision,catalog_version=excluded.catalog_version,catalog_checksum=excluded.catalog_checksum,runtime_checksum=excluded.runtime_checksum,provenance_json=excluded.provenance_json`).bind(...values),
   db.prepare('DELETE FROM trip_runtime_guards WHERE token=?').bind(token)];
 }
 async function readSnapshot(trip,withRegistry=false){
  check(slug(trip));
  // One SQL statement observes the binding and BOTH live heads, not separate
  // reads which can accidentally combine different accepted transactions.
  const result=await db.prepare(`SELECT b.*,s.revision AS actual_source_revision,s.version AS actual_source_version,s.digest AS actual_source_digest,
   sv.public_digest AS actual_source_public_digest,c.mode,c.revision AS actual_catalog_revision,c.version AS actual_catalog_version,
   cv.checksum AS actual_catalog_checksum,cv.runtime_checksum AS actual_runtime_checksum,cv.source_revision AS catalog_source_revision,cv.source_digest AS catalog_source_digest,cv.managed_revision,cv.managed_digest${withRegistry?`,
   r.mode AS registry_mode,r.revision AS registry_revision,r.snapshot_revision,r.previous_revision,
   rs.source_hash AS registry_source_hash,rs.archive_hash AS registry_archive_hash,
   rs.projection_hash AS registry_projection_hash,rs.discovery_hash AS registry_discovery_hash,
   json_extract(rs.source_json,'$.digest') AS registry_digest`:''}
   FROM trip_runtime_bindings b LEFT JOIN trip_source_heads s ON s.trip=b.trip
   LEFT JOIN trip_source_versions sv ON sv.trip=s.trip AND sv.version=s.version
   LEFT JOIN managed_catalog_heads c ON c.trip=b.trip LEFT JOIN managed_catalog_versions cv ON cv.trip=c.trip AND cv.version=c.version
   ${withRegistry?'CROSS JOIN registry_head r JOIN registry_snapshots rs ON rs.revision=r.snapshot_revision':''}
   WHERE b.trip=?${withRegistry?' AND r.singleton=1':''}`).bind(trip).all();
  check(result?.success===true&&Array.isArray(result.results)&&result.results.length<=1);
  if(!result.results.length)return null;
  const r=result.results[0];
  for(const name of ['source_revision','source_version','source_digest','source_public_digest','catalog_revision','catalog_version','catalog_checksum','runtime_checksum'])check(r[name]===r['actual_'+name]);
  check(rev(r.source_revision)&&uuid(r.source_version)&&hex(r.source_digest)&&hex(r.source_public_digest)&&rev(r.catalog_revision)&&uuid(r.catalog_version)&&hex(r.catalog_checksum)&&hex(r.runtime_checksum)&&['prepared','active','paused'].includes(r.mode));
  const proof=JSON.parse(r.provenance_json);provenance(proof);
  const binding={v:1,trip,source:{trip,revision:r.source_revision,version:r.source_version,digest:r.source_digest,publicDigest:r.source_public_digest},
   catalog:{mode:r.mode,revision:r.catalog_revision,version:r.catalog_version,checksum:r.catalog_checksum,runtimeChecksum:r.runtime_checksum,source:{revision:r.catalog_source_revision,digest:r.catalog_source_digest},managed:{revision:r.managed_revision,digest:r.managed_digest}},provenance:proof};
  if(!withRegistry)return binding;
  check(r.registry_mode==='active'&&rev(r.registry_revision)&&rev(r.snapshot_revision)&&r.snapshot_revision<=r.registry_revision&&
   (r.previous_revision===null||rev(r.previous_revision)&&r.previous_revision<r.snapshot_revision)&&
   ['registry_source_hash','registry_archive_hash','registry_projection_hash','registry_discovery_hash','registry_digest'].every(name=>hex(r[name])));
  const registry={mode:r.registry_mode,revision:r.registry_revision,snapshotRevision:r.snapshot_revision,previousRevision:r.previous_revision,
   sourceHash:r.registry_source_hash,archiveHash:r.registry_archive_hash,projectionHash:r.registry_projection_hash,discoveryHash:r.registry_discovery_hash,digest:r.registry_digest};
  return {binding,registry};
 }
 const readBindingSnapshot=trip=>readSnapshot(trip);
 // Booking composition additionally joins the current Registry in the SAME
 // native snapshot; a separate late Registry query would leave another race.
 const readRegistryBindingSnapshot=trip=>readSnapshot(trip,true);
 return {plan,readBindingSnapshot,readRegistryBindingSnapshot};
}
