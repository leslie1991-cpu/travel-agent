const assert=require('node:assert/strict'),flex=require('../scripts/schedule-flex.cjs'),{choices}=require('../scripts/schedule-flex-choices.cjs'),{fixture}=require('./test-schedule-flex.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),now=Date.parse('2026-12-02T00:00:00Z'),rows=fixture(),adapter=flex.factory('example',true,now),original=adapter.describe(rows),visit=original.plan[0],target=original.plan.find(stop=>stop.date!==visit.date).date;
const config=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);
// Unknown travel does not derive an arrival. Retain only each active baseline
// return's authored clocks, bound to its unchanged source path.
for(const template of rules.schedulingRoutes){
 const route=JSON.parse(rows.find(row=>row[11]==='route '+template.date)[12]),group=route.journey.find(group=>group.id===template.journey.id&&group.placement==='end');
 if(group)template.sourceTiming={suggestedStart:group.suggestedStart,suggestedArrival:group.suggestedArrival,plan:[template.from,...(template.through??[]),template.to].map(id=>original.plan.find(stop=>stop.id===id)).filter(Boolean).map(({id,start,minutes})=>({id,start,minutes}))};
}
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

// Portable choices use the same trusted asset capability as Apply/describe.
{
 const fs=require('node:fs'),exists=fs.existsSync,storedAssetPaths=Object.freeze(['/images/jp3/uji-osaka-banner.webp','/images/jp3/temple-1.webp','/images/jp3/kobe-1.webp','/images/jp3/kobe-2.webp']);
 const options={now,publicFlightDetails:true,storedAssetPaths},frozenPaths=storedAssetPaths.slice();let reads=0;
 const cases=[[visit.id,60],['stop-0-1',90],[visit.id,30]];
 const baseline=cases.map(([id,minutes])=>choices(rows,'example',id,minutes,{now,publicFlightDetails:true}));
 fs.existsSync=()=>{reads++;throw Error('Filesystem asset access forbidden');};
 try{
  for(const [index,[id,minutes]] of cases.entries())assert.deepEqual(choices(rows,'example',id,minutes,options),baseline[index],'Portable choices retain routes, endpoints, meals, duration blockers and source revision');
  for(const capability of [null,{},storedAssetPaths.slice()])assert.throws(()=>choices(rows,'example',visit.id,60,{...options,storedAssetPaths:capability}),/Immutable stored asset/);
  for(const capability of [Object.freeze(['/images/../secret.webp']),Object.freeze([...storedAssetPaths,storedAssetPaths[0]]),Object.freeze([...storedAssetPaths,123])])assert.throws(()=>choices(rows,'example',visit.id,60,{...options,storedAssetPaths:capability}),/Invalid or duplicate stored asset/);
  assert.throws(()=>choices(rows,'example',visit.id,60,{...options,storedAssetPaths:Object.freeze(storedAssetPaths.filter(path=>!path.endsWith('temple-1.webp')))}),/outside trusted asset/);
  assert.deepEqual(rows,frozen);assert.deepEqual(storedAssetPaths,frozenPaths);assert.equal(reads,0,'No valid or rejected capability path queries asset files');
  assert.throws(()=>choices(rows,'example',visit.id,60,{now,publicFlightDetails:true}),/Filesystem asset access forbidden/,'Omitted capability retains Node asset validation');
  assert.equal(reads,1);
 }finally{fs.existsSync=exists;}
}
console.log('Portable choices passed: exact legacy parity, endpoint/meal/duration protections, strict immutable asset capability, no filesystem reads and unchanged source.');
