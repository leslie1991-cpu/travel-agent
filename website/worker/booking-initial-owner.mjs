// Unmounted, initial PREPARED-only owner adapter. No activation, source writes,
// credentials, network or installation. Old bootstrap revision-1 guards remain.
import {createRegistryOwner,createRegistryStore,registryDigest} from './registry.mjs';
import {createManagedCatalogStore} from './managed-catalog.mjs';
import {createCatalogProvenance} from './catalog-provenance.mjs';
import {createBookingRecords} from './booking-records.mjs';
import registrySource from '../scripts/managed-registry-source.cjs';
import catalogSource from '../scripts/managed-catalog-source.cjs';
import bookingSource from '../scripts/booking-source.cjs';
const check=(v,code='booking_initial_invalid')=>{if(!v)throw Error(code);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const equal=async(a,b)=>await registryDigest(a)===await registryDigest(b);
function snapshot(value,seen=new Set(),depth=0){
 check(depth<=100);if(value===null||['string','boolean'].includes(typeof value))return value;
 if(typeof value==='number'){check(Number.isFinite(value));return value;}
 check(value&&typeof value==='object'&&!seen.has(value)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(value)));
 const array=Array.isArray(value),keys=Reflect.ownKeys(value);check(keys.every(k=>typeof k==='string'&&(array&&k==='length'||Object.getOwnPropertyDescriptor(value,k).enumerable)));
 if(array)check(Object.keys(value).length===value.length&&Object.keys(value).every((k,i)=>k===String(i)));
 seen.add(value);const entries=Object.keys(value).map(k=>{const d=Object.getOwnPropertyDescriptor(value,k);check(!['__proto__','prototype','constructor'].includes(k)&&Object.hasOwn(d,'value'));return [k,snapshot(d.value,seen,depth+1)];});seen.delete(value);
 return Object.freeze(array?entries.map(([,v])=>v):Object.fromEntries(entries));
}
// Every retained row is pinned, including private archive bytes and provenance.
// These are static schema identifiers, never SQL supplied by an owner packet.
const tables=[
 ['registry_head','singleton,mode,revision,snapshot_revision,previous_revision','singleton'],
 ['registry_snapshots','revision,source_json,source_hash,archive_hash,archive_bytes,archive_chunks,projection_hash,discovery_hash,discovery_count','revision'],
 ['registry_archive_chunks','snapshot_revision,position,data','snapshot_revision,position'],
 ['registry_records','snapshot_revision,kind,id,position,data_json,data_hash,public_json,public_hash,members_count,members_hash,linked_hash','snapshot_revision,kind,id'],
 ['registry_record_index','snapshot_revision,kind,id,expected_hash','snapshot_revision,kind,id'],
 ['registry_memberships','snapshot_revision,position,trip,user,member_order,data_json,data_hash','snapshot_revision,trip,user'],
 ['managed_catalog_heads','trip,mode,revision,version','trip'],
 ['managed_catalog_versions','trip,version,revision,source_revision,managed_revision,source_digest,managed_digest,checksum,runtime_checksum,byte_length,chunk_count','trip,version'],
 ['managed_catalog_chunks','trip,version,position,data','trip,version,position'],
 ['managed_catalog_provenance','trip,version,revision,runtime_checksum,source_revision,source_digest,managed_revision,managed_digest,bound_registry_revision,feed_revision,checked_at,changed_at,checksum','trip,version']
];
function expressions(trip){return tables.map(([t,cols,order])=>({name:t,sql:`(SELECT json_group_array(json_array(${cols})) FROM (SELECT * FROM ${t}${t.startsWith('managed_')?' WHERE trip=?':''} ORDER BY ${order}))`,params:t.startsWith('managed_')?[trip]:[]}));}
const validateRuntime=(runtime,context)=>catalogSource.verifyManagedRuntime(runtime,context,{includePublicFlightDetails:true});
const expectedProof=(h,r)=>({catalogRevision:h.revision,version:h.version,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,sourceDigest:h.source.digest,managedRevision:h.managed.revision,managedDigest:h.managed.digest,registryRevision:r,provenanceRevision:0});
export function createInitialBookingOwner(db,{authorizeOwner,validateEvidence,loadSource}={}){
 check(db?.prepare&&db?.batch&&[authorizeOwner,validateEvidence,loadSource].every(f=>typeof f==='function'),'booking_initial_owner_required');
 async function capture(trip){const fields=expressions(trip),r=await db.prepare('SELECT '+fields.map(f=>f.sql+' AS '+f.name).join(',')).bind(...fields.flatMap(f=>f.params)).all();check(r?.success===true&&r.results?.length===1,'booking_initial_unavailable');return r.results[0];}
 async function unchanged(trip,original){const final=await capture(trip);check(Object.keys(original).every(k=>final[k]===original[k]),'booking_initial_stale');}
 async function accepted(trip,original,saved){
  const fields=expressions(trip),packet=saved.packet,raw=JSON.stringify(packet),bytes=new TextEncoder().encode(raw),checksum=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const sql="EXISTS(SELECT 1 FROM booking_heads h JOIN booking_versions v ON v.trip=h.trip AND v.version=h.version WHERE h.trip=? AND h.mode='prepared' AND h.revision=0 AND h.version=? AND h.booking_digest=? AND h.public_digest=? AND v.revision=0 AND v.packet_digest=? AND v.checksum=? AND v.booking_digest=h.booking_digest AND v.public_digest=h.public_digest AND v.source_digest=? AND v.context_digest=? AND v.registry_revision=? AND v.registry_digest=? AND v.byte_length=? AND v.chunk_count=(SELECT count(*) FROM booking_chunks WHERE trip=h.trip AND version=h.version) AND (SELECT group_concat(data,'') FROM (SELECT data FROM booking_chunks WHERE trip=h.trip AND version=h.version ORDER BY position))=?)";
  const values=[trip,saved.version,saved.bookingDigest,saved.publicDigest,saved.packetDigest,checksum,packet.source.sourceDigest,packet.source.contextDigest,packet.context.registry.revision,packet.context.registry.digest,bytes.length,raw];
  const r=await db.prepare('SELECT '+fields.map(f=>f.sql+' AS '+f.name).join(',')+','+sql+' AS accepted').bind(...fields.flatMap(f=>f.params),...values).all();
  check(r?.success===true&&r.results?.length===1&&r.results[0].accepted===1&&Object.keys(original).every(k=>r.results[0][k]===original[k]),'booking_initial_stale');
  // No asynchronous verifier follows this joint private/dependency snapshot.
 }
 async function dependencies(p){
  const trip=p.trip,pins=p.pins;check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&exact(pins,['registry','catalogDigest','provenanceDigest']));
  check(exact(pins.registry,['head','snapshotDigest','archiveDigest'])&&[pins.catalogDigest,pins.provenanceDigest,pins.registry.snapshotDigest,pins.registry.archiveDigest].every(hex));
  const before=await capture(trip),head=await createRegistryStore(db).status();
  check(head?.mode==='active'&&await equal(head,pins.registry.head),'booking_initial_stale');
  const owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:registrySource.verifyRegistrySnapshot});
  const {snapshot:parent}=await owner.readArchiveSnapshot({revision:head.snapshotRevision});
  check(registrySource.verifyRegistrySnapshot(parent)===true&&await registryDigest(parent)===pins.registry.snapshotDigest&&parent.source.digest===pins.registry.archiveDigest,'booking_initial_stale');
  const route=parent.projection.routes.find(r=>r.trip===trip&&r.reviewState==='Reviewed');
  check(route&&parent.projection.trips.some(t=>t.key===trip&&t.recordType==='trip'),'booking_initial_route');
  const catalog=await createManagedCatalogStore(db,{validateRuntime}).load(trip);
  check(catalog?.mode==='active'&&await registryDigest(catalog)===pins.catalogDigest,'booking_initial_stale');
  const proof=await createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}).readActive(trip,expectedProof(catalog,head.revision));
  check(await registryDigest(proof)===pins.provenanceDigest,'booking_initial_stale');
  await unchanged(trip,before);return {before,head,parent,route,catalog,proof};
 }
 function store(connection,catalog){const options={storedAssetPaths:bookingSource.currentStoredAssetPaths(catalog)};return createBookingRecords(connection,{authorizeOwner:async()=>true,validateEvidence:async()=>true,validatePacket:(packet,source,context)=>bookingSource.verify(packet,source,context,options),loadSource,validateRuntime,validateActivation:async()=>false});}
 async function execute(input,{context}={},operation){
  // Strict synchronous snapshot before the first hook or await.
  const p=snapshot(input);check(exact(p,['v','operation','trip','pins','booking','provenance'])&&p.v===1&&p.operation===operation);
  const digest=await registryDigest(p);check(await authorizeOwner(context,{operation:p.operation,trip:p.trip,digest})===true,'booking_initial_owner_required');
  check(await validateEvidence(p,{operation:p.operation,trip:p.trip,digest})===true,'booking_initial_evidence_required');
  const deps=await dependencies(p),booking=p.booking;
  check(booking?.trip===p.trip&&booking.context?.expectedHead===null,'booking_initial_only');
  check(booking.context.registry.trip===p.trip&&booking.context.registry.revision===deps.head.revision&&booking.context.registry.digest===deps.parent.source.digest,'booking_initial_route');
  check(booking.context.source.workbook===deps.route.workbook&&booking.context.source.manifestDigest===deps.route.manifestDigest,'booking_initial_route');
  check(await equal(booking.public.managed,deps.catalog.payload)&&await equal(p.provenance,{feedRevision:deps.proof.feedRevision,checkedAt:deps.proof.checkedAt,changedAt:deps.proof.changedAt}),'booking_initial_public_changed');
  let saved;
  if(p.operation==='booking-initial-reconcile'){
   saved=await store(db,deps.catalog).reconcile(p.trip,booking.digest);
   check(await equal(saved.packet,booking),'booking_initial_stale');
  }else{
   check(await store(db,deps.catalog).status(p.trip)===null,'booking_initial_only');
   const fields=expressions(p.trip),connection={prepare:db.prepare.bind(db),async batch(statements){
    const token=crypto.randomUUID(),guard=db.prepare('INSERT INTO booking_guards(token,accepted) SELECT ?,CASE WHEN '+fields.map(f=>f.sql+'=?').join(' AND ')+' THEN 1 ELSE 0 END').bind(token,...fields.flatMap(f=>[...f.params,deps.before[f.name]]));
    const r=await db.batch([guard,...statements,db.prepare('DELETE FROM booking_guards WHERE token=?').bind(token)]);
    check(Array.isArray(r)&&r.length===statements.length+2&&r.every(x=>x?.success===true),'booking_save_unknown');return r.slice(1,-1);
   }};
   saved=await store(connection,deps.catalog).commit(booking,{provenance:p.provenance});
  }
  try{check(saved.mode==='prepared'&&saved.revision===0,'booking_initial_only');await accepted(p.trip,deps.before,saved);}catch(error){if(p.operation==='booking-initial-prepare')throw Error('booking_save_unknown');throw error;}
  return {v:1,trip:p.trip,operation:p.operation,digest,mode:'prepared',revision:0,packetDigest:saved.packetDigest,reconciled:p.operation==='booking-initial-reconcile'};
 }
 return {prepare:(packet,options)=>execute(packet,options,'booking-initial-prepare'),reconcile:(packet,options)=>execute(packet,options,'booking-initial-reconcile')};
}
