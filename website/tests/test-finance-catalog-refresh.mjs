import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRegistryOwner} from '../worker/registry.mjs';
import {createManagedCatalogStore,managedCatalogDigest} from '../worker/managed-catalog.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
import {createD1Store,hashJSON} from '../worker/d1-store.mjs';
import {createFinanceCatalogRefresh} from '../worker/finance-catalog-refresh.mjs';
const require=createRequire(import.meta.url),{fixture:registryFixture}=require('./test-registry-owner-updates.cjs'),registrySource=require('../scripts/managed-registry-source.cjs'),source=require('../scripts/managed-catalog-source.cjs'),financeSource=require('../scripts/prism-finance-source.cjs');
const {tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
const trip='example',copy=structuredClone,originalProvenance={feedRevision:'a'.repeat(64),checkedAt:'2026-12-01T00:00:00.000Z',changedAt:'2026-12-01T00:00:00.000Z'};
const validateRuntime=(runtime,context)=>source.verifyManagedRuntime(runtime,context,{includePublicFlightDetails:true});
const expected=h=>({revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision});
const proofExpected=(h,registryRevision=1,provenanceRevision=null)=>({catalogRevision:h.revision,version:h.version,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,sourceDigest:h.source.digest,managedRevision:h.managed.revision,managedDigest:h.managed.digest,registryRevision,provenanceRevision});
function retained(db){return {versions:db.sqlite.prepare('SELECT * FROM managed_catalog_versions WHERE trip=? ORDER BY version').all(trip).map(v=>({...v})),provenance:db.sqlite.prepare('SELECT * FROM managed_catalog_provenance WHERE trip=? ORDER BY version').all(trip).map(v=>({...v}))};}
function untouched(db){return JSON.stringify(['app_state_heads','app_state_chunks','app_sync_services'].map(table=>[table,db.sqlite.prepare('SELECT * FROM '+table+' ORDER BY 1,2').all()]));}
function catalogBytes(db){return JSON.stringify(['managed_catalog_heads','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','managed_catalog_guards'].map(table=>[table,db.sqlite.prepare('SELECT * FROM '+table+' ORDER BY 1,2').all()]));}
async function fixture({generated=false,finance=true}={}){
 const db=createMockD1();for(const file of ['0002_sync_services.sql','0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
 const archive=registryFixture();for(const name of ['values','formulas']){const row=archive.registry[name].valueRanges.find(v=>v.range.startsWith("'Service routes'")).values[1];row[10]='Reviewed';if(!finance){row[5]='';row[6]='';row[11]='';}}
 const snapshot=registrySource.prepareRegistrySnapshot(archive),registry=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:registrySource.verifyRegistrySnapshot});await registry.prepare(snapshot,{expectedRevision:null});await registry.transition({from:'prepared',to:'active',expectedRevision:0});
 const runtime=JSON.parse(JSON.stringify(projectExport({trips:{[trip]:importTrip(tripRows(0),trip)}}).trips[trip]));runtime.sections.bookings.flights=[];if(finance)runtime.sections.finances={currency:'SGD',byCategory:{Food:40}};else delete runtime.sections.finances;
 runtime.sections.overview.title=['Kept managed title','保留人工中文'];const paths=generated?['/sections/overview/title']:[];
 const payload=source.prepareManagedPayload(runtime,{trip,generatedTranslations:paths,includePublicFlightDetails:true}),store=createManagedCatalogStore(db,{validateRuntime});let head=await store.commit(trip,null,payload);head=await store.setMode(trip,expected(head),'active');
 const proof=createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});await proof.bind(trip,proofExpected(head),originalProvenance);
 const resultStore=createD1Store(db);for(const scope of ['expenses','quiz','votes-lunch','votes-dinner']){const state={v:1,realHistoryMarker:'retained-'+scope,rows:[{preserve:'existing'}],epoch:2};await resultStore.commit(scope,trip,null,state);db.sqlite.prepare('INSERT INTO app_sync_services VALUES(?,?,?,?,?,?,?,?)').run(trip,scope,'active',await hashJSON(state),'b'.repeat(64),'[]',originalProvenance.checkedAt,originalProvenance.checkedAt);}
 const h={db,store,proof,results:untouched(db),translationBaseline:generated?source.prepareTranslationBaseline(runtime,{trip,generatedTranslations:paths,includePublicFlightDetails:true}):null};
 h.owner=(options={})=>createFinanceCatalogRefresh(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true,...options});
 h.packet=async({noOp=false}={})=>{
  const current=await store.load(trip),row=db.sqlite.prepare('SELECT h.revision,h.snapshot_revision,s.archive_hash,s.projection_hash,s.source_hash FROM registry_head h JOIN registry_snapshots s ON s.revision=h.snapshot_revision').get();
  const registry={revision:row.revision,snapshotRevision:row.snapshot_revision,archiveHash:row.archive_hash,projectionHash:row.projection_hash,sourceHash:row.source_hash},finance=Object.hasOwn(current.payload.runtime.sections,'finances')?{v:1,ok:true,trip,currency:'SGD',byCategory:noOp?copy(current.payload.runtime.sections.finances.byCategory):{Food:99,Adjustments:-5},revision:91}:null;
  const runtime=copy(current.payload.runtime);if(finance!==null)runtime.sections.finances=financeSource.project(finance,trip);const payload=source.prepareManagedPayload(runtime,{trip,current,...(h.translationBaseline?{translationBaseline:h.translationBaseline}:{}),includePublicFlightDetails:true});
  const provenance={feedRevision:await managedCatalogDigest(runtime),checkedAt:'2026-12-09T05:24:00.000Z',changedAt:'2026-12-09T05:24:00.000Z'},kept=retained(db);
  return {v:1,trip,registry,current,retained:kept,inventoryDigest:await managedCatalogDigest(kept),finance,translationBaseline:h.translationBaseline,payloadDigest:await managedCatalogDigest(payload),provenance,provenanceDigest:await managedCatalogDigest(provenance)};
 };
 return h;
}
function journey(name,fn,options){test(name,async()=>{const h=await fixture(options);try{await fn(h);}finally{h.db.close();}});}
journey('exact finance-only update preserves all managed values/guards/manual Chinese, results/services and active ownership',async h=>{
 const packet=await h.packet(),before=copy(packet),result=await h.owner().execute(packet),head=await h.store.load(trip);
 assert.equal(result.ok,true);assert.equal(result.noOp,false);assert.equal(head.mode,'active');assert.equal(head.revision,packet.current.revision+1);assert.deepEqual(packet,before);
 assert.deepEqual(head.payload.bundle.records,packet.current.payload.bundle.records);const a=copy(head.payload.runtime),b=copy(packet.current.payload.runtime);delete a.sections.finances;delete b.sections.finances;assert.deepEqual(a,b);assert.equal(head.payload.runtime.sections.overview.title[1],'保留人工中文');
 assert.deepEqual(head.payload.runtime.sections.finances,{currency:'SGD',byCategory:{Food:99,Adjustments:-5}});assert.equal(Object.hasOwn(head.payload.runtime.sections.finances,'revision'),false);
 assert.equal(untouched(h.db),h.results);assert.equal(retained(h.db).versions.length,2);assert.equal(retained(h.db).provenance.length,2);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_guards').get().n,0);
 assert.equal(result.provenance.checkedAt,packet.provenance.checkedAt);assert.equal(retained(h.db).provenance.find(v=>v.version===packet.current.version).checked_at,originalProvenance.checkedAt);
});
journey('second update retains exactly new/current and prunes only the pinned old-previous provenance',async h=>{
 await h.owner().execute(await h.packet());const packet=await h.packet();packet.finance.byCategory.Food=120;const runtime=copy(packet.current.payload.runtime);runtime.sections.finances=financeSource.project(packet.finance,trip);packet.payloadDigest=await managedCatalogDigest(source.prepareManagedPayload(runtime,{trip,current:packet.current,includePublicFlightDetails:true}));
 const oldPrevious=packet.retained.versions.find(v=>v.version!==packet.current.version).version;await h.owner().execute(packet);
 const kept=retained(h.db);assert.equal(kept.versions.length,2);assert.equal(kept.provenance.length,2);assert(!kept.versions.some(v=>v.version===oldPrevious));assert(!kept.provenance.some(v=>v.version===oldPrevious));assert.equal(untouched(h.db),h.results);
});
journey('semantic no-op performs no batches, retains exact old version/provenance times and remains coherent',async h=>{
 const packet=await h.packet({noOp:true}),before=catalogBytes(h.db),batches=h.db.batches.length,result=await h.owner().execute(packet);
 assert.equal(result.noOp,true);assert.equal(h.db.batches.length,batches);assert.equal(catalogBytes(h.db),before);assert.equal(result.provenance.checkedAt,originalProvenance.checkedAt);assert.equal(result.head.version,packet.current.version);
 await assert.rejects(()=>h.owner().reconcile(packet),/noop_requires_execute/);
});
journey('generated translations require original source baseline and preserve current values and records',async h=>{
 const packet=await h.packet();const bad=copy(packet);bad.translationBaseline=null;await assert.rejects(()=>h.owner().execute(bad),/baseline required/);
 await h.owner().execute(packet);assert.deepEqual((await h.store.load(trip)).payload.bundle.records,packet.current.payload.bundle.records);
},{generated:true});
journey('authorization and separate exact evidence checks precede all DB reads; hooks receive frozen packet digest',async h=>{
 const packet=await h.packet(),queries=h.db.queries.length,batches=h.db.batches.length;let evidence=0;
 await assert.rejects(()=>h.owner({authorizeOwner:async()=>false,validateEvidence:async()=>{evidence++;return true;}}).execute(packet),/owner_required/);assert.equal(evidence,0);assert.equal(h.db.queries.length,queries);
 await assert.rejects(()=>h.owner({validateEvidence:async()=>false}).execute(packet),/evidence_required/);assert.equal(h.db.queries.length,queries);assert.equal(h.db.batches.length,batches);
 let digest;await h.owner({authorizeOwner:async(_context,meta)=>{digest=meta.digest;packet.finance.byCategory.Food=123456;return true;},validateEvidence:async(frozen,meta)=>{assert.equal(Object.isFrozen(frozen.finance.byCategory),true);assert.equal(meta.digest,digest);assert.equal(frozen.finance.byCategory.Food,99);return true;}}).execute(packet);assert.equal((await h.store.load(trip)).payload.runtime.sections.finances.byCategory.Food,99);
});
journey('strict packet refuses broad runtime/source changes, wrong hashes, invalid aggregate and unprepared finance source',async h=>{
 const packet=await h.packet(),before=catalogBytes(h.db);
 for(const mutate of [p=>p.payloadDigest='0'.repeat(64),p=>p.provenanceDigest='0'.repeat(64),p=>p.inventoryDigest='0'.repeat(64),p=>p.registry.archiveHash='0'.repeat(64),p=>p.registry.revision++,p=>p.finance.currency='CNY',p=>p.finance.byCategory.Food=1.5,p=>p.finance.transactions=[],p=>p.current.payload.runtime.sections.overview.title[1]='Changed',p=>p.current.mode='paused',p=>p.retained.versions.push(copy(p.retained.versions[0])),p=>p.provenance.changedAt='2027-01-01T00:00:00.000Z',p=>p.extra=true]){const bad=copy(packet);mutate(bad);await assert.rejects(()=>h.owner().execute(bad));}
 assert.equal(catalogBytes(h.db),before);assert.equal(untouched(h.db),h.results);
});
journey('unknown/orphan version, chunk or provenance residue is rejected before any inherited cleanup',async h=>{
 const packet=await h.packet(),before=catalogBytes(h.db),version='11111111-1111-1111-1111-111111111111';
 h.db.sqlite.prepare('INSERT INTO managed_catalog_provenance SELECT trip,?,revision,runtime_checksum,source_revision,source_digest,managed_revision,managed_digest,bound_registry_revision,feed_revision,checked_at,changed_at,checksum FROM managed_catalog_provenance LIMIT 1').run(version);
 const corrupt=catalogBytes(h.db),batches=h.db.batches.length;await assert.rejects(()=>h.owner().execute(packet),/residue/);assert.equal(catalogBytes(h.db),corrupt);assert.equal(h.db.batches.length,batches);assert.notEqual(corrupt,before);
});
journey('Registry race at exact native commit batch is rejected atomically without catalog or result mutation',async h=>{
 const packet=await h.packet(),before=catalogBytes(h.db),batch=h.db.batch;let once=true;h.db.batch=async statements=>{if(once){once=false;h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');}return batch(statements);};
 await assert.rejects(()=>h.owner().execute(packet),/stale/);assert.equal(catalogBytes(h.db),before);assert.equal(untouched(h.db),h.results);
});
journey('chunk/provenance insertion races are fenced in the same commit transaction',async h=>{
 const packet=await h.packet(),baseHead=copy(await h.store.load(trip)),batch=h.db.batch;let once=true;h.db.batch=async statements=>{if(once){once=false;h.db.sqlite.prepare('UPDATE managed_catalog_chunks SET data=? WHERE trip=? AND position=0').run('changed outside transaction',trip);}return batch(statements);};
 await assert.rejects(()=>h.owner().execute(packet),/stale/);const head=h.db.sqlite.prepare('SELECT revision,version FROM managed_catalog_heads WHERE trip=?').get(trip);assert.equal(head.revision,baseHead.revision);assert.equal(head.version,baseHead.version);assert.equal(untouched(h.db),h.results);
});
journey('lost catalog commit response requires explicit reconcile, which only binds missing provenance without another version',async h=>{
 const packet=await h.packet();h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('lost response');};
 await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);const current=await h.store.load(trip),batches=h.db.batches.length;assert.equal(current.revision,packet.current.revision+1);assert.equal(retained(h.db).provenance.length,1);
 await assert.rejects(()=>h.owner().execute(packet),/current_changed/);assert.equal(h.db.batches.length,batches);
 const resumed=await h.owner().reconcile(packet);assert.equal(resumed.reconciled,true);assert.equal((await h.store.load(trip)).version,current.version);assert.equal(h.db.batches.length,batches+1);assert.equal(untouched(h.db),h.results);
 const exact=catalogBytes(h.db),after=h.db.batches.length;await h.owner().reconcile(packet);assert.equal(h.db.batches.length,after);assert.equal(catalogBytes(h.db),exact);
});
journey('reconcile cannot perform an uncommitted refresh or accept divergent Registry/current head',async h=>{
 const packet=await h.packet(),before=catalogBytes(h.db),batches=h.db.batches.length;await assert.rejects(()=>h.owner().reconcile(packet),/target_changed/);assert.equal(h.db.batches.length,batches);assert.equal(catalogBytes(h.db),before);
 h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('lost response');};await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');await assert.rejects(()=>h.owner().reconcile(packet),/registry_changed/);
});
journey('lost provenance response is discoverable and immutable reconcile does not replay a batch',async h=>{
 const packet=await h.packet(),batch=h.db.batch;let calls=0;h.db.batch=async statements=>{calls++;const result=await batch(statements);if(calls===2)throw Error('lost provenance response');return result;};
 await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);assert.equal(retained(h.db).provenance.length,2);const before=catalogBytes(h.db),count=h.db.batches.length;await h.owner().reconcile(packet);assert.equal(h.db.batches.length,count);assert.equal(catalogBytes(h.db),before);
});
journey('provenance-phase Registry/residue race prevents bind/cleanup and preserves exact committed target for review',async h=>{
 const packet=await h.packet(),batch=h.db.batch;let calls=0;h.db.batch=async statements=>{if(++calls===2)h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');return batch(statements);};
 await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown|stale/);assert.equal((await h.store.load(trip)).revision,packet.current.revision+1);assert.equal(retained(h.db).provenance.length,1);assert.equal(untouched(h.db),h.results);
});
journey('batch failure at every commit statement rolls back and never auto retries',async h=>{
 const packet=await h.packet(),before=catalogBytes(h.db);h.db.failAt=0;await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);h.db.failAt=null;assert.equal(catalogBytes(h.db),before);const statementCount=h.db.batches.at(-1).length;
 for(let fail=1;fail<statementCount;fail++){h.db.failAt=fail;await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);h.db.failAt=null;assert.equal(catalogBytes(h.db),before);}
 assert.equal(untouched(h.db),h.results);
});

