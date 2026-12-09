import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createManagedCatalogStore,managedCatalogDigest,MAX_MANAGED_CATALOG_BYTES} from '../worker/managed-catalog.mjs';
const require=createRequire(import.meta.url),{extractManagedContent:extract,overlayManagedContent:overlay}=require('../scripts/managed-content.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{tripRows}=require('./fixtures/site.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),trip='example';
function model(){const result=clone(importTrip(tripRows(0),trip));result.sections.overview.participants=[{id:'alex',name:['Alex','小亚']}];result.sections.overview.quiz={id:'main-quiz',title:['Quiz','问答'],resultsEpoch:2,questions:Array.from({length:10},(_,i)=>({id:'question-'+i,prompt:['Question '+i,'问题 '+i],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']],answer:i%4}))};return result;}
function payload(runtime=model(),{sourceRevision=0,managedRevision=0,key=trip}={}){const {source,bundle}=extract(runtime,{trip:key});assert.deepEqual(overlay(source,bundle,{trip:key}),runtime);return {v:1,trip:key,source:{revision:sourceRevision,digest:bundle.sourceDigest},managed:{revision:managedRevision,digest:bundle.manifestDigest},bundle,runtime};}
// Real extractor/overlay semantic verifier for these synthetic fixtures. The
// integrated owner must inject its complete schema/privacy/identity verifier.
async function verify(runtime,{trip,bundle,source}){assert.ok(Array.isArray(runtime.days)&&runtime.sections&&runtime.images&&runtime.schedules);const prepared=extract(runtime,{trip});assert.equal(prepared.bundle.sourceDigest,source.digest);assert.deepEqual(prepared.bundle,bundle);assert.deepEqual(overlay(prepared.source,bundle,{trip}),runtime);assert.equal(runtime.sections.overview.quiz.resultsEpoch,2);}
const expected=value=>({revision:value.revision,sourceRevision:value.source.revision,managedRevision:value.managed.revision});
const count=(db,table)=>Number(db.sqlite.prepare('SELECT COUNT(*) AS n FROM '+table).get().n);
let passed=0;
async function test(name,run){const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0003_managed_catalog.sql',import.meta.url),'utf8'));try{await run(createManagedCatalogStore(db,{validateRuntime:verify}),db);passed++;}catch(error){error.message=name+': '+error.message;throw error;}finally{db.close();}}
await test('extractor roundtrip, digests, prepared and active internal runtime',async(store,db)=>{
 assert.equal(await store.load(trip),null);assert.equal(await store.readRuntime(trip),null);
 const input=payload(),before=clone(input),saved=await store.commit(trip,null,input);assert.deepEqual(input,before);assert.equal(saved.mode,'prepared');assert.equal(await store.readRuntime(trip),null);assert.equal(saved.source.digest,await managedCatalogDigest(extract(input.runtime,{trip}).source));assert.notEqual(saved.source.digest,await managedCatalogDigest(input.runtime));
 const active=await store.setMode(trip,expected(saved),'active');assert.deepEqual((await store.readRuntime(trip)).payload,input);assert.equal(active.revision,1);assert.equal(active.version,saved.version);assert.equal(active.runtimeChecksum,await managedCatalogDigest(input.runtime));assert.equal(count(db,'managed_catalog_versions'),1);
});
await test('required injected verifier runs on commit, activation and every active read',async(_,db)=>{
 assert.throws(()=>createManagedCatalogStore(db),/^Error: invalid$/);let calls=0,blocked=false;const store=createManagedCatalogStore(db,{validateRuntime:async(...args)=>{calls++;if(blocked)throw Error('reject');return verify(...args);}});
 const saved=await store.commit(trip,null,payload());assert.equal(calls,1);await store.readRuntime(trip);assert.equal(calls,1);const active=await store.setMode(trip,expected(saved),'active');assert.equal(calls,2);await store.readRuntime(trip);assert.equal(calls,3);blocked=true;await assert.rejects(()=>store.readRuntime(trip),/^Error: catalog_unavailable$/);assert.equal((await store.load(trip)).revision,active.revision);
 const bad=createManagedCatalogStore(db,{validateRuntime:()=>false});await assert.rejects(()=>bad.commit('other',null,payload(model(),{key:'other'})),/^Error: invalid$/);
});
await test('paused is an explicit fail-closed boundary and does not fall back',async(store)=>{
 const saved=await store.commit(trip,null,payload()),active=await store.setMode(trip,expected(saved),'active'),paused=await store.setMode(trip,expected(active),'paused');await assert.rejects(()=>store.readRuntime(trip),/^Error: catalog_paused$/);await assert.rejects(()=>store.setMode(trip,expected(paused),'prepared'),/^Error: invalid$/);assert.deepEqual((await store.setMode(trip,expected(paused),'active')).payload,saved.payload);
});
await test('no network dependency or write during cold/warm active reads',async(store,db)=>{
 const saved=await store.commit(trip,null,payload());await store.setMode(trip,expected(saved),'active');const batches=db.batches.length,fetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('Google unreachable');};try{for(let i=0;i<3;i++)assert.equal((await store.readRuntime(trip)).payload.runtime.sections.overview.quiz.resultsEpoch,2);}finally{globalThis.fetch=fetch;}assert.equal(db.batches.length,batches);assert.ok(db.queries.slice(-3).every(q=>q.sql.startsWith('SELECT ')));
});
await test('identical canonical payload and same mode issue no writes',async(store,db)=>{
 const saved=await store.commit(trip,null,payload()),batches=db.batches.length;assert.deepEqual(await store.commit(trip,expected(saved),clone(saved.payload)),saved);const fresh=clone(saved.payload);fresh.source.revision++;fresh.managed.revision++;assert.deepEqual(await store.commit(trip,expected(saved),fresh),saved);assert.deepEqual(await store.setMode(trip,expected(saved),'prepared'),saved);assert.equal(db.batches.length,batches);assert.equal(count(db,'managed_catalog_versions'),1);
});
await test('component revisions guard source/managed changes and stale writers',async(store,db)=>{
 const saved=await store.commit(trip,null,payload()),changed=model();changed.sections.overview.quiz.title=['New quiz','新问答'];const newer=payload(changed,{managedRevision:1});
 await assert.rejects(()=>store.commit(trip,null,newer),/^Error: stale$/);await assert.rejects(()=>store.commit(trip,expected(saved),payload(changed)),/^Error: managed_conflict$/);
 const accepted=await store.commit(trip,expected(saved),newer);await assert.rejects(()=>store.commit(trip,expected(saved),newer),/^Error: stale$/);await assert.rejects(()=>store.commit(trip,expected(accepted),payload()),/^Error: stale$/);
 const sourceChanged=clone(changed);sourceChanged.days[0].title+=' updated';await assert.rejects(()=>store.commit(trip,expected(accepted),payload(sourceChanged,{managedRevision:2})),/^Error: source_conflict$/);
 const next=await store.commit(trip,expected(accepted),payload(sourceChanged,{sourceRevision:1,managedRevision:2}));assert.equal(next.revision,2);assert.equal(count(db,'managed_catalog_guards'),0);
});
await test('same revision cannot replace runtime-only source projection',async(store)=>{
 const saved=await store.commit(trip,null,payload()),changed=clone(saved.payload);changed.runtime.sections.overview.participants[0].name[0]+=' updated';
 // Updating participants changes retained source digest; re-extract faithfully.
 const candidate=payload(changed.runtime,{managedRevision:1});await assert.rejects(()=>store.commit(trip,expected(saved),candidate),/^Error: source_conflict$/);
});
await test('all failed transactional stages preserve exact current and retained versions',async(store,db)=>{
 const saved=await store.commit(trip,null,payload()),changed=model();changed.sections.overview.quiz.title=['Next','下一'];const next=payload(changed,{managedRevision:1});
 const batchLength=7;for(let i=0;i<batchLength;i++){db.failAt=i;await assert.rejects(()=>store.commit(trip,expected(saved),next),/Injected D1/);db.failAt=null;assert.deepEqual(await store.load(trip),saved);assert.equal(count(db,'managed_catalog_versions'),1);assert.equal(count(db,'managed_catalog_guards'),0);}
});
await test('concurrent writers and activations have exactly one CAS winner',async(store)=>{
 const saved=await store.commit(trip,null,payload()),a=model(),b=model();a.sections.overview.quiz.title=['A','甲'];b.sections.overview.quiz.title=['B','乙'];const results=await Promise.allSettled([store.commit(trip,expected(saved),payload(a,{managedRevision:1})),store.commit(trip,expected(saved),payload(b,{managedRevision:1}))]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.message,'stale');const current=await store.load(trip);const modes=await Promise.allSettled([store.setMode(trip,expected(current),'active'),store.setMode(trip,expected(current),'paused')]);assert.equal(modes.filter(r=>r.status==='fulfilled').length,1);
});
await test('only current and previous distinct payload survive; modes add no duplicate',async(store,db)=>{
 let previous,current=await store.commit(trip,null,payload());for(let i=1;i<=4;i++){const changed=model();changed.sections.overview.quiz.title=['Quiz '+i,'问答 '+i];previous=current;current=await store.commit(trip,expected(current),payload(changed,{managedRevision:i}));current=await store.setMode(trip,expected(current),i%2?'active':'paused');assert.equal(count(db,'managed_catalog_versions'),2);assert.deepEqual(db.sqlite.prepare('SELECT version FROM managed_catalog_versions ORDER BY version').all().map(r=>r.version),[previous.version,current.version].sort());}const old=db.sqlite.prepare('SELECT data FROM managed_catalog_chunks WHERE trip=? AND version=? ORDER BY position').all(trip,previous.version).map(r=>r.data).join('');assert.deepEqual(JSON.parse(old),previous.payload);
});
await test('UTF8 chunk boundaries, D1 row and parameter bounds with large actual bundle',async(store,db)=>{
 const large=model();large.sections.overview.quiz.title=['食😀'.repeat(160000),'问答'];const input=payload(large),saved=await store.commit(trip,null,input);assert.deepEqual((await store.load(trip)).payload,input);assert.equal(saved.runtimeChecksum,await managedCatalogDigest(large));assert.ok(count(db,'managed_catalog_chunks')>2);for(const row of db.sqlite.prepare('SELECT data FROM managed_catalog_chunks').all()){assert.ok(Buffer.byteLength(row.data)<=65536);assert.ok(!row.data.includes('\uFFFD'));}for(const batch of db.batches)for(const s of batch){assert.ok(s.values.length<=100);assert.ok(Buffer.byteLength(s.sql)<100000);}assert.ok(count(db,'managed_catalog_versions')<=2);
});
await test('bounded size rejects before batch and rejects unsafe JSON',async(store,db)=>{
 const input=payload();input.runtime.tooLarge='x'.repeat(MAX_MANAGED_CATALOG_BYTES);await assert.rejects(()=>store.commit(trip,null,input),/^Error: limit$/);
 for(const mutate of [v=>v.runtime.bad=undefined,v=>v.runtime.bad=Infinity,v=>v.runtime.bad=BigInt(2),v=>v.runtime.bad=Array(3),v=>Object.defineProperty(v.runtime,'bad',{enumerable:true,get(){throw Error('getter executed');}}),v=>v.runtime.bad=new Date(),v=>Object.defineProperty(v.runtime,'toJSON',{value(){throw Error('serializer executed');}}),v=>v.runtime.bad=v]){const bad=payload();mutate(bad);await assert.rejects(()=>store.commit(trip,null,bad),/^Error: invalid$/);}assert.equal(db.batches.length,0);
});
await test('identity/version/provenance/manifest and runtime mismatch reject before write',async(store,db)=>{
 for(const mutate of [v=>v.v=2,v=>v.trip='other',v=>v.extra=true,v=>v.source.revision=-1,v=>v.managed.revision=0.5,v=>v.bundle.version=2,v=>v.bundle.trip='other',v=>v.source.digest='a'.repeat(64),v=>v.managed.digest='b'.repeat(64),v=>v.bundle.records[0].value='tampered',v=>v.runtime.sections.overview.quiz.title=['Mismatch','不一致']]){const bad=payload();mutate(bad);await assert.rejects(()=>store.commit(trip,null,bad));}assert.equal(db.batches.length,0);
});
await test('corruption, missing chunks, wrong trip and missing version never return partial runtime',async(store,db)=>{
 const saved=await store.commit(trip,null,payload());await store.setMode(trip,expected(saved),'active');db.sqlite.exec("UPDATE managed_catalog_chunks SET data='corrupt' WHERE position=0");await assert.rejects(()=>store.readRuntime(trip),/^Error: catalog_unavailable$/);db.sqlite.exec('DELETE FROM managed_catalog_chunks');await assert.rejects(()=>store.load(trip),/^Error: catalog_unavailable$/);db.sqlite.exec("UPDATE managed_catalog_heads SET version='missing'");await assert.rejects(()=>store.load(trip),/^Error: catalog_unavailable$/);
});
await test('trip isolation and strict selectors never mutate any existing results table',async(store,db)=>{
 db.sqlite.exec("INSERT INTO app_state_heads(scope,trip,revision,version,sha256,byte_length,chunk_count) VALUES ('quiz','example',11,'unchanged','"+'a'.repeat(64)+"',1,1)");const before=db.sqlite.prepare('SELECT * FROM app_state_heads').all();
 for(const key of [trip,'other']){const saved=await store.commit(key,null,payload(model(),{key}));await store.setMode(key,expected(saved),'active');assert.equal((await store.readRuntime(key)).trip,key);}assert.deepEqual(db.sqlite.prepare('SELECT * FROM app_state_heads').all(),before);assert.ok(db.batches.flat().every(s=>!s.sql.includes('app_state')&&!s.sql.includes('app_sync')));
 const current=await store.load(trip);await assert.rejects(()=>store.setMode(trip,expected(current),'unknown'),/^Error: invalid$/);const queries=db.queries.length,batches=db.batches.length;for(const key of ['../example','Example',"x' OR 1=1",''])await assert.rejects(()=>store.load(key),/^Error: invalid$/);for(const value of [undefined,{},0,{revision:0,sourceRevision:0,managedRevision:-1}])await assert.rejects(()=>store.commit(trip,value,payload()),/^Error: invalid$/);assert.equal(db.queries.length,queries);assert.equal(db.batches.length,batches);
});
await test('injected verifier cannot mutate the bytes being checksummed or returned',async(_,db)=>{
 const store=createManagedCatalogStore(db,{validateRuntime:runtime=>{runtime.sections.overview.quiz.title[0]='Changed';}});await assert.rejects(()=>store.commit(trip,null,payload()),TypeError);assert.equal(db.batches.length,0);
});
await test('lost response and false success remain discoverable without false acknowledgement',async(store,db)=>{
 db.afterBatch=()=>{db.afterBatch=null;throw Error('Lost response');};await assert.rejects(()=>store.commit(trip,null,payload()),/Lost response/);const current=await store.load(trip);assert.ok(current);const batch=db.batch;db.batch=async statements=>{const result=await batch(statements);result[1].success=false;return result;};await assert.rejects(()=>store.setMode(trip,expected(current),'active'),/^Error: save_unknown$/);assert.equal((await store.load(trip)).mode,'active');
});

await test('resigned wrong identity, runtime checksum and malformed verified contents fail closed',async(store,db)=>{
 const saved=await store.commit(trip,null,payload());await store.setMode(trip,expected(saved),'active');
 const original=db.sqlite.prepare('SELECT * FROM managed_catalog_versions').get(),data=db.sqlite.prepare('SELECT data FROM managed_catalog_chunks').get().data;
 db.sqlite.prepare('UPDATE managed_catalog_versions SET runtime_checksum=?').run('f'.repeat(64));await assert.rejects(()=>store.readRuntime(trip),/^Error: catalog_unavailable$/);db.sqlite.prepare('UPDATE managed_catalog_versions SET runtime_checksum=?').run(original.runtime_checksum);
 for(const mutate of [v=>v.trip='other',v=>v.v=2,v=>v.runtime.sections.overview.quiz.resultsEpoch=1]){
  const bad=JSON.parse(data);mutate(bad);const raw=JSON.stringify(bad);db.sqlite.prepare('UPDATE managed_catalog_chunks SET data=?').run(raw);db.sqlite.prepare('UPDATE managed_catalog_versions SET checksum=?,runtime_checksum=?,byte_length=?').run(createHash('sha256').update(raw).digest('hex'),await managedCatalogDigest(bad.runtime),Buffer.byteLength(raw));await assert.rejects(()=>store.readRuntime(trip),/^Error: catalog_unavailable$/);
 }
});
await test('read snapshot is coherent across a concurrent complete replacement',async(store,db)=>{
 const saved=await store.commit(trip,null,payload()),changed=model();changed.sections.overview.quiz.title=['Replacement','替代'];const prepare=db.prepare;let once=true;
 db.prepare=sql=>{const statement=prepare(sql);if(!sql.startsWith('SELECT h.mode'))return statement;const bind=statement.bind;statement.bind=function(...values){const bound=bind.apply(this,values),all=bound.all;bound.all=async function(){const result=await all.call(this);if(once){once=false;await store.commit(trip,expected(saved),payload(changed,{managedRevision:1}));}return result;};return bound;};return statement;};assert.deepEqual(await store.load(trip),saved);assert.equal((await store.load(trip)).managed.revision,1);
});
await test('first-create races cannot overwrite another prepared catalog',async(store)=>{
 const results=await Promise.allSettled([store.commit(trip,null,payload()),store.commit(trip,null,payload())]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.message,'stale');
});
await test('trusted frozen transaction companion participates before head and after prune in the same rollback',async(_,db)=>{
 db.sqlite.exec('CREATE TABLE companion_log(version TEXT,phase TEXT,n INTEGER)');let calls=0;
 const store=createManagedCatalogStore(db,{validateRuntime:verify,transactionCompanion:async({current,next})=>{
  calls++;assert.ok(Object.isFrozen(next)&&Object.isFrozen(next.payload.runtime));assert.throws(()=>{next.payload.runtime.days=[];});if(current)assert.ok(Object.isFrozen(current));
  return {before:[db.prepare("INSERT INTO companion_log VALUES(?,'before',0)").bind(next.version)],after:[db.prepare("INSERT INTO companion_log SELECT ?,'after',COUNT(*) FROM managed_catalog_versions").bind(next.version)]};
 }});
 let head=await store.commit(trip,null,payload());assert.equal(calls,1);const n=db.batches.length;await store.commit(trip,expected(head),head.payload);assert.equal(calls,1);assert.equal(db.batches.length,n);
 for(let i=1;i<=3;i++){const runtime=model();runtime.sections.overview.quiz.title=['Companion '+i,'联动 '+i];head=await store.commit(trip,expected(head),payload(runtime,{managedRevision:i}));assert.equal(db.sqlite.prepare("SELECT n FROM companion_log WHERE phase='after' AND version=?").get(head.version).n,2);}
 const before=db.sqlite.prepare('SELECT * FROM companion_log').all(),runtime=model();runtime.sections.overview.quiz.title=['Failure','失败'];db.failAt=db.batches.at(-1).length-2;await assert.rejects(()=>store.commit(trip,expected(head),payload(runtime,{managedRevision:4})));db.failAt=null;assert.deepEqual(db.sqlite.prepare('SELECT * FROM companion_log').all(),before);assert.equal((await store.load(trip)).version,head.version);
});
console.log('Managed catalog: '+passed+' actual SQLite/CAS/extractor/chunk/read-only checks passed; no Google/D1/API mutations or deployment.');
