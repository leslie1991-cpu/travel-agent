// Private owner transport. Exact externally reviewed request digests only;
// never a browser editor, generic SQL endpoint, schema installer or public source.
import {createTripSourceOwner} from './trip-source-owner.mjs';
import {createManagedCatalogStore,managedCatalogDigest} from './managed-catalog.mjs';
import sourceTools from '../scripts/trip-source-store.cjs';
import {createTripRuntimeBinding} from './trip-runtime-binding.mjs';
import catalogSource from '../scripts/managed-catalog-source.cjs';
import bookingSource from '../scripts/booking-source.cjs';
const response=(body,status)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const check=(v,code)=>{if(!v)throw Error(code);};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
function approvals(env){
 let pins;try{pins=JSON.parse(env.TRIP_SOURCE_OWNER_APPROVALS);}catch{throw Error('not_configured');}
 check(Array.isArray(pins)&&pins.length>=1&&pins.length<=20&&pins.every(p=>exact(p,['operation','trip','operationId','requestDigest','evidenceDigest','reviewDigest'])&&['commit','setMode'].includes(p.operation)&&[p.requestDigest,p.evidenceDigest,p.reviewDigest].every(hex)),'not_configured');return pins;
}
// This explicit opt-in never falls back to Worker configuration pins. Rows
// are inserted only through the separately authorized owner management path.
function d1ApprovalsEnabled(env){
 const value=env.TRIP_SOURCE_OWNER_APPROVALS_D1;
 check(value===undefined||value==='active','not_configured');return value==='active';
}
const selectors=(trip,operationId)=>typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&typeof operationId==='string'&&/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(operationId);
async function d1Approval(db,trip,operationId,expected=null){
 check(db&&typeof db.prepare==='function','not_configured');
 const reply=await db.prepare('SELECT trip,operation_id,operation,request_digest,evidence_digest,review_digest FROM trip_source_approvals WHERE trip=? AND operation_id=?'+(expected?' AND operation=? AND request_digest=? AND evidence_digest=? AND review_digest=?':'')).bind(trip,operationId,...(expected?[expected.operation,expected.requestDigest,expected.evidenceDigest,expected.reviewDigest]:[])).all();
 check(reply?.success===true&&Array.isArray(reply.results)&&reply.results.length<=1,'not_configured');
 if(!reply.results.length)return null;const row=reply.results[0];
 check(exact(row,['trip','operation_id','operation','request_digest','evidence_digest','review_digest'])&&selectors(row.trip,row.operation_id)&&row.trip===trip&&row.operation_id===operationId&&['commit','setMode'].includes(row.operation)&&[row.request_digest,row.evidence_digest,row.review_digest].every(hex),'not_configured');
 return {trip:row.trip,operationId:row.operation_id,operation:row.operation,requestDigest:row.request_digest,evidenceDigest:row.evidence_digest,reviewDigest:row.review_digest};
}
// Resolve only after authentication/pinning, from verified native current state.
// An incoming source packet can never grant itself stored-asset authority.
async function currentStoredAssetPaths(db,trip){const catalog=await createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>catalogSource.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:true})}).load(trip);check(catalog,'catalog_unavailable');return bookingSource.currentStoredAssetPaths(catalog);}
export async function inspectTripSourceOperation(db,{trip,operationId},{storedAssetPaths}={}){
 const result=await db.prepare('SELECT version FROM trip_source_versions WHERE trip=? AND operation_id=?').bind(trip,operationId).all();
 check(result?.success===true&&Array.isArray(result.results)&&result.results.length<=1,'inspection_unavailable');
 const saved=result.results.length?await sourceTools.createTripSourceStore(db,storedAssetPaths===undefined?{}:{storedAssetPaths}).loadVersion(trip,result.results[0].version):null;
 const binding=await createTripRuntimeBinding(db).readBindingSnapshot(trip);
 return {v:1,trip,operationId,readOnly:true,operation:saved?{found:true,requestDigest:saved.payload.provenance.ownerIntake?.requestDigest??null,source:{revision:saved.revision,version:saved.version,digest:saved.digest,publicDigest:saved.payload.digests.public}}:{found:false},binding};
}
export async function handleTripSourceOwner(request,env,db,{factory=createTripSourceOwner,inspect=inspectTripSourceOperation,loadStoredAssetPaths=currentStoredAssetPaths}={}){
 try{
  const secret=env.TRIP_SOURCE_OWNER_TOKEN;
  check(hex(secret),'not_configured');
  const header=request.headers.get('Authorization');check(typeof header==='string'&&/^Bearer [a-f0-9]{64}$/.test(header),'denied');
  const supplied=header.slice(7);let difference=0;for(let i=0;i<64;i++)difference|=secret.charCodeAt(i)^supplied.charCodeAt(i);check(difference===0,'denied');
  check(!request.headers.has('Origin')&&![...request.headers.keys()].some(k=>k.toLowerCase().startsWith('sec-fetch-')),'denied');
  const url=new URL(request.url),nativeApprovals=d1ApprovalsEnabled(env),pins=nativeApprovals?null:approvals(env);check(!url.hash,'invalid_request');
  if(request.method==='GET'){
   check([...url.searchParams.keys()].sort().join()==='operationId,trip','invalid_request');
   const trip=url.searchParams.get('trip'),operationId=url.searchParams.get('operationId');
   check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&typeof operationId==='string'&&/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(operationId),'invalid_request');
   check(nativeApprovals?await d1Approval(db,trip,operationId):pins.some(p=>p.trip===trip&&p.operationId===operationId),'unapproved');
   const storedAssetPaths=await loadStoredAssetPaths(db,trip);check(Array.isArray(storedAssetPaths),'catalog_unavailable');return response({ok:true,...await inspect(db,{trip,operationId},{storedAssetPaths})},200);
  }
  check(request.method==='POST','method_not_allowed');check(!url.search,'invalid_request');
  check(request.headers.get('Content-Type')?.split(';')[0].trim()==='application/json','invalid_request');
  const max=16*1024*1024,length=request.headers.get('Content-Length');check(length===null||/^\d+$/.test(length)&&Number(length)<=max,'limit');
  const reader=request.body?.getReader();check(reader,'invalid_request');const parts=[];let size=0;
  try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>max){await reader.cancel();throw Error('limit');}parts.push(r.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength;}
  let outer;try{outer=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('invalid_request');}
  check(exact(outer,['v','operation','request'])&&outer.v===1&&['commit','setMode'].includes(outer.operation),'invalid_request');
  const digest=await managedCatalogDigest(outer.request);
  if(nativeApprovals)check(selectors(outer.request?.trip,outer.request?.operationId),'invalid_request');
  const expectedPin={operation:outer.operation,requestDigest:digest,evidenceDigest:outer.request?.evidence?.evidenceDigest,reviewDigest:outer.request?.evidence?.reviewDigest};
  if(nativeApprovals)check([expectedPin.evidenceDigest,expectedPin.reviewDigest].every(hex),'unapproved');
  const pin=nativeApprovals?await d1Approval(db,outer.request.trip,outer.request.operationId,expectedPin):pins.find(p=>p.operation===outer.operation&&p.trip===outer.request?.trip&&p.operationId===outer.request?.operationId&&p.requestDigest===digest);
  check(pin&&pin.operation===outer.operation&&pin.requestDigest===digest,'unapproved');
  if(nativeApprovals)check(outer.request.evidence?.evidenceDigest===pin.evidenceDigest&&outer.request.evidence?.reviewDigest===pin.reviewDigest,'unapproved');
  const storedAssetPaths=await loadStoredAssetPaths(db,pin.trip);check(Array.isArray(storedAssetPaths),'catalog_unavailable');
  const service=factory(db,{storedAssetPaths,authorizeOwner:async(_context,meta)=>meta.trip===pin.trip&&meta.operationId===pin.operationId,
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
