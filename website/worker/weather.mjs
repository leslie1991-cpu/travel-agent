// Inactive until the owner supplies enabled:true, trusted lifecycle/location
// loader and the existing provider adapter. This module has no network client,
// HTTP routes, background timers/alarms or result-table access.
export const WEATHER_VERSION=1;
export const FORECAST_PROVIDER='open-meteo-forecast';
const PROVIDERS=new Set([FORECAST_PROVIDER,'open-meteo-historical-forecast','open-meteo-era5-land']);
const HOUR=3600000,DAY=24*HOUR,MAX_TARGETS=366,MAX_LOCATIONS=64;
// SQLite samples this inside each mutation, after any queue/await delay.
const SQL_NOW="CAST(unixepoch('subsec')*1000 AS INTEGER)";
const deadlines=new Map();
const FAILURE_CATEGORIES={provider:['timeout','transport'],validation:['payload'],authority:['readback','fence'],persistence:['write']};
// Only these literals may leave a collector failure path. Never inspect or
// forward provider/DB error messages, URLs, response bodies or identities.
export function weatherFailureDiagnostic(value){return value&&Object.hasOwn(FAILURE_CATEGORIES,value.stage)&&FAILURE_CATEGORIES[value.stage].includes(value.category)?{stage:value.stage,category:value.category}:null;}
const OWN_FAILURE=Symbol('weather_failure');
const failure=(stage,category)=>Object.assign(Error('weather_unavailable'),{[OWN_FAILURE]:true,weatherFailure:{stage,category}});
const fail=()=>{throw Error('weather_unavailable');};
const at=async(stage,category,work)=>{try{return await work();}catch{throw failure(stage,category);}};
const check=v=>{if(!v)fail();};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v);
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const instant=v=>Number.isSafeInteger(v)&&v>=0;
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const clone=v=>structuredClone(v);
const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const json=v=>JSON.stringify(canonical(v));
const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json(v))))].map(v=>v.toString(16).padStart(2,'0')).join('');
function timezone(v){check(typeof v==='string'&&v.length<=80);try{new Intl.DateTimeFormat('en',{timeZone:v}).format();}catch{fail();}return v;}
function localDate(now,zone){const p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now),get=k=>p.find(v=>v.type===k).value;return get('year')+'-'+get('month')+'-'+get('day');}
function deadline(c){
 const key=c.endDate+'|'+c.timezone;if(deadlines.has(key))return deadlines.get(key);
 const next=new Date(Date.parse(c.endDate)+DAY).toISOString().slice(0,10),formatter=new Intl.DateTimeFormat('en-CA',{timeZone:c.timezone,year:'numeric',month:'2-digit',day:'2-digit'});
 const local=n=>{const p=formatter.formatToParts(n),get=k=>p.find(v=>v.type===k).value;return get('year')+'-'+get('month')+'-'+get('day');};
 let low=Date.parse(next)-36*HOUR,high=Date.parse(next)+36*HOUR;while(low<high){const mid=Math.floor((low+high)/2);if(local(mid)<next)low=mid+1;else high=mid;}
 if(deadlines.size>=128)deadlines.delete(deadlines.keys().next().value);deadlines.set(key,low);return low;
}
function tripContext(v,trip){
 check(object(v)&&v.id===trip&&date(v.startDate)&&date(v.endDate)&&v.startDate<=v.endDate&&['upcoming','active','completed'].includes(v.status));timezone(v.timezone);
 check(Array.isArray(v.locations)&&v.locations.length<=MAX_LOCATIONS);let total=0;const ids=new Set(),targets=new Set();
 for(const l of v.locations){check(object(l)&&id(l.id)&&!ids.has(l.id)&&number(l.latitude,-90,90)&&number(l.longitude,-180,180)&&Array.isArray(l.dates)&&l.dates.length>0);ids.add(l.id);
  check(l.dates.every(d=>date(d)&&d>=v.startDate&&d<=v.endDate)&&new Set(l.dates).size===l.dates.length);for(const d of l.dates){check(!targets.has(d));targets.add(d);}total+=l.dates.length;
 }check(total<=MAX_TARGETS);return v;
}
const completed=(c,now)=>c.status==='completed'||localDate(now,c.timezone)>c.endDate;
const locationValue=(c,l)=>({id:l.id,latitude:l.latitude,longitude:l.longitude,timezone:c.timezone});
function forecastPayload(raw,dates,zone){
 check(object(raw)&&(raw.provider===undefined||raw.provider===FORECAST_PROVIDER)&&raw.timezone===zone&&number(raw.latitude,-90,90)&&number(raw.longitude,-180,180));
 check(raw.daily_units?.temperature_2m_min==='°C'&&raw.daily_units?.temperature_2m_max==='°C'&&raw.hourly_units?.temperature_2m==='°C'&&raw.hourly_units?.precipitation_probability==='%');
 check(object(raw.daily)&&object(raw.hourly)&&Array.isArray(raw.daily.time)&&raw.daily.time.length<=16&&Array.isArray(raw.hourly.time)&&raw.hourly.time.length<=16*25);
 check(new Set(raw.daily.time).size===raw.daily.time.length&&raw.daily.time.every(date));
 for(const key of ['temperature_2m_min','temperature_2m_max','weather_code'])check(Array.isArray(raw.daily[key])&&raw.daily[key].length===raw.daily.time.length);
 for(const key of ['temperature_2m','precipitation_probability'])check(Array.isArray(raw.hourly[key])&&raw.hourly[key].length===raw.hourly.time.length);
 check(raw.hourly.time.every((t,i)=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:00$/.test(t)&&date(t.slice(0,10))&&Number(t.slice(11,13))<24&&(i===0||t>=raw.hourly.time[i-1])));
 return dates.map(d=>{
  const i=raw.daily.time.indexOf(d);check(i>=0);const low=raw.daily.temperature_2m_min[i],high=raw.daily.temperature_2m_max[i],code=raw.daily.weather_code[i];check(number(low,-100,70)&&number(high,-100,70)&&low<=high&&Number.isInteger(code)&&code>=0&&code<=99);
  const indices=raw.hourly.time.flatMap((t,i)=>t.startsWith(d+'T')?[i]:[]);check(indices.length>=23&&indices.length<=25);const labels=indices.map(i=>raw.hourly.time[i]);check(new Set(labels).size>=23&&labels.every(t=>labels.filter(v=>v===t).length<=2));
  const temperatures=indices.map(i=>raw.hourly.temperature_2m[i]),rain=indices.map(i=>raw.hourly.precipitation_probability[i]);check(temperatures.every(t=>t===null||number(t,-100,70))&&rain.every(t=>t===null||number(t,0,100)));
  return {date:d,payload:{timezone:zone,latitude:raw.latitude,longitude:raw.longitude,daily_units:clone(raw.daily_units),hourly_units:clone(raw.hourly_units),daily:{time:[d],temperature_2m_min:[low],temperature_2m_max:[high],weather_code:[code]},hourly:{time:indices.map(i=>raw.hourly.time[i]),temperature_2m:temperatures,precipitation_probability:rain}}};
 });
}
function unitsOnly(payload){
 // Provider unit objects can carry no arbitrary text/private response fields.
 for(const [units,allowed]of [[payload.daily_units,['time','temperature_2m_min','temperature_2m_max','weather_code']],[payload.hourly_units,['time','temperature_2m','precipitation_probability']]])check(object(units)&&Object.keys(units).every(k=>allowed.includes(k))&&(!Object.hasOwn(units,'time')||units.time==='iso8601')&&(!Object.hasOwn(units,'weather_code')||units.weather_code==='wmo code'));
 return payload;
}
function climatePayload(payload){
 check(object(payload)&&Object.keys(payload).sort().join(',')==='hours,referenceYears,source'&&Array.isArray(payload.hours)&&payload.hours.length===24&&payload.hours.every(v=>number(v,-100,70))&&Array.isArray(payload.referenceYears)&&payload.referenceYears.length>0&&payload.referenceYears.length<=30&&payload.referenceYears.every(v=>Number.isInteger(v)&&v>=1900&&v<=2100)&&typeof payload.source==='string'&&payload.source.length>0&&payload.source.length<=200&&!/[\x00-\x1f\x7f]/.test(payload.source));return payload;
}
async function decode(row){
 check(id(row.trip)&&row.version===1&&Number.isSafeInteger(row.revision)&&row.revision>0&&PROVIDERS.has(row.provider)&&date(row.date)&&['forecast','climate'].includes(row.kind)&&typeof row.payload_json==='string'&&new TextEncoder().encode(row.payload_json).length<=32768);
 const payload=JSON.parse(row.payload_json),location=JSON.parse(row.location_json);check(object(location)&&Object.keys(location).sort().join(',')==='id,latitude,longitude,timezone'&&location.id===row.location&&id(location.id)&&number(location.latitude,-90,90)&&number(location.longitude,-180,180));timezone(location.timezone);
 if(row.kind==='forecast'){check(row.provider===FORECAST_PROVIDER);check(json(unitsOnly(forecastPayload(payload,[row.date],location.timezone)[0].payload))===json(payload));}else{check(row.provider!==FORECAST_PROVIDER);climatePayload(payload);}
 check(instant(row.received_at)&&(row.fetched_at===null||instant(row.fetched_at))&&(row.issued_at===null||instant(row.issued_at)&&row.fetched_at!==null&&row.issued_at<=row.fetched_at)&&(row.refresh_after===null||instant(row.refresh_after)&&row.fetched_at!==null&&row.refresh_after>=row.fetched_at));
 check(await hash({provider:row.provider,location,payload})===row.payload_hash);
 return {v:1,trip:row.trip,date:row.date,kind:row.kind,label:row.kind==='forecast'?'Forecast':'Climate averages',revision:row.revision,provider:row.provider,location,payload,fetchedAt:row.fetched_at,issuedAt:row.issued_at,receivedAt:row.received_at,refreshAfter:row.refresh_after};
}
/**
 * Internal, owner-integrated API (no public write endpoint). weather_services
 * must be explicitly prepared/active by the owner; imports allow prepared,
 * operational reads/refresh require active; paused always fails closed.
 *
 * loadTrip(slug) -> {id,status:'upcoming'|'active'|'completed',startDate,
 *   endDate,timezone,locations:[{id,latitude,longitude,dates:[YYYY-MM-DD]}]}.
 * The trusted loader must exclude home/departure/return Singapore locations.
 * fetchForecast({provider,latitude,longitude,timezone,startDate,endDate,signal})
 * returns the existing Open-Meteo daily/hourly response, optionally with
 * fetchedAt/issuedAt Unix milliseconds from the adapter's original provenance.
 * Times in returned records are Unix milliseconds; absent prepared timestamps
 * remain null. Provider-grid lat/lon remain in payload; requested trusted
 * coordinates remain separately in location. All stored temperatures are °C.
 * readTrip(slug) reads retained forecast/climate records only. refreshTrip(slug)
 * is invoked exclusively by the owner's bounded scheduler, never by GET.
 * importPrepared(slug,records) is an explicit owner migration API, not a route;
 * records are {location,date,kind,provider,payload,fetchedAt,issuedAt,
 * receivedAt,refreshAfter?}. Climate payload is {hours:[24 temperatures],
 * referenceYears:[...],source}; forecast payload is the existing provider shape.
 * Successful content is retained indefinitely. Three consecutive failed
 * scheduled attempts stop that location; requests/clock expiry never re-arm it.
 */
