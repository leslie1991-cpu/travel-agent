// Inactive per-trip PUBLIC runtime reader. No Registry composition, source fetch,
// routes, activation, writes, cache or fallback. Trusted owner integration only.
import {createManagedCatalogStore,managedCatalogDigest,MAX_MANAGED_CATALOG_BYTES} from './managed-catalog.mjs';
import {validatePublicRuntime,verifyManagedRuntime} from './managed-validation.mjs';
const check=(v,code='trip_runtime_unavailable')=>{if(!v)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k));
const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['constructor','prototype'].includes(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
function json(v,seen=new Set(),depth=0){
 check(depth<=100);if(v===null||typeof v==='string'||typeof v==='boolean')return;if(typeof v==='number'){check(Number.isFinite(v)&&!Object.is(v,-0));return;}
 check(v&&typeof v==='object'&&!seen.has(v)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(v)));seen.add(v);const keys=Reflect.ownKeys(v),descriptors=Object.getOwnPropertyDescriptors(v);check(keys.every(k=>typeof k==='string'&&(Array.isArray(v)&&k==='length'||descriptors[k].enumerable&&Object.hasOwn(descriptors[k],'value'))));
 if(Array.isArray(v)){const indices=Object.keys(v);check(indices.length===v.length&&indices.every((key,index)=>key===String(index)));}for(const k of Object.keys(v)){check(!['__proto__','prototype','constructor'].includes(k));json(descriptors[k].value,seen,depth+1);}seen.delete(v);
}
function copy(v){json(v);const raw=JSON.stringify(v);check(new TextEncoder().encode(raw).length<=MAX_MANAGED_CATALOG_BYTES);return JSON.parse(raw);}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function component(v){check(exact(v,['revision','digest'])&&rev(v.revision)&&hex(v.digest));}
function catalog(v){check(exact(v,['mode','revision','version','checksum','runtimeChecksum','source','managed'])&&['prepared','active','paused'].includes(v.mode)&&rev(v.revision)&&uuid(v.version)&&hex(v.checksum)&&hex(v.runtimeChecksum));component(v.source);component(v.managed);if(v.mode==='paused')throw Error('trip_runtime_paused');check(v.mode==='active');}
function provenance(v){check(exact(v,['feedRevision','checkedAt','changedAt'])&&hex(v.feedRevision));for(const k of ['checkedAt','changedAt'])check(typeof v[k]==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v[k])&&Number.isFinite(Date.parse(v[k]))&&new Date(v[k]).toISOString()===v[k]);check(v.changedAt<=v.checkedAt);}
function snapshot(v,trip){check(exact(v,['v','trip','catalog','source','provenance'])&&v.v===1&&v.trip===trip);catalog(v.catalog);if(v.source!==null)check(exact(v.source,['trip','revision','version','digest','publicDigest'])&&v.source.trip===trip&&rev(v.source.revision)&&uuid(v.source.version)&&hex(v.source.digest)&&hex(v.source.publicDigest));if(v.provenance!==null)provenance(v.provenance);return v;}
function catalogMetadata(v){return{mode:v.mode,revision:v.revision,version:v.version,checksum:v.checksum,runtimeChecksum:v.runtimeChecksum,source:v.source,managed:v.managed};}
async function byteDigest(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(x=>x.toString(16).padStart(2,'0')).join('');}
/** authority: {v:1,trips:{china:'active'}}. Missing/inactive trips are untouched.
 * readCatalog: trusted native managed store.readRuntime, no Registry overlay.
 * readBindingSnapshot: ONE native query returning {v,trip,catalog,source,provenance}.
 * When source is supplied, the query MUST join the owner-committed source↔catalog
 * binding and current source/catalog heads, not assemble independent reads.
 * Metadata-only snapshots never include private packet/chunks/evidence/workbook.
 */
