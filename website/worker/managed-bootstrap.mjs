// Temporary owner execution surface. No route mount, schema/config installation,
// collectors, results writes or arbitrary SQL/database selection occurs here.
import {createRegistryOwner,createRegistryStore,registryDigest} from './registry.mjs';
import {createManagedCatalogStore,managedCatalogDigest} from './managed-catalog.mjs';
import {createCatalogProvenance} from './catalog-provenance.mjs';
import {createWeatherService} from './weather.mjs';
import {buildWeatherContext} from './weather-context.mjs';
import {createRateIntake} from './rate-intake.mjs';
import {createBookingRecords} from './booking-records.mjs';
import registrySource from '../scripts/managed-registry-source.cjs';
import catalogSource from '../scripts/managed-catalog-source.cjs';
import bookingSource from '../scripts/booking-source.cjs';

const check=(value,code='bootstrap_invalid')=>{if(!value)throw Error(code);};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===keys.slice().sort().join();
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const copy=value=>JSON.parse(JSON.stringify(value));
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const same=async(a,b)=>await registryDigest(a)===await registryDigest(b);
const registryTables=['registry_snapshots','registry_archive_chunks','registry_records','registry_record_index','registry_memberships'];
const catalogTables=['managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance'];
const validateRuntime=(runtime,context)=>catalogSource.verifyManagedRuntime(runtime,context,{includePublicFlightDetails:true});
const expectedCatalog=head=>({revision:head.revision,sourceRevision:head.source.revision,managedRevision:head.managed.revision});
const expectedProof=(head,provenanceRevision)=>({catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:1,provenanceRevision});
const shapes={
 'registry-prepare':['snapshot'],
 'registry-activate':['snapshotDigest'],
 'catalog-prepare':['trip','registrySnapshotDigest','payload','provenance'],
 'catalog-activate':['trip','registrySnapshotDigest','payloadDigest','provenance'],
 'rates-prepare':['capture'],
 'booking-prepare':['trip','registrySnapshotDigest','booking','sourceReads','provenance'],
 'booking-reconcile':['trip','registrySnapshotDigest','packetDigest'],
 'weather-prepare':['trip','registrySnapshotDigest','catalogPayloadDigest','records']
};
// Prepend a fixed CAS fence to the SAME native D1 transaction as the existing
// store batch. This is not a sequential SQL emulation of db.batch.
function fenced(db,table,condition,params=[]){
 return {prepare:db.prepare.bind(db),async batch(statements){
  const token=crypto.randomUUID();
  const guard=db.prepare(`INSERT INTO ${table}(token,accepted) SELECT ?,CASE WHEN ${condition} THEN 1 ELSE 0 END`).bind(token,...params);
  const replies=await db.batch([guard,...statements,db.prepare(`DELETE FROM ${table} WHERE token=?`).bind(token)]);
  check(Array.isArray(replies)&&replies.length===statements.length+2&&replies.every(r=>r?.success===true),'bootstrap_save_unknown');
  return replies.slice(1,-1);
 }};
}
export function createInitialManagedOwner(db,{authorizeOwner,validateEvidence}={}){
 check(typeof db?.prepare==='function'&&typeof db?.batch==='function'&&typeof authorizeOwner==='function'&&typeof validateEvidence==='function','bootstrap_owner_required');
 async function rows(sql,params=[]){const r=await db.prepare(sql).bind(...params).all();check(r?.success===true&&Array.isArray(r.results),'bootstrap_unavailable');return r.results;}
 function registryOwner(connection=db){return createRegistryOwner(connection,{authorizeOwner:async()=>true,validateSnapshot:registrySource.verifyRegistrySnapshot});}
 async function registry(digest){
  check(hex(digest));const head=await createRegistryStore(db).status();
  check(head?.revision===1&&head.mode==='active'&&head.snapshotRevision===0&&head.previousRevision===null,'bootstrap_registry_changed');
  const {snapshot}=await registryOwner().readArchiveSnapshot({revision:0});check(await registryDigest(snapshot)===digest,'bootstrap_registry_changed');return snapshot;
 }
 async function empty(tables,trip){for(const table of tables)check((await rows(`SELECT 1 FROM ${table}${trip===undefined?'':' WHERE trip=?'} LIMIT 1`,trip===undefined?[]:[trip])).length===0,'bootstrap_conflict');}
 const registryFence="EXISTS(SELECT 1 FROM registry_head WHERE singleton=1 AND mode='active' AND revision=1 AND snapshot_revision=0 AND previous_revision IS NULL)";
 async function execute(input,{context}={}){
  // Validate and snapshot JSON before owner/evidence hooks can yield or mutate it.
  const validated=registryDigest(input),packet=freeze(copy(input));await validated;const operation=packet.operation;
  check(packet.v===1&&Object.hasOwn(shapes,operation)&&exact(packet,['v','operation',...shapes[operation]]));
  const digest=await registryDigest(packet);check(await authorizeOwner(context,{operation,digest})===true,'bootstrap_owner_required');
  check(await validateEvidence(packet,{operation,digest})===true,'bootstrap_evidence_required');
  if(operation==='registry-prepare'){
   check(registrySource.verifyRegistrySnapshot(packet.snapshot)===true);const snapshotDigest=await registryDigest(packet.snapshot),head=await createRegistryStore(db).status();
   if(head){
    check(head.snapshotRevision===0&&head.previousRevision===null&&(head.mode==='prepared'&&head.revision===0||head.mode==='active'&&head.revision===1),'bootstrap_late_import');
    const saved=await registryOwner().readArchiveSnapshot({revision:0});check(await registryDigest(saved.snapshot)===snapshotDigest,'bootstrap_conflict');return {v:1,operation,digest,reconciled:true,head,snapshotDigest};
   }
   await empty(registryTables);const absent=registryTables.map(t=>`NOT EXISTS(SELECT 1 FROM ${t})`).join(' AND ');
   const owner=registryOwner(fenced(db,'registry_guards',absent+' AND NOT EXISTS(SELECT 1 FROM registry_head)'));
   const saved=await owner.prepare(packet.snapshot,{expectedRevision:null}),archive=await owner.readArchiveSnapshot({revision:0});
   check(await registryDigest(archive.snapshot)===snapshotDigest,'bootstrap_save_unknown');return {v:1,operation,digest,reconciled:false,head:saved,snapshotDigest};
  }
  if(operation==='registry-activate'){
   check(hex(packet.snapshotDigest));const head=await createRegistryStore(db).status();
   check(head?.snapshotRevision===0&&head.previousRevision===null&&(head.mode==='prepared'&&head.revision===0||head.mode==='active'&&head.revision===1),'bootstrap_late_import');
   const owner=registryOwner(),saved=await owner.readArchiveSnapshot({revision:0});check(await registryDigest(saved.snapshot)===packet.snapshotDigest,'bootstrap_conflict');
   if(head.mode==='active')return {v:1,operation,digest,reconciled:true,head,snapshotDigest:packet.snapshotDigest};
   const activated=await owner.transition({expectedRevision:0,from:'prepared',to:'active'});await registry(packet.snapshotDigest);return {v:1,operation,digest,reconciled:false,head:activated,snapshotDigest:packet.snapshotDigest};
  }
  if(operation.startsWith('booking-')){
   const parent=await registry(packet.registrySnapshotDigest),trip=packet.trip;
   check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip));
   const route=parent.projection.routes.find(r=>r.trip===trip&&r.reviewState==='Reviewed');
   check(route&&parent.projection.trips.some(t=>t.key===trip&&t.recordType==='trip'),'bootstrap_parent_route');
   let read=0;
   const store=createBookingRecords(db,{
    authorizeOwner:async()=>true,validateEvidence:async()=>true,
    validatePacket:(booking,source,context)=>bookingSource.verify(booking,source,context),
    loadSource:async()=>{check(operation==='booking-prepare'&&read<2);return {sourcePacket:packet.sourceReads[read++],context:packet.booking.context};},
    validateRuntime,validateActivation:async()=>false
   });
   if(operation==='booking-reconcile'){
    check(hex(packet.packetDigest));const saved=await store.reconcile(trip,packet.packetDigest);
    check(saved.mode==='prepared'&&saved.revision===0,'bootstrap_late_import');
    await registry(packet.registrySnapshotDigest);
    return {v:1,operation,digest,trip,mode:saved.mode,revision:saved.revision,packetDigest:saved.packetDigest,reconciled:true};
   }
   check(packet.booking?.trip===trip&&packet.booking.context?.expectedHead===null,'bootstrap_initial_only');
   check(Array.isArray(packet.sourceReads)&&packet.sourceReads.length===2&&await same(packet.sourceReads[0],packet.sourceReads[1]),'bootstrap_source_changed');
   const context=packet.booking.context;
   check(context.registry.trip===trip&&context.registry.revision===1&&context.registry.digest===parent.source.digest,'bootstrap_parent_route');
   check(context.source.workbook===route.workbook&&context.source.manifestDigest===route.manifestDigest,'bootstrap_parent_route');
   for(const source of packet.sourceReads)check(bookingSource.verify(packet.booking,source,context)===true,'bootstrap_source_changed');
   const head=await createManagedCatalogStore(db,{validateRuntime}).load(trip);
   // Initial private preservation cannot change a previously accepted public
   // catalog or fabricate source provenance. A changed public source requires
   // the separately reviewed ordinary owner intake, never initial seeding.
   check(head?.mode==='active'&&await same(head.payload,packet.booking.public.managed),'bootstrap_conflict');
   const proof=await createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}).readActive(trip,expectedProof(head,0));
   check(await same(packet.provenance,{feedRevision:proof.feedRevision,checkedAt:proof.checkedAt,changedAt:proof.changedAt}),'bootstrap_conflict');
   check(await store.status(trip)===null,'bootstrap_late_import');
   const saved=await store.commit(packet.booking,{provenance:packet.provenance});
   try{check(read===2&&saved.mode==='prepared'&&saved.revision===0,'bootstrap_save_unknown');await registry(packet.registrySnapshotDigest);}catch{throw Error('bootstrap_save_unknown');}
   return {v:1,operation,digest,trip,mode:saved.mode,revision:saved.revision,packetDigest:saved.packetDigest,reconciled:false};
  }
  if(operation.startsWith('catalog-')){
   check(typeof packet.trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(packet.trip));const parent=await registry(packet.registrySnapshotDigest);
   check(parent.projection.trips.some(t=>t.key===packet.trip&&t.recordType==='trip')&&parent.projection.routes.some(r=>r.trip===packet.trip&&r.reviewState==='Reviewed'),'bootstrap_parent_route');
   const connection=fenced(db,'managed_catalog_guards',registryFence),store=createManagedCatalogStore(connection,{validateRuntime});let head=await store.load(packet.trip);
   if(operation==='catalog-prepare'){
    check(packet.payload?.trip===packet.trip&&packet.payload.source?.revision===0&&packet.payload.managed?.revision===0,'bootstrap_initial_only');
    await validateRuntime(packet.payload.runtime,{trip:packet.trip,source:packet.payload.source,managed:packet.payload.managed,bundle:packet.payload.bundle});
    if(head){check(head.source.revision===0&&head.managed.revision===0&&(head.mode==='prepared'&&head.revision===0||head.mode==='active'&&head.revision===1),'bootstrap_late_import');check(await same(head.payload,packet.payload),'bootstrap_conflict');}
    else{
     await empty(catalogTables,packet.trip);
     // No orphan version/provenance can be removed by an initial commit.
     const absent=catalogTables.map(t=>`NOT EXISTS(SELECT 1 FROM ${t} WHERE trip=?)`).join(' AND ');
     const initial=fenced(db,'managed_catalog_guards',registryFence+' AND '+absent,catalogTables.map(()=>packet.trip));
     head=await createManagedCatalogStore(initial,{validateRuntime}).commit(packet.trip,null,packet.payload);
    }
   }else{
    check(hex(packet.payloadDigest)&&head&&await managedCatalogDigest(head.payload)===packet.payloadDigest,'bootstrap_conflict');
    check(head.source.revision===0&&head.managed.revision===0&&(head.mode==='prepared'&&head.revision===0||head.mode==='active'&&head.revision===1),'bootstrap_late_import');
   }
   // Initial imports own only this exact version. The inherited provenance
   // writer prunes orphan versions, so prove their absence inside its SAME
   // native transaction before it can insert or clean up anything.
   const residue=catalogTables.map(table=>`NOT EXISTS(SELECT 1 FROM ${table} WHERE trip=? AND version<>?)`).join(' AND ');
   const residueParams=catalogTables.flatMap(()=>[packet.trip,head.version]);
   async function noForeignResidue(){for(const table of catalogTables)check((await rows(`SELECT 1 FROM ${table} WHERE trip=? AND version<>? LIMIT 1`,[packet.trip,head.version])).length===0,'bootstrap_conflict');}
   await noForeignResidue();
   const proof=createCatalogProvenance(fenced(db,'managed_catalog_guards',registryFence+' AND '+residue,residueParams),{authorizeOwner:async()=>true,validateEvidence:async()=>true});
   const recorded=(await rows('SELECT revision,checksum FROM managed_catalog_provenance WHERE trip=? AND version=?',[packet.trip,head.version]))[0];
   check(head.mode==='prepared'||recorded,'bootstrap_missing_provenance');
   if(operation==='catalog-activate')check(recorded,'bootstrap_missing_provenance');
   const bound=await proof.bind(packet.trip,expectedProof(head,recorded?.revision??null),packet.provenance);
   if(operation==='catalog-activate'&&head.mode==='prepared'){
    // Bind the exact verified provenance and Registry head to activation's CAS.
    const checksum=await managedCatalogDigest({v:1,trip:packet.trip,version:head.version,revision:0,runtimeChecksum:head.runtimeChecksum,source:head.source,managed:head.managed,boundRegistryRevision:1,...packet.provenance});
    const guard=registryFence+' AND '+residue+' AND EXISTS(SELECT 1 FROM managed_catalog_provenance WHERE trip=? AND version=? AND checksum=? AND revision=0 AND runtime_checksum=? AND source_revision=? AND source_digest=? AND managed_revision=? AND managed_digest=? AND bound_registry_revision=1 AND feed_revision=? AND checked_at=? AND changed_at=?)';
    const activation=createManagedCatalogStore(fenced(db,'managed_catalog_guards',guard,[...residueParams,packet.trip,head.version,checksum,head.runtimeChecksum,head.source.revision,head.source.digest,head.managed.revision,head.managed.digest,packet.provenance.feedRevision,packet.provenance.checkedAt,packet.provenance.changedAt]),{validateRuntime});
    head=await activation.setMode(packet.trip,expectedCatalog(head),'active');
   }
   const loaded=await store.load(packet.trip);check(loaded&&await same(loaded.payload,head.payload)&&loaded.version===head.version&&loaded.revision===head.revision,'bootstrap_save_unknown');
   await noForeignResidue();await registry(packet.registrySnapshotDigest);const verified=head.mode==='active'?await proof.readActive(packet.trip,expectedProof(head,0)):bound;
   return {v:1,operation,digest,head:{mode:head.mode,revision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum},provenance:verified,payloadDigest:await managedCatalogDigest(head.payload)};
  }
  if(operation==='weather-prepare'){
   check(typeof packet.trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(packet.trip)&&hex(packet.catalogPayloadDigest));
   check(Array.isArray(packet.records)&&packet.records.length<=732);
   for(const record of packet.records){
    check(exact(record,['location','date','kind','provider','payload','fetchedAt','issuedAt','receivedAt','refreshAfter']),'bootstrap_weather_provenance');
    // This is explicitly attested migration/source intake, not an invented
    // provider fetch/issuance time. Unknown fetchedAt/issuedAt stay null.
    check(Number.isSafeInteger(record.receivedAt)&&record.receivedAt>=0,'bootstrap_weather_provenance');
    const keys=record.kind==='climate'?['hours','referenceYears','source']:['timezone','latitude','longitude','daily_units','hourly_units','daily','hourly'];
    check(exact(record.payload,keys),'bootstrap_weather_provenance');
    if(record.kind==='forecast'){
     check(exact(record.payload.daily,['time','temperature_2m_min','temperature_2m_max','weather_code'])&&exact(record.payload.hourly,['time','temperature_2m','precipitation_probability']),'bootstrap_weather_provenance');
     check(Array.isArray(record.payload.daily.time)&&record.payload.daily.time.length===1&&record.payload.daily.time[0]===record.date&&Array.isArray(record.payload.hourly.time)&&record.payload.hourly.time.every(time=>typeof time==='string'&&time.startsWith(record.date+'T')),'bootstrap_weather_provenance');
    }
   }
   const parent=await registry(packet.registrySnapshotDigest),info=parent.projection.trips.find(t=>t.key===packet.trip&&t.recordType==='trip');
   check(info&&parent.projection.routes.some(r=>r.trip===packet.trip&&r.reviewState==='Reviewed'),'bootstrap_parent_route');
   const catalog=createManagedCatalogStore(db,{validateRuntime}),head=await catalog.load(packet.trip);
   check(head&&head.source.revision===0&&head.managed.revision===0&&(head.mode==='prepared'&&head.revision===0||head.mode==='active'&&head.revision===1)&&await managedCatalogDigest(head.payload)===packet.catalogPayloadDigest,'bootstrap_conflict');
   const context=await buildWeatherContext(packet.trip,info,head.payload.runtime);
   const parents=registryFence+" AND EXISTS(SELECT 1 FROM managed_catalog_heads WHERE trip=? AND version=? AND revision=? AND mode=?)";
   const parentParams=[packet.trip,head.version,head.revision,head.mode];
   const noRecords='NOT EXISTS(SELECT 1 FROM weather_records WHERE trip=?) AND NOT EXISTS(SELECT 1 FROM weather_refresh WHERE trip=?)';
   async function coherent(){
    await registry(packet.registrySnapshotDigest);const latest=await catalog.load(packet.trip);
    check(latest&&latest.version===head.version&&latest.revision===head.revision&&latest.mode===head.mode&&await managedCatalogDigest(latest.payload)===packet.catalogPayloadDigest,'bootstrap_conflict');
   }
   const expected=[];
   for(const record of packet.records){
    const location=context.locations.find(l=>l.id===record.location);check(location&&location.dates.includes(record.date),'bootstrap_weather_target');
    const point={id:location.id,latitude:location.latitude,longitude:location.longitude,timezone:context.timezone};
    expected.push({trip:packet.trip,location:record.location,date:record.date,kind:record.kind,version:1,revision:1,provider:record.provider,location_json:JSON.stringify(canonical(point)),payload_json:null,payload_hash:await managedCatalogDigest({provider:record.provider,location:point,payload:record.payload}),fetched_at:record.fetchedAt,issued_at:record.issuedAt,received_at:record.receivedAt,refresh_after:record.refreshAfter,request_at:record.receivedAt});
    // Canonical JSON must preserve the entire prepared payload, not an importer's
    // silently trimmed subset. Digest comparisons below include every row field.
    expected.at(-1).payload_json=JSON.stringify(canonical(record.payload));
   }
   const order=(a,b)=>a.location.localeCompare(b.location)||a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind);expected.sort(order);
   const recordsDigest=await managedCatalogDigest(expected),expectedText=JSON.stringify(canonical(expected));
   async function readback(){
    const services=await rows('SELECT * FROM weather_services WHERE trip=?',[packet.trip]),jobs=await rows('SELECT * FROM weather_refresh WHERE trip=?',[packet.trip]);
    check(services.length===1&&services[0].mode==='prepared'&&jobs.length===0,'bootstrap_conflict');
    const saved=(await rows('SELECT * FROM weather_records WHERE trip=?',[packet.trip])).sort(order);
    check(await managedCatalogDigest(saved)===recordsDigest,'bootstrap_conflict');await coherent();
    // One final coherent SQLite snapshot follows all hashing and parent awaits.
    // No await follows the comparisons, including exact zero-write retries.
    const final=await rows(`/* bootstrap_weather_final */
     SELECT 'service' AS kind,json_object('trip',trip,'mode',mode) AS payload FROM weather_services WHERE trip=?
     UNION ALL SELECT 'record',json_object('trip',trip,'location',location,'date',date,'kind',kind,'version',version,'revision',revision,'provider',provider,'location_json',location_json,'payload_json',payload_json,'payload_hash',payload_hash,'fetched_at',fetched_at,'issued_at',issued_at,'received_at',received_at,'refresh_after',refresh_after,'request_at',request_at) FROM weather_records WHERE trip=?
     UNION ALL SELECT 'job','{}' FROM weather_refresh WHERE trip=?
     UNION ALL SELECT 'parent',json_object('registryMode',r.mode,'registryRevision',r.revision,'snapshotRevision',r.snapshot_revision,'previousRevision',r.previous_revision,'mode',h.mode,'revision',h.revision,'version',h.version) FROM registry_head r CROSS JOIN managed_catalog_heads h WHERE r.singleton=1 AND h.trip=?`,[packet.trip,packet.trip,packet.trip,packet.trip]);
    const group=kind=>final.filter(row=>row.kind===kind).map(row=>JSON.parse(row.payload)),p=group('parent');
    check(group('service').length===1&&group('service')[0].mode==='prepared'&&group('job').length===0&&JSON.stringify(canonical(group('record').sort(order)))===expectedText,'bootstrap_conflict');
    check(p.length===1&&p[0].registryMode==='active'&&p[0].registryRevision===1&&p[0].snapshotRevision===0&&p[0].previousRevision===null&&p[0].mode===head.mode&&p[0].revision===head.revision&&p[0].version===head.version,'bootstrap_conflict');
    return {v:1,operation,digest,trip:packet.trip,mode:'prepared',records:expected.length,recordsDigest};
   }
   const service=(await rows('SELECT mode FROM weather_services WHERE trip=?',[packet.trip]))[0];
   if(service){
    check(service.mode==='prepared','bootstrap_late_import');
    const existing=await rows('SELECT * FROM weather_records WHERE trip=?',[packet.trip]),jobs=await rows('SELECT * FROM weather_refresh WHERE trip=?',[packet.trip]);
    check(jobs.length===0,'bootstrap_conflict');
    if(existing.length||expected.length===0)return {...await readback(),reconciled:true};
   }else{
    const initial=fenced(db,'managed_catalog_guards',parents+' AND '+noRecords+' AND NOT EXISTS(SELECT 1 FROM weather_services WHERE trip=?)',[...parentParams,packet.trip,packet.trip,packet.trip]);
    await initial.batch([db.prepare("INSERT INTO weather_services(trip,mode) VALUES(?,'prepared')").bind(packet.trip)]);
   }
   if(packet.records.length){
    const initial=fenced(db,'managed_catalog_guards',parents+' AND '+noRecords+" AND EXISTS(SELECT 1 FROM weather_services WHERE trip=? AND mode='prepared')",[...parentParams,packet.trip,packet.trip,packet.trip]);
    const service=createWeatherService({db:initial,enabled:true,loadTrip:async()=>context});
    const result=await service.importPrepared(packet.trip,packet.records);check(result.imported===packet.records.length,'bootstrap_save_unknown');
   }
   return {...await readback(),reconciled:false};
  }
  // Rates remain prepared. This surface never starts providers or jobs.
  const service=(await rows('SELECT mode,source_digest FROM managed_rate_service WHERE singleton=1'))[0];check(!service||service.mode==='prepared','bootstrap_late_import');
  const intake=createRateIntake(db,{authorizeOwner:async()=>true,validateCapture:async()=>true}),saved=await intake.prepare(packet.capture,{expectedDigest:service?.source_digest??null});
  const retained=await intake.readback({digest:packet.capture.digest});check(await same(retained.capture,packet.capture),'bootstrap_save_unknown');return {v:1,operation,digest,...saved};
 }
 return {execute};
}

