// Owner intake only. Reuses the reviewed extractor and release validators;
// this module performs no network, D1 or Sheet writes.
const assert=require('node:assert/strict');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {extractManagedContent:extract,overlayManagedContent:overlay}=require('./managed-content.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const pointer=parts=>'/'+parts.map(value=>String(value).replaceAll('~','~0').replaceAll('/','~1')).join('/');
function translations(runtime,bundle){
 return bundle.records.filter(record=>record.family==='translation').map(({target})=>{
  if(target.kind==='path')return pointer([...target.path,target.field]);
  const days=runtime.days.map((day,index)=>({day,index})).filter(({day})=>day.date===target.date);assert.equal(days.length,1,'Managed translation day missing/ambiguous');
  const {day,index}=days[0];if(target.kind==='day')return pointer(['days',index,target.field]);
  assert.equal(target.kind,'day-stop','Unknown managed translation target');
  const stops=day.stops.map((stop,index)=>({stop,index})).filter(({stop})=>stop.id===target.stopId);assert.equal(stops.length,1,'Managed translation stop missing/ambiguous');return pointer(['days',index,'stops',stops[0].index,target.field]);
 });
}
function validatePublicRuntime(runtime,{trip,includePublicFlightDetails=false}={}){
 assert.match(trip??'',/^[a-z][a-z0-9-]{0,79}$/);assert.deepEqual(Object.keys(runtime).sort(),['days','images','schedules','sections']);
 assert.deepEqual(runtime,clone(runtime),'Managed runtime must be a serialized JSON projection');
 const source={trips:{[trip]:runtime}},projected=projectExport(source);assert.deepEqual(projected,source,'Managed runtime must already be the reviewed public projection');checkPrivacy(projected,{includePublicFlightDetails});return runtime;
}
function verifyManagedRuntime(runtime,{trip,source,managed,bundle},{includePublicFlightDetails=false}={}){
 for(const component of [source,managed])assert.ok(component&&Number.isSafeInteger(component.revision)&&component.revision>=0&&component.revision<Number.MAX_SAFE_INTEGER,'Invalid managed component revision');
 validatePublicRuntime(runtime,{trip,includePublicFlightDetails});
 const options={trip,generatedTranslations:translations(runtime,bundle)},prepared=extract(runtime,options);
 assert.equal(prepared.bundle.sourceDigest,source.digest,'Managed reduced source mismatch');assert.equal(prepared.bundle.manifestDigest,managed.digest,'Managed manifest mismatch');assert.deepEqual(prepared.bundle,bundle,'Managed fields/runtime differ');assert.deepEqual(overlay(prepared.source,bundle,{trip}),runtime,'Managed roundtrip differs');return true;
}
// Call only against the reviewed original source capture and retain separately
// from later generated values. A current/first-seen source is not provenance.
function prepareTranslationBaseline(runtime,{trip,generatedTranslations=[],manualTranslations=[],includePublicFlightDetails=false}={}){
 validatePublicRuntime(runtime,{trip,includePublicFlightDetails});
 const prepared=extract(runtime,{trip,generatedTranslations,manualTranslations});
 return {v:1,trip,values:Object.fromEntries(prepared.bundle.records.filter(record=>record.family==='translation').map(record=>[record.id,record.valueDigest]))};
}
function requireTranslationBaseline(value,records,trip){
 const translated=records.filter(record=>record.family==='translation');
 if(!translated.length&&value===undefined)return;
 assert.ok(value&&value.v===1&&value.trip===trip&&Object.keys(value).sort().join()==='trip,v,values'&&value.values&&typeof value.values==='object'&&!Array.isArray(value.values),'Reviewed original translation baseline required');
 assert.deepEqual(Object.keys(value.values).sort(),translated.map(record=>record.id).sort(),'Translation baseline identities differ');
 for(const record of translated){assert.match(value.values[record.id]??'',/^[a-f0-9]{64}$/,'Invalid translation baseline');assert.equal(record.valueDigest,value.values[record.id],'Source Chinese changed; preserve manual override and reconcile provenance');}
}
function prepareManagedPayload(runtime,{trip,current=null,generatedTranslations,manualTranslations,translationBaseline,includePublicFlightDetails=false}={}){
 validatePublicRuntime(runtime,{trip,includePublicFlightDetails});
 for(const list of [generatedTranslations,manualTranslations])if(list!==undefined)assert.ok(Array.isArray(list)&&list.every(item=>typeof item==='string')&&new Set(list).size===list.length,'Invalid translation provenance');
 let model=clone(runtime),options={trip,generatedTranslations:generatedTranslations??[],manualTranslations:manualTranslations??[]};
 if(current){
  assert.equal(current.trip,trip,'Wrong current trip');assert.ok(['prepared','active','paused'].includes(current.mode),'Invalid current ownership');
  const existing=current.payload;verifyManagedRuntime(existing.runtime,{trip,source:existing.source,managed:existing.managed,bundle:existing.bundle},{includePublicFlightDetails});
  // Once managed values exist, source intake may refresh their context but
  // cannot overwrite them with an older Sheet copy. Stable target changes need
  // explicit reviewed reconciliation, rather than silently dropping records.
  const recorded=translations(model,existing.bundle);
  if(generatedTranslations!==undefined)assert.deepEqual(generatedTranslations.slice().sort(),recorded.slice().sort(),'Generated translation provenance changed; reconcile explicitly');
  if(manualTranslations!==undefined)assert.ok(manualTranslations.every(item=>!recorded.includes(item)),'Manual translation override changes managed provenance; reconcile explicitly');
  options={trip,generatedTranslations:recorded};
  const fresh=extract(model,options),ids=records=>records.map(record=>record.id).sort();
  assert.deepEqual(ids(fresh.bundle.records),ids(existing.bundle.records),'Managed target set changed; reconcile explicitly');
  // A historically generated locator does not make later manually edited
  // Chinese disposable. Check source provenance before stripping any field.
  requireTranslationBaseline(translationBaseline,fresh.bundle.records,trip);
  model=overlay(fresh.source,existing.bundle,{trip});validatePublicRuntime(model,{trip,includePublicFlightDetails});
 }
 const prepared=extract(model,options),previous=current?.payload;
 const sourceRevision=previous?previous.source.revision+(previous.source.digest!==prepared.bundle.sourceDigest?1:0):0;
 const managedRevision=previous?previous.managed.revision+(previous.managed.digest!==prepared.bundle.manifestDigest?1:0):0;
 assert.ok([sourceRevision,managedRevision].every(value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER),'Managed revision overflow');
 const payload={v:1,trip,source:{revision:sourceRevision,digest:prepared.bundle.sourceDigest},managed:{revision:managedRevision,digest:prepared.bundle.manifestDigest},bundle:prepared.bundle,runtime:model};
 verifyManagedRuntime(model,{trip,source:payload.source,managed:payload.managed,bundle:payload.bundle},{includePublicFlightDetails});return payload;
}
module.exports={validatePublicRuntime,verifyManagedRuntime,prepareManagedPayload,prepareTranslationBaseline};
