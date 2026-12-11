const assert=require('node:assert/strict');
const {fixture:base}=require('./test-schedule-source.cjs');
const {factory,journeys}=require('../scripts/schedule-flex.cjs');
const {digest,compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
const {patch,run}=require('../scripts/schedule-transactions.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {prepare:feed}=require('../scripts/trip-feed.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const rows=base(),config=rows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]),templates=[];
 const names=new Map(rows.filter(row=>/^\d{4}-/.test(String(row[0]))).map(row=>[row[10],[row[7],row[20]]]));names.set('hotel',['Example Hotel','示例酒店']);
 for(const [index,link]of rules.scheduling.links.entries()){
  templates.push({date:link.date,from:link.from,to:link.to,journey:{id:'prepared-edge-'+index,title:[names.get(link.from)[0]+' to '+names.get(link.to)[0],names.get(link.from)[1]+'到'+names.get(link.to)[1]],note:['Distinct retained route '+index,'保留的独特路线'+index],legs:[{from:names.get(link.from),to:names.get(link.to),mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://www.google.com/maps/?q=synthetic-'+index}]}});
 }
 rules.schedulingRoutes=templates;config[12]=JSON.stringify(rules);
 const plan=rows.filter(row=>/^\d{4}-/.test(String(row[0]))).map(row=>{const route=JSON.parse(rows.find(item=>item[11]==='route '+row[0])[12]);const stop=route.stops.find(stop=>stop.sourceId===row[10]);return {id:row[10],date:row[0],start:stop.timing.start,minutes:stop.timing.minutes,skipped:false};});
 const groups=journeys(plan,rules.scheduling,templates);
 for(const row of rows.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);route.journey=groups.get(row[11].slice(6));row[12]=JSON.stringify(route);}
 // Put config, image and scheduling cells on actual dated rows too. Moving a
 // visit must never move the entire physical row or overwrite these sidecars.
 const visit=rows.find(row=>row[10]==='stop-0-0');visit[24]='synthetic-co-located';visit[25]='/images/jp3/temple-1.webp';visit[26]='Synthetic image';visit[27]='测试图片';
 return rows;
}
function apply(rows,operations){const adapter=factory('example',true,Date.parse('2026-12-02T00:00:00Z'));return patch(rows,adapter.prepare(rows,operations).writes);}
function source(rows){return {trips:{example:importTrip(rows,'example')}};}
if(require.main===module){
 const rows=fixture(),frozen=copy(rows),adapter=factory('example',true),info=adapter.describe(rows),first=info.plan[0],other=info.plan[3];assert.equal(info.mode,'flexible');
 const skipped=apply(rows,[{id:first.id,kind:'skip'}]);assert.deepEqual(rows,frozen);assert.equal(adapter.describe(skipped).plan[0].skipped,true);assert.equal(adapter.describe(skipped).plan.length,info.plan.length);
 const skipRoute=JSON.parse(skipped.find(row=>row[11]==='route '+first.date)[12]);assert.equal(skipRoute.stops[0].scheduleState.skipped,true);assert.equal(skipRoute.journey[0].legs[0].to[0],'Example Lunch 0');
 const untimed=apply(skipped,[{id:first.id,kind:'unschedule'}]),untimedRoute=JSON.parse(untimed.find(row=>row[11]==='route '+first.date)[12]),untimedStop=untimedRoute.stops.find(stop=>stop.sourceId===first.id);
 assert.deepEqual(adapter.describe(untimed).plan.find(stop=>stop.id===first.id),{...first,unscheduled:true});assert.equal(untimedStop.scheduleState.skipped,false);assert.equal(untimedStop.scheduleState.unscheduled,true);assert.deepEqual(untimedStop.timing,{start:first.start,minutes:first.minutes});
 const travelContent=route=>route.journey.map(({sourceOrder,...group})=>group);
 assert.deepEqual(travelContent(untimedRoute),travelContent(skipRoute),'Untimed restored activities do not acquire approach/departure journeys');
 for(const group of untimedRoute.journey.filter(group=>group.placement==='before'))assert.equal(untimedRoute.stops.find(stop=>stop.sourceOrder===group.sourceOrder).sourceId,skipRoute.stops.find(stop=>stop.sourceOrder===skipRoute.journey.find(previous=>previous.id===group.id).sourceOrder).sourceId,'Reordered reference cards retain the same actual travel destination');
 assert.equal(feed(untimed,'example',source(rows),true).data.days.length,2,'Normal runtime feed preserves an explicitly untimed restored activity');
 const assigned=apply(untimed,[{id:first.id,kind:'time',date:first.date,start:'15:00',minutes:first.minutes}]);assert.equal(adapter.describe(assigned).plan.find(stop=>stop.id===first.id).unscheduled,undefined);assert.equal(adapter.describe(assigned).plan.find(stop=>stop.id===first.id).start,'15:00');
 for(const explicit of [false,true]){
  const rest=copy(rows),row=rest.find(row=>row[10]===first.id),routeRow=rest.find(row=>row[11]==='route '+first.date),route=JSON.parse(routeRow[12]);
  row[8]='Rest';row[29]='休息';if(explicit)route.stops.find(stop=>stop.sourceId===first.id).type=['Rest','休息'];routeRow[12]=JSON.stringify(route);
  assert.throws(()=>apply(rest,[{id:first.id,kind:'unschedule'}]),/Only attractions may be unscheduled/,'A flexible non-attraction cannot become an untimed attraction, whether its type is explicit or inherited');
 }
 // Planning-only inactive backup labels retain their source wording and no slot.
 const labelled=copy(untimed),labelRule=labelled.find(row=>row[11]==='itineraryRules'),labelRules=JSON.parse(labelRule[12]);
 labelRules.scheduling.v=2;labelRules.scheduling.mode='planning';labelRules.scheduling.preparedAt=labelRules.scheduling.verifiedAt;delete labelRules.scheduling.verifiedAt;
 labelRules.scheduling.links.forEach(link=>link.certainty='verified');labelRules.scheduling.stops.forEach(stop=>stop.availability='unknown');labelRule[12]=JSON.stringify(labelRules);
 const labelRow=labelled.find(row=>row[10]===first.id);labelRow[6]='Optional backup';labelRow[28]='可选备用';
 const labelRouteRow=labelled.find(row=>row[11]==='route '+first.date),labelRoute=JSON.parse(labelRouteRow[12]);labelRoute.stops.find(stop=>stop.sourceId===first.id).time=['Optional backup','可选备用'];labelRouteRow[12]=JSON.stringify(labelRoute);
 const checkLabel=prepared=>{const row=prepared.find(row=>row[10]===first.id),route=JSON.parse(prepared.find(row=>row[11]==='route '+first.date)[12]);assert.deepEqual([row[6],row[28]],['Optional backup','可选备用']);assert.deepEqual(route.stops.find(stop=>stop.sourceId===first.id).time,['Optional backup','可选备用']);};
 checkLabel(apply(labelled,[{id:other.id,kind:'skip'}]));
 checkLabel(apply(apply(labelled,[{id:other.id,kind:'skip'}]),[{id:other.id,kind:'restore'}]));
 const activeLabel=copy(rows);activeLabel.find(row=>row[11]==='itineraryRules')[12]=JSON.stringify(labelRules);activeLabel.find(row=>row[10]===first.id)[6]='Optional backup';
 assert.throws(()=>adapter.describe(activeLabel),/curated clocks|prepared schedule/,'Active labels never become valid timing aliases');
 const malformedLabel=copy(labelled);malformedLabel.find(row=>row[10]===first.id)[6]='25:99';assert.throws(()=>adapter.describe(malformedLabel),/curated clocks/,'Inactive labels cannot hide malformed numeric clocks');
 const verifiedLabel=copy(labelled);verifiedLabel.find(row=>row[11]==='itineraryRules')[12]=JSON.stringify(JSON.parse(rows.find(row=>row[11]==='itineraryRules')[12]));assert.throws(()=>adapter.describe(verifiedLabel),/curated clocks/,'Verified v1 does not accept nonclock aliases');
 const report=enforcePreservation(compareItineraries(source(rows),source(skipped)));assert.ok(report.changes.some(change=>change.kind==='deferred'));assert.equal(report.changes.filter(change=>change.destructive).length,0);
 assert.equal(feed(skipped,'example',source(rows),true).data.days.length,2,'Normal runtime feed accepts retained, evidence-backed journey changes');
 const restored=apply(skipped,[{id:first.id,kind:'restore'}]);assert.equal(adapter.describe(restored).plan.find(stop=>stop.id===first.id).skipped,false);
 const moved=apply(rows,[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]),movedSource=source(moved);
 assert.equal(movedSource.trips.example.days[0].stops.length,2);assert.equal(movedSource.trips.example.days[1].stops.length,4);assert.equal(movedSource.trips.example.days.flatMap(day=>day.stops).filter(stop=>stop.id===first.id).length,1);
 const movedStop=movedSource.trips.example.sections.route[other.date].stops.find(stop=>stop.sourceId===first.id);assert.equal(movedStop.scheduleState.originDate,first.date);assert.deepEqual(movedStop.guide,source(rows).trips.example.sections.route[first.date].stops[0].guide);
 for(let r=0;r<rows.length;r++)for(const column of [11,24,25,26,27,30,31])assert.equal(moved[r][column]??'',rows[r][column]??'','Co-located config/images/credits remain in their original cells');
 const preservation=enforcePreservation(compareItineraries(source(rows),movedSource));assert.equal(preservation.changes.filter(change=>change.destructive).length,0);
 const reordered=apply(rows,[{id:first.id,kind:'time',date:first.date,start:'15:00',minutes:60}]);assert.equal(source(reordered).trips.example.days[0].stops[1].id,first.id,'Same-day activity can move after lunch');
 const broughtForward=apply(rows,[{id:other.id,kind:'time',date:first.date,start:'15:00',minutes:60}]);assert.equal(source(broughtForward).trips.example.days[0].stops.filter(stop=>stop.id===other.id).length,1);
 const back=apply(moved,[{id:first.id,kind:'time',date:first.date,start:first.start,minutes:first.minutes}]);assert.equal(adapter.describe(back).stops.find(stop=>stop.id===first.id).originDate,first.date,'Home date survives repeated moves');
 const publicData=projectExport(movedSource);assert.equal(publicData.trips.example.sections.itineraryRules.schedulingRoutes,undefined);assert.equal(publicData.trips.example.sections.route[other.date].stops.find(stop=>stop.sourceId===first.id).scheduleState.originDate,first.date);
 for(const operation of [{id:'stop-0-1',kind:'skip'},{id:'stop-0-2',kind:'time',date:other.date,start:'20:00',minutes:60},{id:first.id,kind:'time',date:other.date,start:'12:15',minutes:60}])assert.throws(()=>apply(rows,[operation]));
 const missing=copy(rows),mr=missing.find(row=>row[11]==='itineraryRules'),mc=JSON.parse(mr[12]);mc.schedulingRoutes=mc.schedulingRoutes.filter(item=>!(item.date===first.date&&item.from==='hotel'&&item.to==='stop-0-1'));mr[12]=JSON.stringify(mc);assert.throws(()=>apply(missing,[{id:first.id,kind:'skip'}]),/Replacement journey/);
 const corrupt=copy(moved);corrupt.find(row=>row[10]===first.id)[9]='Unrequested new prose';assert.throws(()=>adapter.validate(rows,corrupt),/immutable/);
 const removed=copy(skipped),rr=removed.find(row=>row[11]==='itineraryRules'),rc=JSON.parse(rr[12]);rc.schedulingRoutes=rc.schedulingRoutes.filter(item=>item.journey.id!==source(rows).trips.example.sections.route[first.date].journey[0].id);rr[12]=JSON.stringify(rc);assert.throws(()=>enforcePreservation(compareItineraries(source(rows),source(removed))),/Unapproved/,'Inactive old route content cannot be silently deleted');
 for(const [mutate,pattern]of [
  [config=>{config.schedulingRoutes[0].unexpected=true;},/field/],
  [config=>{config.schedulingRoutes[0].journey.legs[0].unexpected=true;},/field/],
  [config=>{config.schedulingRoutes[0].journey.legs[0].map='http://example.org/';},/HTTPS/],
  [config=>{config.schedulingRoutes[0].journey.id=config.schedulingRoutes[1].journey.id;},/Duplicate/],
  [config=>{config.schedulingRoutes[0].journey.legs[0].from=['Wrong endpoint','错误起点'];},/endpoint|prepared schedule/],
  [config=>{config.scheduling.validUntil='2021-01-01T00:00:00Z';},/expired/]
 ]){const invalid=copy(rows),row=invalid.find(row=>row[11]==='itineraryRules'),config=JSON.parse(row[12]);mutate(config);row[12]=JSON.stringify(config);assert.throws(()=>adapter.describe(invalid),pattern);}
 const forged=copy(skipped),forgedConfig=forged.find(row=>row[11]==='itineraryRules'),forgedRules=JSON.parse(forgedConfig[12]);forgedRules.schedulingRoutes[0].journey.note=['Different archived text','不同存档文字'];forgedConfig[12]=JSON.stringify(forgedRules);
 assert.throws(()=>enforcePreservation(compareItineraries(source(rows),source(forged))),/Unapproved/,'Modified archived prose does not authorize a removed journey');
 const newOrigin=copy(moved),newRouteRow=newOrigin.find(row=>row[11]==='route '+other.date),newRoute=JSON.parse(newRouteRow[12]);newRoute.stops.find(stop=>stop.sourceId===first.id).scheduleState.originDate=other.date;newRouteRow[12]=JSON.stringify(newRoute);
 assert.throws(()=>adapter.validate(moved,newOrigin),/immutable/);assert.throws(()=>enforcePreservation(compareItineraries(movedSource,source(newOrigin))),/Unapproved/,'An original-day reference cannot be rewritten');
 const fixed=copy(rows),fixedRow=fixed.find(row=>row[11]==='itineraryRules'),fixedRules=JSON.parse(fixedRow[12]);fixedRules.scheduling.stops[0].kind='fixed';fixedRow[12]=JSON.stringify(fixedRules);
 const fixedRouteRow=fixed.find(row=>row[11]==='route '+first.date),fixedRoute=JSON.parse(fixedRouteRow[12]);
 fixedRoute.stops[0].leg={title:['Booked transfer','已订接送'],preview:['Retained transfer instructions','保留接送说明']};fixedRouteRow[12]=JSON.stringify(fixedRoute);
 const retainedLeg=copy(fixedRoute.stops[0].leg),fixedPlan=factory('example',true).describe(fixed).plan[0];
 const movedAroundFixed=apply(fixed,[{id:other.id,kind:'time',date:first.date,start:'15:00',minutes:60}]);
 assert.deepEqual(source(movedAroundFixed).trips.example.sections.route[first.date].stops.find(stop=>stop.sourceId===first.id).leg,retainedLeg);
 assert.deepEqual(factory('example',true).describe(movedAroundFixed).plan.find(stop=>stop.id===first.id),fixedPlan,'Neighbor moves must retain fixed transfer date, clock and duration');
 const skippedAroundFixed=apply(movedAroundFixed,[{id:other.id,kind:'skip'}]);
 assert.deepEqual(source(skippedAroundFixed).trips.example.sections.route[first.date].stops.find(stop=>stop.sourceId===first.id).leg,retainedLeg);
 const forgedFixed=copy(skippedAroundFixed),forgedRow=forgedFixed.find(row=>row[11]==='route '+first.date),forgedRoute=JSON.parse(forgedRow[12]);forgedRoute.stops.find(stop=>stop.sourceId===first.id).leg.preview=['Changed transfer','修改接送'];forgedRow[12]=JSON.stringify(forgedRoute);
 assert.throws(()=>factory('example',true).validate(skippedAroundFixed,forgedFixed),/immutable/);
 const unsafeLeg=copy(rows),unsafeRow=unsafeLeg.find(row=>row[11]==='route '+first.date),unsafeRoute=JSON.parse(unsafeRow[12]);unsafeRoute.stops[0].leg=retainedLeg;unsafeRow[12]=JSON.stringify(unsafeRoute);
 assert.throws(()=>factory('example',true).describe(unsafeLeg),/Movable embedded transfer/,'An embedded leg does not make flexible transport safe');
 assert.throws(()=>apply(fixed,[{id:first.id,kind:'skip'}]),/Fixed/);assert.throws(()=>apply(fixed,[{id:first.id,kind:'time',date:first.date,start:'09:30',minutes:60}]),/Fixed/);
 // Actual transaction engine: move and scoped Undo, preserving a newer finance
 // edit outside the affected cells. All state stays in the original source.
 const state={rows:copy(rows),history:[]},storage={guard(){},read:()=>copy(state.rows),history:()=>copy(state.history),prepare:record=>state.history.push(copy(record)),assertLiteral(){},abort:record=>{state.history.find(item=>item.id===record.id).state='aborted';},commit:record=>{state.rows=patch(state.rows,record.writes);state.history.find(item=>item.id===record.id).state='committed';}};
 const request={v:1,trip:'example',attempt:'synthetic-flex-move-0001',before:digest(rows),action:{kind:'apply',operations:[{id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60}]}};
 run(storage,adapter,request,'authenticated-editor');const finance=state.rows.find(row=>row[11]==='finances'),financeData=JSON.parse(finance[12]);financeData.byCategory.Activities+=100;finance[12]=JSON.stringify(financeData);
 run(storage,adapter,{v:1,trip:'example',attempt:'synthetic-flex-undo-0001',before:digest(state.rows),action:{kind:'undo',transaction:request.attempt}},'second-authenticated-editor');assert.equal(adapter.describe(state.rows).plan.find(stop=>stop.id===first.id).date,first.date);assert.equal(JSON.parse(state.rows.find(row=>row[11]==='finances')[12]).byCategory.Activities,financeData.byCategory.Activities);
 console.log('Flexible canonical-source scheduling passed: whole-group retained skip/restore, both-direction day moves, reorder/linked journeys, original references, exact content and co-located cell preservation, normal feed compatibility, missing-route refusal, immutable inputs, atomic transaction and compensating Undo. Real-trip preparation and browser activation remain separate.');
}
module.exports={fixture,apply};
