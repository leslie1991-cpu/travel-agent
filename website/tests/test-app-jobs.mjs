import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRateCollector} from '../worker/rate-collector.mjs';
import {createRateStore} from '../worker/rates.mjs';
import {createAppJobs,createScheduledAppJobs} from '../worker/app-jobs.mjs';
import {createRegistryStore,createRegistryOwner,registryDigest} from '../worker/registry.mjs';
function fixture(){
 const h={trips:[{key:'current',recordType:'trip',status:'Current',timezone:'Asia/Tokyo',start:'2026-12-01',end:'2026-12-30'},{key:'completed',recordType:'trip',status:'Past',timezone:'Asia/Shanghai',start:'2025-12-01',end:'2025-12-30'},{key:'archive',recordType:'archive',status:'Past',timezone:'',start:'',end:''}],calls:[],rateTrips:[],now:Date.parse('2026-12-08T00:00:00.000Z'),env:{TRAVEL_DB:{prepare(){}},REGISTRY_D1:'active',MANAGED_CONTENT_D1:'active',WEATHER_D1:'active',RATES_D1:'active',RATE_JOBS_D1:'active',WEATHER_JOBS_D1:'active'}};
 const app={discovery:async()=>({ok:true,trips:structuredClone(h.trips)}),entry:async trip=>{h.calls.push(['entry',trip]);return structuredClone(h.trips.find(value=>value.key===trip));},refreshWeather:async trip=>{h.calls.push(['weather',trip]);return{v:1,trip,status:'checked',locations:[]};}};
 const registry={status:async()=>({mode:'active',revision:1}),discovery:async()=>({revision:1,trips:structuredClone(h.trips)}),trip:async key=>({revision:1,trip:structuredClone(h.trips.find(value=>value.key===key))}),route:async key=>({revision:1,route:{trip:key}})};h.registry=registry;
 h.run=createAppJobs({now:()=>h.now,registryFactory:()=>registry,servicesFactory:(_db,_env,options)=>{assert.equal(typeof options.fetchForecast,'function');return app;},providersFactory:()=>({fetchForecast(){throw Error('unexpected provider call');},fetchRevision(){},fetchArchive(){},fetchEstimate(){}}),collectorFactory:options=>{h.collectorOptions=options;return {run:async()=>{h.rateTrips=await options.loadTrips();return {active:true,generated:0,saved:0};}};}});h.app=app;return h;
}
async function nativeRegistry(db,now,trips){
 db.sqlite.exec(readFileSync(new URL('../worker/migrations/0007_registry.sql',import.meta.url),'utf8'));
 const sourceId='synthetic_registry_jobs_1234567890',projection={trips:trips.map(trip=>({code:trip.key.toUpperCase(),name:trip.key,nameZh:'示例行程',spreadsheet:'synthetic_book_'+trip.key,filename:'',flag:'',month:'',websiteState:'Sheet linked',...trip})),users:[{id:'alex',name:'Alex',nameZh:'甲',portrait:''}],media:[],memberships:trips.map(trip=>({trip:trip.key,user:'alex',order:1,participation:'planned'})),routes:trips.map(trip=>({trip:trip.key,sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book_'+trip.key,registry:sourceId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:{sheet:'Website Data',cell:'M17',provider:'prism'},quiz:'Enabled',dinner:'Enabled',lunch:'Enabled',reviewState:'Reviewed'}))};
 const archive={runtimeProjection:structuredClone(projection)},snapshot={v:1,source:{registryId:sourceId,digest:await registryDigest(archive)},archive,projection};
 const owner=createRegistryOwner(db,{now,authorizeOwner:async()=>true,validateSnapshot:async value=>value.source.digest===await registryDigest(value.archive)&&await registryDigest(value.projection)===await registryDigest(value.archive.runtimeProjection)});
 await owner.prepare(snapshot,{expectedRevision:null,context:{synthetic:true}});await owner.transition({from:'prepared',to:'active',expectedRevision:0,context:{synthetic:true}});return {store:createRegistryStore(db,{now}),owner};
}
test('absent/disabled job switches touch no storage, services or providers',async()=>{const run=createAppJobs({servicesFactory:()=>{throw Error('unexpected service');},providersFactory:()=>{throw Error('unexpected provider');}});assert.deepEqual(await run({}),{active:false});assert.deepEqual(await run({RATE_JOBS_D1:'inactive',WEATHER_JOBS_D1:'inactive'}),{active:false});});
test('active jobs require matching active authorities before obtaining providers',async()=>{for(const key of ['WEATHER_D1','RATES_D1']){const h=fixture();delete h.env[key];await assert.rejects(()=>h.run(h.env),/jobs_unavailable/);assert.deepEqual(h.calls,[]);}const h=fixture();h.env.RATE_JOBS_D1='typo';await assert.rejects(()=>h.run(h.env),/jobs_unavailable/);});
test('completed trip forecasts are never scheduled; rates receive explicit completion and exact dates',async()=>{const h=fixture(),result=await h.run(h.env);assert.deepEqual(h.calls,[['entry','current'],['weather','current']]);assert.deepEqual(result.weather,{checked:1,failed:0});assert.deepEqual(h.rateTrips,[{id:'current',currency:'JPY',start:'2026-12-01',end:'2026-12-30',completed:false},{id:'completed',currency:'CNY',start:'2025-12-01',end:'2025-12-30',completed:true}]);});
test('source/route failure isolates weather trip without inventing availability or losing rate history',async()=>{const h=fixture();h.app.entry=async()=>{throw Error('private source unavailable');};const result=await h.run(h.env);assert.deepEqual(result.weather,{checked:0,failed:1,failures:{authority_readback:1}});assert.equal(result.rates.saved,0);assert.deepEqual(h.calls,[]);});
test('Registry failure blocks jobs before any refresh; oversized catalog refuses silent starvation',async()=>{const h=fixture();h.app.discovery=async()=>{throw Error('registry_paused');};await assert.rejects(()=>h.run(h.env),/registry_paused/);assert.deepEqual(h.calls,[]);const large=fixture();large.trips=Array.from({length:17},(_,i)=>({...large.trips[0],key:'trip-'+i}));await assert.rejects(()=>large.run(large.env),/jobs_unavailable/);assert.deepEqual(large.calls,[]);});
test('rate collection rereads lifecycle instead of retaining initial current-trip status',async()=>{const h=fixture();h.app.refreshWeather=async()=>{h.trips[0].status='Past';return{v:1,trip:'current',status:'completed',locations:[]};};await h.run(h.env);assert.equal(h.rateTrips[0].completed,true);});

test('trip completion follows local midnight after the final day without changing stored status',async()=>{
 for(const [timezone,before] of [['Asia/Tokyo','2026-12-07T14:59:59.999Z'],['Asia/Shanghai','2026-12-07T15:59:59.999Z']]){
  const h=fixture();h.trips=[{...h.trips[0],status:'Upcoming',timezone,end:'2026-12-07'}];const original=structuredClone(h.trips);
  h.now=Date.parse(before);await h.run(h.env);assert.equal(h.rateTrips[0].completed,false);assert.equal(h.calls.filter(c=>c[0]==='weather').length,1);
  h.now++;h.calls=[];await h.run(h.env);assert.equal(h.rateTrips[0].completed,true);assert.deepEqual(h.calls,[]);assert.deepEqual(h.trips,original);
 }
});
test('explicit Past suppresses future-dated trips and expired Upcoming never dispatches providers',async()=>{
 const h=fixture();h.trips=[{...h.trips[0],status:'Past',end:'2027-12-30'},{...h.trips[0],key:'stale-upcoming',status:'Upcoming',end:'2026-12-07'}];
 await h.run(h.env);assert.deepEqual(h.calls,[]);assert(h.rateTrips.every(trip=>trip.completed));
});
test('weather route wait and each collector lifecycle read use the current injected clock',async()=>{
 const h=fixture();h.trips=[{...h.trips[0],status:'Upcoming',end:'2026-12-07'}];h.now=Date.parse('2026-12-07T14:59:59.999Z');
 h.app.entry=async()=>{h.now++;return structuredClone(h.trips[0]);};await h.run(h.env);
 assert.deepEqual(h.calls,[]);assert.equal(h.rateTrips[0].completed,true);
 h.now--;assert.equal((await h.collectorOptions.loadTrips())[0].completed,false);h.now++;
 assert.equal((await h.collectorOptions.loadTrips())[0].completed,true);assert.equal(h.collectorOptions.now(),h.now);
});
test('actual rate collector stops an in-flight expired trip while retaining global MYR and saved quotes',async()=>{
 const db=createMockD1();let instant=Date.parse('2026-12-07T14:59:59.999Z');
 try{
  db.sqlite.exec(readFileSync(new URL('../worker/migrations/0006_rates.sql',import.meta.url),'utf8'));
  db.sqlite.prepare('INSERT INTO managed_rate_service VALUES(1,?,?)').run('active','b'.repeat(64));
  db.sqlite.function('strftime',(format,input)=>{assert.equal(format,'%Y-%m-%dT%H:%M:%fZ');assert.equal(input,'now');return new Date(instant).toISOString();});
  for(const [origin,owner,currency]of [['trip','stale-upcoming','JPY'],['global','myr-daily','MYR']])db.sqlite.prepare("INSERT INTO managed_rate_requests(origin,owner,requested_date,currency,network,due_at,status) VALUES(?,?,?,?,?,?,'pending')").run(origin,owner,'2026-12-07',currency,'visa','2026-12-07T00:00:00.000Z');
  const store=createRateStore(db),saved=['2026-12-06','JPY','SGD','visa',0.009,'manual','2026-12-06','2026-12-07T00:00:00.000Z','','','Retained manual quote'];await store.save(saved);
  const trip={key:'stale-upcoming',recordType:'trip',status:'Upcoming',timezone:'Asia/Tokyo',start:'2026-12-01',end:'2026-12-07'},before=structuredClone(trip);let archiveCalls=0;
  await nativeRegistry(db,()=>instant,[trip]);
  const run=createAppJobs({now:()=>instant,servicesFactory:()=>{throw Error('Public services must remain inactive');},providersFactory:()=>({fetchRevision:async()=>'a'.repeat(40),fetchArchive:async()=>{archiveCalls++;instant++;return null;}}),collectorFactory:options=>createRateCollector({...options,maxNewDates:0})});
  const env={TRAVEL_DB:db,RATES_D1:'active',RATE_JOBS_D1:'active'};await run(env);assert.deepEqual(Object.keys(env).sort(),['RATES_D1','RATE_JOBS_D1','TRAVEL_DB'],'No public authority flag is invented');
  assert.equal(archiveCalls,1);assert.equal(db.sqlite.prepare("SELECT status FROM managed_rate_requests WHERE origin='trip'").get().status,'stopped');
  const global=db.sqlite.prepare("SELECT status,attempts FROM managed_rate_requests WHERE origin='global'").get();assert.equal(global.status,'pending');assert.equal(global.attempts,1);
  assert.deepEqual((await store.load('2026-12-06','JPY','visa')).row,saved);assert.equal(await store.load('2026-12-07','JPY','visa'),null);assert.deepEqual(trip,before);
 }finally{db.close();}
});

test('weather dispatch respects a fresh route-owned Past classification after discovery',async()=>{
 const h=fixture();h.app.entry=async key=>({...h.trips.find(trip=>trip.key===key),status:'Past'});
 const result=await h.run(h.env);assert.deepEqual(result.weather,{checked:0,failed:0});assert.deepEqual(h.calls,[]);assert.equal(h.trips[0].status,'Current');
});

test('rate/weather-only switches stay separate from public Registry and content gates',async()=>{
 const h=fixture();delete h.env.REGISTRY_D1;delete h.env.MANAGED_CONTENT_D1;delete h.env.WEATHER_D1;h.env.WEATHER_JOBS_D1='inactive';await h.run(h.env);assert.equal(h.rateTrips.length,2);assert.deepEqual(h.calls,[]);
 for(const value of [undefined,'inactive']){const h=fixture();h.env.WEATHER_JOBS_D1='inactive';h.env.RATES_D1=value;await assert.rejects(()=>h.run(h.env),/jobs_unavailable/);}
 const weatherOnly=fixture();delete weatherOnly.env.REGISTRY_D1;delete weatherOnly.env.MANAGED_CONTENT_D1;weatherOnly.env.RATE_JOBS_D1='inactive';await weatherOnly.run(weatherOnly.env);assert.deepEqual(weatherOnly.calls,[['entry','current'],['weather','current']]);
 delete weatherOnly.env.WEATHER_D1;await assert.rejects(()=>weatherOnly.run(weatherOnly.env),/jobs_unavailable/);
});
test('paused, missing, incoherent or unreviewed rate authority refuses before provider construction',async()=>{
 for(const mutate of [h=>h.registry.status=async()=>null,h=>h.registry.status=async()=>({mode:'paused',revision:1}),h=>h.registry.discovery=async()=>({revision:2,trips:h.trips}),h=>h.registry.trip=async()=>({revision:1,trip:null}),h=>h.registry.route=async()=>({revision:1,route:null}),h=>h.registry.route=async()=>{throw Error('registry_route_not_reviewed');},h=>h.registry.trip=async()=>({revision:2,trip:h.trips[0]}),h=>h.registry.trip=async()=>({revision:1,trip:{...h.trips[0],end:'2027-01-01'}}),h=>{let reads=0;h.registry.status=async()=>({mode:++reads===1?'active':'paused',revision:1});}]){
  const h=fixture();mutate(h);let providers=0;const run=createAppJobs({now:()=>h.now,registryFactory:()=>h.registry,providersFactory:()=>{providers++;throw Error('Provider should never initialize');}});
  await assert.rejects(()=>run({TRAVEL_DB:h.env.TRAVEL_DB,RATES_D1:'active',RATE_JOBS_D1:'active'}));assert.equal(providers,0);
 }
});
test('each rate lifecycle reload rechecks native source-route revision and mode',async()=>{
 const h=fixture();h.env.WEATHER_JOBS_D1='inactive';await h.run(h.env);assert.equal((await h.collectorOptions.loadTrips()).length,2);
 h.registry.route=async()=>({revision:2,route:{trip:'current'}});await assert.rejects(()=>h.collectorOptions.loadTrips(),/jobs_unavailable/);
 h.registry.status=async()=>({mode:'paused',revision:1});await assert.rejects(()=>h.collectorOptions.loadTrips(),/jobs_unavailable/);
});
test('real indexed Registry corruption or unreviewed source pins fail before external providers',async()=>{
 for(const corrupt of ['paused','source-pin','unreviewed']){
  const db=createMockD1();try{
   const now=()=>Date.parse('2026-12-08T00:00:00.000Z'),{store,owner}=await nativeRegistry(db,now,[fixture().trips[0]]);
   if(corrupt==='paused')await owner.transition({from:'active',to:'paused',expectedRevision:1,context:{synthetic:true}});
   else if(corrupt==='source-pin')db.sqlite.prepare("UPDATE registry_records SET data_json=json_set(data_json,'$.manifestDigest',?) WHERE kind='route'").run('b'.repeat(64));
   else{const row=db.sqlite.prepare("SELECT data_json FROM registry_records WHERE kind='route'").get(),value=JSON.parse(row.data_json);value.reviewState='Prepared';const hash=await registryDigest(value);db.sqlite.prepare("UPDATE registry_records SET data_json=?,data_hash=? WHERE kind='route'").run(JSON.stringify(value),hash);db.sqlite.prepare("UPDATE registry_record_index SET expected_hash=? WHERE kind='route'").run(hash);db.sqlite.prepare("UPDATE registry_records SET linked_hash=? WHERE kind='trip'").run(hash);}
   let providers=0;const batches=db.batches.length,run=createAppJobs({now,providersFactory:()=>{providers++;throw Error('External provider must not run');}});await assert.rejects(()=>run({TRAVEL_DB:db,RATES_D1:'active',RATE_JOBS_D1:'active'}));assert.equal(providers,0);assert.equal(db.batches.length,batches,'Readiness failure performs no app/result writes');assert.equal((await store.status()).mode,corrupt==='paused'?'paused':'active');
  }finally{db.close();}
 }
});

test('resolved partial forecast failures count as failed trips while other trips still run',async()=>{
 const h=fixture();h.trips=[h.trips[0],{...h.trips[0],key:'healthy'}];h.app.refreshWeather=async trip=>({v:1,trip,status:trip==='current'?'failed':'checked',locations:trip==='current'?[{location:'not-for-logs',status:'failed',failure:{stage:'provider',category:'timeout',private:'secret'}},{location:'also-private',status:'refreshed'}]:[{location:'healthy-private',status:'not_due'}]});
 const result=await h.run(h.env);assert.deepEqual(result.weather,{checked:1,failed:1,failures:{provider_timeout:1}});assert.equal(h.rateTrips.length,2);assert.doesNotMatch(JSON.stringify(result.weather),/private|secret/);
});
test('not-due and unchanged retained forecasts are checked without claiming refresh or failure',async()=>{
 const h=fixture();h.app.refreshWeather=async trip=>({v:1,trip,status:'checked',locations:[{status:'not_due'},{status:'retained'}]});assert.deepEqual((await h.run(h.env)).weather,{checked:1,failed:0});
});
test('safe weather diagnostics survive service throw while unrecognized details are dropped',async()=>{
 for(const [diagnostic,expected]of [[{stage:'persistence',category:'write',payload:'secret'},'persistence_write'],[{stage:'https://private.example/token',category:'secret'},'authority_readback']]){
  const h=fixture();h.app.refreshWeather=async()=>{throw Object.assign(Error('private URL/token/identity/coordinates'),{weatherFailure:diagnostic});};const result=await h.run(h.env);assert.deepEqual(result.weather,{checked:0,failed:1,failures:{[expected]:1}});assert.doesNotMatch(JSON.stringify(result),/secret|private/);
 }
});
test('invalid or missing collection response cannot count as a successful weather check',async()=>{
 for(const value of [undefined,{v:1,trip:'wrong',status:'checked',locations:[]},{v:1,trip:'current',status:'failed',locations:[]}]){
  const h=fixture();h.app.refreshWeather=async()=>value;assert.deepEqual((await h.run(h.env)).weather,{checked:0,failed:1,failures:{authority_readback:1}});
 }
});
test('scheduled reporting emits one bounded count-only summary and never raw reports or exceptions',async()=>{
 const logs=[],run=async()=>({active:true,weather:{checked:1,failed:1,failures:{provider_timeout:2,persistence_write:1,'https://secret':5,validation_payload:-1,authority_readback:Infinity},trip:'private',payload:'secret',latitude:35},rates:{secret:'private'}}),handler=createScheduledAppJobs({run,log:value=>logs.push(value)});
 await handler({},{});assert.equal(logs.length,1);assert.deepEqual(JSON.parse(logs[0]),{event:'app_jobs',status:'failed',weather:{checked:1,failed:1,failures:{provider_timeout:2,persistence_write:1}}});assert.doesNotMatch(logs[0],/secret|private|latitude|rates/);
 const quiet=[];await createScheduledAppJobs({run:async()=>({active:false}),log:v=>quiet.push(v)})({},{});assert.deepEqual(quiet,[]);
 const failed=[];await assert.rejects(()=>createScheduledAppJobs({run:async()=>{throw Error('https://secret/private identity');},log:v=>failed.push(v)})({},{}),/jobs_unavailable/);assert.deepEqual(failed,['{"event":"app_jobs","status":"failed","stage":"jobs"}']);
});
test('actual scheduled worker entry uses the sanitized reporter without changing HTTP routing',async()=>{
 const source=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');assert.match(source,/scheduled:createScheduledAppJobs\(\)/);const {default:worker,handleRuntime}=await import('../worker/index.mjs');assert.equal(worker.fetch,handleRuntime);await worker.scheduled({},{});
});
