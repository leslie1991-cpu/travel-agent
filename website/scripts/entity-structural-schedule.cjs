// Prepare a complete, source-preserving compact scheduling revision. This is a
// pure planner, not an authenticated Google writer or an approval issuer. Rich
// layouts unsupported by the flexible engine fail; no records are flattened.
const assert=require('node:assert/strict');
const feed=require('./entity-table-feed.cjs'),reader=require('./workbook-normalized-reader.cjs'),compact=require('./workbook-compact.cjs');
const flexible=require('./schedule-flex.cjs'),transactions=require('./schedule-transactions.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function load(envelope,{now=Date.now(),publicFlightDetails=false}={}){
 const current=feed.read(envelope,{publicFlightDetails}),manifest=reader.readManifest(envelope.manifestTable);
 assert.ok(manifest.physical,'Structural scheduling requires an explicit compact layout');
 const source=reader.compile(manifest,envelope.tabs,{sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance});
 const adapter=flexible.factory(envelope.trip,publicFlightDetails,now);
 return {current,manifest,source,adapter};
}
function describe(envelope,options){
 const value=load(envelope,options),model=value.adapter.describe(value.source.rows);
 return {...model,sourceRevision:value.current.sourceRevision,sourceFormat:feed.format,mode:'compact_structural_candidate',writesEnabled:false};
}
function choices(envelope,id,minutes,options){
 const value=load(envelope,options);
 const result=require('./schedule-flex-choices.cjs').choices(value.source.rows,envelope.trip,id,minutes,options);
 return {...result,sourceRevision:value.current.sourceRevision};
}
function plan(envelope,request,options){
 assert.ok(request&&Object.keys(request).sort().join()==='before,operations,v'&&request.v===1,'Invalid structural scheduling request');
 const value=load(envelope,options);assert.equal(request.before,value.current.sourceRevision,'Source changed; reload before planning');
 const proposed=value.adapter.prepare(value.source.rows,request.operations),nextRows=transactions.patch(value.source.rows,proposed.writes);
 value.adapter.validate(value.source.rows,nextRows);
 // Rebuild every owned family so day membership and all nested guide/photo/
 // route bindings follow their original stable source identities together.
 // Nothing is decoded using the old manifest after its structure changes.
 const families=reader.defaultFamilies(),stages={};
 for(const name of Object.keys(value.manifest.families))stages[name]=families[name].prepare(nextRows,envelope.trip);
 const prepared=reader.prepare(nextRows,envelope.trip,stages);
 // The Google entity transport uses FORMATTED_VALUE. Keep that representation
 // for an all-text live envelope so the post-commit revision matches read-back,
 // rather than silently substituting the preparer's numeric cell types.
 if(Object.values(envelope.tabs).every(table=>table.every(row=>row.every(cell=>typeof cell==='string'))))prepared.tables=Object.fromEntries(Object.entries(prepared.tables).map(([name,table])=>[name,table.map(row=>row.map(String))]));
 const packed=compact.pack(prepared.tables,value.manifest.physical.groups);
 const manifest={...prepared.manifest,physical:packed.physical};
 const candidate={...clone(envelope),manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables};
 const after=feed.read(candidate,options),rebuilt=reader.compile(manifest,candidate.tabs,{sharedProfiles:candidate.sharedProfiles,linkedFinance:candidate.linkedFinance});
 const expected=require('./import-website-data.cjs').importTrip(nextRows,envelope.trip);
 assert.deepEqual(rebuilt.source,expected,'Structural projection lost prepared source content');
 for(const key of ['registryTrips','sharedProfiles','linkedFinance','workbook','trip'])assert.deepEqual(candidate[key],envelope[key],'Scheduling changed a protected dependency');
 for(const key of ['bookings','finances','stays','bookingChecklist','quiz'])assert.deepEqual(rebuilt.source.sections[key],value.source.source.sections[key],'Scheduling changed protected trip content');
 assert.deepEqual(rebuilt.source.sections.overview,value.source.source.sections.overview,'Scheduling changed the overview');
 assert.deepEqual(rebuilt.source.images,value.source.source.images,'Scheduling changed media');
 const comparison=compareItineraries(value.current.source.tripSource,after.source.tripSource);enforcePreservation(comparison);
 const changedTables=Object.keys(prepared.tables).filter(name=>digest(prepared.tables[name])!==digest(envelope.tabs[name]));
 return {v:1,trip:envelope.trip,mode:'compact_structural_candidate',writesEnabled:false,candidate,physical:packed.sheets,
  transition:{beforeSourceRevision:value.current.sourceRevision,afterSourceRevision:after.sourceRevision,beforeManifest:envelope.manifestDigest,afterManifest:candidate.manifestDigest,beforeDigest:digest(value.current.source.tripSource),afterDigest:digest(after.source.tripSource)},
  changedTables,comparison,requirements:['Authenticated coordinated structural writer and exact source/layout history','Reviewed feed/result-reader source-pin transition','Fresh physical/formula checks, atomic commit, read-back and Undo','Verified real source constraints and Google/browser activation']};
}
function verify(before,request,candidate,options){
 // A caller-supplied candidate, digest or approval flag cannot establish its
 // own validity. Recompute from the independently trusted exact prior source.
 const expected=plan(before,request,options),actual=feed.read(candidate,options);
 assert.equal(actual.sourceRevision,expected.transition.afterSourceRevision,'Structural candidate differs from the validated operations');
 assert.equal(candidate.manifestDigest,expected.transition.afterManifest,'Structural candidate layout changed');
 return {trip:expected.trip,transition:expected.transition,changedTables:expected.changedTables};
}
module.exports={describe,choices,plan,verify};