export function createWeatherService({db,enabled=false,loadTrip,fetchForecast,now=Date.now,refreshMs=HOUR,maxRefreshPerRun=4,timeoutMs=5000}={}){
 check(typeof enabled==='boolean'&&typeof now==='function'&&Number.isSafeInteger(refreshMs)&&refreshMs>=HOUR&&refreshMs<=DAY&&Number.isInteger(maxRefreshPerRun)&&maxRefreshPerRun>=1&&maxRefreshPerRun<=16&&Number.isInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=30000);
 const pending=new Map();
 const time=()=>{const n=now();check(instant(n));return n;};
 const run=async(sql,params=[])=>{const r=await db.prepare(sql).bind(...params).run();check(r.success===true);return r.meta?.changes??0;};
 const rows=async(sql,params=[])=>{const r=await db.prepare(sql).bind(...params).all();check(r.success===true&&Array.isArray(r.results));return r.results;};
 async function context(trip,{prepared=false}={}){check(enabled&&id(trip)&&db&&typeof loadTrip==='function');const c=tripContext(await loadTrip(trip),trip),service=(await rows('SELECT mode FROM weather_services WHERE trip=?',[trip]))[0];check(service&&(service.mode==='active'||prepared&&service.mode==='prepared'));return c;}
 async function stopOwned(trip,location,token){return run(`UPDATE weather_refresh SET stopped=1,next_attempt_at=NULL,lease_token=NULL,lease_until=NULL WHERE trip=? AND location=? AND lease_token=? AND stopped=0 AND lease_until>${SQL_NOW} AND EXISTS(SELECT 1 FROM weather_services WHERE trip=weather_refresh.trip AND mode='active')`,[trip,location,token]);}
 async function readTrip(trip){
  try{const c=await context(trip),r=await rows('SELECT * FROM weather_records WHERE trip=? AND date>=? AND date<=? ORDER BY date,location,kind LIMIT ?',[trip,c.startDate,c.endDate,MAX_TARGETS*2+1]);check(r.length<=MAX_TARGETS*2);return{v:1,trip,records:await Promise.all(r.map(decode))};}catch{fail();}
 }
 async function refreshLocation(trip,c,l,dates){
  const started=time(),ends=deadline(c),token=crypto.randomUUID(),existing=(await at('authority','readback',()=>rows('SELECT * FROM weather_refresh WHERE trip=? AND location=?',[trip,l.id])))[0];
  if(existing&&(existing.stopped||existing.next_attempt_at>started||existing.lease_until>started))return {location:l.id,status:'not_due'};
  if(!existing){const retained=await at('authority','readback',()=>rows("SELECT date,refresh_after FROM weather_records WHERE trip=? AND location=? AND kind='forecast' AND date>=? AND date<=?",[trip,l.id,dates[0],dates.at(-1)]));if(dates.every(d=>retained.some(r=>r.date===d&&r.refresh_after>started)))return{location:l.id,status:'not_due'};}
  const claimed=await at('persistence','write',()=>run(`INSERT INTO weather_refresh(trip,location,failures,next_attempt_at,lease_token,lease_until,request_at,stopped) SELECT ?,?,0,NULL,?,?,?,0 WHERE ${SQL_NOW}<? AND ?>${SQL_NOW} AND EXISTS(SELECT 1 FROM weather_services WHERE trip=? AND mode='active')
   ON CONFLICT(trip,location) DO UPDATE SET lease_token=excluded.lease_token,lease_until=excluded.lease_until,request_at=excluded.request_at
   WHERE weather_refresh.stopped=0 AND (weather_refresh.next_attempt_at IS NULL OR weather_refresh.next_attempt_at<=excluded.request_at) AND (weather_refresh.lease_until IS NULL OR weather_refresh.lease_until<=excluded.request_at)`,[trip,l.id,token,started+timeoutMs+60000,started,ends,started+timeoutMs+60000,trip]));
  if(!claimed)return{location:l.id,status:'coalesced'};
  let timer,timedOut=false,stage='provider',category='transport';const controller=new AbortController();
  try{
   check(typeof fetchForecast==='function');
   const raw=await Promise.race([Promise.resolve().then(()=>fetchForecast({provider:FORECAST_PROVIDER,latitude:l.latitude,longitude:l.longitude,timezone:c.timezone,startDate:dates[0],endDate:dates.at(-1),signal:controller.signal})),new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;controller.abort();reject(Error('timeout'));},timeoutMs);})]);
   stage='authority';category='readback';
   const fresh=await context(trip),received=time();check(received>=started);const current=fresh.locations.find(v=>v.id===l.id);
   if(completed(fresh,received)||!current||json(locationValue(fresh,current))!==json(locationValue(c,l))||dates.some(d=>!current.dates.includes(d)||d<localDate(received,fresh.timezone))){const changed=await at('persistence','write',()=>stopOwned(trip,l.id,token));return{location:l.id,status:changed?'stopped':'stale'};}
   stage='validation';category='payload';
   const fetched=raw.fetchedAt===undefined?received:raw.fetchedAt,issued=raw.issuedAt??null;check(instant(fetched)&&fetched<=received+60000&&(issued===null||instant(issued)&&issued<=fetched));
   const forecasts=forecastPayload(raw,dates,c.timezone),refreshAfter=Math.max(received+refreshMs,fetched),statements=[];
   for(const {date:d,payload}of forecasts){stage='validation';category='payload';unitsOnly(payload);const content=json(payload),digest=await hash({provider:FORECAST_PROVIDER,location:locationValue(c,l),payload});check(new TextEncoder().encode(content).length<=32768);
    stage='persistence';category='write';
    statements.push(db.prepare(`INSERT INTO weather_records(trip,location,date,kind,version,revision,provider,location_json,payload_json,payload_hash,fetched_at,issued_at,received_at,refresh_after,request_at)
     SELECT ?,?,?,'forecast',1,1,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weather_refresh WHERE trip=? AND location=? AND lease_token=? AND stopped=0 AND lease_until>${SQL_NOW} AND ${SQL_NOW}<? AND EXISTS(SELECT 1 FROM weather_services WHERE trip=weather_refresh.trip AND mode='active'))
     ON CONFLICT(trip,location,date,kind) DO UPDATE SET revision=weather_records.revision+CASE WHEN weather_records.payload_hash!=excluded.payload_hash THEN 1 ELSE 0 END,provider=excluded.provider,location_json=excluded.location_json,payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,fetched_at=excluded.fetched_at,issued_at=excluded.issued_at,received_at=excluded.received_at,refresh_after=excluded.refresh_after,request_at=excluded.request_at
     WHERE excluded.request_at>weather_records.request_at AND excluded.fetched_at>=weather_records.fetched_at AND (weather_records.issued_at IS NULL OR excluded.issued_at IS NOT NULL AND excluded.issued_at>=weather_records.issued_at)`)
     .bind(trip,l.id,d,FORECAST_PROVIDER,json(locationValue(c,l)),content,digest,fetched,issued,received,refreshAfter,started,trip,l.id,token,deadline(fresh)));
   }
   stage='persistence';category='write';
   statements.push(db.prepare(`UPDATE weather_refresh SET failures=0,next_attempt_at=?,lease_token=NULL,lease_until=NULL WHERE trip=? AND location=? AND lease_token=? AND stopped=0 AND lease_until>${SQL_NOW} AND ${SQL_NOW}<? AND EXISTS(SELECT 1 FROM weather_services WHERE trip=weather_refresh.trip AND mode='active')`).bind(refreshAfter,trip,l.id,token,deadline(fresh)));
   const result=await db.batch(statements);check(result.length===statements.length&&result.every(v=>v.success===true));const completedWrite=(result.at(-1).meta?.changes??0)===1,saved=result.slice(0,-1).reduce((n,r)=>n+(r.meta?.changes??0),0);return{location:l.id,status:completedWrite?(saved?'refreshed':'retained'):'stale',dates:saved,...(!completedWrite?{failure:{stage:'authority',category:'fence'}}:{})};
  }catch(error){
   // Three failed scheduled attempts exhaust automatic retries for this location.
   // No request, clock tick or expired lease re-arms an exhausted job.
   const diagnostic=(error?.[OWN_FAILURE]&&weatherFailureDiagnostic(error.weatherFailure))||{stage,category:stage==='provider'&&timedOut?'timeout':category};
   let latest;try{latest=await context(trip);}catch{latest=null;diagnostic.stage='authority';diagnostic.category='readback';}const failedAt=time();if(!latest||completed(latest,failedAt)){const changed=await at('persistence','write',()=>stopOwned(trip,l.id,token));return{location:l.id,status:changed?'stopped':'stale',failure:diagnostic};}const changed=await at('persistence','write',()=>run(`UPDATE weather_refresh SET failures=MIN(failures+1,3),stopped=CASE WHEN failures>=2 THEN 1 ELSE 0 END,next_attempt_at=CASE WHEN failures>=2 THEN NULL ELSE ?+?*(1<<failures) END,lease_token=NULL,lease_until=NULL WHERE trip=? AND location=? AND lease_token=? AND stopped=0 AND lease_until>${SQL_NOW} AND ${SQL_NOW}<? AND EXISTS(SELECT 1 FROM weather_services WHERE trip=weather_refresh.trip AND mode='active')`,[failedAt,refreshMs,trip,l.id,token,deadline(latest)]));return{location:l.id,status:changed?'failed':'stale',failure:diagnostic};
  }finally{clearTimeout(timer);}
 }
 async function refreshTrip(trip){
  try{const c=await context(trip),n=time();if(completed(c,n))return{v:1,trip,status:'completed',locations:[]};check(typeof fetchForecast==='function');const today=localDate(n,c.timezone),last=new Date(Date.parse(today)+15*DAY).toISOString().slice(0,10),jobs=c.locations.map(l=>({l,dates:l.dates.filter(d=>d>=today&&d<=last).sort()})).filter(v=>v.dates.length);
   if(pending.has(trip))return clone(await pending.get(trip));check(pending.size<16);
   const work=(async()=>{const locations=[];let calls=0;for(const {l,dates}of jobs){if(calls>=maxRefreshPerRun)break;const latest=await context(trip);if(completed(latest,time()))break;const match=latest.locations.find(v=>v.id===l.id);if(!match||json(locationValue(latest,match))!==json(locationValue(c,l))||dates.some(d=>!match.dates.includes(d)))continue;const result=await refreshLocation(trip,latest,l,dates);locations.push(result);if(!['not_due','coalesced'].includes(result.status))calls++;}return{v:1,trip,status:locations.some(v=>v.failure)?'failed':'checked',locations};})();pending.set(trip,work);try{return clone(await work);}finally{if(pending.get(trip)===work)pending.delete(trip);}
  }catch(error){const diagnostic=(error?.[OWN_FAILURE]&&weatherFailureDiagnostic(error.weatherFailure))||{stage:'authority',category:'readback'};throw failure(diagnostic.stage,diagnostic.category);}
 }
 async function importPrepared(trip,records){
  try{const c=await context(trip,{prepared:true});check(Array.isArray(records)&&records.length>0&&records.length<=MAX_TARGETS*2);const seen=new Set(),statements=[];
   for(const r of records){check(object(r)&&['forecast','climate'].includes(r.kind)&&PROVIDERS.has(r.provider)&&date(r.date));const l=c.locations.find(v=>v.id===r.location);check(l&&l.dates.includes(r.date));const key=json([r.location,r.date,r.kind]);check(!seen.has(key));seen.add(key);check(instant(r.receivedAt)&&(r.fetchedAt===null||instant(r.fetchedAt)&&r.fetchedAt<=r.receivedAt+60000)&&(r.issuedAt===null||instant(r.issuedAt)&&r.fetchedAt!==null&&r.issuedAt<=r.fetchedAt));const refreshAfter=r.refreshAfter??null;check(refreshAfter===null||instant(refreshAfter)&&r.fetchedAt!==null&&refreshAfter>=r.fetchedAt);
    let payload;if(r.kind==='forecast'){check(r.provider===FORECAST_PROVIDER&&instant(r.fetchedAt));payload=unitsOnly(forecastPayload(r.payload,[r.date],c.timezone)[0].payload);}else{check(r.provider!==FORECAST_PROVIDER);payload=climatePayload(r.payload);}
    const content=json(payload);check(new TextEncoder().encode(content).length<=32768);statements.push(db.prepare(`INSERT INTO weather_records(trip,location,date,kind,version,revision,provider,location_json,payload_json,payload_hash,fetched_at,issued_at,received_at,refresh_after,request_at) SELECT ?,?,?,?,1,1,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weather_services WHERE trip=? AND mode IN ('prepared','active')) ON CONFLICT(trip,location,date,kind) DO UPDATE SET revision=weather_records.revision+1,provider=excluded.provider,location_json=excluded.location_json,payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,fetched_at=excluded.fetched_at,issued_at=excluded.issued_at,received_at=excluded.received_at,refresh_after=excluded.refresh_after,request_at=excluded.request_at WHERE excluded.provider=weather_records.provider AND (weather_records.issued_at IS NULL OR excluded.issued_at IS NOT NULL AND excluded.issued_at>=weather_records.issued_at) AND weather_records.payload_hash!=excluded.payload_hash AND excluded.request_at>weather_records.request_at AND (weather_records.fetched_at IS NULL OR excluded.fetched_at>=weather_records.fetched_at)`).bind(trip,l.id,r.date,r.kind,r.provider,json(locationValue(c,l)),content,await hash({provider:r.provider,location:locationValue(c,l),payload}),r.fetchedAt,r.issuedAt,r.receivedAt,refreshAfter,r.receivedAt,trip));
   }const replies=await db.batch(statements);check(replies.length===statements.length&&replies.every(v=>v.success===true));return{v:1,trip,imported:replies.reduce((n,v)=>n+(v.meta?.changes??0),0)};
  }catch{fail();}
 }
 return {readTrip,refreshTrip,importPrepared};
}
