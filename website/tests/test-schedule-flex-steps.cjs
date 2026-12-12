const assert=require('node:assert/strict'),flex=require('../scripts/schedule-flex.cjs'),{patch}=require('../scripts/schedule-transactions.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');
const {fixture}=require('./test-schedule-flex.cjs'),clone=value=>JSON.parse(JSON.stringify(value)),now=Date.parse('2026-12-02T00:00:00Z');
const rows=fixture(),adapter=flex.factory('example',true,now),model=adapter.describe(rows),first=model.plan[0],other=model.plan.find(stop=>stop.date!==first.date),lunch=model.plan.find(stop=>stop.date===first.date&&stop.id!==first.id);
const estimates={unit:['steps','步'],method:['Retained planning allowances','保留的步数估算'],byDate:{[first.date]:9876,[other.date]:5432},baselineStopCountByDate:{[first.date]:3,[other.date]:3},perStopByDate:{[first.date]:[{sourceId:first.id,sourceOrder:1,steps:1234,parallelGroup:'retained-branch'},{sourceOrder:2,steps:567}],[other.date]:[{sourceId:other.id,steps:890}]}};
const estimateRow=Array(32).fill('');estimateRow[11]='estimatedSteps';estimateRow[12]=JSON.stringify(estimates);rows.push(estimateRow);
const routeRow=rows.find(row=>row[11]==='route '+first.date),route=JSON.parse(routeRow[12]);route.walkingPlan={method:['Historic daily estimate','原日期估算'],totalSteps:9876,optionalSourceOrders:[1],restRule:['Keep the rest advice','保留休息建议']};routeRow[12]=JSON.stringify(route);
const frozen=clone(rows),source=rows=>importTrip(rows,'example'),section=rows=>JSON.parse(rows.find(row=>row[11]==='estimatedSteps')[12]);
const apply=(rows,operations)=>patch(rows,adapter.prepare(rows,operations).writes);
const moved=apply(rows,[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]),after=source(moved),movedEstimate=section(moved).perStopByDate[other.date].find(entry=>entry.sourceId===first.id),newOrder=after.days.find(day=>day.date===other.date).stops.findIndex(stop=>stop.id===first.id)+1;
assert.deepEqual(movedEstimate,{...estimates.perStopByDate[first.date][0],sourceOrder:newOrder},'Step amount and parallel metadata follow the same retained stop');
assert.ok(!section(moved).perStopByDate[first.date].some(entry=>entry.sourceId===first.id),'The old date no longer refers to a moved stop');
assert.deepEqual(section(moved).byDate,estimates.byDate);assert.deepEqual(section(moved).baselineStopCountByDate,estimates.baselineStopCountByDate,'Historic aggregate inputs are retained rather than recalculated');
const remainingLunch=section(moved).perStopByDate[first.date].find(entry=>entry.sourceId===lunch.id);assert.equal(remainingLunch.steps,567);assert.equal(remainingLunch.sourceOrder,1,'Order-only estimates first resolve their BEFORE stop identity');
assert.deepEqual(after.sections.route[first.date].walkingPlan.optionalSourceOrders,[]);
assert.deepEqual(after.sections.route[other.date].walkingPlan,{optionalSourceOrders:[newOrder]},'A new target binding container invents no method or totals');
assert.equal(after.sections.route[first.date].walkingPlan.totalSteps,9876);assert.equal(after.sections.route[first.date].scheduleAdjusted,true);assert.equal(after.sections.route[other.date].scheduleAdjusted,true);
const skipped=apply(moved,[{id:first.id,kind:'skip'}]),skippedSource=source(skipped),skippedOrder=skippedSource.days.find(day=>day.date===other.date).stops.findIndex(stop=>stop.id===first.id)+1;
assert.equal(section(skipped).perStopByDate[other.date].find(entry=>entry.sourceId===first.id).sourceOrder,skippedOrder,'Skip/reorder retains the same estimate identity');
assert.deepEqual(skippedSource.sections.route[other.date].walkingPlan.optionalSourceOrders,[skippedOrder]);
const restored=apply(skipped,[{id:first.id,kind:'restore',date:first.date,start:first.start,minutes:first.minutes}]);adapter.validateUndo(moved,rows);adapter.validate(restored,rows);
assert.deepEqual(section(restored).perStopByDate[first.date].find(entry=>entry.sourceId===first.id),estimates.perStopByDate[first.date][0],'A compensating move restores the original estimate binding');
assert.deepEqual(source(restored).sections.route[first.date].walkingPlan.optionalSourceOrders,[1]);
for(const mutate of [
 value=>{value.perStopByDate[other.date].find(entry=>entry.sourceId===first.id).steps++;},
 value=>{delete value.perStopByDate[other.date].find(entry=>entry.sourceId===first.id).parallelGroup;},
 value=>{value.perStopByDate[other.date]=value.perStopByDate[other.date].filter(entry=>entry.sourceId!==first.id);},
 value=>{value.method=['Changed advice','修改建议'];}
]){const forged=clone(moved),row=forged.find(row=>row[11]==='estimatedSteps'),value=JSON.parse(row[12]);mutate(value);row[12]=JSON.stringify(value);assert.throws(()=>adapter.validate(moved,forged),/immutable|source content/,'Rebinding authority never permits estimate or prose changes');}
const missingOptional=clone(moved),target=missingOptional.find(row=>row[11]==='route '+other.date),targetRoute=JSON.parse(target[12]);targetRoute.walkingPlan.optionalSourceOrders=[];target[12]=JSON.stringify(targetRoute);assert.throws(()=>adapter.validate(moved,missingOptional),/immutable|source content/,'Optional estimate membership cannot be silently removed');
assert.deepEqual(rows,frozen,'Binding preparation does not mutate the source');

