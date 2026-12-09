/* Guarded D1 managed-field composition only. Never replaces a Sheet snapshot. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.createManagedContent=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const LIMIT=16*1024*1024,TTL=30000,TIMEOUT=8000;
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v,keys)=>object(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
 const check=v=>{if(!v)throw Error('content_unavailable');};
 const copy=v=>JSON.parse(JSON.stringify(v));
 const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
 const bytes=v=>new TextEncoder().encode(v).length;
 const transport=()=>{const error=Error('content_unavailable');error.transport=true;return error;};
 function component(v){check(exact(v,['revision','digest'])&&revision(v.revision)&&digest(v.digest));}
 function envelope(v,trip){
  check(exact(v,['ok','v','trip','mode','revision','version','source','managed','stored','bundle'])&&v.ok===true&&v.v===1&&v.trip===trip&&v.mode==='active'&&revision(v.revision)&&typeof v.version==='string'&&/^[a-f0-9-]{36}$/.test(v.version));
  component(v.source);component(v.managed);check(exact(v.stored,['checksum','runtimeChecksum'])&&digest(v.stored.checksum)&&digest(v.stored.runtimeChecksum));
  const b=v.bundle;check(exact(b,['version','trip','sourceDigest','records','manifestDigest'])&&b.version===1&&b.trip===trip&&b.sourceDigest===v.source.digest&&b.manifestDigest===v.managed.digest&&Array.isArray(b.records)&&b.records.length<=100000);
  return v;
 }
 function metadata(v){return JSON.stringify([v.revision,v.version,v.source.revision,v.source.digest,v.managed.revision,v.managed.digest,v.stored.checksum,v.stored.runtimeChecksum]);}
 function compatible(next,previous){
  if(!previous)return;
  check(next.revision>=previous.revision&&next.source.revision>=previous.source.revision&&next.managed.revision>=previous.managed.revision);
  if(next.revision===previous.revision)check(metadata(next)===metadata(previous));
  if(next.source.revision===previous.source.revision)check(next.source.digest===previous.source.digest);
  if(next.managed.revision===previous.managed.revision)check(next.managed.digest===previous.managed.digest);
 }
 function pointers(source,bundle){
  const escape=v=>v.replaceAll('~','~0').replaceAll('/','~1'),result=[];
  for(const record of bundle.records){
   check(object(record));if(record.family!=='translation')continue;
   const t=record.target;check(object(t)&&typeof t.field==='string');let path;
   if(t.kind==='path'){check(Array.isArray(t.path)&&t.path.every(v=>typeof v==='string'));path=[...t.path,t.field];}
   else{
    check(t.kind==='day'||t.kind==='day-stop');const days=(source.days||[]).map((d,i)=>({d,i})).filter(({d})=>d.date===t.date);check(days.length===1);
    path=['days',String(days[0].i)];
    if(t.kind==='day-stop'){const stops=(days[0].d.stops||[]).map((s,i)=>({s,i})).filter(({s})=>s.id===t.stopId);check(stops.length===1);path.push('stops',String(stops[0].i));}
    path.push(t.field);
   }
   result.push('/'+path.map(escape).join('/'));
  }
  return result;
 }
 function translationBaseline(value,trip){
  if(value===undefined)return null;
  const plain=v=>object(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&Object.keys(v).every(key=>Object.hasOwn(Object.getOwnPropertyDescriptor(v,key),'value'));
  check(plain(value)&&exact(value,['v','trip','values'])&&value.v===1&&value.trip===trip&&plain(value.values)&&Object.keys(value.values).length<=100000);
  check(Object.entries(value.values).every(([id,value])=>digest(id)&&digest(value)));
  return Object.freeze(copy(value.values));
 }
 function composeWith(engine,source,packet,trip,baseline){
  const extracted=engine.extractManagedContent(source,{trip,generatedTranslations:pointers(source,packet.bundle)});
  const translations=packet.bundle.records.filter(record=>record.family==='translation').map(record=>record.id).sort(),known=Object.keys(baseline||{}).sort();
  check(translations.length===known.length&&translations.every((id,i)=>id===known[i]));
  // Provenance comes only from the immutable reviewed embedded source. A later
  // manual Chinese edit cannot become managed simply because a bundle names it,
  // nor because it happens to equal a newly generated D1 value.
  for(const record of extracted.bundle.records)if(record.family==='translation')check(baseline[record.id]===record.valueDigest);
  const current=extracted.bundle.records.map(r=>r.id).sort(),received=packet.bundle.records.map(r=>r.id).sort();
  check(current.length===received.length&&current.every((id,i)=>id===received[i]));
  // The unchanged overlay verifies locators, digests, English/route guards and
  // reading bindings before restoring managed fields on the current source.
  return engine.overlayManagedContent(extracted.source,packet.bundle,{trip});
 }
 async function body(response){
  const length=response.headers?.get?.('content-length');check(length===undefined||length===null||/^\d+$/.test(length)&&Number(length)<=LIMIT);
  if(!response.body?.getReader){let text;try{text=await response.text();}catch{throw transport();}check(typeof text==='string'&&bytes(text)<=LIMIT);return text;}
  let reader;try{reader=response.body.getReader();}catch{throw transport();}const chunks=[];let size=0;
  try{for(;;){let part;try{part=await reader.read();}catch{throw transport();}if(part.done)break;check(part.value instanceof Uint8Array);size+=part.value.byteLength;if(size>LIMIT){try{await reader.cancel();}catch{}check(false);}chunks.push(part.value);}}finally{reader.releaseLock();}
  const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}return new TextDecoder('utf-8',{fatal:true}).decode(data);
 }
 return function createManagedContent(options){
  const trip=options.trip,engine=options.engine||globalThis.EmilieManagedContent,fetchImpl=options.fetchImpl||globalThis.fetch,now=options.now||Date.now;
  check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&!['constructor','prototype'].includes(trip)&&engine&&typeof engine.extractManagedContent==='function'&&typeof engine.overlayManagedContent==='function'&&typeof fetchImpl==='function'&&typeof now==='function');
  const baseline=translationBaseline(options.translationBaseline,trip);
  const origin=globalThis.location?.origin;let endpoint;try{endpoint=new URL(options.endpoint,origin);check(typeof origin==='string'&&endpoint.origin===origin&&endpoint.pathname==='/api/trips/'+trip+'/content'&&!endpoint.search&&!endpoint.hash&&!endpoint.username&&!endpoint.password);}catch{check(false);}
  const url=endpoint.href,time=()=>{const value=now();check(Number.isSafeInteger(value)&&value>=0);return value;};
  let cached=null,checkedAt=null,failed=false,blocked=false,job=null;
  async function fetchPacket(){
   const controller=new AbortController();let timer;
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(transport());},TIMEOUT);});
   try{return await Promise.race([(async()=>{
    let response;try{response=await fetchImpl(url,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});}catch{throw transport();}
    check(response?.ok&&response.status===200);check(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers?.get?.('content-type')||''));
    return envelope(JSON.parse(await body(response)),trip);
   })(),deadline]);}finally{clearTimeout(timer);}
  }
  async function load(force){
   if(job)return job;
   const current=time();if(!force&&!blocked&&cached&&checkedAt!==null&&current>=checkedAt&&current-checkedAt<TTL)return {packet:cached,stale:failed,fetched:false};
   const next=(async()=>{try{return {packet:await fetchPacket(),stale:false,fetched:true};}catch(error){checkedAt=time();if(error?.transport&&!blocked&&cached){failed=true;return {packet:cached,stale:true,fetched:false};}blocked=true;throw Error('content_unavailable');}})();
   job=next;try{return await next;}finally{if(job===next)job=null;}
  }
  return {async compose(source,{force=false}={}){
   try{
    check(typeof force==='boolean');
    // Validate the raw object before cloning, then freeze caller context before
    // the first await. No getters, cycles or live source mutations are accepted.
    engine.extractManagedContent(source,{trip});check(bytes(JSON.stringify(source))<=LIMIT);const current=copy(source);
    const loaded=await load(force);
    let data;try{compatible(loaded.packet,cached);data=composeWith(engine,current,loaded.packet,trip,baseline);}catch{if(loaded.fetched)blocked=true;throw Error('content_unavailable');}
    if(loaded.fetched){cached=copy(loaded.packet);checkedAt=time();failed=false;blocked=false;}
    return {data,revision:loaded.packet.revision,version:loaded.packet.version,stale:loaded.stale};
   }catch{throw Error('content_unavailable');}
  }};
 };
});
