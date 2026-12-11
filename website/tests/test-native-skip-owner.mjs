// Synthetic integration proof only. The callbacks below stand in for trusted
// external authorization/review; no digest in this test is real user approval.
// No routes, browser capability, production writes or activation are exercised.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createTripSourceOwner} from '../worker/trip-source-owner.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {createRegistryOwner,registryDigest} from '../worker/registry.mjs';
import {createTripRuntimeBinding,tripRuntimeBindingSchema} from '../worker/trip-runtime-binding.mjs';
const require=createRequire(import.meta.url);
const adapter=require('../scripts/trip-source-schedule.cjs'),sourceTools=require('../scripts/trip-source-store.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs');
const entity=require('../scripts/entity-sheet-source.cjs'),registry=require('../scripts/registry-trips.cjs'),profiles=require('../scripts/registry-users.cjs');
const booking=require('../scripts/booking-source.cjs'),bookingAuthority=require('../scripts/booking-source-authority.cjs');
const managed=require('../scripts/managed-catalog-source.cjs'),authority=require('../scripts/entity-schedule-authority.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs');
const trip='example',actor='a'.repeat(64),evidenceDigest=digest('SYNTHETIC external evidence fixture'),reviewDigest=digest('SYNTHETIC external independent review fixture');
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const overviewRow=rows.find(row=>row[11]==='overview'),overview=JSON.parse(overviewRow[12]);
overview.participants=[{id:'owner',name:['Archived owner','归档主人']}];overviewRow[12]=JSON.stringify(overview);
const bookingRow=rows.find(row=>row[11]==='bookings'),oldBooking=JSON.parse(bookingRow[12]);
oldBooking.hotel.paymentMethod='SYNTHETIC private payment evidence';bookingRow[12]=JSON.stringify(oldBooking);
const stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,trip)]));
const prepared=reader.prepare(rows,trip,stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const initial={sourceFormat:base.e.sourceFormat,manifest,tables:prepared.tables,sharedProfiles:{Users:[profiles.headers.Users,['owner','Current owner','现主人','']],'Profile media':[profiles.headers['Profile media']]},linkedFinance:base.e.linkedFinance};
const registryId='synthetic-shared-registry-123456',record=registry.read(base.e.registryTrips,{now})[0];
initial.registryAuthority={v:1,ok:true,mode:'active',revision:1,trip,record,route:{sourceFormat:initial.sourceFormat,workbook:base.e.workbook,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(manifest),finance:{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}},participants:structuredClone(initial.tables.Participants),sharedProfiles:structuredClone(initial.sharedProfiles)};
const bookingPacket=booking.prepare(initial,{registry:{trip,revision:1,digest:digest('synthetic Registry snapshot')},source:{workbook:base.e.workbook,manifestDigest:digest(manifest),capturedAt:new Date(now).toISOString()},expectedHead:null,provenance:{evidenceDigest,reviewDigest},managed:{current:null},includePublicFlightDetails:true});
initial.bookingAuthority=bookingAuthority.prepare({trip,mode:'active',revision:3,version:'11111111-1111-4111-8111-111111111111',sourceBinding:{workbook:base.e.workbook,manifestDigest:digest(manifest)},bookingDigest:bookingPacket.bookingDigest,publicDigest:bookingPacket.public.projectionDigest,sections:bookingPacket.private.sections,families:bookingPacket.private.families});
initial.bookingWorkbook=base.e.workbook;
const context={workbook:base.e.workbook,registryTrips:base.e.registryTrips,now,actor,allowedActors:[actor],publicFlightDetails:true};
const firstId=rows.find(row=>/^\d{4}-/.test(String(row[0])))[10],root=digest(initial.manifest),original=entity.compile(initial);
const expectedCatalog=h=>h?{revision:h.revision,version:h.version,checksum:h.checksum,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,managedRevision:h.managed.revision,mode:h.mode}:null;
const db=createMockD1();
for(const file of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
db.sqlite.exec(sourceTools.schema);db.sqlite.exec(tripRuntimeBindingSchema);
const source=sourceTools.createTripSourceStore(db),catalog=createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managed.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:true})}),binding=createTripRuntimeBinding(db);
// Install a genuine synthetic Registry snapshot with its unchanged owner API.
const projection={trips:[record],users:[{id:'owner',name:'Current owner',nameZh:'现主人',portrait:''}],media:[],routes:[{...initial.registryAuthority.route,trip,quiz:'Enabled',lunch:'Enabled',dinner:'Enabled',reviewState:'Reviewed'}],memberships:[{trip,user:'owner',order:1,participation:'unconfirmed'}]};
const archive={projection:structuredClone(projection)},snapshot={v:1,source:{registryId,digest:await registryDigest(archive)},archive,projection};
const registryOwner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:async()=>true});
await registryOwner.prepare(snapshot,{expectedRevision:null});await registryOwner.transition({from:'prepared',to:'active',expectedRevision:0});
// Independent existing typed-booking and results rows are retained sentinels;
// they are not used to claim typed-booking reader correctness or real scores.
db.sqlite.prepare('INSERT INTO booking_heads VALUES (?,?,?,?,?,?)').run(trip,'active',3,initial.bookingAuthority.version,initial.bookingAuthority.bookingDigest,initial.bookingAuthority.publicDigest);
for(const scope of ['quiz','expenses','votes-lunch','votes-dinner'])db.sqlite.prepare('INSERT INTO app_state_heads VALUES (?,?,?,?,?,?,?)').run(scope,trip,2,'untouched-'+scope,'b'.repeat(64),1,1);
const retainedTables=['registry_head','registry_snapshots','registry_archive_chunks','registry_records','registry_record_index','registry_memberships','booking_heads','booking_versions','booking_chunks','booking_guards','app_state_heads','app_state_chunks','app_state_guards'];
const tableSnapshot=names=>Object.fromEntries(names.map(name=>[name,db.sqlite.prepare('SELECT * FROM '+name+' ORDER BY rowid').all().map(row=>({...row}))]));
const retained=tableSnapshot(retainedTables),syntheticProofs=new Set(),authPhases=[];
const owner=createTripSourceOwner(db,{authorizeOwner:async(context)=>context==='SYNTHETIC owner',validateEvidence:async(proof,meta)=>{authPhases.push(meta.phase);assert.ok(Object.isFrozen(meta.request));return syntheticProofs.has(digest(meta.request))&&proof.evidenceDigest===evidenceDigest&&proof.reviewDigest===reviewDigest;}});
async function request(packet,id){const s=await source.load(trip),c=await catalog.load(trip);const result={v:1,trip,operationId:id,expected:{source:s?{revision:s.revision,digest:s.digest}:null,catalog:expectedCatalog(c)},packet,sourceProvenance:{v:1,trip,capturedAt:new Date(now).toISOString(),sourceBinding:{workbook:base.e.workbook,manifestDigest:digest(packet.manifest)},evidenceDigest,reviewDigest},publicProvenance:{feedRevision:digest(packet),checkedAt:new Date(now).toISOString(),changedAt:new Date(now).toISOString()},evidence:{evidenceDigest,reviewDigest,privateReceipt:'SYNTHETIC fixture only'},managed:{},includePublicFlightDetails:true,catalogProvenance:{registryRevision:1}};syntheticProofs.add(digest(result));return result;}
const commit=r=>owner.commit(r,{context:'SYNTHETIC owner'});
let passed=0,sequence=0;
function proposal(packet,kind){return adapter.prepare(packet,{v:1,trip,attempt:'synthetic-integration-'+String(++sequence).padStart(6,'0'),before:digest(packet),operation:{id:firstId,kind}},context);}
async function checkBound(packet){const s=await source.load(trip),c=await catalog.load(trip),b=await binding.readBindingSnapshot(trip);assert.deepEqual(s.payload.packet,packet);assert.equal(b.source.version,s.version);assert.equal(b.source.digest,s.digest);assert.equal(b.catalog.version,c.version);assert.equal(b.catalog.checksum,c.checksum);assert.deepEqual(c.payload.runtime,JSON.parse(JSON.stringify(sourceTools.projectPublic(s.payload,trip).trips[trip])));assert.deepEqual(tableSnapshot(retainedTables),retained);for(const key of ['registryAuthority','bookingAuthority','bookingWorkbook','sharedProfiles','linkedFinance'])assert.deepEqual(packet[key],initial[key]);const compiled=entity.compile(packet);for(const key of ['bookings','stays','bookingChecklist','finances'])assert.deepEqual(compiled.source.sections[key],original.source.sections[key]);assert.deepEqual(compiled.source.images,original.source.images);assert.ok(!JSON.stringify(c.payload.runtime).includes('SYNTHETIC private payment evidence'));return{s,c,b};}
const network=globalThis.fetch;globalThis.fetch=()=>{throw Error('Network forbidden in native skip owner proof');};
try{
 await commit(await request(initial,'synthetic-native-bootstrap'));await checkBound(initial);passed++;
 let current=initial,records=[];
 for(const kind of ['skip','restore','skip','restore']){
  const p=proposal(current,kind),r=await request(p.packet,'synthetic-native-'+sequence),beforeBatches=db.batches.length;
  assert.equal(p.writesEnabled,false);await commit(r);assert.equal(db.batches.length,beforeBatches+1);
  assert.ok(db.batches.at(-1).some(q=>q.sql.startsWith('INSERT INTO trip_source_versions')));
  assert.ok(db.batches.at(-1).some(q=>q.sql.includes('trip_runtime_bindings')));
  records.push(p.record);assert.equal(p.packet.scheduling.rootManifest,root);assert.deepEqual(p.packet.scheduling.records,records);authority.validate(p.packet.scheduling,p.packet.manifest);
  await checkBound(p.packet);current=p.packet;
 }
 assert.equal(records.length,4);passed++;
 const lost=proposal(current,'skip'),lostRequest=await request(lost.packet,'synthetic-native-lost-ack'),before=db.batches.length;
 db.afterBatch=()=>{db.afterBatch=null;throw Error('SYNTHETIC lost ACK after native COMMIT');};
 await assert.rejects(commit(lostRequest),/trip_source_owner_save_unknown/);const persisted=await checkBound(lost.packet);
 const retry=await commit(lostRequest);assert.equal(retry.replayed,true);assert.equal(db.batches.length,before+1);assert.equal((await source.load(trip)).version,persisted.s.version);assert.equal((await source.load(trip)).payload.packet.scheduling.records.length,5);current=lost.packet;passed++;
 // The stale request cannot claim a source/catalog boundary it did not read.
 for(const part of ['source','catalog']){const p=proposal(current,'restore'),r=await request(p.packet,'synthetic-stale-'+part);r.expected[part][part==='source'?'digest':'checksum']='0'.repeat(64);syntheticProofs.add(digest(r));const n=db.batches.length;await assert.rejects(commit(r),/trip_source_owner_stale/);assert.equal(db.batches.length,n);await checkBound(current);}passed++;
 // Real SQLite guards run inside the same native transaction as all writes.
 // Inject concurrent head changes immediately before batch, then retain those
 // external winners while proving this proposal wrote no partial data.
 for(const race of ['source','catalog','Registry']){
  const p=proposal(current,'restore'),r=await request(p.packet,'synthetic-cas-'+race.toLowerCase()),prior=await checkBound(current),atomicTables=['trip_source_versions','trip_source_chunks','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','trip_runtime_bindings'],atomicBefore=tableSnapshot(atomicTables),batch=db.batch;
  db.batch=async statements=>{if(race==='source')db.sqlite.exec('UPDATE trip_source_heads SET revision=revision+1');else if(race==='catalog')db.sqlite.exec('UPDATE managed_catalog_heads SET revision=revision+1');else db.sqlite.exec('UPDATE registry_head SET revision=revision+1');return batch(statements);};
  try{await assert.rejects(commit(r),/trip_source_owner_stale/);}finally{db.batch=batch;}
  assert.deepEqual(tableSnapshot(atomicTables),atomicBefore,'A stale guard rolls back every source/catalog/provenance/binding change');
  if(race!=='Registry')await assert.rejects(binding.readBindingSnapshot(trip),/trip_runtime_binding_invalid/,'Coherent reader rejects the independently advanced head');
  if(race==='source')db.sqlite.prepare('UPDATE trip_source_heads SET revision=?').run(prior.s.revision);else if(race==='catalog')db.sqlite.prepare('UPDATE managed_catalog_heads SET revision=?').run(prior.c.revision);else db.sqlite.exec('UPDATE registry_head SET revision=1');
  await checkBound(current);
 }
 passed++;
 assert.ok(authPhases.includes('immediate-pre-batch'));assert.ok(authPhases.includes('before-final-read'));assert.equal((await catalog.load(trip)).mode,'prepared');
 console.log(JSON.stringify({suite:'native-skip-owner',passed,structuralRecords:5,syntheticSQLite:true,network:false,remoteWrites:false,activated:false}));
}finally{globalThis.fetch=network;db.close();}
