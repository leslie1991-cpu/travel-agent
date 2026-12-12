const assert=require('node:assert/strict');
const routes=require('../scripts/schedule-routes.cjs'),flex=require('../scripts/schedule-flex.cjs');
const {fixture}=require('./test-schedule-flex.cjs');
const clone=value=>JSON.parse(JSON.stringify(value)),rows=fixture(),rules=JSON.parse(rows.find(row=>row[11]==='itineraryRules')[12]);
const plan=flex.factory('example',true,Date.parse('2026-12-02T00:00:00Z')).describe(rows).plan;
const original=routes.journeys(plan,rules.scheduling,rules.schedulingRoutes),day=rules.scheduling.days[0],first=plan.find(stop=>stop.date===day.date),last=plan.filter(stop=>stop.date===day.date).at(-1);
const planning=clone(rules.scheduling);planning.v=2;planning.mode='planning';planning.links.forEach(link=>link.certainty='verified');
const unknown=(from,to)=>{const link=planning.links.find(link=>link.date===day.date&&link.from===from&&link.to===to);link.minutes=null;link.certainty='unknown';return link;};
unknown(day.startPoint,first.id);unknown(last.id,day.endPoint);
const unverified=routes.journeys(plan,planning,rules.schedulingRoutes).get(day.date);
assert.equal(unverified[0].suggestedStart,day.start,'Unknown incoming travel uses the explicit day planning start, not destination minus coerced null');
assert.equal(Object.hasOwn(unverified.at(-1),'suggestedArrival'),false,'An unknown return never turns its latest day boundary into an arrival estimate');
const retained=clone(rules.schedulingRoutes);
for(const template of retained.filter(template=>template.date===day.date)){
 const originalGroup=original.get(day.date).find(group=>group.id===template.journey.id);
 if(originalGroup)template.sourceTiming={suggestedStart:originalGroup.suggestedStart,...(originalGroup.suggestedArrival===undefined?{}:{suggestedArrival:originalGroup.suggestedArrival}),plan:routes.path(template).map(id=>plan.find(stop=>stop.id===id)).filter(Boolean).map(({id,start,minutes})=>({id,start,minutes}))};
}
routes.validate(retained);
assert.deepEqual(routes.journeys(plan,planning,retained).get(day.date),original.get(day.date),'Untouched path records retain their exact source-authored journey clocks');
const shortened=clone(plan);shortened.find(stop=>stop.id===last.id).minutes--;
assert.equal(Object.hasOwn(routes.journeys(shortened,planning,retained).get(day.date).at(-1),'suggestedArrival'),false,'Changed path timing never reuses an old arrival estimate or substitutes the day boundary');
// The normal import/projection accepts an untimed revised return only with
// its retained bilingual explanation, and still requires clocks on ordinary days.
{
 const schema=require('../scripts/website-schema.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
 const revised=clone(rows),routeRow=revised.find(row=>row[11]==='route '+day.date),route=JSON.parse(routeRow[12]);
 const revisedConfig=JSON.parse(revised.find(row=>row[11]==='itineraryRules')[12]);revisedConfig.scheduling=clone(planning);revisedConfig.scheduling.preparedAt=revisedConfig.scheduling.verifiedAt;delete revisedConfig.scheduling.verifiedAt;revisedConfig.scheduling.stops.forEach(stop=>stop.availability='unknown');revised.find(row=>row[11]==='itineraryRules')[12]=JSON.stringify(revisedConfig);
 route.scheduleAdjusted=true;route.journey=unverified;routeRow[12]=JSON.stringify(route);
 const imported=importTrip(revised,'example'),projected=projectExport({trips:{example:imported}}).trips.example;
 schema.timelineTiming(projected,'unknown-terminal/revised');
 assert.equal(Object.hasOwn(projected.sections.route[day.date].journey.at(-1),'suggestedArrival'),false,'Projection preserves the absent clock');
 const noExplanation=clone(projected);delete noExplanation.sections.route[day.date].journey.at(-1).note;
 assert.throws(()=>schema.timelineTiming(noExplanation,'unknown-terminal/unexplained'),/unknownArrivalNote/,'An unexplained missing arrival fails closed');
 const ordinary=clone(projected);delete ordinary.sections.route[day.date].scheduleAdjusted;
 assert.throws(()=>schema.timelineTiming(ordinary,'unknown-terminal/ordinary'),/hotelArrival/,'Ordinary planned returns still require their source clock');
 const skippedLast=clone(plan);skippedLast.find(stop=>stop.id===last.id).skipped=true;
 const previous=skippedLast.filter(stop=>stop.date===day.date&&!stop.skipped).at(-1),skipRules=clone(planning);
 const skipLink=skipRules.links.find(link=>link.date===day.date&&link.from===previous.id&&link.to===day.endPoint);skipLink.minutes=null;skipLink.certainty='unknown';
 const oldTerminal=retained.find(template=>template.date===day.date&&template.to===day.endPoint),direct={date:day.date,from:previous.id,to:day.endPoint,journey:{...clone(oldTerminal.journey),id:'unknown-direct-return'}};
 const skippedGroups=routes.journeys(skippedLast,skipRules,[...retained.filter(template=>!(template.date===day.date&&template.from===previous.id&&template.to===day.endPoint)),direct]).get(day.date);
 assert.equal(Object.hasOwn(skippedGroups.at(-1),'suggestedArrival'),false,'Skipping the last stop never borrows the old path arrival or day boundary');
 const knownRules=clone(planning),knownReturn=knownRules.links.find(link=>link.date===day.date&&link.from===last.id&&link.to===day.endPoint);
 knownReturn.certainty='estimated';knownReturn.minutes=10;
 assert.equal(routes.journeys(plan,knownRules,rules.schedulingRoutes).get(day.date).at(-1).suggestedArrival,original.get(day.date).at(-1).suggestedArrival,'Known prepared return allowances retain their calculated arrival');
}
const missingSnapshot=clone(retained);missingSnapshot.find(template=>template.sourceTiming).sourceTiming.plan=[];
assert.throws(()=>routes.journeys(plan,planning,missingSnapshot),/every path record/,'Timing retention requires all source path participants');
const sparse=rules.schedulingRoutes.filter(template=>!(template.date===day.date&&template.from===day.startPoint&&template.to===first.id));
assert.equal(routes.journeys(plan,planning,sparse).get(day.date).length,original.get(day.date).length-1,'An unknown missing route emits no fabricated travel widget');
const strictNull=clone(planning);strictNull.v=1;delete strictNull.mode;
assert.throws(()=>routes.journeys(plan,strictNull,rules.schedulingRoutes),/Numeric travel allowance/,'Strict mode never treats null as zero');
const knownMissing=clone(planning),known=knownMissing.links.find(link=>link.date===day.date&&link.from===day.startPoint&&link.to===first.id);known.certainty='estimated';known.minutes=10;
assert.throws(()=>routes.journeys(plan,knownMissing,sparse),/retained prepared journey/,'A numeric allowance alone cannot fabricate a route');
assert.deepEqual(routes.journeys(plan,rules.scheduling,rules.schedulingRoutes),original,'Verified v1 generation is unchanged');
const coveredRules=clone(planning),coveredPlan=clone(plan),coveredRule=coveredRules.stops.find(stop=>stop.id===first.id);coveredRule.kind='transfer';
const next=coveredPlan.filter(stop=>stop.date===day.date)[1],inbound=rules.schedulingRoutes.find(template=>template.date===day.date&&template.from===day.startPoint&&template.to===first.id),outbound=rules.schedulingRoutes.find(template=>template.date===day.date&&template.from===first.id&&template.to===next.id);
const covered={date:day.date,from:day.startPoint,to:next.id,through:[first.id],coversStops:[first.id],journey:{...clone(inbound.journey),id:'retained-covered-transfer',legs:[...clone(inbound.journey.legs),...clone(outbound.journey.legs)]}};
const coveredTemplates=[...sparse,covered];routes.validate(coveredTemplates);
const groups=routes.journeys(coveredPlan,coveredRules,coveredTemplates).get(day.date),transport=groups.find(group=>group.id===covered.journey.id);
assert.equal(transport.placement,'before');assert.equal(transport.sourceOrder,1);assert.equal(transport.suggestedStart,first.start,'Unknown incoming travel does not invent a buffer before a fixed transfer');
assert.deepEqual(routes.content(transport),covered.journey,'The retained transport content is rendered once without manufactured travel');
const buffered=clone(coveredRules),incoming=buffered.links.find(link=>link.date===day.date&&link.from===day.startPoint&&link.to===first.id);incoming.minutes=45;incoming.certainty='estimated';
const startMinutes=Number(first.start.slice(0,2))*60+Number(first.start.slice(3))-45;
const expected=String(Math.floor(startMinutes/60)).padStart(2,'0')+':'+String(startMinutes%60).padStart(2,'0');
assert.equal(routes.journeys(coveredPlan,buffered,coveredTemplates).get(day.date).find(group=>group.id===covered.journey.id).suggestedStart,expected,'Source-authored numeric planning buffers retain their departure clock');
const flexibleCovered=clone(coveredRules);flexibleCovered.stops.find(stop=>stop.id===first.id).kind='flexible';
assert.throws(()=>routes.journeys(coveredPlan,flexibleCovered,coveredTemplates),/fixed or essential/);
assert.throws(()=>routes.journeys(coveredPlan,rules.scheduling,coveredTemplates),/explicit planning mode/);
const badPath=clone(covered);badPath.coversStops=[next.id];assert.throws(()=>routes.validate([badPath]),/path differs/);
const adjacent={date:day.date,from:day.startPoint,to:first.id,coversStops:[first.id],journey:clone(inbound.journey)};
const adjacentTemplates=[...sparse,adjacent];routes.validate(adjacentTemplates);
const adjacentGroup=routes.journeys(coveredPlan,coveredRules,adjacentTemplates).get(day.date).find(group=>group.id===inbound.journey.id);
assert.equal(adjacentGroup.placement,'before');assert.equal(adjacentGroup.sourceOrder,1);assert.equal(adjacentGroup.suggestedStart,first.start,'A journey ending at its covered stop leaves the following edge available for the next retained group');
const multiPlan=clone(coveredPlan),multiRules=clone(coveredRules),buffer={id:'retained-station-buffer',date:day.date,start:'11:00',minutes:15,skipped:false};multiPlan.push(buffer);multiRules.stops.push({...clone(coveredRule),id:buffer.id});
for(const [from,to]of [[first.id,buffer.id],[buffer.id,next.id]])multiRules.links.push({date:day.date,from,to,minutes:null,certainty:'unknown'});
const multi={...clone(covered),through:[first.id,buffer.id],coversStops:[first.id,buffer.id]},multiTemplates=[...coveredTemplates.filter(template=>template!==covered),multi];routes.validate(multiTemplates);
assert.equal(routes.journeys(multiPlan,multiRules,multiTemplates).get(day.date).filter(group=>group.id===multi.journey.id).length,1,'Multiple retained fixed records share their original journey once');
const skipped=clone(plan);skipped.find(stop=>stop.id===first.id).skipped=true;
assert.equal(routes.journeys(skipped,planning,rules.schedulingRoutes).get(day.date)[0].sourceOrder,undefined,'Skipped source records do not displace the active start journey');
const mealRules=clone(planning),mealEdge=mealRules.links.find(link=>link.date===day.date&&link.from===first.id&&link.to===next.id);mealEdge.certainty='unknown';mealEdge.minutes=null;
const afterMeal=plan.filter(stop=>stop.date===day.date)[2],mealRoute=rules.schedulingRoutes.find(template=>template.date===day.date&&template.from===next.id&&template.to===afterMeal.id);
const composite={date:day.date,from:first.id,through:[next.id],to:afterMeal.id,journey:{...clone(mealRoute.journey),id:'retained-planning-meal',meals:[{id:next.id,kind:'lunch',title:['Retained lunch','保留午餐'],note:['Restaurant unselected','餐厅待选'],placement:'before',timing:{start:next.start,minutes:next.minutes}}]}};
const mealTemplates=[...rules.schedulingRoutes,composite];routes.validate(mealTemplates);
const mealGroup=routes.journeys(plan,mealRules,mealTemplates,{journeyMeals:[next.id]}).get(day.date).find(group=>group.id===composite.journey.id);
assert.equal(mealGroup.meals[0].id,next.id,'An explicit unknown meal boundary retains the meal instead of assuming collocation or dropping it');
const unsupportedMeal=clone(mealRules);const boundary=unsupportedMeal.links.find(link=>link.date===day.date&&link.from===first.id&&link.to===next.id);boundary.certainty='estimated';boundary.minutes=5;
assert.throws(()=>routes.journeys(plan,unsupportedMeal,mealTemplates,{journeyMeals:[next.id]}),/Before-journey meal transport/,'Known nonzero meal transport still needs its own integrated source path');
assert.throws(()=>routes.journeys(plan,mealRules,rules.schedulingRoutes,{journeyMeals:[next.id]}),/Retained journey meals/,'Unknown fallback must never erase the only presentation of a retained meal');
const retainedOptions=[{id:'later-reference',start:'10:00',skipped:true},{id:'earlier-reference',start:'08:00',skipped:true}],optionRules={v:2,mode:'planning',stops:[...planning.stops,...retainedOptions]};
const originalPresentation=[{id:'active-later',start:'12:00',skipped:false},{id:'active-earlier',start:'09:00',skipped:false},...retainedOptions].sort(routes.orderFor(optionRules));
assert.deepEqual(originalPresentation.map(stop=>stop.id),['active-earlier','active-later','later-reference','earlier-reference'],'Unscheduled options keep source order even when their reference clocks run backward');
const adjustedPresentation=clone(originalPresentation);adjustedPresentation.find(stop=>stop.id==='active-earlier').start='13:00';adjustedPresentation.sort(routes.orderFor(optionRules));
assert.deepEqual(adjustedPresentation.map(stop=>stop.id),['active-later','active-earlier','later-reference','earlier-reference'],'Active moves remain chronological without reordering retained options');
adjustedPresentation.find(stop=>stop.id==='active-earlier').start='09:00';adjustedPresentation.sort(routes.orderFor(optionRules));assert.deepEqual(adjustedPresentation,originalPresentation,'An edit and inverse restore the exact retained presentation order');
assert.deepEqual(retainedOptions.slice().sort(routes.orderFor({v:1})).map(stop=>stop.id),['earlier-reference','later-reference'],'Legacy verified ordering is unchanged');
// Truly absent mode/duration is supported only for one explicitly unknown
// source planning edge, with bilingual explanation. Never normalize bad input.
{
 const schema=require('../scripts/website-schema.cjs'),prepared=structuredClone(planning);
 prepared.preparedAt=prepared.verifiedAt;delete prepared.verifiedAt;prepared.stops.forEach(stop=>stop.availability='unknown');
 const missing=structuredClone(inbound);delete missing.journey.legs[0].mode;delete missing.journey.legs[0].duration;delete missing.journey.legs[0].map;
 missing.journey.legs[0].note=['The connecting transport and travel time have not been verified.','接驳交通方式及用时尚未核实。'];
 const before=structuredClone(missing),publicGroup={...missing.journey,placement:'start'},context={scheduleAdjusted:true};
 routes.validate([missing],{rules:prepared});schema.journey([publicGroup],'synthetic/unknown-planning',0,'google',context);
 assert.deepEqual(missing,before,'Validation never fills absent source fields');
 for(const field of ['mode','duration','map'])assert.equal(Object.hasOwn(missing.journey.legs[0],field),false);
 assert.throws(()=>schema.journey([publicGroup],'synthetic/ordinary',0),/revised planning/);
 assert.throws(()=>schema.journey([publicGroup],'synthetic/ordinary',0,'google',{scheduleAdjusted:false}),/revised planning/);
 assert.throws(()=>routes.validate([missing],{rules:rules.scheduling}),/unknown planning link/);
 const known=structuredClone(prepared),knownLink=known.links.find(link=>link.date===missing.date&&link.from===missing.from&&link.to===missing.to);knownLink.certainty='verified';knownLink.minutes=10;
 assert.throws(()=>routes.validate([missing],{rules:known}),/unknown planning link/);
 const absentLink=structuredClone(prepared);absentLink.links=absentLink.links.filter(link=>!(link.date===missing.date&&link.from===missing.from&&link.to===missing.to));
 assert.throws(()=>routes.validate([missing],{rules:absentLink}),/unknown planning link/);
 for(const field of ['mode','duration']){
  const oneMissing=structuredClone(inbound);delete oneMissing.journey.legs[0][field];oneMissing.journey.legs[0].note=before.journey.legs[0].note;
  routes.validate([oneMissing],{rules:prepared});schema.journey([{...oneMissing.journey,placement:'start'}],'synthetic/one-missing',0,'google',context);
  for(const bad of [undefined,null,'',[],['Only English'],['English',''],['English',7]]){
   const value=structuredClone(missing);value.journey.legs[0][field]=bad;
   assert.throws(()=>routes.validate([value],{rules:prepared}));assert.throws(()=>schema.journey([{...value.journey,placement:'start'}],'synthetic/malformed',0,'google',context));
  }
 }
 for(const field of ['from','to','note'])for(const bad of [undefined,null,'',[],['English',''],['English']]){
  const value=structuredClone(missing);if(bad===undefined)delete value.journey.legs[0][field];else value.journey.legs[0][field]=bad;
  assert.throws(()=>routes.validate([value],{rules:prepared}));assert.throws(()=>schema.journey([{...value.journey,placement:'start'}],'synthetic/missing-context',0,'google',context));
 }
 const multiple=structuredClone(missing);multiple.journey.legs.push({...multiple.journey.legs[0]});assert.throws(()=>routes.validate([multiple],{rules:prepared}),/one explicit/);
 const through=structuredClone(missing);through.through=[next.id];assert.throws(()=>routes.validate([through],{rules:prepared}));
 // Exact blank maps are existing source missing values, preserved only in planning v2.
 const blank=structuredClone(inbound);blank.journey.legs[0].map='';const retainedBlank=structuredClone(blank);
 routes.validate([blank],{rules:prepared});schema.journey([{...blank.journey,placement:'start'}],'synthetic/blank-map',0,'google',context);
 assert.deepEqual(blank,retainedBlank,'Blank map validation preserves the exact original source field');
 const blankTemplates=rules.schedulingRoutes.map(t=>t===inbound?blank:t),blankGroup=routes.journeys(plan,prepared,blankTemplates).get(day.date).find(g=>g.id===blank.journey.id);
 assert.equal(Object.hasOwn(blankGroup.legs[0],'map'),true);assert.equal(blankGroup.legs[0].map,'','Route reconstruction retains the blank map without inventing a URL');
 for(const bad of [' ','\t','not-a-url','http://www.google.com/maps',null,7,[],['https://www.google.com/maps']]){
  const value=structuredClone(blank);value.journey.legs[0].map=bad;
  assert.throws(()=>routes.validate([value],{rules:prepared}),'Malformed nonempty maps stay invalid');
 }
 assert.throws(()=>routes.validate([blank],{rules:rules.scheduling}),'Verified v1 rejects a blank required map');
 const noMap=structuredClone(inbound);delete noMap.journey.legs[0].map;assert.throws(()=>routes.validate([noMap],{rules:rules.scheduling}),/missing prepared route fields/,'Verified v1 still requires map');
 // Full verified source routes retain their original strict field requirements.
 routes.validate([inbound],{rules:rules.scheduling});schema.journey([{...inbound.journey,placement:'start'}],'synthetic/verified',0);
}
console.log('Planning routes passed: no null-to-zero arithmetic, preserved planning boundaries, no invented missing-route widgets, strict v1 refusal, retained fixed transport and source planning buffers.');
