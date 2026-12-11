import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRuntime} from '../worker/index.mjs';
import {createAppServices,appServiceFlags,WEATHER_REFRESH_MS} from '../worker/app-services.mjs';
import {createRegistryOwner,createRegistryStore,registryDigest} from '../worker/registry.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {verifyManagedRuntime} from '../worker/managed-validation.mjs';
import {createD1Store,hashJSON} from '../worker/d1-store.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
import {createWeatherCatalog} from '../worker/weather-catalog.mjs';
import {createWeatherService} from '../worker/weather.mjs';
const require=createRequire(import.meta.url),{tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{prepareManagedPayload}=require('../scripts/managed-catalog-source.cjs');
const copy=value=>structuredClone(value),trip='example';
async function fixture({quiz=true,portraits=false}={}){
 const db=createMockD1();for(const file of ['0002_sync_services.sql','0003_managed_catalog.sql','0004_preferences.sql','0005_weather.sql','0006_rates.sql','0007_registry.sql','0009_catalog_provenance.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
 const runtime=JSON.parse(JSON.stringify(projectExport({trips:{example:importTrip(tripRows(0),trip)}}).trips.example));runtime.sections.bookings.flights=[];
 runtime.sections.overview.participants=[{id:'alex',name:['Alex','亚力']},{id:'bea',name:['Bea','小贝']}];runtime.sections.overview.places=['Useful reading','有用的文章'];
 runtime.sections.overview.dataFeed={endpoint:'https://script.google.com/macros/s/synthetic_managed_d1_catalog_000000/exec'};
 runtime.sections.overview.quiz={id:'mixed',title:['Quiz','问答'],resultsEpoch:2,questions:Array.from({length:10},(_,i)=>({id:'q-'+i,prompt:['Question '+i,'问题 '+i],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']],answer:i%4,explanation:['Useful answer','有用的答案'],source:{section:'overview',path:'/places',label:['Reading','文章']}}))};
 if(!quiz)delete runtime.sections.overview.quiz;
 const date=runtime.days[1].date;
 for(const meal of ['dinner'])runtime.sections.route[date][meal]={...(meal==='lunch'?{meal}:{}),city:['City','城市'],groups:[[['Food','食物'],[{id:'choice',name:['Lunch','午餐'],source:'https://example.invalid/food'}]]]};
 const sourceId='synthetic_registry_1234567890',projection={trips:[{key:trip,code:'TEST',name:'Test trip',nameZh:'测试旅行',start:runtime.days[0].date,end:runtime.days.at(-1).date,spreadsheet:'synthetic_book',filename:'',flag:'',timezone:'Asia/Tokyo',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'}],users:[{id:'bea',name:'Updated Bea',nameZh:'更新小贝',portrait:''},{id:'alex',name:'Updated Alex',nameZh:'更新亚力',portrait:''}],media:[],routes:[{trip,sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book',registry:sourceId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:null,quiz:'Enabled',lunch:'Enabled',dinner:'Enabled',reviewState:'Reviewed'}],memberships:[{trip,user:'bea',order:1,participation:'unconfirmed'},{trip,user:'alex',order:2,participation:'attended'}]};
 if(portraits){projection.users.find(p=>p.id==='alex').portrait='alex-current';projection.media.push({id:'alex-current',url:'https://example.invalid/alex.jpg',alt:'Current Alex portrait',altZh:'亚力近照',credit:'Synthetic family',sourceUrl:'https://example.invalid/portraits'});}
 const archive={projection:copy(projection),private:'PRIVATE_METADATA_MUST_NOT_LEAK'},snapshot={v:1,source:{registryId:sourceId,digest:await registryDigest(archive)},archive,projection};
 const owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:async value=>value.source.digest===await registryDigest(value.archive)&&await registryDigest(value.archive.projection)===await registryDigest(value.projection)});
 await owner.prepare(snapshot,{expectedRevision:null});await owner.transition({from:'prepared',to:'active',expectedRevision:0});
 const catalog=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),payload=prepareManagedPayload(runtime,{trip}),prepared=await catalog.commit(trip,null,payload);
 const catalogHead=await catalog.setMode(trip,{revision:prepared.revision,sourceRevision:prepared.source.revision,managedRevision:prepared.managed.revision},'active');
 await createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true}).bind(trip,{catalogRevision:catalogHead.revision,version:catalogHead.version,runtimeChecksum:catalogHead.runtimeChecksum,sourceRevision:catalogHead.source.revision,sourceDigest:catalogHead.source.digest,managedRevision:catalogHead.managed.revision,managedDigest:catalogHead.managed.digest,registryRevision:1,provenanceRevision:null},{feedRevision:'f'.repeat(64),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'});
 const resultStore=createD1Store(db),engine=require('../src/shared-expenses.js')();
 for(const scope of ['expenses','quiz','votes-lunch','votes-dinner']){
  const state=scope==='expenses'?{ledger:engine.initial(trip,runtime.sections.overview.participants),migration:null}:{v:1,rows:[],...(scope==='quiz'?{resultsEpoch:2}:{resetEpoch:2})};
  await resultStore.commit(scope,trip,null,state);db.sqlite.prepare('INSERT INTO app_sync_services VALUES(?,?,?,?,?,?,?,?)').run(trip,scope,'active',await hashJSON(state),'b'.repeat(64),'[]',new Date().toISOString(),new Date().toISOString());
 }
 db.sqlite.prepare("INSERT INTO app_preference_services VALUES(?,'active')").run(trip);db.sqlite.prepare("INSERT INTO managed_rate_service VALUES(1,'active',?)").run('c'.repeat(64));db.sqlite.prepare("INSERT INTO weather_services VALUES(?,'active')").run(trip);
 const flags={REGISTRY_D1:'active',MANAGED_CONTENT_D1:'active',PREFERENCES_D1:'active',RATES_D1:'active',WEATHER_D1:'active'},h={db,runtime,payload,catalog,owner,resultStore,date,assets:0,google:0};
 h.env={...flags,TRAVEL_DB:db,ASSETS:{fetch:async()=>{h.assets++;throw Error('Assets unavailable');}}};
 h.handler=createRuntime({catalogProvider:{load:async()=>{h.google++;throw Error('Google unavailable');}}});
 h.request=(path,options)=>h.handler(new Request('https://travel.test'+path,options),h.env);
 h.get=path=>h.request(path);return h;
}
function journey(name,fn){test(name,async()=>{const h=await fixture();try{await fn(h);}finally{h.db.close();}});}
test('absent owner switches do not inspect a database; scoped preferences/weather permit private Registry context',()=>{assert.equal(createAppServices(null,{}),null);assert.throws(()=>appServiceFlags({REGISTRY_D1:'typo'}));assert.throws(()=>appServiceFlags({MANAGED_CONTENT_D1:'active'}));for(const key of ['PREFERENCES_D1','WEATHER_D1']){const flags=appServiceFlags({[key]:'active'});assert.equal(flags[key],true);assert.equal(flags.REGISTRY_D1,false);assert.equal(flags.MANAGED_CONTENT_D1,false);}});
function preferenceOnly(h){for(const key of ['REGISTRY_D1','MANAGED_CONTENT_D1','RATES_D1','WEATHER_D1'])delete h.env[key];}
function resultBytes(h){return JSON.stringify(['app_state_heads','app_state_chunks','app_state_guards','app_sync_services'].map(table=>[table,h.db.sqlite.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()]));}
journey('preferences-only cold reads and two-device saves use native identities without changing any result bytes',async h=>{
 preferenceOnly(h);const url='/api/trips/example/preferences',before=resultBytes(h),batches=h.db.batches.length;
 const read=await h.get(url+'?profile=alex'),first=await read.json();assert.equal(read.status,200);assert.equal(first.preferences,null);assert.equal(first.revision,null);assert.equal(h.db.batches.length,batches);
 const second=await(await h.get(url+'?profile=alex')).json();assert.deepEqual(second,first);
 const defaults={v:1,currency:'JPY',payer:'profile',basis:'person',network:'visa',rateMode:'card',fee:'0',fixedRates:{}},body={v:1,trip,profile:'alex',id:'first-device',revision:first.revision,preferences:defaults};
 const post=value=>h.request(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://travel.test'},body:JSON.stringify(value)});
 const saved=await post(body),ack=await saved.json();assert.equal(saved.status,200);assert.equal(ack.revision,0);assert.equal(ack.receipt.replayed,false);assert.deepEqual(ack.preferences,defaults);
 assert.equal((await(await post(body)).json()).receipt.replayed,true);
 const other=await(await h.get(url+'?profile=alex')).json();assert.deepEqual(other.preferences,defaults);
 const newer={...body,id:'second-device',revision:other.revision,preferences:{...defaults,network:'mastercard'}};assert.equal((await post(newer)).status,200);
 const stale=await post({...body,id:'stale-device',revision:second.revision});assert.equal(stale.status,409);assert.equal((await stale.json()).error,'preferences_stale');
 assert.deepEqual((await(await h.get(url+'?profile=alex')).json()).preferences,newer.preferences);
 assert.equal((await(await h.get(url+'?profile=bea')).json()).preferences,null);assert.equal(resultBytes(h),before);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('preferences-only rejects invalid and foreign writes without reading legacy assets or mutating results',async h=>{
 preferenceOnly(h);const url='/api/trips/example/preferences',before=resultBytes(h),batches=h.db.batches.length;
 assert.equal((await h.get(url+'?profile=unknown')).status,403);assert.equal((await h.get('/api/trips/unknown/preferences?profile=alex')).status,404);assert.equal((await h.get(url+'?profile=alex&extra=1')).status,400);
 assert.equal((await h.request(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://travel.test'},body:'{}'})).status,400);
 assert.equal((await h.request(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://other.test'},body:'{}'})).status,403);
 assert.equal(resultBytes(h),before);assert.equal(h.db.batches.length,batches);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('preferences-only leaves global endpoints closed and discovery and result routing on their existing source',async h=>{
 preferenceOnly(h);const before=resultBytes(h);
 // Old asset participants intentionally differ from the native Registry names/order.
 h.env.ASSETS.fetch=async()=>{h.assets++;return Response.json({sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime}});};
 h.handler=createRuntime({catalogProvider:{load:async()=>{h.google++;return copy(h.runtime);}}});
 for(const path of ['/api/registry','/api/trips/example/roster'])assert.equal((await h.get(path)).status,404);
 assert.equal((await h.get('/api/internal/registry/trips/example/website')).status,503);
 assert.equal(h.assets,0);assert.equal(h.google,0);
 const config=await(await h.get('/api/sync/config?trip=example&v=2')).json();assert.deepEqual(config.capabilities,{registry:false,content:false,preferences:true,rates:false,weather:false});assert.equal(h.assets,1);
 const expenses=await h.get('/api/trips/example/expenses?v=1&trip=example');assert.equal(expenses.status,200);assert.equal(h.assets,2);assert.equal(h.google,0);
 assert.equal((await h.get('/api/trips/example/quiz?v=2&trip=example')).status,200);assert.equal(h.assets,3);assert.equal(h.google,1);
 for(const path of ['/api/trips/example/content','/api/trips/example/weather'])assert.equal((await h.get(path)).status,404);
 assert.equal(resultBytes(h),before);
});
journey('preferences-only fails closed on paused or changing native authority without legacy fallback',async h=>{
 preferenceOnly(h);const before=resultBytes(h),batches=h.db.batches.length,url='/api/trips/example/preferences?profile=alex';
 h.db.sqlite.exec("UPDATE registry_head SET mode='paused'");assert.equal((await h.get(url)).status,503);
 h.db.sqlite.exec("UPDATE registry_head SET mode='active'");let changed=false;
 h.db.beforeRead=sql=>{if(!changed&&sql.includes('FROM registry_records')){changed=true;h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');}};
 assert.equal((await h.get(url)).status,503);assert.equal(changed,true);assert.equal(resultBytes(h),before);assert.equal(h.db.batches.length,batches);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('cold Google-off router discovery, quiz and meals use active D1 with no asset catalog dependency',async h=>{
 const writes=h.db.batches.length;
 assert.equal((await(await h.get('/api/sync/config?trip=example')).json()).services.quiz,true);
 for(const path of ['/quiz?v=2&trip=example','/votes/lunch?v=2&trip=example&meal=lunch','/votes/dinner?v=2&trip=example&meal=dinner','/expenses?v=1&trip=example']){
  const response=await h.get('/api/trips/example'+path);assert.equal(response.status,200);assert.equal((await response.json()).ok,true);assert.equal(response.headers.get('cache-control'),'private, no-store');
 }
 assert.equal(h.google,0);assert.equal(h.assets,0);assert.equal(h.db.batches.length,writes);
 const original=await(await h.get('/api/sync/config?trip=example')).json();assert.equal(original.capabilities,undefined);
 const extended=await(await h.get('/api/sync/config?trip=example&v=2')).json();assert.deepEqual(extended.services,original.services);assert.deepEqual(extended.capabilities,{registry:true,content:true,preferences:true,rates:true,weather:true});
});
journey('public Registry and content routes exclude private Registry archives, pins and membership statuses',async h=>{
 const response=await h.get('/api/registry'),value=await response.json();assert.equal(response.status,200);assert.equal(value.trips[0].key,trip);
 const raw=JSON.stringify(value);for(const privateText of ['synthetic_book','PRIVATE_METADATA','manifestDigest','registryId','unconfirmed'])assert.equal(raw.includes(privateText),false);
 const content=await(await h.get('/api/trips/example/content')).json();assert.equal(content.mode,'active');assert.equal(content.runtime,undefined);assert.equal(content.participants,undefined);assert.ok(content.bundle.records.some(record=>record.family==='quiz'));
 assert.equal((await h.get('/api/registry?all=true')).status,400);assert.equal((await h.get('/api/trips/unknown/content')).status,404);
});
journey('Registry browser client composes actual router discovery and public rosters with Google and assets off',async h=>{
 const createRegistryClient=require('../src/registry-client.js');
 const before=copy(await h.resultStore.load('expenses',trip)),writes=h.db.batches.length;
 const directory={registry:[{key:trip,code:'TEST',timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime},pastTrips:[]};
 const client=createRegistryClient({origin:'https://travel.test',fetchImpl:(url,options)=>h.handler(new Request(url,options),h.env)});
 const value=await client.compose(directory);
 assert.deepEqual(value.data.trips[trip].sections.overview.participants.map(p=>p.name[0]),['Updated Bea','Updated Alex']);
 assert.deepEqual(value.data.trips[trip].days,h.runtime.days);assert.deepEqual(directory.trips[trip].sections.overview.participants.map(p=>p.name[0]),['Alex','Bea']);
 const response=await h.get('/api/trips/example/roster'),body=await response.json();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(Object.keys(body).sort(),['images','mode','ok','participants','revision','trip','v']);
 for(const secret of ['unconfirmed','attended','synthetic_book','manifestDigest','PRIVATE_METADATA'])assert.equal(JSON.stringify(body).includes(secret),false);
 assert.equal((await h.get('/api/trips/example/roster?all=true')).status,400);assert.equal((await h.request('/api/trips/example/roster',{method:'POST'})).status,400);
 assert.equal((await h.get('/api/trips/unknown/roster')).status,404);assert.equal(h.assets,0);assert.equal(h.google,0);assert.equal(h.db.batches.length,writes);assert.deepEqual(await h.resultStore.load('expenses',trip),before);
});
journey('public rosters remain discoverable for paused routes but deny draft and paused Registry authority',async h=>{
 const head=await createRegistryStore(h.db).status(),{snapshot}=await h.owner.readArchiveSnapshot({revision:head.snapshotRevision});
 snapshot.projection.routes[0].reviewState='Paused';snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);
 await h.owner.commit(snapshot,{expectedRevision:head.revision});
 assert.equal((await h.get('/api/trips/example/roster')).status,200);assert.equal((await h.get('/api/trips/example/quiz?v=2&trip=example')).status,503);
 const latest=await createRegistryStore(h.db).status();snapshot.projection.trips[0].recordType='draft';snapshot.projection.routes=[];snapshot.projection.memberships=[];snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);
 await h.owner.commit(snapshot,{expectedRevision:latest.revision});assert.equal((await h.get('/api/trips/example/roster')).status,404);
 const draftHead=await createRegistryStore(h.db).status();Object.assign(snapshot.projection.trips[0],{recordType:'archive',spreadsheet:'',timezone:'',start:'',end:'',month:'2020-01',filename:'old.json',status:'Past',websiteState:'Planner only'});snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);
 await h.owner.commit(snapshot,{expectedRevision:draftHead.revision});assert.equal((await h.get('/api/trips/example/roster')).status,404);
 h.db.sqlite.exec("UPDATE registry_head SET mode='paused'");assert.equal((await h.get('/api/trips/example/roster')).status,503);
 delete h.env.REGISTRY_D1;delete h.env.MANAGED_CONTENT_D1;delete h.env.PREFERENCES_D1;delete h.env.WEATHER_D1;assert.equal((await h.get('/api/trips/example/roster')).status,404);
});
journey('paused/missing managed authority never falls back and does not break result discovery',async h=>{
 h.db.sqlite.exec("UPDATE managed_catalog_heads SET mode='paused'");assert.equal((await h.get('/api/trips/example/quiz?v=2&trip=example')).status,503);assert.equal((await h.get('/api/trips/example/content')).status,503);
 assert.equal((await h.get('/api/sync/config?trip=example')).status,200);h.db.sqlite.exec('DELETE FROM managed_catalog_heads');assert.equal((await h.get('/api/trips/example/quiz?v=2&trip=example')).status,503);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('paused Registry blocks active consumers without falling back to old asset identities',async h=>{
 h.db.sqlite.exec("UPDATE registry_head SET mode='paused'");for(const path of ['/api/registry','/api/sync/config?trip=example','/api/trips/example/preferences?profile=alex','/api/trips/example/quiz?v=2&trip=example'])assert.equal((await h.get(path)).status,503);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('preferences use preserved expense account graph with fixed-profile GET and revision-safe ACK',async h=>{
 const url='/api/trips/example/preferences',before=copy(await h.resultStore.load('expenses',trip));
 const read=await(await h.get(url+'?profile=alex')).json();assert.equal(read.ok,true);assert.equal(read.preferences,null);
 const defaults={v:1,currency:'JPY',payer:'profile',basis:'person',network:'visa',rateMode:'card',fee:'0',fixedRates:{}},body={v:1,trip,profile:'alex',id:'test-defaults',revision:null,preferences:defaults};
 const post=()=>h.request(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://travel.test'},body:JSON.stringify(body)});
 const saved=await(await post()).json();assert.equal(saved.ok,true);assert.deepEqual(saved.preferences,defaults);assert.equal((await(await post()).json()).receipt.replayed,true);
 assert.equal((await h.get(url+'?profile=unknown')).status,403);assert.equal((await h.get(url+'?profile=alex&extra=1')).status,400);assert.deepEqual(await h.resultStore.load('expenses',trip),before);
});
journey('result POST retains epoch2 and raw history through the D1-only managed router',async h=>{
 const url='/api/trips/example/quiz',read=await(await h.get(url+'?v=2&trip=example')).json(),body={v:2,trip,player:'alex',quiz:'mixed',fingerprint:read.catalog[0].fingerprint,attempt:crypto.randomUUID(),revision:1,answers:Array.from({length:10},(_,i)=>i%4),submitted:10};
 const saved=await(await h.request(url,{method:'POST',headers:{Origin:'https://travel.test'},body:JSON.stringify(body)})).json();assert.equal(saved.ok,true);assert.equal(saved.rows[0].best,10);assert.equal((await h.resultStore.load('quiz',trip)).state.resultsEpoch,2);assert.equal(h.google,0);
 assert.equal((await h.request(url,{method:'POST',headers:{Origin:'https://other.test'},body:'{}'})).status,403);
});
journey('rate and weather GETs never enqueue jobs, call providers or create empty authority',async h=>{
 const writes=h.db.batches.length,queries=h.db.queries.length;
 const rate=await(await h.get('/api/rates?v=1&date=2026-12-07&from=JPY&provider=visa')).json();assert.equal(rate.rows.length,1);
 const weather=await(await h.get('/api/trips/example/weather')).json();assert.deepEqual(weather,{v:1,trip,records:[]});
 assert.equal(h.db.batches.length,writes);assert.equal(h.assets,0);assert.equal(h.google,0);assert(h.db.queries.length>queries);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_refresh').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM managed_rate_requests').get().n,0);
 assert.equal((await h.get('/api/rates?v=1&date=2026-12-07&from=JPY&provider=visa&private=true')).status,400);
});
journey('Registry-only stage replaces source roster without replacing source itinerary or reading a Sheet roster',async h=>{
 delete h.env.MANAGED_CONTENT_D1;delete h.env.WEATHER_D1;
 h.env.ASSETS.fetch=async()=>Response.json({sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime}});
 let calls=0;h.handler=createRuntime({catalogProvider:{load:async()=>{calls++;return copy(h.runtime);}}});
 const app=createAppServices(h.db,h.env),composed=await app.composeRoster(trip,h.runtime);
 assert.deepEqual(composed.sections.overview.participants.map(person=>person.name[0]),['Updated Bea','Updated Alex']);
 assert.deepEqual(composed.days,h.runtime.days);assert.deepEqual(h.runtime.sections.overview.participants.map(person=>person.name[0]),['Alex','Bea']);
 assert.equal((await(await h.get('/api/trips/example/quiz?v=2&trip=example')).json()).ok,true);assert.equal(calls,1);
 assert.equal((await h.get('/api/trips/example/content')).status,404);
});
journey('weather lifecycle cannot outlive its Registry revision while managed payload verification yields',async h=>{
 let reads=0;
 h.db.beforeRead=sql=>{
  if(sql.includes('v.checksum AS catalog_checksum')&&++reads===2)h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');
 };
 const response=await h.get('/api/trips/example/weather');assert.equal(reads,2);assert.equal(response.status,503);
 assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM weather_refresh').get().n,0);
});
journey('private Registry source mount requires independent server secret before reading any source metadata',async h=>{
 const path='/api/internal/registry/trips/example/website',reads=h.db.queries.length;
 assert.equal((await h.get(path)).status,503);assert.equal(h.db.queries.length,reads);
 h.env.REGISTRY_SOURCE_READ_TOKEN='f'.repeat(64);assert.equal((await h.get(path)).status,403);assert.equal(h.db.queries.length,reads);
 const response=await h.request(path,{headers:{Authorization:'Bearer '+'f'.repeat(64)}}),body=await response.json();assert.equal(response.status,200);assert.equal(body.mode,'active');assert.equal(body.record.key,trip);assert.equal(body.route.workbook,'synthetic_book');assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal((await h.request(path,{headers:{Authorization:'Bearer '+'f'.repeat(64),Origin:'https://travel.test'}})).status,403);
 assert.equal((await h.request(path+'?token=secret',{headers:{Authorization:'Bearer '+'f'.repeat(64)}})).status,400);
});

function weatherOnly(h){for(const key of ['REGISTRY_D1','MANAGED_CONTENT_D1','PREFERENCES_D1','RATES_D1','QUIZ_CATALOG_D1','MEAL_CATALOG_D1','BOOKINGS_D1'])delete h.env[key];}
journey('weather-only cold read and discovery use native authority without public Registry/content/booking activation',async h=>{
 weatherOnly(h);const before=resultBytes(h),batches=h.db.batches.length;
 for(const path of ['/api/trips/example/weather','/api/sync/config?trip=example','/api/sync/config?trip=example&v=2']){
  const response=await h.get(path);assert.equal(response.status,200,path);assert.equal(response.headers.get('cache-control'),'private, no-store');
  const value=await response.json();if(path.includes('v=2'))assert.deepEqual(value.capabilities,{registry:false,content:false,preferences:false,rates:false,weather:true});
 }
 for(const path of ['/api/registry','/api/trips/example/roster','/api/internal/bookings/trips/example/source'])assert.equal((await h.get(path)).status,404,path);
 assert.equal(h.assets,0);assert.equal(h.google,0);assert.equal(h.db.batches.length,batches);assert.equal(resultBytes(h),before);
 assert.deepEqual(Object.keys(h.env).sort(),['ASSETS','TRAVEL_DB','WEATHER_D1']);
});
test('weather-only works without a prepared quiz and returns retained climate with accurate label, not provider reads',async()=>{
 const h=await fixture({quiz:false});try{
  weatherOnly(h);const catalog=createWeatherCatalog(h.db),context=(await catalog.load(trip)).context;
  assert.ok(context.locations.length>0);const location=context.locations[0],date=location.dates[0];let providers=0;
  const weather=createWeatherService({db:h.db,enabled:true,loadTrip:async key=>(await catalog.load(key)).context,fetchForecast:()=>{providers++;throw Error('GET must not call provider');}});
  await weather.importPrepared(trip,[{location:location.id,date,kind:'climate',provider:'open-meteo-era5-land',payload:{hours:Array(24).fill(15),referenceYears:[2020],source:'Synthetic prepared climate'},fetchedAt:null,issuedAt:null,receivedAt:Date.parse('2026-12-09T00:00:00.000Z')}]);
  const before=resultBytes(h),batches=h.db.batches.length;
  const response=await h.get('/api/trips/example/weather');assert.equal(response.status,200);const body=await response.json();assert.equal(body.records.length,1);assert.equal(body.records[0].kind,'climate');assert.equal(body.records[0].label,'Climate averages');assert.equal(body.records[0].fetchedAt,null);
  assert.equal(providers,0);assert.equal(h.assets,0);assert.equal(h.google,0);assert.equal(h.db.batches.length,batches);assert.equal(resultBytes(h),before);
 }finally{h.db.close();}
});
journey('weather-only refuses missing, paused, corrupt or unsigned authority without a fallback or result mutation',async h=>{
 weatherOnly(h);const queries=[
  "UPDATE managed_catalog_heads SET mode='prepared'","UPDATE managed_catalog_heads SET mode='paused'",'DELETE FROM managed_catalog_heads',
  "UPDATE registry_head SET mode='prepared'","UPDATE registry_head SET mode='paused'",'DELETE FROM registry_head',
  'DELETE FROM managed_catalog_provenance',"UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'",'UPDATE managed_catalog_provenance SET source_revision=source_revision+1',
  "UPDATE managed_catalog_chunks SET data='corrupt'", "UPDATE weather_services SET mode='paused'"
 ];
 for(const sql of queries){h.db.sqlite.exec('SAVEPOINT invalid');const before=resultBytes(h),batches=h.db.batches.length;try{
  h.db.sqlite.exec(sql);assert.equal((await h.get('/api/trips/example/weather')).status,503,sql);assert.equal(h.db.batches.length,batches);assert.equal(resultBytes(h),before);
 }finally{h.db.sqlite.exec('ROLLBACK TO invalid');h.db.sqlite.exec('RELEASE invalid');}}
 assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('weather-only requires reviewed website routing even when legacy quiz is disabled',async h=>{
 weatherOnly(h);const registry=createRegistryStore(h.db),head=await registry.status(),{snapshot}=await h.owner.readArchiveSnapshot({revision:head.snapshotRevision});
 snapshot.projection.routes[0].quiz='Disabled';snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);await h.owner.commit(snapshot,{expectedRevision:head.revision});
 assert.equal((await h.get('/api/trips/example/weather')).status,200,'Weather is independent of a quiz-enabled route');
 for(const reviewState of ['Prepared','Paused']){const current=await registry.status();snapshot.projection.routes[0].reviewState=reviewState;snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);await h.owner.commit(snapshot,{expectedRevision:current.revision});
  assert.equal((await h.get('/api/trips/example/weather')).status,503,reviewState);}
 assert.equal(h.assets,0);assert.equal(h.google,0);
});
const weatherDrift=["UPDATE registry_head SET revision=revision+1","UPDATE registry_head SET mode='paused'",'UPDATE managed_catalog_heads SET revision=revision+1',"UPDATE managed_catalog_heads SET mode='paused'","UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'","UPDATE registry_snapshots SET source_hash='"+'0'.repeat(64)+"'"];
journey('weather final native snapshot catches authority drift after all projection hashing',async h=>{
 for(const sql of weatherDrift){h.db.sqlite.exec('SAVEPOINT drift');let count=0;h.db.beforeRead=query=>{if(query.includes('v.checksum AS catalog_checksum')&&++count===2)h.db.sqlite.exec(sql);};try{
  await assert.rejects(createWeatherCatalog(h.db).load(trip),/weather_unavailable/);assert.equal(count,2);
 }finally{h.db.beforeRead=null;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
journey('weather location hashing cannot return a stale Registry lifecycle/catalog/source projection',async h=>{
 const original=crypto.subtle.digest.bind(crypto.subtle);
 for(const sql of weatherDrift){h.db.sqlite.exec('SAVEPOINT drift');let hit=false;crypto.subtle.digest=async(algorithm,bytes)=>{const result=await original(algorithm,bytes);const input=new TextDecoder().decode(bytes);if(!hit&&/^\[[0-9.,-]+,"Asia\/Tokyo"\]$/.test(input)){hit=true;h.db.sqlite.exec(sql);}return result;};try{
  await assert.rejects(createWeatherCatalog(h.db).load(trip),/weather_unavailable/);assert.equal(hit,true,'Location projection hash exercised');
 }finally{crypto.subtle.digest=original;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
journey('weather scoped final native read has no later awaits, network or write',async h=>{
 const native=h.db.prepare,original=crypto.subtle.digest.bind(crypto.subtle),oldFetch=globalThis.fetch;let count=0,final=false;
 h.db.prepare=sql=>{assert.ok(!final);const statement=native(sql),all=statement.all;statement.all=async function(){const result=await all.call(this);if(sql.includes('v.checksum AS catalog_checksum')&&++count===2)final=true;return result;};return statement;};
 crypto.subtle.digest=async(...args)=>{assert.ok(!final);return original(...args);};globalThis.fetch=()=>{throw Error('Network forbidden');};const before=h.db.batches.length;
 try{const {entry,context}=await createWeatherCatalog(h.db).load(trip);assert.equal(entry.key,trip);assert.equal(context.id,trip);assert.ok(Object.isFrozen(context));assert.equal(final,true);assert.equal(h.db.batches.length,before);}finally{h.db.prepare=native;crypto.subtle.digest=original;globalThis.fetch=oldFetch;}
});

// Future global Registry activation must also compose whole-trip native models.
// These use trusted runtime factory injection; native packet verification itself
// remains covered by test-trip-runtime and is never replaced in production.
function nativeRosterRuntime(h,{registry=true,loadError=false,mutateNative}={}){
 if(!registry){delete h.env.REGISTRY_D1;delete h.env.MANAGED_CONTENT_D1;}
 const packet={v:1,trip,mode:'active',authority:'d1',revision:3,version:'12345678-1234-4234-8234-123456789abc',stored:{checksum:'a'.repeat(64),runtimeChecksum:'b'.repeat(64)},source:{revision:1,version:'23456789-1234-4234-8234-123456789abc',publicDigest:'c'.repeat(64)},runtime:copy(h.runtime)};
 mutateNative?.(packet.runtime);let nativeReads=0,compositions=0,composed=null;
 h.env.ASSETS.fetch=async()=>{h.assets++;return Response.json({sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime}});};
 h.handler=createRuntime({catalogProvider:{load:async()=>{h.google++;throw Error('No Google fallback');}},
  tripRuntimeFactory:()=>({capability:key=>({mode:key===trip?'active':'inactive'}),load:async()=>{nativeReads++;if(loadError)throw Error('trip_runtime_unavailable');return packet;}}),
  appServicesFactory:(db,env)=>{const app=createAppServices(db,env);return {...app,composeRoster:async(key,runtime)=>{compositions++;composed=await app.composeRoster(key,runtime);return composed;}};}});
 return {packet,get nativeReads(){return nativeReads;},get compositions(){return compositions;},get composed(){return composed;}};
}
test('native expense config uses current ordered Registry names and portraits without changing signed runtime or historical ledger',async()=>{
 const h=await fixture({portraits:true});try{const f=nativeRosterRuntime(h),before=resultBytes(h),native=copy(f.packet),response=await h.get('/api/trips/example/expenses?v=1&trip=example');
  assert.equal(response.status,200);assert.equal(f.nativeReads,1);assert.equal(f.compositions,1);
  assert.deepEqual(f.composed.sections.overview.participants,[{id:'bea',name:['Updated Bea','更新小贝']},{id:'alex',name:['Updated Alex','更新亚力'],image:'alex-current'}]);
  assert.equal(f.composed.images['alex-current'].path,'https://example.invalid/alex.jpg');assert.deepEqual(f.composed.days,h.runtime.days);assert.deepEqual(f.composed.sections.bookings,h.runtime.sections.bookings);
  assert.deepEqual(f.packet,native);assert.equal(resultBytes(h),before);assert.deepEqual((await response.json()).state.people,(await h.resultStore.load('expenses',trip)).state.ledger.people);assert.equal(h.google,0);assert.equal(h.assets,0);
 }finally{h.db.close();}
});
journey('native expense path with global Registry off preserves existing single load and does not compose or contact Google',async h=>{
 const f=nativeRosterRuntime(h,{registry:false}),before=resultBytes(h),response=await h.get('/api/trips/example/expenses?v=1&trip=example');assert.equal(response.status,200);assert.equal(f.nativeReads,1);assert.equal(f.compositions,0);assert.equal(h.assets,1);assert.equal(h.google,0);assert.equal(resultBytes(h),before);
});
journey('native verification failure and observed Registry revision race fail closed without legacy fallback or result changes',async h=>{
 const before=resultBytes(h),f=nativeRosterRuntime(h,{loadError:true});assert.equal((await h.get('/api/trips/example/expenses?v=1&trip=example')).status,503);assert.equal(f.compositions,0);
 const race=nativeRosterRuntime(h);let changed=false;h.db.beforeRead=sql=>{if(race.nativeReads&&!changed&&sql.includes('FROM registry_records')){changed=true;h.db.sqlite.exec('UPDATE registry_head SET revision=revision+1');}};
 assert.equal((await h.get('/api/trips/example/expenses?v=1&trip=example')).status,503);assert.equal(changed,true);assert.equal(resultBytes(h),before);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('native roster composition rejects omitted native members without rewriting histories',async h=>{
 const before=resultBytes(h),missing=nativeRosterRuntime(h,{mutateNative:runtime=>runtime.sections.overview.participants.push({id:'departed',name:['Historical member','历史成员']})});
 assert.equal((await h.get('/api/trips/example/expenses?v=1&trip=example')).status,503);assert.equal(missing.compositions,1);assert.equal(resultBytes(h),before);assert.equal(h.assets,0);assert.equal(h.google,0);
});

test('native Registry portrait cannot overwrite an unrelated native image',async()=>{
 const h=await fixture({portraits:true});try{const before=resultBytes(h),f=nativeRosterRuntime(h,{mutateNative:runtime=>{runtime.images['alex-current']={path:'https://example.invalid/sight.jpg',alt:['Unrelated sight','无关景点'],credit:'Synthetic',source:'https://example.invalid/sight'};}});
  assert.equal((await h.get('/api/trips/example/expenses?v=1&trip=example')).status,503);assert.equal(f.compositions,1);assert.equal(resultBytes(h),before);assert.equal(h.assets,0);assert.equal(h.google,0);
 }finally{h.db.close();}
});

journey('daily weather composition skips hourly provider work, refreshes at 24h, and preserves last good forecast on failure/completion',async h=>{
 const DAY=24*60*60*1000,HOUR=60*60*1000;assert.equal(WEATHER_REFRESH_MS,DAY);
 let clock=Date.parse(h.runtime.days[0].date)-DAY,calls=0,fail=false;const originalNow=Date.now;
 h.db.sqlite.function('unixepoch',{varargs:true},()=>clock/1000);Date.now=()=>clock;
 try{
  const app=createAppServices(h.db,h.env,{fetchForecast:async v=>{calls++;if(fail)throw Error('Synthetic provider failure');const dates=[];for(let n=Date.parse(v.startDate);n<=Date.parse(v.endDate);n+=DAY)dates.push(new Date(n).toISOString().slice(0,10));return{latitude:v.latitude,longitude:v.longitude,timezone:v.timezone,daily_units:{time:'iso8601',weather_code:'wmo code',temperature_2m_min:'°C',temperature_2m_max:'°C'},hourly_units:{time:'iso8601',temperature_2m:'°C',precipitation_probability:'%'},daily:{time:dates,weather_code:dates.map(()=>2),temperature_2m_min:dates.map(()=>10),temperature_2m_max:dates.map(()=>30)},hourly:{time:dates.flatMap(d=>Array.from({length:24},(_,i)=>d+'T'+String(i).padStart(2,'0')+':00')),temperature_2m:dates.flatMap(()=>Array(24).fill(20)),precipitation_probability:dates.flatMap(()=>Array(24).fill(20))}};}});
  const firstAt=clock,first=await app.refreshWeather(trip);assert(first.locations.some(v=>v.status==='refreshed'));const firstCalls=calls,saved=await app.weather(trip);assert(firstCalls>0);assert(saved.records.every(v=>v.refreshAfter===firstAt+DAY));
  const batches=h.db.batches.length;for(let hour=1;hour<24;hour++){clock=firstAt+hour*HOUR;const checked=await app.refreshWeather(trip);assert(checked.locations.every(v=>v.status==='not_due'));await app.weather(trip);assert.equal(calls,firstCalls);assert.equal(h.db.batches.length,batches);}
  clock=firstAt+DAY;assert((await app.refreshWeather(trip)).locations.some(v=>v.status==='refreshed'));assert(calls>firstCalls);const refreshed=await app.weather(trip);assert(refreshed.records.filter(v=>v.fetchedAt===clock).every(v=>v.refreshAfter===clock+DAY));
  clock+=DAY;fail=true;assert.equal((await app.refreshWeather(trip)).status,'failed');assert.deepEqual(await app.weather(trip),refreshed);const failedCalls=calls;clock=Date.parse(h.runtime.days.at(-1).date)+2*DAY;assert.equal((await app.refreshWeather(trip)).status,'completed');assert.equal(calls,failedCalls);assert.deepEqual(await app.weather(trip),refreshed);assert.equal(h.assets,0);assert.equal(h.google,0);
 }finally{Date.now=originalNow;}
});
