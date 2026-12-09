import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRuntime} from '../worker/index.mjs';
import {createMealCatalog,mealCatalogFlag} from '../worker/meal-catalog.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
import {handleVotes} from '../worker/results.mjs';
import {createRegistryOwner,createRegistryStore,registryDigest} from '../worker/registry.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {verifyManagedRuntime} from '../worker/managed-validation.mjs';
import {createD1Store,hashJSON} from '../worker/d1-store.mjs';
const require=createRequire(import.meta.url),{tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{prepareManagedPayload}=require('../scripts/managed-catalog-source.cjs');
const copy=value=>structuredClone(value),trip='example';
async function fixture({empty=false,disabledMeals=false}={}){
 const db=createMockD1();for(const file of ['0002_sync_services.sql','0003_managed_catalog.sql','0004_preferences.sql','0005_weather.sql','0006_rates.sql','0007_registry.sql','0009_catalog_provenance.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
 const runtime=JSON.parse(JSON.stringify(projectExport({trips:{example:importTrip(tripRows(0),trip)}}).trips.example));runtime.sections.bookings.flights=[];
 runtime.sections.overview.participants=[{id:'alex',name:['Alex','亚力']},{id:'bea',name:['Bea','小贝']}];runtime.sections.overview.places=['Useful reading','有用的文章'];
 runtime.sections.overview.dataFeed={endpoint:'https://script.google.com/macros/s/synthetic_managed_d1_catalog_000000/exec'};
 const date=runtime.days[1].date;
 delete runtime.sections.overview.quiz;runtime.sections.quiz={};
 if(!empty){
  const stop=runtime.days[1].stops[0],id=stop.id;
  runtime.sections.route[date].stops[0]={...runtime.sections.route[date].stops[0],sourceId:id,meal:'lunch',timing:{start:'12:00',minutes:90}};
  for(const meal of ['lunch','dinner'])runtime.sections.route[date][meal]={id:meal==='lunch'?id:'dinner-example',...(meal==='lunch'?{meal}:{}),timing:{start:meal==='lunch'?'12:00':'18:00',minutes:90},suggestedStart:meal==='lunch'?'12:00':'18:00',city:['City','城市'],...(meal==='lunch'?{origin:['Nearby','附近'],intro:['Choose a restaurant','选择餐厅'],directionLabel:['Directions','路线']}:{}),groups:[[['Food','食物'],[{id:'choice-'+meal,name:['Meal','用餐'],dish:['Local food','本地菜'],queue:['',''],source:'https://example.invalid/'+meal},{id:'other-'+meal,name:['Another meal','另一餐'],dish:['Local food','本地菜'],queue:['',''],source:'https://example.invalid/other-'+meal}]]]};
 }
 const sourceId='synthetic_registry_1234567890',projection={trips:[{key:trip,code:'TEST',name:'Test trip',nameZh:'测试旅行',start:runtime.days[0].date,end:runtime.days.at(-1).date,spreadsheet:'synthetic_book',filename:'',flag:'',timezone:'Asia/Tokyo',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'}],users:[{id:'bea',name:'Updated Bea',nameZh:'更新小贝',portrait:''},{id:'alex',name:'Updated Alex',nameZh:'更新亚力',portrait:''}],media:[],routes:[{trip,sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book',registry:sourceId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:null,quiz:'Disabled',lunch:disabledMeals?'Disabled':'Enabled',dinner:disabledMeals?'Disabled':'Enabled',reviewState:'Reviewed'}],memberships:[{trip,user:'bea',order:1,participation:'unconfirmed'},{trip,user:'alex',order:2,participation:'attended'}]};
 const archive={projection:copy(projection),private:'PRIVATE_METADATA_MUST_NOT_LEAK'},snapshot={v:1,source:{registryId:sourceId,digest:await registryDigest(archive)},archive,projection};
 const owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:async value=>value.source.digest===await registryDigest(value.archive)&&await registryDigest(value.archive.projection)===await registryDigest(value.projection)});
 await owner.prepare(snapshot,{expectedRevision:null});await owner.transition({from:'prepared',to:'active',expectedRevision:0});
 const catalog=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),payload=prepareManagedPayload(runtime,{trip}),prepared=await catalog.commit(trip,null,payload);
 const head=await catalog.setMode(trip,{revision:prepared.revision,sourceRevision:prepared.source.revision,managedRevision:prepared.managed.revision},'active');
 const provenance=createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});await provenance.bind(trip,{catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:1,provenanceRevision:null},{feedRevision:'f'.repeat(64),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'});
 const resultStore=createD1Store(db);
 for(const scope of ['votes-lunch','votes-dinner']){
  const state={v:1,rows:[],resetEpoch:2};
  await resultStore.commit(scope,trip,null,state);db.sqlite.prepare('INSERT INTO app_sync_services VALUES(?,?,?,?,?,?,?,?)').run(trip,scope,'active',await hashJSON(state),'b'.repeat(64),JSON.stringify(scope==='votes-lunch'?['old-example']:[]),new Date().toISOString(),new Date().toISOString());
 }
 const h={db,runtime,payload,catalog,owner,resultStore,date,assets:0,google:0};
 h.env={MEAL_CATALOG_D1:'active',TRAVEL_DB:db,ASSETS:{fetch:async()=>{h.assets++;throw Error('Assets unavailable');}}};
 h.handler=createRuntime({catalogProvider:{load:async()=>{h.google++;throw Error('Google unavailable');}}});
 h.request=(path,options)=>h.handler(new Request('https://travel.test'+path,options),h.env);
 h.get=path=>h.request(path);return h;
}
function journey(name,fn,options){test(name,async()=>{const h=await fixture(options);try{await fn(h);}finally{h.db.close();}});}
const resultPath=meal=>'/api/trips/'+trip+'/votes/'+meal,getPath=meal=>resultPath(meal)+'?v=2&trip='+trip+'&meal='+meal;
const post=(h,meal,body)=>h.request(resultPath(meal),{method:'POST',headers:{Origin:'https://travel.test'},body:JSON.stringify(body)});
const bodyFor=(meal,read)=>({v:2,trip,meal,date:read.catalog[0].date,fingerprint:read.catalog[0].fingerprint,player:'bea',choice:[read.catalog[0].options[0]],before:0,request:crypto.randomUUID(),resetEpoch:read.resetEpoch});
test('independent meal flag accepts only undefined/inactive/active',()=>{assert.equal(mealCatalogFlag({}),false);assert.equal(mealCatalogFlag({MEAL_CATALOG_D1:'inactive'}),false);assert.equal(mealCatalogFlag({MEAL_CATALOG_D1:'active'}),true);for(const value of ['true','Active',true,null,0])assert.throws(()=>mealCatalogFlag({MEAL_CATALOG_D1:value}));});
journey('cold native meal loader composes Registry participants with no quiz requirement or external access',async h=>{
 const before=h.db.batches.length,loaded=await createMealCatalog(h.db).load(trip);assert.deepEqual(Object.keys(loaded).sort(),['entry','runtime']);assert.equal(loaded.entry.key,trip);assert.equal(loaded.runtime.sections.overview.quiz,undefined);assert.deepEqual(loaded.runtime.sections.overview.participants.map(p=>[p.id,p.name[0]]),[['bea','Updated Bea'],['alex','Updated Alex']]);assert(Object.isFrozen(loaded.runtime));assert.equal(h.db.batches.length,before);assert.equal(h.assets,0);assert.equal(h.google,0);
});
for(const meal of ['lunch','dinner'])journey(meal+' cold GET+POST retains exact protocol, ACK, reset epoch and idempotent realSQLite result',async h=>{
 const loaded=await createMealCatalog(h.db).load(trip),direct=await(await handleVotes(new Request('https://travel.test'+getPath(meal)),{trip,meal,store:h.resultStore,config:loaded.runtime})).json();
 const response=await h.get(getPath(meal)),read=await response.json();assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(read,direct);assert.equal(read.catalog.length,1);assert.equal(read.resetEpoch,2);assert.equal(read.meal,meal);
 const other=await h.resultStore.load('votes-'+(meal==='lunch'?'dinner':'lunch'),trip),body=bodyFor(meal,read),first=await(await post(h,meal,body)).json();assert.equal(first.ok,true);assert.deepEqual(first.ack,{request:body.request,date:body.date,player:body.player,fingerprint:body.fingerprint,revision:1});assert.equal(first.resetEpoch,2);
 const saved=await h.resultStore.load('votes-'+meal,trip),batches=h.db.batches.length;assert.equal(saved.state.rows.length,1);assert.equal(saved.state.resetEpoch,2);assert.deepEqual(saved.state.rows[0].slice(0,5),[trip,body.date,body.fingerprint,body.player,JSON.stringify(body.choice)]);assert.deepEqual(await(await post(h,meal,body)).json(),first);assert.equal(h.db.batches.length,batches);assert.deepEqual(await h.resultStore.load('votes-'+(meal==='lunch'?'dinner':'lunch'),trip),other);
 const reloaded=await(await h.get(getPath(meal))).json();assert.equal(reloaded.votes.length,1);assert.deepEqual(reloaded.votes[0].choice,body.choice);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('lunch verified routing alias retains existing row identity and remains isolated from dinner',async h=>{
 const read=await(await h.get(getPath('lunch').replace('trip=example','trip=old-example'))).json();assert.equal(read.ok,true);const body={...bodyFor('lunch',read),trip:'old-example'},result=await(await post(h,'lunch',body)).json();assert.equal(result.ok,true);assert.equal((await h.resultStore.load('votes-lunch',trip)).state.rows[0][0],'old-example');assert.equal((await(await h.get(getPath('dinner').replace('trip=example','trip=old-example'))).json()).ok,false);assert.equal(h.assets,0);assert.equal(h.google,0);
});
for(const meal of ['lunch','dinner'])journey(meal+' stale/unknown/mismatched/epoch requests never force Google or mutate results',async h=>{
 const read=await(await h.get(getPath(meal))).json(),body=bodyFor(meal,read),before=await h.resultStore.load('votes-'+meal,trip),batches=h.db.batches.length;
 for(const changed of [{...body,fingerprint:'stale'},{...body,player:'unknown'},{...body,choice:['unknown']},{...body,resetEpoch:1},{...body,meal:meal==='lunch'?'dinner':'lunch'}]){const reply=await(await post(h,meal,changed)).json();assert.equal(reply.ok,false);}
 assert.deepEqual(await h.resultStore.load('votes-'+meal,trip),before);assert.equal(h.db.batches.length,batches);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('empty managed meal catalog remains honest with disabled legacy meal registration and preserved historical rows',async h=>{
 const before={};for(const meal of ['lunch','dinner']){const scope='votes-'+meal,old=await h.resultStore.load(scope,trip);before[meal]=await h.resultStore.commit(scope,trip,old.revision,{...old.state,rows:[[trip,'2098-01-01','old','alex','[]',1,'historical-request-0001','a'.repeat(64),'2098-01-01T00:00:00.000Z']]});}
 for(const meal of ['lunch','dinner']){const read=await(await h.get(getPath(meal))).json();assert.equal(read.ok,true);assert.deepEqual(read.catalog,[]);assert.deepEqual(read.votes,[]);assert.equal(read.resetEpoch,2);assert.deepEqual(await h.resultStore.load('votes-'+meal,trip),before[meal]);}
 assert.equal(h.assets,0);assert.equal(h.google,0);
},{empty:true,disabledMeals:true});
journey('absent/inactive meal flag keeps old asset/provider behavior exactly, without D1 catalog queries',async h=>{
 h.env.ASSETS.fetch=async()=>{h.assets++;return Response.json({sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime}});};let forces=0;h.handler=createRuntime({catalogProvider:{load:async(data,{force})=>{h.google++;if(force)forces++;return data;}}});
 for(const value of [undefined,'inactive']){if(value===undefined)delete h.env.MEAL_CATALOG_D1;else h.env.MEAL_CATALOG_D1=value;const before=h.db.queries.length;assert.equal((await(await h.get(getPath('dinner'))).json()).ok,true);assert(!h.db.queries.slice(before).some(q=>q.sql.includes('managed_catalog')));}
 const read=await(await h.get(getPath('dinner'))).json(),bad={...bodyFor('dinner',read),fingerprint:'stale'};assert.equal((await(await post(h,'dinner',bad)).json()).ok,false);assert.equal(forces,1);assert(h.assets>0);assert(h.google>0);
});
journey('meal ownership changes neither quiz route nor discovery capability schema',async h=>{
 h.env.ASSETS.fetch=async()=>Response.json({sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime}});const active=await(await h.get('/api/sync/config?trip=example&v=2')).json();assert.deepEqual(active.capabilities,{registry:false,content:false,preferences:false,rates:false,weather:false});assert.deepEqual(active.services,{expenses:false,quiz:false,lunch:true,dinner:true});delete h.env.MEAL_CATALOG_D1;assert.deepEqual(await(await h.get('/api/sync/config?trip=example&v=2')).json(),active);assert.equal((await h.get('/api/trips/example/quiz-catalog')).status,404);
});
for(const sql of ["UPDATE managed_catalog_heads SET mode='prepared'","UPDATE managed_catalog_heads SET mode='paused'",'DELETE FROM managed_catalog_heads',"UPDATE registry_head SET mode='paused'",'DELETE FROM registry_head','DELETE FROM managed_catalog_provenance',"UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'","UPDATE managed_catalog_chunks SET data='corrupt'"] )journey('bad authoritative catalog must not become empty ballots or fallback: '+sql,async h=>{
 h.db.sqlite.exec(sql);const batches=h.db.batches.length;for(const meal of ['lunch','dinner']){const response=await h.get(getPath(meal));assert.equal(response.status,503);assert.deepEqual(await response.json(),{v:1,ok:false,error:'service_unavailable'});assert.equal((await post(h,meal,{})).status,503);}assert.equal(h.db.batches.length,batches);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('active result service remains required; prepared/paused/missing heads never seed empty results',async h=>{
 for(const sql of ["UPDATE app_sync_services SET mode='prepared'","UPDATE app_sync_services SET mode='paused'",'DELETE FROM app_state_heads']){h.db.sqlite.exec('SAVEPOINT result_state');try{h.db.sqlite.exec(sql);const before=h.db.batches.length,response=await h.get(getPath('lunch')),body=await response.json();assert.equal(body.ok,false);assert(['service_not_active','migration_paused','migration_incomplete'].includes(body.error));assert.equal(h.db.batches.length,before);}finally{h.db.sqlite.exec('ROLLBACK TO result_state');h.db.sqlite.exec('RELEASE result_state');}}
 assert.equal(h.assets,0);assert.equal(h.google,0);
});
const driftSQL=['UPDATE registry_head SET revision=revision+1',"UPDATE registry_head SET mode='paused'",'UPDATE managed_catalog_heads SET revision=revision+1',"UPDATE managed_catalog_heads SET mode='paused'","UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'","UPDATE registry_snapshots SET source_hash='"+'0'.repeat(64)+"'"];
journey('final coherent native snapshot rejects catalog/Registry/provenance drift after shared validation',async h=>{
 for(const sql of driftSQL){h.db.sqlite.exec('SAVEPOINT drift');let count=0;h.db.beforeRead=query=>{if(query.includes('v.checksum AS catalog_checksum')&&++count===2)h.db.sqlite.exec(sql);};try{await assert.rejects(createMealCatalog(h.db).load(trip),/meal_catalog_unavailable/);assert.equal(count,2);}finally{h.db.beforeRead=null;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
journey('asynchronous provenance hashing cannot return mixed authority',async h=>{
 const original=crypto.subtle.digest.bind(crypto.subtle);for(const sql of driftSQL){h.db.sqlite.exec('SAVEPOINT drift');let hit=false;crypto.subtle.digest=async(algorithm,bytes)=>{const hash=await original(algorithm,bytes);if(!hit&&new TextDecoder().decode(bytes).includes('"boundRegistryRevision"')){hit=true;h.db.sqlite.exec(sql);}return hash;};try{await assert.rejects(createMealCatalog(h.db).load(trip),/meal_catalog_unavailable/);assert.equal(hit,true);}finally{crypto.subtle.digest=original;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
journey('native final snapshot is the last await: no later validation, reads, network or writes',async h=>{
 const native=h.db.prepare,original=crypto.subtle.digest.bind(crypto.subtle),oldFetch=globalThis.fetch;let count=0,final=false;h.db.prepare=sql=>{assert(!final);const statement=native(sql),all=statement.all;statement.all=async function(){const result=await all.call(this);if(sql.includes('v.checksum AS catalog_checksum')&&++count===2)final=true;return result;};return statement;};crypto.subtle.digest=async(...args)=>{assert(!final);return original(...args);};globalThis.fetch=()=>{throw Error('Network forbidden');};const before=h.db.batches.length;try{assert.equal((await createMealCatalog(h.db).load(trip)).entry.key,trip);assert.equal(final,true);assert.equal(h.db.batches.length,before);}finally{h.db.prepare=native;crypto.subtle.digest=original;globalThis.fetch=oldFetch;}
});
journey('active meal GET and rejected/accepted POST run with all network/providers/assets forbidden',async h=>{
 const original=globalThis.fetch;globalThis.fetch=()=>{throw Error('Network forbidden');};try{for(const meal of ['lunch','dinner']){const read=await(await h.get(getPath(meal))).json();assert.equal(read.ok,true);const body=bodyFor(meal,read);assert.equal((await(await post(h,meal,body)).json()).ok,true);assert.equal((await(await post(h,meal,{...body,request:crypto.randomUUID(),fingerprint:'stale'})).json()).ok,false);}}finally{globalThis.fetch=original;}assert.equal(h.google,0);assert.equal(h.assets,0);
});
journey('meal flag takes precedence over global app composition without changing its authority flags',async h=>{
 h.handler=createRuntime({catalogProvider:{load:()=>{throw Error('Provider forbidden');}},appServicesFactory:()=>({flags:{REGISTRY_D1:true,MANAGED_CONTENT_D1:true},entry:()=>{throw Error('Global route forbidden');},load:()=>{throw Error('Global content forbidden');},composeRoster:()=>{throw Error('Global roster forbidden');}})});for(const meal of ['lunch','dinner'])assert.equal((await(await h.get(getPath(meal))).json()).ok,true);assert.equal(h.google,0);assert.equal(h.assets,0);
});
journey('invalid flag rejects before DB/assets/provider and does not silently retain Google behavior',async h=>{
 for(const value of ['Active',true,null,0]){h.env.MEAL_CATALOG_D1=value;const before=h.db.queries.length;assert.equal((await h.get(getPath('lunch'))).status,503);assert.equal(h.db.queries.length,before);}assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('website review and unchanged source/roster provenance required even when legacy meals are Disabled',async h=>{
 const head=await createRegistryStore(h.db).status(),{snapshot}=await h.owner.readArchiveSnapshot({revision:head.snapshotRevision});snapshot.projection.routes[0].reviewState='Paused';snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);await h.owner.commit(snapshot,{expectedRevision:head.revision});for(const meal of ['lunch','dinner'])assert.equal((await h.get(getPath(meal))).status,503);assert.equal(h.assets,0);assert.equal(h.google,0);
},{empty:true,disabledMeals:true});
journey('coherent newer Registry roster composes under existing valid provenance without requiring a source rewrite',async h=>{
 const head=await createRegistryStore(h.db).status(),{snapshot}=await h.owner.readArchiveSnapshot({revision:head.snapshotRevision});snapshot.projection.users[0].name='Another current name';snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);await h.owner.commit(snapshot,{expectedRevision:head.revision});const loaded=await createMealCatalog(h.db).load(trip);assert.equal(loaded.runtime.sections.overview.participants[0].name[0],'Another current name');for(const meal of ['lunch','dinner'])assert.equal((await(await h.get(getPath(meal))).json()).ok,true);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('unknown trip never falls back to shipped or live source configuration',async h=>{
 const before=h.db.batches.length,response=await h.get('/api/trips/unknown/votes/lunch?v=2&trip=unknown&meal=lunch');assert.equal(response.status,503);assert.equal(h.db.batches.length,before);assert.equal(h.assets,0);assert.equal(h.google,0);
});
