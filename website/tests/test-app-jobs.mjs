import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRateCollector} from '../worker/rate-collector.mjs';
import {createRateStore} from '../worker/rates.mjs';
import {createAppJobs} from '../worker/app-jobs.mjs';
function fixture(){
 const h={trips:[{key:'current',recordType:'trip',status:'Current',timezone:'Asia/Tokyo',start:'2026-12-01',end:'2026-12-30'},{key:'completed',recordType:'trip',status:'Past',timezone:'Asia/Shanghai',start:'2025-12-01',end:'2025-12-30'},{key:'archive',recordType:'archive',status:'Past',timezone:'',start:'',end:''}],calls:[],rateTrips:[],now:Date.parse('2026-12-08T00:00:00.000Z'),env:{TRAVEL_DB:{prepare(){}},REGISTRY_D1:'active',MANAGED_CONTENT_D1:'active',WEATHER_D1:'active',RATES_D1:'active',RATE_JOBS_D1:'active',WEATHER_JOBS_D1:'active'}};
 const app={discovery:async()=>({ok:true,trips:structuredClone(h.trips)}),entry:async trip=>{h.calls.push(['entry',trip]);return structuredClone(h.trips.find(value=>value.key===trip));},refreshWeather:async trip=>h.calls.push(['weather',trip])};
 h.run=createAppJobs({now:()=>h.now,servicesFactory:(_db,_env,options)=>{assert.equal(typeof options.fetchForecast,'function');return app;},providersFactory:()=>({fetchForecast(){throw Error('unexpected provider call');},fetchRevision(){},fetchArchive(){},fetchEstimate(){}}),collectorFactory:options=>{h.collectorOptions=options;return {run:async()=>{h.rateTrips=await options.loadTrips();return {active:true,generated:0,saved:0};}};}});h.app=app;return h;
}
test('absent/disabled job switches touch no storage, services or providers',async()=>{const run=createAppJobs({servicesFactory:()=>{throw Error('unexpected service');},providersFactory:()=>{throw Error('unexpected provider');}});assert.deepEqual(await run({}),{active:false});assert.deepEqual(await run({RATE_JOBS_D1:'inactive',WEATHER_JOBS_D1:'inactive'}),{active:false});});
test('active jobs require matching active authorities before obtaining providers',async()=>{for(const key of ['REGISTRY_D1','WEATHER_D1','MANAGED_CONTENT_D1','RATES_D1']){const h=fixture();delete h.env[key];await assert.rejects(()=>h.run(h.env),/jobs_unavailable/);assert.deepEqual(h.calls,[]);}const h=fixture();h.env.RATE_JOBS_D1='typo';await assert.rejects(()=>h.run(h.env),/jobs_unavailable/);});
test('completed trip forecasts are never scheduled; rates receive explicit completion and exact dates',async()=>{const h=fixture(),result=await h.run(h.env);assert.deepEqual(h.calls,[['entry','current'],['weather','current']]);assert.deepEqual(result.weather,{checked:1,failed:0});assert.deepEqual(h.rateTrips,[{id:'current',currency:'JPY',start:'2026-12-01',end:'2026-12-30',completed:false},{id:'completed',currency:'CNY',start:'2025-12-01',end:'2025-12-30',completed:true}]);});
test('source/route failure isolates weather trip without inventing availability or losing rate history',async()=>{const h=fixture();h.app.entry=async()=>{throw Error('private source unavailable');};const result=await h.run(h.env);assert.deepEqual(result.weather,{checked:0,failed:1});assert.equal(result.rates.saved,0);assert.deepEqual(h.calls,[]);});
test('Registry failure blocks jobs before any refresh; oversized catalog refuses silent starvation',async()=>{const h=fixture();h.app.discovery=async()=>{throw Error('registry_paused');};await assert.rejects(()=>h.run(h.env),/registry_paused/);assert.deepEqual(h.calls,[]);const large=fixture();large.trips=Array.from({length:17},(_,i)=>({...large.trips[0],key:'trip-'+i}));await assert.rejects(()=>large.run(large.env),/jobs_unavailable/);assert.deepEqual(large.calls,[]);});
test('rate collection rereads lifecycle instead of retaining initial current-trip status',async()=>{const h=fixture();h.app.refreshWeather=async()=>{h.trips[0].status='Past';};await h.run(h.env);assert.equal(h.rateTrips[0].completed,true);});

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
  const run=createAppJobs({now:()=>instant,servicesFactory:()=>({discovery:async()=>({ok:true,trips:[structuredClone(trip)]})}),providersFactory:()=>({fetchRevision:async()=>'a'.repeat(40),fetchArchive:async()=>{archiveCalls++;instant++;return null;}}),collectorFactory:options=>createRateCollector({...options,maxNewDates:0})});
  const h=fixture();h.env.TRAVEL_DB=db;h.env.WEATHER_JOBS_D1='inactive';await run(h.env);
  assert.equal(archiveCalls,1);assert.equal(db.sqlite.prepare("SELECT status FROM managed_rate_requests WHERE origin='trip'").get().status,'stopped');
  const global=db.sqlite.prepare("SELECT status,attempts FROM managed_rate_requests WHERE origin='global'").get();assert.equal(global.status,'pending');assert.equal(global.attempts,1);
  assert.deepEqual((await store.load('2026-12-06','JPY','visa')).row,saved);assert.equal(await store.load('2026-12-07','JPY','visa'),null);assert.deepEqual(trip,before);
 }finally{db.close();}
});

test('weather dispatch respects a fresh route-owned Past classification after discovery',async()=>{
 const h=fixture();h.app.entry=async key=>({...h.trips.find(trip=>trip.key===key),status:'Past'});
 const result=await h.run(h.env);assert.deepEqual(result.weather,{checked:0,failed:0});assert.deepEqual(h.calls,[]);assert.equal(h.trips[0].status,'Current');
});
