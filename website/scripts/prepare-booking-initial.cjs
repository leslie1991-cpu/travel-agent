// Private, inert materializer. Never executes SQL/network, approves or activates.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {digest}=require('./itinerary-diff.cjs'),registry=require('./managed-registry-source.cjs'),booking=require('./booking-source.cjs');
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
function prepare(input,{now=Date.now()}={}){
 const v=snapshot(input);exact(v,['v','trip','registry','catalog','provenance','captures','evidenceDigest','reviewDigest']);assert.equal(v.v,1);assert.match(v.trip,/^[a-z][a-z0-9-]{0,79}$/);assert.ok(Number.isSafeInteger(now));
 for(const key of ['evidenceDigest','reviewDigest'])assert.match(v[key],/^[a-f0-9]{64}$/);
 exact(v.registry,['head','snapshot']);const h=v.registry.head;exact(h,['mode','revision','snapshotRevision','previousRevision']);assert.equal(h.mode,'active');assert.ok(Number.isSafeInteger(h.revision)&&h.revision>=1&&Number.isSafeInteger(h.snapshotRevision)&&h.snapshotRevision>=0&&h.snapshotRevision<=h.revision);assert.ok(h.previousRevision===null||Number.isSafeInteger(h.previousRevision)&&h.previousRevision>=0&&h.previousRevision<h.snapshotRevision);
 assert.equal(registry.verifyRegistrySnapshot(v.registry.snapshot),true);
 const parent=v.registry.snapshot,route=parent.projection.routes.find(r=>r.trip===v.trip&&r.reviewState==='Reviewed');assert.ok(route&&parent.projection.trips.some(t=>t.key===v.trip&&t.recordType==='trip'));
 assert.equal(v.catalog.trip,v.trip);assert.equal(v.catalog.mode,'active');
 exact(v.provenance,['v','trip','version','catalogRevision','registryRevision','provenanceRevision','source','managed','feedRevision','checkedAt','changedAt']);
 assert.equal(v.provenance.v,1);assert.equal(v.provenance.trip,v.trip);assert.equal(v.provenance.version,v.catalog.version);assert.equal(v.provenance.catalogRevision,v.catalog.revision);assert.equal(v.provenance.registryRevision,h.revision);assert.equal(v.provenance.provenanceRevision,0);assert.deepEqual(v.provenance.source,v.catalog.source);assert.deepEqual(v.provenance.managed,v.catalog.managed);assert.match(v.provenance.feedRevision,/^[a-f0-9]{64}$/);assert.ok(timestamp(v.provenance.changedAt)<=timestamp(v.provenance.checkedAt));
 assert.ok(Array.isArray(v.captures)&&v.captures.length===2);const times=v.captures.map(c=>{exact(c,['capturedAt','sourcePacket']);return timestamp(c.capturedAt);});
 assert.ok(times[0]<=times[1]&&times[1]<=now&&now-times[0]<=MAX_AGE_MS,'Fresh ordered independent source captures required');assert.deepEqual(v.captures[0].sourcePacket,v.captures[1].sourcePacket,'Source changed between captures');
 const context={registry:{trip:v.trip,revision:h.revision,digest:parent.source.digest},source:{workbook:route.workbook,manifestDigest:route.manifestDigest,capturedAt:v.captures[0].capturedAt},expectedHead:null,provenance:{evidenceDigest:v.evidenceDigest,reviewDigest:v.reviewDigest},managed:{current:{v:1,trip:v.trip,mode:v.catalog.mode,revision:v.catalog.revision,payload:v.catalog.payload}},includePublicFlightDetails:true};
 const options={storedAssetPaths:booking.currentStoredAssetPaths(v.catalog)};
 const prepared=booking.prepare(v.captures[0].sourcePacket,context,options);for(const capture of v.captures)assert.equal(booking.verify(prepared,capture.sourcePacket,context,options),true);
 assert.deepEqual(prepared.public.managed,v.catalog.payload,'Initial preservation cannot refresh public catalog');
 const packet={v:1,operation:'booking-initial-prepare',trip:v.trip,pins:{registry:{head:h,snapshotDigest:digest(parent),archiveDigest:parent.source.digest},catalogDigest:digest(v.catalog),provenanceDigest:digest(v.provenance)},booking:prepared,provenance:{feedRevision:v.provenance.feedRevision,checkedAt:v.provenance.checkedAt,changedAt:v.provenance.changedAt}};
 const receipt={v:1,trip:v.trip,inputDigest:digest(v),packetDigest:digest(packet),bookingPacketDigest:prepared.digest,captures:v.captures.map(c=>({capturedAt:c.capturedAt,sourceDigest:digest(c.sourcePacket)})),executionApproved:false,activation:false};
 return {packet,receipt};
}
function privatePath(file,{existing=false}={}){
 assert.equal(typeof file,'string');assert.ok(path.isAbsolute(file),'Private absolute path required');const resolved=path.resolve(file),parent=fs.realpathSync(path.dirname(resolved));assert.equal(parent,path.dirname(resolved),'Symlinked private paths refused');
 for(let cursor=parent;;cursor=path.dirname(cursor)){assert.ok(!fs.existsSync(path.join(cursor,'.git')),'Paths inside Git refused');if(path.dirname(cursor)===cursor)break;}
 if(existing){const st=fs.lstatSync(resolved);assert.ok(st.isFile()&&!st.isSymbolicLink(),'Private regular file required');assert.equal(st.mode&0o077,0,'Input must be private');}else assert.ok(!fs.existsSync(resolved),'Output exists');return resolved;
}
function materialize({inputPath,inputSHA256,packetPath,receiptPath,now=Date.now()}){
 assert.match(inputSHA256??'',/^[a-f0-9]{64}$/);const input=privatePath(inputPath,{existing:true}),output=privatePath(packetPath),receipt=privatePath(receiptPath);assert.notEqual(output,receipt);
 const fd=fs.openSync(input,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);let bytes;try{assert.ok(fs.fstatSync(fd).isFile());bytes=fs.readFileSync(fd);}finally{fs.closeSync(fd);}
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),inputSHA256,'Input bytes changed');const result=prepare(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),{now});
 // Exclusive writes retain existing packets; no cleanup or retry on partial IO.
 fs.writeFileSync(output,JSON.stringify(result.packet,null,2)+'\n',{flag:'wx',mode:0o600});fs.writeFileSync(receipt,JSON.stringify({...result.receipt,inputSHA256},null,2)+'\n',{flag:'wx',mode:0o600});return result.receipt;
}
module.exports={prepare,materialize,MAX_AGE_MS};
if(require.main===module){try{assert.equal(process.argv.length,6,'Usage: prepare-booking-initial.cjs INPUT INPUT_SHA256 PACKET RECEIPT');const [inputPath,inputSHA256,packetPath,receiptPath]=process.argv.slice(2);materialize({inputPath,inputSHA256,packetPath,receiptPath});process.stdout.write('Prepared private inert packet; no execution or activation.\n');}catch{process.stderr.write('Booking initial materialization refused; private files preserved.\n');process.exitCode=1;}}
