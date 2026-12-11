// Pure native-source skip/same-slot restore proposal. No authentication,
// network, writes or activation: a caller supplies independently trusted source
// and capability context, then use its existing atomic owner commit boundary.
// An explicitly supplied immutable storedAssetPaths capability replaces local
// asset existence reads; absence retains the existing Node/filesystem behavior.
'use strict';
const assert=require('node:assert/strict');
const entity=require('./entity-sheet-source.cjs'),reader=require('./workbook-normalized-reader.cjs');
const planner=require('./entity-structural-schedule.cjs');
const tx=require('./entity-structural-transactions.cjs'),authority=require('./entity-schedule-authority.cjs');
const {digest}=require('./itinerary-diff.cjs');
const clone=structuredClone;
function exact(value,keys){
 assert.ok(value&&Object.getPrototypeOf(value)===Object.prototype,'Expected plain scheduling command');
 assert.deepEqual(Reflect.ownKeys(value).sort(),keys.slice().sort(),'Unexpected scheduling command fields');
 for(const key of keys)assert.ok(Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'),'Scheduling command accessors forbidden');
}
function command(value){
 exact(value,['v','trip','attempt','before','operation']);assert.equal(value.v,1);
 assert.match(value.trip??'',/^[a-z][a-z0-9-]{0,79}$/);assert.match(value.attempt??'',/^[A-Za-z0-9-]{16,80}$/);
 assert.match(value.before??'',/^[a-f0-9]{64}$/);exact(value.operation,['id','kind']);
 assert.match(value.operation.id??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(['skip','restore'].includes(value.operation.kind),'Only skip or same-slot restore supported');
 return clone(value);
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
 const envelope=physicalEnvelope(packet,context),model=planner.describe(envelope,options),stop=model.plan.find(stop=>stop.id===r.operation.id);
 assert.ok(stop,'Unknown scheduling identity');assert.ok(!stop.unscheduled,'Same-slot restore requires a retained timed slot');
 // Even a no-op must pass the existing constraint engine, including fixed,
 // meal and transport protections. A no-op adds no journal or source revision.
 const wanted=r.operation.kind==='skip';
 if(stop.skipped===wanted){
  require('./schedule-flex.cjs').factory(r.trip,options.publicFlightDetails,context.now,{storedAssetPaths:options.storedAssetPaths}).prepare(reader.compile(packet.manifest,packet.tables,{sharedProfiles:packet.sharedProfiles,linkedFinance:packet.linkedFinance,storedAssetPaths:options.storedAssetPaths}).rows,[r.operation]);
  return finish({v:1,trip:r.trip,status:'unchanged',writesEnabled:false,before,after:before,packet,record:null});
 }
 const nativeRequest={v:1,trip:r.trip,attempt:r.attempt,before:model.sourceRevision,action:{kind:'apply',operations:[r.operation]}};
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
 assert.deepEqual(slotsById(afterModel),slotsById(model.plan.map(item=>item.id===stop.id?{...item,skipped:wanted}:item)),'Skip/restore changed a retained slot');
 const compiled=entity.compile(next,{includePublicFlightDetails:options.publicFlightDetails,storedAssetPaths:options.storedAssetPaths});
 for(const key of ['registryAuthority','bookingAuthority','bookingWorkbook','sharedProfiles','linkedFinance'])assert.deepEqual(next[key],packet[key],'Protected native authority changed');
 for(const key of ['bookings','finances','stays','bookingChecklist','quiz'])assert.deepEqual(compiled.source.sections[key],original.source.sections[key],'Protected effective content changed');
 assert.deepEqual(compiled.source.images,original.source.images,'Native media changed');
 return finish({v:1,trip:r.trip,status:'proposed',writesEnabled:false,before,after:digest(next),packet:next,record},compiled);
}
function prepare(input,request,context){return prepareInternal(input,request,context,false);}
function prepareWithPublicProjection(input,request,context){return prepareInternal(input,request,context,true);}
module.exports={prepare,prepareWithPublicProjection};
