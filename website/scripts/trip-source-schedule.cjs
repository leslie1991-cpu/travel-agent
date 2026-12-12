// Pure native-source skip/same-slot restore and typed same-day time proposals.
// v1 retains its skip/restore contract. v2 accepts only time-batch or a retained
// server-history Undo identity; neither version accepts a caller inverse.
// No authentication,
// network, writes or activation: a caller supplies independently trusted source
// and capability context, then use its existing atomic owner commit boundary.
// An explicitly supplied immutable storedAssetPaths capability replaces local
// asset existence reads; absence retains the existing Node/filesystem behavior.
'use strict';
const assert=require('node:assert/strict');
const entity=require('./entity-sheet-source.cjs'),reader=require('./workbook-normalized-reader.cjs');
const planner=require('./entity-structural-schedule.cjs'),flexible=require('./schedule-flex.cjs'),feed=require('./entity-table-feed.cjs');
const tx=require('./entity-structural-transactions.cjs'),authority=require('./entity-schedule-authority.cjs');
const {digest}=require('./itinerary-diff.cjs');
const clone=structuredClone;
function exact(value,keys){
 assert.ok(value&&Object.getPrototypeOf(value)===Object.prototype,'Expected plain scheduling command');
 assert.deepEqual(Reflect.ownKeys(value).sort(),keys.slice().sort(),'Unexpected scheduling command fields');
 for(const key of keys)assert.ok(Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'),'Scheduling command accessors forbidden');
}
function command(value){
 if(Object.getOwnPropertyDescriptor(value??{},'v')?.value===2){
  exact(value,['v','trip','attempt','before','action']);
  assert.match(value.trip??'',/^[a-z][a-z0-9-]{0,79}$/);assert.match(value.attempt??'',/^[A-Za-z0-9-]{16,80}$/);assert.match(value.before??'',/^[a-f0-9]{64}$/);
  const kind=Object.getOwnPropertyDescriptor(value.action??{},'kind')?.value;
  if(kind==='undo'){exact(value.action,['kind','transaction']);assert.match(value.action.transaction??'',/^[A-Za-z0-9-]{16,80}$/);}
  else{
   exact(value.action,['kind','operations']);assert.equal(kind,'time-batch','Only typed same-day time batches or Undo supported');
   const operations=value.action.operations;
   assert.ok(Array.isArray(operations)&&Object.getPrototypeOf(operations)===Array.prototype&&operations.length>0&&operations.length<=100,'Expected bounded time batch');
   assert.equal(Reflect.ownKeys(operations).length,operations.length+1,'Unexpected time batch fields');
   const ids=new Set();
   for(let index=0;index<operations.length;index++){
    const descriptor=Object.getOwnPropertyDescriptor(operations,String(index));assert.ok(descriptor&&Object.hasOwn(descriptor,'value'),'Time batch accessors or holes forbidden');
    const item=descriptor.value;exact(item,['id','kind','date','start','minutes']);assert.equal(item.kind,'time','Only time operations supported');
    assert.match(item.id??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(!ids.has(item.id),'Duplicate time identity');ids.add(item.id);
    assert.match(item.date??'',/^\d{4}-\d\d-\d\d$/);assert.equal(new Date(item.date).toISOString().slice(0,10),item.date,'Invalid time date');
    assert.match(item.start??'',/^(?:[01]\d|2[0-3]):[0-5]\d$/);assert.ok(Number.isSafeInteger(item.minutes)&&item.minutes>0&&item.minutes<1440,'Invalid time duration');
   }
  }
  return clone(value);
 }
 exact(value,['v','trip','attempt','before','operation']);assert.equal(value.v,1);
 assert.match(value.trip??'',/^[a-z][a-z0-9-]{0,79}$/);assert.match(value.attempt??'',/^[A-Za-z0-9-]{16,80}$/);
 assert.match(value.before??'',/^[a-f0-9]{64}$/);exact(value.operation,['id','kind']);
 assert.match(value.operation.id??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(['skip','restore'].includes(value.operation.kind),'Only skip or same-slot restore supported');
 return clone(value);
}
function sameDayOperations(request,journal,model){
 let operations=request.action.operations;
 if(request.action.kind==='undo'){
  const original=journal.records.find(record=>record.v===2&&record.id===request.action.transaction&&record.trip===request.trip&&record.state==='committed');
  assert.ok(original&&original.request.action.kind==='apply'&&!original.undoOf,'Committed time-batch Undo unavailable');
  assert.ok(original.operations.every(item=>item.kind==='time')&&original.inverse.every(item=>item.kind==='time'),'Only retained time-batch Undo supported');
  // The existing transaction engine validates this retained record and its
  // affected-table guards, then derives the inverse again from server history.
  operations=original.inverse;
 }
 assert.equal(new Set(operations.map(item=>item.date)).size,1,'Time batch must stay on one retained day');
 for(const item of operations){
  const stop=model.plan.find(stop=>stop.id===item.id),rule=model.stops.find(stop=>stop.id===item.id);
  assert.ok(stop&&rule,'Unknown scheduling identity');
  assert.ok(rule.canEdit&&!stop.skipped&&!stop.unscheduled,'Time batch requires an active editable timed stop');
  assert.equal(item.date,stop.date,'Time batch cannot change retained dates');
 }
 return operations;
}
function physicalEnvelope(packet,context){
 // Journal and effective authority overlays are deliberately NOT planner
 // inputs: the legacy planner cannot append history itself. Validate the full
 // native packet first, plan its retained physical tables, then reattach and
 // validate all exact native authorities. Never replace the original root.
 return {v:2,sourceFormat:packet.sourceFormat,trip:packet.manifest.trip,workbook:context.workbook,
  retrievedAt:new Date(context.now).toISOString(),manifestDigest:digest(packet.manifest),
  manifestTable:reader.manifestTable(packet.manifest),tabs:clone(packet.tables),
  registryTrips:clone(context.registryTrips),sharedProfiles:clone(packet.sharedProfiles),linkedFinance:clone(packet.linkedFinance)};
}
function prepareInternal(input,request,context,includeProjections){
 const r=command(request),packet=clone(input),before=digest(packet);
 assert.equal(r.trip,packet.manifest.trip,'Wrong native scheduling trip');assert.equal(r.before,before,'Native source changed; reload before saving');
 assert.ok(Number.isFinite(context?.now),'Trusted scheduling time required');
 assert.match(context.actor??'',/^[a-f0-9]{64}$/);assert.ok(Array.isArray(context.allowedActors)&&context.allowedActors.includes(context.actor),'Trusted scheduling capability required');
 const options={now:context.now,publicFlightDetails:context.publicFlightDetails===true,storedAssetPaths:context.storedAssetPaths};
 const original=entity.compile(packet,{includePublicFlightDetails:options.publicFlightDetails,storedAssetPaths:options.storedAssetPaths});
 // Reuse only compilations owned by this synchronous preparation. Callers
 // cannot supply a compiled model or cache. Wire projections are fresh copies.
 const finish=(proposal,afterCompilation=original)=>includeProjections?{proposal,beforePublic:JSON.parse(JSON.stringify(original.public.trips[r.trip])),afterPublic:JSON.parse(JSON.stringify(afterCompilation.public.trips[r.trip]))}:proposal;
 const journal=packet.scheduling??{rootManifest:digest(packet.manifest),records:[],actors:clone(context.allowedActors)};
 authority.validate(journal,packet.manifest);
 assert.ok(journal.actors.includes(context.actor),'Actor not authorized by retained scheduling history');
 assert.ok(!journal.records.some(record=>record.state==='prepared'),'Recover pending scheduling transaction first');
 assert.ok(!journal.records.some(record=>record.id===r.attempt),'Scheduling attempt already exists; reconcile its owner receipt');
 const envelope=physicalEnvelope(packet,context);
 // Reuse only this invocation's full, freshly validated physical compilation.
 // Projected authorities retain the independent physical-envelope reader: an
 // effective booking/Registry projection must never become planner input.
 const unprojected=packet.registryAuthority===undefined&&packet.bookingAuthority===undefined;
 const describeOwned=compilation=>flexible.factory(r.trip,options.publicFlightDetails,options.now,{storedAssetPaths:options.storedAssetPaths}).describe(compilation.rows);
 const model=r.v===1?planner.describeWithNoopValidation(envelope,r.operation,options):unprojected?describeOwned(original):planner.describe(envelope,options);
 const stop=r.v===1?model.plan.find(stop=>stop.id===r.operation.id):null;
 const timeOperations=r.v===2?sameDayOperations(r,journal,model):null;
 if(r.v===1){assert.ok(stop,'Unknown scheduling identity');assert.ok(!stop.unscheduled,'Same-slot restore requires a retained timed slot');}
 // Even a no-op must pass the existing constraint engine, including fixed,
 // meal and transport protections. A no-op adds no journal or source revision.
 const wanted=r.v===1&&r.operation.kind==='skip';
 if(r.v===1&&stop.skipped===wanted){
  return finish({v:1,trip:r.trip,status:'unchanged',writesEnabled:false,before,after:before,packet,record:null});
 }
 const action=r.v===1?{kind:'apply',operations:[r.operation]}:r.action.kind==='undo'?r.action:{kind:'apply',operations:r.action.operations};
 const nativeRequest={v:1,trip:r.trip,attempt:r.attempt,before:r.v===2&&unprojected?feed.physicalSourceRevision(envelope,original.source):model.sourceRevision,action};
 const proposed=tx.prepare(envelope,nativeRequest,context.actor,journal.records,options);
 const record={...proposed.record,state:'committed'};
 // This state is prospective evidence only. No commit has happened. The native
 // source store must atomically save this proposed source+journal together.
 const next={...packet,manifest:reader.readManifest(proposed.candidate.manifestTable),tables:proposed.candidate.tabs};
 next.scheduling=authority.packet(journal.rootManifest,next.manifest,[...clone(journal.records),record],r.trip,clone(journal.actors));
 const afterModel=proposed.afterPlan;
 // Planning mode places skipped references after active cards. Presentation
 // order may change, but every unique identity and its retained slot must not.
 const slotsById=items=>{
  assert.equal(new Set(items.map(item=>item.id)).size,items.length,'Duplicate retained scheduling identity');
  return items.slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 };
 const compiled=entity.compile(next,{includePublicFlightDetails:options.publicFlightDetails,storedAssetPaths:options.storedAssetPaths});
 let preview;
 if(r.v===1)assert.deepEqual(slotsById(afterModel),slotsById(model.plan.map(item=>item.id===stop.id?{...item,skipped:wanted}:item)),'Skip/restore changed a retained slot');
 else{
  assert.deepEqual(proposed.record.operations,timeOperations,'Time batch differs from validated operations');
  const expected=model.plan.map(item=>{const operation=timeOperations.find(operation=>operation.id===item.id);return operation?{...item,start:operation.start,minutes:operation.minutes}:item;});
  assert.deepEqual(slotsById(afterModel),slotsById(expected),'Time batch changed another retained slot or state');
  // Independently recompute the canonical whole-source candidate. A matching
  // plan alone cannot authorize changed prose, routes, source or public content.
  planner.verify(envelope,proposed.planning,proposed.candidate,options);
  const afterDescription=unprojected?describeOwned(compiled):planner.describe(proposed.candidate,options);
  assert.deepEqual(slotsById(afterDescription.plan),slotsById(expected),'Time candidate differs from exact permitted delta');
  preview={evidenceMode:afterDescription.evidenceMode,warnings:clone(afterDescription.warnings)};
 }
 for(const key of ['registryAuthority','bookingAuthority','bookingWorkbook','sharedProfiles','linkedFinance'])assert.deepEqual(next[key],packet[key],'Protected native authority changed');
 for(const key of ['bookings','finances','stays','bookingChecklist','quiz'])assert.deepEqual(compiled.source.sections[key],original.source.sections[key],'Protected effective content changed');
 assert.deepEqual(compiled.source.images,original.source.images,'Native media changed');
 assert.deepEqual(next.scheduling.records.slice(0,-1),journal.records,'Retained native history changed');
 return finish({v:r.v,trip:r.trip,status:'proposed',writesEnabled:false,before,after:digest(next),packet:next,record,...(preview?{preview}:{})},compiled);
}
function prepare(input,request,context){return prepareInternal(input,request,context,false);}
function prepareWithPublicProjection(input,request,context){return prepareInternal(input,request,context,true);}
module.exports={prepare,prepareWithPublicProjection};
