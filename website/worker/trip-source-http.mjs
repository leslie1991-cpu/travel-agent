// Private owner transport. Exact externally reviewed request digests only;
// never a browser editor, generic SQL endpoint, schema installer or public source.
import {createTripSourceOwner} from './trip-source-owner.mjs';
import {managedCatalogDigest} from './managed-catalog.mjs';
const response=(body,status)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const check=(v,code)=>{if(!v)throw Error(code);};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
export async function handleTripSourceOwner(request,env,db,{factory=createTripSourceOwner}={}){
 try{
  const secret=env.TRIP_SOURCE_OWNER_TOKEN;
  check(hex(secret),'not_configured');
  const header=request.headers.get('Authorization');check(typeof header==='string'&&/^Bearer [a-f0-9]{64}$/.test(header),'denied');
  const supplied=header.slice(7);let difference=0;for(let i=0;i<64;i++)difference|=secret.charCodeAt(i)^supplied.charCodeAt(i);check(difference===0,'denied');
  check(!request.headers.has('Origin')&&![...request.headers.keys()].some(k=>k.toLowerCase().startsWith('sec-fetch-')),'denied');
  const url=new URL(request.url);check(request.method==='POST','method_not_allowed');check(!url.search&&!url.hash,'invalid_request');
  check(request.headers.get('Content-Type')?.split(';')[0].trim()==='application/json','invalid_request');
  const max=16*1024*1024,length=request.headers.get('Content-Length');check(length===null||/^\d+$/.test(length)&&Number(length)<=max,'limit');
  const reader=request.body?.getReader();check(reader,'invalid_request');const parts=[];let size=0;
  try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>max){await reader.cancel();throw Error('limit');}parts.push(r.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength;}
  let outer,pins;try{outer=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));pins=JSON.parse(env.TRIP_SOURCE_OWNER_APPROVALS);}catch{throw Error('invalid_request');}
  check(exact(outer,['v','operation','request'])&&outer.v===1&&['commit','setMode'].includes(outer.operation),'invalid_request');
  check(Array.isArray(pins)&&pins.length>=1&&pins.length<=20&&pins.every(p=>exact(p,['operation','trip','operationId','requestDigest','evidenceDigest','reviewDigest'])&&['commit','setMode'].includes(p.operation)&&[p.requestDigest,p.evidenceDigest,p.reviewDigest].every(hex)),'not_configured');
  const digest=await managedCatalogDigest(outer.request),pin=pins.find(p=>p.operation===outer.operation&&p.trip===outer.request?.trip&&p.operationId===outer.request?.operationId&&p.requestDigest===digest);
  check(pin,'unapproved');
  const service=factory(db,{authorizeOwner:async(_context,meta)=>meta.trip===pin.trip&&meta.operationId===pin.operationId,
   validateEvidence:async(evidence,meta)=>meta.requestDigest===pin.requestDigest&&evidence.evidenceDigest===pin.evidenceDigest&&evidence.reviewDigest===pin.reviewDigest});
  check(typeof service[outer.operation]==='function','not_configured');
  const result=await service[outer.operation](outer.request,{context:{requestDigest:digest}});
  // Only the service's explicit metadata acknowledgement, never input/source.
  return response({ok:true,...result},200);
 }catch(error){
  const statuses={not_configured:503,denied:403,method_not_allowed:405,invalid_request:400,limit:413,unapproved:403};
  const code=Object.hasOwn(statuses,error?.message)?error.message:'owner_operation_unavailable';
  return response({v:1,ok:false,error:code},statuses[code]??409);
 }
}
