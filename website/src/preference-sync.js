/* Fixed-profile expense defaults. Explicit operations only; no polling/import on GET. */
function createPreferenceSync(options) {
 'use strict';
 const copy=v=>JSON.parse(JSON.stringify(v)),canonical=v=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v,same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b)),fail=code=>{throw Error(code);};
 const check=(v,code='preferences_invalid')=>{if(!v)fail(code);},object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v,keys)=>object(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
 const identifier=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
 const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
 const bytes=v=>new TextEncoder().encode(v).length,trip=options.tripId,profile=options.profile;
 check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&!['constructor','prototype'].includes(trip)&&identifier(profile)&&profile!=='unselected');
 check(typeof options.validateDefaults==='function');
 let endpoint;try{const origin=options.origin||globalThis.location?.origin;endpoint=new URL(options.endpoint,origin);check(endpoint.origin===origin&&endpoint.pathname==='/api/trips/'+trip+'/preferences'&&!endpoint.search&&!endpoint.hash&&!endpoint.username&&!endpoint.password,'preferences_endpoint');}catch{fail('preferences_endpoint');}
 const url=endpoint.toString(),cacheKey='emilie-expense-defaults:v1:'+trip+':'+encodeURIComponent(profile),metadataKey='emilie-expense-defaults-sync:v1:'+trip+':'+encodeURIComponent(profile);
 const locks=options.locks===undefined?globalThis.navigator?.locks:options.locks,lockName=metadataKey+'|'+url;
 const fetchImpl=options.fetchImpl||globalThis.fetch,createId=options.createId||(()=>globalThis.crypto.randomUUID()),listeners=new Set();
 const timeoutMs=options.timeoutMs??10000;check(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=30000);
 let storage;try{storage=options.storage===undefined?globalThis.localStorage:options.storage;}catch{}
 let raw=null,cacheRaw=null,cache=null,phase='device',error=null,durable=true,blocked=false,sending=null,preparing=false;
 const empty=()=>({v:1,trip,profile,endpoint:url,head:null,pending:null,migrated:false});let record=empty();
 function defaults(value){const serialized=JSON.stringify(value);check(typeof serialized==='string'&&bytes(serialized)<=4096);const result=options.validateDefaults(copy(value));check(exact(result,['v','currency','payer','basis','network','rateMode','fee','fixedRates'])&&same(result,value));return copy(result);}
 function head(value){check(exact(value,['revision','preferences']));if(value.revision===null)check(value.preferences===null);else{check(revision(value.revision));defaults(value.preferences);}return copy(value);}
 function bodyFor(attempt){return JSON.stringify({v:1,trip,profile,id:attempt.id,revision:attempt.revision,preferences:attempt.preferences});}
 function pending(value){check(exact(value,['id','revision','preferences','body','kind','status'])&&identifier(value.id)&&(value.revision===null||revision(value.revision))&&['save','migration'].includes(value.kind)&&['queued','unknown','review'].includes(value.status));defaults(value.preferences);check(value.body===bodyFor(value)&&bytes(value.body)<=8192);return value;}
 function metadata(value){check(exact(value,['v','trip','profile','endpoint','head','pending','migrated'])&&value.v===1&&value.trip===trip&&value.profile===profile&&value.endpoint===url&&typeof value.migrated==='boolean');if(value.head!==null)head(value.head);if(value.pending!==null){pending(value.pending);check(value.head!==null&&(value.pending.revision===null||value.head.revision!==null&&value.pending.revision<=value.head.revision));if(value.pending.kind==='migration')check(value.migrated&&value.pending.revision===null);}check(bytes(JSON.stringify(value))<=32768);return value;}
 try{check(storage&&typeof storage.getItem==='function'&&typeof storage.setItem==='function','preferences_storage_unavailable');raw=storage.getItem(metadataKey);cacheRaw=storage.getItem(cacheKey);}
 catch{durable=false;phase='blocked';error='preferences_storage_unavailable';}
 if(durable&&raw!==null)try{check(typeof raw==='string'&&bytes(raw)<=32768);record=metadata(JSON.parse(raw));}catch{durable=false;blocked=true;phase='blocked';error='preferences_storage_invalid';}
 if(durable&&cacheRaw!==null)try{check(typeof cacheRaw==='string'&&bytes(cacheRaw)<=4096);cache=defaults(JSON.parse(cacheRaw));}catch{durable=false;blocked=true;phase='blocked';error='preferences_cache_invalid';}
 const currentPreferences=()=>record.pending?.preferences??record.head?.preferences??cache;
 function snapshot(){return copy({trip,profile,head:record.head,preferences:currentPreferences(),pending:record.pending,phase,error,durable});}
 function emit(){for(const listener of listeners)try{listener(snapshot());}catch{}}
 async function persist(change,readOnly=false){
  check(!blocked,'preferences_storage_invalid');
  try{
   check((durable||readOnly&&error==='preferences_storage_conflict')&&storage&&locks&&typeof locks.request==='function','preferences_storage_unavailable');
   return await locks.request(lockName,()=>{
    const latestRaw=storage.getItem(metadataKey),latestCache=storage.getItem(cacheKey);
    if(latestRaw!==raw||latestCache!==cacheRaw){
     // Another tab's identical verified read is not a competing edit. Refresh
     // only the CAS baseline; a pending or differing intent still fails closed.
     check(readOnly&&!record.pending&&!preparing&&!sending&&typeof latestRaw==='string'&&bytes(latestRaw)<=32768,'preferences_storage_conflict');
     check(same(metadata(JSON.parse(latestRaw)),record),'preferences_storage_conflict');
     check(latestCache===null||typeof latestCache==='string'&&bytes(latestCache)<=4096,'preferences_storage_conflict');
     const value=latestCache===null?null:defaults(JSON.parse(latestCache));
     check(same(value,currentPreferences()),'preferences_storage_conflict');raw=latestRaw;cacheRaw=latestCache;cache=copy(value);
    }
    const next=metadata(change(copy(record)));
    const nextRaw=JSON.stringify(next);storage.setItem(metadataKey,nextRaw);check(storage.getItem(metadataKey)===nextRaw,'preferences_storage_write_failed');raw=nextRaw;
    const value=next.pending?.preferences??next.head?.preferences??cache;if(value!==null){const nextCache=JSON.stringify(value);if(nextCache!==cacheRaw){storage.setItem(cacheKey,nextCache);check(storage.getItem(cacheKey)===nextCache,'preferences_storage_write_failed');cacheRaw=nextCache;}cache=copy(value);}record=copy(next);durable=true;
   });
  }catch(cause){durable=false;phase='blocked';error=/^preferences_storage_/.test(cause.message)?cause.message:'preferences_storage_write_failed';emit();throw Error(error);}
 }
 function adopt(next){
  head(next);const previous=record.head;
  if(previous!==null){if(previous.revision!==null&&(next.revision===null||next.revision<previous.revision))return false;if(previous.revision===next.revision){check(same(previous.preferences,next.preferences),'preferences_protocol');return false;}}
  record={...record,head:copy(next)};return true;
 }
 async function responseText(response){
  const length=response.headers?.get?.('content-length');check(length===undefined||length===null||/^\d+$/.test(length)&&Number(length)<=8192,'preferences_protocol');
  if(!response.body?.getReader){const text=await response.text();check(typeof text==='string'&&bytes(text)<=8192,'preferences_protocol');return text;}
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();fail('preferences_protocol');}chunks.push(value);}}finally{reader.releaseLock();}
  const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}return new TextDecoder('utf-8',{fatal:true}).decode(data);
 }
 async function transport(attempt=null){
  const controller=new AbortController();let expire;const deadline=new Promise((_,reject)=>{expire=reject;}),timer=setTimeout(()=>{controller.abort();expire(Error('preferences_timeout'));},timeoutMs);
  try{
   check(typeof fetchImpl==='function','preferences_unavailable');
   const response=await Promise.race([fetchImpl(attempt?url:url+'?profile='+encodeURIComponent(profile),{method:attempt?'POST':'GET',credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal,headers:{Accept:'application/json',...(attempt?{'Content-Type':'application/json'}:{})},...(attempt?{body:attempt.body}:{})}),deadline]);
   const reply=JSON.parse(await Promise.race([responseText(response),deadline]));check(object(reply)&&reply.v===1&&typeof reply.ok==='boolean','preferences_protocol');
   if(!reply.ok){const statuses={invalid_request:400,defaults_fixed:400,limit:413,access_denied:403,same_origin_required:403,method_not_allowed:405,preferences_not_active:404,migration_paused:503,preferences_stale:409,request_conflict:409,save_unknown:503,preferences_unavailable:503};check(exact(reply,['v','ok','error'])&&Object.hasOwn(statuses,reply.error)&&response.status===statuses[reply.error],'preferences_protocol');throw Error(reply.error);}
   check(response.status===200&&exact(reply,attempt?['v','ok','trip','profile','revision','preferences','receipt']:['v','ok','trip','profile','revision','preferences'])&&reply.trip===trip&&reply.profile===profile,'preferences_protocol');
   const next=head({revision:reply.revision,preferences:reply.preferences});
   if(attempt){const r=reply.receipt,accepted=attempt.revision===null?0:attempt.revision+1;check(exact(r,['id','acceptedRevision','replayed','changed'])&&r.id===attempt.id&&r.acceptedRevision===accepted&&revision(accepted)&&typeof r.replayed==='boolean'&&typeof r.changed==='boolean'&&next.revision!==null&&next.revision>=accepted,'preferences_protocol');if(next.revision===accepted)check(same(next.preferences,attempt.preferences),'preferences_protocol');}
   return next;
  }catch(cause){if(['invalid_request','defaults_fixed','limit','access_denied','same_origin_required','method_not_allowed','preferences_not_active','migration_paused','preferences_stale','request_conflict','save_unknown','preferences_unavailable','preferences_protocol'].includes(cause.message))throw cause;fail(attempt?'save_unknown':'preferences_unavailable');}finally{clearTimeout(timer);}
 }
 async function load(){
  check(!blocked,'preferences_storage_invalid');
  try{const next=await transport();adopt(next);await persist(current=>current,true);phase=record.pending?record.pending.status==='review'?'review':'pending':'checked';error=null;emit();return snapshot();}
  catch(cause){if(phase!=='blocked'){phase=record.pending?.status==='review'?'review':'offline';error=cause.message;emit();}throw cause;}
 }
 async function freeze(value,kind){
  check(!record.pending,'preferences_pending');check(record.head!==null,'preferences_unchecked');check(record.head.revision===null||record.head.revision<Number.MAX_SAFE_INTEGER-1,'preferences_invalid');
  const id=createId();check(identifier(id));const attempt={id,revision:record.head.revision,preferences:defaults(value),body:'',kind,status:'queued'};attempt.body=bodyFor(attempt);
  const change=current=>{check(!current.pending,'preferences_pending');return {...current,pending:attempt,migrated:current.migrated||kind==='migration'};};try{await persist(change);}catch(cause){if(!record.pending)record={...record,pending:attempt,migrated:record.migrated||kind==='migration'};throw cause;}phase='pending';error=null;emit();
 }
 async function send(){
  check(!blocked,'preferences_storage_invalid');if(sending)return sending;check(record.pending,'preferences_no_pending');check(record.pending.status!=='review','preferences_review_required');
  const attempt=copy(record.pending);
  const operation=(async()=>{
   phase='syncing';error=null;emit();
   try{
    // Confirm the frozen request is still durable before any network mutation.
    await persist(current=>{check(current.pending?.body===attempt.body,'preferences_storage_conflict');return current;});const next=await transport(attempt);adopt(next);
    await persist(current=>{check(current.pending?.id===attempt.id&&current.pending.body===attempt.body,'preferences_storage_conflict');return {...current,pending:null};});phase='saved';error=null;emit();return snapshot();
   }catch(cause){
    if(phase!=='blocked'){
     const review=['preferences_stale','request_conflict'].includes(cause.message),code=review?cause.message:'save_unknown';
     try{if(record.pending?.id===attempt.id)await persist(current=>current.pending?.id===attempt.id?{...current,pending:{...current.pending,status:review?'review':'unknown'}}:current);}catch{}
     if(phase!=='blocked'){phase=review?'review':'unknown';error=code;emit();}
    }throw cause;
   }
  })();sending=operation;try{return await operation;}finally{if(sending===operation)sending=null;}
 }
 async function save(value){check(!sending&&!preparing,'preferences_inflight');preparing=true;try{await freeze(value,'save');}finally{preparing=false;}return send();}
 async function migrateLocalDefaults(){
  check(!record.pending,'preferences_pending');check(!record.migrated,'preferences_migration_complete');const candidate=cache===null?null:copy(cache);
  await load();if(record.head.revision!==null){await persist(current=>({...current,migrated:true}));return snapshot();}check(candidate!==null,'preferences_no_local_defaults');await freeze(candidate,'migration');return send();
 }
 async function discardPending(id){check(!sending,'preferences_inflight');check(record.pending?.id===id&&record.pending.status==='review','preferences_review_required');await persist(current=>{check(current.pending?.id===id&&current.pending.status==='review','preferences_review_required');return {...current,pending:null};});phase='checked';error=null;emit();return snapshot();}
 return {get busy(){return Boolean(preparing||sending);},snapshot,load,save,retry:send,migrateLocalDefaults,discardPending,subscribe(listener){check(typeof listener==='function');listeners.add(listener);return()=>listeners.delete(listener);},cacheKey,metadataKey};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createPreferenceSync;
else globalThis.createPreferenceSync=createPreferenceSync;