export function createTripRuntime({authority={v:1,trips:{}},readCatalog,readBindingSnapshot}={}){
 const config=freeze(copy(authority));check(exact(config,['v','trips'])&&config.v===1&&object(config.trips)&&Object.keys(config.trips).every(slug)&&Object.values(config.trips).every(v=>['active','inactive'].includes(v)));
 if(Object.values(config.trips).includes('active'))check(typeof readCatalog==='function'&&typeof readBindingSnapshot==='function');
 function capability(trip){check(slug(trip));return config.trips[trip]==='active'?{v:1,trip,mode:'active',authority:'d1'}:{v:1,trip,mode:'inactive',reason:'not_selected'};}
 async function load(trip){
  try{
   const state=capability(trip);if(state.mode==='inactive')return state;
   const initial=freeze(snapshot(copy(await readBindingSnapshot(trip)),trip));check(initial.source!==null,'trip_runtime_unavailable');
   const current=freeze(copy(await readCatalog(trip)));check(exact(current,['v','trip','mode','revision','version','checksum','runtimeChecksum','source','managed','payload'])&&current.v===1&&current.trip===trip);catalog(catalogMetadata(current));check(same(catalogMetadata(current),initial.catalog));
   const p=current.payload;check(exact(p,['v','trip','source','managed','bundle','runtime'])&&p.v===1&&p.trip===trip&&same(p.source,current.source)&&same(p.managed,current.managed));
   // Existing Worker-compatible release validators, unchanged. They verify the
   // public projection and exact managed extractor/overlay semantics as well.
   check(verifyManagedRuntime(p.runtime,{trip,source:p.source,managed:p.managed,bundle:p.bundle})!==false);check(validatePublicRuntime(p.runtime,{trip})!==false);
   check(await managedCatalogDigest(p.runtime)===current.runtimeChecksum&&await byteDigest(p)===current.checksum);
   const result={v:1,trip,mode:'active',authority:'d1',revision:current.revision,version:current.version,stored:{checksum:current.checksum,runtimeChecksum:current.runtimeChecksum},runtime:copy(p.runtime),...(initial.source?{source:{revision:initial.source.revision,version:initial.source.version,publicDigest:initial.source.publicDigest}}:{}),...(initial.provenance?{provenance:copy(initial.provenance)}:{})};
   check(new TextEncoder().encode(JSON.stringify(result)).length<=MAX_MANAGED_CATALOG_BYTES);
   // Final application await is a metadata-only native snapshot. No hashing,
   // source loading, Registry read or asynchronous validator follows it.
   const final=snapshot(copy(await readBindingSnapshot(trip)),trip);check(same(final,initial));return result;
  }catch(error){throw Error(error?.message==='trip_runtime_paused'?'trip_runtime_paused':'trip_runtime_unavailable');}
 }
 return{capability,load};
}
const headSQL='SELECT h.trip,h.mode,h.revision,h.version,v.checksum,v.runtime_checksum,v.source_revision,v.source_digest,v.managed_revision,v.managed_digest FROM managed_catalog_heads h LEFT JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version WHERE h.trip=?';
/** Native managed store loader plus catalog-only diagnostic snapshot.
 * readCatalogSnapshot cannot activate whole-trip authority: the factory still
 * requires a separate readBindingSnapshot with a nonnull current source binding. */
export function createNativeTripCatalogReader(db){
 check(db&&typeof db.prepare==='function'&&typeof db.batch==='function');const store=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime});
 async function readBindingSnapshot(trip){check(slug(trip));const r=await db.prepare(headSQL).bind(trip).all();check(r?.success===true&&Array.isArray(r.results)&&r.results.length===1);const h=r.results[0];check(h.trip===trip);return{v:1,trip,catalog:{mode:h.mode,revision:h.revision,version:h.version,checksum:h.checksum,runtimeChecksum:h.runtime_checksum,source:{revision:h.source_revision,digest:h.source_digest},managed:{revision:h.managed_revision,digest:h.managed_digest}},source:null,provenance:null};}
 return{readCatalog:trip=>store.readRuntime(trip),readCatalogSnapshot:readBindingSnapshot};
}
