// Server-internal, mode-only owner executor. No route, credentials or content writer.
import {createBookingRecords,createBookingRecordsReader} from './booking-records.mjs';
import {createManagedCatalogStore,managedCatalogDigest} from './managed-catalog.mjs';
import {createCatalogProvenance} from './catalog-provenance.mjs';
import bookingSource from '../scripts/booking-source.cjs';
import managedSource from '../scripts/managed-catalog-source.cjs';
const check=(v,c='booking_mode_invalid')=>{if(!v)throw Error(c);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
function json(v,seen=new Set(),depth=0){
 check(depth<=100);
 if(v===null||typeof v==='string'||typeof v==='boolean')return;
 if(typeof v==='number'){check(Number.isFinite(v)&&!Object.is(v,-0));return;}
 check(v&&typeof v==='object'&&!seen.has(v)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(v)));seen.add(v);
 for(const k of Reflect.ownKeys(v)){if(Array.isArray(v)&&k==='length')continue;const d=Object.getOwnPropertyDescriptor(v,k);check(typeof k==='string'&&d.enumerable&&Object.hasOwn(d,'value')&&!['constructor','prototype','__proto__'].includes(k));json(d.value,seen,depth+1);}
 if(Array.isArray(v))check(Object.keys(v).length===v.length);seen.delete(v);
}
function wire(v){let raw;json(v);try{raw=JSON.stringify(v);check(raw&&new TextEncoder().encode(raw).length<=65536);const copy=JSON.parse(raw);check(JSON.stringify(copy)===raw);return freeze(copy);}catch{throw Error('booking_mode_invalid');}}
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const same=async(a,b)=>await managedCatalogDigest(a)===await managedCatalogDigest(b);
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const jointSQL=`SELECT b.mode AS booking_mode,b.revision AS booking_revision,b.version AS booking_version,b.booking_digest,b.public_digest,v.packet_digest,
 r.mode AS registry_mode,r.revision AS registry_revision,r.snapshot_revision,json_extract(s.source_json,'$.digest') AS registry_source_digest,
 c.mode AS catalog_mode,c.revision AS catalog_revision,c.version AS catalog_version,cv.checksum AS catalog_checksum,cv.runtime_checksum,
 p.revision AS provenance_revision,p.checksum AS provenance_checksum,
 t.revision AS native_source_revision,t.version AS native_source_version,t.digest AS native_source_digest
 FROM booking_heads b JOIN booking_versions v ON v.trip=b.trip AND v.version=b.version
 CROSS JOIN registry_head r JOIN registry_snapshots s ON s.revision=r.snapshot_revision
 JOIN managed_catalog_heads c ON c.trip=b.trip JOIN managed_catalog_versions cv ON cv.trip=c.trip AND cv.version=c.version
 JOIN managed_catalog_provenance p ON p.trip=c.trip AND p.version=c.version
 LEFT JOIN trip_source_heads t ON t.trip=b.trip WHERE b.trip=? AND r.singleton=1 LIMIT 2`;
const pins=r=>({registry:{revision:r.registry_revision,snapshotRevision:r.snapshot_revision,sourceDigest:r.registry_source_digest},booking:{mode:r.booking_mode,revision:r.booking_revision,version:r.booking_version,bookingDigest:r.booking_digest,publicDigest:r.public_digest,packetDigest:r.packet_digest},catalog:{mode:r.catalog_mode,revision:r.catalog_revision,version:r.catalog_version,checksum:r.catalog_checksum,runtimeChecksum:r.runtime_checksum},provenance:{revision:r.provenance_revision,checksum:r.provenance_checksum},nativeSource:r.native_source_revision===null?null:{revision:r.native_source_revision,version:r.native_source_version,digest:r.native_source_digest}});
function requestValue(input){
 const q=wire(input);check(exact(q,['v','trip','expected','source','review'])&&q.v===1&&typeof q.trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(q.trip)&&!['constructor','prototype'].includes(q.trip));
 const e=q.expected;check(exact(e,['registry','booking','catalog','provenance','nativeSource']));
 check(exact(e.registry,['revision','snapshotRevision','sourceDigest'])&&integer(e.registry.revision)&&integer(e.registry.snapshotRevision)&&hash(e.registry.sourceDigest));
 check(exact(e.booking,['mode','revision','version','bookingDigest','publicDigest','packetDigest'])&&['prepared','active'].includes(e.booking.mode)&&integer(e.booking.revision)&&uuid(e.booking.version)&&['bookingDigest','publicDigest','packetDigest'].every(k=>hash(e.booking[k])));
 check(exact(e.catalog,['mode','revision','version','checksum','runtimeChecksum'])&&e.catalog.mode==='active'&&integer(e.catalog.revision)&&uuid(e.catalog.version)&&hash(e.catalog.checksum)&&hash(e.catalog.runtimeChecksum));
 check(exact(e.provenance,['revision','checksum'])&&e.provenance.revision===0&&hash(e.provenance.checksum));
 check(e.nativeSource===null||exact(e.nativeSource,['revision','version','digest'])&&integer(e.nativeSource.revision)&&uuid(e.nativeSource.version)&&hash(e.nativeSource.digest));
 check(exact(q.source,['authority','workbook','manifestDigest','captures'])&&typeof q.source.workbook==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(q.source.workbook)&&hash(q.source.manifestDigest));
 const a=q.source.authority;check(e.nativeSource===null?exact(a,['kind'])&&a.kind==='sheets':exact(a,['kind','revision','digest'])&&a.kind==='trip-source'&&a.revision===e.nativeSource.revision&&a.digest===e.nativeSource.digest);
 check(Array.isArray(q.source.captures)&&q.source.captures.length===2&&q.source.captures.every(c=>exact(c,['capturedAt','packetDigest'])&&time(c.capturedAt)&&hash(c.packetDigest))&&Date.parse(q.source.captures[0].capturedAt)<=Date.parse(q.source.captures[1].capturedAt));
 check(exact(q.review,['checkedAt','evidenceDigest','reviewDigest'])&&time(q.review.checkedAt)&&hash(q.review.evidenceDigest)&&hash(q.review.reviewDigest)&&Date.parse(q.review.checkedAt)>=Date.parse(q.source.captures[1].capturedAt));return q;
}
/** Trusted callbacks are REQUIRED; opaque request hashes never authorize a write.
 * loadSource(trip,{index,requestDigest}) -> {sourcePacket,workbook,capturedAt,authority}.
 * Returns only acknowledgement metadata. Source evidence/private packets stay inside.
 * Caller maintains the coordinated source-writer freeze; D1 cannot fence a Sheet edit.
 */
