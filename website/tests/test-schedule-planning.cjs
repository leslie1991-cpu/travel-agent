const assert=require('node:assert/strict');
const kernel=require('../scripts/schedule-constraints.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const {fixture}=require('./test-schedule-constraints.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const {plan,rules:strict}=fixture(),now=Date.parse('2026-12-05T00:00:00Z');
const {verifiedAt,...source}=strict;
const rules={...source,v:2,mode:'planning',preparedAt:verifiedAt,
 stops:source.stops.map(stop=>({...stop,minimumMinutes:1,availability:'unknown'})),
 links:source.links.map(link=>({...link,minutes:null,certainty:'unknown'}))};
const original=digest({plan,rules});
assert.equal(kernel.referenceAt(rules),verifiedAt);
const initial=kernel.validatePlan(plan,rules,now);
for(const code of ['planning_mode','unverified_opening_hours','unknown_travel_time'])assert.ok(initial.some(w=>w.code===code));
const apply=(current,operations)=>kernel.prepare(current,rules,{v:1,before:digest({plan:current,rules}),operations},now);
// Finishing early releases time; adding a retained attraction uses one identity.
const early=apply(plan,[{id:'visit-0',kind:'time',date:'2099-01-01',start:'09:00',minutes:20}]);
const skipped=apply(early.plan,[{id:'visit-1',kind:'skip'}]);
const added=apply(skipped.plan,[{id:'visit-1',kind:'restore',date:'2099-01-01',start:'09:30',minutes:60}]);
assert.equal(added.plan.filter(s=>s.id==='visit-1').length,1);
assert.equal(added.plan.find(s=>s.id==='visit-1').date,'2099-01-01');
assert.ok(added.warnings.some(w=>w.code==='unknown_travel_time'));
assert.deepEqual(kernel.undo(added.plan,rules,added,now),skipped.plan);
assert.throws(()=>apply(skipped.plan,[{id:'visit-1',kind:'restore',date:'2099-01-01',start:'09:10',minutes:60}]),/overlap/);
assert.throws(()=>apply(plan,[{id:'visit-0',kind:'time',date:'2099-01-01',start:'07:59',minutes:60}]),/availability|overlap/);
assert.throws(()=>apply(plan,[{id:'lunch-0',kind:'skip'}]),/Meals/);
assert.throws(()=>apply(plan,[{id:'lunch-0',kind:'time',date:'2099-01-02',start:'12:00',minutes:1}]),/own day/);
const fixed=clone(rules);fixed.stops[0].kind='fixed';
assert.throws(()=>kernel.prepare(plan,fixed,{v:1,before:digest({plan,rules:fixed}),operations:[{id:'visit-0',kind:'skip'}]},now),/Fixed/);
const estimated=clone(rules);estimated.links.find(l=>l.date==='2099-01-01'&&l.from==='hotel'&&l.to==='visit-0').certainty='estimated';
estimated.links.find(l=>l.date==='2099-01-01'&&l.from==='hotel'&&l.to==='visit-0').minutes=45;
assert.ok(kernel.validatePlan(plan,estimated,now).some(w=>w.code==='estimated_travel_time'));
estimated.links.find(l=>l.date==='2099-01-01'&&l.from==='hotel'&&l.to==='visit-0').minutes=90;
assert.throws(()=>kernel.validatePlan(plan,estimated,now),/overlap/);
for(const mutate of [r=>r.links[0].minutes=0,r=>{r.links[0].certainty='verified';},r=>r.verifiedAt=verifiedAt,r=>r.stops[0].availability='guessed',r=>r.days[0].allowedCities=['unknown-city']]){
 const bad=clone(rules);mutate(bad);assert.throws(()=>kernel.validate(bad));
}
const city=clone(rules);city.days.forEach(day=>day.allowedCities=['example-city','other-city']);city.stops[0].city='other-city';
assert.doesNotThrow(()=>kernel.validatePlan(plan,city,now),'Source-authored city transitions retain each stop actual city');
city.days[0].allowedCities=['example-city'];assert.throws(()=>kernel.validate(city),/city stay/);
const strictCity=clone(strict);strictCity.days[0].allowedCities=['example-city'];assert.throws(()=>kernel.validate(strictCity),'Verified v1 exact schema remains unchanged');
assert.equal(digest({plan,rules}),original,'Planning and Undo do not mutate inputs');
console.log('Planning mode passed: explicit unknown/estimated warnings, no unknown-as-zero or fake verification, finish-early/add-back/Undo, fixed bookings/meals/city/window/overlap guards and unchanged verified v1.');
const isolatedRules=clone(rules),check=kernel.validator(isolatedRules,now);
assert.deepEqual(check(plan),kernel.validatePlan(plan,isolatedRules,now));
isolatedRules.links[0].minutes=0;
assert.doesNotThrow(()=>check(plan),'Compiled validator owns an immutable validated constraint copy');
assert.throws(()=>kernel.validator(isolatedRules,now),'Invalid constraints cannot be compiled as a bypass');
