import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createInitialManagedOwner,createManagedBootstrapService} from '../worker/managed-bootstrap.mjs';
import {createRegistryStore,registryDigest} from '../worker/registry.mjs';
import {createManagedCatalogStore,managedCatalogDigest} from '../worker/managed-catalog.mjs';
import {buildWeatherContext} from '../worker/weather-context.mjs';
const require=createRequire(import.meta.url),{fixture:registryFixture}=require('./test-registry-owner-updates.cjs'),{prepareRegistrySnapshot}=require('../scripts/managed-registry-source.cjs'),{prepareManagedPayload,verifyManagedRuntime}=require('../scripts/managed-catalog-source.cjs'),{tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
const copy=v=>JSON.parse(JSON.stringify(v)),times={feedRevision:'f'.repeat(64),checkedAt:'2000-01-02T00:00:00.000Z',changedAt:'2000-01-01T00:00:00.000Z'};
function fixture(options={}){
 const db=createMockD1();for(const file of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0006_rates.sql','0008_rate_source_archive.sql','0005_weather.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
 const archive=registryFixture();for(const part of ['values','formulas'])archive.registry[part].valueRanges.find(r=>r.range.includes("'Service routes'")).values[1][10]='Reviewed';
 const snapshot=prepareRegistrySnapshot(archive),owner=createInitialManagedOwner(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true,...options});
 const runtime=copy(projectExport({trips:{example:importTrip(tripRows(0),'example')}}).trips.example);runtime.sections.bookings.flights=[];runtime.sections.overview.participants=[{id:'alex',name:['Alex','小亚']}];
 const payload=prepareManagedPayload(runtime,{trip:'example',includePublicFlightDetails:true});return {db,owner,snapshot,payload};
}
async function run(fn,options){const h=fixture(options);try{await fn(h);}finally{h.db.close();}}
const prepare=h=>h.owner.execute({v:1,operation:'registry-prepare',snapshot:h.snapshot});
async function registry(h){await prepare(h);const snapshotDigest=await registryDigest(h.snapshot);await h.owner.execute({v:1,operation:'registry-activate',snapshotDigest});return snapshotDigest;}
const packet=(h,registrySnapshotDigest)=>({v:1,operation:'catalog-prepare',trip:'example',registrySnapshotDigest,payload:h.payload,provenance:times});
const activate=async(h,registrySnapshotDigest)=>h.owner.execute({v:1,operation:'catalog-activate',trip:'example',registrySnapshotDigest,payloadDigest:await managedCatalogDigest(h.payload),provenance:times});
test('Initial Registry is hidden prepared then active; exact resumes make zero writes',()=>run(async h=>{
 const first=await prepare(h);assert.equal(first.head.mode,'prepared');await assert.rejects(createRegistryStore(h.db).discovery(),/registry_not_active/);
 const n=h.db.batches.length;assert.equal((await prepare(h)).reconciled,true);assert.equal(h.db.batches.length,n);
 const digest=await registryDigest(h.snapshot),p={v:1,operation:'registry-activate',snapshotDigest:digest};await h.owner.execute(p);const m=h.db.batches.length;assert.equal((await h.owner.execute(p)).reconciled,true);assert.equal(h.db.batches.length,m);assert.equal((await createRegistryStore(h.db).status()).revision,1);
}));
test('Catalog prepares with exact original provenance then activates verified complete runtime; retries are zero-write',()=>run(async h=>{
 const digest=await registry(h),p=packet(h,digest),prepared=await h.owner.execute(p);assert.equal(prepared.head.mode,'prepared');assert.equal(prepared.provenance.checkedAt,times.checkedAt);
 const n=h.db.batches.length;await h.owner.execute(p);assert.equal(h.db.batches.length,n);const result=await activate(h,digest);assert.equal(result.head.mode,'active');assert.equal(result.provenance.changedAt,times.changedAt);
 const store=createManagedCatalogStore(h.db,{validateRuntime:verifyManagedRuntime});assert.deepEqual((await store.load('example')).payload,h.payload);const m=h.db.batches.length;await activate(h,digest);assert.equal(h.db.batches.length,m);
}));
test('Owner and independent evidence gates precede database access; unknown operation/keys denied',async()=>{
 for(const key of ['authorizeOwner','validateEvidence'])await run(async h=>{await assert.rejects(prepare(h));assert.equal(h.db.queries.length,0);assert.equal(h.db.batches.length,0);},{[key]:async()=>false});
 await run(async h=>{for(const p of [{v:1,operation:'sql',sql:'DELETE FROM app_state_heads'},{v:1,operation:'registry-prepare',snapshot:h.snapshot,database:'other'}])await assert.rejects(h.owner.execute(p));assert.equal(h.db.queries.length,0);});
});
test('Packets are frozen before async authorization and caller mutations cannot change accepted snapshot',()=>run(async h=>{
 const p={v:1,operation:'registry-prepare',snapshot:copy(h.snapshot)},promise=h.owner.execute(p);p.snapshot.projection.users[0].name='racing';const result=await promise;assert.equal(result.snapshotDigest,await registryDigest(h.snapshot));
},{validateEvidence:async p=>{assert(Object.isFrozen(p.snapshot));return true;}}));
test('Newer, paused and conflicting Registry states cannot be reset',async()=>{
 for(const sql of ["UPDATE registry_head SET mode='paused'",'UPDATE registry_head SET revision=2'])await run(async h=>{await registry(h);h.db.sqlite.exec(sql);const before=h.db.batches.length;await assert.rejects(prepare(h));assert.equal(h.db.batches.length,before);});
 await run(async h=>{await prepare(h);const p=copy(h.snapshot);p.projection.users[0].name='different';await assert.rejects(h.owner.execute({v:1,operation:'registry-prepare',snapshot:p}));});
});
test('Initial Registry orphan race at native batch fence rejects without deleting unrelated data',()=>run(async h=>{
 const batch=h.db.batch;h.db.batch=async statements=>{h.db.sqlite.prepare("INSERT INTO registry_archive_chunks VALUES(0,0,'sentinel')").run();return batch(statements);};await assert.rejects(prepare(h));assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_archive_chunks').get().n,1);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_head').get().n,0);
}));
test('Failed native transactions roll back; lost acknowledgement resumes exact accepted state',async()=>{
 await run(async h=>{h.db.failAt=2;await assert.rejects(prepare(h));assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_head').get().n,0);h.db.failAt=null;await prepare(h);});
 await run(async h=>{h.db.afterBatch=()=>{h.db.beforeRead=()=>{throw Error('lost_response');};};await assert.rejects(prepare(h));h.db.afterBatch=null;h.db.beforeRead=null;const n=h.db.batches.length;assert.equal((await prepare(h)).reconciled,true);assert.equal(h.db.batches.length,n);});
});
test('Catalog activation rejects Registry or provenance changes at actual batch fence',async()=>{
 for(const sql of ["UPDATE registry_head SET mode='paused'","UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'"])await run(async h=>{const digest=await registry(h);await h.owner.execute(packet(h,digest));const batch=h.db.batch;h.db.batch=async statements=>{h.db.sqlite.exec(sql);return batch(statements);};await assert.rejects(activate(h,digest));assert.equal(h.db.sqlite.prepare('SELECT mode FROM managed_catalog_heads').get().mode,'prepared');});
});
test('Changed immutable provenance cannot activate',()=>run(async h=>{
 const digest=await registry(h);await h.owner.execute(packet(h,digest));const changed={...packet(h,digest),provenance:{...times,checkedAt:'2001-01-01T00:00:00.000Z'}};await assert.rejects(h.owner.execute(changed));assert.equal(h.db.sqlite.prepare('SELECT mode FROM managed_catalog_heads').get().mode,'prepared');
}));
const secret='a'.repeat(64),request=(p,headers={})=>new Request('https://private.example/bootstrap',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json',...headers},body:JSON.stringify(p)});
test('Fixed-binding transport denies missing config/auth/browser/unapproved packet before any DB write',()=>run(async h=>{
 const p={v:1,operation:'registry-prepare',snapshot:h.snapshot},env={TRAVEL_DB:h.db,MANAGED_BOOTSTRAP_SECRET:secret,MANAGED_BOOTSTRAP_PACKETS:JSON.stringify([await registryDigest(p)])},service=createManagedBootstrapService(env);
 assert.equal((await createManagedBootstrapService().fetch(request(p))).status,503);
 for(const headers of [{Authorization:'Bearer '+'b'.repeat(64)},{Origin:'https://example.test'},{'Sec-Fetch-Site':'same-origin'}])assert.equal((await service.fetch(request(p,headers))).status,403);
 assert.equal((await service.fetch(request({...p,operation:'sql'}))).status,403);assert.equal(h.db.batches.length,0);
 const response=await service.fetch(request(p));assert.equal(response.status,200);const reply=await response.json();assert.equal(reply.ok,true);assert.equal(reply.receipt.head.mode,'prepared');assert.equal(JSON.stringify(reply).includes('synthetic_registry'),false);
}));
test('Transport enforces stream bounds, POST and JSON without exposing source or stack',()=>run(async h=>{
 const p={v:1,operation:'registry-prepare',snapshot:h.snapshot},service=createManagedBootstrapService({TRAVEL_DB:h.db,MANAGED_BOOTSTRAP_SECRET:secret,MANAGED_BOOTSTRAP_PACKETS:JSON.stringify([await registryDigest(p)])});
 assert.equal((await service.fetch(request(p,{'Content-Length':String(64*1024*1024+1)}))).status,413);
 assert.equal((await service.fetch(request(p,{'Content-Type':'text/plain'}))).status,400);
 const result=await service.fetch(new Request('https://private.example/bootstrap',{headers:{Authorization:'Bearer '+secret}}));assert.equal(result.status,405);assert.deepEqual(await result.json(),{v:1,ok:false,error:'bootstrap_method'});assert.equal(h.db.batches.length,0);
}));

test('A non-reviewed Registry route cannot bootstrap a catalog',()=>run(async h=>{
 for(const part of ['values','formulas'])h.snapshot.archive.registry[part].valueRanges.find(r=>r.range.includes("'Service routes'")).values[1][10]='Paused';h.snapshot=prepareRegistrySnapshot(h.snapshot.archive);
 const digest=await registry(h),n=h.db.batches.length;await assert.rejects(h.owner.execute(packet(h,digest)),/bootstrap_parent_route/);assert.equal(h.db.batches.length,n);
}));

// BOOTSTRAP-PRESERVE-1: use the actual inherited cleanup transaction, not a
// sequential mock, to prove that racing foreign provenance is never pruned.
test('Initial provenance bind atomically rejects and preserves racing foreign provenance',()=>run(async h=>{
 const digest=await registry(h),batch=h.db.batch,foreign='00000000-0000-0000-0000-000000000001';let injected=false,sentinel;
 h.db.batch=async statements=>{
  if(!injected&&statements.some(s=>s.sql.startsWith('INSERT INTO managed_catalog_provenance VALUES'))){
   injected=true;h.db.sqlite.prepare('INSERT INTO managed_catalog_provenance VALUES(?,?,0,?,0,?,0,?,1,?,?,?,?)').run('example',foreign,'1'.repeat(64),'2'.repeat(64),'3'.repeat(64),'4'.repeat(64),times.checkedAt,times.changedAt,'5'.repeat(64));
   sentinel=h.db.sqlite.prepare('SELECT * FROM managed_catalog_provenance WHERE trip=? AND version=?').get('example',foreign);
  }
  return batch(statements);
 };
 await assert.rejects(h.owner.execute(packet(h,digest)));assert.equal(injected,true);
 assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM managed_catalog_provenance WHERE trip=? AND version=?').get('example',foreign),sentinel);
 assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_catalog_provenance').get().n,1);
 assert.equal(h.db.sqlite.prepare('SELECT mode FROM managed_catalog_heads').get().mode,'prepared');
 const n=h.db.batches.length;await assert.rejects(h.owner.execute(packet(h,digest)),/bootstrap_conflict/);assert.equal(h.db.batches.length,n);
}));
test('Catalog activation preserves foreign chunk/version residue and rejects its native-batch race',async()=>{
 for(const kind of ['chunk','version'])await run(async h=>{
  const digest=await registry(h);await h.owner.execute(packet(h,digest));const batch=h.db.batch,foreign='00000000-0000-0000-0000-000000000002';let injected=false,before;
  h.db.batch=async statements=>{
   if(!injected&&statements.some(s=>s.sql.startsWith('UPDATE managed_catalog_heads SET mode='))){
    injected=true;
    if(kind==='chunk')h.db.sqlite.prepare('INSERT INTO managed_catalog_chunks VALUES(?,?,0,?)').run('example',foreign,'retain foreign chunk');
    else h.db.sqlite.prepare('INSERT INTO managed_catalog_versions SELECT trip,?,revision,source_revision,managed_revision,source_digest,managed_digest,checksum,runtime_checksum,byte_length,chunk_count FROM managed_catalog_versions WHERE trip=?').run(foreign,'example');
    before=h.db.sqlite.prepare('SELECT * FROM '+(kind==='chunk'?'managed_catalog_chunks':'managed_catalog_versions')+' WHERE version=?').all(foreign);
   }
   return batch(statements);
  };
  await assert.rejects(activate(h,digest));assert.equal(injected,true);assert.equal(h.db.sqlite.prepare('SELECT mode FROM managed_catalog_heads').get().mode,'prepared');
  assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM '+(kind==='chunk'?'managed_catalog_chunks':'managed_catalog_versions')+' WHERE version=?').all(foreign),before);
 });
});

async function weatherFixture(h,{empty=false}={}){
 for(const part of ['values','formulas']){
  const row=h.snapshot.archive.registry[part].valueRanges.find(r=>r.range.startsWith("'Trips'")).values[1];
  row[3]='2099-01-01';row[4]='2099-01-02';row[14]='2098-12-31T16:00:00Z';row[15]='2099-01-02T16:00:00Z';
 }
 h.snapshot=prepareRegistrySnapshot(h.snapshot.archive);
 const digest=await registry(h);await h.owner.execute(packet(h,digest));
 const head=await createManagedCatalogStore(h.db,{validateRuntime:verifyManagedRuntime}).load('example');
 const info=h.snapshot.projection.trips.find(t=>t.key==='example'),context=await buildWeatherContext('example',info,head.payload.runtime);
 const first=context.locations[0];assert(first);
 const records=empty?[]:[{location:first.id,date:first.dates[0],kind:'climate',provider:'open-meteo-historical-forecast',payload:{hours:Array(24).fill(12.3),referenceYears:[2023,2024,2025],source:'Synthetic original climate source'},fetchedAt:null,issuedAt:null,receivedAt:1700000000000,refreshAfter:null}];
 return {v:1,operation:'weather-prepare',trip:'example',registrySnapshotDigest:digest,catalogPayloadDigest:await managedCatalogDigest(h.payload),records};
}
test('Prepared weather retains full source records and original nullable provenance; exact retry is zero-write',()=>run(async h=>{
 const p=await weatherFixture(h),r=await h.owner.execute(p);assert.equal(r.mode,'prepared');assert.equal(r.records,1);
 const saved=h.db.sqlite.prepare('SELECT * FROM weather_records').get();assert.equal(saved.revision,1);assert.equal(saved.received_at,p.records[0].receivedAt);assert.equal(saved.fetched_at,null);assert.equal(saved.issued_at,null);assert.deepEqual(JSON.parse(saved.payload_json),p.records[0].payload);
 const n=h.db.batches.length;const retry=await h.owner.execute(p);assert.equal(retry.reconciled,true);assert.equal(retry.recordsDigest,r.recordsDigest);assert.equal(h.db.batches.length,n);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_refresh').get().n,0);
}));
test('Absent weather history prepares an empty service without invented records or jobs',()=>run(async h=>{
 const p=await weatherFixture(h,{empty:true}),r=await h.owner.execute(p);assert.equal(r.records,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_records').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT mode FROM weather_services').get().mode,'prepared');const n=h.db.batches.length;await h.owner.execute(p);assert.equal(h.db.batches.length,n);
}));
test('Missing explicit migration intake provenance rejects before any weather mutation',()=>run(async h=>{
 const p=await weatherFixture(h);delete p.records[0].receivedAt;const n=h.db.batches.length;await assert.rejects(h.owner.execute(p),/bootstrap_weather_provenance/);assert.equal(h.db.batches.length,n);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_services').get().n,0);
}));
test('Prepared weather never overwrites active/paused/newer records or retry history',async()=>{
 for(const sql of ["UPDATE weather_services SET mode='active'","UPDATE weather_services SET mode='paused'",'UPDATE weather_records SET revision=revision+1',"INSERT INTO weather_refresh VALUES('example','sentinel',3,NULL,NULL,NULL,123,1)"])await run(async h=>{
  const p=await weatherFixture(h);await h.owner.execute(p);h.db.sqlite.exec(sql);const before=h.db.sqlite.prepare('SELECT * FROM weather_records').all(),jobs=h.db.sqlite.prepare('SELECT * FROM weather_refresh').all(),n=h.db.batches.length;await assert.rejects(h.owner.execute(p));assert.equal(h.db.batches.length,n);assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM weather_records').all(),before);assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM weather_refresh').all(),jobs);
 });
});
test('Initial weather native batch rejects racing rows/jobs and preserves their complete sentinel',async()=>{
 for(const kind of ['record','job'])await run(async h=>{
  const p=await weatherFixture(h),batch=h.db.batch;let injected=false,before;
  h.db.batch=async statements=>{
   if(!injected&&statements.some(s=>s.sql.startsWith('INSERT INTO weather_records'))){
    injected=true;
    if(kind==='job')h.db.sqlite.prepare("INSERT INTO weather_refresh VALUES('example','sentinel',3,NULL,NULL,NULL,123,1)").run();
    else h.db.sqlite.prepare("INSERT INTO weather_records VALUES('example','sentinel','2099-01-01','climate',1,8,'foreign','{}','{}',?,NULL,NULL,123,NULL,123)").run('f'.repeat(64));
    before=h.db.sqlite.prepare('SELECT * FROM '+(kind==='job'?'weather_refresh':'weather_records')).all();
   }
   return batch(statements);
  };
  await assert.rejects(h.owner.execute(p));assert.equal(injected,true);assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM '+(kind==='job'?'weather_refresh':'weather_records')).all(),before);assert.equal(h.db.sqlite.prepare('SELECT mode FROM weather_services').get().mode,'prepared');
 });
});
test('Weather import refuses catalog/Registry races at native batch and retains prepared marker only',async()=>{
 for(const sql of ["UPDATE registry_head SET mode='paused'",'UPDATE managed_catalog_heads SET revision=revision+1'])await run(async h=>{
  const p=await weatherFixture(h),batch=h.db.batch;let injected=false;h.db.batch=async statements=>{if(!injected&&statements.some(s=>s.sql.startsWith('INSERT INTO weather_records'))){injected=true;h.db.sqlite.exec(sql);}return batch(statements);};await assert.rejects(h.owner.execute(p));assert.equal(injected,true);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_records').get().n,0);
 });
});
test('Lost weather acknowledgement resumes exact records without duplicate writes or provider calls',()=>run(async h=>{
 const p=await weatherFixture(h),network=globalThis.fetch;globalThis.fetch=()=>{throw Error('providers forbidden');};
 try{let armed=false;h.db.afterBatch=()=>{if(h.db.sqlite.prepare('SELECT count(*) n FROM weather_records').get().n){armed=true;h.db.beforeRead=()=>{throw Error('lost weather response');};}};await assert.rejects(h.owner.execute(p));assert.equal(armed,true);h.db.beforeRead=null;h.db.afterBatch=null;const n=h.db.batches.length;assert.equal((await h.owner.execute(p)).reconciled,true);assert.equal(h.db.batches.length,n);}finally{globalThis.fetch=network;}
}));
test('Prepared forecast retains exact provider payload and timestamps without trimming extra dates',()=>run(async h=>{
 const p=await weatherFixture(h),r=p.records[0],date=r.date;
 Object.assign(r,{kind:'forecast',provider:'open-meteo-forecast',fetchedAt:r.receivedAt-1000,issuedAt:r.receivedAt-2000,payload:{timezone:'Asia/Singapore',latitude:35,longitude:135,daily_units:{temperature_2m_min:'°C',temperature_2m_max:'°C'},hourly_units:{temperature_2m:'°C',precipitation_probability:'%'},daily:{time:[date],temperature_2m_min:[10],temperature_2m_max:[20],weather_code:[0]},hourly:{time:Array.from({length:24},(_,i)=>date+'T'+String(i).padStart(2,'0')+':00'),temperature_2m:Array(24).fill(15),precipitation_probability:Array(24).fill(0)}}});
 const invalid=copy(p);invalid.records[0].payload.daily.time.push('2099-01-03');const n=h.db.batches.length;await assert.rejects(h.owner.execute(invalid),/bootstrap_weather_provenance/);assert.equal(h.db.batches.length,n);
 await h.owner.execute(p);const row=h.db.sqlite.prepare('SELECT * FROM weather_records').get();assert.deepEqual(JSON.parse(row.payload_json),r.payload);assert.equal(row.fetched_at,r.fetchedAt);assert.equal(row.issued_at,r.issuedAt);
}));
test('Weather record transaction failure rolls back and retries the prepared marker safely',()=>run(async h=>{
 const p=await weatherFixture(h),batch=h.db.batch;
 h.db.batch=async statements=>{if(statements.some(s=>s.sql.startsWith('INSERT INTO weather_records')))h.db.failAt=1;return batch(statements);};
 await assert.rejects(h.owner.execute(p));assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_records').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT mode FROM weather_services').get().mode,'prepared');
 h.db.batch=batch;h.db.failAt=null;assert.equal((await h.owner.execute(p)).records,1);
}));
test('Weather final coherent snapshot rejects late record/lifecycle changes on zero-write retry',async()=>{
 for(const sql of ['UPDATE weather_records SET revision=2',"UPDATE weather_services SET mode='active'",'UPDATE managed_catalog_heads SET revision=2',"INSERT INTO weather_refresh VALUES('example','late',3,NULL,NULL,NULL,1,1)"])await run(async h=>{
  const p=await weatherFixture(h);await h.owner.execute(p);const n=h.db.batches.length;let injected=false;
  h.db.beforeRead=query=>{if(!injected&&query.includes('/* bootstrap_weather_final */')){injected=true;h.db.sqlite.exec(sql);}};
  await assert.rejects(h.owner.execute(p),/bootstrap_conflict/);assert.equal(injected,true);assert.equal(h.db.batches.length,n);
 });
});
test('Shared weather context excludes home labels and preserves destination arrival/departure dates',async()=>{
 const info={start:'2026-12-25',end:'2027-01-01',timezone:'Asia/Shanghai',status:'Upcoming'},days=[{date:'2026-12-25',title:'Arrival'},{date:'2026-12-31',title:'Departure'},{date:'2027-01-01',title:'Home'}];
 for(const labels of [['Singapore','Home'],['Home','新加坡'],['CHANGI','Home'],['Home','樟宜']]){
  const runtime={days,sections:{weather:{'2026-12-25':['Fuzhou','福州',26.08,119.3],'2026-12-31':['Xiamen','厦门',24.48,118.09],'2027-01-01':[...labels,1.36,103.82]}}};
  const before=copy(runtime),context=await buildWeatherContext('example',info,runtime);
  assert.deepEqual(context.locations.flatMap(l=>l.dates),['2026-12-25','2026-12-31']);assert.equal(context.locations.some(l=>l.latitude===1.36),false);assert.deepEqual(runtime,before);
 }
});
test('Prepared bootstrap refuses a home weather record and retains its complete catalog history',()=>run(async h=>{
 const runtime=copy(h.payload.runtime);runtime.sections.weather['2099-01-02']=['Singapore','新加坡',1.36,103.82];
 const history={source:'Open-Meteo Historical Forecast API',referenceSeasons:[2023,2024,2025],hoursByDate:{'2099-01-02':Array(24).fill(27)}};runtime.sections.weatherHistory=history;
 h.payload=prepareManagedPayload(runtime,{trip:'example',includePublicFlightDetails:true});const p=await weatherFixture(h);
 const homeId='location-'+(await registryDigest([1.36,103.82,'Asia/Singapore'])).slice(0,24),bad=copy(p);bad.records=[{...bad.records[0],location:homeId,date:'2099-01-02',payload:{hours:history.hoursByDate['2099-01-02'],referenceYears:history.referenceSeasons,source:history.source}}];
 const n=h.db.batches.length;await assert.rejects(h.owner.execute(bad),/bootstrap_weather_target/);assert.equal(h.db.batches.length,n);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_services').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_refresh').get().n,0);
 assert.equal((await h.owner.execute(p)).records,1);const catalog=await createManagedCatalogStore(h.db,{validateRuntime:verifyManagedRuntime}).load('example');assert.deepEqual(catalog.payload.runtime.sections.weatherHistory,history);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_records WHERE date=?').get('2099-01-02').n,0);
}));