// Deliberately separate from the application router. A release owner may mount
// this temporary transport only after independently reviewing the packet pins.
// The database and approval list come exclusively from server bindings.
export function createManagedBootstrapService(env={}){
 const encoder=new TextEncoder(),secret=env.MANAGED_BOOTSTRAP_SECRET,max=64*1024*1024;
 let approved;try{approved=JSON.parse(env.MANAGED_BOOTSTRAP_PACKETS);}catch{}
 const configured=hex(secret)&&Array.isArray(approved)&&approved.length>0&&approved.length<=64&&approved.every(hex)&&new Set(approved).size===approved.length&&env.TRAVEL_DB?.prepare&&env.TRAVEL_DB?.batch;
 const pins=new Set(configured?approved:[]),expected=configured?crypto.subtle.digest('SHA-256',encoder.encode(secret)):null;
 const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 return {async fetch(request){try{
  check(configured,'bootstrap_not_configured');
  check(!request.headers.has('Origin')&&![...request.headers.keys()].some(key=>key.toLowerCase().startsWith('sec-fetch-')),'bootstrap_denied');
  const raw=request.headers.get('Authorization');check(typeof raw==='string'&&/^Bearer [a-f0-9]{64}$/.test(raw),'bootstrap_denied');
  const supplied=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(raw.slice(7)))),wanted=new Uint8Array(await expected);let difference=0;
  for(let i=0;i<32;i++)difference|=supplied[i]^wanted[i];check(difference===0,'bootstrap_denied');
  check(request.method==='POST','bootstrap_method');const url=new URL(request.url);check(!url.search&&!url.hash&&!url.username&&!url.password,'bootstrap_invalid');
  check(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()==='application/json','bootstrap_invalid');
  const length=request.headers.get('Content-Length');check(length===null||/^\d+$/.test(length)&&Number(length)<=max,'bootstrap_limit');
  const reader=request.body?.getReader();check(reader,'bootstrap_invalid');let size=0;const chunks=[];
  try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>max){await reader.cancel();throw Error('bootstrap_limit');}chunks.push(part.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.byteLength;}let packet;
  try{packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('bootstrap_invalid');}
  const digest=await registryDigest(packet);check(pins.has(digest),'bootstrap_unapproved');
  const owner=createInitialManagedOwner(env.TRAVEL_DB,{authorizeOwner:async()=>true,validateEvidence:async(_packet,meta)=>pins.has(meta.digest)});
  return response({v:1,ok:true,receipt:await owner.execute(packet)});
 }catch(error){
  const statuses={bootstrap_not_configured:503,bootstrap_denied:403,bootstrap_method:405,bootstrap_invalid:400,bootstrap_limit:413,bootstrap_unapproved:403};
  const code=Object.hasOwn(statuses,error?.message)?error.message:'bootstrap_unavailable';return response({v:1,ok:false,error:code},statuses[code]||409);
 }}};
}
export default {fetch:(request,env)=>createManagedBootstrapService(env).fetch(request)};
