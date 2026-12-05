const assert=require('node:assert/strict');
const {validate,validatePlan,prepare,undo}=require('../scripts/schedule-constraints.cjs');
const {digest,compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const dates=['2099-01-01','2099-01-02'];
 const plan=dates.flatMap((date,index)=>[
  {id:'visit-'+index,date,start:'09:00',minutes:60,skipped:false},
  {id:'lunch-'+index,date,start:'12:00',minutes:90,skipped:false},
  {id:'dinner-'+index,date,start:'18:00',minutes:90,skipped:false}]);
 const rules={v:1,verifiedAt:'2026-01-01T00:00:00Z',validUntil:'2099-12-31T00:00:00Z',sources:['https://example.org/synthetic-evidence'],
  days:dates.map(date=>({date,city:'example-city',start:'08:00',end:'22:00',startPoint:'hotel',endPoint:'hotel'})),
  stops:plan.map(stop=>({id:stop.id,city:'example-city',kind:stop.id.split('-')[0]==='visit'?'flexible':stop.id.split('-')[0],minimumMinutes:stop.id.startsWith('visit')?60:90,mealException:[],windows:dates.map(date=>({date,start:'08:00',end:'21:00'}))})),
  links:dates.flatMap(date=>['hotel',...plan.map(stop=>stop.id)].flatMap(from=>['hotel',...plan.map(stop=>stop.id)].filter(to=>to!==from).map(to=>({date,from,to,minutes:20}))))};
 return {plan,rules};
}
const {plan,rules}=fixture(),original=clone(plan),now=Date.parse('2026-12-02T00:00:00Z');
const request=operations=>({v:1,before:digest({plan,rules}),operations});
validate(rules);assert.deepEqual(validatePlan(plan,rules,now),[]);
const skip=prepare(plan,rules,request([{id:'visit-0',kind:'skip'}]),now);
assert.equal(skip.plan.length,plan.length);assert.equal(skip.plan[0].skipped,true);assert.deepEqual(plan,original);
assert.deepEqual(undo(skip.plan,rules,skip,now),plan);
const restored=prepare(skip.plan,rules,{v:1,before:skip.afterRevision,operations:[{id:'visit-0',kind:'restore'}]},now);assert.deepEqual(restored.plan,plan);
const restoreRequest=operation=>({v:1,before:skip.afterRevision,operations:[operation]});
const restoreTarget={id:'visit-0',kind:'restore',date:'2099-01-02',start:'14:00',minutes:60};
const restoredElsewhere=prepare(skip.plan,rules,restoreRequest(restoreTarget),now);
assert.deepEqual(restoredElsewhere.plan[0],{id:'visit-0',date:'2099-01-02',start:'14:00',minutes:60,skipped:false});
assert.deepEqual(undo(restoredElsewhere.plan,rules,restoredElsewhere,now),skip.plan,'Undo restores the exact skipped record and original slot');
for(const changes of [{date:undefined},{start:undefined},{minutes:undefined},{minutes:0},{minutes:1.5},{start:'24:00'},{date:'2099-01-03'},{start:'12:00'},{extra:true}]){
 const operation={...restoreTarget,...changes};for(const key of Object.keys(operation))if(operation[key]===undefined)delete operation[key];
 assert.throws(()=>prepare(skip.plan,rules,restoreRequest(operation),now),'Malformed, partial, unknown or conflicting restores must fail');
}
assert.throws(()=>prepare(skip.plan,rules,restoreRequest({...restoreTarget,id:'lunch-0'}),now),/Meals/);
const inverseSkip=prepare(restoredElsewhere.plan,rules,{v:1,before:restoredElsewhere.afterRevision,operations:[{id:'visit-0',kind:'skip',date:plan[0].date,start:plan[0].start,minutes:plan[0].minutes}]},now);
assert.deepEqual(inverseSkip.plan,skip.plan,'Trusted targeted skip restores the original retained slot for structural Undo');
assert.throws(()=>prepare(skip.plan,rules,{...restoreRequest(restoreTarget),before:'0'.repeat(64)},now),/changed/);
const move=prepare(plan,rules,request([{id:'visit-0',kind:'time',date:'2099-01-02',start:'14:00',minutes:60}]),now);assert.equal(move.plan.filter(stop=>stop.id==='visit-0').length,1);assert.equal(move.plan[0].date,'2099-01-02');
const shifted=prepare(plan,rules,request([{id:'dinner-0',kind:'time',date:'2099-01-01',start:'19:00',minutes:90},{id:'visit-0',kind:'time',date:'2099-01-01',start:'16:00',minutes:60}]),now);assert.equal(shifted.plan[0].start,'16:00');
for(const operation of [
 {id:'dinner-0',kind:'skip'},
 {id:'dinner-0',kind:'time',date:'2099-01-02',start:'18:00',minutes:90},
 {id:'visit-0',kind:'time',date:'2099-01-03',start:'09:00',minutes:60},
 {id:'visit-0',kind:'time',date:'2099-01-01',start:'11:30',minutes:60},
 {id:'visit-0',kind:'time',date:'2099-01-01',start:'21:00',minutes:60},
 {id:'visit-0',kind:'time',date:'2099-01-01',start:'10:00',minutes:30},
 {id:'visit-0',kind:'time',date:'2099-01-01',start:'10:00',minutes:60,name:'changed'}
])assert.throws(()=>prepare(plan,rules,request([operation]),now));
for(const kind of ['fixed','transfer']){const fixed=clone(rules);fixed.stops[0].kind=kind;assert.throws(()=>prepare(plan,fixed,{...request([{id:'visit-0',kind:'skip'}]),before:digest({plan,rules:fixed})},now),/Fixed/);}
assert.throws(()=>prepare(plan,rules,{...request([{id:'visit-0',kind:'skip'}]),before:'0'.repeat(64)},now),/changed/);
assert.throws(()=>undo(move.plan,rules,skip,now),/newer edit/);
const noRoute=clone(rules);noRoute.links=noRoute.links.filter(link=>!(link.date==='2099-01-01'&&link.from==='hotel'&&link.to==='lunch-0'));
assert.throws(()=>prepare(plan,noRoute,{...request([{id:'visit-0',kind:'skip'}]),before:digest({plan,rules:noRoute})},now),/unknown/);
const anotherCity=clone(rules);anotherCity.days[1].city='other-city';assert.throws(()=>validate(anotherCity),/city stay/);
const noDinner=plan.filter(stop=>stop.id!=='dinner-0');assert.throws(()=>validatePlan(noDinner,rules,now),/retained/);
const expired=clone(rules);expired.validUntil='2026-01-02T00:00:00Z';assert.throws(()=>validatePlan(plan,expired,now),/expired/);
const short=clone(rules);for(const meal of ['lunch','dinner'])short.stops.find(stop=>stop.id===meal+'-0').minimumMinutes=1;
validate(short);
for(const meal of ['lunch','dinner'])for(const minutes of [15,30,45,60,120,180]){const changed=clone(plan);changed.find(stop=>stop.id===meal+'-0').minutes=minutes;const warnings=validatePlan(changed,short,now);assert.ok(warnings.some(w=>w.code===(minutes<90?'short_':'relaxed_')+meal));}
for(const minutes of [0,-1,1.5]){const changed=clone(plan);changed[1].minutes=minutes;assert.throws(()=>validatePlan(changed,short,now));}
const belowSourceMinimum=clone(plan);belowSourceMinimum[1].minutes=60;assert.throws(()=>validatePlan(belowSourceMinimum,rules,now),'Genuine prepared minima remain enforced');
for(const mutate of [r=>r.unexpected=true,r=>r.days[0].extra=true,r=>r.links[0].minutes=-1,r=>r.stops[0].minimumMinutes=0,r=>r.sources=['http://example.org/']]){const bad=clone(rules);mutate(bad);assert.throws(()=>validate(bad));}
const source={trips:{example:{days:[],images:{},sections:{itineraryRules:{scheduling:rules}}}}};
const without=clone(source);delete without.trips.example.sections.itineraryRules.scheduling;assert.throws(()=>enforcePreservation(compareItineraries(source,without)),/Unapproved/);
const output=projectExport(source);assert.equal(output.trips.example.sections.itineraryRules.scheduling,undefined);assert.deepEqual(source.trips.example.sections.itineraryRules.scheduling,rules);
console.log('Scheduling constraints passed: strict sourced contract, city/availability/travel windows, fixed commitments, daily meals, linked time changes, reversible group skips, cross-day single-identity moves, conflicts and compensating Undo. Source transactions and real-trip activation remain blocked.');
module.exports={fixture};
