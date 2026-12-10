/* Full public runtime reads only. Activation and UI adoption belong to owner. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.createTripRuntimeClient=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const LIMIT=16*1024*1024;
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v,keys)=>object(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
 const check=v=>{if(!v)throw Error('trip_runtime_unavailable');};
 const rev=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
 const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
 const iso=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
 function canonical(v,depth=0){check(depth<=100);if(Array.isArray(v))return v.map(x=>canonical(x,depth+1));if(object(v)){const out=Object.create(null);for(const key of Object.keys(v).sort()){check(!['__proto__','constructor','prototype'].includes(key));out[key]=canonical(v[key],depth+1);}return out;}check(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v));return v;}
 async function hash(v,cryptoImpl){const raw=new TextEncoder().encode(JSON.stringify(canonical(v)));check(raw.length<=LIMIT);return Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');}
 async function body(response){
  const length=response.headers?.get?.('content-length');check(length===undefined||length===null||/^\d+$/.test(length)&&Number(length)<=LIMIT);
  if(!response.body?.getReader){const raw=await response.text();check(typeof raw==='string'&&new TextEncoder().encode(raw).length<=LIMIT);return raw;}
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{for(;;){const part=await reader.read();if(part.done)break;check(part.value instanceof Uint8Array);size+=part.value.byteLength;if(size>LIMIT){try{await reader.cancel();}catch{}check(false);}chunks.push(part.value);}}finally{reader.releaseLock();}
  const raw=new Uint8Array(size);let offset=0;for(const part of chunks){raw.set(part,offset);offset+=part.byteLength;}return new TextDecoder('utf-8',{fatal:true}).decode(raw);
 }
 function envelope(p,trip,now){
  check(exact(p,['ok','v','trip','mode','authority','revision','version','stored','runtime','source',...(Object.hasOwn(p??{},'provenance')?['provenance']:[])])&&p.ok===true&&p.v===1&&p.trip===trip&&p.mode==='active'&&p.authority==='d1'&&rev(p.revision)&&uuid(p.version));
  check(exact(p.stored,['checksum','runtimeChecksum'])&&hex(p.stored.checksum)&&hex(p.stored.runtimeChecksum));
  check(exact(p.source,['revision','version','publicDigest'])&&rev(p.source.revision)&&uuid(p.source.version)&&hex(p.source.publicDigest));
  check(exact(p.runtime,['days','images','schedules','sections'])&&Array.isArray(p.runtime.days)&&object(p.runtime.images)&&object(p.runtime.schedules)&&object(p.runtime.sections));
  if(Object.hasOwn(p,'provenance')){check(exact(p.provenance,['feedRevision','checkedAt','changedAt'])&&hex(p.provenance.feedRevision)&&iso(p.provenance.checkedAt)&&iso(p.provenance.changedAt)&&Date.parse(p.provenance.changedAt)<=Date.parse(p.provenance.checkedAt)&&Date.parse(p.provenance.checkedAt)<=now+60000);}
  return p;
 }
 function publicIdentity(p){return JSON.stringify([p.revision,p.version,p.stored.checksum,p.stored.runtimeChecksum]);}
 function compatible(p,old){
  if(!old)return;
  check(p.revision>=old.revision&&p.source.revision>=old.source.revision);
  // The public catalog can be an intentional no-op while an atomically bound
  // private source/provenance version advances. Protect the public identity
  // independently from the monotonically advancing source identity.
  if(p.revision===old.revision)check(publicIdentity(p)===publicIdentity(old));
  if(p.version===old.version)check(p.stored.checksum===old.stored.checksum&&p.stored.runtimeChecksum===old.stored.runtimeChecksum);
  if(p.source.version===old.source.version)check(p.source.revision===old.source.revision);
  if(p.source.revision===old.source.revision)check(p.source.version===old.source.version&&p.source.publicDigest===old.source.publicDigest);
  if(old.provenance){
   check(p.provenance&&Date.parse(p.provenance.checkedAt)>=Date.parse(old.provenance.checkedAt)&&Date.parse(p.provenance.changedAt)>=Date.parse(old.provenance.changedAt));
   if(p.revision===old.revision&&p.source.revision===old.source.revision)check(p.provenance.feedRevision===old.provenance.feedRevision&&p.provenance.changedAt===old.provenance.changedAt);
  }
 }

 return function createTripRuntimeClient(options){
  check(object(options));const {trip,validateRuntime}=options,fetchImpl=options.fetchImpl||globalThis.fetch,cryptoImpl=options.cryptoImpl||globalThis.crypto,now=options.now||Date.now,timeoutMs=options.timeoutMs??10000;
  check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)&&!['constructor','prototype'].includes(trip)&&typeof validateRuntime==='function'&&typeof fetchImpl==='function'&&typeof now==='function'&&typeof cryptoImpl?.subtle?.digest==='function'&&Number.isSafeInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=60000&&typeof options.active==='boolean');
  const origin=options.origin??globalThis.location?.origin;check(!globalThis.location?.origin||origin===globalThis.location.origin);let url;try{const base=new URL(origin);check(base.origin===origin&&['http:','https:'].includes(base.protocol));url=new URL(options.endpoint??('/api/trips/'+trip+'/runtime'),origin);check(url.origin===origin&&url.pathname==='/api/trips/'+trip+'/runtime'&&!url.search&&!url.hash&&!url.username&&!url.password);}catch{check(false);}
  let active=options.active,generation=0,job=null,controller=null,confirmed=null,state=active?'pending':'inactive';
  function cancel(){generation++;const old=controller;controller=null;job=null;old?.abort();state=active?'pending':'inactive';}
  function activate(){if(!active){active=true;generation++;state='pending';}}
  function load(){
   if(!active)return Promise.resolve(Object.freeze({active:false}));
   if(job)return job;
   const epoch=++generation,abort=new AbortController();controller=abort;state='loading';let timer;
   const stopped=new Promise((_,reject)=>{abort.signal.addEventListener('abort',()=>reject(Error('trip_runtime_unavailable')),{once:true});timer=setTimeout(()=>abort.abort(),timeoutMs);});
   const work=(async()=>{
    const response=await fetchImpl(url.href,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:abort.signal});
    check(response?.ok&&response.status===200&&!response.redirected&&response.type!=='opaque'&&(!response.url||response.url===url.href)&&/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers?.get?.('content-type')||''));
    const stamp=now();check(Number.isSafeInteger(stamp)&&stamp>=0);const packet=envelope(JSON.parse(await body(response)),trip,stamp);
    check(await hash(packet.runtime,cryptoImpl)===packet.stored.runtimeChecksum);check(await validateRuntime(freeze(packet.runtime),{trip})!==false);
    check(epoch===generation&&active&&!abort.signal.aborted);compatible(packet,confirmed);
    // Keep exact already-confirmed runtime bytes/object when its revision repeats.
    if(confirmed&&packet.revision===confirmed.revision){check(JSON.stringify(canonical(packet.runtime))===JSON.stringify(canonical(confirmed.runtime)));packet.runtime=confirmed.runtime;}
    confirmed=freeze(packet);state='confirmed';return Object.freeze({active:true,packet:confirmed,data:confirmed.runtime});
   })();
   const pending=Promise.race([work,stopped]).catch(()=>{if(epoch===generation)state='unavailable';throw Error('trip_runtime_unavailable');}).finally(()=>{clearTimeout(timer);if(epoch===generation){job=null;controller=null;}});
   job=pending;return pending;
  }
  return Object.freeze({activate,cancel,load,status:()=>Object.freeze({active,state,confirmed})});
 };
});
