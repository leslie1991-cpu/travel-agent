// Existing provider collection only. No configured trigger or startup job;
// deployment requires separate owner switches and prepared/live readback.
import {createAppServices} from './app-services.mjs';
import {createRateCollector} from './rate-collector.mjs';
import {createExternalProviders} from './external-providers.mjs';
const check=value=>{if(!value)throw Error('jobs_unavailable');};
const homeCurrency=zone=>({'Asia/Tokyo':'JPY','Asia/Shanghai':'CNY','Asia/Kuala_Lumpur':'MYR','Asia/Kuching':'MYR'})[zone];
function completed(trip,now){
 if(trip.status==='Past')return true;
 const instant=now();check(Number.isFinite(instant));
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:trip.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instant),value=type=>parts.find(part=>part.type===type).value;
 return value('year')+'-'+value('month')+'-'+value('day')>trip.end;
}
function enabled(env,key){check(env[key]===undefined||['inactive','active'].includes(env[key]));return env[key]==='active';}
export function createAppJobs({servicesFactory=createAppServices,collectorFactory=createRateCollector,providersFactory=createExternalProviders,now=Date.now}={}){
 check(typeof now==='function');
 return async function runAppJobs(env){
  const rates=enabled(env,'RATE_JOBS_D1'),weather=enabled(env,'WEATHER_JOBS_D1');
  if(!rates&&!weather)return {active:false};
  check(env.REGISTRY_D1==='active'&&env.TRAVEL_DB?.prepare);
  check(!rates||env.RATES_D1==='active');check(!weather||env.WEATHER_D1==='active'&&env.MANAGED_CONTENT_D1==='active');
  const db=typeof env.TRAVEL_DB.withSession==='function'?env.TRAVEL_DB.withSession('first-primary'):env.TRAVEL_DB;
  const providers=providersFactory(),app=servicesFactory(db,env,{fetchForecast:providers.fetchForecast});check(app);
  const loadTrips=async()=>{
   const catalog=await app.discovery();check(catalog?.ok===true&&Array.isArray(catalog.trips)&&catalog.trips.length<=5000);
   const trips=catalog.trips.filter(trip=>trip.recordType==='trip');
   // Fail closed instead of silently starving later registered trips. The
   // existing family installation has three; larger schedules need a cursor.
   check(trips.length<=16);return trips;
  };
  const trips=await loadTrips(),report={active:true,weather:{checked:0,failed:0},rates:null};
  if(weather)for(const trip of trips){
   if(completed(trip,now))continue;
   // Reviewed website route/source pin is mandatory even for a scheduled read.
   try{const current=await app.entry(trip.key);check(current);if(completed(current,now))continue;await app.refreshWeather(trip.key);report.weather.checked++;}catch{report.weather.failed++;}
  }
  if(rates){
   const collector=collectorFactory({db,enabled:true,now,loadTrips:async()=>(await loadTrips()).map(trip=>{
    const currency=homeCurrency(trip.timezone);check(currency&&['Past','Current','Upcoming'].includes(trip.status));
    return {id:trip.key,currency,start:trip.start,end:trip.end,completed:completed(trip,now)};
   }),fetchRevision:providers.fetchRevision,fetchArchive:providers.fetchArchive,fetchEstimate:providers.fetchEstimate});
   report.rates=await collector.run();
  }
  return report;
 };
}
export const runAppJobs=createAppJobs();
