// Inactive private owner primitive. No routes, external calls or source writes.
import {createManagedCatalogStore,managedCatalogDigest} from './managed-catalog.mjs';
import {createCatalogProvenance,prepareCatalogProvenanceInsert} from './catalog-provenance.mjs';
import {createRegistryOwner,createRegistryStore} from './registry.mjs';
import registrySource from '../scripts/managed-registry-source.cjs';
export const MAX_BOOKING_BYTES=32*1024*1024;
const encoder=new TextEncoder(),modes=['prepared','active','paused'];
const check=(value,code='booking_invalid')=>{if(!value)throw Error(code);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const tripKey=trip=>check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
function snapshotJSON(value,seen=new Set(),depth=0){
 check(depth<=100);if(value===null||['string','boolean'].includes(typeof value))return value;
 if(typeof value==='number'){check(Number.isFinite(value));return value;}
 check(value&&typeof value==='object'&&!seen.has(value)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(value)));
 const keys=Reflect.ownKeys(value),array=Array.isArray(value);check(keys.every(k=>typeof k==='string'&&(array&&k==='length'||Object.getOwnPropertyDescriptor(value,k).enumerable)));if(array)check(Object.keys(value).length===value.length&&Object.keys(value).every((key,i)=>key===String(i)));
 seen.add(value);const entries=[];for(const key of Object.keys(value)){const descriptor=Object.getOwnPropertyDescriptor(value,key);check(!['__proto__','prototype','constructor'].includes(key)&&Object.hasOwn(descriptor,'value'));entries.push([key,snapshotJSON(descriptor.value,seen,depth+1)]);}seen.delete(value);
 return freeze(array?entries.map(([,child])=>child):Object.fromEntries(entries));
}
const same=async(a,b)=>await managedCatalogDigest(a)===await managedCatalogDigest(b);
const bytesHash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
const sections=runtime=>Object.fromEntries(['bookings','bookingChecklist','stays'].filter(k=>Object.hasOwn(runtime.sections,k)).map(k=>[k,runtime.sections[k]]));
const catalogExpected=h=>h?{revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision}:null;
const currentCatalog=h=>h?{v:1,trip:h.trip,mode:h.mode,revision:h.revision,payload:h.payload}:null;
const expected=head=>head?{revision:head.revision,digest:head.bookingDigest}:null;
function expectedValue(e){check(e===null||exact(e,['revision','digest'])&&revision(e.revision)&&hex(e.digest));}
function split(bytes){const decoder=new TextDecoder('utf-8',{fatal:true}),parts=[];for(let start=0;start<bytes.length;){let end=Math.min(start+65536,bytes.length);while(end<bytes.length&&(bytes[end]&192)===128)end--;parts.push(decoder.decode(bytes.subarray(start,end)));start=end;}return parts;}
async function packetValue(input){
 // Synchronous descriptor validation/snapshot precedes every await: getters,
 // toJSON, sparse arrays and caller mutation cannot change accepted bytes.
 const packet=snapshotJSON(input);await managedCatalogDigest(packet);
 check(encoder.encode(JSON.stringify(packet)).length<=MAX_BOOKING_BYTES,'booking_limit');
 check(exact(packet,['v','scope','trip','context','source','private','bookingDigest','public','digest'])&&packet.v===1&&packet.scope==='private-booking-source');tripKey(packet.trip);
 check(exact(packet.private,['sections','families'])&&exact(packet.public,['sections','projectionDigest','managed','expectedManagedHeadDigest']));
 check(exact(packet.source,['packetDigest','sourceDigest','contextDigest'])&&Object.values(packet.source).every(hex));
 check(exact(packet.context,['registry','source','expectedHead','provenance','managed','includePublicFlightDetails']));
 check(exact(packet.context.registry,['trip','revision','digest'])&&packet.context.registry.trip===packet.trip&&revision(packet.context.registry.revision)&&hex(packet.context.registry.digest));
 expectedValue(packet.context.expectedHead);
 const {digest,...body}=packet;check(hex(digest)&&await managedCatalogDigest(body)===digest);
 check(await managedCatalogDigest(packet.private.sections)===packet.bookingDigest&&await managedCatalogDigest(packet.public.sections)===packet.public.projectionDigest);
 check(await same(sections(packet.public.managed.runtime),packet.public.sections));
 return packet;
}
// Trusted private readers only. Full packet integrity is shared with owner
// operations; no mutation authority callbacks, batch capability or writes.
export function createBookingRecordsReader(db){
 check(typeof db?.prepare==='function');
 async function rows(sql,values=[]){const result=await db.prepare(sql).bind(...values).all();check(result?.success===true&&Array.isArray(result.results),'booking_unavailable');return result.results;}
 async function status(trip){
  tripKey(trip);const result=await rows('SELECT trip,mode,revision,version,booking_digest,public_digest FROM booking_heads WHERE trip=?',[trip]);if(!result.length)return null;check(result.length===1,'booking_unavailable');const h=result[0];check(modes.includes(h.mode)&&revision(h.revision)&&hex(h.booking_digest)&&hex(h.public_digest)&&typeof h.version==='string'&&/^[a-f0-9-]{36}$/.test(h.version),'booking_unavailable');return {v:1,trip,mode:h.mode,revision:h.revision,version:h.version,bookingDigest:h.booking_digest,publicDigest:h.public_digest};
 }
 async function load(trip){
  tripKey(trip);
  const result=await rows('SELECT h.mode,h.revision AS head_revision,h.booking_digest AS head_booking_digest,h.public_digest AS head_public_digest,h.version,v.*,c.position,c.data FROM booking_heads h LEFT JOIN booking_versions v ON v.trip=h.trip AND v.version=h.version LEFT JOIN booking_chunks c ON c.trip=h.trip AND c.version=h.version WHERE h.trip=? ORDER BY c.position',[trip]);
  if(!result.length)return null;const h=result[0];
  check(h.trip===trip&&typeof h.version==='string'&&/^[a-f0-9-]{36}$/.test(h.version)&&modes.includes(h.mode)&&revision(h.head_revision)&&revision(h.revision)&&h.revision<=h.head_revision&&h.booking_digest===h.head_booking_digest&&h.public_digest===h.head_public_digest&&[h.packet_digest,h.checksum,h.booking_digest,h.public_digest,h.source_digest,h.context_digest,h.registry_digest].every(hex)&&revision(h.registry_revision)&&Number.isSafeInteger(h.byte_length)&&h.byte_length>0&&h.byte_length<=MAX_BOOKING_BYTES&&Number.isInteger(h.chunk_count)&&h.chunk_count>=1&&h.chunk_count<=513&&result.length===h.chunk_count,'booking_unavailable');
  const parts=[];for(let i=0;i<result.length;i++){const row=result[i];check(Object.keys(h).filter(k=>!['position','data'].includes(k)).every(k=>row[k]===h[k])&&row.position===i&&typeof row.data==='string'&&encoder.encode(row.data).length>0&&encoder.encode(row.data).length<=65536,'booking_unavailable');parts.push(row.data);}
  const raw=parts.join(''),bytes=encoder.encode(raw);check(bytes.length===h.byte_length&&await bytesHash(bytes)===h.checksum,'booking_unavailable');let packet;try{packet=await packetValue(JSON.parse(raw));}catch{throw Error('booking_unavailable');}
  check(packet.trip===trip&&packet.digest===h.packet_digest&&packet.bookingDigest===h.booking_digest&&packet.public.projectionDigest===h.public_digest&&packet.source.sourceDigest===h.source_digest&&packet.source.contextDigest===h.context_digest&&packet.context.registry.revision===h.registry_revision&&packet.context.registry.digest===h.registry_digest,'booking_unavailable');
  return freeze({v:1,trip,mode:h.mode,revision:h.head_revision,version:h.version,bookingDigest:h.booking_digest,publicDigest:h.public_digest,packetDigest:packet.digest,packet});
 }
 return {status,load};
}
export function createBookingRecords(db,{authorizeOwner,validateEvidence,validatePacket,loadSource,validateRuntime,validateActivation}={}){
 check(db?.prepare&&db?.batch&&[authorizeOwner,validateEvidence,validatePacket,loadSource,validateRuntime,validateActivation].every(v=>typeof v==='function'));
 const catalog=()=>createManagedCatalogStore(db,{validateRuntime});
 const {status,load}=createBookingRecordsReader(db);
 async function rows(sql,values=[]){const result=await db.prepare(sql).bind(...values).all();check(result?.success===true&&Array.isArray(result.results),'booking_unavailable');return result.results;}
 function registryCondition(packet){return {sql:"EXISTS(SELECT 1 FROM registry_head r JOIN registry_snapshots s ON s.revision=r.snapshot_revision WHERE r.singleton=1 AND r.mode='active' AND r.revision=? AND json_extract(s.source_json,'$.digest')=?)",values:[packet.context.registry.revision,packet.context.registry.digest]};}
 function fenceSpec(packet,old,catalogHead,parent=registryCondition(packet)){
  const own=old?'EXISTS(SELECT 1 FROM booking_heads WHERE trip=? AND revision=? AND version=? AND booking_digest=? AND public_digest=? AND mode=?)':'NOT EXISTS(SELECT 1 FROM booking_heads WHERE trip=?) AND NOT EXISTS(SELECT 1 FROM booking_versions WHERE trip=?) AND NOT EXISTS(SELECT 1 FROM booking_chunks WHERE trip=?)',ownValues=old?[packet.trip,old.revision,old.version,old.bookingDigest,old.publicDigest,old.mode]:[packet.trip,packet.trip,packet.trip];
  const managed=catalogHead?'EXISTS(SELECT 1 FROM managed_catalog_heads WHERE trip=? AND revision=? AND version=? AND mode=?)':'NOT EXISTS(SELECT 1 FROM managed_catalog_heads WHERE trip=?)',managedValues=catalogHead?[packet.trip,catalogHead.revision,catalogHead.version,catalogHead.mode]:[packet.trip];
  return {sql:parent.sql+' AND '+own+' AND '+managed,values:[...parent.values,...ownValues,...managedValues]};
 }
 function fence(packet,old,catalogHead,token,parent){
  const spec=fenceSpec(packet,old,catalogHead,parent);return db.prepare('INSERT INTO booking_guards(token,accepted) SELECT ?,CASE WHEN '+spec.sql+' THEN 1 ELSE 0 END').bind(token,...spec.values);
 }
 async function catalogResidue(trip,head){
  const versions=await rows('SELECT version,revision,chunk_count FROM managed_catalog_versions WHERE trip=? ORDER BY revision',[trip]);
  check(versions.length<=(head?2:0)&&(!head||versions.some(v=>v.version===head.version)),'booking_catalog_residue');
  const current=versions.find(v=>v.version===head?.version);for(const v of versions)check(v.version===head.version||v.revision<current.revision,'booking_catalog_residue');
  const ids=versions.map(v=>v.version),slots=ids.map(()=>'?').join(','),condition=ids.length?'version NOT IN ('+slots+')':'1';
  for(const table of ['managed_catalog_chunks','managed_catalog_provenance'])check((await rows('SELECT 1 FROM '+table+' WHERE trip=? AND '+condition+' LIMIT 1',[trip,...ids])).length===0,'booking_catalog_residue');
  for(const v of versions){const positions=await rows('SELECT position FROM managed_catalog_chunks WHERE trip=? AND version=? ORDER BY position',[trip,v.version]);check(positions.length===v.chunk_count&&positions.every((p,i)=>p.position===i),'booking_catalog_residue');}
  // This guard runs in the SAME batch before inherited cleanup can prune an
  // unexpected concurrent row. Current and previous valid catalog versions
  // retain their existing two-version policy; private booking history never does.
  const token=crypto.randomUUID(),tests=['(SELECT COUNT(*) FROM managed_catalog_versions WHERE trip=?)=?'],values=[trip,versions.length];
  for(const table of ['managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance']){tests.push('NOT EXISTS(SELECT 1 FROM '+table+' WHERE trip=? AND '+condition+')');values.push(trip,...ids);}
  for(const v of versions){tests.push('(SELECT COUNT(*) FROM managed_catalog_chunks WHERE trip=? AND version=?)=?');values.push(trip,v.version,v.chunk_count);}
  return {guard:db.prepare('INSERT INTO booking_guards(token,accepted) SELECT ?,CASE WHEN '+tests.join(' AND ')+' THEN 1 ELSE 0 END').bind(token,...values),cleanup:db.prepare('DELETE FROM booking_guards WHERE token=?').bind(token)};
 }
 async function transaction(statements){try{const result=await db.batch(statements);check(result?.length===statements.length&&result.every(r=>r?.success===true),'booking_save_unknown');}catch(error){throw Error(/booking_cas|managed_catalog_cas/.test(String(error.message))?'booking_stale':'booking_save_unknown');}}
 async function fresh(packet){
  // Only the trusted owner supplies this evaluated read, never request data.
  // Two captures detect changed source/root/context; cross-system Google writes
  // still require the existing coordinated owner freeze, not a fictional D1 CAS.
  const source=snapshotJSON(await loadSource(packet.trip));await managedCatalogDigest(source);
  check(exact(source,['sourcePacket','context'])&&await same(source.context,packet.context),'booking_source_changed');
  check(await validatePacket(packet,source.sourcePacket,source.context)===true,'booking_source_changed');return source;
 }
 async function commit(input,{provenance,ownerContext}={}){
  const proof=snapshotJSON(provenance),packet=await packetValue(input),trip=packet.trip;
  check(await authorizeOwner(ownerContext,{operation:'booking-commit',trip,digest:packet.digest})===true,'booking_owner_required');
  check(await validateEvidence(packet,{operation:'booking-commit',provenance:proof})===true,'booking_evidence_required');
  const original=await fresh(packet),old=await load(trip),head=await catalog().load(trip);
  if(!old)for(const table of ['booking_versions','booking_chunks'])check((await rows('SELECT 1 FROM '+table+' WHERE trip=? LIMIT 1',[trip])).length===0,'booking_residue');
  check(await same(expected(old),packet.context.expectedHead),'booking_stale');
  check(!head||head.mode!=='paused','booking_stale');check(await same(currentCatalog(head),packet.context.managed.current),'booking_stale');
  check((head===null?null:await managedCatalogDigest(currentCatalog(head)))===packet.public.expectedManagedHeadDigest,'booking_stale');
  const residue=await catalogResidue(trip,head);
  if(head?.mode==='active'){
   const e={catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:packet.context.registry.revision,provenanceRevision:0};
   await createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}).readActive(trip,e);
  }
  const raw=JSON.stringify(packet),bytes=encoder.encode(raw);check(bytes.length<=MAX_BOOKING_BYTES,'booking_limit');
  const version=crypto.randomUUID(),next=old?old.revision+1:0,mode=old?.mode??'prepared',token=crypto.randomUUID(),parts=split(bytes);check(revision(next),'booking_limit');
  const statements=[fence(packet,old,head,token),residue.guard,db.prepare('INSERT INTO booking_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(trip,version,next,packet.digest,await bytesHash(bytes),packet.bookingDigest,packet.public.projectionDigest,packet.source.sourceDigest,packet.source.contextDigest,packet.context.registry.revision,packet.context.registry.digest,bytes.length,parts.length)];
  for(let start=0;start<parts.length;start+=8){const group=parts.slice(start,start+8),values=[];group.forEach((part,i)=>values.push(trip,version,start+i,part));statements.push(db.prepare('INSERT INTO booking_chunks VALUES '+group.map(()=>'(?,?,?,?)').join(',')).bind(...values));}
  statements.push(db.prepare('INSERT INTO booking_heads VALUES(?,?,?,?,?,?) ON CONFLICT(trip) DO UPDATE SET mode=excluded.mode,revision=excluded.revision,version=excluded.version,booking_digest=excluded.booking_digest,public_digest=excluded.public_digest').bind(trip,mode,next,version,packet.bookingDigest,packet.public.projectionDigest));
  statements.push(db.prepare('DELETE FROM booking_guards WHERE token=?').bind(token));
  statements.push(residue.cleanup);
  const latest=await fresh(packet);check(await same(original,latest),'booking_source_changed');
  const unchanged=head&&await same(head.payload,packet.public.managed);
  try{
   if(unchanged)await transaction(statements);
   else{
    const store=createManagedCatalogStore(db,{validateRuntime,transactionCompanion:async({current,next:catalogNext})=>{
     check(await same(currentCatalog(current),currentCatalog(head)),'booking_stale');
     const e={catalogRevision:catalogNext.revision,version:catalogNext.version,runtimeChecksum:catalogNext.runtimeChecksum,sourceRevision:catalogNext.source.revision,sourceDigest:catalogNext.source.digest,managedRevision:catalogNext.managed.revision,managedDigest:catalogNext.managed.digest,registryRevision:packet.context.registry.revision,provenanceRevision:null};
     const prepared=await prepareCatalogProvenanceInsert(db,trip,e,proof);
     return {before:[...statements,prepared.statement],after:[db.prepare('DELETE FROM managed_catalog_provenance WHERE trip=? AND NOT EXISTS(SELECT 1 FROM managed_catalog_versions v WHERE v.trip=managed_catalog_provenance.trip AND v.version=managed_catalog_provenance.version)').bind(trip)]};
    }});
    await store.commit(trip,catalogExpected(head),packet.public.managed);
   }
  }catch(error){throw Error(/stale|booking_cas/.test(error.message)?'booking_stale':'booking_save_unknown');}
  try{const saved=await reconcile(trip,packet.digest);check(saved?.version===version&&saved.revision===next,'booking_save_unknown');return saved;}catch{throw Error('booking_save_unknown');}
 }
 async function reconcile(trip,packetDigest){
  tripKey(trip);check(hex(packetDigest));const saved=await load(trip);check(saved?.packetDigest===packetDigest,'booking_stale');
  const head=await catalog().load(trip);check(head&&await managedCatalogDigest(sections(head.payload.runtime))===saved.publicDigest,'booking_stale');
  const latest=await status(trip);check(latest&&latest.version===saved.version&&latest.revision===saved.revision&&latest.mode===saved.mode&&latest.publicDigest===saved.publicDigest&&latest.bookingDigest===saved.bookingDigest,'booking_stale');return saved;
 }
 // Mode changes may follow an unrelated Registry update. Preserve the original
 // packet/source evidence; validate retained/current archives and compare only
 // this trip's complete identity, route, membership and referenced profiles.
 // Every Registry row is then fenced in the same native mode transaction.
 const modeTables=[
  ['registry_head','singleton,mode,revision,snapshot_revision,previous_revision','singleton'],
  ['registry_snapshots','revision,source_json,source_hash,archive_hash,archive_bytes,archive_chunks,projection_hash,discovery_hash,discovery_count','revision'],
  ['registry_archive_chunks','snapshot_revision,position,data','snapshot_revision,position'],
  ['registry_records','snapshot_revision,kind,id,position,data_json,data_hash,public_json,public_hash,members_count,members_hash,linked_hash','snapshot_revision,kind,id'],
  ['registry_record_index','snapshot_revision,kind,id,expected_hash','snapshot_revision,kind,id'],
  ['registry_memberships','snapshot_revision,position,trip,user,member_order,data_json,data_hash','snapshot_revision,trip,user']
 ];
 const modeFields=modeTables.map(([table,columns,order])=>({table,sql:`(SELECT json_group_array(json_array(${columns})) FROM (SELECT * FROM ${table} ORDER BY ${order}))`}));
 async function modeSnapshot(){const result=await rows('SELECT '+modeFields.map(f=>f.sql+' AS '+f.table).join(','));check(result.length===1,'booking_stale');return result[0];}
 function tripDependencies(parent,trip){
  const p=parent.projection,record=p.trips.find(t=>t.key===trip),route=p.routes.find(r=>r.trip===trip),members=p.memberships.filter(m=>m.trip===trip),ids=new Set(members.map(m=>m.user)),users=p.users.filter(u=>ids.has(u.id)),portraits=new Set(users.map(u=>u.portrait).filter(Boolean));
  check(record?.recordType==='trip'&&route?.reviewState==='Reviewed'&&members.length>0&&users.length===ids.size,'booking_activation_required');
  return {trip:record,route,members,users,media:p.media.filter(m=>portraits.has(m.id))};
 }
 async function modeRegistry(packet){
  const initial=await modeSnapshot(),heads=JSON.parse(initial.registry_head);check(heads.length===1,'booking_stale');
  const [singleton,mode,currentRevision,snapshotRevision]=heads[0];check(singleton===1&&mode==='active'&&revision(currentRevision)&&currentRevision>=packet.context.registry.revision,'booking_stale');
  if(currentRevision===packet.context.registry.revision){
   const matches=await rows('SELECT 1 AS accepted WHERE '+registryCondition(packet).sql,registryCondition(packet).values);check(matches.length===1,'booking_stale');
  }else{
   const owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:registrySource.verifyRegistrySnapshot});
   const candidates=await rows("SELECT revision FROM registry_snapshots WHERE json_extract(source_json,'$.digest')=?",[packet.context.registry.digest]);check(candidates.length===1,'booking_activation_required');
   const {snapshot:original}=await owner.readArchiveSnapshot({revision:candidates[0].revision}),{snapshot:current}=await owner.readArchiveSnapshot({revision:snapshotRevision});
   check(registrySource.verifyRegistrySnapshot(original)===true&&registrySource.verifyRegistrySnapshot(current)===true&&original.source.digest===packet.context.registry.digest,'booking_activation_required');
   const metadata=await createRegistryStore(db).sourceMetadata();check(metadata.revision===currentRevision&&await same(metadata.trips,current.projection.trips)&&await same(metadata.routes,current.projection.routes),'booking_activation_required');
   const before=tripDependencies(original,packet.trip),after=tripDependencies(current,packet.trip);
   check(before.route.workbook===packet.context.source.workbook&&before.route.manifestDigest===packet.context.source.manifestDigest&&await same(before,after),'booking_activation_required');
  }
  const latest=await modeSnapshot();check(JSON.stringify(latest)===JSON.stringify(initial),'booking_stale');
  return {revision:currentRevision,spec:{sql:modeFields.map(f=>f.sql+'=?').join(' AND '),values:modeFields.map(f=>initial[f.table])}};
 }
 async function setMode(trip,e,mode,{ownerContext,evidence}={}){
  tripKey(trip);expectedValue(e);e=snapshotJSON(e);evidence=snapshotJSON(evidence);check(e!==null&&modes.includes(mode));
  check(await authorizeOwner(ownerContext,{operation:'booking-mode',trip,mode})===true,'booking_owner_required');check(await validateEvidence(evidence,{operation:'booking-mode',trip,mode})===true,'booking_evidence_required');
  const old=await load(trip);check(old&&await same(expected(old),e),'booking_stale');check(mode!=='prepared'||old.mode==='prepared');
  const parent=await modeRegistry(old.packet),head=await catalog().load(trip),activation=[];let proofSpec=null;
  if(mode==='active'){
   check(head?.mode==='active'&&await managedCatalogDigest(sections(head.payload.runtime))===old.publicDigest,'booking_activation_required');
   const proofRows=await rows('SELECT checksum FROM managed_catalog_provenance WHERE trip=? AND version=?',[trip,head.version]);check(proofRows.length===1&&hex(proofRows[0].checksum),'booking_activation_required');
   const e={catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:parent.revision,provenanceRevision:0};
   let proof;try{proof=await createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}).readActive(trip,e);}catch{throw Error('booking_activation_required');}
   check(await validateActivation(old,{evidence})===true,'booking_activation_required');
   proofSpec={sql:'EXISTS(SELECT 1 FROM managed_catalog_provenance WHERE trip=? AND version=? AND checksum=? AND revision=0 AND runtime_checksum=? AND source_revision=? AND source_digest=? AND managed_revision=? AND managed_digest=? AND bound_registry_revision<=? AND feed_revision=? AND checked_at=? AND changed_at=?)',values:[trip,head.version,proofRows[0].checksum,head.runtimeChecksum,head.source.revision,head.source.digest,head.managed.revision,head.managed.digest,e.registryRevision,proof.feedRevision,proof.checkedAt,proof.changedAt]};
   const nonce=crypto.randomUUID();activation.push(db.prepare('INSERT INTO booking_guards(token,accepted) SELECT ?,CASE WHEN '+proofSpec.sql+' THEN 1 ELSE 0 END').bind(nonce,...proofSpec.values));activation.push(db.prepare('DELETE FROM booking_guards WHERE token=?').bind(nonce));
  }
  if(mode===old.mode){
   const spec=fenceSpec(old.packet,old,head,parent.spec),final=await rows('SELECT 1 AS coherent WHERE '+spec.sql+(proofSpec?' AND '+proofSpec.sql:''),[...spec.values,...(proofSpec?.values??[])]);check(final.length===1,'booking_stale');return old;
  }
  const next=old.revision+1;check(revision(next));const token=crypto.randomUUID();
  await transaction([fence(old.packet,old,head,token,parent.spec),...activation,db.prepare('UPDATE booking_heads SET mode=?,revision=? WHERE trip=?').bind(mode,next,trip),db.prepare('DELETE FROM booking_guards WHERE token=?').bind(token)]);
  try{const saved=await load(trip);check(saved?.revision===next&&saved.mode===mode,'booking_save_unknown');return saved;}catch{throw Error('booking_save_unknown');}
 }
 async function readPublic(trip,loadRuntime){
  tripKey(trip);check(typeof loadRuntime==='function');const before=await status(trip);check(before?.mode==='active','booking_unavailable');
  const runtime=snapshotJSON(await loadRuntime(trip));check(runtime?.sections,'booking_unavailable');const projected=await managedCatalogDigest(sections(runtime));
  const after=await status(trip);check(after&&after.mode==='active'&&JSON.stringify(before)===JSON.stringify(after)&&projected===after.publicDigest,'booking_unavailable');return {runtime,bookingRevision:after.revision,bookingDigest:after.bookingDigest};
 }
 return {status,load,commit,reconcile,setMode,readPublic};
}
