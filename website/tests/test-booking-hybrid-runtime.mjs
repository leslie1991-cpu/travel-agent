// Synthetic real-SQLite acceptance; no Google, remote writes or real records.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createAppServices} from '../worker/app-services.mjs';
import {createBookingSource} from '../worker/booking-source.mjs';
import {createRegistryOwner,registryDigest} from '../worker/registry.mjs';
import {createTripSourceOwner} from '../worker/trip-source-owner.mjs';
import {createTripRuntimeBinding,tripRuntimeBindingSchema} from '../worker/trip-runtime-binding.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {verifyManagedRuntime} from '../worker/managed-validation.mjs';
import {createBookingRecords} from '../worker/booking-records.mjs';
const require=createRequire(import.meta.url),sources=require('../scripts/trip-source-store.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),booking=require('../scripts/booking-source.cjs'),authority=require('../scripts/booking-source-authority.cjs'),{tripRows}=require('./fixtures/site.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const trip='example',secret='1'.repeat(64),otherSecret='2'.repeat(64),copy=structuredClone;
const proof={feedRevision:'f'.repeat(64),checkedAt:'2026-12-10T14:00:00.000Z',changedAt:'2026-12-10T13:00:00.000Z'},evidence={evidenceDigest:digest('synthetic evidence'),reviewDigest:digest('synthetic independent review')};
const catalogExpected=c=>({revision:c.revision,version:c.version,checksum:c.checksum,runtimeChecksum:c.runtimeChecksum,sourceRevision:c.source.revision,managedRevision:c.managed.revision,mode:c.mode});
function packet(privateValue){
 const rows=tripRows(0),overview=rows.find(r=>r[11]==='overview'),o=JSON.parse(overview[12]);o.participants=[{id:'alex',name:['Original Alex','原亚力']}];overview[12]=JSON.stringify(o);
 const b=rows.find(r=>r[11]==='bookings'),v=JSON.parse(b[12]);v.hotel.paymentMethod=privateValue;b[12]=JSON.stringify(v);
 const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'],stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,trip)])),{manifest,tables}=reader.prepare(rows,trip,stages);
 return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:{Users:[require('../scripts/registry-users.cjs').headers.Users,['alex','Original Alex','原亚力','']],'Profile media':[require('../scripts/registry-users.cjs').headers['Profile media']]},linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])}));
}
async function fixture(){
 const db=createMockD1();for(const name of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+name,import.meta.url),'utf8'));db.sqlite.exec(sources.schema);db.sqlite.exec(tripRuntimeBindingSchema);
 const sourcePacket=packet('NATIVE_BOOKING_PRIVATE'),archivePacket=packet('TYPED_ARCHIVE_PRIVATE'),registryId='synthetic_registry_1234567890';
 const projection={trips:[{key:trip,code:'TEST',name:'Test trip',nameZh:'测试旅行',start:'2099-01-01',end:'2099-01-02',spreadsheet:'synthetic_book',filename:'',flag:'',timezone:'Asia/Tokyo',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'}],users:[{id:'alex',name:'Current Alex',nameZh:'现亚力',portrait:''}],media:[],routes:[{trip,sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book',registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(sourcePacket.manifest),finance:null,quiz:'Enabled',lunch:'Enabled',dinner:'Enabled',reviewState:'Reviewed'}],memberships:[{trip,user:'alex',order:1,participation:'unconfirmed'}]};
 const archive={projection:copy(projection),private:'REGISTRY_PRIVATE'},snapshot={v:1,source:{registryId,digest:await registryDigest(archive)},archive,projection};
 const registryOwner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:async v=>v.source.digest===await registryDigest(v.archive)&&await registryDigest(v.archive.projection)===await registryDigest(v.projection)});await registryOwner.prepare(snapshot,{expectedRevision:null});await registryOwner.transition({from:'prepared',to:'active',expectedRevision:0});
 const nativeOwner=createTripSourceOwner(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true}),source=sources.createTripSourceStore(db),catalog=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),binding=createTripRuntimeBinding(db);
 await nativeOwner.commit({v:1,trip,operationId:'native-source-0001',expected:{source:null,catalog:null},packet:sourcePacket,sourceProvenance:{v:1,trip,capturedAt:proof.checkedAt,sourceBinding:{workbook:'synthetic_book',manifestDigest:digest(sourcePacket.manifest)},...evidence},publicProvenance:proof,evidence,managed:{},includePublicFlightDetails:true,catalogProvenance:{registryRevision:1}});
 let bound=await binding.readBindingSnapshot(trip);await nativeOwner.setMode({v:1,trip,operationId:'native-mode-0001',expected:{source:{revision:bound.source.revision,version:bound.source.version,digest:bound.source.digest,publicDigest:bound.source.publicDigest},catalog:catalogExpected(bound.catalog),provenance:bound.provenance},mode:'active',evidence,includePublicFlightDetails:true});
 const current=await catalog.load(trip),context={registry:{trip,revision:1,digest:snapshot.source.digest},source:{workbook:'synthetic_book',manifestDigest:digest(archivePacket.manifest),capturedAt:proof.checkedAt},expectedHead:null,provenance:evidence,managed:{current:{v:1,trip,mode:current.mode,revision:current.revision,payload:current.payload}},includePublicFlightDetails:true};
 const bookingPacket=booking.prepare(archivePacket,context),typed=createBookingRecords(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true,validatePacket:(p,s,c)=>booking.verify(p,s,c),loadSource:async()=>({sourcePacket:archivePacket,context}),validateRuntime:verifyManagedRuntime,validateActivation:async()=>true});const typedHead=await typed.commit(bookingPacket,{provenance:proof});assert.equal(typedHead.mode,'prepared');
 db.sqlite.prepare('INSERT INTO app_state_heads VALUES(?,?,?,?,?,?,?)').run('quiz',trip,2,'preserved-epoch2','a'.repeat(64),1,1);
 const config={v:1,trips:{[trip]:'active'}},env={REGISTRY_D1:'active',MANAGED_CONTENT_D1:'active',BOOKINGS_D1:'active',TRIP_RUNTIME_D1:JSON.stringify(config)};
 return {db,source,catalog,binding,typed,typedHead,sourcePacket,archivePacket,env,config,app:()=>createAppServices(db,env),service:()=>createBookingSource(db,{enabled:true,secret,forbiddenSecrets:[otherSecret],authority:config})};
}
function request({token=secret,headers={}}={}){return new Request('https://travel.invalid/api/internal/bookings/trips/'+trip+'/source',{headers:{Authorization:'Bearer '+token,...headers}});}
const snapshot=db=>JSON.stringify(db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(({name})=>[name,db.sqlite.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()]));
let passed=0;async function run(name,fn){const h=await fixture();try{await fn(h);passed++;console.log('PASS '+name);}catch(e){e.message=name+': '+e.message;throw e;}finally{h.db.close();}}
await run('native app load/content use accepted whole-trip binding while typed booking remains prepared archive',async h=>{
 const before=snapshot(h.db),writes=h.db.batches.length,expected=(await h.catalog.load(trip)).payload.runtime,actual=await h.app().load(trip);const withoutRoster=r=>{r=copy(r);delete r.sections.overview.participants;return r;};assert.deepEqual(withoutRoster(actual),withoutRoster(expected));assert.deepEqual(actual.sections.overview.participants,[{id:'alex',name:['Current Alex','现亚力']}]);
 const content=await h.app().content(trip);assert.equal(content.mode,'active');assert.equal(content.runtime,undefined);assert.equal(content.participants,undefined);assert.deepEqual(content.bundle,(await h.catalog.load(trip)).payload.bundle);assert.equal(h.db.sqlite.prepare('SELECT mode FROM booking_heads').get().mode,'prepared');assert.equal(h.db.batches.length,writes);assert.equal(snapshot(h.db),before);assert(!h.db.queries.some(q=>q.sql.includes('FROM booking_heads b')));
});
await run('native private source keeps original native root and only accepted booking-owned projection',async h=>{
 const before=snapshot(h.db),source=await h.source.load(trip),response=await h.service().read(request()),raw=await response.text(),v=JSON.parse(raw);assert.equal(response.status,200);assert.equal(authority.verify(v),true);assert.equal(v.revision,source.revision);assert.equal(v.version,source.version);assert.deepEqual(v.sourceBinding,source.payload.provenance.sourceBinding);assert.notEqual(v.sourceBinding.manifestDigest,digest(h.archivePacket.manifest));assert(raw.includes('NATIVE_BOOKING_PRIVATE'));for(const text of ['TYPED_ARCHIVE_PRIVATE','REGISTRY_PRIVATE','ownerIntake','sourceProvenance','packetDigest','linkedFinance'])assert(!raw.includes(text));assert.deepEqual(Object.keys(v).sort(),['v','scope','trip','mode','revision','version','sourceBinding','bookingDigest','publicDigest','sections','families','digest'].sort());for(const n of ['Planning Items','Planning Sources','Deferred Items','Deferred Sources']){assert.equal(v.families.bookingRecords.tables[n].length,1);assert.deepEqual(v.families.bookingRecords.bindings.tables[n],{});}assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('vary'),'Authorization');assert.equal(response.headers.get('access-control-allow-origin'),null);assert.equal(snapshot(h.db),before);
});
await run('native source may never fall back to prepared or even active typed archive',async h=>{
 h.db.sqlite.exec("UPDATE booking_heads SET mode='active'");h.db.sqlite.exec('DELETE FROM trip_runtime_bindings');await assert.rejects(h.app().load(trip));await assert.rejects(h.app().content(trip));const r=await h.service().read(request());assert.notEqual(r.status,200);assert(!(await r.text()).includes('TYPED_ARCHIVE_PRIVATE'));
});
await run('unselected trip keeps strict typed booking guards for public and private reads',async h=>{
 h.config.trips[trip]='inactive';h.config.trips.other='active';h.env.TRIP_RUNTIME_D1=JSON.stringify(h.config);await assert.rejects(h.app().load(trip),/booking_unavailable/);await assert.rejects(h.app().content(trip),/booking_unavailable/);assert.equal((await h.service().read(request())).status,503);
 await h.typed.setMode(trip,{revision:h.typedHead.revision,digest:h.typedHead.bookingDigest},'active',{evidence:{}});assert((await h.app().load(trip)).days.length);assert.equal((await h.app().content(trip)).mode,'active');const response=await h.service().read(request()),raw=await response.text();assert.equal(response.status,200);assert(raw.includes('TYPED_ARCHIVE_PRIVATE'));assert(!raw.includes('NATIVE_BOOKING_PRIVATE'));
});
await run('dedicated-token and browser denials still happen before native database/source reads',async h=>{
 for(const options of [{token:otherSecret},{headers:{Origin:'https://travel.invalid'}},{headers:{'Sec-Fetch-Mode':'cors'}}]){const n=h.db.queries.length,r=await h.service().read(request(options));assert.equal(r.status,403);assert.equal(h.db.queries.length,n);}const n=h.db.queries.length,r=await createBookingSource(h.db,{enabled:true,secret,forbiddenSecrets:[secret],authority:h.config}).read(request());assert.equal(r.status,503);assert.equal(h.db.queries.length,n);
});
const drift=[['Registry pause',"UPDATE registry_head SET mode='paused'"],['Registry revision','UPDATE registry_head SET revision=revision+1'],['Registry snapshot digest',"UPDATE registry_snapshots SET discovery_hash='"+'0'.repeat(64)+"'"],['source','UPDATE trip_source_heads SET revision=revision+1'],['catalog','UPDATE managed_catalog_heads SET revision=revision+1'],['provenance',"UPDATE trip_runtime_bindings SET provenance_json='{}'"]];
for(const [label,sql] of drift)await run('native final binding catches '+label+' race after managed/public-source validation',async h=>{
 for(const kind of ['load','content','private']){h.db.sqlite.exec('SAVEPOINT drift');let reads=0;h.db.queries.length=0;h.db.beforeRead=query=>{if(query.includes('FROM trip_runtime_bindings b')&&++reads===4)h.db.sqlite.exec(sql);};try{if(kind==='private')assert.notEqual((await h.service().read(request())).status,200);else await assert.rejects(h.app()[kind](trip));assert.equal(reads,4);}finally{h.db.beforeRead=null;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
await run('native booking paths reject invalid Registry ancestry before private source projection',async h=>{
 for(const sql of ['UPDATE registry_head SET previous_revision=snapshot_revision',"INSERT INTO registry_snapshots SELECT revision+1,source_json,source_hash,archive_hash,archive_bytes,archive_chunks,projection_hash,discovery_hash,discovery_count FROM registry_snapshots; UPDATE registry_head SET revision=0,snapshot_revision=1"]){
  h.db.sqlite.exec('SAVEPOINT ancestry');h.db.sqlite.exec(sql);
  try{await assert.rejects(h.app().load(trip));await assert.rejects(h.app().content(trip));h.db.queries.length=0;assert.notEqual((await h.service().read(request())).status,200);assert(h.db.queries.every(q=>!/(?:FROM|JOIN) trip_source_chunks\b/.test(q.sql)));}
  finally{h.db.sqlite.exec('ROLLBACK TO ancestry');h.db.sqlite.exec('RELEASE ancestry');}
 }
});
await run('native private source corruption is refused rather than projecting arbitrary ledger/source fields',async h=>{
 h.db.sqlite.exec("UPDATE trip_source_chunks SET data='{}' WHERE position=0");const r=await h.service().read(request()),raw=await r.text();assert.equal(r.status,503);assert(raw.length<200);assert(!raw.includes('NATIVE_BOOKING_PRIVATE'));
});
await run('public native reads never inspect private source or booking packet chunks',async h=>{
 h.db.queries.length=0;await h.app().load(trip);await h.app().content(trip);assert(h.db.queries.every(q=>!/(?:FROM|JOIN) (?:trip_source_chunks|booking_chunks)\b/.test(q.sql)));
});
await run('final native binding fence has no later database read or asynchronous digest',async h=>{
 const prepare=h.db.prepare,original=crypto.subtle.digest.bind(crypto.subtle),oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('network forbidden');};
 try{for(const kind of ['load','content','private']){let reads=0,final=false;h.db.prepare=sql=>{assert(!final,'No read after final native fence');const stmt=prepare(sql),all=stmt.all;stmt.all=async function(){const value=await all.call(this);if(sql.includes('FROM trip_runtime_bindings b')&&++reads===4)final=true;return value;};return stmt;};crypto.subtle.digest=async(...args)=>{assert(!final,'No digest after final native fence');return original(...args);};if(kind==='private')assert.equal((await h.service().read(request())).status,200);else await h.app()[kind](trip);assert(final);h.db.prepare=prepare;crypto.subtle.digest=original;}}finally{h.db.prepare=prepare;crypto.subtle.digest=original;globalThis.fetch=oldFetch;}
});
console.log(JSON.stringify({suite:'booking-hybrid-native-runtime',passed,syntheticSQLite:true,remoteOperations:0}));
