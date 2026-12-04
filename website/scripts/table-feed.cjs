// New-table source adapter. No HTTP, Google writes or deployment in this module.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const contract=require('./trip-template-contract.cjs');
const {compile}=require('./compile-trip-workbook.cjs');
const {response:feedResponse}=require('./trip-feed.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
function read(envelope,{publicFlightDetails=false}={}){
 assert.ok(envelope&&Object.keys(envelope).every(k=>['v','trip','retrievedAt','tabs','sharedProfiles'].includes(k)),'Unknown source envelope fields');
 assert.equal(envelope.v,1);assert.match(envelope.trip??'',/^[a-z][a-z0-9-]{0,79}$/);
 assert.match(envelope.retrievedAt??'',/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/);
 assert.ok(Number.isFinite(Date.parse(envelope.retrievedAt)),'Invalid source read time');
 const input=contract.inspect(envelope.tabs,{sharedProfiles:envelope.sharedProfiles});
 assert.equal(input.base['Trip setup'].find(row=>row[0]==='Source format')?.[1],contract.version,'Unsupported table source version');
 const compiled=compile(input.base,{retrievedAt:envelope.retrievedAt,coordinates:input.coordinates,origins:input.origins,backupOptions:input.backupOptions,lunchChoices:input.lunchChoices,foodShortlist:input.foodShortlist,flightServices:input.flightServices});
 compiled.report.profileSource=input.profileSource;
 if(input.profileSource==='registry')compiled.report.limitations[0]='Registry profile join active for the dummy; production readers and human Sheet roster views remain separate';
 const trip=compiled.data.trips.demo;
 checkPrivacy({trips:{[envelope.trip]:trip}},{includePublicFlightDetails:publicFlightDetails===true});
 const profiles=Object.fromEntries((envelope.sharedProfiles?.Users??[]).slice(1).filter(row=>input.members?.some(m=>m.user===row[0])).map(row=>[row[0],row]));
 const media=Object.fromEntries((envelope.sharedProfiles?.['Profile media']??[]).slice(1).filter(row=>Object.values(profiles).some(p=>p[3]===row[0])).map(row=>[row[0],row]));
 const source={version:contract.version,tables:input.source,profiles,profileMedia:media};
 return {trip:envelope.trip,source,data:trip,revision:digest(trip),sourceRevision:digest(source),retrievedAt:envelope.retrievedAt,publicFlightDetails:publicFlightDetails===true,report:compiled.report};
}
function fresh(value,now){const age=now-Date.parse(value);assert.ok(age>=-60000&&age<=15*60*1000,'Source read is stale');}
function preserve(before,after){
 assert.equal(before.version,after.version,'Source version changed; reviewed migration required');
 for(const [name,rows]of Object.entries(before.tables)){
  assert.ok(after.tables[name],'Missing authoritative table: '+name);
  assert.deepEqual(after.tables[name][0],rows[0],'Source columns changed');
  const key=row=>contract.identity(name,row);
  const next=new Map(after.tables[name].slice(1).map(row=>[key(row),row]));
  for(const row of rows.slice(1)){
   const kept=next.get(key(row));assert.ok(kept,'Source record removed: '+name);
   if(name==='Plan origins')assert.deepEqual(kept,row,'Original-day history changed');
   row.forEach((value,c)=>assert.ok(value===''||value==null||kept[c]!==''&&kept[c]!=null,'Source field cleared: '+name+' column '+(c+1)));
  }
 }
 for(const field of ['profiles','profileMedia'])for(const key of Object.keys(before[field]))assert.ok(after[field][key],'Referenced shared profile removed');
}
function prepare(first,second,baseline,{now=Date.now(),publicFlightDetails=false}={}){
 const a=read(first,{publicFlightDetails}),b=read(second,{publicFlightDetails});fresh(a.retrievedAt,now);fresh(b.retrievedAt,now);
 assert.equal(a.trip,b.trip,'Mismatched source trip');assert.ok(Date.parse(b.retrievedAt)>Date.parse(a.retrievedAt),'Second read must be later and independent');
 assert.equal(a.sourceRevision,b.sourceRevision,'Source changed between reads');assert.equal(a.revision,b.revision,'Derived output changed between reads');
 assert.ok(baseline?.source&&baseline.trip===b.trip,'Reviewed full-table baseline required');
 preserve(baseline.source,b.source);
 return b;
}
function state(candidate,previous,now=new Date().toISOString()){
 assert.ok(!previous||previous.trip===candidate.trip,'Wrong feed state');
 return {v:1,trip:candidate.trip,source:candidate.source,data:candidate.data,sourceRevision:candidate.sourceRevision,revision:candidate.revision,checkedAt:now,changedAt:previous?.revision===candidate.revision?previous.changedAt:now,publicFlightDetails:candidate.publicFlightDetails};
}
function response(value,trip,revision){return feedResponse(value,trip,revision);}
function validateSourceState(value){
 assert.equal(value.source?.version,contract.version,'Unknown stored source version');
 assert.equal(digest(value.source),value.sourceRevision,'Stored source digest mismatch');
}
module.exports={read,prepare,preserve,state,response,validateSourceState};
