// Immutable version chunks plus a transactional compare-and-swap document head.
export const MAX_STATE_BYTES=3000000;
const CHUNK_BYTES=65536,SCOPES=new Set(['expenses','quiz','votes-lunch','votes-dinner']),encoder=new TextEncoder();
const check=(ok,code='storage')=>{if(!ok)throw Error(code);};
function key(scope,trip){check(SCOPES.has(scope)&&typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip),'invalid');}
function jsonValue(value,ancestors=new Set(),depth=0){
 check(depth<=100,'invalid');
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'){check(Number.isFinite(value),'invalid');return;}
 check(value&&typeof value==='object'&&!ancestors.has(value),'invalid');
 const proto=Object.getPrototypeOf(value);check(Array.isArray(value)||proto===Object.prototype||proto===null,'invalid');
 ancestors.add(value);
 if(Array.isArray(value)){
  check(Object.keys(value).length===value.length,'invalid');for(let i=0;i<value.length;i++){check(Object.hasOwn(value,i),'invalid');jsonValue(value[i],ancestors,depth+1);}
 }else for(const name of Object.keys(value)){const descriptor=Object.getOwnPropertyDescriptor(value,name);check(Object.hasOwn(descriptor,'value'),'invalid');jsonValue(descriptor.value,ancestors,depth+1);}
 ancestors.delete(value);
}
export async function hashJSON(value){
 const raw=JSON.stringify(value);check(typeof raw==='string','invalid');return hashBytes(encoder.encode(raw));
}
async function hashBytes(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');}
function serialize(value){
 jsonValue(value);let raw;try{raw=JSON.stringify(value);}catch{throw Error('invalid');}
 check(typeof raw==='string','invalid');const bytes=encoder.encode(raw);check(bytes.length<=MAX_STATE_BYTES,'limit');return {raw,bytes,state:JSON.parse(raw)};
}
function split(bytes){
 const decoder=new TextDecoder('utf-8',{fatal:true}),parts=[];
 for(let start=0;start<bytes.length;){let end=Math.min(start+CHUNK_BYTES,bytes.length);while(end<bytes.length&&(bytes[end]&192)===128)end--;parts.push(decoder.decode(bytes.subarray(start,end)));start=end;}
 return parts;
}
export function createD1Store(db){
 check(db&&typeof db.prepare==='function'&&typeof db.batch==='function');
 async function load(scope,trip){
  key(scope,trip);
  // One SQL statement supplies a coherent SQLite snapshot of head and chunks.
  const response=await db.prepare('SELECT h.revision,h.version,h.sha256,h.byte_length,h.chunk_count,c.position,c.data FROM app_state_heads h LEFT JOIN app_state_chunks c ON c.scope=h.scope AND c.trip=h.trip AND c.version=h.version WHERE h.scope=? AND h.trip=? ORDER BY c.position').bind(scope,trip).all();
  check(response&&response.success!==false&&Array.isArray(response.results));const rows=response.results;if(!rows.length)return null;
  const head=rows[0];check(Number.isSafeInteger(head.revision)&&head.revision>=0&&typeof head.version==='string'&&head.version.length<=100&&typeof head.sha256==='string'&&/^[a-f0-9]{64}$/.test(head.sha256)&&Number.isSafeInteger(head.byte_length)&&head.byte_length>0&&head.byte_length<=MAX_STATE_BYTES&&Number.isInteger(head.chunk_count)&&head.chunk_count>0&&head.chunk_count<=100&&rows.length===head.chunk_count);
  const parts=[];for(let i=0;i<rows.length;i++){
   const row=rows[i];check(row.revision===head.revision&&row.version===head.version&&row.sha256===head.sha256&&row.byte_length===head.byte_length&&row.chunk_count===head.chunk_count&&row.position===i&&typeof row.data==='string'&&row.data.length>0&&encoder.encode(row.data).length<=CHUNK_BYTES);parts.push(row.data);
  }
  const raw=parts.join(''),bytes=encoder.encode(raw);check(bytes.length===head.byte_length&&await hashBytes(bytes)===head.sha256);
  let state;try{state=JSON.parse(raw);}catch{throw Error('storage');}return {revision:head.revision,state};
 }
 async function commit(scope,trip,expectedRevision,newState){
  key(scope,trip);check(expectedRevision===null||Number.isSafeInteger(expectedRevision)&&expectedRevision>=0&&expectedRevision<Number.MAX_SAFE_INTEGER,'invalid');
  const serialized=serialize(newState),sha=await hashBytes(serialized.bytes),parts=split(serialized.bytes),token=crypto.randomUUID(),revision=expectedRevision===null?0:expectedRevision+1;
  const statements=[];
  if(expectedRevision===null)statements.push(db.prepare('INSERT INTO app_state_guards(token,accepted) SELECT ?,CASE WHEN NOT EXISTS(SELECT 1 FROM app_state_heads WHERE scope=? AND trip=?) THEN 1 ELSE 0 END').bind(token,scope,trip));
  else statements.push(db.prepare('INSERT INTO app_state_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM app_state_heads WHERE scope=? AND trip=? AND revision=?) THEN 1 ELSE 0 END').bind(token,scope,trip,expectedRevision));
  // Eight rows per statement stay below D1's 100-bound-parameter limit.
  for(let start=0;start<parts.length;start+=8){
   const group=parts.slice(start,start+8),bindings=[];group.forEach((data,index)=>bindings.push(scope,trip,token,start+index,data));
   statements.push(db.prepare('INSERT INTO app_state_chunks(scope,trip,version,position,data) VALUES '+group.map(()=>'(?,?,?,?,?)').join(',')).bind(...bindings));
  }
  const headIndex=statements.length;
  statements.push(db.prepare('INSERT INTO app_state_heads(scope,trip,revision,version,sha256,byte_length,chunk_count) VALUES (?,?,?,?,?,?,?) ON CONFLICT(scope,trip) DO UPDATE SET revision=excluded.revision,version=excluded.version,sha256=excluded.sha256,byte_length=excluded.byte_length,chunk_count=excluded.chunk_count').bind(scope,trip,revision,token,sha,serialized.bytes.length,parts.length));
  statements.push(db.prepare('DELETE FROM app_state_chunks WHERE scope=? AND trip=? AND version<>?').bind(scope,trip,token));
  statements.push(db.prepare('DELETE FROM app_state_guards WHERE token=?').bind(token));
  let results;try{results=await db.batch(statements);}catch(error){if(String(error&&error.message||'').includes('app_store_cas'))throw Error('stale');throw error;}
  check(Array.isArray(results)&&results.length===statements.length&&results.every(result=>result&&result.success!==false)&&results[headIndex].meta&&results[headIndex].meta.changes===1,'save_unknown');
  return {revision,state:serialized.state};
 }
 return {load,commit};
}
