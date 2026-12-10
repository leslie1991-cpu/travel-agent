// Server-only transport for authenticated drafts, reviewed bounds and route pins.
// No installation, workbook creation, activation or result writes occur here.
import {createRegistryStore,createRegistryOwner} from './registry.mjs';
import source from '../scripts/managed-registry-source.cjs';
import updates from '../scripts/registry-owner-updates.cjs';
const enc=new TextEncoder(),MAX_BODY=131072,MAX_REPLY=1048576;
const check=(ok,code='registry_owner_unavailable')=>{if(!ok)throw Error(code);};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const statuses={registry_owner_not_configured:503,registry_owner_denied:403,registry_owner_method:405,registry_owner_invalid:400,registry_owner_limit:413,registry_owner_stale:409,registry_owner_conflict:409,registry_owner_inactive:503};
export function createRegistryOwnerService(db,{secret,administrator,now=Date.now}={}){
 const configured=typeof secret==='string'&&/^[a-f0-9]{64}$/.test(secret)&&typeof administrator==='string'&&administrator===administrator.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(administrator);
 const expected=configured?crypto.subtle.digest('SHA-256',enc.encode(secret)):null,authorized=Symbol('authenticated Registry owner');
 // Construction performs no database IO. Neither credential possession nor
 // a selected profile exposes generic prepare/transition/archive operations.
 const store=createRegistryStore(db),owner=createRegistryOwner(db,{authorizeOwner:async context=>context===authorized,validateSnapshot:snapshot=>source.verifyRegistrySnapshot(snapshot),now});
 async function authenticate(request,method){
  check(configured,'registry_owner_not_configured');
  check(!request.headers.has('Origin')&&![...request.headers.keys()].some(key=>key.toLowerCase().startsWith('sec-fetch-')),'registry_owner_denied');
  const raw=request.headers.get('Authorization');check(typeof raw==='string'&&/^Bearer [a-f0-9]{64}$/.test(raw),'registry_owner_denied');
  const supplied=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(raw.slice(7)))),wanted=new Uint8Array(await expected);let difference=0;
  for(let i=0;i<32;i++)difference|=supplied[i]^wanted[i];check(difference===0,'registry_owner_denied');
  check(request.method===method,'registry_owner_method');const url=new URL(request.url);check(!url.search&&!url.hash&&!url.username&&!url.password,'registry_owner_invalid');
 }
 async function body(request){
  check(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()==='application/json','registry_owner_invalid');
  const length=request.headers.get('Content-Length');check(length===null||/^\d+$/.test(length)&&Number(length)<=MAX_BODY,'registry_owner_limit');
  const reader=request.body?.getReader();check(reader,'registry_owner_invalid');let size=0;const chunks=[];
  try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>MAX_BODY){await reader.cancel();throw Error('registry_owner_limit');}chunks.push(part.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.byteLength;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('registry_owner_invalid');}
 }
 const sameHead=(a,b)=>a?.mode===b?.mode&&a?.revision===b?.revision&&a?.snapshotRevision===b?.snapshotRevision;
 async function current(){
  const head=await store.status();check(head?.mode==='active','registry_owner_inactive');
  const {snapshot}=await owner.readArchiveSnapshot({revision:head.snapshotRevision,context:authorized});
  check(source.verifyRegistrySnapshot(snapshot)===true);const latest=await store.status();check(sameHead(head,latest),'registry_owner_stale');
  return {head,snapshot};
 }
 async function finish(value,head){
  check(enc.encode(JSON.stringify(value)).length<=MAX_REPLY,'registry_owner_limit');
  const latest=await store.status();check(sameHead(head,latest)&&latest.mode==='active','registry_owner_stale');return response(value);
 }
 async function execute(request,method,run){try{await authenticate(request,method);return await run();}catch(error){const code=Object.hasOwn(statuses,error?.message)?error.message:error?.message==='registry_stale'?'registry_owner_stale':'registry_owner_unavailable';return response({v:1,ok:false,error:code},statuses[code]||503);}}
 return {
  context:request=>execute(request,'GET',async()=>{
   const {head,snapshot}=await current(),{trips,users,media}=snapshot.projection;
   return finish({v:1,ok:true,mode:'active',revision:head.revision,registry:snapshot.source.registryId,trips,users,media},head);
  }),
  draft:request=>execute(request,'POST',async()=>{
   const input=await body(request);check(exact(input,['v','expectedRevision','intent'])&&input.v===1&&integer(input.expectedRevision),'registry_owner_invalid');
   const {head,snapshot}=await current();check(input.intent?.binding?.administrator===administrator&&input.intent?.binding?.registry===snapshot.source.registryId,'registry_owner_denied');
   let prepared;try{const stamp=new Date(now()).toISOString();prepared=updates.appendNewTripDraft(snapshot,input.intent,{verifiedAt:stamp});}catch{throw Error('registry_owner_conflict');}
   if(!prepared.replayed){check(head.revision===input.expectedRevision,'registry_owner_stale');await owner.commit(prepared.snapshot,{expectedRevision:head.revision,context:authorized});}
   // A lost HTTP acknowledgement resumes from immutable operation evidence.
   // Re-read the actual accepted authority; never acknowledge only local intent.
   const after=await current();let receipt;try{receipt=updates.findNewTripDraft(after.snapshot,input.intent);}catch{throw Error('registry_owner_conflict');}
   check(receipt&&JSON.stringify(receipt)===JSON.stringify(prepared.receipt),'registry_owner_conflict');
   return finish({v:1,ok:true,mode:'active',revision:after.head.revision,sourceDigest:after.snapshot.source.digest,receipt,replayed:prepared.replayed},after.head);
  }),
  tripBounds:request=>execute(request,'POST',async()=>{
   const input=await body(request);check(exact(input,['v','expectedRevision','intent'])&&input.v===1&&integer(input.expectedRevision),'registry_owner_invalid');
   const {head,snapshot}=await current();check(input.intent?.binding?.administrator===administrator&&input.intent?.binding?.registry===snapshot.source.registryId,'registry_owner_denied');
   let prepared;try{prepared=updates.appendTripBounds(snapshot,input.intent,{verifiedAt:new Date(now()).toISOString()});}catch{throw Error('registry_owner_conflict');}
   if(!prepared.replayed){check(head.revision===input.expectedRevision,'registry_owner_stale');await owner.commit(prepared.snapshot,{expectedRevision:head.revision,context:authorized});}
   const after=await current();let receipt;try{receipt=updates.findTripBounds(after.snapshot,input.intent);}catch{throw Error('registry_owner_conflict');}
   check(receipt&&JSON.stringify(receipt)===JSON.stringify(prepared.receipt),'registry_owner_conflict');
   const trip=after.snapshot.projection.trips.find(value=>value.key===input.intent.trip);check(trip,'registry_owner_conflict');
   // Exact retry acknowledges its immutable operation while reporting the latest
   // accepted bounds; it never restores an older date or Registry suffix.
   return finish({v:1,ok:true,mode:'active',revision:after.head.revision,sourceDigest:after.snapshot.source.digest,receipt,replayed:prepared.replayed,trip},after.head);
  }),
  financeProvider:request=>execute(request,'POST',async()=>{
   const input=await body(request);check(exact(input,['v','expectedRevision','intent'])&&input.v===1&&integer(input.expectedRevision),'registry_owner_invalid');
   const {head,snapshot}=await current();check(input.intent?.binding?.administrator===administrator&&input.intent?.binding?.registry===snapshot.source.registryId,'registry_owner_denied');
   let prepared;try{prepared=updates.appendFinanceProvider(snapshot,input.intent,{verifiedAt:new Date(now()).toISOString()});}catch{throw Error('registry_owner_conflict');}
   if(!prepared.replayed){check(head.revision===input.expectedRevision,'registry_owner_stale');await owner.commit(prepared.snapshot,{expectedRevision:head.revision,context:authorized});}
   const after=await current();let receipt;try{receipt=updates.findFinanceProvider(after.snapshot,input.intent);}catch{throw Error('registry_owner_conflict');}
   check(receipt&&JSON.stringify(receipt)===JSON.stringify(prepared.receipt),'registry_owner_conflict');
   const route=after.snapshot.projection.routes.find(value=>value.trip===input.intent.trip);check(route,'registry_owner_conflict');
   // A lost acknowledgement may follow a newer reviewed source pin. Return the
   // accepted current route, never replay the original route over that suffix.
   return finish({v:1,ok:true,mode:'active',revision:after.head.revision,sourceDigest:after.snapshot.source.digest,receipt,replayed:prepared.replayed,route},after.head);
  }),
  reviewedRoute:request=>execute(request,'POST',async()=>{
   const input=await body(request);check(exact(input,['v','expectedRevision','intent'])&&input.v===1&&integer(input.expectedRevision),'registry_owner_invalid');
   const {head,snapshot}=await current();check(input.intent?.binding?.administrator===administrator&&input.intent?.binding?.registry===snapshot.source.registryId,'registry_owner_denied');
   let prepared;try{prepared=updates.appendReviewedRoute(snapshot,input.intent,{verifiedAt:new Date(now()).toISOString()});}catch{throw Error('registry_owner_conflict');}
   if(!prepared.replayed){check(head.revision===input.expectedRevision,'registry_owner_stale');await owner.commit(prepared.snapshot,{expectedRevision:head.revision,context:authorized});}
   const after=await current();let receipt;try{receipt=updates.findReviewedRoute(after.snapshot,input.intent);}catch{throw Error('registry_owner_conflict');}
   check(receipt&&JSON.stringify(receipt)===JSON.stringify(prepared.receipt),'registry_owner_conflict');
   const route=after.snapshot.projection.routes.find(value=>value.trip===input.intent.trip);check(route,'registry_owner_conflict');
   // A replay may follow a later reviewed pin. Report that current route; the
   // Google owner must never restore an older staged state over it.
   return finish({v:1,ok:true,mode:'active',revision:after.head.revision,sourceDigest:after.snapshot.source.digest,receipt,replayed:prepared.replayed,route},after.head);
  })
 };
}
