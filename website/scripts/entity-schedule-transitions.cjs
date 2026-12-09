// Downstream source-pin acceptance is based on independent replay, never on the
// current layout authorizing itself or a digest/actor label alone. No I/O.
const assert=require('node:assert/strict'),feed=require('./entity-table-feed.cjs'),tx=require('./entity-structural-transactions.cjs'),{digest}=require('./itinerary-diff.cjs');
function records(values,trip,actors){
 assert.ok(Array.isArray(values)&&values.length<=1000&&Array.isArray(actors)&&actors.length>0&&actors.length<=3&&new Set(actors).size===actors.length,'Reviewed scheduling authority required');actors.forEach(actor=>assert.match(actor,/^[a-f0-9]{64}$/));
 const seen=new Set();return values.map(value=>{
  const record=tx.validRecord(value);assert.ok(!seen.has(record.id),'Duplicate scheduling history');seen.add(record.id);assert.equal(record.trip,trip,'Foreign scheduling history');
  if(record.v===2)assert.ok(actors.includes(record.actor),'Scheduling actor is not authorized');return record;
 });
}
function pin(root,values,trip,actors){
 assert.match(root,/^[a-f0-9]{64}$/);let current=root;const history=records(values,trip,actors).filter(record=>record.v===2&&record.state==='committed');
 // A later independently reviewed root may supersede an older prefix. Retain
 // that history; never reset it or derive a new root from current source.
 let start=history.findIndex(record=>record.transition.beforeManifest===root);
 const checkpoint=history.findLastIndex(record=>record.transition.afterManifest===root);if(checkpoint>=0)start=checkpoint+1;
 if(start<0)return root;
 for(const record of history.slice(start)){
  assert.equal(record.transition.beforeManifest,current,'Disconnected structural layout history');current=record.transition.afterManifest;
 }
 return current;
}
function envelope(state,now){
 feed.validateSourceState(state);const s=state.source;
 assert.ok(s.manifestTable,'Refresh the unchanged source once to retain its trusted layout before structural activation');
 const value={v:2,sourceFormat:feed.format,trip:state.trip,workbook:s.workbook,retrievedAt:new Date(now).toISOString(),manifestDigest:s.manifestDigest,manifestTable:s.manifestTable,tabs:s.tables,registryTrips:s.registryTrips,sharedProfiles:s.sharedProfiles,...(s.linkedFinance===null?{}:{linkedFinance:s.linkedFinance}),...(s.registryAuthority===undefined?{}:{registryAuthority:s.registryAuthority,registryRoute:s.registryRoute}),...(s.scheduling===undefined?{}:{scheduling:s.scheduling})};
 assert.equal(feed.read(value,{publicFlightDetails:state.publicFlightDetails===true}).sourceRevision,state.sourceRevision,'Trusted source reconstruction changed');return value;
}
function accept(first,second,baseline,values,actors,{now=Date.now(),publicFlightDetails=false}={}){
 const history=records(values,baseline.trip,actors),a=feed.read(first,{publicFlightDetails}),b=feed.read(second,{publicFlightDetails});
 for(const value of [a,b]){assert.equal(value.trip,baseline.trip);const age=now-Date.parse(value.retrievedAt);assert.ok(age>=-60000&&age<=15*60*1000,'Source read is stale');}
 assert.ok(Date.parse(b.retrievedAt)>Date.parse(a.retrievedAt),'Independent paired reads required');assert.equal(a.sourceRevision,b.sourceRevision,'Source changed between reads');
 let source=envelope(baseline,now),current=baseline.sourceRevision;
 const committed=history.filter(record=>record.v===2&&record.state==='committed'),start=committed.findIndex(record=>record.transition.beforeSourceRevision===current);
 assert.ok(start>=0,'No unique reviewed scheduling transition for current source');
 // Undo can return to an earlier source revision. Replay the complete ordered
 // suffix from its earliest trusted boundary, including those round trips;
 // neither a graph lookup nor a later equal checkpoint can skip their proofs.
 for(const record of committed.slice(start)){
  assert.equal(record.transition.beforeSourceRevision,current,'Disconnected structural source history');
  const at=Date.parse(record.createdAt);assert.ok(at<=now+60000,'Scheduling history is in the future');
  const prepared=tx.prepare(source,record.request,record.actor,history.slice(0,history.indexOf(record)),{now:at,publicFlightDetails});
  assert.deepEqual({...prepared.record,state:'committed'},record,'Independent scheduling replay differs from journal');
  source=prepared.candidate;current=record.transition.afterSourceRevision;
 }
 assert.equal(current,b.sourceRevision,'No unique reviewed scheduling transition for current source');assert.equal(digest(source.tabs),digest(second.tabs),'Current typed source differs from the replayed schedule');return b;
}
module.exports={records,pin,envelope,accept};
