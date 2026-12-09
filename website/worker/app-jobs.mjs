// Existing provider collection only. No configured trigger or startup job;
// deployment requires separate owner switches and prepared/live readback.
import {createAppServices} from './app-services.mjs';
import {createRateCollector} from './rate-collector.mjs';
import {createExternalProviders} from './external-providers.mjs';
import {createRegistryStore} from './registry.mjs';
const check=value=>{if(!value)throw Error('jobs_unavailable');};
const homeCurrency=zone=>({'Asia/Tokyo':'JPY','Asia/Shanghai':'CNY','Asia/Kuala_Lumpur':'MYR','Asia/Kuching':'MYR'})[zone];
function completed(trip,now){
 if(trip.status==='Past')return true;
 const instant=now();check(Number.isFinite(instant));
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:trip.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instant),value=type=>parts.find(part=>part.type===type).value;
 return value('year')+'-'+value('month')+'-'+value('day')>trip.end;
}
function enabled(env,key){check(env[key]===undefined||['inactive','active'].includes(env[key]));return env[key]==='active';}
export function createAppJobs({servicesFactory=createAppServices,collectorFactory=createRateCollector,providersFactory=createExternalProviders,registryFactory=createRegistryStore,now=Date.now}={}){
 check(typeof now==='function');
 return async function runAppJobs(env){
  const rates=enabled(env,'RATE_JOBS_D1'),weather=enabled(env,'WEATHER_JOBS_D1');
  if(!rates&&!weather)return {active:false};
  check(env.TRAVEL_DB?.prepare);check(!weather||env.REGISTRY_D1==='active');
  check(!rates||env.RATES_D1==='active');check(!weather||env.WEATHER_D1==='active'&&env.MANAGED_CONTENT_D1==='active');
  const db=typeof env.TRAVEL_DB.withSession==='function'?env.TRAVEL_DB.withSession('first-primary'):env.TRAVEL_DB;
  // A private, active Registry read does not activate its public consumers.
  // Native readers validate indexed records, reviewed source pins and each read.
  const registry=rates?registryFactory(db,{now}):null;
  const loadRateTrips=async()=>{
   const head=await registry.status();check(head?.mode==='active'&&Number.isSafeInteger(head.revision)&&head.revision>=0);
   const catalog=await registry.discovery();check(catalog?.revision===head.revision&&Array.isArray(catalog.trips)&&catalog.trips.length<=5000);
   const trips=catalog.trips.filter(trip=>trip.recordType==='trip');check(trips.length<=16);const seen=new Set(),result=[];
   for(const listed of trips){
    check(!seen.has(listed.key));seen.add(listed.key);
    const current=await registry.trip(listed.key),route=await registry.route(listed.key,'website');
    check(current?.revision===head.revision&&route?.revision===head.revision&&route.route&&current.trip?.key===listed.key&&current.trip.recordType==='trip');
    for(const key of ['start','end','timezone'])check(current.trip[key]===listed[key]);
    const trip=current.trip,currency=homeCurrency(trip.timezone);check(currency&&['Past','Current','Upcoming'].includes(trip.status));
    result.push({id:trip.key,currency,start:trip.start,end:trip.end,completed:completed(trip,now)});
   }
   const latest=await registry.status();check(latest?.mode==='active'&&latest.revision===head.revision);return result;
  };
  // Refuse bad authority/pins before constructing or dispatching any provider.
  if(rates)await loadRateTrips();
  const providers=providersFactory(),app=weather?servicesFactory(db,env,{fetchForecast:providers.fetchForecast}):null;check(!weather||app);
  const loadTrips=async()=>{
   const catalog=await app.discovery();check(catalog?.ok===true&&Array.isArray(catalog.trips)&&catalog.trips.length<=5000);
   const trips=catalog.trips.filter(trip=>trip.recordType==='trip');
   // Fail closed instead of silently starving later registered trips. The
   // existing family installation has three; larger schedules need a cursor.
   check(trips.length<=16);return trips;
  };
  const trips=weather?await loadTrips():[],report={active:true,weather:{checked:0,failed:0},rates:null};
  if(weather)for(const trip of trips){
   if(completed(trip,now))continue;
   // Reviewed website route/source pin is mandatory even for a scheduled read.
   try{const current=await app.entry(trip.key);check(current);if(completed(current,now))continue;await app.refreshWeather(trip.key);report.weather.checked++;}catch{report.weather.failed++;}
  }
  if(rates){
   const collector=collectorFactory({db,enabled:true,now,loadTrips:loadRateTrips,fetchRevision:providers.fetchRevision,fetchArchive:providers.fetchArchive,fetchEstimate:providers.fetchEstimate});
   report.rates=await collector.run();
  }
  return report;
 };
}
export const runAppJobs=createAppJobs();
