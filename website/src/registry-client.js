/* Read-only D1 Registry composition. Sheet itinerary and financial data stay intact. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.createRegistryClient=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const TTL=30000,DEADLINE=8000,MAX_BODY=1048576,MAX_TOTAL=8*1048576,MAX_TRIPS=5000;
 const publicKeys=['code','name','nameZh','start','end','filename','key','flag','timezone','month','recordType','status','websiteState'];
 const reserved=new Set(['images','assets','constructor','prototype','registry','pastTrips','sourceRouting','retrievedAt','updated']);
 const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k),object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const check=(v,code='registry_unavailable')=>{if(!v)throw Error(code);};
 const exact=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>own(v,k));
 const identifier=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v);
 const slug=v=>identifier(v)&&!reserved.has(v);
 const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=1000&&!/[\x00-\x1f\x7f]/.test(v);
 const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
 const copy=v=>structuredClone(v);
 const bytes=v=>new TextEncoder().encode(v).length;
 const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const fingerprint=v=>JSON.stringify(canonical(v));
 const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 function zone(v){check(text(v));try{new Intl.DateTimeFormat('en',{timeZone:v});}catch{check(false);}}
 function https(v){check(text(v));let u;try{u=new URL(v);}catch{}check(u?.protocol==='https:'&&!u.username&&!u.password);}
 function filename(v){check(text(v)&&v.length<=255&&!/[\\/\x00-\x1f\x7f:%?#]/.test(v)&&!v.includes('..'));}
 function catalog(v,checkedAt){
  check(exact(v,['v','ok','revision','trips'])&&v.v===1&&v.ok===true&&integer(v.revision)&&Array.isArray(v.trips)&&v.trips.length<=MAX_TRIPS);
  const ids=new Set(),codes=new Set();
  for(const t of v.trips){
   check(exact(t,publicKeys)&&publicKeys.every(k=>typeof t[k]==='string'&&t[k].length<=1000&&!/[\x00-\x1f\x7f]/.test(t[k]))&&slug(t.key)&&text(t.code)&&text(t.name)&&text(t.nameZh)&&!ids.has(t.key)&&!codes.has(t.code));ids.add(t.key);codes.add(t.code);
   check(['trip','archive'].includes(t.recordType)&&['Past','Current','Upcoming','Unknown'].includes(t.status)&&Boolean(t.start)===Boolean(t.end));
   if(t.recordType==='archive'){check(!t.start&&!t.end&&!t.timezone&&/^\d{4}-(0[1-9]|1[0-2])$/.test(t.month)&&t.status==='Past'&&t.websiteState==='Planner only');filename(t.filename);}
   else{zone(t.timezone);check(t.websiteState==='Sheet linked'&&(!t.start||date(t.start)&&date(t.end)&&t.end>=t.start));
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:t.timezone}).format(new Date(checkedAt));
    check(t.status===(!t.start?'Unknown':today<t.start?'Upcoming':today>t.end?'Past':'Current'),'registry_stale_read');
   }
  }
  check(v.trips.some(t=>t.recordType==='trip'));return copy(v);
 }
 // A trip's status alone is derived at read time; every other public field is
 // immutable within a Registry revision. catalog() verifies the date exception.
 const discoveryIdentity=v=>fingerprint({...v,trips:v.trips.map(({status,...record})=>record)});
 function roster(v,trip,revision){
  check(exact(v,['v','ok','trip','mode','revision','participants','images'])&&v.v===1&&v.ok===true&&v.trip===trip&&v.mode==='active'&&v.revision===revision&&Array.isArray(v.participants)&&v.participants.length>0&&v.participants.length<=200&&object(v.images)&&Object.keys(v.images).length<=200);
  const ids=new Set(),refs=new Set();
  for(const p of v.participants){check(exact(p,['id','name',...(own(p??{},'image')?['image']:[])])&&identifier(p.id)&&!ids.has(p.id)&&Array.isArray(p.name)&&p.name.length===2&&p.name.every(text));ids.add(p.id);if(own(p,'image')){check(identifier(p.image)&&own(v.images,p.image));refs.add(p.image);}}
  check(Object.keys(v.images).length===refs.size);
  for(const [id,image]of Object.entries(v.images)){check(identifier(id)&&refs.has(id)&&exact(image,['path','alt','credit','source'])&&Array.isArray(image.alt)&&image.alt.length===2&&image.alt.every(text)&&text(image.credit));https(image.path);https(image.source);}
  return copy(v);
 }
 function directoryGuard(d){
  check(object(d)&&Array.isArray(d.registry)&&d.registry.length>0&&d.registry.length<=MAX_TRIPS&&object(d.trips)&&Object.keys(d.trips).length<=MAX_TRIPS,'registry_identity_changed');
  const ids=new Set(),codes=new Set(),registered=d.registry.map(t=>{check(object(t)&&slug(t.key)&&text(t.code)&&text(t.timezone)&&!ids.has(t.key)&&!codes.has(t.code)&&own(d.trips,t.key),'registry_identity_changed');ids.add(t.key);codes.add(t.code);return [t.key,t.code,t.timezone];});
  const models=Object.keys(d.trips).sort().map(key=>{check(slug(key)&&object(d.trips[key]),'registry_identity_changed');const participants=d.trips[key].sections?.overview?.participants;check(participants===undefined&&!ids.has(key)||Array.isArray(participants)&&participants.length<=200,'registry_identity_changed');const seen=new Set();return [key,(participants??[]).map(p=>{check(object(p)&&identifier(p.id)&&!seen.has(p.id),'registry_identity_changed');seen.add(p.id);return [p.id,p.image??null];})];});
  check(d.pastTrips===undefined||Array.isArray(d.pastTrips)&&d.pastTrips.length<=MAX_TRIPS,'registry_identity_changed');
  const archives=(d.pastTrips??[]).map(t=>{check(object(t)&&slug(t.key)&&text(t.code)&&!ids.has(t.key)&&!codes.has(t.code),'registry_identity_changed');ids.add(t.key);codes.add(t.code);return [t.key,t.code,t.month,t.filename];});
  return fingerprint({registered,models,archives});
 }
 function overlay(directory,snapshot){
  const all=new Map(snapshot.discovery.trips.map(t=>[t.key,t]));
  for(const old of [...directory.registry,...(directory.pastTrips??[])])check(all.has(old.key),'registry_identity_changed');
  const data=copy(directory),registry=[],pastTrips=[];
  for(const t of snapshot.discovery.trips){
   if(t.recordType==='archive'){const {key,code,name,nameZh,flag,month,filename}=t;pastTrips.push({key,code,name,nameZh,flag,month,filename});continue;}
   check(own(data.trips,t.key)&&object(data.trips[t.key].sections?.overview),'registry_identity_changed');
   const {key,code,name,nameZh,flag,timezone}=t;registry.push({key,code,name,nameZh,flag,timezone,href:registry.length?'/'+key+'/':'/'});
   const model=data.trips[key],value=snapshot.rosters[key];check(value,'registry_unavailable');
   check(model.images===undefined||object(model.images),'registry_identity_changed');
   const retired=new Set((model.sections.overview.participants??[]).map(p=>p.image).filter(Boolean));
   const images=model.images??{};
   for(const [id,image]of Object.entries(value.images)){
    // Existing attraction/booking assets cannot be overwritten by a new portrait.
    check(!own(images,id)||retired.has(id)||fingerprint(images[id])===fingerprint(image),'registry_identity_changed');images[id]=copy(image);
   }
   model.sections.overview.participants=copy(value.participants);if(Object.keys(value.images).length)model.images=images;
  }
  data.registry=registry;data.pastTrips=pastTrips;return data;
 }
 function transport(error){const failure=Error('registry_transport');failure.transport=true;failure.cause=error;return failure;}
 async function body(response,budget){
  const length=response.headers?.get?.('content-length');check(length===undefined||length===null||/^\d+$/.test(length)&&Number(length)<=MAX_BODY);
  let raw;
  if(!response.body?.getReader){try{raw=await response.text();}catch(error){throw transport(error);}check(typeof raw==='string'&&bytes(raw)<=MAX_BODY);budget.size+=bytes(raw);}
  else{
   const reader=response.body.getReader(),chunks=[];let size=0;
   try{for(;;){let part;try{part=await reader.read();}catch(error){throw transport(error);}if(part.done)break;check(part.value instanceof Uint8Array);size+=part.value.byteLength;budget.size+=part.value.byteLength;if(size>MAX_BODY||budget.size>MAX_TOTAL){try{await reader.cancel();}catch{}check(false);}chunks.push(part.value);}}finally{reader.releaseLock();}
   const joined=new Uint8Array(size);let offset=0;for(const chunk of chunks){joined.set(chunk,offset);offset+=chunk.byteLength;}raw=new TextDecoder('utf-8',{fatal:true}).decode(joined);
  }
  check(budget.size<=MAX_TOTAL);return JSON.parse(raw);
 }
 return function createRegistryClient({origin:providedOrigin,fetchImpl=globalThis.fetch,now=Date.now}={}){
  const browserOrigin=globalThis.location?.origin,origin=browserOrigin||providedOrigin;check(!browserOrigin||providedOrigin===undefined||providedOrigin===browserOrigin);
  let parsed;try{parsed=new URL(origin);}catch{}check(parsed&&['http:','https:'].includes(parsed.protocol)&&parsed.origin===origin&&!parsed.username&&!parsed.password&&typeof fetchImpl==='function'&&typeof now==='function');
  // Keep the accepted revision and content even after a protocol error revokes
  // the reusable cache; a failed refresh cannot reset the revision watermark.
  let cache=null,job=null,accepted=null,readGeneration=0;
  const time=()=>{const value=now();check(integer(value));return value;};
  const sameOrigin=()=>check(!globalThis.location?.origin||globalThis.location.origin===origin);
  function acceptedDiscovery(value){
   if(!accepted)return;check(value.revision>=accepted.discovery.revision,'registry_stale_read');
   if(value.revision===accepted.discovery.revision)check(discoveryIdentity(value)===discoveryIdentity(accepted.discovery),'registry_stale_read');
  }
  function acceptedRoster(value){if(accepted&&value.revision===accepted.discovery.revision)check(own(accepted.rosters,value.trip)&&fingerprint(value)===fingerprint(accepted.rosters[value.trip]),'registry_stale_read');}
  function compatible(observed,snapshot){return (!observed.discovery||discoveryIdentity(observed.discovery)===discoveryIdentity(snapshot.discovery))&&Object.entries(observed.rosters||{}).every(([trip,value])=>own(snapshot.rosters,trip)&&fingerprint(value)===fingerprint(snapshot.rosters[trip]));}
  async function load(){
   if(job)return job;
   readGeneration++;
   const controller=new AbortController(),budget={size:0},observation={discovery:null,rosters:{},failure:null};let timer;
   const request=async path=>{sameOrigin();check(!controller.signal.aborted);let response;try{response=await fetchImpl(origin+path,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});}catch(error){throw transport(error);}check(response?.ok===true&&response.status===200&&!response.redirected);return body(response,budget);};
   const work=(async()=>{
    const first=await request('/api/registry'),discovery=catalog(first,time());observation.discovery=discovery;acceptedDiscovery(discovery);
    const rosters={},trips=discovery.trips.filter(t=>t.recordType==='trip');let index=0;
    // Inspect all already-started replies before considering a transport-only
    // fallback. One changed roster must win over a peer's transport failure.
    await Promise.allSettled(Array.from({length:Math.min(4,trips.length)},async()=>{try{while(index<trips.length&&!observation.failure){
     const trip=trips[index++].key,value=roster(await request('/api/trips/'+trip+'/roster'),trip,discovery.revision);
     observation.rosters[trip]=value;acceptedRoster(value);rosters[trip]=value;
    }}catch(error){if(!observation.failure||observation.failure.transport&&!error.transport)observation.failure=error;if(!error.transport)controller.abort();throw error;}}));
    if(observation.failure)throw observation.failure;
    const last=await request('/api/registry'),final=catalog(last,time());observation.discovery=final;acceptedDiscovery(final);
    check(discoveryIdentity(final)===discoveryIdentity(discovery),'registry_stale_read');return {discovery:final,rosters};
   })();
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(transport(Error('deadline')));},DEADLINE);});
   const pending=(async()=>{try{return await Promise.race([work,deadline]);}catch(error){controller.abort();const failure=observation.failure&&!observation.failure.transport?observation.failure:error;failure.discovery=observation.discovery;failure.rosters=copy(observation.rosters);throw failure;}finally{clearTimeout(timer);}})();job=pending;try{return await pending;}finally{if(job===pending)job=null;}
  }
  function preparedTime(prepared){
   const checked=time();check(prepared.generation===readGeneration&&checked>=prepared.checkedAt&&checked-prepared.createdAt<TTL,'registry_stale_read');prepared.checkedAt=checked;
  }
  async function compose(directory,{force=false}={},prepared=null){
   sameOrigin();check(typeof force==='boolean');const original=copy(directory),guard=directoryGuard(original),checked=time();
   if(!prepared&&!job&&!force&&cache&&!cache.failed&&cache.guards.has(guard)&&checked>=cache.checkedAt&&checked-cache.checkedAt<TTL)return {data:overlay(original,cache.snapshot),revision:cache.snapshot.discovery.revision,stale:false};
   try{
    if(prepared)preparedTime(prepared);
    const snapshot=await (prepared?prepared.snapshot:load());sameOrigin();if(prepared)preparedTime(prepared);acceptedDiscovery(snapshot.discovery);for(const value of Object.values(snapshot.rosters))acceptedRoster(value);
    const data=overlay(original,snapshot),outputGuard=directoryGuard(data);accepted=snapshot;
    cache={snapshot,checkedAt:prepared?prepared.createdAt:time(),failed:false,guards:new Set([guard,outputGuard])};return {data,revision:snapshot.discovery.revision,stale:false};
   }catch(error){
    sameOrigin();const previous=cache;
    if(error.transport&&previous&&previous.guards.has(guard)&&compatible(error,previous.snapshot)){previous.failed=true;return {data:overlay(original,previous.snapshot),revision:previous.snapshot.discovery.revision,stale:true};}
    if(!error.transport||previous&&!compatible(error,previous.snapshot))cache=null;throw error;
   }
  }
  return {compose:(directory,options)=>compose(directory,options),prepare(){
   sameOrigin();const createdAt=time(),snapshot=load(),prepared={snapshot,generation:readGeneration,createdAt,checkedAt:createdAt};let used=false;
   // Native trip loading may fail before consumption. Observe this read without
   // hiding its rejection from the eventual one-use composition.
   snapshot.catch(()=>{});
   return Object.freeze({compose(directory){check(!used,'registry_stale_read');used=true;return compose(directory,{},prepared);}});
  }};
 };
});
