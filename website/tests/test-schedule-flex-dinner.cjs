const assert=require('node:assert/strict');
const flex=require('../scripts/schedule-flex.cjs'),{patch}=require('../scripts/schedule-transactions.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),planner=require('../scripts/entity-structural-schedule.cjs');
const {fixture:base,now}=require('./fixtures/entity-schedule.cjs');
function fixture(){
 const rows=require('./test-schedule-flex.cjs').fixture(),config=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]),dinners=[];
 for(const rule of rules.scheduling.stops)if(['lunch','dinner'].includes(rule.kind))rule.minimumMinutes=1;
 const removed=new Set();
 for(const row of rows.filter(row=>String(row[11]).startsWith('route '))){
  const date=row[11].slice(6),route=JSON.parse(row[12]),dinner=route.stops.pop(),id=dinner.sourceId;
  removed.add(id);dinners.push(id);
  route.dinner={id,timing:dinner.timing,suggestedStart:dinner.timing.start,city:'Example City',from:'hotel',directionLabel:['Directions','路线'],intro:['Choose a restaurant','选择餐厅'],groups:[[['Local food','本地菜'],[{name:'Example restaurant',source:'https://example.org/restaurant',dish:['Example dish','示例菜'],queue:['Not booked','未预订']}]]]};
  row[12]=JSON.stringify(route);
 }
 const filtered=rows.filter(row=>!removed.has(row[10])&&!(row[14]&&Number(row[15])===3)),plan=[];
 for(const row of filtered.filter(row=>String(row[11]).startsWith('route '))){
  const date=row[11].slice(6),route=JSON.parse(row[12]);
  for(const stop of [...route.stops,route.dinner])plan.push({id:stop.sourceId??stop.id,date,start:stop.timing.start,minutes:stop.timing.minutes,skipped:false});
 }
 const groups=flex.journeys(plan,rules.scheduling,rules.schedulingRoutes,{separateDinners:dinners});
 for(const row of filtered.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);route.journey=groups.get(row[11].slice(6));row[12]=JSON.stringify(route);}
 config[12]=JSON.stringify(rules);return filtered;
}
if(require.main===module){
 const rows=fixture(),frozen=structuredClone(rows),adapter=flex.factory('example',true,now),model=adapter.describe(rows),first=model.plan[0],date=first.date,other=model.plan.find(p=>p.date!==date).date;
 const choices=require('../scripts/schedule-flex-choices.cjs').choices(rows,'example',first.id,60,{now,publicFlightDetails:true});
 assert.ok(choices.dates.find(day=>day.date===date).times.includes('15:00'));
 assert.ok(!choices.dates.find(day=>day.date===date).times.includes('20:00'),'Availability must not offer a source card after the separate dinner widget');
 const section=source=>importTrip(source,'example').sections.route[date];
 const apply=(source,operations)=>patch(source,adapter.prepare(source,operations).writes);
 const next=apply(rows,[{id:'stop-0-2',kind:'time',date,start:'20:00',minutes:1}]);
 assert.equal(section(next).dinner.timing.minutes,1,'Ninety minutes is a default, never a minimum');
 assert.equal(section(next).dinner.suggestedStart,'20:00');
 assert.deepEqual(section(next).dinner.groups,section(rows).dinner.groups,'Preferences are preserved without choosing a restaurant');
 assert.equal(section(next).journey.at(-1).suggestedStart,'20:01');assert.equal(section(next).journey.at(-1).suggestedArrival,'20:11');
 assert.equal(section(next).journey.filter(g=>g.placement==='dinner').length,1,'One inbound connection for one separate dinner widget');
 const moved=apply(rows,[{id:first.id,kind:'time',date:other,start:'15:00',minutes:60}]);
 assert.equal(adapter.describe(moved).plan.find(p=>p.id===first.id).date,other);
 assert.deepEqual(section(moved).dinner,section(rows).dinner);
 const skipped=apply(rows,[{id:first.id,kind:'skip'}]);assert.equal(adapter.describe(skipped).plan.find(p=>p.id===first.id).skipped,true);
 assert.equal(adapter.describe(apply(skipped,[{id:first.id,kind:'restore'}])).plan.find(p=>p.id===first.id).skipped,false);
 for(const op of [{id:'stop-0-2',kind:'skip'},{id:'stop-0-2',kind:'time',date:other,start:'20:00',minutes:60},{id:first.id,kind:'time',date,start:'20:00',minutes:60}])assert.throws(()=>apply(rows,[op]),/meal|Meal|dinner|Timeline overlaps/);
 const forged=structuredClone(next),rr=forged.find(r=>r[11]==='route '+date),r=JSON.parse(rr[12]);r.dinner.groups[0][1][0].name='Changed choice';rr[12]=JSON.stringify(r);assert.throws(()=>adapter.validate(rows,forged),/immutable/);
 const prepared=reader.prepare(rows,'example',Object.fromEntries(Object.entries(reader.defaultFamilies()).filter(([name])=>!['quizzes','reading'].includes(name)).map(([name,f])=>[name,f.prepare(rows,'example')]))),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},e={...base().e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables},options={now,publicFlightDetails:true};
 const result=planner.plan(e,{v:1,before:feed.read(e,options).sourceRevision,operations:[{id:first.id,kind:'time',date:other,start:'15:00',minutes:60},{id:'stop-0-2',kind:'time',date,start:'19:00',minutes:90}]},options);
 const projected=feed.read(result.candidate,options).data.sections.route[date];assert.deepEqual(projected.dinner.groups,section(rows).dinner.groups);assert.equal(projected.dinner.suggestedStart,'19:00');assert.equal(result.comparison.changes.filter(c=>c.destructive).length,0);
 const readiness=require('../scripts/entity-schedule-readiness.cjs').inspect(result.candidate,options);assert.equal(readiness.capabilities.crossDay,true);assert.equal(readiness.capabilities.skipRestore,true);assert.equal(readiness.remainingCode.length,0);assert.equal(readiness.writesEnabled,false,'Source support does not claim Google activation');
 assert.deepEqual(rows,frozen,'Preparing a dinner change never mutates the source');
 console.log('Flexible separate dinners passed: source-preserved choices, linked return timing, one-minute allowance, both-day activity moves, retained skips/restores, meal/date locks, immutable choices and full compact reconstruction. Google activation remains separate.');
}
module.exports={fixture};
