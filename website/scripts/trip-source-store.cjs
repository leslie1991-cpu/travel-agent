// Inactive PRIVATE owner tooling. No transport, routes, schema installation,
// activation, source fetch, result writes or fallback. Caller owns authentication.
'use strict';
const {createHash,randomUUID}=require('node:crypto');
const {Buffer}=require('node:buffer');
const {validateStoredAssetPaths}=require('./import-website-data.cjs');
const entity=require('./entity-sheet-source.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {digest}=require('./itinerary-diff.cjs');
const MAX_BYTES=16*1024*1024,CHUNK_BYTES=65536,MAX_CHUNKS=257;
const schema=`
CREATE TABLE IF NOT EXISTS trip_source_heads (
 trip TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision>=0),
 version TEXT NOT NULL, digest TEXT NOT NULL CHECK(length(digest)=64)
);
CREATE TABLE IF NOT EXISTS trip_source_versions (
 trip TEXT NOT NULL, version TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=0),
 operation_id TEXT NOT NULL, operation_digest TEXT NOT NULL CHECK(length(operation_digest)=64), expected_json TEXT NOT NULL,
 digest TEXT NOT NULL CHECK(length(digest)=64), packet_digest TEXT NOT NULL CHECK(length(packet_digest)=64),
 source_digest TEXT NOT NULL CHECK(length(source_digest)=64), public_digest TEXT NOT NULL CHECK(length(public_digest)=64),
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 1 AND 16777216),
 chunk_count INTEGER NOT NULL CHECK(chunk_count BETWEEN 1 AND 257),
 PRIMARY KEY(trip,version), UNIQUE(trip,revision), UNIQUE(trip,operation_id)
);
CREATE TABLE IF NOT EXISTS trip_source_chunks (
 trip TEXT NOT NULL, version TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
 data TEXT NOT NULL CHECK(length(CAST(data AS BLOB)) BETWEEN 1 AND 65536),
 PRIMARY KEY(trip,version,position)
);
CREATE TABLE IF NOT EXISTS trip_source_guards (
 token TEXT PRIMARY KEY, accepted INTEGER NOT NULL CONSTRAINT trip_source_cas CHECK(accepted=1)
);`;
const check=(ok,code='trip_source_invalid')=>{if(!ok)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>check(object(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(','));
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const slug=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)&&!['constructor','prototype'].includes(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hash=raw=>createHash('sha256').update(raw).digest('hex');
function json(v,seen=new Set(),depth=0){
 check(depth<=100);
 if(v===null||typeof v==='string'||typeof v==='boolean')return;
 if(typeof v==='number'){check(Number.isFinite(v)&&!Object.is(v,-0));return;}
 check(v&&typeof v==='object'&&!seen.has(v)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(v)));
 seen.add(v);const descriptors=Object.getOwnPropertyDescriptors(v),keys=Reflect.ownKeys(v);
 check(keys.every(k=>typeof k==='string'&&(Array.isArray(v)&&k==='length'||descriptors[k].enumerable&&Object.hasOwn(descriptors[k],'value'))));
 if(Array.isArray(v)){const indices=Object.keys(v);check(indices.length===v.length&&indices.every((key,index)=>key===String(index)));}
 for(const k of Object.keys(v)){check(!['__proto__','constructor','prototype'].includes(k));json(descriptors[k].value,seen,depth+1);}seen.delete(v);
}
function snapshot(input){json(input);const raw=JSON.stringify(input);check(Buffer.byteLength(raw)<=MAX_BYTES,'trip_source_limit');return {raw,value:JSON.parse(raw)};}
// Server-internal compiler evidence stays outside persisted source/request bytes.
// Omission preserves the existing local CLI filesystem check.
function compilerCapability(input={}){check(object(input)&&Object.keys(input).every(k=>k==='storedAssetPaths'));const paths=input.storedAssetPaths;validateStoredAssetPaths(paths);return Object.freeze(paths===undefined?{}:{storedAssetPaths:Object.freeze(paths.slice())});}
function compile(packet,trip,policy,capability){
 check(packet?.manifest?.trip===trip);let compiled;try{compiled=entity.compile(packet,capability);}catch{throw Error('trip_source_invalid');}
 check(compiled.legacyRowsRead===false&&compiled.sourceDigest===digest({trips:{[trip]:compiled.source}})&&compiled.publicDigest===digest(compiled.public));
 check(Object.keys(compiled.public.trips).length===1&&Object.hasOwn(compiled.public.trips,trip));
 try{checkPrivacy(compiled.public,{includePublicFlightDetails:policy});}catch{throw Error('trip_source_invalid');}return compiled;
}
function provenance(v,trip,packet){
 check(object(v)&&v.v===1&&v.trip===trip&&typeof v.capturedAt==='string'&&new Date(v.capturedAt).toISOString()===v.capturedAt);
 exact(v.sourceBinding,['workbook','manifestDigest']);check(typeof v.sourceBinding.workbook==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(v.sourceBinding.workbook)&&v.sourceBinding.manifestDigest===digest(packet.manifest));
 if(Object.hasOwn(v,'schedule')){
  // Typed family scheduling is machine-checked policy provenance, not a human
  // owner review. Never mint evidence/review hashes to impersonate that path.
  check(!Object.hasOwn(v,'evidenceDigest')&&!Object.hasOwn(v,'reviewDigest')&&!Object.hasOwn(v,'ownerIntake'));
  const s=v.schedule;exact(s,['v','actor','requestDigest','command']);check(s.v===1&&hex(s.actor)&&hex(s.requestDigest));
  const c=s.command;
  if(c?.v===2){
   // Persistence syntax only. No transport or permission is enabled here;
   // the trusted planner/writer still owns constraints, history and commit.
   exact(c,['v','trip','attempt','base','action']);check(c.trip===trip&&typeof c.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(c.attempt));
   exact(c.base,['revision','version','publicDigest']);check(rev(c.base.revision)&&uuid(c.base.version)&&hex(c.base.publicDigest));
   if(c.action?.kind==='undo'){
    exact(c.action,['kind','transaction']);check(typeof c.action.transaction==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(c.action.transaction));
   }else{
    exact(c.action,['kind','operations']);check(c.action.kind==='time-batch');const operations=c.action.operations;
    check(Array.isArray(operations)&&operations.length>0&&operations.length<=16);const ids=new Set();let date;
    for(const item of operations){
     exact(item,['id','kind','date','start','minutes']);check(slug(item.id)&&!ids.has(item.id)&&item.kind==='time');ids.add(item.id);
     check(typeof item.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(item.date)&&Number.isFinite(Date.parse(item.date))&&new Date(item.date).toISOString().slice(0,10)===item.date);
     check(date===undefined||date===item.date);date=item.date;
     check(typeof item.start==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.start)&&Number.isSafeInteger(item.minutes)&&item.minutes>0&&item.minutes<1440);
    }
   }
  }else{
   exact(c,['v','trip','attempt','base','operation']);check(c.v===1&&c.trip===trip&&typeof c.attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(c.attempt));
   exact(c.base,['revision','version','publicDigest']);check(rev(c.base.revision)&&uuid(c.base.version)&&hex(c.base.publicDigest));
   exact(c.operation,['id','kind']);check(slug(c.operation.id)&&['skip','restore'].includes(c.operation.kind));
  }
  check(s.requestDigest===digest(c));
  if(Object.hasOwn(v,'scheduleIntake')){exact(v.scheduleIntake,['v','requestDigest']);check(v.scheduleIntake.v===1&&hex(v.scheduleIntake.requestDigest));}
 }else check(hex(v.evidenceDigest)&&hex(v.reviewDigest));
 // Additional plain JSON provenance is retained exactly, never interpreted as
 // authentication, approval, evidence validity, or an authority activation.
}
function prepareWithCompilation(packet,options,compilerOptions={}){
 const capability=compilerCapability(compilerOptions);
 const input=snapshot({packet,options}).value;exact(input.options,['trip','provenance','includePublicFlightDetails']);
 const {trip,provenance:proof,includePublicFlightDetails:policy}=input.options;check(slug(trip)&&typeof policy==='boolean');provenance(proof,trip,input.packet);
 const compiled=compile(input.packet,trip,policy,capability),body={v:1,scope:'private-trip-source',trip,packet:input.packet,provenance:proof,policy:{includePublicFlightDetails:policy},digests:{packet:digest(input.packet),manifest:digest(input.packet.manifest),source:compiled.sourceDigest,public:compiled.publicDigest,provenance:digest(proof)}};
 return {payload:snapshot({...body,digest:digest(body)}).value,compiled};
}
function prepare(packet,options,compilerOptions={}){return prepareWithCompilation(packet,options,compilerOptions).payload;}
function verifyWithCompilation(payload,trip,compilerOptions={}){
 const v=snapshot(payload).value;exact(v,['v','scope','trip','packet','provenance','policy','digests','digest']);check(v.v===1&&v.scope==='private-trip-source'&&slug(trip)&&v.trip===trip);exact(v.policy,['includePublicFlightDetails']);
 const expected=prepareWithCompilation(v.packet,{trip,provenance:v.provenance,includePublicFlightDetails:v.policy.includePublicFlightDetails},compilerOptions);check(digest(v)===digest(expected.payload));return {payload:v,compiled:expected.compiled};
}
function verify(payload,trip,compilerOptions={}){return verifyWithCompilation(payload,trip,compilerOptions).payload;}
function expectedValue(v){if(v===null)return;exact(v,['revision','digest']);check(rev(v.revision)&&hex(v.digest));}
function split(raw){const bytes=Buffer.from(raw),decoder=new TextDecoder('utf-8',{fatal:true}),parts=[];for(let start=0;start<bytes.length;){let end=Math.min(start+CHUNK_BYTES,bytes.length);while(end<bytes.length&&(bytes[end]&192)===128)end--;parts.push(decoder.decode(bytes.subarray(start,end)));start=end;}return parts;}
/** Requires a real native transactional db.batch. NEVER pass a sequential SQL
 * facade. This module installs nothing and exposes no HTTP/public API. All
 * returned payloads/compiled source are PRIVATE; projectPublic is explicit. */
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
function createTripSourceStore(db,compilerOptions={}){
 const capability=compilerCapability(compilerOptions);
 check(db&&typeof db.prepare==='function'&&typeof db.batch==='function');
 async function read(trip,selector,parameter){
  check(slug(trip));let sql=selector==='head'?'SELECT v.*,h.trip AS head_trip,h.revision AS head_revision,h.version AS head_version,h.digest AS head_digest,c.position,c.data FROM trip_source_heads h LEFT JOIN trip_source_versions v ON h.trip=v.trip AND h.version=v.version ':'SELECT v.*,c.position,c.data FROM trip_source_versions v ';
  sql+='LEFT JOIN trip_source_chunks c ON c.trip=v.trip AND c.version=v.version WHERE '+(selector==='head'?'h.trip':'v.trip')+'=?';
  if(selector==='version'){check(uuid(parameter));sql+=' AND v.version=?';}
  else if(selector==='operation'){operationId(parameter);sql+=' AND v.operation_id=?';}
  else check(selector==='head');sql+=' ORDER BY c.position';
  const reply=await db.prepare(sql).bind(trip,...(selector==='head'?[]:[parameter])).all();check(reply&&reply.success!==false&&Array.isArray(reply.results),'trip_source_unavailable');const rows=reply.results;if(!rows.length)return null;
  const h=rows[0];if(selector==='head')check(h.head_trip===trip&&h.head_revision===h.revision&&h.head_version===h.version&&h.head_digest===h.digest,'trip_source_unavailable');check(h.trip===trip&&uuid(h.version)&&rev(h.revision)&&validOperation(h.operation_id)&&[h.operation_digest,h.digest,h.packet_digest,h.source_digest,h.public_digest].every(hex)&&Number.isSafeInteger(h.byte_length)&&h.byte_length>0&&h.byte_length<=MAX_BYTES&&Number.isInteger(h.chunk_count)&&h.chunk_count>0&&h.chunk_count<=MAX_CHUNKS&&rows.length===h.chunk_count,'trip_source_unavailable');
  const parts=[];for(let i=0;i<rows.length;i++){const r=rows[i];check(Object.keys(h).filter(k=>!['position','data'].includes(k)).every(k=>r[k]===h[k])&&r.position===i&&typeof r.data==='string'&&Buffer.byteLength(r.data)>0&&Buffer.byteLength(r.data)<=CHUNK_BYTES,'trip_source_unavailable');parts.push(r.data);}
  const raw=parts.join('');check(Buffer.byteLength(raw)===h.byte_length&&hash(raw)===h.digest,'trip_source_unavailable');
  let originalExpected;try{originalExpected=JSON.parse(h.expected_json);expectedValue(originalExpected);}catch{throw Error('trip_source_unavailable');}
  check(h.revision===(originalExpected===null?0:originalExpected.revision+1)&&digest({trip,expected:originalExpected,payloadDigest:h.digest})===h.operation_digest,'trip_source_unavailable');
  let payload;try{payload=verify(JSON.parse(raw),trip,capability);}catch{throw Error('trip_source_unavailable');}
  check(payload.digests.packet===h.packet_digest&&payload.digests.source===h.source_digest&&payload.digests.public===h.public_digest,'trip_source_unavailable');
  return {trip,revision:h.revision,version:h.version,digest:h.digest,operationId:h.operation_id,operationDigest:h.operation_digest,payload};
 }
 const load=trip=>read(trip,'head'),loadVersion=(trip,version)=>read(trip,'version',version);
 async function prepareCommit(trip,expected,input,options){
  // Freeze caller bytes before the first await; no asynchronous mutation can
  // replace the validated payload, request identity or expected head.
  check(slug(trip));const settings=snapshot(options).value;exact(settings,['operationId']);const id=settings.operationId,wanted=snapshot(expected).value;expectedValue(wanted);operationId(id);const payload=verify(input,trip,capability),{raw}=snapshot(payload),sha=hash(raw),operationDigest=digest({trip,expected:wanted,payloadDigest:sha});
  const prior=await read(trip,'operation',id);if(prior){check(prior.operationDigest===operationDigest,'trip_source_idempotency_conflict');return Object.freeze({replayed:true,saved:freeze(prior),before:Object.freeze([]),after:Object.freeze([])});}
  const current=await load(trip);check(wanted===null?!current:current&&current.revision===wanted.revision&&current.digest===wanted.digest,'trip_source_stale');
  const revision=wanted===null?0:wanted.revision+1;check(rev(revision));const version=randomUUID(),token=randomUUID(),parts=split(raw),condition=wanted===null?'NOT EXISTS(SELECT 1 FROM trip_source_heads WHERE trip=?)':'EXISTS(SELECT 1 FROM trip_source_heads WHERE trip=? AND revision=? AND digest=?)';
  const statements=[db.prepare('INSERT INTO trip_source_guards(token,accepted) SELECT ?,CASE WHEN '+condition+' AND NOT EXISTS(SELECT 1 FROM trip_source_versions WHERE trip=? AND operation_id=?) THEN 1 ELSE 0 END').bind(token,trip,...(wanted===null?[]:[wanted.revision,wanted.digest]),trip,id)];
  statements.push(db.prepare('INSERT INTO trip_source_versions(trip,version,revision,operation_id,operation_digest,expected_json,digest,packet_digest,source_digest,public_digest,byte_length,chunk_count) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(trip,version,revision,id,operationDigest,JSON.stringify(wanted),sha,payload.digests.packet,payload.digests.source,payload.digests.public,Buffer.byteLength(raw),parts.length));
  for(let start=0;start<parts.length;start+=8){const group=parts.slice(start,start+8),bindings=[];group.forEach((data,i)=>bindings.push(trip,version,start+i,data));statements.push(db.prepare('INSERT INTO trip_source_chunks(trip,version,position,data) VALUES '+group.map(()=>'(?,?,?,?)').join(',')).bind(...bindings));}
  const headIndex=statements.length;
  statements.push(db.prepare('INSERT INTO trip_source_heads(trip,revision,version,digest) VALUES (?,?,?,?) ON CONFLICT(trip) DO UPDATE SET revision=excluded.revision,version=excluded.version,digest=excluded.digest').bind(trip,revision,version,sha));
  statements.push(db.prepare('DELETE FROM trip_source_guards WHERE token=?').bind(token));
  const next=freeze({trip,revision,version,digest:sha,operationId:id,operationDigest,payload});
  // This plan is private, trusted owner composition. Statements belong to this
  // exact native db instance and must be executed together, never sequentially.
  // The guard is in before; cleanup follows the owning catalog/head update.
  const after=Object.freeze([statements.pop()]),before=Object.freeze(statements);
  async function readback(){
   const saved=await loadVersion(trip,version);check(saved&&saved.digest===sha&&saved.operationDigest===operationDigest,'trip_source_save_unknown');return {...saved,replayed:false};
  }
  return Object.freeze({replayed:false,next,before,after,headIndex,readback});
 }
 async function commit(trip,expected,input,options){
  const plan=await prepareCommit(trip,expected,input,options);
  if(plan.replayed)return {...plan.saved,replayed:true};
  const statements=[...plan.before,...plan.after];
  let results;try{results=await db.batch(statements);}catch(error){throw Error(String(error?.message??'').includes('trip_source_cas')?'trip_source_stale':'trip_source_save_unknown');}
  check(Array.isArray(results)&&results.length===statements.length&&results.every(r=>r&&r.success===true)&&results[plan.headIndex].meta?.changes===1,'trip_source_save_unknown');
  // Exact immutable version readback, not a mutable head which a later writer
  // can legitimately advance immediately after this acknowledged transaction.
  return plan.readback();
 }
 return {load,loadVersion,prepareCommit,commit};
}
function validOperation(v){return typeof v==='string'&&/^[a-z0-9][a-z0-9._:-]{7,127}$/.test(v);}
function operationId(v){check(validOperation(v));}
// Verification already compiled this freshly snapshotted packet with this exact
// capability and checked every persisted digest. Reuse only that within-call
// result; no caller-supplied compilation or cross-request state is trusted.
function projectPublic(payload,trip,compilerOptions={}){const capability=compilerCapability(compilerOptions);return verifyWithCompilation(payload,trip,capability).compiled.public;}
module.exports={MAX_BYTES,CHUNK_BYTES,schema,prepare,verify,createTripSourceStore,projectPublic};
