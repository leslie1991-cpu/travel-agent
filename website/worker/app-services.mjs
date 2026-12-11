// Composition only. Owner switches are absent by default; no schema, seed,
// activation, result reset or legacy writer changes occur on a request.
import {createRegistryStore} from './registry.mjs';
import {createRegistryContext} from './registry-context.mjs';
import {createManagedCatalogStore} from './managed-catalog.mjs';
import {createManagedRuntime} from './managed-runtime.mjs';
import {compose as composeBookingRuntime} from './booking-runtime.mjs';
import {createTripRuntime,createNativeTripCatalogReader} from './trip-runtime.mjs';
import {createTripRuntimeBinding} from './trip-runtime-binding.mjs';
import {validatePublicRuntime,verifyManagedRuntime} from './managed-validation.mjs';
import {createPreferenceStore,handlePreferences} from './preferences.mjs';
import {createRateStore,readPublicRate} from './rates.mjs';
import {createWeatherService} from './weather.mjs';
import {createWeatherCatalog} from './weather-catalog.mjs';
import {createD1Store} from './d1-store.mjs';

const check=(value,code='service_unavailable')=>{if(!value)throw Error(code);};
const switches=['REGISTRY_D1','MANAGED_CONTENT_D1','PREFERENCES_D1','RATES_D1','WEATHER_D1','BOOKINGS_D1'];
const copy=value=>structuredClone(value);
// Weather refreshes daily; the shared scheduler retains its hourly rate cadence.
export const WEATHER_REFRESH_MS=24*60*60*1000;
// Validate this switch even on independently scoped quiz/meal routes.
export function bookingServiceFlag(env){
 check(env.BOOKINGS_D1===undefined||['inactive','active'].includes(env.BOOKINGS_D1));
 const active=env.BOOKINGS_D1==='active';
 check(!active||env.REGISTRY_D1==='active'&&env.MANAGED_CONTENT_D1==='active');
 return active;
}
export function appServiceFlags(env){
 bookingServiceFlag(env);
 const flags={};for(const key of switches){check(env[key]===undefined||['inactive','active'].includes(env[key]));flags[key]=env[key]==='active';}
 check(!flags.MANAGED_CONTENT_D1||flags.REGISTRY_D1);
 return flags;
}
export function createAppServices(db,env,{fetchForecast}={}){
 const flags=appServiceFlags(env);if(!Object.values(flags).some(Boolean))return null;
 check(db?.prepare&&db?.batch);
 // Scoped defaults/weather may use native Registry context before its public
 // discovery/roster consumers switch. This does not activate those consumers.
 const registry=flags.REGISTRY_D1||flags.PREFERENCES_D1||flags.WEATHER_D1?createRegistryStore(db):null;
 const context=registry?createRegistryContext(registry,{loadLedger:trip=>createD1Store(db).load('expenses',trip)}):null;
 const managed=flags.MANAGED_CONTENT_D1?createManagedRuntime({enabled:true,
  store:createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),
  loadRegistry:context.loadRoster,validateRuntime:validatePublicRuntime}):null;
 const bookings=flags.BOOKINGS_D1?composeBookingRuntime(db,{loadManaged:trip=>managed.load(trip)}):null;
 // A whole-trip native source owns its bookings too. A separately prepared
 // booking packet for that trip is an archive, never a second runtime head.
 const nativeBinding=managed&&env.TRIP_RUNTIME_D1!==undefined?createTripRuntimeBinding(db):null;
 const nativeReader=nativeBinding?createNativeTripCatalogReader(db):null;
 const native=nativeBinding?createTripRuntime({authority:JSON.parse(env.TRIP_RUNTIME_D1),readCatalog:nativeReader.readCatalog,readBindingSnapshot:nativeBinding.readBindingSnapshot}):null;
 const nativeSelected=trip=>native?.capability(trip).mode==='active';
 async function nativeManaged(trip,method){
  const initialSnapshot=await nativeBinding.readRegistryBindingSnapshot(trip),initial=initialSnapshot.binding;
  const accepted=await native.load(trip),value=await managed[method](trip);
  if(method==='load')check(value.rosterRevision===initialSnapshot.registry.revision,'trip_runtime_unavailable');
  check(initial?.source&&accepted.mode==='active'&&value.mode==='active','trip_runtime_unavailable');
  check(value.revision===accepted.revision&&value.version===accepted.version&&JSON.stringify(value.stored)===JSON.stringify(accepted.stored),'trip_runtime_unavailable');
  const c=initial.catalog,s=initial.source;
  check(c.mode==='active'&&c.revision===value.revision&&c.version===value.version&&c.checksum===value.stored.checksum&&c.runtimeChecksum===value.stored.runtimeChecksum,'trip_runtime_unavailable');
  check(JSON.stringify(c.source)===JSON.stringify(value.source)&&JSON.stringify(c.managed)===JSON.stringify(value.managed),'trip_runtime_unavailable');
  check(s.revision===accepted.source.revision&&s.version===accepted.source.version&&s.publicDigest===accepted.source.publicDigest,'trip_runtime_unavailable');
  // Managed validation composes the current Registry roster. Its additional
  // awaits may not return a replaced source/catalog/provenance binding.
  const final=await nativeBinding.readRegistryBindingSnapshot(trip);
  check(JSON.stringify(final)===JSON.stringify(initialSnapshot),'trip_runtime_unavailable');return value;
 }
 async function entryWithRevision(trip,kind='website'){
  check(registry,'registry_not_active');const found=await registry.trip(trip);
  if(!found.trip||found.trip.recordType!=='trip')return null;
  const route=await registry.route(trip,kind);check(route.revision===found.revision&&route.route,'registry_stale_read');
  const head=await registry.status();check(head?.mode==='active'&&head.revision===found.revision,'registry_stale_read');
  return found;
 }
 async function entry(trip,kind='website'){return (await entryWithRevision(trip,kind))?.trip??null;}
 async function load(trip){
  check(managed,'catalog_not_active');const current=await(nativeSelected(trip)?nativeManaged(trip,'load'):bookings?bookings.load(trip):managed.load(trip));
  check(current.mode==='active','catalog_not_active');return current.runtime;
 }
 async function composeRoster(trip,runtime){
  check(context,'registry_not_active');const roster=await context.loadRoster(trip);check(roster,'unknown_trip');
  const value=copy(runtime);check(value.sections?.overview&&value.images);
  const previous=value.sections.overview.participants??[],portraits=new Set(previous.map(person=>person.image).filter(Boolean));
  check(previous.every(person=>roster.participants.some(next=>next.id===person.id)),'registry_roster_conflict');
  for(const [key,image]of Object.entries(roster.images)){check(!Object.hasOwn(value.images,key)||portraits.has(key),'registry_image_conflict');value.images[key]=image;}
  value.sections.overview.participants=roster.participants;validatePublicRuntime(value,{trip});return value;
 }
 const weatherCatalog=flags.WEATHER_D1?createWeatherCatalog(db):null;
 async function weatherContext(trip){return (await weatherCatalog.load(trip)).context;}
 const weather=flags.WEATHER_D1?createWeatherService({db,enabled:true,loadTrip:weatherContext,fetchForecast,refreshMs:WEATHER_REFRESH_MS}):null;
 return {flags,entry,load,composeRoster,
  discovery:async()=>{check(registry,'registry_not_active');const value=await registry.discovery();return {v:1,ok:true,...value};},
  roster:async trip=>{
   check(context,'registry_not_active');const entry=await registry.trip(trip);
   // Discovery includes Prepared/Paused routes too. Reading the public roster
   // grants no source/editor permission, but drafts remain private.
   if(entry.trip?.recordType!=='trip')return null;
   const value=await context.loadRoster(trip);check(value&&entry.revision===value.revision,'registry_stale_read');
   const latest=await registry.status();check(latest?.mode==='active'&&latest.revision===value.revision,'registry_stale_read');
   return {ok:true,...value};
  },
  content:async trip=>{
   check(managed,'catalog_not_active');let value;
   if(nativeSelected(trip))value=await nativeManaged(trip,'publicContent');
   else if(bookings){
    // The guard's final joint snapshot must follow BOTH managed reads. Matching
    // envelopes ensure the bundle and accepted booking runtime share one version.
    const guarded=composeBookingRuntime(db,{loadManaged:async key=>{
     const runtime=await managed.load(key);value=await managed.publicContent(key);
     for(const field of ['v','trip','mode','revision','version','source','managed','stored'])check(JSON.stringify(value[field])===JSON.stringify(runtime[field]),'booking_unavailable');
     return runtime;
    }});
    await guarded.load(trip);
   }else value=await managed.publicContent(trip);
   check(value.mode==='active','catalog_not_active');return {ok:true,...value};
  },
  preferences:(request,trip)=>{check(flags.PREFERENCES_D1,'preferences_not_active');return handlePreferences(request,{trip,store:createPreferenceStore(db),resolveContext:context.resolvePreferences});},
  rates:request=>{check(flags.RATES_D1,'rates_not_active');return readPublicRate(request,createRateStore(db));},
  weather:trip=>{check(weather,'weather_not_active');return weather.readTrip(trip);},
  refreshWeather:trip=>{check(weather,'weather_not_active');return weather.refreshTrip(trip);}
 };
}
