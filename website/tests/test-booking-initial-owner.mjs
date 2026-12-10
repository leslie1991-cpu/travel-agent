import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,mkdtempSync,writeFileSync,chmodSync,statSync,mkdirSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createInitialManagedOwner} from '../worker/managed-bootstrap.mjs';
import {createInitialBookingOwner} from '../worker/booking-initial-owner.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {createRegistryOwner,createRegistryStore,registryDigest} from '../worker/registry.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
const require=createRequire(import.meta.url),{tripRows}=require('./fixtures/site.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),booking=require('../scripts/booking-source.cjs'),materializer=require('../scripts/prepare-booking-initial.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),rf=require('./test-registry-owner-updates.cjs'),registrySource=require('../scripts/managed-registry-source.cjs'),updates=require('../scripts/registry-owner-updates.cjs');
const trip='example',copy=structuredClone,checkedAt='2026-12-09T00:00:00.000Z',now=Date.parse(checkedAt)+1000,proof={feedRevision:'f'.repeat(64),checkedAt,changedAt:'2026-12-08T00:00:00.000Z'};
function entity(rows){const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'],stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,trip)])),{manifest,tables}=reader.prepare(rows,trip,stages);return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])}));}
const tableNames=['booking_heads','booking_versions','booking_chunks','booking_guards','managed_catalog_heads','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','registry_head','registry_snapshots','registry_archive_chunks','registry_records','registry_record_index','registry_memberships','app_state_heads'];
const state=db=>Object.fromEntries(tableNames.map(t=>[t,db.sqlite.prepare('SELECT * FROM '+t+' ORDER BY rowid').all().map(r=>({...r}))]));
async function fixture(fn,revision=3){
 const db=createMockD1();for(const name of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+name,import.meta.url),'utf8'));
 try{
  const rows=tripRows(0),source=entity(rows),archive=rf.fixture(),pin=digest(source.manifest);
  for(const part of ['values','formulas']){const route=archive.registry[part].valueRanges.find(r=>r.range.includes("'Service routes'")).values[1];route[4]=pin;route[10]='Reviewed';}
  archive.participants.example.manifestDigest=pin;archive.participants.example.reviewedBasePin=pin;
  let registry=registrySource.prepareRegistrySnapshot(archive);const registrySnapshotDigest=await registryDigest(registry),bootstrap=createInitialManagedOwner(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});
  await bootstrap.execute({v:1,operation:'registry-prepare',snapshot:registry});await bootstrap.execute({v:1,operation:'registry-activate',snapshotDigest:registrySnapshotDigest});
  const context={registry:{trip,revision:1,digest:registry.source.digest},source:{workbook:registry.projection.routes[0].workbook,manifestDigest:pin,capturedAt:checkedAt},expectedHead:null,provenance:{evidenceDigest:digest('synthetic evidence'),reviewDigest:digest('synthetic review')},managed:{current:null},includePublicFlightDetails:true};
  const payload=booking.prepare(source,context).public.managed;
  await bootstrap.execute({v:1,operation:'catalog-prepare',trip,registrySnapshotDigest,payload,provenance:proof});await bootstrap.execute({v:1,operation:'catalog-activate',trip,registrySnapshotDigest,payloadDigest:await registryDigest(payload),provenance:proof});
  const registryOwner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:registrySource.verifyRegistrySnapshot});
  for(let i=2;i<=revision;i++){
   const intent=rf.makeIntent(registry,{attempt:'synthetic-owner-attempt-000'+i,workbook:'synthetic_new_workbook_000'+i,spec:{slug:'new-trip-'+i,code:'NEW'+i,name:'New trip '+i,nameZh:'新旅程',start:'2027-01-01',end:'2027-01-03',timezone:'Asia/Singapore',flag:'',participants:['alex']},newUsers:[]});
   registry=updates.appendNewTripDraft(registry,intent,{verifiedAt:checkedAt}).snapshot;await registryOwner.commit(registry,{expectedRevision:i-1});
  }
  const head=await createRegistryStore(db).status(),catalog=await createManagedCatalogStore(db,{validateRuntime:async()=>true}).load(trip);
  const provenance=await createCatalogProvenance(db,{authorizeOwner:async()=>false,validateEvidence:async()=>false}).readActive(trip,{catalogRevision:catalog.revision,version:catalog.version,runtimeChecksum:catalog.runtimeChecksum,sourceRevision:catalog.source.revision,sourceDigest:catalog.source.digest,managedRevision:catalog.managed.revision,managedDigest:catalog.managed.digest,registryRevision:head.revision,provenanceRevision:0});
  const input={v:1,trip,registry:{head,snapshot:registry},catalog,provenance,captures:[{capturedAt:checkedAt,sourcePacket:copy(source)},{capturedAt:new Date(now).toISOString(),sourcePacket:copy(source)}],evidenceDigest:digest('synthetic evidence'),reviewDigest:digest('synthetic review')};
  const prepared=materializer.prepare(input,{now}),packet=prepared.packet;let reads=0;
  const options={authorizeOwner:async()=>true,validateEvidence:async()=>true,loadSource:async()=>{reads++;return {sourcePacket:copy(source),context:copy(packet.booking.context)};}},owner=createInitialBookingOwner(db,options);
  await fn({db,owner,packet,input,source,options,reads:()=>reads,bootstrap});
 }finally{db.close();}
}
for(const revision of [2,3])test('Current Registry '+revision+' initial booking is complete/private/prepared; all public and retained Registry rows remain exact',()=>fixture(async h=>{
 const before=state(h.db),saved=await h.owner.prepare(h.packet),after=state(h.db);assert.equal(saved.mode,'prepared');assert.equal(saved.revision,0);assert.equal(h.reads(),2);assert.equal(after.booking_versions.length,1);assert.equal(after.booking_guards.length,0);
 for(const t of tableNames.filter(t=>!t.startsWith('booking_')))assert.deepEqual(after[t],before[t],t);
 assert(!JSON.stringify(saved).includes('private-metadata-payment'));assert(h.db.sqlite.prepare('SELECT data FROM booking_chunks').all().map(r=>r.data).join('').includes('private-metadata-payment'));
 const count=h.db.batches.length,reconciled=await h.owner.reconcile({...h.packet,operation:'booking-initial-reconcile'});assert.equal(reconciled.reconciled,true);assert.equal(h.db.batches.length,count);assert.equal(h.reads(),2);
 assert.deepEqual(Object.keys(h.owner).sort(),['prepare','reconcile']);
},revision));
test('Old bootstrap still refuses current Registry; new owner cannot activate or replay',()=>fixture(async h=>{
 const old={v:1,operation:'booking-prepare',trip,registrySnapshotDigest:h.packet.pins.registry.snapshotDigest,booking:h.packet.booking,sourceReads:[h.source,h.source],provenance:h.packet.provenance};await assert.rejects(h.bootstrap.execute(old),/bootstrap_registry_changed/);
 await assert.rejects(h.owner.prepare({...h.packet,operation:'booking-activate'}));await h.owner.prepare(h.packet);const count=h.db.batches.length;await assert.rejects(h.owner.prepare(h.packet),/booking_initial_only/);assert.equal(h.db.batches.length,count);
}));
test('Unknown native acknowledgement is reconciled explicitly without any replay',()=>fixture(async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('lost acknowledgement');};await assert.rejects(h.owner.prepare(h.packet),/booking_save_unknown/);const count=h.db.batches.length;await assert.rejects(h.owner.prepare(h.packet),/booking_initial_only/);
 await h.owner.reconcile({...h.packet,operation:'booking-initial-reconcile'});assert.equal(h.db.batches.length,count);
 const changed=copy(h.packet);changed.booking.digest='e'.repeat(64);await assert.rejects(h.owner.reconcile({...changed,operation:'booking-initial-reconcile'}));assert.equal(h.db.batches.length,count);
}));
test('Trusted source must be read twice and both full packets/context must agree',()=>fixture(async h=>{
 let n=0;const owner=createInitialBookingOwner(h.db,{...h.options,loadSource:async()=>{n++;const source=copy(h.source);if(n===2)source.tables.Media.push(['unexpected','/images/new.webp','','','','']);return {sourcePacket:source,context:copy(h.packet.booking.context)};}}),before=state(h.db),count=h.db.batches.length;await assert.rejects(owner.prepare(h.packet));assert.equal(n,2);assert.equal(h.db.batches.length,count);assert.deepEqual(state(h.db),before);
 await assert.rejects(h.owner.prepare({...h.packet,sourceReads:[h.source,h.source]}));
}));
test('Wrong trip/source/full snapshot/catalog/provenance/evidence pins refuse without mutation',()=>fixture(async h=>{
 const before=state(h.db),count=h.db.batches.length;
 for(const mutate of [p=>p.trip='other',p=>p.pins.registry.head.previousRevision=null,p=>p.pins.registry.snapshotDigest='0'.repeat(64),p=>p.pins.registry.archiveDigest='0'.repeat(64),p=>p.pins.catalogDigest='0'.repeat(64),p=>p.pins.provenanceDigest='0'.repeat(64),p=>p.booking.context.source.workbook='different',p=>p.provenance.checkedAt='2026-12-09T01:00:00.000Z',p=>p.booking.context.expectedHead={revision:0,digest:'a'.repeat(64)},p=>p.booking.public.managed.runtime.sections.bookings.flights[0].route='Changed']){const p=copy(h.packet);mutate(p);await assert.rejects(h.owner.prepare(p));assert.equal(h.db.batches.length,count);assert.deepEqual(state(h.db),before);}
 for(const options of [{authorizeOwner:async()=>false},{validateEvidence:async()=>false}])await assert.rejects(createInitialBookingOwner(h.db,{...h.options,...options}).prepare(h.packet));assert.equal(h.db.batches.length,count);
}));
test('Strict snapshot rejects getters, toJSON, hidden fields and mutable caller changes before hooks',()=>fixture(async h=>{
 let invoked=0;const getter={...h.packet};Object.defineProperty(getter,'operation',{enumerable:true,get(){invoked++;return 'booking-initial-prepare';}});await assert.rejects(h.owner.prepare(getter));assert.equal(invoked,0);
 const hidden=copy(h.packet);Object.defineProperty(hidden,'secret',{value:'bad'});await assert.rejects(h.owner.prepare(hidden));await assert.rejects(h.owner.prepare({...h.packet,toJSON(){invoked++;}}));assert.equal(invoked,0);
 const input=copy(h.packet),owner=createInitialBookingOwner(h.db,{...h.options,authorizeOwner:async()=>{input.booking.context.source.workbook='changed after await';return true;}});await owner.prepare(input);
}));
test('Initial private orphans remain untouched',()=>fixture(async h=>{
 h.db.sqlite.prepare("INSERT INTO booking_chunks VALUES(?,?,0,'foreign')").run(trip,'00000000-0000-0000-0000-000000000001');const before=state(h.db),count=h.db.batches.length;await assert.rejects(h.owner.prepare(h.packet),/booking_residue/);assert.equal(h.db.batches.length,count);assert.deepEqual(state(h.db),before);
}));
test('Every native save failure rolls back guarded private/public state',()=>fixture(async h=>{
 const before=state(h.db);h.db.failAt=0;await assert.rejects(h.owner.prepare(h.packet));const count=h.db.batches.at(-1).length;
 for(let i=0;i<count;i++){h.db.failAt=i;await assert.rejects(h.owner.prepare(h.packet));assert.deepEqual(state(h.db),before);}h.db.failAt=null;await h.owner.prepare(h.packet);
}));
for(const [label,sql] of [
 ['Registry archive byte',"UPDATE registry_archive_chunks SET data=data||' ' WHERE snapshot_revision=(SELECT snapshot_revision FROM registry_head) AND position=0"],
 ['Registry previous snapshot',"UPDATE registry_head SET previous_revision=NULL WHERE singleton=1"],
 ['catalog provenance',"UPDATE managed_catalog_provenance SET checked_at='2026-12-09T00:01:00.000Z'"],
 ['catalog chunk',"UPDATE managed_catalog_chunks SET data=data||' ' WHERE position=0"],
 ['racing booking head',"INSERT INTO booking_heads VALUES('example','prepared',0,'00000000-0000-0000-0000-000000000001','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')"]
])test('Native same-batch fence preserves racing '+label+' and refuses initial save',()=>fixture(async h=>{
 const native=h.db.batch;let before;h.db.batch=async statements=>{h.db.sqlite.exec(sql);before=state(h.db);h.db.batch=native;return native(statements);};await assert.rejects(h.owner.prepare(h.packet));assert.deepEqual(state(h.db),before);
}));
test('Post-commit dependency drift reports unknown; read-only reconciliation refuses drift',()=>fixture(async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');};await assert.rejects(h.owner.prepare(h.packet),/booking_save_unknown/);const count=h.db.batches.length;await assert.rejects(h.owner.reconcile({...h.packet,operation:'booking-initial-reconcile'}),/booking_initial_stale/);assert.equal(h.db.batches.length,count);
}));
test('Materializer preserves actual captures and historical feed times, never claims approval/activation',()=>fixture(async h=>{
 const {packet,receipt}=materializer.prepare(h.input,{now});assert.deepEqual(packet,h.packet);assert.equal(packet.booking.context.source.capturedAt,checkedAt);assert.equal(packet.provenance.changedAt,proof.changedAt);assert.deepEqual(receipt.captures.map(c=>c.capturedAt),h.input.captures.map(c=>c.capturedAt));assert.equal(receipt.executionApproved,false);assert.equal(receipt.activation,false);
 for(const change of [v=>v.captures.reverse(),v=>v.captures[1].capturedAt=new Date(now+1).toISOString(),v=>v.captures[0].capturedAt=new Date(now-materializer.MAX_AGE_MS-1).toISOString(),v=>v.captures[1].sourcePacket.tables.Media.push(['changed']),v=>v.reviewDigest='bad',v=>v.provenance.checkedAt='invented',v=>v.trip='other']){const v=copy(h.input);change(v);assert.throws(()=>materializer.prepare(v,{now}));}
}));
test('Materializer only writes SHA-pinned private regular input outside Git with exclusive0600 outputs',()=>fixture(async h=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'booking-initial-test-'))),inputPath=join(dir,'input.json'),packetPath=join(dir,'packet.json'),receiptPath=join(dir,'receipt.json'),bytes=JSON.stringify(h.input),inputSHA256=createHash('sha256').update(bytes).digest('hex');writeFileSync(inputPath,bytes,{mode:0o600});
 assert.throws(()=>materializer.materialize({inputPath,inputSHA256:'0'.repeat(64),packetPath,receiptPath,now}));chmodSync(inputPath,0o644);assert.throws(()=>materializer.materialize({inputPath,inputSHA256,packetPath,receiptPath,now}));chmodSync(inputPath,0o600);
 const git=join(dir,'git');mkdirSync(git);mkdirSync(join(git,'.git'));assert.throws(()=>materializer.materialize({inputPath,inputSHA256,packetPath:join(git,'packet.json'),receiptPath,now}));
 materializer.materialize({inputPath,inputSHA256,packetPath,receiptPath,now});assert.equal(statSync(packetPath).mode&0o777,0o600);assert.equal(statSync(receiptPath).mode&0o777,0o600);assert.deepEqual(JSON.parse(readFileSync(packetPath)),h.packet);assert.throws(()=>materializer.materialize({inputPath,inputSHA256,packetPath,receiptPath,now}));
}));
test('Final joint read refuses private chunk drift after store acknowledgement',()=>fixture(async h=>{
 let injected=false;h.db.beforeRead=sql=>{if(!injected&&sql.includes(' AS accepted')){injected=true;h.db.sqlite.exec("UPDATE booking_chunks SET data=data||' ' WHERE position=0");}};await assert.rejects(h.owner.prepare(h.packet),/booking_save_unknown/);assert.equal(injected,true);
}));
