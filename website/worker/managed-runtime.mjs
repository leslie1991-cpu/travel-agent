// Inactive, injected D1 composition only. No routes, source reads, result writes,
// fallback provider, network, cache or activation. The catalog store owns exact
// extractor/bundle verification; validateRuntime owns full public schema/privacy.
import {managedCatalogDigest,MAX_MANAGED_CATALOG_BYTES} from './managed-catalog.mjs';
const check=value=>{if(!value)throw Error('catalog_unavailable');};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value)&&!['constructor','prototype'].includes(value);
const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const clone=value=>JSON.parse(JSON.stringify(value));
const rawDigest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
function freeze(value){if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;}
function component(value){check(exact(value,['revision','digest'])&&revision(value.revision)&&digest(value.digest));}
async function bundleValue(bundle,trip){
 check(exact(bundle,['version','trip','sourceDigest','records','manifestDigest'])&&bundle.version===1&&bundle.trip===trip&&digest(bundle.sourceDigest)&&digest(bundle.manifestDigest)&&Array.isArray(bundle.records));
 const ids=new Set();for(const record of bundle.records){
  check(exact(record,['id','family','target','mode','sourceDigest','valueDigest','value'])&&digest(record.id)&&!ids.has(record.id)&&['quiz','reading','walking','ballot','translation'].includes(record.family)&&['field','pair','scalar'].includes(record.mode)&&object(record.target)&&digest(record.sourceDigest)&&digest(record.valueDigest));ids.add(record.id);
  check(record.valueDigest===await managedCatalogDigest(record.value)&&record.id===await managedCatalogDigest([trip,record.family,record.target]));
 }
 const {manifestDigest,...unsigned}=bundle;check(manifestDigest===await managedCatalogDigest(unsigned));
 return clone(bundle);
}
function https(value){let url;try{url=new URL(value);}catch{}check(typeof value==='string'&&value.length<=2048&&url?.protocol==='https:'&&!url.username&&!url.password);return url;}
function portraitImage(value){
 check(object(value)&&Object.keys(value).every(key=>['path','alt','credit','source'].includes(key))&&Object.hasOwn(value,'path')&&Object.hasOwn(value,'alt')&&typeof value.path==='string'&&value.path.length<=2048&&Array.isArray(value.alt)&&value.alt.length===2&&value.alt.every(text=>typeof text==='string'&&text.trim()&&text.length<=1000));
 const stored=/^\/images\/[A-Za-z0-9/_-]+\.(?:webp|png|jpe?g|svg|gif)$/i.test(value.path);if(!stored)https(value.path);
 const credited=Object.hasOwn(value,'credit')||Object.hasOwn(value,'source');if(!stored||credited){check(typeof value.credit==='string'&&value.credit.trim()&&value.credit.length<=1000);https(value.source);}
 return value;
}
function rosterValue(value,trip){
 check(exact(value,['v','trip','mode','participants',...(Object.hasOwn(value??{},'revision')?['revision']:[]),...(Object.hasOwn(value??{},'images')?['images']:[])])&&value.v===1&&value.trip===trip&&['active','prepared','paused'].includes(value.mode));
 if(value.mode==='paused')throw Error('catalog_paused');check(value.mode==='active');
 if(Object.hasOwn(value,'revision'))check(revision(value.revision));
 check(Array.isArray(value.participants)&&value.participants.length>0&&value.participants.length<=1000);const ids=new Set();
 for(const person of value.participants){
  check(exact(person,['id','name',...(Object.hasOwn(person??{},'image')?['image']:[])])&&slug(person.id)&&person.id!=='device'&&!ids.has(person.id)&&Array.isArray(person.name)&&person.name.length===2&&person.name.every(name=>typeof name==='string'&&name.trim()&&name.length<=120));ids.add(person.id);
  if(Object.hasOwn(person,'image'))check(typeof person.image==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(person.image));
 }
 if(Object.hasOwn(value,'images')){check(object(value.images)&&Object.keys(value.images).length<=value.participants.length);const portraits=new Set(value.participants.map(person=>person.image).filter(Boolean));for(const [key,image]of Object.entries(value.images)){check(portraits.has(key));portraitImage(image);}}
 check(new TextEncoder().encode(JSON.stringify(value)).length<=MAX_MANAGED_CATALOG_BYTES);return clone(value);
}
/** loadRegistry(trip): trusted D1 projection {v:1,trip,mode,participants,
 * revision?,images?}; images contain only referenced public portraits; participants are only existing public {id,name:[en,zh],image?}.
 * load(trip): validated public runtime with D1 participants, plus stored catalog
 * metadata. stored checksums describe the pre-roster payload, not composition.
 * publicContent(trip): extracted managed bundle/metadata only, no runtime or
 * Registry/source snapshot. It never grants identity/write permission.
 * Missing/prepared catalog returns inactive explicitly. Once catalog ownership
 * is active, unavailable/paused roster or content fails closed without fallback.
 */
