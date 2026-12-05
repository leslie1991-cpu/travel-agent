const assert=require('node:assert/strict'),flex=require('../scripts/schedule-flex.cjs'),{choices}=require('../scripts/schedule-flex-choices.cjs'),{fixture}=require('./test-schedule-flex.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),now=Date.parse('2026-12-02T00:00:00Z'),rows=fixture(),adapter=flex.factory('example',true,now),original=adapter.describe(rows),visit=original.plan[0],target=original.plan.find(stop=>stop.date!==visit.date).date;
const config=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);
rules.scheduling={...rules.scheduling,v:2,mode:'planning',preparedAt:rules.scheduling.verifiedAt};delete rules.scheduling.verifiedAt;
for(const stop of rules.scheduling.stops){stop.availability='unknown';for(const window of stop.windows)window.end='23:00';}
for(const link of rules.scheduling.links){link.certainty='unknown';link.minutes=null;}
rules.schedulingRoutes=rules.schedulingRoutes.filter(template=>!(template.date===target&&template.from===visit.id&&template.to==='hotel'));config[12]=JSON.stringify(rules);
const initialGroups=flex.journeys(original.plan,rules.scheduling,rules.schedulingRoutes);
for(const row of rows.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);route.journey=initialGroups.get(row[11].slice(6));row[12]=JSON.stringify(route);}
const frozen=clone(rows),result=choices(rows,'example',visit.id,60,{now,publicFlightDetails:true}),available=result.dates.find(day=>day.date===target);
const late={id:visit.id,kind:'time',date:target,start:'20:30',minutes:60};
assert.throws(()=>adapter.prepare(rows,[late]),/Missing hotel return/,'Moving after the last original card cannot invent its missing hotel return');
assert.ok(!available.times.includes(late.start),'Availability must exclude an Apply-rejected terminal path');
assert.ok(available.times.includes('15:00'),'A valid gap retains the original later hotel-return journey');
assert.doesNotThrow(()=>adapter.prepare(rows,[{...late,start:'15:00'}]),'The still-advertised gap remains applicable');
assert.deepEqual(rows,frozen,'Endpoint checks do not modify the source or create a return route');
console.log('Flexible choices endpoint parity passed: missing hotel return excluded, existing middle gap retained, Apply agreement and no fabricated endpoint.');
