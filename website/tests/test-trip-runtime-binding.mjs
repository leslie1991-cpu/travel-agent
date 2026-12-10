import assert from 'node:assert/strict';
import fs from 'node:fs';
import source from '../scripts/trip-source-store.cjs';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createTripRuntimeBinding,tripRuntimeBindingSchema} from '../worker/trip-runtime-binding.mjs';
const h=n=>String(n).repeat(64),id=n=>`${n}0000000-0000-4000-8000-000000000000`;
const proof={feedRevision:h(8),checkedAt:'2026-12-10T15:00:00.000Z',changedAt:'2026-12-10T14:00:00.000Z'};
const s={trip:'example',revision:0,version:id(1),digest:h(1),payload:{digests:{public:h(2)}}};
const c={trip:'example',revision:1,version:id(2),checksum:h(3),runtimeChecksum:h(4)};
function setup(){
 const db=createMockD1();db.sqlite.exec(source.schema);db.sqlite.exec(fs.readFileSync(new URL('../worker/migrations/0003_managed_catalog.sql',import.meta.url),'utf8'));db.sqlite.exec(tripRuntimeBindingSchema);
 db.sqlite.prepare('INSERT INTO trip_source_heads VALUES(?,?,?,?)').run(s.trip,s.revision,s.version,s.digest);
 db.sqlite.prepare('INSERT INTO trip_source_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(s.trip,s.version,0,'synthetic-operation',h(9),'null',s.digest,h(9),h(7),h(2),1,1);
 db.sqlite.prepare('INSERT INTO managed_catalog_heads VALUES(?,?,?,?)').run(c.trip,'active',c.revision,c.version);
 db.sqlite.prepare('INSERT INTO managed_catalog_versions VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(c.trip,c.version,0,3,4,h(5),h(6),c.checksum,c.runtimeChecksum,1,1);
 return {db,binding:createTripRuntimeBinding(db)};
}
let passed=0;
async function test(name,fn){const x=setup();try{await fn(x);passed++;}catch(e){e.message=name+': '+e.message;throw e;}finally{x.db.close();}}
await test('bound single statement snapshot distinguishes source from catalog digests',async({db,binding})=>{
 await db.batch(binding.plan(s,c,proof));const before=db.queries.length,value=await binding.readBindingSnapshot('example');assert.equal(db.queries.length-before,1);
 assert.equal(value.source.digest,h(1));assert.equal(value.source.publicDigest,h(2));assert.deepEqual(value.catalog.source,{revision:3,digest:h(5)});assert.equal(value.catalog.runtimeChecksum,h(4));assert.deepEqual(value.provenance,proof);
});
await test('missing binding returns null without treating existing heads as authority',async({binding})=>assert.equal(await binding.readBindingSnapshot('example'),null));
await test('wrong source or catalog head aborts entire native transaction',async({db,binding})=>{
 for(const [a,b] of [[{...s,revision:1},c],[s,{...c,revision:2}],[{...s,digest:h(9)},c],[s,{...c,runtimeChecksum:h(9)}]]){
  await assert.rejects(db.batch(binding.plan(a,b,proof)),/trip_runtime_cas/);assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM trip_runtime_bindings').get().n,0);assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM trip_runtime_guards').get().n,0);
 }
});
await test('every failed binding stage rolls back prior owner statements and binding',async({db,binding})=>{
 const marker=db.prepare('UPDATE trip_source_heads SET revision=0 WHERE trip=?').bind('example');
 for(let i=0;i<4;i++){db.failAt=i;await assert.rejects(db.batch([marker,...binding.plan(s,c,proof)]));db.failAt=null;assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM trip_runtime_bindings').get().n,0);}
});
await test('changed head cannot yield previously bound valid runtime',async({db,binding})=>{
 await db.batch(binding.plan(s,c,proof));db.sqlite.prepare('UPDATE managed_catalog_heads SET revision=revision+1').run();await assert.rejects(binding.readBindingSnapshot('example'),/binding_invalid/);
});
await test('source corruption or missing immutable version fails closed',async({db,binding})=>{
 await db.batch(binding.plan(s,c,proof));db.sqlite.prepare('DELETE FROM trip_source_versions').run();await assert.rejects(binding.readBindingSnapshot('example'),/binding_invalid/);
});
await test('lost ACK does not erase committed binding and GET reconciles',async({db,binding})=>{
 db.afterBatch=()=>{db.afterBatch=null;throw Error('lost ACK');};await assert.rejects(db.batch(binding.plan(s,c,proof)),/lost ACK/);const b=await binding.readBindingSnapshot('example');assert.equal(b.catalog.version,c.version);assert.equal(db.batches.length,1);
});
await test('malformed selector/provenance rejected before native writes',async({db,binding})=>{
 await assert.rejects(binding.readBindingSnapshot('../example'));assert.throws(()=>binding.plan(s,c,{...proof,privateReceipt:'secret'}));assert.throws(()=>binding.plan(s,c,{...proof,changedAt:'bad'}));assert.equal(db.batches.length,0);
});
console.log(`${passed} trip-runtime binding journeys passed`);
