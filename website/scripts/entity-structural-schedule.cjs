// Prepare a complete, source-preserving compact scheduling revision. This is a
// pure planner, not an authenticated Google writer or an approval issuer. Rich
// layouts unsupported by the flexible engine fail; no records are flattened.
const assert=require('node:assert/strict');
const feed=require('./entity-table-feed.cjs'),reader=require('./workbook-normalized-reader.cjs'),compact=require('./workbook-compact.cjs');
const flexible=require('./schedule-flex.cjs'),transactions=require('./schedule-transactions.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function load(envelope,{now=Date.now(),publicFlightDetails=false,storedAssetPaths}={}){
 const reusable=envelope.registryAuthority===undefined&&envelope.bookingAuthority===undefined?feed.readCompiled(envelope,{publicFlightDetails,storedAssetPaths}):null;
 const current=reusable?reusable.current:feed.read(envelope,{publicFlightDetails,storedAssetPaths}),manifest=reader.readManifest(envelope.manifestTable);
 assert.ok(manifest.physical,'Structural scheduling requires an explicit compact layout');
 const source=reusable?reusable.compilation:reader.compile(manifest,envelope.tabs,{sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance,storedAssetPaths});
 const adapter=flexible.factory(envelope.trip,publicFlightDetails,now,{storedAssetPaths});
 return {current,manifest,source,adapter};
}
function description(value){
 const model=value.adapter.describe(value.source.rows);
 return {...model,sourceRevision:value.current.sourceRevision,publicRevision:value.current.revision,sourceFormat:feed.format,mode:'compact_structural_candidate',writesEnabled:false};
}
function describe(envelope,options){return description(load(envelope,options));}
// Describe and validate an unchanged skip/restore using the same privately
// compiled physical rows. No caller compilation, cache or approval is accepted.
function describeWithNoopValidation(envelope,operation,options){
 assert.ok(operation&&Object.keys(operation).sort().join()==='id,kind'&&typeof operation.id==='string'&&['skip','restore'].includes(operation.kind),'Invalid skip/restore operation');
 const value=load(envelope,options),model=description(value),stop=model.plan.find(stop=>stop.id===operation.id);
 assert.ok(stop,'Unknown scheduling identity');assert.ok(!stop.unscheduled,'Same-slot restore requires a retained timed slot');
 if(stop.skipped===(operation.kind==='skip'))value.adapter.prepare(value.source.rows,[operation]);
 return model;
}
function choices(envelope,id,minutes,options){
 assert.equal(options?.storedAssetPaths,undefined,'Portable time-choice planning requires separate reviewed support');
 const value=load(envelope,options);
 const result=require('./schedule-flex-choices.cjs').choices(value.source.rows,envelope.trip,id,minutes,options);
 return {...result,sourceRevision:value.current.sourceRevision};
}
function ownedPlan(plan){
 const value=clone(plan),freeze=item=>{if(item&&typeof item==='object'){Object.values(item).forEach(freeze);Object.freeze(item);}return item;};
 return freeze(value);
}
function planInternal(envelope,request,options,includePlans){
 assert.ok(request&&Object.keys(request).sort().join()==='before,operations,v'&&request.v===1,'Invalid structural scheduling request');
 const value=load(envelope,options);assert.equal(request.before,value.current.sourceRevision,'Source changed; reload before planning');
 const proposed=value.adapter.prepare(value.source.rows,request.operations),nextRows=transactions.patch(value.source.rows,proposed.writes);
 value.adapter.validate(value.source.rows,nextRows);
 // Rebuild every owned family so day membership and all nested guide/photo/
 // route bindings follow their original stable source identities together.
 // Nothing is decoded using the old manifest after its structure changes.
 const families=reader.defaultFamilies(),stages={};
 for(const name of Object.keys(value.manifest.families))stages[name]=families[name].prepare(nextRows,envelope.trip,{storedAssetPaths:options?.storedAssetPaths});
 const prepared=reader.prepare(nextRows,envelope.trip,stages,{storedAssetPaths:options?.storedAssetPaths});
 // The decoder appends Registry-only portraits so normal source validation can
 // resolve participant references. They are display dependencies, not newly
 // trip-owned Media rows. Keep those derived tail rows out of the rebuilt pin.
 const projected=nextRows.slice(value.manifest.layout.length);
 if(projected.length){
  assert.ok(projected.every(row=>row[24]&&!Object.hasOwn(value.manifest.media,row[24])),'Unexpected structural source growth');
  const ids=new Set(projected.map(row=>row[24]));
  const removed=prepared.manifest.layout.splice(value.manifest.layout.length),leaves=[];
  const visit=item=>{if(!item||typeof item!=='object')return;if(Object.hasOwn(item,'$unresolvedSourceLeaf'))leaves.push(item.$unresolvedSourceLeaf);else Object.values(item).forEach(visit);};removed.forEach(visit);
  assert.deepEqual(leaves.slice().sort((a,b)=>a-b),Array.from({length:leaves.length},(_,i)=>prepared.manifest.leafCount-leaves.length+i+1),'Projected profile media must remain a derived source tail');
  prepared.manifest.leafCount-=leaves.length;
  for(const id of ids)delete prepared.manifest.media[id];
 }
 // Participation state and the evaluated finance source are independent of
 // dated itinerary positions; their preparer defaults cannot replace live data.
 prepared.tables.Participants=clone(envelope.tabs.Participants);
 prepared.tables.Media=clone(envelope.tabs.Media);
 prepared.manifest.finance=clone(value.manifest.finance);
 // The Google entity transport uses FORMATTED_VALUE. Keep that representation
 // for an all-text live envelope so the post-commit revision matches read-back,
 // rather than silently substituting the preparer's numeric cell types.
 if(Object.values(envelope.tabs).every(table=>table.every(row=>row.every(cell=>typeof cell==='string'))))prepared.tables=Object.fromEntries(Object.entries(prepared.tables).map(([name,table])=>[name,table.map(row=>row.map(String))]));
 const packed=compact.pack(prepared.tables,value.manifest.physical.groups);
 const manifest={...prepared.manifest,physical:packed.physical};
 const candidate={...clone(envelope),manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables};
 // Validate the newly rebuilt candidate independently of the prior load, then
 // reuse only that same synchronous physical compilation for reconstruction.
 // Projected authorities keep the established separate physical read path.
 const reusable=candidate.registryAuthority===undefined&&candidate.bookingAuthority===undefined?feed.readCompiled(candidate,options):null;
 const after=reusable?reusable.current:feed.read(candidate,options),rebuilt=reusable?reusable.compilation:reader.compile(manifest,candidate.tabs,{sharedProfiles:candidate.sharedProfiles,linkedFinance:candidate.linkedFinance,storedAssetPaths:options?.storedAssetPaths});
 const expected=require('./import-website-data.cjs').importTrip(nextRows,envelope.trip,{storedAssetPaths:options?.storedAssetPaths});
 assert.deepEqual(rebuilt.source,expected,'Structural projection lost prepared source content');
 for(const key of ['registryTrips','sharedProfiles','linkedFinance','workbook','trip'])assert.deepEqual(candidate[key],envelope[key],'Scheduling changed a protected dependency');
 for(const key of ['bookings','finances','stays','bookingChecklist','quiz'])assert.deepEqual(rebuilt.source.sections[key],value.source.source.sections[key],'Scheduling changed protected trip content');
 assert.deepEqual(rebuilt.source.sections.overview,value.source.source.sections.overview,'Scheduling changed the overview');
 assert.deepEqual(rebuilt.source.images,value.source.source.images,'Scheduling changed media');
 // The adapter above proves optional walking membership by stable stop ID.
 // Its numeric source-order aliases may move without changing that membership.
 // Use the same narrow comparison projection; all estimate amounts, advice and
 // other source content remain covered by the adapter and full reconstruction.
 const comparison=compareItineraries(flexible.preservationSource({source:value.current.source.tripSource}),flexible.preservationSource({source:after.source.tripSource}));enforcePreservation(comparison);
 const changedTables=Object.keys(prepared.tables).filter(name=>digest(prepared.tables[name])!==digest(envelope.tabs[name]));
 const planned={v:1,trip:envelope.trip,mode:'compact_structural_candidate',writesEnabled:false,candidate,physical:packed.sheets,
  transition:{beforeSourceRevision:value.current.sourceRevision,afterSourceRevision:after.sourceRevision,beforeManifest:envelope.manifestDigest,afterManifest:candidate.manifestDigest,beforeDigest:digest(value.current.source.tripSource),afterDigest:digest(after.source.tripSource)},
  changedTables,comparison,requirements:['Authenticated coordinated structural writer and exact source/layout history','Reviewed feed/result-reader source-pin transition','Fresh physical/formula checks, atomic commit, read-back and Undo','Verified real source constraints and Google/browser activation']};
 // Only this invocation's validated physical compilations supply inverse-plan
 // evidence. Keep caller models/proofs out, and return no compiler/row aliases.
 return includePlans?{planned,beforePlan:ownedPlan(value.adapter.describe(value.source.rows).plan),afterPlan:ownedPlan(value.adapter.describe(rebuilt.rows).plan)}:planned;
}
function plan(envelope,request,options){return planInternal(envelope,request,options,false);}
function planWithPlans(envelope,request,options){return planInternal(envelope,request,options,true);}
function verify(before,request,candidate,options){
 // A caller-supplied candidate, digest or approval flag cannot establish its
 // own validity. Recompute from the independently trusted exact prior source.
 const expected=plan(before,request,options),actual=feed.read(candidate,options);
 assert.equal(actual.sourceRevision,expected.transition.afterSourceRevision,'Structural candidate differs from the validated operations');
 assert.equal(candidate.manifestDigest,expected.transition.afterManifest,'Structural candidate layout changed');
 return {trip:expected.trip,transition:expected.transition,changedTables:expected.changedTables};
}
module.exports={describe,describeWithNoopValidation,choices,plan,planWithPlans,verify};