journey('finance-null trip is an explicit no-op only with absent source section and null Registry binding',async h=>{
 const packet=await h.packet(),before=catalogBytes(h.db),batches=h.db.batches.length;assert.equal(packet.finance,null);
 const result=await h.owner().execute(packet);assert.equal(result.noOp,true);assert.equal(h.db.batches.length,batches);assert.equal(catalogBytes(h.db),before);assert.equal(Object.hasOwn((await h.store.load(trip)).payload.runtime.sections,'finances'),false);
 const bad=copy(packet);bad.finance={v:1,ok:true,trip,currency:'SGD',byCategory:{},revision:91};await assert.rejects(()=>h.owner().execute(bad),/provider_required|no_finance_source/);
},{finance:false});
journey('finance-null cannot erase an existing finance section',async h=>{const packet=await h.packet();packet.finance=null;await assert.rejects(()=>h.owner().execute(packet),/no_finance_source/);});
journey('no-op final coherent read rejects a Registry transition without any writes',async h=>{
 const packet=await h.packet({noOp:true}),before=catalogBytes(h.db),batches=h.db.batches.length;let reads=0;h.db.beforeRead=sql=>{if(sql.startsWith('SELECT 1 FROM managed_catalog_heads h')&&++reads===2)h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');};
 await assert.rejects(()=>h.owner().execute(packet),/stale/);assert.equal(h.db.batches.length,batches);assert.equal(catalogBytes(h.db),before);
});
journey('orphan version and chunk rows are preserved and block before commit',async h=>{
 const packet=await h.packet(),version='11111111-1111-1111-1111-111111111111',batches=h.db.batches.length;
 h.db.sqlite.prepare('INSERT INTO managed_catalog_versions SELECT trip,?,revision,source_revision,managed_revision,source_digest,managed_digest,checksum,runtime_checksum,byte_length,chunk_count FROM managed_catalog_versions LIMIT 1').run(version);let before=catalogBytes(h.db);await assert.rejects(()=>h.owner().execute(packet),/residue/);assert.equal(catalogBytes(h.db),before);h.db.sqlite.prepare('DELETE FROM managed_catalog_versions WHERE version=?').run(version);
 h.db.sqlite.prepare('INSERT INTO managed_catalog_chunks SELECT trip,?,position,data FROM managed_catalog_chunks LIMIT 1').run(version);before=catalogBytes(h.db);await assert.rejects(()=>h.owner().execute(packet),/residue/);assert.equal(catalogBytes(h.db),before);assert.equal(h.db.batches.length,batches);
});
journey('unknown orphan inserted immediately before bind cannot be pruned and blocks reconciliation',async h=>{
 const packet=await h.packet(),batch=h.db.batch,version='11111111-1111-1111-1111-111111111111';let calls=0;h.db.batch=async statements=>{if(++calls===2)h.db.sqlite.prepare('INSERT INTO managed_catalog_provenance SELECT trip,?,revision,runtime_checksum,source_revision,source_digest,managed_revision,managed_digest,bound_registry_revision,feed_revision,checked_at,changed_at,checksum FROM managed_catalog_provenance LIMIT 1').run(version);return batch(statements);};
 await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);assert(h.db.sqlite.prepare('SELECT 1 FROM managed_catalog_provenance WHERE version=?').get(version));await assert.rejects(()=>h.owner().reconcile(packet),/residue/);assert.equal(untouched(h.db),h.results);
});
journey('every provenance batch failure rolls back exact target and reconciliation never recommits it',async h=>{
 const packet=await h.packet();h.db.afterBatch=()=>{h.db.afterBatch=null;throw Error('lost commit response');};await assert.rejects(()=>h.owner().execute(packet),/outcome_unknown/);
 const before=catalogBytes(h.db),version=(await h.store.load(trip)).version;h.db.failAt=0;await assert.rejects(()=>h.owner().reconcile(packet),/outcome_unknown/);h.db.failAt=null;const count=h.db.batches.at(-1).length;
 for(let fail=1;fail<count;fail++){h.db.failAt=fail;await assert.rejects(()=>h.owner().reconcile(packet),/outcome_unknown/);h.db.failAt=null;assert.equal(catalogBytes(h.db),before);}
 assert.equal((await h.store.load(trip)).version,version);assert.equal(untouched(h.db),h.results);
});