export function createManagedRuntime({store,enabled=false,loadRegistry,validateRuntime}={}){
 check(typeof enabled==='boolean');if(enabled)check(store&&typeof store.load==='function'&&typeof store.readRuntime==='function'&&typeof loadRegistry==='function'&&typeof validateRuntime==='function');
 const inactive=(trip,reason)=>({v:1,trip,mode:'inactive',reason});
 async function validated(runtime,trip){check(new TextEncoder().encode(JSON.stringify(runtime)).length<=MAX_MANAGED_CATALOG_BYTES);const frozen=freeze(clone(runtime));check(await validateRuntime(frozen,{trip})!==false);return clone(frozen);}
 async function read(trip){
  try{
   check(slug(trip));if(!enabled)return inactive(trip,'disabled');
   const initial=await store.load(trip);if(initial===null)return inactive(trip,'missing');check(initial?.v===1&&initial.trip===trip&&['prepared','active','paused'].includes(initial.mode));
   if(initial.mode==='prepared')return inactive(trip,'prepared');if(initial.mode==='paused')throw Error('catalog_paused');
   const current=await store.readRuntime(trip);check(exact(current,['v','trip','mode','revision','version','checksum','runtimeChecksum','source','managed','payload'])&&current.v===1&&current.trip===trip&&current.mode==='active'&&revision(current.revision)&&typeof current.version==='string'&&/^[a-f0-9-]{36}$/.test(current.version)&&digest(current.checksum)&&digest(current.runtimeChecksum));
   const payload=current.payload;check(exact(payload,['v','trip','source','managed','bundle','runtime'])&&payload.v===1&&payload.trip===trip);component(current.source);component(current.managed);component(payload.source);component(payload.managed);
   check(current.source.revision===payload.source.revision&&current.source.digest===payload.source.digest&&current.managed.revision===payload.managed.revision&&current.managed.digest===payload.managed.digest);
   check(payload.bundle.sourceDigest===current.source.digest&&payload.bundle.manifestDigest===current.managed.digest);const bundle=await bundleValue(payload.bundle,trip);
   check(new TextEncoder().encode(JSON.stringify(payload)).length<=MAX_MANAGED_CATALOG_BYTES&&await managedCatalogDigest(payload.runtime)===current.runtimeChecksum&&await rawDigest(payload)===current.checksum);
   const original=await validated(payload.runtime,trip),roster=rosterValue(await loadRegistry(trip),trip);
   // Existing result participants cannot silently disappear during relocation.
   check((original.sections?.overview?.participants??[]).every(person=>roster.participants.some(next=>next.id===person.id)));
   const composed=clone(original),oldPortraits=new Set((original.sections.overview.participants??[]).map(person=>person.image).filter(Boolean));
   for(const [key,image]of Object.entries(roster.images??{})){check(!Object.hasOwn(original.images,key)||oldPortraits.has(key));composed.images[key]=clone(image);}
   for(const person of roster.participants)if(person.image)check(Object.hasOwn(composed.images,person.image)&&(!Object.hasOwn(original.images,person.image)||oldPortraits.has(person.image)));
   composed.sections.overview.participants=clone(roster.participants);const runtime=await validated(composed,trip);
   // An async verifier/roster read must not turn a pause/replacement into a
   // successful response under an ownership snapshot that is no longer current.
   const latestRoster=rosterValue(await loadRegistry(trip),trip);check(await managedCatalogDigest(latestRoster)===await managedCatalogDigest(roster));
   // This is the final application await: the Registry loader/async digests
   // above may have paused or replaced catalog ownership while yielding.
   const latest=await store.load(trip);if(latest?.mode==='paused')throw Error('catalog_paused');
   check(latest?.mode==='active'&&latest.trip===trip&&latest.revision===current.revision&&latest.version===current.version&&latest.checksum===current.checksum&&latest.runtimeChecksum===current.runtimeChecksum);
   const metadata={v:1,trip,mode:'active',revision:current.revision,version:current.version,source:clone(current.source),managed:clone(current.managed),stored:{checksum:current.checksum,runtimeChecksum:current.runtimeChecksum}};
   return {...metadata,...(Object.hasOwn(roster,'revision')?{rosterRevision:roster.revision}:{}),runtime,bundle};
  }catch(error){throw Error(error?.message==='catalog_paused'?'catalog_paused':'catalog_unavailable');}
 }
 async function load(trip){const result=await read(trip);if(result.mode==='inactive')return result;const {bundle,...internal}=result;return internal;}
 async function publicContent(trip){const result=await read(trip);if(result.mode==='inactive')return result;const {runtime,rosterRevision,...content}=result;return content;}
 return {load,publicContent};
}
