// Private, independently configured Google editor authority. No source writes.
const assert=require('node:assert/strict'),{digest}=require('./itinerary-diff.cjs'),transitions=require('./entity-schedule-transitions.cjs');
const headers=['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)'];
function editors(values){
 assert.ok(Array.isArray(values)&&values.length>0&&values.length<=2&&new Set(values).size===values.length,'Reviewed scheduling editors required');
 for(const email of values)assert.ok(typeof email==='string'&&email===email.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Invalid scheduling editor');return values;
}
// Historical authority is separate from the public writer's enable switch.
// Retain this trip after disabling link editing so old records still replay.
function familyHistoryTrips(values=[]){
 assert.ok(Array.isArray(values)&&values.length<=100&&new Set(values).size===values.length&&values.every(trip=>typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip)),'Invalid family scheduling history scope');return values;
}
function familyActor(trip){assert.match(trip,/^[a-z][a-z0-9-]{0,79}$/);return digest({trip,kind:'family-link',v:1});}
function actors(trip,values,familyTrips=[]){return [...editors(values).map(email=>digest({trip,email})),...(familyHistoryTrips(familyTrips).includes(trip)?[familyActor(trip)]:[])];}
function history(rows){
 assert.ok(Array.isArray(rows)&&rows.length<=1001,'Bounded scheduling history required');assert.deepEqual(rows[0],headers,'Scheduling history headers changed');
 return rows.slice(1).map(row=>{
  const record=require('./entity-structural-transactions.cjs').validRecord(JSON.parse(row[5]));assert.deepEqual(row.slice(0,5),[record.id,record.trip,record.requestHash,record.createdAt,record.state],'Scheduling history columns disagree');return record;
 });
}
function protection(metadata,names,values){
 editors(values);assert.ok(Array.isArray(metadata?.sheets),'Scheduling protection metadata unavailable');
 for(const name of names){
  const sheet=metadata.sheets.find(s=>s.properties?.title===name),id=sheet?.properties?.sheetId;
  const guarded=sheet?.protectedRanges?.find(p=>p.description==='Emilie Travel coordinated scheduling'&&!p.warningOnly&&!p.unprotectedRanges?.length&&p.range?.sheetId===id&&Object.keys(p.range).length===1&&!p.editors?.domainUsersCanEdit&&!p.editors?.groups?.length&&Array.isArray(p.editors?.users)&&p.editors.users.every(email=>values.includes(email.trim().toLowerCase())));
  assert.ok(guarded,'Scheduling source/history protection unavailable');
 }
 return true;
}
function packet(root,manifest,records,trip,allowed){
 assert.match(root,/^[a-f0-9]{64}$/);const pin=transitions.pin(root,records,trip,allowed);assert.equal(pin,digest(manifest),'Layout differs from authenticated scheduling history');
 return {rootManifest:root,records,actors:allowed};
}
function validate(value,manifest){
 assert.ok(value&&Object.keys(value).sort().join()==='actors,records,rootManifest','Invalid scheduling source evidence');packet(value.rootManifest,manifest,value.records,manifest.trip,value.actors);return value;
}
module.exports={editors,familyHistoryTrips,familyActor,actors,history,protection,packet,validate};
