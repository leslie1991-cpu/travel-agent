// Private, inert materializer. Never executes SQL/network, approves or activates.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs'),registry=require('./managed-registry-source.cjs'),entity=require('./entity-sheet-source.cjs'),managed=require('./managed-catalog-source.cjs'),booking=require('./booking-source.cjs');
const MAX_AGE_MS=15*60*1000;
function exact(v,keys){assert.ok(v&&typeof v==='object'&&!Array.isArray(v));assert.deepEqual(Object.keys(v).sort(),keys.slice().sort());}
function snapshot(v,seen=new Set(),depth=0){
 assert.ok(depth<=100);if(v===null||['string','boolean'].includes(typeof v))return v;if(typeof v==='number'){assert.ok(Number.isFinite(v));return v;}
 assert.ok(v&&typeof v==='object'&&!seen.has(v)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(v)));
 const array=Array.isArray(v);assert.ok(Reflect.ownKeys(v).every(k=>typeof k==='string'&&(array&&k==='length'||Object.getOwnPropertyDescriptor(v,k).enumerable)));
 if(array)assert.ok(Object.keys(v).length===v.length&&Object.keys(v).every((k,i)=>k===String(i)));
 seen.add(v);const entries=Object.keys(v).map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);assert.ok(!['__proto__','prototype','constructor'].includes(k)&&Object.hasOwn(d,'value'));return [k,snapshot(d.value,seen,depth+1)];});seen.delete(v);return array?entries.map(([,x])=>x):Object.fromEntries(entries);
}
function timestamp(value){assert.equal(typeof value,'string');assert.equal(new Date(value).toISOString(),value);return Date.parse(value);}
function delta(before,after,path=''){
 if(digest(before)===digest(after))return [];
 if(before&&after&&typeof before==='object'&&typeof after==='object'&&Array.isArray(before)===Array.isArray(after)){
  const keys=Array.isArray(before)?Array.from({length:Math.max(before.length,after.length)},(_,i)=>String(i)):[...new Set([...Object.keys(before),...Object.keys(after)])].sort();
  return keys.flatMap(k=>{const p=path+'/'+k.replace(/~/g,'~0').replace(/\//g,'~1');if(!Object.hasOwn(before,k))return [{kind:'added',path:p,after:after[k]}];if(!Object.hasOwn(after,k))return [{kind:'removed',path:p,before:before[k]}];return delta(before[k],after[k],p);});
 }return [{kind:'modified',path,before,after}];
}
function inventory(value){exact(value,['versions','chunks','proofs']);const sort=(rows,chunk=false)=>rows.slice().sort((a,b)=>a.version.localeCompare(b.version)||(chunk?a.position-b.position:0));return {versions:sort(value.versions),chunks:sort(value.chunks,true),proofs:sort(value.proofs)};}
function provenance(value){exact(value,['feedRevision','checkedAt','changedAt']);assert.match(value.feedRevision,/^[a-f0-9]{64}$/);assert.ok(timestamp(value.changedAt)<=timestamp(value.checkedAt));}
function epochs(v,path=''){if(!v||typeof v!=='object')return [];return Object.entries(v).flatMap(([k,x])=>k==='resultsEpoch'?[{path:path+'/'+k,value:x}]:epochs(x,path+'/'+k));}
function checkReview(trip,current,payload,r){assert.deepEqual(epochs(payload.runtime),epochs(current.runtime),'Results epochs must remain exact');const changes=delta(current.runtime,payload.runtime);assert.ok(changes.length<=128,'Bounded reviewed source delta required');exact(r,['v','trip','beforePayloadDigest','afterPayloadDigest','beforeRuntimeDigest','afterRuntimeDigest','delta','evidenceDigest','reviewDigest']);assert.equal(r.v,1);assert.equal(r.trip,trip);for(const k of ['evidenceDigest','reviewDigest'])assert.match(r[k],/^[a-f0-9]{64}$/);assert.equal(r.beforePayloadDigest,digest(current));assert.equal(r.afterPayloadDigest,digest(payload));assert.equal(r.beforeRuntimeDigest,digest(current.runtime));assert.equal(r.afterRuntimeDigest,digest(payload.runtime));assert.deepEqual(r.delta,changes,'Source delta differs from exact review');
return true;}
function prepare(input,{now=Date.now()}={}){
 const v=snapshot(input);exact(v,['v','trip','registry','catalog','provenance','inventory','captures','translationBaseline','review']);assert.equal(v.v,1);assert.match(v.trip,/^[a-z][a-z0-9-]{0,79}$/);assert.ok(Number.isSafeInteger(now));
 exact(v.registry,['head','snapshot']);const h=v.registry.head;exact(h,['mode','revision','snapshotRevision','previousRevision']);assert.equal(h.mode,'active');assert.ok(Number.isSafeInteger(h.revision)&&h.revision>=1&&Number.isSafeInteger(h.snapshotRevision)&&h.snapshotRevision>=0&&h.snapshotRevision<=h.revision);assert.equal(registry.verifyRegistrySnapshot(v.registry.snapshot),true);
 const parent=v.registry.snapshot,route=parent.projection.routes.find(r=>r.trip===v.trip&&r.reviewState==='Reviewed');assert.ok(route&&parent.projection.trips.some(t=>t.key===v.trip&&t.recordType==='trip'));assert.equal(v.catalog.trip,v.trip);assert.equal(v.catalog.mode,'active');
 assert.equal(v.provenance.trip,v.trip);assert.equal(v.provenance.version,v.catalog.version);assert.equal(v.provenance.catalogRevision,v.catalog.revision);assert.equal(v.provenance.registryRevision,h.revision);assert.equal(v.provenance.provenanceRevision,0);assert.deepEqual(v.provenance.source,v.catalog.source);assert.deepEqual(v.provenance.managed,v.catalog.managed);provenance({feedRevision:v.provenance.feedRevision,checkedAt:v.provenance.checkedAt,changedAt:v.provenance.changedAt});
 assert.ok(Array.isArray(v.captures)&&v.captures.length===2);const times=v.captures.map(c=>{exact(c,['capturedAt','sourcePacket','provenance','feedReply']);provenance(c.provenance);return timestamp(c.capturedAt);});assert.ok(times[0]<=times[1]&&times[1]<=now&&now-times[0]<=MAX_AGE_MS,'Fresh paired source captures required');assert.deepEqual(v.captures[0].sourcePacket,v.captures[1].sourcePacket);
 const capture=v.captures[0],source=capture.sourcePacket;assert.equal(source.bookingAuthority,undefined);assert.equal(source.bookingWorkbook,undefined);assert.equal(source.manifest.trip,v.trip);assert.equal(source.scheduling?.rootManifest??digest(source.manifest),route.manifestDigest);const compiled=entity.compile(source,{storedAssetPaths:booking.currentStoredAssetPaths(v.catalog)}),runtime=JSON.parse(JSON.stringify(compiled.public.trips[v.trip]));for(const c of v.captures){const f=c.feedReply;exact(f,['v','ok','contract','trip','revision','checkedAt','changedAt','data']);assert.ok(f.v===1&&f.ok===true&&f.contract===1&&f.trip===v.trip);assert.deepEqual(f.data,runtime,'Actual normal feed and compiled source runtime differ');assert.equal(f.revision,digest(runtime),'Actual prepared feed fingerprint required');assert.deepEqual(c.provenance,{feedRevision:f.revision,checkedAt:f.checkedAt,changedAt:f.changedAt});const t=timestamp(f.checkedAt);assert.ok(t<=now&&now-t<=MAX_AGE_MS,'Actual feed evidence must be fresh independently of native source clock');}assert.ok(timestamp(v.captures[1].provenance.checkedAt)>=timestamp(v.provenance.checkedAt));
 const payload=managed.prepareManagedPayload(runtime,{trip:v.trip,current:v.catalog,...(v.translationBaseline===null?{}:{translationBaseline:v.translationBaseline}),includePublicFlightDetails:true});assert.deepEqual(payload.bundle.records,v.catalog.payload.bundle.records,'Managed/manual records must remain exact');
 assert.deepEqual(payload.runtime.sections.finances,v.catalog.payload.runtime.sections.finances,'Finance refresh has its own contract');
 const changes=delta(v.catalog.payload.runtime,payload.runtime);const r=v.review;checkReview(v.trip,v.catalog.payload,payload,r);
 const packet={v:1,trip:v.trip,registry:{head:h,snapshotDigest:digest(parent),archiveDigest:parent.source.digest,route},current:v.catalog,provenance:v.provenance,inventoryDigest:digest(inventory(v.inventory)),retained:{versions:inventory(v.inventory).versions,proofs:inventory(v.inventory).proofs},translationBaseline:v.translationBaseline,source:{packetDigest:digest(source),compiledDigest:compiled.sourceDigest,rootManifest:route.manifestDigest,captures:v.captures.map(c=>({capturedAt:c.capturedAt,sourceDigest:digest(c.sourcePacket),provenanceDigest:digest(c.provenance),feedDigest:digest(c.feedReply),feedCheckedAt:c.feedReply.checkedAt}))},payload,review:r,newProvenance:v.captures[1].provenance};
 const receipt={v:1,trip:v.trip,inputDigest:digest(v),packetDigest:digest(packet),noOp:digest(payload)===digest(v.catalog.payload),delta:changes,captures:v.captures.map(c=>c.capturedAt),executionApproved:false,activation:false};return {packet,receipt};
}
function privatePath(file,{existing=false}={}){
 const fs=require('node:fs'),path=require('node:path');
 assert.equal(typeof file,'string');assert.ok(path.isAbsolute(file),'Private absolute path required');const resolved=path.resolve(file),parent=fs.realpathSync(path.dirname(resolved));assert.equal(parent,path.dirname(resolved),'Symlinked private paths refused');
 for(let cursor=parent;;cursor=path.dirname(cursor)){assert.ok(!fs.existsSync(path.join(cursor,'.git')),'Paths inside Git refused');if(path.dirname(cursor)===cursor)break;}
 if(existing){const st=fs.lstatSync(resolved);assert.ok(st.isFile()&&!st.isSymbolicLink(),'Private regular file required');assert.equal(st.mode&0o077,0,'Input must be private');}else assert.ok(!fs.existsSync(resolved),'Output exists');return resolved;
}
function materialize({inputPath,inputSHA256,packetPath,receiptPath,now=Date.now()}){
 const fs=require('node:fs'),crypto=require('node:crypto');
 assert.match(inputSHA256??'',/^[a-f0-9]{64}$/);const input=privatePath(inputPath,{existing:true}),output=privatePath(packetPath),receipt=privatePath(receiptPath);assert.notEqual(output,receipt);
 const fd=fs.openSync(input,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);let bytes;try{assert.ok(fs.fstatSync(fd).isFile());bytes=fs.readFileSync(fd);}finally{fs.closeSync(fd);}
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),inputSHA256,'Input bytes changed');const result=prepare(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),{now});
 // Exclusive writes retain existing packets; no cleanup or retry on partial IO.
 fs.writeFileSync(output,JSON.stringify(result.packet,null,2)+'\n',{flag:'wx',mode:0o600});fs.writeFileSync(receipt,JSON.stringify({...result.receipt,inputSHA256},null,2)+'\n',{flag:'wx',mode:0o600});return result.receipt;
}
module.exports={prepare,materialize,MAX_AGE_MS,delta,inventory,snapshot,checkReview,provenance};
if(require.main===module){try{assert.equal(process.argv.length,6,'Usage: prepare-source-catalog-refresh.cjs INPUT INPUT_SHA256 PACKET RECEIPT');const [inputPath,inputSHA256,packetPath,receiptPath]=process.argv.slice(2);materialize({inputPath,inputSHA256,packetPath,receiptPath});process.stdout.write('Prepared private inert packet; no execution or activation.\n');}catch{process.stderr.write('Source catalog refresh materialization refused; private files preserved.\n');process.exitCode=1;}}
