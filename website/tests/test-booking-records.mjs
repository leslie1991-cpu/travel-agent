import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createBookingRecords,MAX_BOOKING_BYTES} from '../worker/booking-records.mjs';
import {createManagedCatalogStore,managedCatalogDigest} from '../worker/managed-catalog.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
import {createRegistryOwner} from '../worker/registry.mjs';
import {createD1Store} from '../worker/d1-store.mjs';
const require=createRequire(import.meta.url),booking=require('../scripts/booking-source.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),{tripRows}=require('./fixtures/site.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),managed=require('../scripts/managed-catalog-source.cjs');
const copy=structuredClone,trip='example',registryDigest='a'.repeat(64),proof={feedRevision:'f'.repeat(64),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'};
const ce=h=>({revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision}),be=h=>({revision:h.revision,digest:h.bookingDigest}),minimal=h=>({v:1,trip,mode:h.mode,revision:h.revision,payload:h.payload});
const verifyRuntime=(runtime,context)=>managed.verifyManagedRuntime(runtime,context,{includePublicFlightDetails:true});
function entity(rows){const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'],stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,trip)])),{manifest,tables}=reader.prepare(rows,trip,stages);return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])}));}
function ctx(source,head=null,catalog=null){return {registry:{trip,revision:4,digest:registryDigest},source:{workbook:'synthetic-workbook',manifestDigest:digest(source.manifest),capturedAt:'2026-12-09T00:00:00.000Z'},expectedHead:head?be(head):null,provenance:{evidenceDigest:digest('evidence'),reviewDigest:digest('review')},managed:{current:catalog?minimal(catalog):null},includePublicFlightDetails:true};}
function edit(rows,name,fn){const r=rows.find(r=>r[11]===name),v=JSON.parse(r[12]);fn(v);r[12]=JSON.stringify(v);}
const snapshot=db=>Object.fromEntries(['booking_heads','booking_versions','booking_chunks','booking_guards','managed_catalog_heads','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','managed_catalog_guards','registry_head','registry_snapshots','app_state_heads','app_state_chunks','app_state_guards'].map(t=>[t,db.sqlite.prepare('SELECT * FROM '+t+' ORDER BY rowid').all().map(r=>({...r}))]));
let passed=0;
async function run(name,fn){
 const db=createMockD1();for(const f of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+f,import.meta.url),'utf8'));
 db.sqlite.prepare('INSERT INTO registry_snapshots VALUES(0,?,?,?,?,?,?,?,0)').run(JSON.stringify({registryId:'synthetic-registry-identity',digest:registryDigest}),'b'.repeat(64),'c'.repeat(64),1,1,'d'.repeat(64),'e'.repeat(64));db.sqlite.exec("INSERT INTO registry_head VALUES(1,'active',4,0,NULL)");
 const rows=tripRows(0),source=entity(rows),initial=booking.prepare(source,ctx(source)),catalog=createManagedCatalogStore(db,{validateRuntime:verifyRuntime});let ch=await catalog.commit(trip,null,initial.public.managed);ch=await catalog.setMode(trip,ce(ch),'active');
 const provenance=createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});await provenance.bind(trip,{catalogRevision:ch.revision,version:ch.version,runtimeChecksum:ch.runtimeChecksum,sourceRevision:ch.source.revision,sourceDigest:ch.source.digest,managedRevision:ch.managed.revision,managedDigest:ch.managed.digest,registryRevision:4,provenanceRevision:null},proof);
 const state={rows,source,context:ctx(source,null,ch)},hooks={authorizeOwner:async()=>true,validateEvidence:async()=>true,validatePacket:(p,s,c)=>booking.verify(p,s,c),loadSource:async()=>({sourcePacket:state.source,context:state.context}),validateRuntime:verifyRuntime,validateActivation:async()=>true};
 const store=createBookingRecords(db,hooks),prepare=async(fn=()=>{})=>{fn(state.rows);state.source=entity(state.rows);state.context=ctx(state.source,await store.load(trip),await catalog.load(trip));return booking.prepare(state.source,state.context);};
 const h={db,store,catalog,state,hooks,prepare,packet:booking.prepare(source,state.context)};
 try{await fn(h);passed++;}catch(e){e.message=name+': '+e.message;throw e;}finally{db.close();}
}
await run('initial private prepared roundtrip; source-only evidence never becomes public',async h=>{
 const before=snapshot(h.db),saved=await h.store.commit(h.packet,{provenance:proof});assert.equal(saved.mode,'prepared');assert.equal(saved.revision,0);assert.deepEqual(saved.packet,h.packet);assert.deepEqual((await h.store.load(trip)).packet.private,h.packet.private);assert.ok(JSON.stringify(saved.packet.private).includes('private-metadata-payment'));assert.ok(!JSON.stringify(h.packet.public).includes('private-metadata-payment'));
 const after=snapshot(h.db);for(const table of Object.keys(before).filter(k=>!k.startsWith('booking_')))assert.deepEqual(after[table],before[table]);const n=h.db.batches.length;assert.deepEqual(await h.store.reconcile(trip,h.packet.digest),saved);assert.equal(h.db.batches.length,n);await assert.rejects(()=>h.store.commit(h.packet,{provenance:proof}),/booking_stale/);
});
await run('private-only change preserves exact public catalog/provenance and all history',async h=>{
 const first=await h.store.commit(h.packet,{provenance:proof}),before=snapshot(h.db),next=await h.prepare(rows=>edit(rows,'bookings',b=>b.hotel.paymentMethod='Private updated evidence'));
 assert.equal(next.public.projectionDigest,first.publicDigest);const saved=await h.store.commit(next,{provenance:proof});assert.equal(saved.revision,1);const after=snapshot(h.db);for(const k of Object.keys(before).filter(k=>!k.startsWith('booking_')))assert.deepEqual(after[k],before[k]);assert.equal(after.booking_versions.length,2);assert.equal(after.booking_guards.length,0);
});
await run('public booking change and signed provenance commit in one native transaction',async h=>{
 await h.store.commit(h.packet,{provenance:proof});const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.flights[0].route='Changed route → Sample airport')),beforeBatches=h.db.batches.length;
 const saved=await h.store.commit(packet,{provenance:proof});assert.equal(h.db.batches.length,beforeBatches+1);const ch=await h.catalog.load(trip);assert.deepEqual(ch.payload,packet.public.managed);assert.equal(saved.publicDigest,await managedCatalogDigest(Object.fromEntries(['bookings','bookingChecklist','stays'].filter(k=>Object.hasOwn(ch.payload.runtime.sections,k)).map(k=>[k,ch.payload.runtime.sections[k]]))));
 const provenance=createCatalogProvenance(h.db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});const bound=await provenance.readActive(trip,{catalogRevision:ch.revision,version:ch.version,runtimeChecksum:ch.runtimeChecksum,sourceRevision:ch.source.revision,sourceDigest:ch.source.digest,managedRevision:ch.managed.revision,managedDigest:ch.managed.digest,registryRevision:4,provenanceRevision:0});assert.equal(bound.checkedAt,proof.checkedAt);assert.equal(bound.feedRevision,proof.feedRevision);assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_versions').get().n,2);
});
await run('every atomic public/provenance stage rolls back all lanes',async h=>{
 await h.store.commit(h.packet,{provenance:proof});const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.flights[0].route='Atomic replacement → Sample airport')),before=snapshot(h.db);
 // Discover actual native statement count by forcing an after-commit failure
 // on a separate fixture below; here inspect the attempted transaction itself.
 h.db.failAt=0;await assert.rejects(()=>h.store.commit(packet,{provenance:proof}));const count=h.db.batches.at(-1).length;h.db.failAt=null;
 for(let i=0;i<count;i++){h.db.failAt=i;await assert.rejects(()=>h.store.commit(packet,{provenance:proof}));h.db.failAt=null;assert.deepEqual(snapshot(h.db),before,'Rollback at stage '+i);}
 assert.ok(count>10);
});
await run('every private-only stage rolls back exact snapshot',async h=>{
 await h.store.commit(h.packet,{provenance:proof});const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.hotel.paymentMethod='Updated private evidence')),before=snapshot(h.db);h.db.failAt=0;await assert.rejects(()=>h.store.commit(packet,{provenance:proof}));const count=h.db.batches.at(-1).length;h.db.failAt=null;
 for(let i=0;i<count;i++){h.db.failAt=i;await assert.rejects(()=>h.store.commit(packet,{provenance:proof}));h.db.failAt=null;assert.deepEqual(snapshot(h.db),before);}
});
await run('source/root/context and dependent-reference drift refuse before write',async h=>{
 const before=snapshot(h.db);h.hooks.loadSource=async()=>null;
 const drift=createBookingRecords(h.db,{...h.hooks,loadSource:async()=>({sourcePacket:h.state.source,context:{...h.state.context,source:{...h.state.context.source,manifestDigest:'f'.repeat(64)}}})});await assert.rejects(()=>drift.commit(h.packet,{provenance:proof}),/booking_source_changed/);assert.deepEqual(snapshot(h.db),before);
 let reads=0;const late=createBookingRecords(h.db,{...h.hooks,loadSource:async()=>{reads++;const context=copy(h.state.context);if(reads===2)context.source.capturedAt='2026-12-09T01:00:00.000Z';return {sourcePacket:h.state.source,context};}});await assert.rejects(()=>late.commit(h.packet,{provenance:proof}),/booking_source_changed/);assert.equal(reads,2);assert.deepEqual(snapshot(h.db),before);
 const badSource=copy(h.state.source);badSource.tables.Flights[0].push('Unmapped reference');const invalid=createBookingRecords(h.db,{...h.hooks,loadSource:async()=>({sourcePacket:badSource,context:h.state.context})});await assert.rejects(()=>invalid.commit(h.packet,{provenance:proof}));assert.deepEqual(snapshot(h.db),before);
});
await run('Registry/catalog/booking CAS fences late state changes',async h=>{
 await h.store.commit(h.packet,{provenance:proof});const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.flights[0].route='Replacement → Sample airport'));
 const mutations=["UPDATE registry_head SET revision=5","UPDATE registry_snapshots SET source_json='{}'","UPDATE managed_catalog_heads SET revision=revision+1","UPDATE booking_heads SET revision=revision+1"];
 for(const sql of mutations){const before=snapshot(h.db),native=h.db.batch;h.db.batch=async statements=>{h.db.sqlite.exec(sql);return native(statements);};await assert.rejects(()=>h.store.commit(packet,{provenance:proof}),/booking_stale/);h.db.batch=native;
  // Restore only this synthetic concurrent test mutation; failed transactions
  // themselves must leave versions/chunks/provenance/results untouched.
  for(const t of ['booking_versions','booking_chunks','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','app_state_heads'])assert.deepEqual(snapshot(h.db)[t],before[t]);
  if(sql.includes('registry_head'))h.db.sqlite.exec('UPDATE registry_head SET revision=4');else if(sql.includes('registry_snapshots'))h.db.sqlite.prepare('UPDATE registry_snapshots SET source_json=?').run(before.registry_snapshots[0].source_json);else if(sql.includes('managed_catalog_heads'))h.db.sqlite.exec('UPDATE managed_catalog_heads SET revision=revision-1');else h.db.sqlite.exec('UPDATE booking_heads SET revision=revision-1');
 }
});
await run('unknown aftercommit outcome reconciles without replay',async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('lost response');};await assert.rejects(()=>h.store.commit(h.packet,{provenance:proof}),/booking_save_unknown/);const n=h.db.batches.length,saved=await h.store.reconcile(trip,h.packet.digest);assert.equal(saved.packetDigest,h.packet.digest);assert.equal(h.db.batches.length,n);await assert.rejects(()=>h.store.reconcile(trip,'f'.repeat(64)),/booking_stale/);
});
await run('public read digest tolerates unrelated catalog version and rejects stale booking overlay/race',async h=>{
 let saved=await h.store.commit(h.packet,{provenance:proof});saved=await h.store.setMode(trip,be(saved),'active',{evidence:{}});const runtime=async()=>copy((await h.catalog.load(trip)).payload.runtime);
 assert.equal((await h.store.readPublic(trip,runtime)).bookingRevision,saved.revision);
 const ch=await h.catalog.load(trip),changed=copy(ch.payload.runtime);changed.sections.finances.byCategory.Flights+=1;const next=managed.prepareManagedPayload(changed,{trip,current:minimal(ch),includePublicFlightDetails:true});await h.catalog.commit(trip,ce(ch),next);assert.equal((await h.store.readPublic(trip,runtime)).bookingRevision,saved.revision);
 await assert.rejects(()=>h.store.readPublic(trip,async()=>{const r=await runtime();r.sections.bookings.flights[0].route='Unaccepted booking';return r;}),/booking_unavailable/);
 await assert.rejects(()=>h.store.readPublic(trip,async()=>{const r=await runtime();h.db.sqlite.exec('UPDATE booking_heads SET revision=revision+1');return r;}),/booking_unavailable/);
});
await run('paused/missing/prepared authority fails closed; activation gate is explicit',async h=>{
 let saved=await h.store.commit(h.packet,{provenance:proof});await assert.rejects(()=>h.store.readPublic(trip,async()=>h.packet.public.managed.runtime),/booking_unavailable/);
 const denied=createBookingRecords(h.db,{...h.hooks,validateActivation:async()=>false});await assert.rejects(()=>denied.setMode(trip,be(saved),'active',{evidence:{}}),/booking_activation_required/);
 saved=await h.store.setMode(trip,be(saved),'active',{evidence:{}});saved=await h.store.setMode(trip,be(saved),'paused',{evidence:{}});await assert.rejects(()=>h.store.readPublic(trip,async()=>h.packet.public.managed.runtime),/booking_unavailable/);await assert.rejects(()=>h.store.setMode(trip,be(saved),'prepared',{evidence:{}}));
});
await run('activation intrinsically rejects changed booking projection despite permissive injected gate',async h=>{
 const saved=await h.store.commit(h.packet,{provenance:proof}),ch=await h.catalog.load(trip),runtime=copy(ch.payload.runtime);runtime.sections.bookings.flights[0].route='Unaccepted route → Sample airport';const payload=managed.prepareManagedPayload(runtime,{trip,current:minimal(ch),includePublicFlightDetails:true});await h.catalog.commit(trip,ce(ch),payload);const n=h.db.batches.length;await assert.rejects(()=>h.store.setMode(trip,be(saved),'active',{evidence:{}}),/booking_activation_required/);assert.equal((await h.store.load(trip)).mode,'prepared');assert.equal(h.db.batches.length,n);
});
await run('activation requires active catalog and verified signed provenance, including native proof race fence',async h=>{
 const saved=await h.store.commit(h.packet,{provenance:proof}),ch=await h.catalog.load(trip);await h.catalog.setMode(trip,ce(ch),'paused');await assert.rejects(()=>h.store.setMode(trip,be(saved),'active',{evidence:{}}),/booking_activation_required/);const paused=await h.catalog.load(trip);await h.catalog.setMode(trip,ce(paused),'active');
 const original=h.db.sqlite.prepare('SELECT checksum FROM managed_catalog_provenance WHERE version=?').get(ch.version).checksum;h.db.sqlite.prepare('UPDATE managed_catalog_provenance SET checksum=? WHERE version=?').run('0'.repeat(64),ch.version);await assert.rejects(()=>h.store.setMode(trip,be(saved),'active',{evidence:{}}),/booking_activation_required/);h.db.sqlite.prepare('UPDATE managed_catalog_provenance SET checksum=? WHERE version=?').run(original,ch.version);
 const native=h.db.batch;h.db.batch=async statements=>{h.db.sqlite.prepare('UPDATE managed_catalog_provenance SET checksum=? WHERE version=?').run('1'.repeat(64),ch.version);return native(statements);};await assert.rejects(()=>h.store.setMode(trip,be(saved),'active',{evidence:{}}),/booking_stale/);h.db.batch=native;assert.equal((await h.store.load(trip)).mode,'prepared');
});
await run('accepted commit followed by failed verification is always unknown, and explicit reconcile remains read-only',async h=>{
 h.db.afterBatch=()=>{h.db.afterBatch=null;h.db.beforeRead=sql=>{if(sql.includes('FROM booking_heads h LEFT JOIN'))throw Error('verification unavailable');};};await assert.rejects(()=>h.store.commit(h.packet,{provenance:proof}),/^Error: booking_save_unknown$/);assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_heads').get().n,1);h.db.beforeRead=null;const n=h.db.batches.length;assert.equal((await h.store.reconcile(trip,h.packet.digest)).packetDigest,h.packet.digest);assert.equal(h.db.batches.length,n);await assert.rejects(()=>h.store.reconcile(trip,'0'.repeat(64)),/^Error: booking_stale$/);
});
await run('active no-op final coherent read rejects catalogue/private/Registry/provenance drift during activation wait',async h=>{
 let saved=await h.store.commit(h.packet,{provenance:proof});saved=await h.store.setMode(trip,be(saved),'active',{evidence:{}});let n=h.db.batches.length;assert.equal((await h.store.setMode(trip,be(saved),'active',{evidence:{}})).revision,saved.revision);assert.equal(h.db.batches.length,n);
 const checksum=h.db.sqlite.prepare('SELECT checksum FROM managed_catalog_provenance').get().checksum;
 for(const [sql,restore] of [['UPDATE booking_heads SET revision=revision+1','UPDATE booking_heads SET revision=revision-1'],['UPDATE managed_catalog_heads SET revision=revision+1','UPDATE managed_catalog_heads SET revision=revision-1'],['UPDATE registry_head SET revision=5','UPDATE registry_head SET revision=4'],["UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'","UPDATE managed_catalog_provenance SET checksum='"+checksum+"'"]]){
  const store=createBookingRecords(h.db,{...h.hooks,validateActivation:async()=>{h.db.sqlite.exec(sql);return true;}});n=h.db.batches.length;await assert.rejects(()=>store.setMode(trip,be(saved),'active',{evidence:{}}),/^Error: booking_stale$/);assert.equal(h.db.batches.length,n);h.db.sqlite.exec(restore);
 }
});
await run('accepted mode write followed by failed verification is unknown',async h=>{
 const saved=await h.store.commit(h.packet,{provenance:proof});h.db.afterBatch=()=>{h.db.afterBatch=null;h.db.beforeRead=()=>{throw Error('mode verification unavailable');};};await assert.rejects(()=>h.store.setMode(trip,be(saved),'paused',{evidence:{}}),/^Error: booking_save_unknown$/);assert.equal(h.db.sqlite.prepare('SELECT mode FROM booking_heads').get().mode,'paused');h.db.beforeRead=null;
});
await run('separate owner/evidence gates; mutation across awaited validation cannot change stored bytes',async h=>{
 for(const [key,code] of [['authorizeOwner','booking_owner_required'],['validateEvidence','booking_evidence_required'],['validatePacket','booking_source_changed']]){const store=createBookingRecords(h.db,{...h.hooks,[key]:async()=>false}),before=snapshot(h.db);await assert.rejects(()=>store.commit(h.packet,{provenance:proof}),new RegExp(code));assert.deepEqual(snapshot(h.db),before);}
 const input=copy(h.packet),evidence=copy(proof),promise=h.store.commit(input,{provenance:evidence});input.private.sections.bookings.flights[0].route='Caller mutation';evidence.checkedAt='2099-01-01T00:00:00.000Z';const saved=await promise;assert.deepEqual(saved.packet,h.packet);
});
await run('concurrent first import has one CAS winner',async h=>{
 const result=await Promise.allSettled([h.store.commit(h.packet,{provenance:proof}),h.store.commit(h.packet,{provenance:proof})]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal(result.find(r=>r.status==='rejected').reason.message,'booking_stale');assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_versions').get().n,1);
});
await run('unsafe and oversized packets refuse before owner hooks or writes',async h=>{
 const before=snapshot(h.db);let getter=false;
 for(const mutate of [v=>v.private.bad=undefined,v=>v.private.bad=Infinity,v=>v.private.bad=1n,v=>v.private.bad=Array(2),v=>{v.private.bad=['kept',,'last'];v.private.bad.extra='unsafe';},v=>v.private.bad=v,v=>v.private.bad=new Date(),v=>Object.defineProperty(v.private,'bad',{enumerable:true,get(){getter=true;return 'bad';}}),v=>Object.defineProperty(v.private,'toJSON',{enumerable:false,value(){getter=true;return {};}})]){const input=copy(h.packet);mutate(input);await assert.rejects(()=>h.store.commit(input,{provenance:proof}));}assert.equal(getter,false);
 await assert.rejects(()=>h.store.commit({tooLarge:'x'.repeat(MAX_BOOKING_BYTES)},{provenance:proof}),/booking_limit/);assert.deepEqual(snapshot(h.db),before);
});
await run('UTF8 private chunks retain full data within native D1 parameter and row bounds',async h=>{
 const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.hotel.roomType='食😀'.repeat(50000))),saved=await h.store.commit(packet,{provenance:proof});assert.deepEqual(saved.packet.private,packet.private);assert.ok(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_chunks').get().n>2);
 for(const row of h.db.sqlite.prepare('SELECT data FROM booking_chunks').all()){assert.ok(Buffer.byteLength(row.data)<=65536);assert.ok(!row.data.includes('\uFFFD'));}
 for(const batch of h.db.batches)for(const s of batch){assert.ok(s.values.length<=100);assert.ok(Buffer.byteLength(s.sql)<100000);}
});
await run('cancelled and incomplete checklist/null/empty records survive whole-source roundtrip',async h=>{
 const packet=await h.prepare(rows=>{const row=Array(30).fill('');row[11]='bookingChecklist';row[12]=JSON.stringify({items:[{id:'cancelled-example',category:'food',name:['Cancelled','已取消'],date:'2099-01-01',status:'cancelled',record:null,documents:null},{id:'missing-example',category:'food',name:['Pending confirmation','待确认'],date:'2099-01-02',status:'pending_confirmation',documents:[{name:['Confirmation','确认'],status:'missing'}]}],categoryOrder:[],completionRules:null});rows.push(row);});
 const saved=await h.store.commit(packet,{provenance:proof});assert.deepEqual(saved.packet.private.sections.bookingChecklist,packet.private.sections.bookingChecklist);assert.equal(saved.packet.private.sections.bookingChecklist.items[0].documents,null);assert.equal(saved.packet.private.sections.bookingChecklist.items[1].documents[0].status,'missing');
});
await run('successive public changes clean only orphan catalog provenance and never private history',async h=>{
 await h.store.commit(h.packet,{provenance:proof});for(let i=0;i<4;i++){const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.flights[0].route='Accepted route '+i+' → Sample airport'));await h.store.commit(packet,{provenance:proof});}
 assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_versions').get().n,5);assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM managed_catalog_versions').get().n,2);assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM managed_catalog_provenance').get().n,2);assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM managed_catalog_provenance p LEFT JOIN managed_catalog_versions v ON v.trip=p.trip AND v.version=p.version WHERE v.version IS NULL').get().n,0);
});
await run('existing and racing orphan catalog chunks are preserved and block inherited cleanup',async h=>{
 await h.store.commit(h.packet,{provenance:proof});const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.flights[0].route='Residue test → Sample airport'));
 for(const current of [false,true]){const ch=await h.catalog.load(trip),version=current?ch.version:crypto.randomUUID(),position=current?999:0;h.db.sqlite.prepare('INSERT INTO managed_catalog_chunks VALUES(?,?,?,?)').run(trip,version,position,'foreign sentinel');const before=snapshot(h.db);await assert.rejects(()=>h.store.commit(packet,{provenance:proof}),/booking_catalog_residue|catalog_unavailable/);assert.deepEqual(snapshot(h.db),before);h.db.sqlite.prepare('DELETE FROM managed_catalog_chunks WHERE trip=? AND version=? AND position=?').run(trip,version,position);}
 const before=snapshot(h.db),native=h.db.batch;h.db.batch=async statements=>{const ch=h.db.sqlite.prepare('SELECT version FROM managed_catalog_heads').get();h.db.sqlite.prepare('INSERT INTO managed_catalog_chunks VALUES(?,?,999,?)').run(trip,ch.version,'racing sentinel');return native(statements);};await assert.rejects(()=>h.store.commit(packet,{provenance:proof}),/booking_stale/);h.db.batch=native;assert.equal(h.db.sqlite.prepare('SELECT data FROM managed_catalog_chunks WHERE position=999').get().data,'racing sentinel');for(const t of ['booking_heads','booking_versions','managed_catalog_heads','managed_catalog_versions','managed_catalog_provenance'])assert.deepEqual(snapshot(h.db)[t],before[t]);
});
await run('initial empty-head preparation refuses existing or racing private residue without cleanup',async h=>{
 const version=crypto.randomUUID();h.db.sqlite.prepare('INSERT INTO booking_chunks VALUES(?,?,0,?)').run(trip,version,'private orphan');const before=snapshot(h.db);await assert.rejects(()=>h.store.commit(h.packet,{provenance:proof}),/booking_residue/);assert.deepEqual(snapshot(h.db),before);h.db.sqlite.exec('DELETE FROM booking_chunks');
 const native=h.db.batch;h.db.batch=async statements=>{h.db.sqlite.prepare('INSERT INTO booking_chunks VALUES(?,?,0,?)').run(trip,version,'racing private orphan');return native(statements);};await assert.rejects(()=>h.store.commit(h.packet,{provenance:proof}),/booking_stale/);h.db.batch=native;assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_heads').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT data FROM booking_chunks').get().data,'racing private orphan');
});
await run('active cold reads require neither Google nor writes and freeze returned runtime',async h=>{
 const saved=await h.store.commit(h.packet,{provenance:proof});await h.store.setMode(trip,be(saved),'active',{evidence:{}});const n=h.db.batches.length,oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('Google disabled');};try{for(let i=0;i<3;i++){const returned=await h.store.readPublic(trip,async()=>copy((await h.catalog.load(trip)).payload.runtime));assert.ok(Object.isFrozen(returned.runtime.sections.bookings));assert.ok(!Object.hasOwn(returned,'packet'));}}finally{globalThis.fetch=oldFetch;}assert.equal(h.db.batches.length,n);
});
await run('corruption/missing chunks fail closed and revisions never prune accepted private evidence',async h=>{
 await h.store.commit(h.packet,{provenance:proof});for(let i=0;i<3;i++){const packet=await h.prepare(rows=>edit(rows,'bookings',b=>b.hotel.paymentMethod='Private evidence '+i));await h.store.commit(packet,{provenance:proof});}assert.equal(h.db.sqlite.prepare('SELECT COUNT(*) n FROM booking_versions').get().n,4);
 h.db.sqlite.exec("UPDATE booking_chunks SET data='corrupt' WHERE version=(SELECT version FROM booking_heads) AND position=0");await assert.rejects(()=>h.store.load(trip),/booking_unavailable/);h.db.sqlite.exec('DELETE FROM booking_chunks WHERE version=(SELECT version FROM booking_heads)');await assert.rejects(()=>h.store.load(trip),/booking_unavailable/);
});
// Real archived/indexed Registry fixture for the actual later-unrelated-revision
// activation journey. All data are synthetic; no production packets are used.
async function laterRegistryRun(name,fn,mutateArchive=null){
 const db=createMockD1();for(const f of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+f,import.meta.url),'utf8'));
 try{
  const rf=require('./test-registry-owner-updates.cjs'),rs=require('../scripts/managed-registry-source.cjs'),updates=require('../scripts/registry-owner-updates.cjs'),archive=rf.fixture(),source=entity(tripRows(0)),pin=digest(source.manifest);
  for(const part of ['values','formulas']){const route=archive.registry[part].valueRanges.find(r=>r.range.includes("'Service routes'")).values[1];route[4]=pin;route[10]='Reviewed';}
  archive.participants.example.manifestDigest=pin;archive.participants.example.reviewedBasePin=pin;
  const parent=rs.prepareRegistrySnapshot(archive),owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:rs.verifyRegistrySnapshot});await owner.prepare(parent,{expectedRevision:null});await owner.transition({from:'prepared',to:'active',expectedRevision:0});
  const context={...ctx(source),registry:{trip,revision:1,digest:parent.source.digest},source:{...ctx(source).source,workbook:parent.projection.routes[0].workbook}},catalog=createManagedCatalogStore(db,{validateRuntime:verifyRuntime});let ch=await catalog.commit(trip,null,booking.prepare(source,context).public.managed);ch=await catalog.setMode(trip,ce(ch),'active');context.managed.current=minimal(ch);
  await createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true}).bind(trip,{catalogRevision:ch.revision,version:ch.version,runtimeChecksum:ch.runtimeChecksum,sourceRevision:ch.source.revision,sourceDigest:ch.source.digest,managedRevision:ch.managed.revision,managedDigest:ch.managed.digest,registryRevision:1,provenanceRevision:null},proof);
  const hooks={authorizeOwner:async()=>true,validateEvidence:async()=>true,validatePacket:(p,s,c)=>booking.verify(p,s,c),loadSource:async()=>({sourcePacket:source,context}),validateRuntime:verifyRuntime,validateActivation:async()=>true},store=createBookingRecords(db,hooks),packet=booking.prepare(source,context),saved=await store.commit(packet,{provenance:proof});
  const intent=rf.makeIntent(parent,{attempt:'synthetic-unrelated-new-trip',workbook:'synthetic_new_workbook',spec:{slug:'unrelated',code:'OTHER',name:'Other trip',nameZh:'其他旅行',start:'2027-01-01',end:'2027-01-03',timezone:'Asia/Singapore',flag:'',participants:['alex']},newUsers:[]});let next=updates.appendNewTripDraft(parent,intent,{verifiedAt:proof.checkedAt}).snapshot;if(mutateArchive){const changed=copy(archive);mutateArchive(changed);next=rs.prepareRegistrySnapshot(changed);}await owner.commit(next,{expectedRevision:1});
  await fn({db,store,hooks,saved,packet,parent,next,owner,catalog,archive,rs,source});passed++;
 }catch(e){e.message=name+': '+e.message;throw e;}finally{db.close();}
}
await laterRegistryRun('later unrelated Registry revision activates without altering private packets/results/provenance; retry and CAS remain exact',async h=>{
 for(const scope of ['expenses','quiz','votes-lunch','votes-dinner'])await createD1Store(h.db).commit(scope,trip,null,{v:1,resultsEpoch:3,resetEpoch:7,rows:[{id:'synthetic-retained-'+scope,value:1}]});
 const before=snapshot(h.db),saved=await h.store.setMode(trip,be(h.saved),'active',{evidence:{}}),after=snapshot(h.db);assert.equal(saved.mode,'active');assert.equal(saved.revision,1);assert.deepEqual(saved.packet,h.packet);
 for(const table of Object.keys(before).filter(t=>t!=='booking_heads'))assert.deepEqual(after[table],before[table],table);
 const n=h.db.batches.length;assert.equal((await h.store.setMode(trip,be(saved),'active',{evidence:{}})).revision,1);assert.equal(h.db.batches.length,n);await assert.rejects(h.store.setMode(trip,be(h.saved),'active',{evidence:{}}),/booking_stale/);assert.equal(h.db.batches.length,n);
 const paused=await h.store.setMode(trip,be(saved),'paused',{evidence:{}});assert.equal(paused.mode,'paused');assert.deepEqual(paused.packet,h.packet);
});
function changeTripDependency(archive,kind){
 if(kind==='route')for(const part of ['values','formulas'])archive.registry[part].valueRanges.find(r=>r.range.includes("'Service routes'")).values[1][4]='9'.repeat(64);
 if(kind==='route')archive.participants.example.manifestDigest=archive.participants.example.reviewedBasePin='9'.repeat(64);
 if(kind==='profile')for(const part of ['values','formulas'])archive.registry[part].valueRanges.find(r=>r.range.includes("'Users'")).values[1][1]='Changed profile';
 if(kind==='membership')archive.participants.example.rows[1][2]='planned';
 if(kind==='trip'){for(const part of ['values','formulas'])archive.registry[part].valueRanges.find(r=>r.range.includes("'Trips'")).values[1][1]='Changed trip';archive.registry.values.valueRanges.find(r=>r.range.includes("'Trip Registry'")).values[1][2]='Changed trip';}
}
for(const kind of ['route','profile','membership','trip'])await laterRegistryRun('later Registry '+kind+' change cannot be called unrelated',async h=>{
 // Original evidence remains retained; both snapshots are valid. Only the
 // target-trip dependency comparison may reject this related change.
 const before=snapshot(h.db),n=h.db.batches.length;await assert.rejects(h.store.setMode(trip,be(h.saved),'active',{evidence:{}}),/^Error: booking_activation_required$/);assert.equal(h.db.batches.length,n);assert.deepEqual(snapshot(h.db),before);
},archive=>changeTripDependency(archive,kind));
for(const sql of ["UPDATE registry_head SET revision=revision+1","UPDATE registry_records SET data_json='corrupt' WHERE kind='route'","UPDATE registry_memberships SET data_json='corrupt'",'UPDATE managed_catalog_heads SET revision=revision+1',"UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'",'UPDATE booking_heads SET revision=revision+1'])await laterRegistryRun('later-revision activation CAS rejects dependency change during await: '+sql,async h=>{
 const store=createBookingRecords(h.db,{...h.hooks,validateActivation:async()=>{h.db.sqlite.exec(sql);return true;}}),before=snapshot(h.db);await assert.rejects(store.setMode(trip,be(h.saved),'active',{evidence:{}}),/booking_stale/);assert.equal((await h.store.load(trip)).mode,'prepared');assert.deepEqual(snapshot(h.db).booking_chunks,before.booking_chunks);assert.deepEqual(snapshot(h.db).app_state_heads,before.app_state_heads);
});
await laterRegistryRun('later-revision mode refuses missing original evidence and paused/corrupt current Registry',async h=>{
 for(const sql of ["UPDATE registry_head SET mode='paused'",'DELETE FROM registry_archive_chunks WHERE snapshot_revision=0',"UPDATE registry_records SET data_json='corrupt' WHERE kind='user'"]){h.db.sqlite.exec('SAVEPOINT invalid');try{h.db.sqlite.exec(sql);const n=h.db.batches.length;await assert.rejects(h.store.setMode(trip,be(h.saved),'active',{evidence:{}}));assert.equal(h.db.batches.length,n);assert.equal((await h.store.load(trip)).mode,'prepared');}finally{h.db.sqlite.exec('ROLLBACK TO invalid');h.db.sqlite.exec('RELEASE invalid');}}
});
console.log('Booking records: '+passed+' native SQLite owner/source/CAS/atomic-provenance/rollback/preservation/read-race journeys passed; inactive, no remote IO or schema installation.');
