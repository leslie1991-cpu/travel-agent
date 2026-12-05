const assert=require('node:assert/strict');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),planner=require('../scripts/entity-structural-schedule.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs');
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')]));
const prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},e={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables};
const options={now,publicFlightDetails:true},original=feed.read(e,options),model=planner.describe(e,options),first=model.plan[0],other=model.plan[3],frozen=structuredClone(e);
const apply=(source,operations)=>planner.plan(source,{v:1,before:feed.read(source,options).sourceRevision,operations},options);
for(const operations of [[{id:first.id,kind:'skip'}],[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}],[{id:first.id,kind:'time',date:first.date,start:'15:00',minutes:60}]]){
 const result=apply(e,operations),next=feed.read(result.candidate,options);
 assert.equal(result.writesEnabled,false);assert.equal(result.writes,undefined,'A structural candidate cannot masquerade as an applied transaction');assert.notEqual(result.transition.beforeManifest,result.transition.afterManifest);assert.ok(result.changedTables.includes('Plan')||result.changedTables.includes('Card State'));
 assert.deepEqual(compact.split(reader.readManifest(result.candidate.manifestTable),result.physical),result.candidate.tabs);
 assert.equal(result.transition.afterSourceRevision,next.sourceRevision);assert.equal(result.comparison.changes.filter(c=>c.destructive).length,0);
 for(const field of ['bookings','finances','stays','bookingChecklist'])assert.deepEqual(next.source.tripSource.trips.example.sections[field],original.source.tripSource.trips.example.sections[field]);
 assert.deepEqual(next.source.tripSource.trips.example.images,original.source.tripSource.trips.example.images);
}
const moved=apply(e,[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]),movedData=feed.read(moved.candidate,options).data;
const moveRequest={v:1,before:original.sourceRevision,operations:[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]};assert.equal(planner.verify(e,moveRequest,moved.candidate,options).transition.afterManifest,moved.transition.afterManifest);
const forged=structuredClone(moved.candidate),planHeader=forged.tabs.Plan[0],note=planHeader.indexOf('Note');forged.tabs.Plan[1][note]='A forged content change';assert.throws(()=>planner.verify(e,moveRequest,forged,options),/differs from/,'The candidate cannot authorize an unrelated source change');
assert.throws(()=>planner.verify(e,{...moveRequest,operations:[{id:first.id,kind:'skip'}]},moved.candidate,options),/differs from/,'Matching a digest without the exact validated operations is insufficient');
assert.equal(movedData.days.flatMap(day=>day.stops).filter(stop=>stop.id===first.id).length,1);
const overlay=movedData.sections.route[other.date].stops.find(stop=>stop.sourceId===first.id);assert.equal(overlay.scheduleState.originDate,first.date);assert.deepEqual(overlay.guide,original.data.sections.route[first.date].stops[0].guide);
const skipped=apply(e,[{id:first.id,kind:'skip'}]),restored=apply(skipped.candidate,[{id:first.id,kind:'restore'}]);assert.equal(planner.describe(restored.candidate,options).plan.find(stop=>stop.id===first.id).skipped,false);
const available=planner.choices(skipped.candidate,first.id,60,options);
assert.equal(available.sourceRevision,skipped.transition.afterSourceRevision,'Choices bind the entire compact source, not only decoded rows');
assert.ok(available.dates.find(day=>day.date===other.date).times.includes('15:00'));
assert.ok(!available.dates.find(day=>day.date===other.date).times.includes('12:00'),'Whole-plan meal overlap is unavailable');
const added=apply(skipped.candidate,[{id:first.id,kind:'restore',date:other.date,start:'15:00',minutes:60}]);
const addedModel=planner.describe(added.candidate,options),addedStop=addedModel.plan.find(stop=>stop.id===first.id);
assert.equal(addedStop.date,other.date);assert.equal(addedStop.skipped,false);assert.equal(addedModel.plan.filter(stop=>stop.id===first.id).length,1);
assert.deepEqual(feed.read(added.candidate,options).data.sections.route[other.date].stops.find(stop=>stop.sourceId===first.id).guide,original.data.sections.route[first.date].stops[0].guide,'Atomic add-back moves retained content');
assert.deepEqual(planner.choices(e,'stop-0-1',90,options).dates.map(day=>day.date),[first.date],'Meals remain on their own day');
assert.ok(planner.choices(e,first.id,1,options).dates.every(day=>day.times.length===0&&day.blocked==='duration'));
assert.throws(()=>planner.choices(e,first.id,0,options),/positive/);
assert.throws(()=>planner.choices(e,'unknown-stop',60,options),/read-only/);
// Numeric travel allowances alone never make an unprepared replacement path
// available. The current plan still loads; the skipped alternative stays blocked.
const missingRows=structuredClone(rows),missingConfig=missingRows.find(row=>row[11]==='itineraryRules'),missingRules=JSON.parse(missingConfig[12]);
missingRules.schedulingRoutes=missingRules.schedulingRoutes.filter(route=>!(route.date===other.date&&route.to===first.id));missingConfig[12]=JSON.stringify(missingRules);
const missingStages=Object.fromEntries(Object.keys(reader.readManifest(e.manifestTable).families).map(name=>[name,families[name].prepare(missingRows,'example')]));
const missingPrepared=reader.prepare(missingRows,'example',missingStages),missingPacked=compact.pack(missingPrepared.tables),missingManifest={...missingPrepared.manifest,physical:missingPacked.physical};
const missingEnvelope={...e,manifestDigest:digest(missingManifest),manifestTable:reader.manifestTable(missingManifest),tabs:missingPrepared.tables};
const missingChoices=planner.choices(missingEnvelope,first.id,60,options);
assert.deepEqual(missingChoices.dates.find(day=>day.date===other.date).times,[],'Missing replacement route content cannot be advertised as safe');
assert.deepEqual(e,frozen,'Availability reads never change the source');
const back=apply(moved.candidate,[{id:first.id,kind:'time',date:first.date,start:first.start,minutes:first.minutes}]);assert.equal(planner.describe(back.candidate,options).stops.find(stop=>stop.id===first.id).originDate,first.date);
assert.throws(()=>planner.plan(e,{v:1,before:'0'.repeat(64),operations:[{id:first.id,kind:'skip'}]},options),/Source changed/);
assert.throws(()=>apply(e,[{id:'stop-0-1',kind:'skip'}]),/meal|Meal/);assert.throws(()=>apply(base.e,[{id:first.id,kind:'skip'}]),/route alternatives/);
assert.deepEqual(e,frozen,'Pure planning never mutates source or fabricates an approval');
{
 const fixedRows=structuredClone(rows),config=fixedRows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);
 rules.scheduling.stops.find(stop=>stop.id===first.id).kind='transfer';config[12]=JSON.stringify(rules);
 const rr=fixedRows.find(row=>row[11]==='route '+first.date),route=JSON.parse(rr[12]);
 const leg={title:['Booked transfer','已订接送'],preview:['Keep the original transport details','保留原交通详情']};route.stops[0].leg=leg;rr[12]=JSON.stringify(route);
 const stages=Object.fromEntries(Object.keys(reader.readManifest(e.manifestTable).families).map(name=>[name,families[name].prepare(fixedRows,'example')]));
 const p=reader.prepare(fixedRows,'example',stages),packed=compact.pack(p.tables),m={...p.manifest,physical:packed.physical};
 const fixed={...e,manifestDigest:digest(m),manifestTable:reader.manifestTable(m),tabs:p.tables};
 const moved=apply(fixed,[{id:other.id,kind:'time',date:first.date,start:'15:00',minutes:60}]);
 const value=feed.read(moved.candidate,options).data;
 assert.deepEqual(value.sections.route[first.date].stops.find(stop=>stop.sourceId===first.id).leg,leg);
 assert.equal(require('../scripts/entity-schedule-readiness.cjs').inspect(fixed,options).remainingCode.length,0,'Fixed embedded transfers no longer block otherwise supported compact moves');
 assert.throws(()=>apply(fixed,[{id:first.id,kind:'skip'}]),/Fixed/);
 assert.throws(()=>apply(fixed,[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]),/Fixed/);
}
const formatted={...structuredClone(e),tabs:Object.fromEntries(Object.entries(e.tabs).map(([name,table])=>[name,table.map(row=>row.map(String))]))};const formattedMove=apply(formatted,[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]);assert.ok(Object.values(formattedMove.candidate.tabs).every(table=>table.every(row=>row.every(cell=>typeof cell==='string'))),'Google formatted read-back retains the exact candidate representation');
console.log('Compact structural planner passed: both-direction moves, reordering, retained skips/restores, stable original-day references, complete rebinding and physical reconstruction, preserved guide/media/bookings/finance, strict source constraints and no write/approval claims. Authenticated structural transactions remain separate.');
