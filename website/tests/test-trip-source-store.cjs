'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const storeModule=require('../scripts/trip-source-store.cjs');
const {tripRows}=require('./fixtures/site.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs'),entity=require('../scripts/entity-sheet-source.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const copy=structuredClone,trip='example',op=n=>'source-operation-'+n;
function source(label='original',key=trip){
 const rows=tripRows(0);rows[1][9]+=' '+label;
 const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'];
 const stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,key)])),{manifest,tables}=reader.prepare(rows,key,stages);
 return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])}));
}
function payload(label='original',key=trip,extra={}){const packet=source(label,key);return storeModule.prepare(packet,{trip:key,provenance:{v:1,trip:key,capturedAt:'2026-12-10T14:00:00.000Z',sourceBinding:{workbook:'synthetic-workbook',manifestDigest:digest(packet.manifest)},evidenceDigest:digest('synthetic evidence'),reviewDigest:digest('synthetic review'),...extra},includePublicFlightDetails:true});}
const expected=s=>({revision:s.revision,digest:s.digest});
const count=(db,name)=>Number(db.sqlite.prepare('SELECT COUNT(*) AS n FROM '+name).get().n);
let passed=0;
(async()=>{
 const {createMockD1}=await import('./helpers/mock-d1.mjs');
 async function test(name,run){const db=createMockD1();db.sqlite.exec(storeModule.schema);try{await run(storeModule.createTripSourceStore(db),db);passed++;}catch(e){e.message=name+': '+e.message;throw e;}finally{db.close();}}
 await test('exact private source JSON/provenance and compiler/public parity roundtrip',async(s)=>{
  assert.equal(await s.load(trip),null);const p=payload(),before=copy(p),saved=await s.commit(trip,null,p,{operationId:op(1)});assert.equal(saved.revision,0);assert.equal(saved.replayed,false);assert.deepEqual(saved.payload,p);assert.deepEqual(p,before);const loaded=await s.load(trip);assert.deepEqual(loaded.payload,p);assert.equal(JSON.stringify(loaded.payload.packet),JSON.stringify(p.packet));assert.deepEqual(entity.compile(loaded.payload.packet),entity.compile(p.packet));assert.deepEqual(storeModule.projectPublic(loaded.payload,trip),entity.compile(p.packet).public);assert.equal(saved.digest,createHash('sha256').update(JSON.stringify(p)).digest('hex'));
 });
 await test('private evidence/source stay out of explicit public projection',async(s)=>{
  const p=payload('original',trip,{privateEvidence:{originalReference:'synthetic-secret-ref',notes:'never-public'}}),saved=await s.commit(trip,null,p,{operationId:op(1)}),publicData=storeModule.projectPublic(saved.payload,trip);assert.match(JSON.stringify(saved.payload),/synthetic-secret-ref/);assert.ok(!JSON.stringify(publicData).includes('synthetic-secret-ref'));assert.ok(!JSON.stringify(publicData).includes('private-metadata'));assert.ok(JSON.stringify(saved.payload.packet).includes('private-metadata'));assert.deepEqual(publicData,entity.compile(p.packet).public);
 });
 await test('public projection compiles the verified snapshot once and returns fresh mutable isolated data',async()=>{
  const p=payload(),before=copy(p),expected=entity.compile(p.packet).public,compile=entity.compile;let calls=0;
  entity.compile=function(...args){calls++;return compile.apply(this,args);};
  let projected;try{projected=storeModule.projectPublic(p,trip);assert.equal(calls,1,'Full payload verification and projection share their own fresh compilation');}finally{entity.compile=compile;}
  assert.deepEqual(projected,expected);assert.equal(digest(projected),p.digests.public);assert.deepEqual(p,before);
  projected.trips[trip].days[0].city='Caller-only change';assert.equal(Object.isFrozen(projected),false);assert.deepEqual(p,before);
  assert.deepEqual(storeModule.projectPublic(p,trip),expected,'A mutated prior output must not affect the next projection');
  p.packet.tables.Days[0][0]='mutated after first valid projection';assert.throws(()=>storeModule.projectPublic(p,trip),/trip_source_invalid/);
 });
 await test('projection retains full payload, provenance, privacy and exact asset-capability validation on every call',async()=>{
  for(const mutate of [p=>p.digest='0'.repeat(64),p=>p.digests.public='0'.repeat(64),p=>p.provenance.evidenceDigest='0'.repeat(64),p=>p.policy.includePublicFlightDetails=false,p=>p.extra=true]){const p=payload();mutate(p);assert.throws(()=>storeModule.projectPublic(p,trip));}
  const p=payload(),paths=Object.freeze(['/images/jp3/uji-osaka-banner.webp','/images/jp3/temple-1.webp','/images/jp3/kobe-1.webp','/images/jp3/kobe-2.webp']),capability={storedAssetPaths:paths};
  const projected=storeModule.projectPublic(p,trip,capability);assert.equal(digest(projected),p.digests.public);
  assert.throws(()=>storeModule.projectPublic(p,trip,{storedAssetPaths:Object.freeze([])}),/trip_source_invalid/);
  assert.throws(()=>storeModule.projectPublic(p,'another',capability),/trip_source_invalid/);
  const proof=p.provenance;proof.capturedAt='2026-12-11T14:00:00.000Z';assert.throws(()=>storeModule.projectPublic(p,trip,capability),/trip_source_invalid/);
 });
 await test('stale head/wrong expected digest never overwrite and original versions remain',async(s,db)=>{
  const a=await s.commit(trip,null,payload(),{operationId:op(1)});await assert.rejects(s.commit(trip,null,payload('new'),{operationId:op(2)}),/trip_source_stale/);await assert.rejects(s.commit(trip,{...expected(a),digest:'0'.repeat(64)},payload('new'),{operationId:op(2)}),/trip_source_stale/);const b=await s.commit(trip,expected(a),payload('new'),{operationId:op(2)});await assert.rejects(s.commit(trip,expected(a),payload('third'),{operationId:op(3)}),/trip_source_stale/);assert.equal((await s.load(trip)).version,b.version);assert.deepEqual((await s.loadVersion(trip,a.version)).payload,a.payload);assert.equal(count(db,'trip_source_versions'),2);
 });
 await test('explicit same operation retry is write-free and binds exact original request',async(s,db)=>{
  const p=payload(),a=await s.commit(trip,null,p,{operationId:op(1)}),n=db.batches.length,b=await s.commit(trip,null,p,{operationId:op(1)});assert.equal(b.replayed,true);assert.equal(b.version,a.version);assert.equal(db.batches.length,n);await assert.rejects(s.commit(trip,null,payload('changed'),{operationId:op(1)}),/idempotency_conflict/);await assert.rejects(s.commit(trip,expected(a),p,{operationId:op(1)}),/idempotency_conflict/);assert.equal(db.batches.length,n);
 });
 await test('lost ACK is unknown; exact retry reconciles committed version without POST/batch replay',async(s,db)=>{
  const p=payload();db.afterBatch=()=>{db.afterBatch=null;throw Error('lost ACK');};await assert.rejects(s.commit(trip,null,p,{operationId:op(1)}),/save_unknown/);assert.equal(db.batches.length,1);const saved=await s.load(trip);assert.ok(saved);const retry=await s.commit(trip,null,p,{operationId:op(1)});assert.equal(retry.version,saved.version);assert.equal(retry.replayed,true);assert.equal(db.batches.length,1);await assert.rejects(s.commit(trip,null,p,{operationId:op(2)}),/stale/);
 });
 await test('historical retry returns original version without rewinding current head',async(s,db)=>{
  const a=await s.commit(trip,null,payload(),{operationId:op(1)}),b=await s.commit(trip,expected(a),payload('new'),{operationId:op(2)}),n=db.batches.length,retry=await s.commit(trip,null,a.payload,{operationId:op(1)});assert.equal(retry.version,a.version);assert.equal((await s.load(trip)).version,b.version);assert.equal(db.batches.length,n);
 });
 await test('all versions retained across repeated source updates, no pruning/history deletion',async(s,db)=>{
  let h=null;const saved=[];for(let i=0;i<4;i++){h=await s.commit(trip,h?expected(h):null,payload('version '+i),{operationId:op(i)});saved.push(h);}assert.equal(count(db,'trip_source_versions'),4);for(const a of saved)assert.deepEqual((await s.loadVersion(trip,a.version)).payload,a.payload);assert.ok(db.batches.flat().every(x=>!/^DELETE/.test(x.sql)||x.sql.startsWith('DELETE FROM trip_source_guards')));
 });
 await test('each failed batch stage atomically rolls back head/chunks/versions',async(s,db)=>{
  const a=await s.commit(trip,null,payload(),{operationId:op(1)}),p=payload('new'),length=db.batches[0].length;
  for(let i=0;i<length;i++){db.failAt=i;await assert.rejects(s.commit(trip,expected(a),p,{operationId:op(2)}),/save_unknown/);db.failAt=null;const {replayed,...stored}=a;assert.deepEqual(await s.load(trip),stored);assert.equal(count(db,'trip_source_versions'),1);assert.equal(count(db,'trip_source_guards'),0);}
 });
 await test('two concurrent distinct operations have exactly one CAS winner',async(s)=>{
  const a=await s.commit(trip,null,payload(),{operationId:op(1)}),results=await Promise.allSettled([s.commit(trip,expected(a),payload('one'),{operationId:op(2)}),s.commit(trip,expected(a),payload('two'),{operationId:op(3)})]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.message,'trip_source_stale');assert.equal((await s.load(trip)).revision,1);
 });
 await test('first creation races cannot overwrite, same operation retry reconciles',async(s)=>{
  const p=payload(),r=await Promise.allSettled([s.commit(trip,null,p,{operationId:op(1)}),s.commit(trip,null,p,{operationId:op(1)})]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal((await s.commit(trip,null,p,{operationId:op(1)})).replayed,true);
 });
 await test('UTF8 bounded chunking preserves original nonBMP/source/evidence bytes',async(s,db)=>{
  const p=payload('original',trip,{largeEvidence:'食😀'.repeat(25000)});await s.commit(trip,null,p,{operationId:op(1)});assert.deepEqual((await s.load(trip)).payload,p);assert.ok(count(db,'trip_source_chunks')>2);for(const row of db.sqlite.prepare('SELECT data FROM trip_source_chunks').all()){assert.ok(Buffer.byteLength(row.data)<=65536);assert.ok(!row.data.includes('\uFFFD'));}for(const b of db.batches)for(const statement of b)assert.ok(statement.values.length<=100);
 });
 await test('invalid JSON never calls accessors/serializers or performs writes',async(s,db)=>{
  let invoked=false;for(const mutate of [p=>p.bad=undefined,p=>p.bad=Infinity,p=>p.bad=-0,p=>p.bad=new Date(),p=>p.bad=1n,p=>p.bad=p,p=>p.bad=Array(2),p=>Object.defineProperty(p,'bad',{enumerable:true,get(){invoked=true;return 1;}}),p=>Object.defineProperty(p,'toJSON',{value(){invoked=true;return {};}}),p=>p.bad=JSON.parse('{"__proto__":{}}')]){const p=payload();mutate(p);await assert.rejects(s.commit(trip,null,p,{operationId:op(1)}));}assert.equal(invoked,false);assert.equal(db.batches.length,0);
 });
 await test('balanced sparse plus extended arrays reject before serialization in prepare and commit',async(s,db)=>{
  for(const make of [()=>{const a=[];a.length=1;a.extra='must-not-disappear';return a;},()=>{const a=['kept'];a.length=2;a.extra='must-not-disappear';return a;},()=>{const a=['kept'];delete a[0];a['01']='must-not-disappear';return a;}]){
   const packet=source(),proof={v:1,trip,capturedAt:'2026-12-10T14:00:00.000Z',sourceBinding:{workbook:'synthetic-workbook',manifestDigest:digest(packet.manifest)},evidenceDigest:digest('evidence'),reviewDigest:digest('review'),extra:make()};
   assert.throws(()=>storeModule.prepare(packet,{trip,provenance:proof,includePublicFlightDetails:true}),/trip_source_invalid/);
   const p=payload();p.provenance.extra=make();await assert.rejects(s.commit(trip,null,p,{operationId:op(1)}),/trip_source_invalid/);
  }assert.equal(db.queries.length,0);assert.equal(db.batches.length,0);
 });
 await test('wrongtrip/header/table/manifest/provenance/schema/digest alterations reject prewrite',async(s,db)=>{
  for(const mutate of [p=>p.trip='other',p=>p.packet.manifest.trip='other',p=>p.packet.tables.Days[0][0]='unknown',p=>p.packet.manifest.sourceRevision='0'.repeat(64),p=>p.provenance.trip='other',p=>p.provenance.sourceBinding.manifestDigest='0'.repeat(64),p=>p.provenance.evidenceDigest='bad',p=>p.policy.includePublicFlightDetails=false,p=>p.digests.public='0'.repeat(64),p=>p.digest='0'.repeat(64),p=>p.extra=true]){const p=payload();mutate(p);await assert.rejects(s.commit(trip,null,p,{operationId:op(1)}));}assert.equal(db.batches.length,0);
 });
 await test('invalid selectors/expected head/operation ID refuse all database access',async(s,db)=>{
  const p=payload();for(const key of ['','Example','../example',"x' OR 1=1",'constructor'])await assert.rejects(s.load(key));for(const e of [undefined,{},1,{revision:-1,digest:'0'.repeat(64)},{revision:0,digest:'bad'},{revision:0,digest:'0'.repeat(64),extra:true}])await assert.rejects(s.commit(trip,e,p,{operationId:op(1)}));for(const id of ['',null,'bad id','x'.repeat(129)])await assert.rejects(s.commit(trip,null,p,{operationId:id}));assert.equal(db.queries.length,0);assert.equal(db.batches.length,0);
 });
 await test('payload and request frozen before first async read',async(s,db)=>{
  const p=payload(),before=copy(p),options={operationId:op(1)};let once=true;db.beforeRead=()=>{if(once){once=false;p.packet.tables.Days[1][0]='mutated';options.operationId=op(2);}};const saved=await s.commit(trip,null,p,options);assert.deepEqual(saved.payload,before);assert.equal(saved.operationId,op(1));
 });
 await test('corrupt bytes, missing chunks/version and inconsistent head fail closed',async(s,db)=>{
  const a=await s.commit(trip,null,payload(),{operationId:op(1)});db.sqlite.prepare('UPDATE trip_source_chunks SET data=? WHERE position=0').run('corrupt');await assert.rejects(s.load(trip),/unavailable/);db.sqlite.exec('DELETE FROM trip_source_chunks');await assert.rejects(s.load(trip),/unavailable/);db.sqlite.prepare('UPDATE trip_source_heads SET version=?').run('11111111-1111-4111-8111-111111111111');await assert.rejects(s.load(trip),/unavailable/);assert.ok(a.version);
 });
 await test('head checksum/revision and stored operation request corruption fail closed',async(s,db)=>{
  const a=await s.commit(trip,null,payload(),{operationId:op(1)});db.sqlite.prepare('UPDATE trip_source_heads SET digest=?').run('0'.repeat(64));await assert.rejects(s.load(trip),/unavailable/);db.sqlite.prepare('UPDATE trip_source_heads SET digest=?,revision=?').run(a.digest,99);await assert.rejects(s.load(trip),/unavailable/);db.sqlite.prepare('UPDATE trip_source_heads SET revision=?').run(a.revision);db.sqlite.prepare('UPDATE trip_source_versions SET expected_json=?').run('{}');await assert.rejects(s.load(trip),/unavailable/);await assert.rejects(s.commit(trip,null,a.payload,{operationId:op(1)}),/unavailable/);
 });
 await test('unsafe expected/options accessors are rejected without invocation',async(s,db)=>{
  let invoked=false;const e={revision:0};Object.defineProperty(e,'digest',{enumerable:true,get(){invoked=true;return '0'.repeat(64);}});await assert.rejects(s.commit(trip,e,payload(),{operationId:op(1)}));const options={};Object.defineProperty(options,'operationId',{enumerable:true,get(){invoked=true;return op(1);}});await assert.rejects(s.commit(trip,null,payload(),options));assert.equal(invoked,false);assert.equal(db.queries.length,0);assert.equal(db.batches.length,0);
 });
 await test('false success receipt remains unknown and explicit retry reconciles',async(s,db)=>{
  const p=payload(),batch=db.batch;db.batch=async statements=>{const r=await batch(statements);r[1].success=false;return r;};await assert.rejects(s.commit(trip,null,p,{operationId:op(1)}),/save_unknown/);assert.equal((await s.commit(trip,null,p,{operationId:op(1)})).replayed,true);assert.equal(db.batches.length,1);
 });
 await test('trip isolation, no public/result/Registry/catalog writes or automatic activation',async(s,db)=>{
  db.sqlite.exec("INSERT INTO app_state_heads VALUES ('quiz','example',2,'untouched','"+'a'.repeat(64)+"',1,1)");const rows=db.sqlite.prepare('SELECT * FROM app_state_heads').all();for(const key of [trip,'another'])await s.commit(key,null,payload('original',key),{operationId:op(1)});assert.deepEqual(db.sqlite.prepare('SELECT * FROM app_state_heads').all(),rows);assert.ok(db.batches.flat().every(x=>!/(app_state|app_sync|registry_|managed_catalog|booking_)/.test(x.sql)));assert.equal((await s.load('another')).trip,'another');assert.equal((await s.load(trip)).trip,trip);
 });
 await test('reads and exact replay are network-free and write-free; oversize refuses early',async(s,db)=>{
  const p=payload();await s.commit(trip,null,p,{operationId:op(1)});const n=db.batches.length,old=globalThis.fetch;globalThis.fetch=()=>{throw Error('network forbidden');};try{await s.load(trip);await s.commit(trip,null,p,{operationId:op(1)});}finally{globalThis.fetch=old;}assert.equal(db.batches.length,n);await assert.rejects(s.commit(trip,null,{large:'x'.repeat(storeModule.MAX_BYTES)},{operationId:op(2)}),/limit/);assert.equal(db.batches.length,n);
 });
 // Compose the actual managed catalog implementation with native source plans.
 const {createManagedCatalogStore}=await import('../worker/managed-catalog.mjs');
 const {prepareManagedPayload,verifyManagedRuntime}=require('../scripts/managed-catalog-source.cjs');
 const catExpected=h=>h?{revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision}:null;
 async function composition(s,db,p=payload(),wanted=null,current=null,id=op(1)){
  db.sqlite.exec(require('node:fs').readFileSync(require('node:path').join(__dirname,'../worker/migrations/0003_managed_catalog.sql'),'utf8'));
  db.sqlite.exec('CREATE TABLE IF NOT EXISTS synthetic_source_catalog_binding(source_version TEXT PRIMARY KEY,catalog_version TEXT NOT NULL,public_digest TEXT NOT NULL,provenance_digest TEXT NOT NULL)');
  const plan=await s.prepareCommit(trip,wanted,p,{operationId:id});assert.equal(plan.replayed,false);
  const model=prepareManagedPayload(JSON.parse(JSON.stringify(storeModule.projectPublic(p,trip).trips[trip])),{trip,current,includePublicFlightDetails:true});
  let called=false;
  const catalog=createManagedCatalogStore(db,{validateRuntime:(r,c)=>verifyManagedRuntime(r,c,{includePublicFlightDetails:true}),transactionCompanion:async({next})=>{
   called=true;assert.equal(next.trip,plan.next.trip);assert.deepEqual(next.payload.runtime,model.runtime);
   return {before:[...plan.before,db.prepare('INSERT INTO synthetic_source_catalog_binding VALUES (?,?,?,?)').bind(plan.next.version,next.version,plan.next.payload.digests.public,plan.next.payload.digests.provenance)],after:[...plan.after]};
  }});
  return {plan,catalog,model,run:()=>catalog.commit(trip,catExpected(current),model),called:()=>called};
 }
 await test('preparation freezes source metadata and performs no batch or activation',async(s,db)=>{
  const p=payload(),plan=await s.prepareCommit(trip,null,p,{operationId:op(1)});assert.equal(db.batches.length,0);assert.equal(await s.load(trip),null);assert.ok(Object.isFrozen(plan)&&Object.isFrozen(plan.next.payload.provenance));p.provenance.capturedAt='changed';assert.equal(plan.next.payload.provenance.capturedAt,'2026-12-10T14:00:00.000Z');await assert.rejects(plan.readback(),/save_unknown/);
 });
 await test('source provenance and public catalog save in exactly one native guarded batch',async(s,db)=>{
  const c=await composition(s,db),saved=await c.run(),source=await c.plan.readback();assert.equal(c.called(),true);assert.equal(db.batches.length,1);assert.equal(source.version,c.plan.next.version);assert.deepEqual(saved.payload.runtime,JSON.parse(JSON.stringify(storeModule.projectPublic(source.payload,trip).trips[trip])));const binding=db.sqlite.prepare('SELECT * FROM synthetic_source_catalog_binding').get();assert.equal(binding.source_version,source.version);assert.equal(binding.catalog_version,saved.version);assert.equal(binding.provenance_digest,source.payload.digests.provenance);assert.equal(saved.mode,'prepared');assert.equal(count(db,'trip_source_guards'),0);assert.equal(count(db,'managed_catalog_guards'),0);
 });
 await test('every composed stage failure rolls back private/public heads provenance and chunks',async(s,db)=>{
  const first=await composition(s,db),cat=await first.run(),source=await first.plan.readback();const probe=await composition(s,db,payload('new'),expected(source),cat,op(2));const n=db.batches[0].length;
  for(let i=0;i<n;i++){db.failAt=i;await assert.rejects(probe.run());db.failAt=null;assert.equal((await s.load(trip)).version,source.version);assert.equal((await probe.catalog.load(trip)).version,cat.version);assert.equal(count(db,'trip_source_versions'),1);assert.equal(count(db,'managed_catalog_versions'),1);assert.equal(count(db,'synthetic_source_catalog_binding'),1);assert.equal(count(db,'trip_source_guards'),0);assert.equal(count(db,'managed_catalog_guards'),0);}
 });
 await test('source race after preparation rolls back owning catalog transaction',async(s,db)=>{
  const c=await composition(s,db);const winner=await s.commit(trip,null,payload('winner'),{operationId:op(2)});await assert.rejects(c.run(),/trip_source_cas/);assert.equal((await s.load(trip)).version,winner.version);assert.equal(await c.catalog.load(trip),null);assert.equal(count(db,'synthetic_source_catalog_binding'),0);
 });
 await test('catalog race rolls back source companion transaction',async(s,db)=>{
  const a=await composition(s,db),b=await composition(s,db,payload('other'),null,null,op(2));const winner=await a.run();await assert.rejects(b.run(),/stale/);assert.equal((await s.load(trip)).version,a.plan.next.version);assert.equal((await b.catalog.load(trip)).version,winner.version);assert.equal(count(db,'trip_source_versions'),1);
 });
 await test('composed lost ACK reconciles immutable source catalog and binding with reads only',async(s,db)=>{
  const c=await composition(s,db);db.afterBatch=()=>{db.afterBatch=null;throw Error('lost ACK');};await assert.rejects(c.run(),/lost ACK/);const n=db.batches.length,source=await c.plan.readback(),cat=await c.catalog.load(trip),replay=await s.prepareCommit(trip,null,payload(),{operationId:op(1)});assert.equal(replay.replayed,true);assert.equal(replay.saved.version,source.version);assert.equal(replay.before.length+replay.after.length,0);assert.equal(db.sqlite.prepare('SELECT catalog_version FROM synthetic_source_catalog_binding WHERE source_version=?').get(source.version).catalog_version,cat.version);assert.equal(db.batches.length,n);
 });
 await test('public no-op never executes companion; private-only source change needs owner path',async(s,db)=>{
  const a=await composition(s,db),cat=await a.run(),source=await a.plan.readback(),p=payload('original',trip,{extraEvidence:'new private evidence'}),b=await composition(s,db,p,expected(source),cat,op(2)),n=db.batches.length;assert.equal((await b.run()).version,cat.version);assert.equal(b.called(),false);assert.equal(db.batches.length,n);assert.equal((await s.load(trip)).version,source.version);await assert.rejects(b.plan.readback(),/save_unknown/);
 });
 await test('trusted asset capability preserves exact payload through every private store boundary without filesystem',async(_s,db)=>{
  const p=payload(),paths=Object.freeze(['/images/jp3/uji-osaka-banner.webp','/images/jp3/temple-1.webp','/images/jp3/kobe-1.webp','/images/jp3/kobe-2.webp']),capability={storedAssetPaths:paths},fs=require('node:fs'),exists=fs.existsSync;
  fs.existsSync=()=>{throw Error('filesystem forbidden');};try{
   assert.deepEqual(storeModule.prepare(p.packet,{trip,provenance:p.provenance,includePublicFlightDetails:true},capability),p);assert.deepEqual(storeModule.verify(p,trip,capability),p);
   const projected=storeModule.projectPublic(p,trip,capability);assert.ok(projected.trips[trip]);const s=storeModule.createTripSourceStore(db,capability),saved=await s.commit(trip,null,p,{operationId:op(1)});assert.deepEqual((await s.load(trip)).payload,p);assert.deepEqual((await s.loadVersion(trip,saved.version)).payload,p);assert.equal((await s.prepareCommit(trip,null,p,{operationId:op(1)})).saved.version,saved.version);
   assert.throws(()=>storeModule.projectPublic(p,trip,{storedAssetPaths:Object.freeze([])}),/trip_source_invalid/);assert.throws(()=>storeModule.prepare(p.packet,{trip,provenance:p.provenance,includePublicFlightDetails:true}),/trip_source_invalid/);
  }finally{fs.existsSync=exists;}
 });
 await test('malformed mutable duplicate or incomplete asset capabilities reject before database writes',async(_s,db)=>{
  for(const storedAssetPaths of [[],Object.freeze(['/images/jp3/temple-1.webp','/images/jp3/temple-1.webp']),Object.freeze(['../private.webp']),Object.freeze([null])])assert.throws(()=>storeModule.createTripSourceStore(db,{storedAssetPaths}));
  const s=storeModule.createTripSourceStore(db,{storedAssetPaths:Object.freeze([])});await assert.rejects(s.commit(trip,null,payload(),{operationId:op(1)}),/trip_source_invalid/);assert.equal(db.batches.length,0);
 });
 console.log(JSON.stringify({suite:'trip-source-store',passed,syntheticOnly:true,inactive:true,network:false,remoteWrites:false}));
})().catch(e=>{console.error(e);process.exitCode=1;});
