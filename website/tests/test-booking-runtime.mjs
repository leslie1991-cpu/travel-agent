import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {compose} from '../worker/booking-runtime.mjs';
import {createBookingRecords} from '../worker/booking-records.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {createManagedRuntime} from '../worker/managed-runtime.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
const require=createRequire(import.meta.url),booking=require('../scripts/booking-source.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),{tripRows}=require('./fixtures/site.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),managed=require('../scripts/managed-catalog-source.cjs');
const copy=structuredClone,trip='example',registryDigest='a'.repeat(64),proof={feedRevision:'f'.repeat(64),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'};
const ce=h=>({revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision}),be=h=>({revision:h.revision,digest:h.bookingDigest}),minimal=h=>({v:1,trip,mode:h.mode,revision:h.revision,payload:h.payload});
const verifyRuntime=(runtime,context)=>managed.verifyManagedRuntime(runtime,context,{includePublicFlightDetails:true});
const expected=h=>({catalogRevision:h.revision,version:h.version,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,sourceDigest:h.source.digest,managedRevision:h.managed.revision,managedDigest:h.managed.digest,registryRevision:4,provenanceRevision:null});
function entity(rows){const families=reader.defaultFamilies(),names=['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'],stages=Object.fromEntries(names.map(n=>[n,families[n].prepare(rows,trip)])),{manifest,tables}=reader.prepare(rows,trip,stages);return JSON.parse(JSON.stringify({sourceFormat:'normalized-entity-tables-v1',manifest,tables,sharedProfiles:null,linkedFinance:JSON.parse(rows.find(r=>r[11]==='finances')[12])}));}
function ctx(source,catalog){return {registry:{trip,revision:4,digest:registryDigest},source:{workbook:'synthetic-workbook',manifestDigest:digest(source.manifest),capturedAt:'2026-12-09T00:00:00.000Z'},expectedHead:null,provenance:{evidenceDigest:digest('evidence'),reviewDigest:digest('review')},managed:{current:catalog?minimal(catalog):null},includePublicFlightDetails:true};}
const tables=['booking_heads','booking_versions','booking_chunks','booking_guards','managed_catalog_heads','managed_catalog_versions','managed_catalog_chunks','managed_catalog_provenance','managed_catalog_guards','registry_head','registry_snapshots','app_state_heads'];
const snapshot=db=>Object.fromEntries(tables.map(t=>[t,db.sqlite.prepare('SELECT * FROM '+t+' ORDER BY rowid').all().map(r=>({...r}))]));
let passed=0;
async function run(name,fn){
 const db=createMockD1();for(const file of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
 db.sqlite.prepare('INSERT INTO registry_snapshots VALUES(0,?,?,?,?,?,?,?,0)').run(JSON.stringify({registryId:'synthetic-registry',digest:registryDigest}),'b'.repeat(64),'c'.repeat(64),1,1,'d'.repeat(64),'e'.repeat(64));db.sqlite.exec("INSERT INTO registry_head VALUES(1,'active',4,0,NULL)");
 const rows=tripRows(0),source=entity(rows),initial=booking.prepare(source,ctx(source,null)),catalog=createManagedCatalogStore(db,{validateRuntime:verifyRuntime});let ch=await catalog.commit(trip,null,initial.public.managed);ch=await catalog.setMode(trip,ce(ch),'active');
 const provenance=createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});await provenance.bind(trip,expected(ch),proof);
 const context=ctx(source,ch),packet=booking.prepare(source,context),store=createBookingRecords(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true,validatePacket:(p,s,c)=>booking.verify(p,s,c),loadSource:async()=>({sourcePacket:source,context}),validateRuntime:verifyRuntime,validateActivation:async()=>true});let saved=await store.commit(packet,{provenance:proof});saved=await store.setMode(trip,be(saved),'active',{evidence:{}});
 const runtime=createManagedRuntime({enabled:true,store:catalog,validateRuntime:r=>managed.validatePublicRuntime(r,{trip,includePublicFlightDetails:true}),loadRegistry:async()=>({v:1,trip,mode:'active',revision:db.sqlite.prepare('SELECT revision FROM registry_head').get().revision,participants:[{id:'alex',name:['Alex','小亚']}]})});
 const loadManaged=t=>runtime.load(t),adapter=compose(db,{loadManaged});
 try{await fn({db,store,saved,catalog,provenance,runtime,loadManaged,adapter,packet});passed++;}catch(error){error.message=name+': '+error.message;throw error;}finally{db.close();}
}
const reject=promise=>assert.rejects(promise,error=>error.message==='booking_unavailable');
await run('native managed/catalog/provenance/Registry composition returns exact public envelope and writes nothing',async h=>{
 const before=snapshot(h.db),n=h.db.batches.length,expected=await h.loadManaged(trip);h.db.queries.length=0;const actual=await h.adapter.load(trip);assert.deepEqual(actual,expected);assert.equal(h.db.batches.length,n);assert.deepEqual(snapshot(h.db),before);assert.ok(Object.isFrozen(actual.runtime));
 for(const query of h.db.queries){assert.match(query.sql,/^SELECT /);assert.ok(!query.sql.includes('FROM booking_chunks'));assert.ok(!query.sql.includes('JOIN booking_chunks'));assert.ok(!query.sql.includes('SELECT *'));}
 const last=h.db.queries.at(-1).sql;for(const name of ['booking_heads','managed_catalog_heads','managed_catalog_versions','registry_head','registry_snapshots','managed_catalog_provenance'])assert.ok(last.includes(name));assert.equal(h.db.queries.filter(q=>q.sql.includes('FROM booking_heads b')).length,2);
 const raw=JSON.stringify(actual);for(const forbidden of ['private-metadata-payment','synthetic-workbook','packetDigest','bookingDigest','bookingRevision','bookingChecksum','contextDigest','boundRegistryRevision'])assert.ok(!raw.includes(forbidden));
});
await run('independent calls allow finance/catalog replacement while retaining exact private booking head',async h=>{
 const first=await h.adapter.load(trip),privateBefore=snapshot(h.db).booking_heads,ch=await h.catalog.load(trip),next=copy(ch.payload.runtime);next.sections.finances.byCategory.Flights+=1;
 const payload=managed.prepareManagedPayload(next,{trip,current:minimal(ch),includePublicFlightDetails:true}),updated=await h.catalog.commit(trip,ce(ch),payload);await h.provenance.bind(trip,expected(updated),proof);
 const second=await h.adapter.load(trip);assert.notEqual(second.version,first.version);assert.equal(second.runtime.sections.finances.byCategory.Flights,first.runtime.sections.finances.byCategory.Flights+1);assert.deepEqual(snapshot(h.db).booking_heads,privateBefore);assert.deepEqual(second.runtime.sections.bookings,first.runtime.sections.bookings);
});
await run('later Registry roster revision can reuse signed historical source evidence',async h=>{
 h.db.sqlite.exec('UPDATE registry_head SET revision=5');assert.equal((await h.adapter.load(trip)).rosterRevision,5);assert.equal(h.db.sqlite.prepare('SELECT bound_registry_revision FROM managed_catalog_provenance').get().bound_registry_revision,4);
});
for(const sql of ["UPDATE booking_heads SET mode='prepared'","UPDATE booking_heads SET mode='paused'",'DELETE FROM booking_heads','DELETE FROM booking_versions',"UPDATE managed_catalog_heads SET mode='prepared'","UPDATE managed_catalog_heads SET mode='paused'",'DELETE FROM managed_catalog_heads','DELETE FROM managed_catalog_versions',"UPDATE registry_head SET mode='prepared'","UPDATE registry_head SET mode='paused'",'DELETE FROM registry_head','DELETE FROM registry_snapshots','DELETE FROM managed_catalog_provenance'])await run('missing/inactive authority fails closed: '+sql,async h=>{h.db.sqlite.exec(sql);const before=snapshot(h.db),n=h.db.batches.length;await reject(h.adapter.load(trip));assert.equal(h.db.batches.length,n);assert.deepEqual(snapshot(h.db),before);});
for(const sql of ["UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'",'UPDATE managed_catalog_provenance SET source_revision=source_revision+1',"UPDATE managed_catalog_provenance SET checked_at='invalid'",'UPDATE managed_catalog_provenance SET bound_registry_revision=5',"UPDATE booking_heads SET booking_digest='"+'0'.repeat(64)+"'", "UPDATE booking_heads SET public_digest='"+'0'.repeat(64)+"'",'UPDATE booking_versions SET revision=100','UPDATE booking_versions SET registry_revision=100',"UPDATE registry_snapshots SET source_json='{}'"])await run('corrupt metadata/provenance rejected: '+sql,async h=>{h.db.sqlite.exec(sql);await reject(h.adapter.load(trip));});
await run('unaccepted booking projection from trusted-loader output is rejected',async h=>{const bad=compose(h.db,{loadManaged:async t=>{const value=await h.loadManaged(t);value.runtime.sections.bookings.flights[0].route='Unaccepted route';return value;}});await reject(bad.load(trip));});
await run('missing/inactive or mismatched managed envelope is rejected',async h=>{
 for(const change of [v=>null,v=>({v:1,trip,mode:'inactive'}),v=>({...v,trip:'other'}),v=>({...v,privatePacket:{evidence:'must not leak'}}),v=>({...v,rosterRevision:undefined}),v=>({...v,rosterRevision:5}),v=>({...v,revision:v.revision+1}),v=>({...v,source:{...v.source,digest:'0'.repeat(64)}}),v=>({...v,stored:{...v.stored,checksum:'0'.repeat(64)}})])await reject(compose(h.db,{loadManaged:async t=>change(await h.loadManaged(t))}).load(trip));
});
const drifts=["UPDATE booking_heads SET mode='paused'",'UPDATE booking_heads SET revision=revision+1',"UPDATE booking_heads SET booking_digest='"+'0'.repeat(64)+"'",'UPDATE booking_versions SET revision=revision+1','UPDATE managed_catalog_heads SET revision=revision+1',"UPDATE managed_catalog_heads SET mode='paused'",'UPDATE managed_catalog_versions SET source_revision=source_revision+1','UPDATE registry_head SET revision=revision+1',"UPDATE registry_head SET mode='paused'", "UPDATE registry_snapshots SET source_hash='"+'0'.repeat(64)+"'", "UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'", "UPDATE managed_catalog_provenance SET checked_at='2026-12-10T00:00:00.000Z'"];
await run('every authority drift while awaiting managed loader rejects',async h=>{
 for(const sql of drifts){h.db.sqlite.exec('SAVEPOINT drift');const adapter=compose(h.db,{loadManaged:async t=>{const value=await h.loadManaged(t);await Promise.resolve();h.db.sqlite.exec(sql);return value;}});await reject(adapter.load(trip));h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}
});
await run('booking projection hash and provenance signature awaits are covered by final joint snapshot',async h=>{
 const loaded=await h.loadManaged(trip),original=crypto.subtle.digest.bind(crypto.subtle);
 for(const boundary of [1,2])for(const sql of drifts){h.db.sqlite.exec('SAVEPOINT drift');let calls=0;crypto.subtle.digest=async(...args)=>{const result=await original(...args);if(++calls===boundary)h.db.sqlite.exec(sql);return result;};try{await reject(compose(h.db,{loadManaged:async()=>copy(loaded)}).load(trip));assert.equal(calls,2);}finally{crypto.subtle.digest=original;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
await run('last native query rejects drift introduced immediately before SQLite executes',async h=>{
 for(const sql of drifts){h.db.sqlite.exec('SAVEPOINT drift');let reads=0;h.db.beforeRead=query=>{if(query.includes('FROM booking_heads b')&&++reads===2)h.db.sqlite.exec(sql);};try{await reject(h.adapter.load(trip));assert.equal(reads,2);}finally{h.db.beforeRead=null;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
await run('no asynchronous verifier or authority read follows final native snapshot',async h=>{
 const loaded=await h.loadManaged(trip),native=h.db.prepare,original=crypto.subtle.digest.bind(crypto.subtle);let reads=0,final=false;
 h.db.prepare=sql=>{assert.ok(!final,'No read after final snapshot');const statement=native(sql),all=statement.all;statement.all=async function(){const result=await all.call(this);if(++reads===2)final=true;return result;};return statement;};
 crypto.subtle.digest=async(...args)=>{assert.ok(!final,'No digest after final snapshot');return original(...args);};try{assert.deepEqual(await compose(h.db,{loadManaged:async()=>copy(loaded)}).load(trip),loaded);assert.equal(final,true);}finally{h.db.prepare=native;crypto.subtle.digest=original;}
});
await run('no network, batch, mutation authority, private chunks or clock are required',async h=>{
 const oldFetch=globalThis.fetch,oldNow=Date.now,n=h.db.batches.length;globalThis.fetch=()=>{throw Error('network forbidden');};Date.now=()=>{throw Error('clock forbidden');};const db={prepare(sql){assert.match(sql,/^SELECT /);assert.ok(!/(?:FROM|JOIN) booking_chunks\b/.test(sql));return h.db.prepare(sql);}};
 try{assert.equal((await compose(db,{loadManaged:h.loadManaged}).load(trip)).trip,trip);assert.equal(h.db.batches.length,n);}finally{globalThis.fetch=oldFetch;Date.now=oldNow;}
});
await run('query failure, malformed response, invalid slug and loader failure are bounded unavailable errors',async h=>{
 for(const db of [{prepare(){throw Error('private SQL diagnostic');}},{prepare(){return {bind(){return {all:async()=>({success:false,results:[]})};}};}},{prepare(){return {bind(){return {all:async()=>({success:true,results:[{},{}]})};}};}}])await reject(compose(db,{loadManaged:h.loadManaged}).load(trip));
 for(const slug of ['',null,'../example','constructor','prototype','EXAMPLE'])await reject(h.adapter.load(slug));await reject(compose(h.db,{loadManaged:async()=>{throw Error('private loader diagnostic');}}).load(trip));
});
console.log(JSON.stringify({suite:'booking-runtime',passed}));
