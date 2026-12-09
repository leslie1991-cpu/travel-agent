/* Read-only saved D1 weather. No provider fallback, refresh job or startup request. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.createManagedWeather=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const cache=[],MAX_ENTRIES=16,MAX_BYTES=16*1024*1024,MAX_RECORDS=732;
 const copy=value=>JSON.parse(JSON.stringify(value));
 const check=value=>{if(!value)throw Error('weather_unavailable');};
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const exact=(value,keys)=>object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');
 const number=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
 const instant=value=>Number.isSafeInteger(value)&&value>=0;
 const identifier=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
 const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 const bytes=value=>new TextEncoder().encode(value).length;
 function zone(value){check(typeof value==='string'&&value.length<=80);try{new Intl.DateTimeFormat('en',{timeZone:value});}catch{check(false);}return value;}
 function units(value,required,optional){
  check(object(value)&&Object.keys(value).every(key=>Object.hasOwn(required,key)||Object.hasOwn(optional,key)));
  for(const [key,unit]of Object.entries(required))check(value[key]===unit);
  for(const [key,unit]of Object.entries(optional))if(Object.hasOwn(value,key))check(value[key]===unit);
 }
 function forecast(payload,record){
  check(exact(payload,['timezone','latitude','longitude','daily_units','hourly_units','daily','hourly'])&&payload.timezone===record.location.timezone&&number(payload.latitude,-90,90)&&number(payload.longitude,-180,180));
  units(payload.daily_units,{temperature_2m_min:'°C',temperature_2m_max:'°C'},{time:'iso8601',weather_code:'wmo code'});
  units(payload.hourly_units,{temperature_2m:'°C',precipitation_probability:'%'},{time:'iso8601'});
  const d=payload.daily,h=payload.hourly;
  check(exact(d,['time','temperature_2m_min','temperature_2m_max','weather_code'])&&exact(h,['time','temperature_2m','precipitation_probability']));
  check(Array.isArray(d.time)&&d.time.length===1&&d.time[0]===record.date);
  for(const key of ['temperature_2m_min','temperature_2m_max','weather_code'])check(Array.isArray(d[key])&&d[key].length===1);
  check(number(d.temperature_2m_min[0],-100,70)&&number(d.temperature_2m_max[0],-100,70)&&d.temperature_2m_min[0]<=d.temperature_2m_max[0]&&Number.isInteger(d.weather_code[0])&&number(d.weather_code[0],0,99));
  check(Array.isArray(h.time)&&h.time.length>=23&&h.time.length<=25);
  for(const key of ['temperature_2m','precipitation_probability'])check(Array.isArray(h[key])&&h[key].length===h.time.length);
  const counts=new Map();
  for(let i=0;i<h.time.length;i++){
   const label=h.time[i];check(typeof label==='string'&&label.startsWith(record.date+'T')&&/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):00$/.test(label)&&(i===0||label>=h.time[i-1]));
   counts.set(label,(counts.get(label)||0)+1);check(counts.get(label)<=2);
   check(h.temperature_2m[i]===null||number(h.temperature_2m[i],-100,70));check(h.precipitation_probability[i]===null||number(h.precipitation_probability[i],0,100));
  }
  check(counts.size>=23);
 }
 function record(value,trip){
  check(exact(value,['v','trip','date','kind','label','revision','provider','location','payload','fetchedAt','issuedAt','receivedAt','refreshAfter'])&&value.v===1&&value.trip===trip&&date(value.date)&&Number.isSafeInteger(value.revision)&&value.revision>0);
  const l=value.location;check(exact(l,['id','latitude','longitude','timezone'])&&identifier(l.id)&&number(l.latitude,-90,90)&&number(l.longitude,-180,180));zone(l.timezone);
  check(instant(value.receivedAt)&&(value.fetchedAt===null||instant(value.fetchedAt))&&(value.issuedAt===null||instant(value.issuedAt)&&value.fetchedAt!==null&&value.issuedAt<=value.fetchedAt)&&(value.refreshAfter===null||instant(value.refreshAfter)&&value.fetchedAt!==null&&value.refreshAfter>=value.fetchedAt));
  check(bytes(JSON.stringify(value.payload))<=32768);
  if(value.kind==='forecast'){check(value.label==='Forecast'&&value.provider==='open-meteo-forecast');forecast(value.payload,value);}
  else{
   check(value.kind==='climate'&&value.label==='Climate averages'&&['open-meteo-historical-forecast','open-meteo-era5-land'].includes(value.provider));
   const p=value.payload;check(exact(p,['hours','referenceYears','source'])&&Array.isArray(p.hours)&&p.hours.length===24&&p.hours.every(v=>number(v,-100,70))&&Array.isArray(p.referenceYears)&&p.referenceYears.length>0&&p.referenceYears.length<=30&&p.referenceYears.every(v=>Number.isInteger(v)&&v>=1900&&v<=2100)&&typeof p.source==='string'&&p.source.length>0&&p.source.length<=200&&!/[\x00-\x1f\x7f]/.test(p.source));
  }
  return value;
 }
 function records(value,trip){
  check(exact(value,['v','trip','records'])&&value.v===1&&value.trip===trip&&Array.isArray(value.records)&&value.records.length<=MAX_RECORDS);
  const ids=new Set(),points=new Set();
  for(const item of value.records){record(item,trip);const id=JSON.stringify([item.date,item.kind,item.location.id]),point=JSON.stringify([item.date,item.kind,item.location.latitude,item.location.longitude,item.location.timezone]);check(!ids.has(id)&&!points.has(point));ids.add(id);points.add(point);}
  return copy(value.records);
 }
 async function responseText(response){
  const length=response.headers?.get?.('content-length');check(length===undefined||length===null||/^\d+$/.test(length)&&Number(length)<=MAX_BYTES);
  if(!response.body?.getReader){const text=await response.text();check(typeof text==='string'&&bytes(text)<=MAX_BYTES);return text;}
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();check(false);}chunks.push(value);}}finally{reader.releaseLock();}
  const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}return new TextDecoder('utf-8',{fatal:true}).decode(data);
 }
 return function createManagedWeather(options){
  const trip=options.trip,fetchImpl=options.fetchImpl||globalThis.fetch,now=options.now||Date.now,ttlMs=options.ttlMs??30000,timeoutMs=options.timeoutMs??8000;
  check(identifier(trip)&&typeof fetchImpl==='function'&&typeof now==='function'&&Number.isInteger(ttlMs)&&ttlMs>0&&ttlMs<=60000&&Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000);
  // An injected origin is useful in Node tests; it cannot redefine a browser's
  // actual same-origin boundary (including a client mounted after navigation).
  const browserOrigin=globalThis.location?.origin,origin=browserOrigin||options.origin;let endpoint;
  check(!browserOrigin||options.origin===undefined||options.origin===browserOrigin);
  try{endpoint=new URL(options.endpoint,origin);check(endpoint.origin===origin&&endpoint.pathname==='/api/trips/'+trip+'/weather'&&!endpoint.search&&!endpoint.hash&&!endpoint.username&&!endpoint.password);}catch{check(false);}
  const url=endpoint.href,time=()=>{const value=now();check(instant(value));return value;};
  function entry(){
   let index=cache.findIndex(value=>value.url===url&&value.trip===trip&&value.fetchImpl===fetchImpl&&value.now===now);
   if(index>=0){const value=cache.splice(index,1)[0];cache.push(value);return value;}
   if(cache.length>=MAX_ENTRIES){const idle=cache.findIndex(value=>!value.job);if(idle<0)return null;cache.splice(idle,1);}
   const value={url,trip,fetchImpl,now,records:null,checkedAt:null,failed:false,job:null};cache.push(value);return value;
  }
  async function load(value){
   if(value.job)return value.job;
   const checked=time();if(value.checkedAt!==null&&checked>=value.checkedAt&&checked-value.checkedAt<ttlMs)return;
   const job=(async()=>{
    const controller=new AbortController();let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('weather_unavailable'));},timeoutMs);});
    try{
     // The complete transport/body/validation races the deadline. A late fetch
     // can never publish a cache result after timeout or a later request.
     const next=await Promise.race([(async()=>{const response=await fetchImpl(url,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});check(response?.ok&&response.status===200);return records(JSON.parse(await responseText(response)),trip);})(),deadline]);
     value.records=next;value.failed=false;
    }catch{value.failed=true;}
    finally{clearTimeout(timer);value.checkedAt=time();}
   })();value.job=job;try{await job;}finally{if(value.job===job)value.job=null;}
  }
  return {async read(day,location){
   const d=typeof day==='string'?day:day?.date;
   check(date(d)&&exact(location,['latitude','longitude','timezone'])&&number(location.latitude,-90,90)&&number(location.longitude,-180,180));zone(location.timezone);
   // Freeze caller context before awaiting a shared request.
   const target=copy(location),state=entry();
   if(!state)return {forecast:null,hours:[],fetchedAt:null,refreshAfter:null,stale:true,kind:'unavailable',unavailable:true};
   await load(state);const current=time();
   const matching=(state.records||[]).filter(value=>value.date===d&&value.location.latitude===target.latitude&&value.location.longitude===target.longitude&&value.location.timezone===target.timezone);
   const found=matching.find(value=>value.kind==='forecast')||matching.find(value=>value.kind==='climate');
   if(!found)return {forecast:null,hours:[],fetchedAt:null,refreshAfter:null,stale:state.failed,kind:'unavailable',unavailable:true};
   const stale=state.failed||(found.refreshAfter===null?found.kind==='forecast':current>=found.refreshAfter);
   return copy({forecast:found.kind==='forecast'?found.payload:null,hours:found.kind==='forecast'?found.payload.hourly.time.map((label,i)=>({time:label.slice(11,16),temperature:found.payload.hourly.temperature_2m[i],rain:found.payload.hourly.precipitation_probability[i]})):found.payload.hours.map((temperature,i)=>({time:String(i).padStart(2,'0')+':00',temperature})),fetchedAt:found.fetchedAt,refreshAfter:found.refreshAfter,stale,kind:found.kind});
  }};
 };
});
