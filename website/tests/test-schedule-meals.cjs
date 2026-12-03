const assert=require('node:assert/strict');
const {fixture:base}=require('./test-schedule-source.cjs');
const {factory}=require('../scripts/schedule-source.cjs');
const {patch,run}=require('../scripts/schedule-transactions.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {checkPrivacy}=require('../scripts/privacy-check.cjs');
const {digest,compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
function fixture(){
 const rows=base(),dates=[...new Set(rows.slice(1).map(row=>row[0]).filter(Boolean))];
 for(const date of dates){
  const row=rows.find(row=>row[11]==='route '+date),route=JSON.parse(row[12]);
  for(const [index,kind]of [[1,'lunch'],[2,'dinner']]){
   const source=rows.find(row=>row[0]===date&&Number(row[5])===index+1),stop=route.stops[index],group=route.journey[index];
   group.placement='end';delete group.sourceOrder;
   group.meals=[{id:source[10],kind,title:[source[7],source[20]],note:['Preserved meal instructions','保留用餐说明'],placement:'after',timing:copy(stop.timing)}];
  }
  route.stops=route.stops.slice(0,1);row[12]=JSON.stringify(route);
 }
 return rows.filter(row=>!(dates.includes(row[0])&&Number(row[5])>1)&&!(dates.includes(row[14])&&Number(row[15])>1));
}
const source=rows=>({trips:{example:importTrip(rows,'example')}});
function separateDinnerFixture(){
 const rows=fixture();
 for(const row of rows.filter(row=>String(row[11]).startsWith('route '))){
  const route=JSON.parse(row[12]),dinner=route.journey[2].meals[0];
  route.journey[1].placement='dinner';route.journey[2].placement='dinner';delete route.journey[2].meals;
  route.dinner={id:dinner.id,timing:dinner.timing,suggestedStart:dinner.timing.start,city:'Example City',from:'hotel',directionLabel:['Directions','路线'],intro:['Pick a restaurant','选择餐厅'],groups:[[['Local food','本地菜'],[{name:'Example restaurant',source:'https://example.org/restaurant',dish:['Example dish','示例菜'],queue:['Booking not confirmed','尚未确认预订']}]]]};
  row[12]=JSON.stringify(route);
 }
 return rows;
}
function splitFixture(){
 const rows=fixture(),date=rows.find(row=>row[10]==='stop-0-0')[0],rr=rows.find(row=>row[11]==='route '+date),route=JSON.parse(rr[12]);
 const part=copy(route.stops[0]);part.sourcePart='museum';part.title=['Example Museum','示例博物馆'];part.time=['10:30','10:30'];part.timing={start:'10:30',minutes:60};route.stops.push(part);rr[12]=JSON.stringify(route);
 const id='stop-0-0-part-museum',cfg=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(cfg[12]),constraint=copy(rules.scheduling.stops.find(stop=>stop.id==='stop-0-0'));
 constraint.id=id;rules.scheduling.stops.push(constraint);
 rules.scheduling.links.push({date,from:'stop-0-0',to:id,minutes:0},{date,from:id,to:'stop-0-1',minutes:10});
 rules.schedulingJourneys.find(binding=>binding.date===date&&binding.to==='stop-0-1').from=id;cfg[12]=JSON.stringify(rules);
 const alias=Array(18).fill('');alias[14]=date;alias[15]=2;alias[16]='10:30';alias[17]=60;rows.push(alias);return rows;
}
function compositeFixture(){
 const rows=fixture(),date=rows.find(row=>row[10]==='stop-0-0')[0],rr=rows.find(row=>row[11]==='route '+date),route=JSON.parse(rr[12]);
 const removed=route.journey.pop(),group=route.journey.at(-1);group.suggestedArrival=removed.suggestedArrival;rr[12]=JSON.stringify(route);
 const cfg=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(cfg[12]);rules.schedulingJourneys=rules.schedulingJourneys.filter(b=>b.id!==removed.id);
 const binding=rules.schedulingJourneys.find(b=>b.id===group.id);binding.to='hotel';binding.through=[group.meals[0].id];cfg[12]=JSON.stringify(rules);return rows;
}
if(require.main===module){
 const rows=fixture(),original=copy(rows),adapter=factory('example',true),info=adapter.describe(rows),date=info.plan[0].date;
 assert.equal(info.plan.length,6);assert.equal(info.stops.filter(stop=>stop.kind==='lunch').length,2);
 const meal=info.stops.find(stop=>stop.kind==='lunch');assert.deepEqual(meal.title,['Example Lunch 0','示例午餐0']);
 const operations=[{id:'stop-0-0',kind:'time',date,start:'10:00',minutes:90},{id:'stop-0-1',kind:'time',date,start:'13:00',minutes:90},{id:'stop-0-2',kind:'time',date,start:'19:00',minutes:90}];
 const next=patch(rows,adapter.prepare(rows,operations).writes);assert.deepEqual(rows,original);adapter.validate(rows,next);
 const route=JSON.parse(next.find(row=>row[11]==='route '+date)[12]);
 assert.equal(route.stops.length,1,'No duplicate meal stops or dated rows');
 assert.equal(route.journey[1].meals[0].timing.start,'13:00');assert.equal(route.journey[1].suggestedStart,'12:50');
 assert.equal(route.journey[2].meals[0].timing.start,'19:00');assert.equal(route.journey[2].suggestedStart,'18:50');
 assert.equal(route.journey[3].suggestedStart,'20:30');assert.equal(route.journey[3].suggestedArrival,'20:40');
 assert.equal(next.find(row=>row[10]==='stop-0-0')[6],'10:00–11:30');assert.equal(next.filter(row=>row[14]===date).length,1);
 assert.equal(enforcePreservation(compareItineraries(source(rows),source(next))).changes.filter(c=>c.destructive).length,0);
 checkPrivacy(projectExport(source(next)),{includePublicFlightDetails:true});
 for(const op of [{id:'stop-0-1',kind:'skip'},{id:'stop-0-2',kind:'time',date:info.plan.find(p=>p.date!==date).date,start:'19:00',minutes:90},{id:'stop-0-1',kind:'time',date,start:'13:00',minutes:45},{id:'stop-0-2',kind:'time',date,start:'13:30',minutes:60}])assert.throws(()=>adapter.prepare(rows,[op]));
 function mutate(fn){const value=copy(rows);fn(value);return value;}
 assert.throws(()=>adapter.describe(mutate(r=>{r.find(row=>row[10]==='stop-0-0')[6]='10:00';})),/clock.*conflict|clocks disagree/);
 assert.throws(()=>adapter.describe(mutate(r=>{const row=r.find(row=>row[11]==='route '+date),route=JSON.parse(row[12]);route.journey[1].meals[0].id='unknown-meal';row[12]=JSON.stringify(route);})),/constraints/);
 assert.throws(()=>adapter.validate(rows,mutate(r=>{const row=r.find(row=>row[11]==='route '+date),route=JSON.parse(row[12]);route.journey[1].meals[0].note=['Changed text','修改文字'];row[12]=JSON.stringify(route);})),/immutable/);
 // A before-journey meal has its own retained clock and an explicit zero-minute
 // same-location link; zero is never inferred from neighboring source prose.
 const beforeMeal=copy(rows),rr=beforeMeal.find(row=>row[11]==='route '+date),r=JSON.parse(rr[12]),cfg=beforeMeal.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(cfg[12]);
 const dinner=r.journey[2].meals[0];dinner.placement='before';r.journey[3].meals=[dinner];
 const removed=r.journey.splice(2,1)[0];rr[12]=JSON.stringify(r);
 rules.schedulingJourneys=rules.schedulingJourneys.filter(binding=>binding.id!==removed.id);
 rules.scheduling.links.find(link=>link.date===date&&link.from==='stop-0-1'&&link.to==='stop-0-2').minutes=0;cfg[12]=JSON.stringify(rules);
 const changed=patch(beforeMeal,adapter.prepare(beforeMeal,[{id:'stop-0-2',kind:'time',date,start:'20:00',minutes:60}]).writes);
 const changedRoute=JSON.parse(changed.find(row=>row[11]==='route '+date)[12]);assert.equal(changedRoute.journey.at(-1).meals[0].timing.start,'20:00');assert.equal(changedRoute.journey.at(-1).suggestedStart,'21:00');
 const unboundTravel=copy(beforeMeal),unboundConfig=unboundTravel.find(row=>row[11]==='itineraryRules'),unboundRules=JSON.parse(unboundConfig[12]);unboundRules.scheduling.links.find(link=>link.date===date&&link.from==='stop-0-1'&&link.to==='stop-0-2').minutes=10;unboundConfig[12]=JSON.stringify(unboundRules);
 assert.throws(()=>adapter.describe(unboundTravel),/Nonzero travel needs a bound source journey/,'Same-location allowance cannot be guessed from missing transit widgets');
 assert.throws(()=>adapter.describe(mutate(r=>{const cf=r.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(cf[12]);rules.schedulingJourneys[1].from='hotel';cf[12]=JSON.stringify(rules);})),/binding/);
 const state={rows:copy(rows),history:[]},storage={guard(){},read:()=>copy(state.rows),history:()=>copy(state.history),prepare:record=>state.history.push(copy(record)),assertLiteral(){},abort:record=>{state.history.find(item=>item.id===record.id).state='aborted';},commit:record=>{state.rows=patch(state.rows,record.writes);state.history.find(item=>item.id===record.id).state='committed';}};
 const request={v:1,trip:'example',attempt:'synthetic-journey-meal-001',before:digest(rows),action:{kind:'apply',operations}};
 run(storage,adapter,request,'authenticated-editor');assert.equal(adapter.describe(state.rows).plan.find(p=>p.id==='stop-0-1').start,'13:00');
 run(storage,adapter,{v:1,trip:'example',attempt:'synthetic-journey-meal-undo',before:digest(state.rows),action:{kind:'undo',transaction:request.attempt}},'other-authenticated-editor');assert.deepEqual(state.rows,rows);
 const separate=separateDinnerFixture(),separateBefore=source(separate).trips.example.sections.route[date].dinner;
 const movedDinner=patch(separate,adapter.prepare(separate,[{id:'stop-0-2',kind:'time',date,start:'20:00',minutes:60}]).writes),separateAfter=source(movedDinner).trips.example.sections.route[date].dinner;
 assert.equal(separateAfter.suggestedStart,'20:00');assert.equal(separateAfter.timing.start,'20:00');assert.deepEqual(separateAfter.groups,separateBefore.groups,'Dinner choices are unchanged, not final decisions');
 assert.equal(source(movedDinner).trips.example.sections.route[date].journey.at(-1).suggestedArrival,'21:10');
 for(const change of [d=>{delete d.id;},d=>{delete d.timing;},d=>{d.timing.extra=true;},d=>{d.suggestedStart='20:00';}]){
  const bad=copy(separate),row=bad.find(row=>row[11]==='route '+date),route=JSON.parse(row[12]);change(route.dinner);row[12]=JSON.stringify(route);assert.throws(()=>adapter.describe(bad));
 }
 for(const op of [{id:'stop-0-2',kind:'skip'},{id:'stop-0-2',kind:'time',date:info.plan.find(p=>p.date!==date).date,start:'20:00',minutes:60}])assert.throws(()=>adapter.prepare(separate,[op]));
 const optional=copy(rows),optionalRow=optional.find(row=>row[11]==='route '+date),optionalRoute=JSON.parse(optionalRow[12]);optionalRoute.stops[0].optional=true;optionalRow[12]=JSON.stringify(optionalRoute);
 const optionalNext=patch(optional,adapter.prepare(optional,[{id:'stop-0-0',kind:'time',date,start:'09:30',minutes:60}]).writes);assert.equal(source(optionalNext).trips.example.sections.route[date].stops[0].optional,true);
 const fixedLeg=copy(rows),fixedRow=fixedLeg.find(row=>row[11]==='route '+date),fixedRoute=JSON.parse(fixedRow[12]);fixedRoute.stops[0].leg={title:['Fixed booked transfer','固定已订接送'],preview:['Preserved transfer details','保留接送详情']};fixedRow[12]=JSON.stringify(fixedRoute);
 const fixedConfig=fixedLeg.find(row=>row[11]==='itineraryRules'),fixedRules=JSON.parse(fixedConfig[12]);fixedRules.scheduling.stops.find(stop=>stop.id==='stop-0-0').kind='transfer';fixedConfig[12]=JSON.stringify(fixedRules);
 const fixedNext=patch(fixedLeg,adapter.prepare(fixedLeg,[{id:'stop-0-2',kind:'time',date,start:'20:00',minutes:60}]).writes);assert.deepEqual(source(fixedNext).trips.example.sections.route[date].stops[0].leg,fixedRoute.stops[0].leg);
 assert.throws(()=>adapter.prepare(fixedLeg,[{id:'stop-0-0',kind:'time',date,start:'10:00',minutes:60}]),/Fixed/);
 for(const type of ['Transit','Hotel','Food']){
  const unsafe=copy(rows);unsafe.find(row=>row[10]==='stop-0-0')[8]=type;
  assert.throws(()=>adapter.describe(unsafe),/fixed constraints|Food cannot become/,'Prepared type guards reject transport/meals disguised as movable sightseeing');
 }
 const split=splitFixture(),splitId='stop-0-0-part-museum',splitNext=patch(split,adapter.prepare(split,[{id:splitId,kind:'time',date,start:'10:45',minutes:60}]).writes);
 const splitRoute=source(splitNext).trips.example.sections.route[date];assert.equal(splitRoute.stops[1].timing.start,'10:45');assert.deepEqual(splitRoute.stops[1].time,['10:45–11:45','10:45–11:45']);
 assert.equal(splitNext.find(row=>row[10]==='stop-0-0')[6],'09:00','Secondary timing never overwrites the primary raw row');assert.equal(splitNext.find(row=>row[14]===date&&row[15]===1)[16],'09:00');assert.equal(splitNext.find(row=>row[14]===date&&row[15]===2)[16],'10:45');
 assert.equal(adapter.describe(splitNext).plan.filter(p=>p.id===splitId).length,1);assert.deepEqual(splitRoute.stops[1].guide,source(split).trips.example.sections.route[date].stops[1].guide);
 const missingPart=copy(split),partRow=missingPart.find(row=>row[11]==='route '+date),partRoute=JSON.parse(partRow[12]);delete partRoute.stops[1].sourcePart;partRow[12]=JSON.stringify(partRoute);assert.throws(()=>adapter.describe(missingPart),/Split cards|Duplicate|repeated/i);
 const composite=compositeFixture(),compositeNext=patch(composite,adapter.prepare(composite,[{id:'stop-0-2',kind:'time',date,start:'20:00',minutes:60}]).writes),compositeRoute=source(compositeNext).trips.example.sections.route[date];
 assert.equal(compositeRoute.journey.length,3);assert.equal(compositeRoute.journey.at(-1).suggestedStart,'19:50');assert.equal(compositeRoute.journey.at(-1).meals[0].timing.start,'20:00');assert.equal(compositeRoute.journey.at(-1).suggestedArrival,'21:10','Composite dinner stays before final hotel arrival');
 for(const mutate of [binding=>{binding.through=['stop-0-1'];},binding=>{binding.through=[];},binding=>{binding.through.push(binding.through[0]);},binding=>{binding.unexpected=true;}]){
  const bad=copy(composite),row=bad.find(r=>r[11]==='itineraryRules'),rules=JSON.parse(row[12]);mutate(rules.schedulingJourneys.find(b=>b.through));row[12]=JSON.stringify(rules);assert.throws(()=>adapter.describe(bad));
 }
 console.log('Journey-meal source adapter passed: retained before/after meals, linked meal/activity/return clocks, zero-time evidence, strict physical edge bindings, immutable content, privacy/preservation, meal locks, atomic save and scoped Undo. No Google deployment or real constraints implied.');
}
module.exports={fixture,separateDinnerFixture,splitFixture,compositeFixture};
