// Inactive storage primitive. Owner-only ingestion supplies verified extractor
// bundles and a separately validated runtime projection. No network or routes.
export const MAX_MANAGED_CATALOG_BYTES=16*1024*1024;
const CHUNK_BYTES=65536,encoder=new TextEncoder(),modes=new Set(['prepared','active','paused']);
const check=(value,code='catalog_unavailable')=>{if(!value)throw Error(code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
const tripKey=trip=>check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip),'invalid');
function json(value,seen=new Set(),depth=0){
 check(depth<=100,'invalid');
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'){check(Number.isFinite(value),'invalid');return;}
 check(value&&typeof value==='object'&&!seen.has(value),'invalid');
 check([Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(value)),'invalid');seen.add(value);
 const keys=Reflect.ownKeys(value);check(keys.every(key=>typeof key==='string'&&(Array.isArray(value)&&key==='length'||Object.getOwnPropertyDescriptor(value,key).enumerable)),'invalid');
 if(Array.isArray(value))check(Object.keys(value).length===value.length,'invalid');
 for(const key of Object.keys(value)){
  check(!['__proto__','prototype','constructor'].includes(key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'),'invalid');json(value[key],seen,depth+1);
 }
 seen.delete(value);
}
function exact(value,keys){check(object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(','),'invalid');}
function canonical(value){return Array.isArray(value)?value.map(canonical):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;}
async function hashBytes(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(byte=>byte.toString(16).padStart(2,'0')).join('');}
export async function managedCatalogDigest(value){json(value);return hashBytes(encoder.encode(JSON.stringify(canonical(value))));}
function expectedValue(expected){
 if(expected===null)return;
 exact(expected,['revision','sourceRevision','managedRevision']);check(Object.values(expected).every(revision),'invalid');
}
function matches(current,expected){return current&&current.revision===expected?.revision&&current.source.revision===expected.sourceRevision&&current.managed.revision===expected.managedRevision;}
async function validatePayload(payload,trip){
 json(payload);exact(payload,['v','trip','source','managed','bundle','runtime']);check(payload.v===1&&payload.trip===trip,'invalid');
 for(const part of [payload.source,payload.managed]){exact(part,['revision','digest']);check(revision(part.revision)&&hex(part.digest),'invalid');}
 const bundle=payload.bundle;exact(bundle,['version','trip','sourceDigest','records','manifestDigest']);
 check(bundle.version===1&&bundle.trip===trip&&bundle.sourceDigest===payload.source.digest&&bundle.manifestDigest===payload.managed.digest&&Array.isArray(bundle.records),'invalid');
 const {manifestDigest,...unsigned}=bundle;check(await managedCatalogDigest(unsigned)===manifestDigest,'invalid');
 // The injected owner verifier validates extractor semantics, overlay, complete
 // schema/privacy and runtime identity. Storage does not implement an extractor.
 check(object(payload.runtime),'invalid');
 return payload;
}
function freeze(value){if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;}
function split(bytes){
 const decoder=new TextDecoder('utf-8',{fatal:true}),parts=[];
 for(let start=0;start<bytes.length;){let end=Math.min(start+CHUNK_BYTES,bytes.length);while(end<bytes.length&&(bytes[end]&192)===128)end--;parts.push(decoder.decode(bytes.subarray(start,end)));start=end;}
 return parts;
}
export function createManagedCatalogStore(db,{validateRuntime,transactionCompanion=null}={}){
 check(db&&typeof db.prepare==='function'&&typeof db.batch==='function'&&typeof validateRuntime==='function','invalid');
 check(transactionCompanion===null||typeof transactionCompanion==='function','invalid');
 async function verify(payload,trip){
  await validatePayload(payload,trip);
  const snapshot=freeze(JSON.parse(JSON.stringify(payload)));
  const accepted=await validateRuntime(snapshot.runtime,{trip,source:snapshot.source,managed:snapshot.managed,bundle:snapshot.bundle});check(accepted!==false,'invalid');
 }
 async function load(trip){
  tripKey(trip);
  // One statement supplies a coherent snapshot even when a newer version commits.
  const response=await db.prepare('SELECT h.mode,h.revision AS head_revision,h.version,v.revision AS version_revision,v.source_revision,v.managed_revision,v.source_digest,v.managed_digest,v.checksum,v.runtime_checksum,v.byte_length,v.chunk_count,c.position,c.data FROM managed_catalog_heads h LEFT JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version LEFT JOIN managed_catalog_chunks c ON c.trip=h.trip AND c.version=h.version WHERE h.trip=? ORDER BY c.position').bind(trip).all();
  check(response&&response.success!==false&&Array.isArray(response.results));const rows=response.results;if(!rows.length)return null;
  const head=rows[0];check(modes.has(head.mode)&&revision(head.head_revision)&&revision(head.version_revision)&&head.version_revision<=head.head_revision&&typeof head.version==='string'&&/^[a-f0-9-]{36}$/.test(head.version)&&revision(head.source_revision)&&revision(head.managed_revision)&&[head.source_digest,head.managed_digest,head.checksum,head.runtime_checksum].every(hex)&&Number.isSafeInteger(head.byte_length)&&head.byte_length>0&&head.byte_length<=MAX_MANAGED_CATALOG_BYTES&&Number.isInteger(head.chunk_count)&&head.chunk_count>=1&&head.chunk_count<=257&&rows.length===head.chunk_count);
  const parts=[];for(let i=0;i<rows.length;i++){const row=rows[i];check(Object.keys(head).filter(key=>!['position','data'].includes(key)).every(key=>row[key]===head[key])&&row.position===i&&typeof row.data==='string'&&encoder.encode(row.data).length>0&&encoder.encode(row.data).length<=CHUNK_BYTES);parts.push(row.data);}
  const raw=parts.join(''),bytes=encoder.encode(raw);check(bytes.length===head.byte_length&&await hashBytes(bytes)===head.checksum);
  let payload;try{payload=JSON.parse(raw);await validatePayload(payload,trip);}catch{throw Error('catalog_unavailable');}
  check(payload.source.revision===head.source_revision&&payload.managed.revision===head.managed_revision&&payload.source.digest===head.source_digest&&payload.managed.digest===head.managed_digest&&await managedCatalogDigest(payload.runtime)===head.runtime_checksum);
  return {v:1,trip,mode:head.mode,revision:head.head_revision,version:head.version,checksum:head.checksum,runtimeChecksum:head.runtime_checksum,source:payload.source,managed:payload.managed,payload};
 }
 async function readRuntime(trip){
  const current=await load(trip);if(!current||current.mode==='prepared')return null;
  check(current.mode!=='paused','catalog_paused');
  try{await verify(current.payload,trip);}catch{throw Error('catalog_unavailable');}
  return current;
 }
 function guard(trip,expected,token){
  const condition=expected===null?'NOT EXISTS(SELECT 1 FROM managed_catalog_heads WHERE trip=?)':'EXISTS(SELECT 1 FROM managed_catalog_heads h JOIN managed_catalog_versions v ON v.trip=h.trip AND v.version=h.version WHERE h.trip=? AND h.revision=? AND v.source_revision=? AND v.managed_revision=?)';
  return db.prepare('INSERT INTO managed_catalog_guards(token,accepted) SELECT ?,CASE WHEN '+condition+' THEN 1 ELSE 0 END').bind(token,trip,...(expected===null?[]:[expected.revision,expected.sourceRevision,expected.managedRevision]));
 }
 async function transact(statements,index){
  let results;try{results=await db.batch(statements);}catch(error){if(String(error?.message??'').includes('managed_catalog_cas'))throw Error('stale');throw error;}
  check(Array.isArray(results)&&results.length===statements.length&&results.every(value=>value&&value.success!==false)&&results[index].meta?.changes===1,'save_unknown');
 }
 async function commit(trip,expected,input){
  tripKey(trip);expectedValue(expected);
  // Freeze bytes before the async injected validator; caller mutation cannot
  // change the content that was validated or escape the checksum.
  json(input);const raw=JSON.stringify(input),bytes=encoder.encode(raw);check(bytes.length<=MAX_MANAGED_CATALOG_BYTES,'limit');const payload=JSON.parse(raw);
  await verify(payload,trip);const current=await load(trip);
  check(expected===null?!current:matches(current,expected),'stale');
  const runtimeChecksum=await managedCatalogDigest(payload.runtime),checksum=await hashBytes(bytes);
  if(current){
   await verify(current.payload,trip);
   check(payload.source.revision>=current.source.revision&&payload.managed.revision>=current.managed.revision,'stale');
   check(payload.source.revision!==current.source.revision||payload.source.digest===current.source.digest,'source_conflict');
   check(payload.managed.revision!==current.managed.revision||payload.managed.digest===current.managed.digest,'managed_conflict');
   // Freshness-only wrapper bumps do not duplicate unchanged content.
   if(payload.source.digest===current.source.digest&&payload.managed.digest===current.managed.digest&&runtimeChecksum===current.runtimeChecksum)return current;
   check(payload.source.revision>current.source.revision||payload.managed.revision>current.managed.revision,'source_conflict');
  }
  const version=crypto.randomUUID(),token=crypto.randomUUID(),next=current?current.revision+1:0,parts=split(bytes),mode=current?.mode??'prepared';check(revision(next),'limit');
  const statements=[guard(trip,expected,token)];
  statements.push(db.prepare('INSERT INTO managed_catalog_versions(trip,version,revision,source_revision,managed_revision,source_digest,managed_digest,checksum,runtime_checksum,byte_length,chunk_count) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(trip,version,next,payload.source.revision,payload.managed.revision,payload.source.digest,payload.managed.digest,checksum,runtimeChecksum,bytes.length,parts.length));
  for(let start=0;start<parts.length;start+=8){const group=parts.slice(start,start+8),bindings=[];group.forEach((part,i)=>bindings.push(trip,version,start+i,part));statements.push(db.prepare('INSERT INTO managed_catalog_chunks(trip,version,position,data) VALUES '+group.map(()=>'(?,?,?,?)').join(',')).bind(...bindings));}
  // Internal trusted composition only, never a request callback or SQL route.
  // Metadata and payload are validated/frozen before the hook can yield; its
  // statements participate in the same native transaction and CAS rollback.
  let companionAfter=[];
  if(transactionCompanion){
   const nextHead={v:1,trip,mode,revision:next,version,checksum,runtimeChecksum,source:payload.source,managed:payload.managed,payload};
   const extra=await transactionCompanion(freeze(JSON.parse(JSON.stringify({current,next:nextHead}))));
   check(extra&&Object.keys(extra).sort().join()==='after,before'&&Array.isArray(extra.before)&&Array.isArray(extra.after)&&extra.before.length+extra.after.length<=1024,'invalid');statements.splice(1,0,...extra.before);companionAfter=extra.after;
  }
  const headIndex=statements.length;
  statements.push(db.prepare('INSERT INTO managed_catalog_heads(trip,mode,revision,version) VALUES (?,?,?,?) ON CONFLICT(trip) DO UPDATE SET mode=excluded.mode,revision=excluded.revision,version=excluded.version').bind(trip,mode,next,version));
  // Exactly two payload versions: new and previous coherent/current version.
  const keep=current?.version??version;
  statements.push(db.prepare('DELETE FROM managed_catalog_chunks WHERE trip=? AND version NOT IN (?,?)').bind(trip,version,keep));
  statements.push(db.prepare('DELETE FROM managed_catalog_versions WHERE trip=? AND version NOT IN (?,?)').bind(trip,version,keep));
  statements.push(...companionAfter);
  statements.push(db.prepare('DELETE FROM managed_catalog_guards WHERE token=?').bind(token));
  await transact(statements,headIndex);
  return {v:1,trip,mode,revision:next,version,checksum,runtimeChecksum,source:payload.source,managed:payload.managed,payload};
 }
 async function setMode(trip,expected,mode){
  tripKey(trip);expectedValue(expected);check(expected!==null&&modes.has(mode),'invalid');const current=await load(trip);check(matches(current,expected),'stale');
  check(mode!=='prepared'||current.mode==='prepared','invalid');
  if(mode==='active')await verify(current.payload,trip);
  if(current.mode===mode)return current;
  const next=current.revision+1;check(revision(next),'limit');const token=crypto.randomUUID();
  await transact([guard(trip,expected,token),db.prepare('UPDATE managed_catalog_heads SET mode=?,revision=? WHERE trip=?').bind(mode,next,trip),db.prepare('DELETE FROM managed_catalog_guards WHERE token=?').bind(token)],1);
  return {...current,mode,revision:next};
 }
 return {load,readRuntime,commit,setMode};
}
