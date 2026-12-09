import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createInitialManagedOwner} from '../worker/managed-bootstrap.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {registryDigest} from '../worker/registry.mjs';
const require=createRequire(import.meta.url),{tripRows}=require('./fixtures/site.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),booking=require('../scripts/booking-source.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),{fixture:registryFixture}=require('./test-registry-owner-updates.cjs'),{prepareRegistrySnapshot}=require('../scripts/managed-registry-source.cjs');
const trip='example',copy=structuredClone,proof={feedRevision:'f'.repeat(64),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'};
function entity(rows){const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'],stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,trip)])),{manifest,tables}=reader.prepare(rows,trip,stages);return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])}));}
const snapshot=db=>Object.fromEntries(['booking_heads','booking_versions','booking_chunks','booking_guards','managed_catalog_heads','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','registry_head','registry_snapshots','app_state_heads'].map(t=>[t,db.sqlite.prepare('SELECT * FROM '+t+' ORDER BY rowid').all().map(r=>({...r}))]));
async function fixture(fn){
 const db=createMockD1();for(const name of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+name,import.meta.url),'utf8'));
 try{
  const rows=tripRows(0),source=entity(rows),archive=registryFixture(),pin=digest(source.manifest);
  for(const part of ['values','formulas']){const route=archive.registry[part].valueRanges.find(r=>r.range.includes("'Service routes'")).values[1];route[4]=pin;route[10]='Reviewed';}
  archive.participants.example.manifestDigest=pin;archive.participants.example.reviewedBasePin=pin;
  const registry=prepareRegistrySnapshot(archive),registrySnapshotDigest=await registryDigest(registry),owner=createInitialManagedOwner(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});
  await owner.execute({v:1,operation:'registry-prepare',snapshot:registry});await owner.execute({v:1,operation:'registry-activate',snapshotDigest:registrySnapshotDigest});
  const context={registry:{trip,revision:1,digest:registry.source.digest},source:{workbook:registry.projection.routes[0].workbook,manifestDigest:pin,capturedAt:'2026-12-09T00:00:00.000Z'},expectedHead:null,provenance:{evidenceDigest:digest('synthetic evidence'),reviewDigest:digest('synthetic review')},managed:{current:null},includePublicFlightDetails:true};
  const initial=booking.prepare(source,context),payload=initial.public.managed;
  await owner.execute({v:1,operation:'catalog-prepare',trip,registrySnapshotDigest,payload,provenance:proof});await owner.execute({v:1,operation:'catalog-activate',trip,registrySnapshotDigest,payloadDigest:await registryDigest(payload),provenance:proof});
  const store=createManagedCatalogStore(db,{validateRuntime:async()=>true}),ch=await store.load(trip);context.managed.current={v:1,trip,mode:ch.mode,revision:ch.revision,payload:ch.payload};
  const packet={v:1,operation:'booking-prepare',trip,registrySnapshotDigest,booking:booking.prepare(source,context),sourceReads:[copy(source),copy(source)],provenance:proof};
  await fn({db,owner,packet,source,rows,context});
 }finally{db.close();}
}
test('Initial booking preservation is prepared, private, and leaves catalog/Registry/results exact',()=>fixture(async h=>{
 const before=snapshot(h.db),saved=await h.owner.execute(h.packet),after=snapshot(h.db);assert.equal(saved.mode,'prepared');assert.equal(saved.revision,0);assert.equal(saved.reconciled,false);
 for(const t of Object.keys(before).filter(x=>!x.startsWith('booking_')))assert.deepEqual(after[t],before[t]);
 assert.equal(after.booking_versions.length,1);assert.equal(after.booking_guards.length,0);assert(!JSON.stringify(saved).includes('private-metadata-payment'));assert(h.db.sqlite.prepare('SELECT data FROM booking_chunks').all().map(r=>r.data).join('').includes('private-metadata-payment'));
}));
test('Unknown outcome requires explicit read-only reconciliation; prepare never replays',()=>fixture(async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('lost acknowledgement');};await assert.rejects(h.owner.execute(h.packet),/booking_save_unknown/);const n=h.db.batches.length;
 await assert.rejects(h.owner.execute(h.packet),/bootstrap_late_import/);assert.equal(h.db.batches.length,n);
 const receipt=await h.owner.execute({v:1,operation:'booking-reconcile',trip,registrySnapshotDigest:h.packet.registrySnapshotDigest,packetDigest:h.packet.booking.digest});assert.equal(receipt.reconciled,true);assert.equal(receipt.mode,'prepared');assert.equal(h.db.batches.length,n);
}));
test('Different public source cannot seed over accepted catalog',()=>fixture(async h=>{
 const changed=copy(h.rows),row=changed.find(r=>r[11]==='bookings'),v=JSON.parse(row[12]);v.flights[0].route='Changed → Airport';row[12]=JSON.stringify(v);const source=entity(changed),context=copy(h.context);context.source.manifestDigest=digest(source.manifest);
 const p={...h.packet,booking:booking.prepare(source,context),sourceReads:[copy(source),copy(source)]},before=snapshot(h.db),n=h.db.batches.length;
 await assert.rejects(h.owner.execute(p));assert.equal(h.db.batches.length,n);assert.deepEqual(snapshot(h.db),before);
}));
test('Different captures, changed binding and unexpected keys are refused before writes',()=>fixture(async h=>{
 const n=h.db.batches.length;for(const mutate of [p=>{p.sourceReads[1].tables.Media.push(['new','/images/new.webp','','','','']);},p=>{p.booking.context.registry.digest='b'.repeat(64);},p=>{p.booking.context.source.workbook='different';},p=>{p.sourceReads.pop();},p=>{p.sql='DELETE FROM booking_heads';}]){const p=copy(h.packet);mutate(p);await assert.rejects(h.owner.execute(p));assert.equal(h.db.batches.length,n);}
}));
test('Initial orphan residue is preserved',()=>fixture(async h=>{
 h.db.sqlite.prepare("INSERT INTO booking_chunks VALUES(?,?,0,'foreign')").run(trip,'00000000-0000-0000-0000-000000000001');const before=snapshot(h.db),n=h.db.batches.length;await assert.rejects(h.owner.execute(h.packet),/booking_residue/);assert.equal(h.db.batches.length,n);assert.deepEqual(snapshot(h.db),before);
}));
test('Every native initial-save stage rolls back all private and public data',()=>fixture(async h=>{
 const before=snapshot(h.db);h.db.failAt=0;await assert.rejects(h.owner.execute(h.packet));const count=h.db.batches.at(-1).length;
 for(let i=0;i<count;i++){h.db.failAt=i;await assert.rejects(h.owner.execute(h.packet));assert.deepEqual(snapshot(h.db),before);}h.db.failAt=null;await h.owner.execute(h.packet);
}));
test('No initial booking activation, updates or reconcile of unrelated packets',()=>fixture(async h=>{
 const saved=await h.owner.execute(h.packet),n=h.db.batches.length;for(const p of [{...h.packet,operation:'booking-activate'},{v:1,operation:'booking-reconcile',trip,registrySnapshotDigest:h.packet.registrySnapshotDigest,packetDigest:'e'.repeat(64)}])await assert.rejects(h.owner.execute(p));assert.equal(h.db.batches.length,n);assert.equal(saved.mode,'prepared');
}));

test('A racing initial head is preserved by the native CAS fence',()=>fixture(async h=>{
 const native=h.db.batch;let injected=false;
 h.db.batch=async statements=>{if(!injected){injected=true;h.db.sqlite.prepare("INSERT INTO booking_heads VALUES(?,'prepared',0,?,?,?)").run(trip,'00000000-0000-0000-0000-000000000001','a'.repeat(64),'b'.repeat(64));}return native(statements);};
 await assert.rejects(h.owner.execute(h.packet),/booking_stale/);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM booking_heads').get().n,1);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM booking_versions').get().n,0);
}));
test('Fabricated feed provenance cannot be attached during initial private preservation',()=>fixture(async h=>{
 const p=copy(h.packet);p.provenance.checkedAt='2026-12-09T01:00:00.000Z';const n=h.db.batches.length;await assert.rejects(h.owner.execute(p),/bootstrap_conflict/);assert.equal(h.db.batches.length,n);
}));
