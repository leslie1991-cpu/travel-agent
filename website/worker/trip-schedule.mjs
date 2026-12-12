// Same-origin, typed family-link scheduling. No generic source/owner endpoint.
import {createTripScheduleWriter} from './trip-source-owner.mjs';
const reply=(body,status)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function handleTripSchedule(request,{trip,db,enabledTrips=[],historicalTrips=[],allowedIds=[],timingPolicy,storedAssetPaths,now}={}){
 try{
  const url=new URL(request.url),origin=request.headers.get('origin');
  if(request.method!=='POST'||url.search||url.hash||origin!==url.origin||request.headers.get('sec-fetch-site')==='cross-site'||request.headers.get('Content-Type')?.split(';')[0].trim()!=='application/json')throw Error('schedule_invalid');
  // Bounded stream, not an unbounded request.json() before checking size.
  const reader=request.body?.getReader();if(!reader)throw Error('schedule_invalid');let size=0;const parts=[];
  try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096){await reader.cancel();throw Error('schedule_invalid');}parts.push(part.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('schedule_invalid');}
  if(body?.trip!==trip)throw Error('schedule_invalid');
  const service=createTripScheduleWriter(db,{enabledTrips,historicalTrips,allowedIds,timingPolicy,storedAssetPaths,...(now===undefined?{}:{now})});
  return reply(await service.apply(body),200);
 }catch(error){
  const statuses={schedule_invalid:400,schedule_conflict:409,schedule_recovery:503,schedule_unavailable:404};
  const code=Object.hasOwn(statuses,error?.message)?error.message:'schedule_recovery';
  return reply({v:1,ok:false,error:code},statuses[code]);
 }
}