export function createBookingModeOwner(db,{authorizeOwner,validateEvidence,loadSource,validateActivation,now=Date.now}={}){
 check(typeof db?.prepare==='function'&&typeof db?.batch==='function'&&[authorizeOwner,validateEvidence,loadSource,validateActivation,now].every(f=>typeof f==='function'));
 const reader=createBookingRecordsReader(db),validateRuntime=(value,meta)=>managedSource.verifyManagedRuntime(value,meta,{includePublicFlightDetails:true}),catalog=createManagedCatalogStore(db,{validateRuntime});
 async function snapshot(trip){const result=await db.prepare(jointSQL).bind(trip).all();check(result?.success===true&&result.results?.length===1,'booking_mode_stale');const r=result.results[0];check(r.registry_mode==='active'&&r.catalog_mode==='active','booking_mode_stale');return r;}
 function fresh(q){const n=now();check(Number.isSafeInteger(n)&&[q.review.checkedAt,...q.source.captures.map(c=>c.capturedAt)].every(t=>n>=Date.parse(t)&&n-Date.parse(t)<=900000),'booking_mode_evidence_expired');}
 async function sourceParity(q,saved,head,requestDigest){
  check(saved.packet.context.source.workbook===q.source.workbook,'booking_mode_source_changed');
  if(q.source.authority.kind==='sheets')check(saved.packet.context.source.manifestDigest===q.source.manifestDigest,'booking_mode_source_changed');
  let previous=null;
  for(let index=0;index<2;index++){
   const value=await loadSource(q.trip,freeze({index,requestDigest}));
   check(exact(value,['sourcePacket','workbook','capturedAt','authority'])&&value.workbook===q.source.workbook&&value.capturedAt===q.source.captures[index].capturedAt&&await same(value.authority,q.source.authority),'booking_mode_source_changed');
   check(await managedCatalogDigest(value.sourcePacket)===q.source.captures[index].packetDigest,'booking_mode_source_changed');
   const context={registry:{trip:q.trip,revision:q.expected.registry.revision,digest:q.expected.registry.sourceDigest},source:{workbook:value.workbook,manifestDigest:q.source.manifestDigest,capturedAt:value.capturedAt},expectedHead:{revision:saved.revision,digest:saved.bookingDigest},provenance:{evidenceDigest:q.review.evidenceDigest,reviewDigest:q.review.reviewDigest},managed:{current:{v:1,trip:q.trip,mode:head.mode,revision:head.revision,payload:head.payload}},includePublicFlightDetails:saved.packet.context.includePublicFlightDetails};
   let prepared;try{prepared=bookingSource.prepare(value.sourcePacket,context,{storedAssetPaths:bookingSource.currentStoredAssetPaths(head)});}catch{throw Error('booking_mode_source_changed');}
   check(prepared.bookingDigest===saved.bookingDigest&&prepared.public.projectionDigest===saved.publicDigest&&await same(prepared.private.sections,saved.packet.private.sections),'booking_mode_source_changed');
   // Whole-trip D1 intake may regenerate the global source hash/root while
   // preserving every owned record and positional binding. Ignore ONLY the
   // family's validated global sourceRevision hash for a pinned native source.
   // Historical accepted packets are never rewritten or reimported.
   const familyIdentity=families=>Object.fromEntries(Object.entries(families).map(([name,family])=>{check(hash(family.sourceRevision),'booking_mode_source_changed');if(q.source.authority.kind==='sheets')return [name,family];const {sourceRevision,...owned}=family;return [name,owned];}));
   check(await same(familyIdentity(prepared.private.families),familyIdentity(saved.packet.private.families)),'booking_mode_source_changed');
   if(previous!==null)check(previous===q.source.captures[index].packetDigest,'booking_mode_source_changed');previous=q.source.captures[index].packetDigest;
  }
  fresh(q);
 }
 function acknowledgement(q,saved,requestDigest,replayed){return freeze({v:1,trip:q.trip,mode:saved.mode,revision:saved.revision,version:saved.version,bookingDigest:saved.bookingDigest,publicDigest:saved.publicDigest,requestDigest,replayed});}
 async function activate(input,{ownerContext}={}){
  const q=requestValue(input),requestDigest=await managedCatalogDigest(q);fresh(q);
  check(await authorizeOwner(ownerContext,freeze({operation:'booking-mode',trip:q.trip,mode:'active',requestDigest}))===true,'booking_mode_owner_required');
  check(await validateEvidence(q,freeze({operation:'booking-mode',requestDigest}))===true,'booking_mode_evidence_required');fresh(q);
  const initial=await snapshot(q.trip);check(await same(pins(initial),q.expected),'booking_mode_stale');
  const saved=await reader.load(q.trip),head=await catalog.load(q.trip);check(saved&&head,'booking_mode_stale');await sourceParity(q,saved,head,requestDigest);
  check(await same(await snapshot(q.trip),initial),'booking_mode_stale');let attempted=false;
  // Add exact request pins (including optional native source head) to the SAME
  // original native batch; never simulate db.batch with sequential statements.
  const guarded={prepare:(...args)=>db.prepare(...args),batch:async statements=>{
   fresh(q);const keys=Object.keys(initial),token=crypto.randomUUID(),sql='INSERT INTO booking_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM ('+jointSQL+') WHERE '+keys.map(k=>k+' IS ?').join(' AND ')+') THEN 1 ELSE 0 END';
   attempted=true;const result=await db.batch([db.prepare(sql).bind(token,q.trip,...keys.map(k=>initial[k])),...statements,db.prepare('DELETE FROM booking_guards WHERE token=?').bind(token)]);
   check(Array.isArray(result)&&result.length===statements.length+2&&result.every(r=>r?.success===true),'booking_save_unknown');return result.slice(1,-1);
  }};
  const store=createBookingRecords(guarded,{authorizeOwner:async(_,meta)=>meta.operation==='booking-mode'&&meta.trip===q.trip&&meta.mode==='active',validateEvidence:async(_,meta)=>meta.operation==='booking-mode'&&meta.trip===q.trip&&meta.mode==='active',validatePacket:()=>{throw Error('booking_mode_invalid');},loadSource:()=>{throw Error('booking_mode_invalid');},validateRuntime,validateActivation:async old=>{
   check(old.version===saved.version&&old.revision===saved.revision&&old.bookingDigest===saved.bookingDigest,'booking_mode_stale');
   check(await validateActivation(q,freeze({requestDigest,trip:q.trip,operation:'booking-mode'}))===true,'booking_mode_activation_required');fresh(q);
   check(await same(await snapshot(q.trip),initial),'booking_mode_stale');return true;
  }});
  let next;try{
   next=await store.setMode(q.trip,{revision:saved.revision,digest:saved.bookingDigest},'active',{evidence:{requestDigest}});
   const expected=structuredClone(q.expected);expected.booking.mode='active';expected.booking.revision=q.expected.booking.revision+(q.expected.booking.mode==='active'?0:1);
   check(equal(pins(await snapshot(q.trip)),expected),'booking_mode_stale');
  }catch(error){if(attempted&&error.message!=='booking_stale')throw Error('booking_mode_save_unknown');throw error;}
  return acknowledgement(q,next,requestDigest,!attempted);
 }
 async function reconcile(input,{ownerContext}={}){
  const q=requestValue(input),requestDigest=await managedCatalogDigest(q);
  check(await authorizeOwner(ownerContext,freeze({operation:'booking-mode-reconcile',trip:q.trip,mode:'active',requestDigest}))===true,'booking_mode_owner_required');
  const initial=await snapshot(q.trip),expected=structuredClone(q.expected);expected.booking.mode='active';expected.booking.revision=q.expected.booking.revision+(q.expected.booking.mode==='active'?0:1);
  check(await same(pins(initial),expected),'booking_mode_stale');
  const saved=await reader.load(q.trip),head=await catalog.load(q.trip);check(saved&&head&&await same(saved.packet.public.sections,Object.fromEntries(['bookings','bookingChecklist','stays'].filter(k=>Object.hasOwn(head.payload.runtime.sections,k)).map(k=>[k,head.payload.runtime.sections[k]]))),'booking_mode_stale');
  await createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}).readActive(q.trip,{catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:q.expected.registry.revision,provenanceRevision:0});
  // Final application await is one joint native read; no grant/source fetch/write.
  const final=await snapshot(q.trip);check(JSON.stringify(final)===JSON.stringify(initial),'booking_mode_stale');return acknowledgement(q,saved,requestDigest,true);
 }
 return {activate,reconcile};
}
