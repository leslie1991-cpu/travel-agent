// Pure, inactive private-source composition. No transport, IO, writes or tokens.
// A digest/expected binding is NOT authentication, approval or freshness proof.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const entity=require('./entity-sheet-source.cjs');
const reader=require('./workbook-normalized-reader.cjs');
const {applyPatches}=require('./workbook-table-assembly.cjs');
const {inventory}=require('./workbook-contract.cjs');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {validatePublicRuntime}=require('./managed-catalog-source.cjs');
const owned=['bookings','bookingChecklist','stays'],excluded=['Planning Items','Planning Sources','Deferred Items','Deferred Sources'];
const inputKeys=['trip','mode','revision','version','sourceBinding','bookingDigest','publicDigest','sections','families'];
const MAX_BYTES=32*1024*1024;
const clone=value=>structuredClone(value);
const exact=(value,keys)=>assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===keys.slice().sort().join(),'Unexpected booking authority fields');
const hash=value=>assert.match(value??'',/^[a-f0-9]{64}$/,'Invalid booking authority digest');
const revision=value=>assert.ok(Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER,'Invalid booking authority revision');
function json(value,seen=new Set(),depth=0){
 assert.ok(depth<=100,'Booking authority nesting limit');
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'){assert.ok(Number.isFinite(value),'Nonfinite booking authority number');return;}
 assert.ok(value&&typeof value==='object'&&!seen.has(value),'Booking authority requires JSON');
 assert.ok([Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(value)),'Booking authority requires plain JSON');seen.add(value);
 const keys=Reflect.ownKeys(value);assert.ok(keys.every(k=>typeof k==='string'&&(Array.isArray(value)&&k==='length'||Object.getOwnPropertyDescriptor(value,k).enumerable)),'Booking authority hidden fields');
 if(Array.isArray(value))assert.equal(Object.keys(value).length,value.length,'Booking authority sparse/extended array');
 for(const key of Object.keys(value)){assert.ok(!['__proto__','prototype','constructor'].includes(key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'),'Unsafe booking authority field');json(value[key],seen,depth+1);}seen.delete(value);
}
function snapshot(value,{bounded=true}={}){
 json(value);const wire=JSON.stringify(value);let bytes=0;
 if(bounded){for(let i=0;i<wire.length;i++){const c=wire.charCodeAt(i);bytes+=c<128?1:c<2048?2:c>=0xd800&&c<=0xdbff?(i++,4):3;assert.ok(bytes<=MAX_BYTES,'Booking authority size limit');}}
 return JSON.parse(wire);
}
const sections=model=>Object.fromEntries(owned.filter(k=>Object.hasOwn(model.sections,k)).map(k=>[k,clone(model.sections[k])]));
function decode(value){
 exact(value.families,['flights','stays','bookingRecords']);exact(value.sections,owned.filter(k=>Object.hasOwn(value.sections,k)));
 assert.ok(Object.hasOwn(value.sections,'bookings')&&Object.hasOwn(value.sections,'stays'),'Booking authority requires original flight/stay sections');
 const modules=reader.defaultFamilies(),revisions=[];
 for(const name of ['flights','stays','bookingRecords']){const stage=value.families[name];require('./workbook-structure-validation.cjs').validate(name,stage,modules[name]);assert.equal(stage.trip,value.trip,'Booking family trip differs');hash(stage.sourceRevision);revisions.push(stage.sourceRevision);}
 assert.equal(new Set(revisions).size,1,'Booking family capture roots differ');
 const records=value.families.bookingRecords;
 assert.ok(Object.keys(records.bindings.sections).every(k=>['bookings','bookingChecklist'].includes(k)),'Booking authority cannot own planning/deferred');
 for(const name of excluded){assert.deepEqual(records.tables[name],[modules.bookingRecords.headers[name]],'Booking authority cannot carry planning/deferred rows');assert.deepEqual(records.bindings.tables[name],{},'Booking authority cannot carry planning/deferred bindings');}
 const result=modules.bookingRecords.decodeTables(records);
 for(const patch of [...modules.flights.decodeTables(value.families.flights,value.families.flights),...modules.stays.decodeTables(value.families.stays,value.families.stays)]){
  assert.ok(owned.includes(patch.section),'Unexpected booking codec owner');
  if(patch.path.length===0)result[patch.section]=patch.value;
  else{assert.equal(patch.path.length,1,'Unsupported booking codec path');if(result[patch.section]==null)result[patch.section]={};result[patch.section][patch.path[0]]=patch.value;}
 }
 assert.deepEqual(result,value.sections,'Booking codecs do not reconstruct accepted sections');
 require('./website-schema.cjs').sectionKeys(result,value.trip,{source:true});
 assert.equal(digest(result),value.bookingDigest,'Booking private digest differs');
}
function validate(value){
 exact(value,['v','scope',...inputKeys,'digest']);assert.equal(value.v,1);assert.equal(value.scope,'private-booking-authority');
 assert.match(value.trip??'',/^[a-z][a-z0-9-]{0,79}$/);assert.equal(value.mode,'active','Booking authority must be active');revision(value.revision);assert.match(value.version??'',/^[a-f0-9-]{36}$/);
 exact(value.sourceBinding,['workbook','manifestDigest']);assert.match(value.sourceBinding.workbook??'',/^[a-zA-Z0-9_-]{1,160}$/);hash(value.sourceBinding.manifestDigest);
 for(const key of ['bookingDigest','publicDigest','digest'])hash(value[key]);
 const {digest:checksum,...body}=value;assert.equal(digest(body),checksum,'Booking projection digest differs');decode(value);return value;
}
// Input contains only accepted owned data and identity/digest metadata. Source
// workbook/root are the original accepted binding, not a current route proof.
// Public redaction/reference checks require the actual current trip at compose.
function prepare(input){const value=snapshot(input);exact(value,inputKeys);const body={v:1,scope:'private-booking-authority',...value};return validate({...body,digest:digest(body)});}
function verify(input){validate(snapshot(input));return true;}
function withoutOwned(model){const value=clone(model);for(const key of owned)delete value.sections[key];return value;}
function compose(physicalPacket,input,options){
 const packet=snapshot(physicalPacket,{bounded:false}),value=validate(snapshot(input));
 const settings=snapshot(options);exact(settings,['expected','includePublicFlightDetails']);assert.equal(typeof settings.includePublicFlightDetails,'boolean');
 const expected=settings.expected;exact(expected,['trip','workbook','revision','version','bookingDigest','publicDigest','digest']);
 assert.equal(expected.workbook,value.sourceBinding.workbook,'Booking authority workbook differs from trusted route');
 for(const key of ['trip','revision','version','bookingDigest','publicDigest','digest'])assert.deepEqual(value[key],expected[key],'Booking authority differs from expected head');
 assert.equal(packet.manifest.trip,value.trip,'Booking authority trip differs from physical source');
 if(packet.registryAuthority!==undefined)assert.equal(packet.registryAuthority.route.workbook,expected.workbook,'Current D1 source route workbook differs');
 // Intentionally retain the original compiler and its full physical archive
 // validation. An already invalid archive fails closed in this inactive slice.
 const physical=entity.compile(packet);
 const existing=sections(physical.source);assert.deepEqual(Object.keys(existing).sort(),Object.keys(value.sections).sort(),'Unsupported booking section layout: adding/removing sections needs reviewed integration');
 const rows=applyPatches(physical.rows,owned.filter(k=>Object.hasOwn(value.sections,k)).map(section=>({section,path:[],value:value.sections[section]})));
 inventory(rows,value.trip,{includePublicFlightDetails:settings.includePublicFlightDetails});
 const source=importTrip(rows,value.trip),model=clone(source);
 // The compiler already resolved Registry-owned portraits. Preserve that exact
 // display projection; archived source image metadata remains in source/rows.
 model.images=clone(physical.model.images);
 assert.deepEqual(withoutOwned(source),withoutOwned(physical.source),'Booking composition changed nonbooking source');
 assert.deepEqual(withoutOwned(model),withoutOwned(physical.model),'Booking composition changed nonbooking display model');
 assert.deepEqual(sections(source),value.sections,'Effective booking sections differ');
 const publicData=projectExport({trips:{[value.trip]:model}});reader.validatePublic(publicData,{includePublicFlightDetails:settings.includePublicFlightDetails});validatePublicRuntime(JSON.parse(JSON.stringify(publicData.trips[value.trip])),{trip:value.trip,includePublicFlightDetails:settings.includePublicFlightDetails});
 assert.equal(digest(sections(publicData.trips[value.trip])),value.publicDigest,'Accepted booking public digest differs after current-trip validation/redaction');
 assert.deepEqual(withoutOwned(publicData.trips[value.trip]),withoutOwned(physical.public.trips[value.trip]),'Booking composition changed nonbooking public data');
 return {physical:{packet,compiled:physical,packetDigest:digest(packet),manifestDigest:digest(packet.manifest),sourceDigest:physical.sourceDigest},effective:{rows,source,model,public:publicData,sourceDigest:digest({trips:{[value.trip]:source}}),publicDigest:digest(publicData),sharedAssetProjectionChanges:clone(physical.sharedAssetProjectionChanges),legacyRowsRead:false},authority:{trip:value.trip,revision:value.revision,version:value.version,sourceBinding:clone(value.sourceBinding),bookingDigest:value.bookingDigest,publicDigest:value.publicDigest,digest:value.digest}};
}
module.exports={prepare,verify,compose,MAX_BYTES};
