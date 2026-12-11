import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tripSchedulePolicy,tripScheduleCapability} from '../worker/trip-schedule-policy.mjs';
import {createRuntime} from '../worker/index.mjs';
import {createMockD1} from './helpers/mock-d1.mjs';

const trip='example',id='example-attraction',origin='https://travel.invalid';
const flag={v:1,trips:{[trip]:{mode:'active',ids:[id]}},historicalTrips:[trip]};
const policy=tripSchedulePolicy({TRIP_SCHEDULE_D1:JSON.stringify(flag)});
assert.ok(Object.isFrozen(policy.trips[trip].ids));
assert.equal(tripScheduleCapability(policy,trip,false),null);
assert.equal(tripScheduleCapability(policy,'another',true),null);
const advertised=tripScheduleCapability(policy,trip,true);advertised.ids.push('mutated');
assert.deepEqual(policy.trips[trip].ids,[id],'A capability response cannot mutate the deployment scope');
assert.equal(tripScheduleCapability(tripSchedulePolicy({}),trip,true),null);
for(const invalid of [null,{}, {...flag,extra:true}, {...flag,historicalTrips:[]}, {...flag,historicalTrips:[trip,trip]}, {...flag,trips:{[trip]:{mode:'active',ids:[]}}}, {...flag,trips:{[trip]:{mode:'active',ids:[id,id]}}}, {...flag,trips:{[trip]:{mode:'active',ids:[id],sql:'not allowed'}}}])assert.throws(()=>tripSchedulePolicy({TRIP_SCHEDULE_D1:JSON.stringify(invalid)}),/trip_schedule_not_configured/);
const disabled=structuredClone(flag);disabled.trips[trip].mode='inactive';
assert.deepEqual(tripSchedulePolicy({TRIP_SCHEDULE_D1:JSON.stringify(disabled)}).historicalTrips,[trip],'Disabling new writes retains historical trip trust');

const db=createMockD1();
try{
 db.sqlite.exec(readFileSync(new URL('../worker/migrations/0002_sync_services.sql',import.meta.url),'utf8'));
 let nativeActive=true,calls=0,last;
 const handler=createRuntime({tripRuntimeFactory:()=>({capability:key=>({mode:nativeActive&&key===trip?'active':'inactive'})}),appServicesFactory:()=>({flags:{REGISTRY_D1:true},entry:async()=>({key:trip})}),tripScheduleHandler:async(request,context)=>{calls++;last=context;assert.equal(request.method,'POST');return Response.json({v:1,ok:true});}});
 const env={TRAVEL_DB:db,REGISTRY_D1:'active',TRIP_SCHEDULE_D1:JSON.stringify(flag),ASSETS:{fetch:()=>assert.fail('No static/Google fallback')}};
 const send=(path='/api/trips/'+trip+'/schedule',options={})=>handler(new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}',...options}),env);
 let response=await send();assert.equal(response.status,200);assert.equal(calls,1);
 assert.equal(last.trip,trip);assert.equal(last.db,db);assert.deepEqual(last.allowedIds,[id]);assert.deepEqual(last.enabledTrips,[trip]);assert.deepEqual(last.historicalTrips,[trip]);
 assert.equal(Object.hasOwn(last,'actor'),false);assert.equal(Object.hasOwn(last,'evidence'),false);
 for(const headers of [{},{Origin:'null'},{Origin:'https://other.invalid'},{Origin:origin,'Sec-Fetch-Site':'cross-site'}])assert.equal((await send(undefined,{headers})).status,403);
 assert.equal((await send(undefined,{method:'GET',body:undefined})).status,405);
 assert.equal((await send('/api/trips/'+trip+'/schedule?sql=private')).status,400);
 assert.equal((await send('/api/trips/'+trip+'/schedule#fragment')).status,400);
 assert.equal((await send('/api/trips/another/schedule')).status,404);
 assert.equal(calls,1,'Rejected requests never reach the save handler');
 nativeActive=false;assert.equal((await send()).status,404);nativeActive=true;
 env.TRIP_SCHEDULE_D1=JSON.stringify(disabled);assert.equal((await send()).status,404);
 delete env.TRIP_SCHEDULE_D1;assert.equal((await send()).status,404);
 env.TRIP_SCHEDULE_D1='{}';assert.equal((await send()).status,503);
 assert.equal(calls,1);assert.equal(db.batches.length,0,'Route gates never probe with writes');
 env.TRIP_SCHEDULE_D1=JSON.stringify(flag);
 const discovery=()=>handler(new Request(origin+'/api/sync/config?trip='+trip+'&v=2'),env);
 response=await discovery();assert.equal(response.status,200);assert.deepEqual((await response.json()).capabilities.schedule,{v:1,mode:'active',endpoint:'/api/trips/'+trip+'/schedule',ids:[id]});
 nativeActive=false;assert.equal(Object.hasOwn((await(await discovery()).json()).capabilities,'schedule'),false);
 nativeActive=true;delete env.TRIP_SCHEDULE_D1;assert.equal(Object.hasOwn((await(await discovery()).json()).capabilities,'schedule'),false);
 assert.equal(db.batches.length,0);assert.equal(calls,1);
 console.log('Native schedule routing: strict scope, native activation, CSRF, immutable capability and read-only discovery passed. No cloud writes.');
}finally{db.close();}
