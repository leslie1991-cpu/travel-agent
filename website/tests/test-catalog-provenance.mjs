import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createCatalogProvenance,prepareCatalogProvenanceInsert,verifyCatalogProvenanceSnapshot} from '../worker/catalog-provenance.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {createManagedRuntime} from '../worker/managed-runtime.mjs';
const require=createRequire(import.meta.url),{tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{prepareManagedPayload,verifyManagedRuntime,validatePublicRuntime}=require('../scripts/managed-catalog-source.cjs');
const trip='example',copy=v=>JSON.parse(JSON.stringify(v)),times={feedRevision:'f'.repeat(64),checkedAt:'2000-01-02T00:00:00.000Z',changedAt:'2000-01-01T00:00:00.000Z'};
const catalogExpected=h=>({revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision});
const expected=(h,registryRevision=4,provenanceRevision=null)=>({catalogRevision:h.revision,version:h.version,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,sourceDigest:h.source.digest,managedRevision:h.managed.revision,managedDigest:h.managed.digest,registryRevision,provenanceRevision});
async function fixture({active=true,options={}}={}){
 const db=createMockD1();for(const name of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+name,import.meta.url),'utf8'));
 db.sqlite.exec("INSERT INTO registry_head VALUES(1,'active',4,0,NULL)");
 const runtime=copy(projectExport({trips:{example:importTrip(tripRows(0),trip)}}).trips.example);runtime.sections.bookings.flights=[];runtime.sections.overview.participants=[{id:'alex',name:['Alex','小亚']}];
 const payload=prepareManagedPayload(runtime,{trip}),store=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime});let head=await store.commit(trip,null,payload);if(active)head=await store.setMode(trip,catalogExpected(head),'active');
 return {db,head,store,runtime,payload,provenance:createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true,...options})};
}
async function run(fn,options){const h=await fixture(options);try{await fn(h);}finally{h.db.close();}}
const reject=(promise,code)=>assert.rejects(promise,error=>error.message===code);
test('Trusted provenance statement preparation validates and signs without executing or creating freshness',async()=>run(async h=>{
 const n=h.db.batches.length,prepared=await prepareCatalogProvenanceInsert(h.db,trip,expected(h.head),times);assert.equal(h.db.batches.length,n);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_provenance').get().n,0);
 await h.provenance.bind(trip,expected(h.head),times);assert.equal(h.db.sqlite.prepare('SELECT checksum FROM managed_catalog_provenance').get().checksum,prepared.checksum);
 await reject(prepareCatalogProvenanceInsert(h.db,trip,expected(h.head),{...times,extra:true}),'catalog_provenance_invalid');await reject(prepareCatalogProvenanceInsert(h.db,trip,expected(h.head,4,0),times),'catalog_provenance_invalid');
}));
test('Original verified timestamps and full feed revision are immutable; active reads never create current freshness',async()=>run(async h=>{
 const e=expected(h.head),saved=await h.provenance.bind(trip,e,times),n=h.db.batches.length;assert.equal(saved.checkedAt,times.checkedAt);assert.equal(saved.changedAt,times.changedAt);assert.equal(saved.feedRevision,times.feedRevision);assert.notEqual(saved.feedRevision,h.head.source.digest);
 for(let i=0;i<3;i++)assert.deepEqual(await h.provenance.readActive(trip,e),saved);assert.equal(h.db.batches.length,n);assert.equal((await h.store.load(trip)).version,h.head.version);
 assert.deepEqual(Object.keys(saved).sort(),['v','trip','version','catalogRevision','registryRevision','provenanceRevision','source','managed','feedRevision','checkedAt','changedAt'].sort());
}));
test('Exact immutable resume is zero-write; freshness-only or full-feed revision rewrites are refused',async()=>run(async h=>{
 await h.provenance.bind(trip,expected(h.head),times);const e=expected(h.head,4,0),n=h.db.batches.length;await h.provenance.bind(trip,e,copy(times));assert.equal(h.db.batches.length,n);
 for(const changed of [{...times,checkedAt:'2000-01-03T00:00:00.000Z'},{...times,feedRevision:'e'.repeat(64)},{...times,changedAt:times.checkedAt}])await reject(h.provenance.bind(trip,e,changed),'catalog_provenance_immutable');assert.equal(h.db.batches.length,n);
 await reject(h.provenance.bind(trip,expected(h.head),times),'catalog_provenance_stale');
}));
test('Missing provenance is unavailable; reads never auto-initialize or synthesize timestamps',async()=>run(async h=>{const before=h.db.batches.length;await reject(h.provenance.readActive(trip,expected(h.head)),'catalog_provenance_unavailable');assert.equal(h.db.batches.length,before);}));
test('Prepared catalog bind permits later activation without changing original timestamps; active read requires active mode',async()=>run(async h=>{
 await h.provenance.bind(trip,expected(h.head),times);await reject(h.provenance.readActive(trip,expected(h.head)),'catalog_provenance_stale');const active=await h.store.setMode(trip,catalogExpected(h.head),'active');assert.equal((await h.provenance.readActive(trip,expected(active))).checkedAt,times.checkedAt);
},{active:false}));
test('Owner authorization and separate evidence attestation are mandatory; reads do not require owner authority',async()=>{
 await run(async h=>{await reject(h.provenance.bind(trip,expected(h.head),times),'catalog_provenance_owner_required');},{options:{authorizeOwner:async()=>false}});
 await run(async h=>{await reject(h.provenance.bind(trip,expected(h.head),times),'catalog_provenance_evidence_required');},{options:{validateEvidence:async()=>false}});
 const db=createMockD1();try{assert.throws(()=>createCatalogProvenance(db,{authorizeOwner:async()=>true}));}finally{db.close();}
});
test('Malformed timestamps, unbound keys, inconsistent ordering and unknown fingerprints fail before writes',async()=>run(async h=>{
 const n=h.db.batches.length;for(const value of [{...times,checkedAt:'recently'},{...times,checkedAt:'2000-01-02T00:00:00Z'},{...times,changedAt:'2099-01-01T00:00:00.000Z'},{...times,extra:'private'}])await reject(h.provenance.bind(trip,expected(h.head),value),'catalog_provenance_invalid');
 for(const key of ['catalogRevision','sourceRevision','managedRevision','registryRevision'])await reject(h.provenance.bind(trip,{...expected(h.head),[key]:9},times),'catalog_provenance_stale');assert.equal(h.db.batches.length,n);
}));
test('Changed roster revision can pair coherently with same source provenance without changing its timestamps',async()=>run(async h=>{
 await h.provenance.bind(trip,expected(h.head),times);h.db.sqlite.exec('UPDATE registry_head SET revision=5');await reject(h.provenance.readActive(trip,expected(h.head)),'catalog_provenance_stale');const result=await h.provenance.readActive(trip,expected(h.head,5));assert.equal(result.registryRevision,5);assert.equal(result.checkedAt,times.checkedAt);assert.equal(h.db.sqlite.prepare('SELECT bound_registry_revision FROM managed_catalog_provenance').get().bound_registry_revision,4);
}));
test('Managed runtime envelope and Registry rosterRevision pair with exact provenance fingerprints',async()=>run(async h=>{
 await h.provenance.bind(trip,expected(h.head),times);const adapter=createManagedRuntime({enabled:true,store:h.store,validateRuntime:validatePublicRuntime,loadRegistry:async()=>({v:1,trip,mode:'active',revision:h.db.sqlite.prepare('SELECT revision FROM registry_head').get().revision,participants:h.runtime.sections.overview.participants})});
 const loaded=await adapter.load(trip),e={catalogRevision:loaded.revision,version:loaded.version,runtimeChecksum:loaded.stored.runtimeChecksum,sourceRevision:loaded.source.revision,sourceDigest:loaded.source.digest,managedRevision:loaded.managed.revision,managedDigest:loaded.managed.digest,registryRevision:loaded.rosterRevision,provenanceRevision:0};assert.equal((await h.provenance.readActive(trip,e)).checkedAt,times.checkedAt);
}));
test('Paused or missing Registry/catalog authority fails closed with no fallback or writes',async()=>{
 for(const sql of ["UPDATE registry_head SET mode='paused'","UPDATE managed_catalog_heads SET mode='paused'",'DELETE FROM registry_head','DELETE FROM managed_catalog_heads'])await run(async h=>{await h.provenance.bind(trip,expected(h.head),times);const before=h.db.batches.length;h.db.sqlite.exec(sql);await assert.rejects(h.provenance.readActive(trip,expected(h.head)));assert.equal(h.db.batches.length,before);});
});
test('SQL CAS rejects changed catalog or Registry between verification and insert, preserving all previous state',async()=>{
 for(const sql of ["UPDATE registry_head SET mode='paused'",'UPDATE registry_head SET revision=5','UPDATE managed_catalog_heads SET revision=revision+1'])await run(async h=>{const batch=h.db.batch;h.db.batch=async statements=>{h.db.sqlite.exec(sql);return batch(statements);};await reject(h.provenance.bind(trip,expected(h.head),times),'catalog_provenance_stale');assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_provenance').get().n,0);});
});
test('Final coherent read detects Registry/provenance changes during async checksum verification',async()=>{
 for(const sql of ['UPDATE registry_head SET revision=5',"UPDATE managed_catalog_provenance SET checked_at='2000-01-03T00:00:00.000Z'",'UPDATE managed_catalog_heads SET revision=revision+1'])await run(async h=>{await h.provenance.bind(trip,expected(h.head),times);let reads=0;h.db.beforeRead=query=>{if(query.includes('FROM managed_catalog_heads h JOIN managed_catalog_versions')&&++reads===2)h.db.sqlite.exec(sql);};await reject(h.provenance.readActive(trip,expected(h.head)),'catalog_provenance_stale');});
});
test('Corrupt persisted provenance checksum or fingerprint never returns a public timestamp',async()=>{
 for(const sql of ["UPDATE managed_catalog_provenance SET checksum='0000000000000000000000000000000000000000000000000000000000000000'",'UPDATE managed_catalog_provenance SET source_revision=source_revision+1'])await run(async h=>{await h.provenance.bind(trip,expected(h.head),times);h.db.sqlite.exec(sql);await reject(h.provenance.readActive(trip,expected(h.head)),'catalog_provenance_unavailable');});
});
test('New catalog version requires new provenance; pruning retains current and previous version provenance only',async()=>run(async h=>{
 let head=h.head;await h.provenance.bind(trip,expected(head),times);const versions=[head.version];
 for(let i=1;i<=2;i++){const runtime=copy(h.runtime);runtime.days[0].title+=' '+i;const payload=prepareManagedPayload(runtime,{trip});payload.source.revision=i;payload.managed.revision=i;head=await h.store.commit(trip,catalogExpected(head),payload);await reject(h.provenance.readActive(trip,expected(head)),'catalog_provenance_unavailable');await h.provenance.bind(trip,expected(head),{...times,feedRevision:String(i).repeat(64)});versions.push(head.version);}
 assert.deepEqual(h.db.sqlite.prepare('SELECT version FROM managed_catalog_provenance ORDER BY version').all().map(r=>r.version),versions.slice(-2).sort());assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_versions').get().n,2);
}));
test('Defensive snapshots freeze owner evidence across authorization and verifier waits',async()=>{
 const eTimes=copy(times);await run(async h=>{const e=expected(h.head),promise=h.provenance.bind(trip,e,eTimes);e.registryRevision=99;eTimes.checkedAt='2099-01-01T00:00:00.000Z';assert.equal((await promise).checkedAt,times.checkedAt);},{options:{validateEvidence:async(value,{expected})=>{assert(Object.isFrozen(value)&&Object.isFrozen(expected));assert.throws(()=>{value.checkedAt='wrong';});return true;}}});
});
test('Read paths have no network or clock dependency and public output excludes owner evidence/pins',async()=>run(async h=>{
 await h.provenance.bind(trip,expected(h.head),times);const old=globalThis.fetch;globalThis.fetch=()=>{throw Error('network forbidden');};try{const result=await h.provenance.readActive(trip,expected(h.head)),raw=JSON.stringify(result);for(const key of ['spreadsheet','workbook','endpoint','boundRegistryRevision','checksum','authorizeOwner'])assert.equal(raw.includes(key),false);assert.equal(result.checkedAt,times.checkedAt);}finally{globalThis.fetch=old;}
}));
test('Concurrent binds have one exact CAS winner and no silent overwrite',async()=>run(async h=>{
 const results=await Promise.allSettled([h.provenance.bind(trip,expected(h.head),times),h.provenance.bind(trip,expected(h.head),{...times,feedRevision:'e'.repeat(64)})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.message,'catalog_provenance_stale');assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_provenance').get().n,1);
}));
test('Failed transactional stages leave provenance and all catalog/result state unchanged',async()=>{
 for(let index=0;index<4;index++)await run(async h=>{const before=await h.store.load(trip),state=h.db.sqlite.prepare('SELECT * FROM app_state_heads').all();h.db.failAt=index;await reject(h.provenance.bind(trip,expected(h.head),times),'catalog_provenance_save_unknown');h.db.failAt=null;assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_provenance').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_guards').get().n,0);assert.deepEqual(await h.store.load(trip),before);assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM app_state_heads').all(),state);});
});
test('New bind acknowledgement and immutable resume reject a Registry pause in their final awaited query',async()=>{
 for(const resume of [false,true])await run(async h=>{if(resume)await h.provenance.bind(trip,expected(h.head),times);let reads=0;const n=h.db.batches.length;h.db.beforeRead=sql=>{if(sql.includes('FROM managed_catalog_heads h JOIN managed_catalog_versions')&&++reads===(resume?2:3))h.db.sqlite.exec("UPDATE registry_head SET mode='paused'");};await reject(h.provenance.bind(trip,expected(h.head,4,resume?0:null),times),'catalog_provenance_stale');assert.equal(h.db.batches.length,n+(resume?0:1));assert.equal(h.db.sqlite.prepare('SELECT mode FROM registry_head').get().mode,'paused');});
});
test('A lost postcommit response resumes the exact immutable row without another write',async()=>run(async h=>{
 let blocked=false;h.db.afterBatch=()=>{h.db.beforeRead=()=>{blocked=true;throw Error('lost_response');};};await assert.rejects(h.provenance.bind(trip,expected(h.head),times));assert.equal(blocked,true);h.db.afterBatch=null;h.db.beforeRead=null;const n=h.db.batches.length;assert.equal((await h.provenance.bind(trip,expected(h.head,4,0),times)).checkedAt,times.checkedAt);assert.equal(h.db.batches.length,n);
}));

test('Read-only captured snapshot verifier shares signatures without authority callbacks or IO',async()=>run(async h=>{
 await h.provenance.bind(trip,expected(h.head),times);const active=await h.provenance.readActive(trip,expected(h.head,4,0)),query=h.db.queries.at(-1),row={...h.db.sqlite.prepare(query.sql).get(...query.values)},n=h.db.queries.length,batches=h.db.batches.length;
 assert.deepEqual(await verifyCatalogProvenanceSnapshot(row,trip,expected(h.head,4,0)),active);assert.equal(h.db.queries.length,n);assert.equal(h.db.batches.length,batches);
 await reject(verifyCatalogProvenanceSnapshot({...row,checksum:'0'.repeat(64)},trip,expected(h.head,4,0)),'catalog_provenance_unavailable');
 await reject(verifyCatalogProvenanceSnapshot({...row,mode:'paused'},trip,expected(h.head,4,0)),'catalog_provenance_stale');
}));
