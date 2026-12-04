const assert=require('node:assert/strict');
const {fixture:base}=require('./test-schedule-source.cjs'),{factory}=require('../scripts/schedule-source.cjs'),{patch}=require('../scripts/schedule-transactions.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{checkPrivacy}=require('../scripts/privacy-check.cjs'),{compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
function fixture(){
 const rows=base(),first=rows.findIndex(row=>row[10]==='stop-0-0'),date=rows[first][0],park=copy(rows[first]);
 park[5]=2;park[7]='Example Park';park[10]='couple-park';park[20]='示例公园';
 for(const row of rows)if(row[0]===date&&Number(row[5])>1)row[5]++;
 for(const row of rows)if(row[14]===date&&Number(row[15])>1)row[15]++;
 rows.splice(first+1,0,park);
 const rr=rows.find(row=>row[11]==='route '+date),route=JSON.parse(rr[12]);
 for(const stop of route.stops)if(stop.sourceOrder>1)stop.sourceOrder++;
 route.stops[0].parallelGroup='parents';const other=copy(route.stops[0]);other.parallelGroup='couple';other.sourceId=park[10];other.sourceOrder=2;other.timing.minutes=120;route.stops.splice(1,0,other);
 route.journey[0].parallelGroup='parents';route.journey[1].parallelGroup='parents';route.journey[1].sourceOrder=3;route.journey[2].sourceOrder=4;
 const outbound=copy(route.journey[0]);outbound.id='couple-outbound';outbound.placement='before';outbound.sourceOrder=2;outbound.parallelGroup='couple';
 const lunch=copy(route.journey[1]);lunch.id='couple-lunch';lunch.parallelGroup='couple';route.journey.push(outbound,lunch);rr[12]=JSON.stringify(route);
 const config=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);
 rules.scheduling.stops.find(stop=>stop.id==='stop-0-0').parallelGroup='parents';
 const constraint=copy(rules.scheduling.stops.find(stop=>stop.id==='stop-0-0'));constraint.id=park[10];constraint.parallelGroup='couple';constraint.windows=constraint.windows.filter(w=>w.date===date);rules.scheduling.stops.push(constraint);
 rules.scheduling.links.push({date,from:'hotel',to:park[10],minutes:10},{date,from:park[10],to:'stop-0-1',minutes:10});
 rules.schedulingJourneys.push({date,id:outbound.id,from:'hotel',to:park[10]},{date,id:lunch.id,from:park[10],to:'stop-0-1'});config[12]=JSON.stringify(rules);
 const alias=Array(18).fill('');alias[14]=date;alias[15]=2;alias[16]='09:00';alias[17]=120;rows.splice(rows.findIndex(row=>row[14]===date&&row[15]===3),0,alias);return rows;
}
if(require.main===module){
 const rows=fixture(),original=copy(rows),adapter=factory('example',true),info=adapter.describe(rows),date=info.plan[0].date;
 assert.equal(info.plan.length,7);const change={id:'stop-0-0',kind:'time',date,start:'10:00',minutes:60};
 const next=patch(rows,adapter.prepare(rows,[change]).writes);assert.deepEqual(rows,original);adapter.validate(rows,next);
 assert.equal(adapter.describe(next).plan.find(p=>p.id==='couple-park').start,'09:00','One branch does not overwrite the other');
 const route=importTrip(next,'example').sections.route[date];assert.equal(route.journey.find(g=>g.id==='edge-0-0').suggestedStart,'09:50');assert.equal(route.journey.find(g=>g.id==='couple-outbound').suggestedStart,'08:50');
 assert.equal(route.stops[0].parallelGroup,'parents');assert.equal(route.stops[1].parallelGroup,'couple');
 const before={trips:{example:importTrip(rows,'example')}},after={trips:{example:importTrip(next,'example')}};
 checkPrivacy(projectExport(after),{includePublicFlightDetails:true});assert.equal(enforcePreservation(compareItineraries(before,after)).changes.filter(c=>c.destructive).length,0);
 for(const operation of [{...change,start:'11:00',minutes:90},{id:'couple-park',kind:'time',date,start:'10:00',minutes:120}])assert.throws(()=>adapter.prepare(rows,[operation]),/overlap|order/i,'Every branch must reach the common lunch');
 for(const mutate of [
  config=>{delete config.scheduling.stops.find(s=>s.id==='couple-park').parallelGroup;},
  config=>{config.scheduling.links=config.scheduling.links.filter(l=>!(l.date===date&&l.from==='couple-park'&&l.to==='stop-0-1'));},
  config=>{config.scheduling.stops.find(s=>s.id==='stop-0-1').parallelGroup='parents';}
 ]){const bad=copy(rows),row=bad.find(r=>r[11]==='itineraryRules'),rules=JSON.parse(row[12]);mutate(rules);row[12]=JSON.stringify(rules);assert.throws(()=>adapter.describe(bad));}
 const missingMeal=copy(after),day=missingMeal.trips.example.sections.route[date];day.stops.find(s=>s.meal==='lunch').parallelGroup='parents';
 assert.throws(()=>projectExport(missingMeal),/parallel-branch meal/,'Public source validation cannot hide lunch from one branch');
 console.log('Parallel same-day scheduling passed: independent branch clocks/routes, explicit matching group constraints, common meal/return checks for each branch, strict source/public chronology, immutable branch identities and privacy/preservation. Cross-day parallel editing remains disabled.');
}
module.exports={fixture};
