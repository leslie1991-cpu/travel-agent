/* Durable device-first expense intents. Google acknowledgement remains separate. */
function createExpenseLocalSync(options) {
 'use strict';
 const api=options.api||globalThis.EmilieExpenses,remote=options.remote,tripId=options.tripId;
 const clone=value=>JSON.parse(JSON.stringify(value)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=code=>{throw Error(code);};
 let endpoint;try{const origin=options.origin||globalThis.location?.origin;endpoint=new URL(options.endpoint,origin);const app=origin&&endpoint.origin===origin&&endpoint.pathname==='/api/trips/'+encodeURIComponent(tripId)+'/expenses';if(!(app||endpoint.origin==='https://script.google.com'&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname))||endpoint.search||endpoint.hash||endpoint.username||endpoint.password)fail('endpoint');}catch{fail('endpoint');}
 if(!api||!remote||typeof remote.load!=='function'||typeof remote.save!=='function'||typeof tripId!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(tripId))fail('invalid');
 const namespace=tripId+'|'+endpoint.toString(),store=options.store||createExpenseLocalSync.createStore(options.indexedDB||globalThis.indexedDB,namespace);
 const clock=options.now||Date.now,later=options.setTimeout||globalThis.setTimeout.bind(globalThis),cancel=options.clearTimeout||globalThis.clearTimeout.bind(globalThis);
 const debounce=options.debounceMs??0,maxWait=options.maxWaitMs??15000,retryDelays=options.retryDelays||[5000,15000,30000,60000];
 const epoch=value=>value?.resetEpoch===undefined?{}:{resetEpoch:value.resetEpoch};
 const owner=options.ownerId||globalThis.crypto?.randomUUID?.()||('device_'+Math.random().toString(36).slice(2)),leaseMs=60000;
 const eventTarget=options.eventTarget||globalThis,listeners=new Set();
 let record=null,phase='loading',error=null,sending=false,destroyed=false,boot=null,job=null,timer=null,heartbeat=null,retries=0,retryNotBefore=0,forceAgain=false;
 let channel=null,lastEmission=null;
 const empty=()=>({v:1,key:namespace,tripId,base:null,context:null,entries:[],lease:null,syncedAt:null});
 function validate(value){
  if(!value||value.v!==1||value.key!==namespace||value.tripId!==tripId||!Array.isArray(value.entries)||value.entries.length>1000)fail('local_storage_invalid');
  if(value.base){api.validate(value.base);if(value.base.tripId!==tripId)fail('local_storage_invalid');}
  if(value.context&&(!Array.isArray(value.context.currencies)||!value.context.currencies.includes('SGD')))fail('local_storage_invalid');
  const ids=new Set();for(const entry of value.entries){if(!entry||typeof entry.id!=='string'||ids.has(entry.id)||!['queued','sending','unknown','review'].includes(entry.status)||typeof entry.type!=='string'||!entry.payload||typeof entry.baseline!=='string'||!Number.isFinite(entry.createdAt)||typeof entry.at!=='string'||(entry.profile!==null&&typeof entry.profile!=='string')||entry.attempt&&(!same(entry.attempt.payload,entry.payload)||entry.attempt.type!==entry.type||entry.attempt.id!==entry.id||!Number.isSafeInteger(entry.attempt.revision)))fail('local_storage_invalid');ids.add(entry.id);}
  for(const entry of value.entries)if(entry.resetEpoch!==undefined&&(!Number.isSafeInteger(entry.resetEpoch)||entry.resetEpoch<=0)||entry.attempt&&entry.attempt.resetEpoch!==entry.resetEpoch)fail('local_storage_invalid');
  if(JSON.stringify(value).length>12*1024*1024)fail('local_storage_limit');return value;
 }
 async function read(){try{return validate(await store.read()||empty());}catch(cause){if(/^local_storage_/.test(cause.message))throw cause;fail('local_storage_unavailable');}}
 async function update(change){
  try{const result=await store.update(current=>validate(change(validate(current||empty()))));record=validate(result);return record;}
  catch(cause){if(/^local_storage_/.test(cause.message))throw cause;if(cause instanceof Error&&/^[a-z_]+$/.test(cause.message))throw cause;fail('local_storage_write_failed');}
 }
 function footprint(state,type,payload){
  const people=state.people,accounts=state.accounts;
  if(type==='expense')return JSON.stringify({people,accounts,expense:state.expenses.find(e=>e.id===payload.id)||null,adjustments:state.expenses.filter(e=>e.refundOf===payload.id)});
  if(type==='refund'||type==='partial_void')return JSON.stringify({people,accounts,expense:state.expenses.find(e=>e.id===payload.originalId)||null,adjustments:state.expenses.filter(e=>e.refundOf===payload.originalId)});
  if(type==='void')return JSON.stringify({expense:state.expenses.find(e=>e.id===payload.id)||null,adjustments:state.expenses.filter(e=>e.refundOf===payload.id)});
  if(type==='reverse')return JSON.stringify({people,accounts,payment:state.payments.find(p=>p.id===payload.id)||null});
  if(type==='group'||type==='person')return JSON.stringify({people,accounts,payments:state.payments});
  if(type==='resolve_rate'){const q=payload.quote,ids=new Set(state.expenses.filter(e=>!e.void&&!e.refundOf&&e.fx?.source==='reference'&&e.fx.pendingCard===q.provider&&e.currency===q.from&&e.date===q.date).map(e=>e.id));return JSON.stringify(state.expenses.filter(e=>ids.has(e.id)||ids.has(e.refundOf)));}
  return JSON.stringify({people,accounts,expenses:state.expenses,payments:state.payments});
 }
 // Compare financial dependencies, not roster labels or serialization order.
 // Retain original durable baselines so older queued intents remain recoverable.
 function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
 }
 const semanticSame=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 function dependencies(view,payload){
  if(!view||Object.keys(view).sort().join()!=='accounts,adjustments,expense,people'||!Array.isArray(view.people)||!Array.isArray(view.accounts)||!Array.isArray(view.adjustments)||!(view.expense===null||view.expense&&typeof view.expense==='object'&&!Array.isArray(view.expense)))throw Error('baseline');
  // A partial footprint is still required to be a valid historical ledger slice.
  // Invalid/unknown legacy bytes never authorize a more permissive comparison.
  api.validate({v:1,tripId,revision:0,people:view.people,accounts:view.accounts,expenses:[...(view.expense?[view.expense]:[]),...view.adjustments],payments:[],audit:[],requests:[]});
  const ids=new Set([...(payload.payers||[]),...(payload.split?.entries||[]),...(view.expense?.payers||[]),...(view.expense?.allocations||[]),...(view.expense?.split?.entries||[])].map(p=>p.personId));
  const people=[...ids].sort().map(id=>{const p=view.people.find(p=>p.id===id);return {id,accountId:p?.accountId??null};});
  const accounts=[...new Set(people.map(p=>p.accountId).filter(Boolean))].sort().map(id=>{
   const a=view.accounts.find(a=>a.id===id);return {id,contactId:a?.contactId??null,members:view.people.filter(p=>p.accountId===id).map(p=>p.id).sort()};
  });
  return {people,accounts,expense:view.expense,adjustments:view.adjustments};
 }
 function comparison(state,entry){
  const fresh=footprint(state,entry.type,entry.payload);
  if(fresh===entry.baseline)return {matches:true};
  if(!['expense','refund','partial_void'].includes(entry.type))return {matches:false,reason:'dependencies_changed',fields:[]};
  try{
   const before=dependencies(JSON.parse(entry.baseline),entry.payload),after=dependencies(JSON.parse(fresh),entry.payload);
   if(semanticSame(before,after))return {matches:true};
   if(!semanticSame(before.expense,after.expense)||!semanticSame(before.adjustments,after.adjustments))return {matches:false,reason:'entry_changed',fields:[...new Set([...Object.keys(before.expense||{}),...Object.keys(after.expense||{})])].filter(key=>!semanticSame(before.expense?.[key]??null,after.expense?.[key]??null)).concat(semanticSame(before.adjustments,after.adjustments)?[]:['adjustments'])};
   if(before.people.some((p,i)=>(p.accountId===null)!==(after.people[i]?.accountId===null)))return {matches:false,reason:'participants_changed',fields:[]};
   return {matches:false,reason:'grouping_changed',fields:[]};
  }catch{return {matches:false,reason:'dependencies_changed',fields:[]};}
 }
 function safeNewReview(state,entry){
  if(entry.status!=='review'||entry.error!=='stale'||entry.type!=='expense'||entry.attempt||entry.resetEpoch!==state.resetEpoch||receipt(state,entry)!=='missing')return false;
  try{return JSON.parse(entry.baseline).expense===null&&!state.expenses.some(e=>e.id===entry.payload.id)&&comparison(state,entry).matches;}catch{return false;}
 }
 function project(value){
  if(!value.base)return null;let state=clone(value.base);
  for(const entry of value.entries){
   if(entry.resetEpoch!==state.resetEpoch)continue;
   const receipt=state.requests.find(item=>item.id===entry.id);if(receipt){if(receipt.payload!==JSON.stringify({type:entry.type,payload:entry.payload}))continue;else continue;}
   if(entry.status==='review'||!comparison(state,entry).matches)continue;
   try{state=api.apply(state,{id:entry.id,revision:state.revision,type:entry.type,payload:entry.payload,...epoch(entry)},entry.profile?'self-reported:'+entry.profile:'family-link',entry.at);}catch{}
  }
  return state;
 }
 function status(){
  const entries=record?.entries||[];let current=phase;
  if(entries.some(e=>e.status==='review'))current='review';else if(sending&&entries.length)current='syncing';else if(entries.length&&current!=='offline'&&current!=='unavailable'&&current!=='busy')current='device';else if(!entries.length&&record?.base&&current!=='offline'&&current!=='unavailable'&&current!=='busy'&&current!=='loading')current='saved';
  return {phase:current,pending:entries.length,error,syncedAt:record?.syncedAt||null};
 }
 function emit(broadcast=true){
  if(destroyed)return;const value={state:record?project(record):null,status:status()},signature=JSON.stringify({value,context:record?.context,source:remote.source||'sheet'});if(signature===lastEmission)return;lastEmission=signature;for(const listener of listeners){try{listener(clone(value));}catch{}}
  if(broadcast)try{channel?.postMessage({changed:true});}catch{}
 }
 function clearTimer(){if(timer!==null){cancel(timer);timer=null;}}
 function arm(delay){
  if(destroyed)return;clearTimer();timer=later(()=>{timer=null;syncNow().catch(()=>{});},Math.max(0,delay));timer?.unref?.();
 }
 function schedule(){
  if(destroyed||!record?.entries.some(e=>e.status!=='review'))return;
  if(sending){forceAgain=true;return;}
  const active=record.entries.filter(e=>e.status!=='review'),oldest=Math.min(...active.map(e=>e.createdAt));arm(Math.max(Math.min(debounce,Math.max(0,oldest+maxWait-clock())),retryNotBefore-clock()));
 }
 function context(){return clone(record?.context||remote.context||{currency:'SGD',currencies:['SGD']});}
 function receipt(state,entry){const found=state.requests.find(item=>item.id===entry.id);return found?found.payload===JSON.stringify({type:entry.type,payload:entry.payload})?'same':'conflict':'missing';}
 async function adoptFresh(fresh){
  api.validate(fresh);if(fresh.tripId!==tripId)fail('invalid');
  await update(current=>{
   if(current.base&&(fresh.revision<current.base.revision||(fresh.resetEpoch??0)<(current.base.resetEpoch??0)))return current;
   const nextContext=remote.context||current.context||{currency:'SGD',currencies:['SGD']};
   if(!same(current.base,fresh)||!same(current.context,nextContext)||current.syncedAt===null)current.syncedAt=clock();
   current.base=clone(fresh);current.context=clone(nextContext);
   current.entries=current.entries.filter(entry=>entry.resetEpoch===fresh.resetEpoch&&receipt(fresh,entry)!=='same');
   for(const entry of current.entries)if(receipt(fresh,entry)==='conflict'){entry.status='review';entry.error='conflict';}
   for(const entry of current.entries)if(safeNewReview(fresh,entry)){entry.status='queued';entry.error=null;}
   return current;
  });
 }
 async function acquire(){let acquired=false;await update(current=>{if(!current.lease||current.lease.until<=clock()||current.lease.owner===owner){current.lease={owner,until:clock()+leaseMs};acquired=true;}return current;});return acquired;}
 async function renew(){await update(current=>{if(current.lease?.owner===owner)current.lease.until=clock()+leaseMs;return current;});}
 async function release(){await update(current=>{if(current.lease?.owner===owner)current.lease=null;return current;});}
 async function markReview(id,code){await update(current=>{const entry=current.entries.find(e=>e.id===id);if(entry){entry.status='review';entry.error=code;entry.attempt=null;}return current;});phase='review';error=code;emit();}
 async function pollEmpty(){
  try{
   await adoptFresh(await remote.load());
   phase=record.entries.some(entry=>entry.status==='review')?'review':record.entries.length?'device':'saved';error=phase==='review'?record.entries.find(entry=>entry.status==='review')?.error:null;retries=0;retryNotBefore=0;
  }catch(cause){phase=/^local_storage_/.test(cause.message)?'unavailable':cause.message==='busy'?'busy':'offline';error=cause.message;}
  emit();schedule();
 }
 async function processBatch(){
  if(options.online?.()===false||eventTarget.navigator?.onLine===false){phase='offline';error='offline';emit();return;}
  // Polls only read shared state. A sender lease must not turn an empty
  // queue into a local save, prevent fresh reads, or clear a prior read error.
  try{record=await read();}catch(cause){phase='unavailable';error=cause.message;emit();return;}
  if(!record.entries.length){await pollEmpty();return;}
  try{
   if(!await acquire()){
    record=await read();if(!record.entries.length){await pollEmpty();return;}
    if(phase!=='offline'&&phase!=='unavailable'&&phase!=='busy'){phase='device';error=null;}
    emit(false);arm(3000);return;
   }
  }catch(cause){phase='unavailable';error=cause.message;emit();return;}
  sending=true;phase='syncing';error=null;emit();
  const pulse=()=>{if(destroyed||!sending)return;renew().catch(()=>{});heartbeat=later(pulse,10000);heartbeat?.unref?.();};pulse();
  try{
   const fresh=await remote.load();await adoptFresh(fresh);emit();
   const batch=record.entries.filter(e=>e.status!=='review').map(e=>e.id);
   for(const id of batch){
    if(destroyed)break;record=await read();let entry=record.entries.find(e=>e.id===id);if(!entry||entry.status==='review')continue;
    if(record.lease?.owner!==owner)fail('busy');
    const base=record.base;
    if(entry.attempt){
     const found=receipt(base,entry);if(found==='same'){await adoptFresh(base);continue;}if(found==='conflict'){await markReview(id,'conflict');continue;}
     // Replaying a frozen uncertain request is safe only with its original bytes.
    }else{
     if(!comparison(base,entry).matches){await markReview(id,'stale');continue;}
     const request={id:entry.id,revision:base.revision,type:entry.type,payload:clone(entry.payload),...epoch(entry)};
     try{api.apply(base,request,entry.profile?'self-reported:'+entry.profile:'family-link',entry.at);}catch(cause){await markReview(id,cause.message);continue;}
     await update(current=>{const next=current.entries.find(e=>e.id===id);if(next&&!next.attempt){next.attempt=request;next.status='sending';}return current;});entry=record.entries.find(e=>e.id===id);
    }
    if(!entry)continue;
    let saved;
    try{saved=await remote.save(clone(entry.attempt),{profile:entry.profile});}
    catch(cause){
     if(cause.message==='reset'){await adoptFresh(await remote.load());if(!record.entries.some(e=>e.id===id))continue;await markReview(id,'reset');continue;}
     if(cause.message==='stale'){
      const latest=await remote.load();await adoptFresh(latest);entry=record.entries.find(e=>e.id===id);if(!entry)continue;
      if(comparison(record.base,entry).matches){
       // The server definitively rejected this revision. Safe target dependencies
       // permit one revision refresh; any later race waits for the next cycle.
       await update(current=>{const next=current.entries.find(e=>e.id===id);if(next){next.attempt={...next.attempt,revision:current.base.revision};next.status='sending';}return current;});entry=record.entries.find(e=>e.id===id);
       try{saved=await remote.save(clone(entry.attempt),{profile:entry.profile});}catch(retry){if(retry.message==='stale'){await update(current=>{const next=current.entries.find(e=>e.id===id);if(next){next.attempt=null;next.status='queued';}return current;});throw retry;}cause=retry;}
      }else{await markReview(id,'stale');continue;}
     }
     if(!saved){
      if(['save_unknown','busy','ledger','stale'].includes(cause.message)){
       if(cause.message==='save_unknown'){
        await update(current=>{const next=current.entries.find(e=>e.id===id);if(next)next.status='unknown';return current;});
        try{await adoptFresh(await remote.load());}catch{}
        if(!record.entries.some(e=>e.id===id)){emit();continue;}
       }
       throw cause;
      }
      await markReview(id,cause.message);continue;
     }
    }
    api.validate(saved);if(saved.tripId!==tripId||saved.resetEpoch!==entry.resetEpoch||receipt(saved,entry)!=='same')fail('save_unknown');
    await adoptFresh(saved);retries=0;retryNotBefore=0;emit();
   }
   phase=record.entries.some(e=>e.status==='review')?'review':record.entries.length?'device':'saved';error=phase==='review'?record.entries.find(e=>e.status==='review')?.error:null;retries=0;retryNotBefore=0;
  }catch(cause){
   phase=/^local_storage_/.test(cause.message)?'unavailable':cause.message==='busy'?'busy':'offline';error=cause.message;
   if(!destroyed&&record?.entries.some(e=>e.status!=='review')){const delay=retryDelays[Math.min(retries++,retryDelays.length-1)];retryNotBefore=clock()+delay;arm(delay);}
  }finally{
   sending=false;if(heartbeat!==null){cancel(heartbeat);heartbeat=null;}try{await release();}catch(cause){phase='unavailable';error=cause.message;}
   emit();if(!destroyed&&phase!=='offline'&&phase!=='unavailable'&&phase!=='busy'&&(forceAgain||record?.entries.some(e=>e.status!=='review'))){forceAgain=false;schedule();}
  }
 }
 async function initialize(){
  try{record=await read();if(record.base){phase=record.entries.length?'device':'saved';emit();arm(0);return project(record);}
   const fresh=await remote.load();await adoptFresh(fresh);phase='saved';emit();return project(record);
  }catch(cause){phase='unavailable';error=cause.message;emit();throw cause;}
 }
 async function load(){if(destroyed)fail('local_destroyed');if(record?.base)return clone(project(record));if(!boot)boot=initialize().catch(cause=>{boot=null;throw cause;});return boot;}
 async function save(request,settings={}){
  if(destroyed)fail('local_destroyed');
  const profile=typeof options.profile==='function'?options.profile():options.profile,chosen=typeof profile==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(profile)?profile:null;
  const original=clone(request),stamp=new Date(clock()).toISOString();await load();
  await update(current=>{
   const state=project(current);if(!state)fail('ledger');
   const prior=current.entries.find(entry=>entry.id===original.id);if(prior){if(prior.type!==original.type||!same(prior.payload,original.payload))fail('conflict');return current;}
   const source=settings.base||state;api.validate(source);if(source.tripId!==tripId)fail('invalid');
   if(source.resetEpoch!==state.resetEpoch||original.resetEpoch!==source.resetEpoch)fail('reset');
   if(!comparison(state,{type:original.type,payload:original.payload,baseline:footprint(source,original.type,original.payload)}).matches)fail('stale');
   const targetId=original.payload.id;
   if(current.entries.some(entry=>entry.attempt&&targetId&&(entry.payload.id===targetId||entry.payload.originalId===targetId)))fail('local_inflight');
   const rebased={...original,revision:state.revision};api.apply(state,rebased,chosen?'self-reported:'+chosen:'family-link',stamp);
   const last=current.entries.at(-1),coalesce=original.type==='expense'&&last?.type==='expense'&&last.payload.id===targetId&&!last.attempt&&last.status==='queued';
   const entry={id:original.id,type:original.type,payload:clone(original.payload),profile:chosen,createdAt:coalesce?last.createdAt:clock(),at:stamp,baseline:coalesce?last.baseline:footprint(state,original.type,original.payload),attempt:null,status:'queued',error:null,...epoch(source)};
   if(coalesce)current.entries.pop();current.entries.push(entry);return current;
  });
  phase=sending?'syncing':'device';error=null;emit();schedule();return clone(project(record));
 }
 async function syncNow(){
  if(destroyed)return;if(job)return job;clearTimer();
  if(!record?.base)await load();if(destroyed)return;if(job)return job;
  job=processBatch();try{await job;}finally{job=null;}return record?clone(project(record)):null;
 }
 async function resolve(id,action){
  if(!['retry','discard'].includes(action))fail('invalid');await load();
  await update(current=>{
   const entry=current.entries.find(e=>e.id===id);if(!entry||entry.status!=='review'||entry.attempt)fail('local_inflight');
   if(action==='discard')current.entries=current.entries.filter(e=>e.id!==id);
   else{const before=clone(current);before.entries=before.entries.slice(0,before.entries.findIndex(e=>e.id===id));const state=project(before);if(entry.resetEpoch!==state.resetEpoch)fail('reset');entry.baseline=footprint(state,entry.type,entry.payload);entry.status='queued';entry.error=null;entry.createdAt=clock();api.apply(state,{id:entry.id,revision:state.revision,type:entry.type,payload:entry.payload,...epoch(entry)},entry.profile?'self-reported:'+entry.profile:'family-link',entry.at);}
   return current;
  });phase=record.entries.length?'device':'saved';error=null;emit();schedule();return clone(project(record));
 }
 async function importDevice(value,id){
  await load();if(record.entries.length||sending||!await acquire())fail('local_pending');
  try{if((await read()).entries.length)fail('local_pending');const fresh=await remote.importDevice(value,id);await adoptFresh(fresh);phase='saved';emit();return clone(project(record));}finally{await release();}
 }
 function resume(){if(!destroyed){clearTimer();syncNow().catch(()=>{});}}
 function visibility(){if(eventTarget.document?.visibilityState==='visible')resume();}
 eventTarget.addEventListener?.('online',resume);eventTarget.addEventListener?.('focus',resume);eventTarget.document?.addEventListener?.('visibilitychange',visibility);
 const BC=options.BroadcastChannel===undefined?globalThis.BroadcastChannel:options.BroadcastChannel;
 try{if(BC){channel=new BC('emilie-expenses:'+namespace);channel.onmessage=async()=>{if(destroyed)return;try{record=await read();emit(false);schedule();}catch(cause){phase='unavailable';error=cause.message;emit(false);}};}}catch{}
 return {localFirst:true,get source(){return remote.source||'sheet';},load,save,syncNow,resolve,importDevice,subscribe(listener){listeners.add(listener);if(record)listener({state:clone(project(record)),status:status()});return ()=>listeners.delete(listener);},get status(){return clone(status());},get context(){return context();},get sharedState(){return record?.base?clone(record.base):null;},get pendingChanges(){return clone((record?.entries||[]).map(entry=>{if(entry.status!=='review'||!record?.base)return entry;const detail=entry.error==='conflict'?{reason:'request_conflict',fields:[]}:comparison(record.base,entry);return detail.matches?entry:{...entry,reviewDetails:{reason:detail.reason||'dependencies_changed',fields:detail.fields||[]}};}));},destroy(){destroyed=true;clearTimer();if(heartbeat!==null)cancel(heartbeat);eventTarget.removeEventListener?.('online',resume);eventTarget.removeEventListener?.('focus',resume);eventTarget.document?.removeEventListener?.('visibilitychange',visibility);channel?.close();listeners.clear();}};
}
createExpenseLocalSync.createStore=function(indexedDB,key){
 let opening;
 const open=()=>opening||(opening=new Promise((resolve,reject)=>{
  if(!indexedDB){reject(Error('local_storage_unavailable'));return;}const request=indexedDB.open('emilie-expense-local-v1',1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('ledgers'))request.result.createObjectStore('ledgers');};
  request.onerror=()=>reject(Error('local_storage_unavailable'));request.onblocked=()=>reject(Error('local_storage_blocked'));
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db);};
 }));
 const transaction=async change=>{
  const db=await open();return new Promise((resolve,reject)=>{
   let result,tx;try{tx=db.transaction('ledgers',change?'readwrite':'readonly',change?{durability:'strict'}:undefined);}catch{reject(Error('local_storage_unavailable'));return;}
   const store=tx.objectStore('ledgers'),request=store.get(key);tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(Error('local_storage_write_failed'));
   request.onsuccess=()=>{try{result=change?change(request.result||null):request.result||null;if(change)store.put(result,key);}catch(cause){tx.onabort=()=>reject(cause);tx.abort();}};
  });
 };
 return {read:()=>transaction(),update:change=>transaction(change)};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseLocalSync;
else globalThis.createExpenseLocalSync=createExpenseLocalSync;
