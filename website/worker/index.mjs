// Runtime data only. Trip authoring, booking finance and assets keep their owners.
import {createD1Store} from './d1-store.mjs';
import {handleExpenses} from './expenses.mjs';
import {handleQuiz,handleVotes} from './results.mjs';
import {createCatalogProvider} from './catalog.mjs';
import {readFinance} from './finance.mjs';
import {createAppServices,bookingServiceFlag} from './app-services.mjs';
import {createBookingSource} from './booking-source.mjs';
import {createScheduledAppJobs} from './app-jobs.mjs';
import {createRegistryStore} from './registry.mjs';
import {createRegistrySource} from './registry-source.mjs';
import {createRegistryOwnerService} from './registry-owner.mjs';
import {createQuizCatalog,quizCatalogFlag} from './quiz-catalog.mjs';
import {createMealCatalog,mealCatalogFlag} from './meal-catalog.mjs';
import {createTripRuntime,createNativeTripCatalogReader} from './trip-runtime.mjs';
import {createTripRuntimeBinding} from './trip-runtime-binding.mjs';
import {handleTripSourceOwner} from './trip-source-http.mjs';
import {tripSchedulePolicy,tripScheduleTimingPolicy,tripScheduleCapability} from './trip-schedule-policy.mjs';

const scopes={expenses:'expenses',quiz:'quiz',lunch:'votes-lunch',dinner:'votes-dinner'};
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const denied=(code,status=503)=>json({v:1,ok:false,error:code},status);
function session(env){const db=env.TRAVEL_DB;if(!db?.prepare)throw Error('storage_unavailable');return typeof db.withSession==='function'?db.withSession('first-primary'):db;}
function fullTripRuntime(env){
 if(env.TRIP_RUNTIME_D1===undefined)return null;
 const authority=JSON.parse(env.TRIP_RUNTIME_D1);
 const enabled=Object.values(authority?.trips??{}).includes('active');
 if(!enabled)return createTripRuntime({authority});
 const db=session(env),native=createNativeTripCatalogReader(db),binding=createTripRuntimeBinding(db);
 return createTripRuntime({authority,readCatalog:native.readCatalog,readBindingSnapshot:binding.readBindingSnapshot,cacheKey:env.TRAVEL_DB});
}
async function catalog(request,env){
 if(!env.ASSETS?.fetch)throw Error('catalog_unavailable');
 const response=await env.ASSETS.fetch(new Request(new URL('/trips.json',request.url),{method:'GET'}));
 if(!response.ok)throw Error('catalog_unavailable');
 const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>16000000))throw Error('catalog_unavailable');
 const raw=await response.text();if(new TextEncoder().encode(raw).length>16000000)throw Error('catalog_unavailable');
 const value=JSON.parse(raw);if(!value||typeof value.trips!=='object'||!Array.isArray(value.registry)||value.sourceVerified!==true)throw Error('catalog_unavailable');
 return value;
}
async function serviceRows(db,trip){
 if(!db)throw Error('storage_unavailable');
 const installed=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='app_sync_services'").first();
 if(!installed)throw Error('storage_unavailable');
 const reply=await db.prepare('SELECT scope,mode,seed_hash,source_hash,aliases_json FROM app_sync_services WHERE trip=?').bind(trip).all();
 if(!reply?.success||!Array.isArray(reply.results))throw Error('storage_unavailable');
 const seen=new Set();for(const row of reply.results){
  if(!Object.values(scopes).includes(row.scope)||seen.has(row.scope)||!['prepared','active','paused'].includes(row.mode)||!/^[a-f0-9]{64}$/.test(row.seed_hash)||!/^[a-f0-9]{64}$/.test(row.source_hash))throw Error('storage_unavailable');
  seen.add(row.scope);const aliases=JSON.parse(row.aliases_json);if(!Array.isArray(aliases)||aliases.length>30||aliases.some(alias=>!slug(alias)||alias===trip)||new Set(aliases).size!==aliases.length)throw Error('storage_unavailable');row.aliases=aliases;
 }
 return reply.results;
}
function expenseConfig(data,entry){
 const overview=data.sections?.overview,people=overview?.participants?.map(person=>({id:person.id,name:person.name}));
 const home=overview?.sharedExpenses?.currency||({'Asia/Tokyo':'JPY','Asia/Shanghai':'CNY','Asia/Kuala_Lumpur':'MYR','Asia/Kuching':'MYR'}[entry.timezone]||'SGD');
 return {people,currency:home,currencies:[...new Set(['SGD',home])]};
}
function writeOrigin(request){
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 return (!origin||origin===new URL(request.url).origin)&&site!=='cross-site';
}
const nativeSchedule=async(request,context)=>(await import('./trip-schedule.mjs')).handleTripSchedule(request,context);
export function createRuntime({catalogProvider=createCatalogProvider(),appServicesFactory=createAppServices,tripRuntimeFactory=fullTripRuntime,tripScheduleHandler=nativeSchedule}={}){
return async function handleRuntime(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 if(request.method!=='GET'&&request.method!=='POST')return denied('method_not_allowed',405);
 if(request.method==='POST'&&!writeOrigin(request))return denied('same_origin_required',403);
 try{
  if(url.pathname==='/api/internal/trip-source/owner')return await handleTripSourceOwner(request,env,session(env));
  const fullRuntime=tripRuntimeFactory(env),runtimePath=url.pathname.match(/^\/api\/trips\/([a-z][a-z0-9-]{0,79})\/runtime$/);
  const schedulePath=url.pathname.match(/^\/api\/trips\/([a-z][a-z0-9-]{0,79})\/schedule$/);
  if(schedulePath){
   if(request.method!=='POST')return denied('method_not_allowed',405);
   if(request.headers.get('origin')!==url.origin)return denied('same_origin_required',403);
   if(url.search||url.hash)return denied('invalid_request',400);
   const trip=schedulePath[1],policy=tripSchedulePolicy(env),capability=tripScheduleCapability(policy,trip,fullRuntime?.capability(trip).mode==='active');
   if(!capability)return denied('schedule_unavailable',404);
   return await tripScheduleHandler(request,{trip,db:session(env),enabledTrips:Object.keys(policy.trips).filter(key=>policy.trips[key].mode==='active'),historicalTrips:policy.historicalTrips,allowedIds:capability.ids,timingPolicy:tripScheduleTimingPolicy(env)});
  }
  if(runtimePath){
   if(request.method!=='GET'||url.search||url.hash)return denied('invalid_request',400);
   if(fullRuntime?.capability(runtimePath[1]).mode!=='active')return denied('trip_runtime_not_active',404);
   return json({ok:true,...await fullRuntime.load(runtimePath[1])});
  }
  const bookingsOwned=bookingServiceFlag(env);
  if(url.pathname.startsWith('/api/internal/bookings/')){
   if(!/^\/api\/internal\/bookings\/trips\/([a-z][a-z0-9-]{0,79})\/source$/.test(url.pathname))return denied('not_found',404);
   if(!bookingsOwned)return denied('bookings_not_active',404);
   const forbiddenSecrets=Object.entries(env).filter(([key,value])=>key.startsWith('REGISTRY_')&&typeof value==='string'&&value.length>0).map(([,value])=>value);
   return await createBookingSource(session(env),{enabled:true,secret:env.BOOKING_SOURCE_TOKEN,forbiddenSecrets,authority:env.TRIP_RUNTIME_D1===undefined?undefined:JSON.parse(env.TRIP_RUNTIME_D1)}).read(request);
  }
  const mealOwned=mealCatalogFlag(env),quizOwned=quizCatalogFlag(env),quizCatalogPath=url.pathname.match(/^\/api\/trips\/([a-z][a-z0-9-]{0,79})\/quiz-catalog$/);
  if(quizCatalogPath){
   if(request.method!=='GET'||url.search||url.hash)return denied('invalid_request',400);
   if(!quizOwned)return denied('quiz_catalog_inactive',404);
   return json((await createQuizCatalog(session(env)).load(quizCatalogPath[1])).catalog);
  }
  const registryOwner=url.pathname.match(/^\/api\/internal\/registry\/owner\/(new-trip-context|new-trip-draft|reviewed-route|trip-bounds|finance-provider)$/);
  if(registryOwner){
   const isRoute=registryOwner[1]==='reviewed-route',isBounds=registryOwner[1]==='trip-bounds',isFinance=registryOwner[1]==='finance-provider';
   // Source migrations can update the already-active D1 journal before public
   // Registry consumers switch. This gate never enables draft creation or reads.
   const migrationEnabled=(isRoute||isBounds||isFinance)&&env.REGISTRY_OWNER_MIGRATIONS==='active';
   if(env.REGISTRY_D1!=='active'&&!migrationEnabled)return denied('registry_owner_inactive');
   const credentials={owner:env.REGISTRY_OWNER_TOKEN,route:env.REGISTRY_ROUTE_TOKEN,bounds:env.REGISTRY_BOUNDS_TOKEN,read:env.REGISTRY_SOURCE_READ_TOKEN};
   const role=isRoute?'route':isBounds?'bounds':'owner',secret=credentials[role];
   if(secret&&Object.entries(credentials).some(([key,value])=>key!==role&&value===secret))return denied('registry_owner_not_configured');
   const service=createRegistryOwnerService(session(env),{secret,administrator:env.REGISTRY_OWNER_ADMINISTRATOR});
   return await(isRoute?service.reviewedRoute(request):isBounds?service.tripBounds(request):isFinance?service.financeProvider(request):registryOwner[1]==='new-trip-context'?service.context(request):service.draft(request));
  }
  const registrySource=url.pathname.match(/^\/api\/internal\/registry\/(metadata|catalog|trips\/([a-z][a-z0-9-]{0,79})\/(website|quiz|dinner|lunch))$/);
  const registryDraft=url.pathname.match(/^\/api\/internal\/registry\/drafts\/([a-z][a-z0-9-]{0,79})$/);
  if(registrySource||registryDraft){
   if(env.REGISTRY_D1!=='active')return denied('registry_not_active');
   const source=createRegistrySource(createRegistryStore(session(env)),{secret:env.REGISTRY_SOURCE_READ_TOKEN});
   return await(registryDraft?source.draft(request,{trip:registryDraft[1]}):registrySource[1]==='metadata'?source.metadata(request):registrySource[1]==='catalog'?source.catalog(request):source.trip(request,{trip:registrySource[2],kind:registrySource[3]}));
  }
  const app=appServicesFactory(['REGISTRY_D1','MANAGED_CONTENT_D1','PREFERENCES_D1','RATES_D1','WEATHER_D1','BOOKINGS_D1'].some(key=>env[key]==='active')?session(env):null,env);
  if(url.pathname==='/api/registry'){
   if(request.method!=='GET'||url.search)return denied('invalid_request',400);
   if(!app?.flags.REGISTRY_D1)return denied('registry_not_active',404);
   return json(await app.discovery());
  }
  const roster=url.pathname.match(/^\/api\/trips\/([a-z][a-z0-9-]{0,79})\/roster$/);
  if(roster){
   if(request.method!=='GET'||url.search)return denied('invalid_request',400);
   if(!app?.flags.REGISTRY_D1)return denied('registry_not_active',404);
   const value=await app.roster(roster[1]);return value?json(value):denied('unknown_trip',404);
  }
  if(url.pathname==='/api/rates'){
   if(request.method!=='GET')return denied('method_not_allowed',405);
   if(!app?.flags.RATES_D1)return denied('rates_not_active',404);
   return json(await app.rates(request));
  }
  const discovery=url.pathname==='/api/sync/config';
  const match=url.pathname.match(/^\/api\/trips\/([a-z][a-z0-9-]{0,79})\/(content|preferences|weather|finance|expenses|quiz|votes\/(lunch|dinner))$/);
  if(!discovery&&!match)return denied('not_found',404);
  const trip=discovery?url.searchParams.get('trip'):match[1];
  if(!slug(trip))return denied('invalid_request',400);
  const extended=discovery&&['2','3'].includes(url.searchParams.get('v'));
  const timingNegotiated=extended&&url.searchParams.get('v')==='3';
  if(discovery&&(request.method!=='GET'||[...url.searchParams.keys()].sort().join(',')!==(extended?'trip,v':'trip')))return denied('invalid_request',400);
  let entry,data,quizRuntime,mealRuntime;
  const quizRequest=quizOwned&&match?.[2]==='quiz',mealRequest=mealOwned&&['lunch','dinner'].includes(match?.[3]);
  if(quizRequest){const loaded=await createQuizCatalog(session(env)).load(trip);entry=loaded.entry;quizRuntime=loaded.runtime;}
  else if(mealRequest){const loaded=await createMealCatalog(session(env)).load(trip);entry=loaded.entry;mealRuntime=loaded.runtime;}
  else if((match?.[2]==='preferences'&&app?.flags.PREFERENCES_D1)||(app?.flags.WEATHER_D1&&(match?.[2]==='weather'||discovery)))entry=await app.entry(trip);
  else if(app?.flags.REGISTRY_D1){const kind=match?.[3]||match?.[2];entry=await app.entry(trip,['quiz','lunch','dinner'].includes(kind)?kind:'website');}
  else{const content=await catalog(request,env);entry=content.registry.find(item=>item.key===trip);data=Object.hasOwn(content.trips,trip)?content.trips[trip]:null;if(!data)return denied('unknown_trip',404);}
  if(!entry)return denied('unknown_trip',404);
  if(['content','preferences','weather'].includes(match?.[2])){
   const feature=match[2],flag={content:'MANAGED_CONTENT_D1',preferences:'PREFERENCES_D1',weather:'WEATHER_D1'}[feature];
   if(!app?.flags[flag])return denied(feature+'_not_active',404);
   if(feature==='preferences')return await app.preferences(request,trip);
   if(request.method!=='GET'||url.search)return denied('invalid_request',400);
   return json(await app[feature](trip));
  }
  if(match?.[2]==='finance'){
   if(request.method!=='GET'||url.search)return denied('invalid_request',400);
   if(!env.PRISM_FINANCE)return denied('finance_not_active',404);
   return json(await readFinance(env,trip));
  }
  const db=session(env),rows=await serviceRows(db,trip);
  if(discovery){
   const schedule=extended?tripScheduleCapability(tripSchedulePolicy(env),trip,fullRuntime?.capability(trip).mode==='active',timingNegotiated?tripScheduleTimingPolicy(env):null):null;
   return json({v:1,ok:true,trip,services:Object.fromEntries(Object.entries(scopes).map(([name,scope])=>[name,rows.some(row=>row.scope===scope&&['active','paused'].includes(row.mode))])),...(extended?{capabilities:{...Object.fromEntries(Object.entries({registry:'REGISTRY_D1',content:'MANAGED_CONTENT_D1',preferences:'PREFERENCES_D1',rates:'RATES_D1',weather:'WEATHER_D1'}).map(([key,flag])=>[key,app?.flags[flag]===true])),...(fullRuntime?{runtime:fullRuntime.capability(trip).mode==='active'}:{}),...(schedule?{schedule}:{})}}:{})});
  }
  const feature=match[3]||match[2],scope=scopes[feature],setting=rows.find(row=>row.scope===scope);
  if(!setting||setting.mode==='prepared')return denied('service_not_active',404);
  if(setting.mode==='paused')return denied('migration_paused');
  const store=createD1Store(db);
  // Active services must have a verified imported head. Never create an empty
  // replacement because a migration/import or binding is missing.
  if(!await store.load(scope,trip))return denied('migration_incomplete');
  let current;
  if(quizRequest)current=quizRuntime;
  else if(mealRequest)current=mealRuntime;
  else if(fullRuntime?.capability(trip).mode==='active'){
   // Keep native source/catalog verification separate from the current Registry
   // display roster. composeRoster clones; signed/stored runtime bytes stay intact.
   current=(await fullRuntime.load(trip)).runtime;
   if(app?.flags.REGISTRY_D1)current=await app.composeRoster(trip,current);
  }
  else if(app?.flags.MANAGED_CONTENT_D1)current=await app.load(trip);
  else{
   if(!data){const content=await catalog(request,env);data=Object.hasOwn(content.trips,trip)?content.trips[trip]:null;if(!data)throw Error('catalog_unavailable');}
   current=feature==='expenses'?data:await catalogProvider.load(data,{trip});
   if(app?.flags.REGISTRY_D1)current=await app.composeRoster(trip,current);
  }
  const execute=()=>{
   const config={...current,aliases:setting.aliases};
   if(feature==='expenses')return handleExpenses(request,{trip,store,config:expenseConfig(current,entry)});
   if(feature==='quiz')return handleQuiz(request.clone(),{trip,store,config});
   return handleVotes(request.clone(),{trip,meal:feature,store,config});
  };
  let response=await execute();
  if(feature!=='expenses'&&!quizRequest&&!mealRequest&&fullRuntime?.capability(trip).mode!=='active'&&!app?.flags.MANAGED_CONTENT_D1&&data.sections?.overview?.dataFeed){
   const reply=await response.clone().json();
   if(reply.ok===false&&['source_changed','unknown_player_or_quiz','unknown_player_or_dinner','unknown_choice'].includes(reply.error)){
    current=await catalogProvider.load(data,{trip,force:true});if(app?.flags.REGISTRY_D1)current=await app.composeRoster(trip,current);response=await execute();
   }
  }
  const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','no-referrer');
  return new Response(response.body,{status:response.status,headers});
 }catch(error){if(error?.message==='rates_invalid')return denied('invalid_request',400);return denied('service_unavailable');}
};
}
export const handleRuntime=createRuntime();
export default {fetch:handleRuntime,scheduled:createScheduledAppJobs()};