// A second supported date is still untouched by a first-date skip/restore.
const twoSupported=clone(rows),untouchedEstimateRow=twoSupported.find(row=>row[11]==='estimatedSteps'),untouchedEstimates=JSON.parse(untouchedEstimateRow[12]);
untouchedEstimates.perStopByDate[other.date]=[{sourceId:other.id,sourceOrder:2,steps:890,parallelGroup:'retained-other-branch'},{sourceOrder:2,steps:777}];untouchedEstimateRow[12]=JSON.stringify(untouchedEstimates);
const untouchedRouteRow=twoSupported.find(row=>row[11]==='route '+other.date),untouchedRoute=JSON.parse(untouchedRouteRow[12]);untouchedRoute.walkingPlan={method:['Retained second-day advice','保留次日建议'],totalSteps:5432,optionalSourceOrders:[2,1]};untouchedRouteRow[12]=JSON.stringify(untouchedRoute);
assert.equal(adapter.describe(twoSupported).protectedDates,undefined,'Both dates are supported for this regression');
const twoSkipped=apply(twoSupported,[{id:first.id,kind:'skip'}]),twoRestored=apply(twoSkipped,[{id:first.id,kind:'restore'}]);
for(const prepared of [twoSkipped,twoRestored]){
 assert.equal(JSON.stringify(section(prepared).perStopByDate[other.date]),JSON.stringify(untouchedEstimates.perStopByDate[other.date]),'Untouched supported date preserves stale sourceId alias, order-only identity, array order and all estimate metadata exactly');
 assert.deepEqual(source(prepared).sections.route[other.date].walkingPlan,untouchedRoute.walkingPlan,'Untouched optional orders and advice stay exact');
 for(const field of ['byDate','baselineStopCountByDate','method'])assert.deepEqual(section(prepared)[field],untouchedEstimates[field]);
 const changed=section(prepared).perStopByDate[first.date].find(entry=>entry.sourceId===first.id),currentDay=source(prepared).days.find(day=>day.date===first.date);assert.equal(changed.sourceOrder,currentDay.stops.findIndex(stop=>stop.id===first.id)+1,'Touched-date aliases still reconcile');assert.equal(changed.steps,1234);
}

