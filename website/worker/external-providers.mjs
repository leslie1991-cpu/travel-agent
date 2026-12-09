// The existing upstreams only. Scheduling, leases and lifecycle stay in the
// reviewed D1 weather/rate services; this adapter cannot start a job itself.
import {validateRateRow} from './rates.mjs';
const check=value=>{if(!value)throw Error('provider_unavailable');};
const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const currencies=new Set(['JPY','CNY','MYR']),networks=new Set(['mastercard','visa']);
export function createExternalProviders({fetchImpl=globalThis.fetch,now=Date.now}={}){
 check(typeof fetchImpl==='function'&&typeof now==='function');
 async function body(url,{signal,maxBytes=16*1024*1024,missing=false}={}){
  const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',signal,headers:{Accept:'application/json','User-Agent':'EmilieTravel/1.0'}});
  if(missing&&response.status===404){await response.body?.cancel();return null;}check(response.ok);
  const length=response.headers.get('content-length');check(length===null||/^\d+$/.test(length)&&Number(length)<=maxBytes);
  const reader=response.body?.getReader();check(reader);const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error('provider_unavailable');}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.byteLength;}return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 }
 async function fetchRevision({signal}={}){const value=JSON.parse(await body('https://api.github.com/repos/cary17/daily-exchange-rates/commits/data',{signal,maxBytes:1024*1024}));check(typeof value.sha==='string'&&/^[a-f0-9]{40}$/.test(value.sha));return value.sha;}
 async function fetchArchive({network,day,currencies:selected,revision,signal}){
  check(networks.has(network)&&date(day)&&typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision)&&Array.isArray(selected)&&selected.length>0&&selected.every(value=>currencies.has(value))&&new Set(selected).size===selected.length);
  const root='https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/',file='history/'+day.slice(0,4)+'/'+day.slice(5,7)+'/'+network+'/'+day+'.json',raw=await body(root+file,{signal,missing:true});
  if(raw===null)return null;
  // Keep numeric JSON tokens intact for the collector's raw Visa precision.
  const metadata=JSON.parse(await body(root+'metadata/'+file,{signal}));return {body:raw,metadata};
 }
 async function fetchEstimate({day,currency,network,signal}){
  check(date(day)&&currencies.has(currency)&&networks.has(network));const url='https://api.frankfurter.dev/v2/rates?'+new URLSearchParams({base:currency,quotes:'SGD',providers:'ECB',date:day});
  let rawRate;const rows=JSON.parse(await body(url,{signal,maxBytes:65536}),(key,value,context)=>{if(key==='rate'&&typeof value==='number')rawRate=context?.source;return value;});
  check(Array.isArray(rows)&&rows.length===1&&rows[0].base===currency&&rows[0].quote==='SGD'&&date(rows[0].date)&&rows[0].date<=day&&Date.parse(day)-Date.parse(rows[0].date)<=7*86400000&&typeof rawRate==='string');
  return validateRateRow([day,currency,'SGD',network,rows[0].rate,'ecb-estimate',rows[0].date,new Date(now()).toISOString(),url,'','Estimated; selected network rate pending'],rawRate);
 }
 async function fetchForecast({provider,latitude,longitude,timezone,startDate,endDate,signal}){
  check(provider==='open-meteo-forecast'&&Number.isFinite(latitude)&&latitude>=-90&&latitude<=90&&Number.isFinite(longitude)&&longitude>=-180&&longitude<=180&&typeof timezone==='string'&&timezone.length<=80&&date(startDate)&&date(endDate)&&endDate>=startDate&&Date.parse(endDate)-Date.parse(startDate)<=15*86400000);new Intl.DateTimeFormat('en',{timeZone:timezone});
  const url='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:String(latitude),longitude:String(longitude),timezone,start_date:startDate,end_date:endDate,daily:'weather_code,temperature_2m_min,temperature_2m_max',hourly:'temperature_2m,precipitation_probability'});
  return JSON.parse(await body(url,{signal,maxBytes:1024*1024}));
 }
 return {fetchRevision,fetchArchive,fetchEstimate,fetchForecast};
}
