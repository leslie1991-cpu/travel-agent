/* Family-link shared ledger adapter. A failed shared save never becomes local. */
function createExpenseSync(options) {
 'use strict';
 const api=options.api||globalThis.EmilieExpenses,fetchImpl=options.fetchImpl||globalThis.fetch,maxBytes=3*1024*1024;
 const tripId=options.tripId,contextValue={currency:'SGD',currencies:['SGD']};let latest=null;
 const check=(ok,error='ledger')=>{if(!ok)throw Error(error);};
 const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(value);
 const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.prototype.hasOwnProperty.call(value,key));
 check(id(tripId),'trip');check(api&&typeof api.validate==='function');
 let endpoint,appBackend=false;
 function selectEndpoint(value){try{const origin=options.origin||globalThis.location?.origin,url=new URL(value,origin),app=Boolean(origin&&url.origin===origin&&url.pathname==='/api/trips/'+encodeURIComponent(tripId)+'/expenses');check((app||url.origin==='https://script.google.com'&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname))&&!url.search&&!url.hash&&!url.username&&!url.password,'endpoint');if(appBackend&&!app)return;endpoint=url;appBackend=app;}catch{throw Error('endpoint');}}
 selectEndpoint(options.endpoint);
 function byteLength(text){return typeof TextEncoder==='function'?new TextEncoder().encode(text).length:unescape(encodeURIComponent(text)).length;}
 function state(value,error){let validated;try{validated=api.validate(value);check(validated.tripId===tripId);}catch{throw Error(error);}return JSON.parse(JSON.stringify(validated));}
 function serialize(value,error){let body;try{body=JSON.stringify(value);check(typeof body==='string'&&byteLength(body)<=maxBytes,error);}catch{throw Error(error);}return body;}
 function selectedProfile(context){const selected=context&&Object.prototype.hasOwnProperty.call(context,'profile')?context.profile:typeof options.profile==='function'?options.profile():options.profile;return id(selected)&&latest?.people.some(person=>person.id===selected)?selected:undefined;}
 function requestValid(request){check(request&&exact(request,Object.hasOwn(request,'resetEpoch')?['id','revision','type','payload','resetEpoch']:['id','revision','type','payload'])&&(!Object.hasOwn(request,'resetEpoch')||Number.isSafeInteger(request.resetEpoch)&&request.resetEpoch>0)&&id(request.id)&&Number.isSafeInteger(request.revision)&&request.revision>=0&&typeof request.type==='string'&&['person','group','expense','void','refund','partial_void','payment','reverse','resolve_rate'].includes(request.type)&&request.payload&&typeof request.payload==='object'&&!Array.isArray(request.payload),'invalid');}
 function readContext(reply){
  const code=value=>typeof value==='string'&&/^[A-Z]{3}$/.test(value);check(code(reply.currency)&&Array.isArray(reply.currencies)&&reply.currencies.length>0&&reply.currencies.length<=12&&reply.currencies.every(code)&&new Set(reply.currencies).size===reply.currencies.length&&reply.currencies.includes('SGD')&&reply.currencies.includes(reply.currency));
  contextValue.currency=reply.currency;contextValue.currencies=[...reply.currencies];
 }
 async function stateHash(snapshot){
  const serialized=JSON.stringify(snapshot);let hash;
  if(typeof options.hashState==='function')hash=await options.hashState(serialized);
  else{check(globalThis.crypto?.subtle&&typeof TextEncoder==='function','invalid');const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(serialized));hash=Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('');}
  check(typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash),'invalid');return hash;
 }
 function adopt(value){if(!latest||(value.resetEpoch??0)>=(latest.resetEpoch??0)&&value.revision>latest.revision)latest=value;return JSON.parse(JSON.stringify(latest));}
 async function transport(method,body,migrationProof){
  const writing=method==='POST',ambiguous=writing?'save_unknown':'ledger';check(typeof fetchImpl==='function',ambiguous);
  if(typeof options.resolveEndpoint==='function'){try{selectEndpoint(await options.resolveEndpoint());}catch{throw Error(ambiguous);}}
  const url=new URL(endpoint.toString());if(!writing){url.searchParams.set('v','1');url.searchParams.set('trip',tripId);}
  let timer,signal;
  if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')signal=AbortSignal.timeout(writing?20000:8000);
  else if(typeof AbortController!=='undefined'){const controller=new AbortController();signal=controller.signal;timer=setTimeout(()=>controller.abort(),writing?20000:8000);}else throw Error(ambiguous);
  try{
   let response,text;try{response=await fetchImpl(url.toString(),{method,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:writing?{'Content-Type':'text/plain;charset=UTF-8',Accept:'application/json'}:{Accept:'application/json'},signal,...(writing?{body}:{})});check(response&&response.ok,ambiguous);const length=response.headers?.get?.('content-length');check(length===undefined||length===null||Number(length)<=maxBytes,ambiguous);text=await response.text();check(typeof text==='string'&&byteLength(text)<=maxBytes,ambiguous);}catch{throw Error(ambiguous);}
   let reply;try{reply=JSON.parse(text);}catch{throw Error(ambiguous);}
   check(reply&&typeof reply==='object'&&!Array.isArray(reply)&&reply.v===1&&typeof reply.ok==='boolean',ambiguous);
   if(!reply.ok){check(exact(reply,['v','ok','error'])&&typeof reply.error==='string'&&/^[a-z_]{1,40}$/.test(reply.error),ambiguous);throw Error(reply.error);}
   const expected=migrationProof?['v','ok','state','migration']:writing?['v','ok','state']:['v','ok','state','currency','currencies'];check(exact(reply,expected),ambiguous);
   if(migrationProof)check(exact(reply.migration,['id','hash'])&&reply.migration.id===migrationProof.id&&reply.migration.hash===migrationProof.hash,ambiguous);
   const validated=state(reply.state,ambiguous);if(!writing)readContext(reply);return validated;
  }finally{if(timer!==undefined)clearTimeout(timer);}
 }
 async function load(){return adopt(await transport('GET'));}
 async function save(request,context){
  requestValid(request);const savedRequest=JSON.parse(serialize(request,'invalid')),payload=JSON.stringify({type:savedRequest.type,payload:savedRequest.payload}),profile=selectedProfile(context);
  const body=serialize({v:1,trip:tripId,...(profile?{profile}:{}),request:savedRequest},'invalid'),saved=await transport('POST',body);
  check(saved.resetEpoch===savedRequest.resetEpoch&&saved.requests.some(record=>record.id===savedRequest.id&&record.payload===payload),'save_unknown');return adopt(saved);
 }
 async function importDevice(value,requestId){
  check(id(requestId),'invalid');const snapshot=state(value,'invalid');check(snapshot.revision>0,'invalid');const profile=selectedProfile(),body=serialize({v:1,trip:tripId,...(profile?{profile}:{}),action:'import',migration:{id:requestId,revision:0,state:snapshot}},'invalid'),hash=await stateHash(snapshot);
  const imported=await transport('POST',body,{id:requestId,hash});check(imported.revision>=snapshot.revision,'save_unknown');return adopt(imported);
 }
 return {load,save,importDevice,get source(){return appBackend?'app':'sheet';},get context(){return JSON.parse(JSON.stringify(contextValue));}};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseSync;
else globalThis.createExpenseSync=createExpenseSync;