// A bounded scope must not canonicalize stale aliases on retained read-only days.
const scoped=clone(rows),scopedRuleRow=scoped.find(row=>row[11]==='itineraryRules'),scopedRules=JSON.parse(scopedRuleRow[12]);
const supportedIds=new Set(source(scoped).days.find(day=>day.date===first.date).stops.map(stop=>stop.id));
scopedRules.schedulingScope={v:2,supportedDates:[first.date]};scopedRules.scheduling.days=scopedRules.scheduling.days.filter(day=>day.date===first.date);
scopedRules.scheduling.stops=scopedRules.scheduling.stops.filter(stop=>supportedIds.has(stop.id)).map(stop=>({...stop,windows:stop.windows.filter(window=>window.date===first.date)}));
const supportedPoints=new Set([...supportedIds,...scopedRules.scheduling.days.flatMap(day=>[day.startPoint,day.endPoint])]);
scopedRules.scheduling.links=scopedRules.scheduling.links.filter(link=>link.date===first.date&&supportedPoints.has(link.from)&&supportedPoints.has(link.to));scopedRules.schedulingRoutes=scopedRules.schedulingRoutes.filter(route=>route.date===first.date&&supportedPoints.has(route.from)&&supportedPoints.has(route.to));scopedRuleRow[12]=JSON.stringify(scopedRules);
const scopedEstimateRow=scoped.find(row=>row[11]==='estimatedSteps'),scopedEstimates=JSON.parse(scopedEstimateRow[12]);
scopedEstimates.perStopByDate[other.date]=[{sourceId:other.id,sourceOrder:2,steps:890},{sourceOrder:2,steps:777}];scopedEstimateRow[12]=JSON.stringify(scopedEstimates);
const scopedSkipped=apply(scoped,[{id:first.id,kind:'skip'}]),scopedRestored=apply(scopedSkipped,[{id:first.id,kind:'restore'}]);
for(const prepared of [scopedSkipped,scopedRestored]){
 const value=section(prepared);assert.equal(JSON.stringify(value.perStopByDate[other.date]),JSON.stringify(scopedEstimates.perStopByDate[other.date]),'Protected explicit stale alias and order-only entry remain byteexact');
 for(const field of ['byDate','baselineStopCountByDate','method'])assert.deepEqual(value[field],scopedEstimates[field],'Historic totals/date arrays/advice remain untouched');
 const bound=value.perStopByDate[first.date].find(entry=>entry.sourceId===first.id),day=source(prepared).days.find(day=>day.date===first.date);assert.equal(bound.sourceOrder,day.stops.findIndex(stop=>stop.id===first.id)+1,'Supported-day skip/restore bindings still follow current order');assert.equal(bound.steps,1234);
}
const forgedProtected=clone(scopedSkipped),forgedEstimateRow=forgedProtected.find(row=>row[11]==='estimatedSteps'),forgedEstimate=JSON.parse(forgedEstimateRow[12]);forgedEstimate.perStopByDate[other.date][0].sourceOrder=1;forgedEstimateRow[12]=JSON.stringify(forgedEstimate);
assert.throws(()=>adapter.validate(scopedSkipped,forgedProtected),/immutable|source content/,'Validation also rejects protected alias canonicalization');
const reorderedProtected=clone(scopedSkipped),reorderedEstimateRow=reorderedProtected.find(row=>row[11]==='estimatedSteps'),reorderedEstimate=JSON.parse(reorderedEstimateRow[12]);reorderedEstimate.perStopByDate[other.date].reverse();reorderedEstimateRow[12]=JSON.stringify(reorderedEstimate);
assert.throws(()=>adapter.validate(scopedSkipped,reorderedProtected),/immutable|source content/,'Protected estimate arrays preserve exact entry order, not just sorted stable identities');

console.log('Flexible step bindings passed: stable-ID cross-day estimates and optional membership, order-only identity recovery, preserved amounts/parallel metadata/historic aggregates, skip/restore/Undo and immutable-content guards.');
