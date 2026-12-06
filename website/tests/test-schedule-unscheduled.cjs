const assert=require('node:assert/strict'),kernel=require('../scripts/schedule-constraints.cjs'),routes=require('../scripts/schedule-routes.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture}=require('./test-schedule-constraints.cjs');
const copy=value=>JSON.parse(JSON.stringify(value)),now=Date.parse('2026-12-02T00:00:00Z'),{plan,rules}=fixture();
const apply=(current,operations,currentRules=rules)=>kernel.prepare(current,currentRules,{v:1,before:digest({plan:current,rules:currentRules}),operations},now);
const skipped=apply(plan,[{id:'visit-0',kind:'skip'}]);
const untimed=apply(skipped.plan,[{id:'visit-0',kind:'unschedule'}]);
assert.deepEqual(untimed.plan[0],{...plan[0],unscheduled:true},'Revert can retain the exact reference slot without assigning it');
assert.deepEqual(kernel.undo(untimed.plan,rules,untimed,now),skipped.plan,'Undo preserves the exact originally skipped state');
const assigned=apply(untimed.plan,[{id:'visit-0',kind:'time',date:plan[0].date,start:'15:00',minutes:60}]);
assert.equal(assigned.plan[0].start,'15:00');assert.equal(Object.hasOwn(assigned.plan[0],'unscheduled'),false);assert.deepEqual(kernel.undo(assigned.plan,rules,assigned,now),untimed.plan);
const inactiveCollision=copy(untimed.plan);inactiveCollision[0].start='12:00';inactiveCollision[0].minutes=120;
assert.deepEqual(kernel.validatePlan(inactiveCollision,rules,now),[],'An unassigned reference slot occupies no time and needs no approach/departure travel');
assert.throws(()=>apply(inactiveCollision,[{id:'visit-0',kind:'time',date:plan[0].date,start:'12:00',minutes:120}]),/overlap/,'Assigning that same conflicting time restores ordinary constraints');
assert.deepEqual(apply(untimed.plan,[{id:'visit-0',kind:'skip'}]).plan,skipped.plan,'Skipping an untimed retained card clears its active untimed state');
assert.deepEqual(apply(skipped.plan,[{id:'visit-0',kind:'restore'}]).plan,plan,'Historical restore retains its original timed behavior');
for(const id of ['lunch-0','dinner-0'])assert.throws(()=>apply(plan,[{id,kind:'unschedule'}]),/Meals/);
for(const kind of ['fixed','transfer']){const prepared=copy(rules);prepared.stops[0].kind=kind;assert.throws(()=>apply(plan,[{id:'visit-0',kind:'unschedule'}],prepared),/Fixed/);}
for(const change of [{skipped:true},{unscheduled:false},{unscheduled:'true'}]){const invalid=copy(untimed.plan);Object.assign(invalid[0],change);assert.throws(()=>kernel.validatePlan(invalid,rules,now));}
const oldPlan=copy(plan),oldRevision=digest({plan,rules});kernel.validatePlan(oldPlan,rules,now);assert.equal(digest({plan:oldPlan,rules}),oldRevision,'Validating old plans adds no new fields or digest changes');
const ranks={v:2,mode:'planning',stops:plan.map(stop=>({id:stop.id}))};assert.deepEqual(copy(untimed.plan).filter(stop=>stop.date===plan[0].date).sort(routes.orderFor(ranks)).map(stop=>stop.id),['lunch-0','dinner-0','visit-0'],'Untimed attractions remain outside the active timeline, in retained source rank');
console.log('Unscheduled attraction kernel passed: retained reference slot, no occupancy, explicit checked assignment, protected meals/fixed/transfer, distinct skip state, exact Undo and byte-compatible old plans.');
