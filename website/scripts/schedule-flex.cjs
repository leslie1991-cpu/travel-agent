// Source adapter for evidence-prepared, uniquely bound flexible itineraries.
// Mutates canonical dated fields only; co-located config/image cells stay put.
const assert=require('node:assert/strict');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const kernel=require('./schedule-constraints.cjs'),scopeTools=require('./schedule-scope.cjs');
const {validate:validateRoutes,journeys}=require('./schedule-routes.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
function clock(value){assert.ok(Number.isSafeInteger(value)&&value>=0&&value<1440,'Revised journey crosses the day boundary');return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');}
const core=group=>{const {placement,sourceOrder,suggestedStart,suggestedArrival,...rest}=group;return rest;};
const overlayCore=stop=>{const {sourceOrder,timing,time,scheduleState,...rest}=stop;return rest;};
const stopColumns=[6,7,8,9,10,20,21,28,29],dayColumns=[0,1,2,3,4,18,19];
const literal=(row,column)=>row[column]??'';
function bindingId(imported,date,entry,label){
 const day=imported.days.find(day=>day.date===date),stop=entry.sourceId?day?.stops.find(stop=>stop.id===entry.sourceId):day?.stops[entry.sourceOrder-1];
 assert.ok(stop?.id,'Unknown '+label+' stable source binding');return stop.id;
}
function stepBindings(state){
 const index=state.rows.findIndex(row=>row[11]==='estimatedSteps');if(index<0)return {index,entries:[]};
 const value=JSON.parse(state.rows[index][12]),entries=[];
 for(const [date,items]of Object.entries(value.perStopByDate??{}))for(const entry of items){const id=bindingId(state.imported,date,entry,'step estimate');assert.ok(!entries.some(item=>item.id===id),'Duplicate stable step estimate');entries.push({id,entry,date});}
 return {index,value,entries};
}
function optionalBindings(state){
 const ids=[];for(const {date,route}of state.routes)for(const sourceOrder of route.walkingPlan?.optionalSourceOrders??[]){const id=bindingId(state.imported,date,{sourceOrder},'optional walking stop');assert.ok(!ids.includes(id),'Duplicate optional walking identity');ids.push(id);}return ids.sort();
}
function withoutOptionalBindings(value){
 if(value.walkingPlan){delete value.walkingPlan.optionalSourceOrders;if(!Object.keys(value.walkingPlan).length)delete value.walkingPlan;}
 return value;
}
function preservationSource(state){
 const source=copy(state.source);
 for(const trip of Object.values(source.trips))for(const [date,route]of Object.entries(trip.sections.route??{})){
  withoutOptionalBindings(route);
  const rules=trip.sections.itineraryRules?.scheduling;if(!kernel.planning(rules))continue;
  const day=rules.days.find(day=>day.date===date);
  for(const group of route.journey??[]){
   if(group.placement!=='end'||group.suggestedArrival===undefined)continue;
   const template=trip.sections.itineraryRules.schedulingRoutes?.find(item=>item.date===date&&item.journey.id===group.id),path=template&&require('./schedule-routes.cjs').path(template),link=path&&rules.links.find(link=>link.date===date&&link.from===path.at(-2)&&link.to===path.at(-1));
   // A changed path may invalidate this displayed estimate. Its exact original
   // clock and path must remain in the immutable prepared source catalog.
   if(template?.to===day?.endPoint&&link?.certainty==='unknown'&&link.minutes===null&&template.sourceTiming?.suggestedArrival===group.suggestedArrival&&digest(require('./schedule-routes.cjs').content(group))===digest(require('./schedule-routes.cjs').content(template.journey)))delete group.suggestedArrival;
  }
 }
 return source;
}
function load(rows,trip,policy,now,{storedAssetPaths}={}){
 const imported=importTrip(rows,trip,{storedAssetPaths}),source={trips:{[trip]:imported}};
 checkPrivacy(projectExport(source),{includePublicFlightDetails:policy===true});
 assert.equal(imported.sections.overview?.timelineTiming,'planned','Complete timeline source preparation is required');
 let rules=imported.sections.itineraryRules?.scheduling,templates=imported.sections.itineraryRules?.schedulingRoutes;
 const scope=scopeTools.partition(imported);
 assert.ok(rules&&templates,'Verified scheduling constraints and route alternatives are required');validateRoutes(templates,{rules});
 scopeTools.assertCoverage(imported,rules);kernel.containedSource(imported);
 const records=[],routes=[],slots=[],days=new Map(),fixedParts={};
 for(const day of imported.days){
  if(!scope.supportedDates.includes(day.date))continue;
  const dated=rows.map((row,index)=>({row,index})).filter(item=>item.row[0]===day.date);
  const configs=rows.map((row,index)=>({row,index})).filter(item=>item.row[11]==='route '+day.date);assert.equal(configs.length,1,'A unique day route is required');
  const route=JSON.parse(configs[0].row[12]);
  assert.ok(!imported.sections.arrival[day.date],'Arrival anchors require explicit integration');
  assert.ok(route.stops?.length>=dated.length,'Unbound source stops require explicit integration');
  const dayMeta=dated[0].row;
  for(const item of dated)for(const column of dayColumns)assert.equal(literal(item.row,column),literal(dayMeta,column),'Inconsistent day metadata needs source review');
  days.set(day.date,{meta:dayMeta,recommendation:day.recommendation??null});
  const seenSources=new Set();
  for(const stop of route.stops){
   const item=dated.find(item=>item.row[10]===stop.sourceId),first=!seenSources.has(stop.sourceId);
   assert.ok(item&&Number(item.row[5])===stop.sourceOrder,'Every flexible source record needs one explicit binding');
   if(first){assert.equal(stop.sourcePart,undefined,'Primary source card must precede split parts');slots.push(item.index);}
   else assert.match(stop.sourcePart??'',/^[a-z][a-z0-9-]{0,39}$/,'Split cards require stable source parts');
   seenSources.add(stop.sourceId);
   const id=first?stop.sourceId:stop.sourceId+'-part-'+stop.sourcePart,constraint=rules.stops.find(stop=>stop.id===id);
   if(!first)fixedParts[id]=stop.sourceId;
   assert.ok(constraint,'Missing stop constraints');assert.equal(stop.parallelGroup,constraint.parallelGroup,'Parallel card and constraint groups disagree');
   if(stop.parallelGroup)assert.ok(['fixed','transfer'].includes(constraint.kind),'Flexible parallel content needs source integration');
   // Retain an embedded fixed transfer verbatim. Its verified duration/window
   // and all adjacent prepared routes remain subject to the ordinary engine.
   // A flexible card carrying transport cannot safely change its own leg.
   assert.ok(!stop.leg||['fixed','transfer'].includes(constraint.kind),'Movable embedded transfer content needs source integration');
   const type=[item.row[8],item.row[29],stop.type].flat().join(' ');
   if(/flight|transit|transfer|hotel|stay|航班|交通|接送|酒店|住宿/i.test(type))assert.ok(['fixed','transfer'].includes(constraint.kind),'Transport and hotel anchors must be fixed by source constraints');
   if(stop.meal)assert.equal(constraint.kind,stop.meal,'Meal kind differs from source constraints');
   else assert.ok(!['lunch','dinner'].includes(constraint.kind),'Meals require explicit meal bindings');
   if(/food|meal|用餐/i.test(type))assert.ok(['lunch','dinner','fixed'].includes(constraint.kind),'Food cannot become movable sightseeing');
   const origin=stop.scheduleState?.originDate??day.date;
   assert.ok(imported.days.some(day=>day.date===origin),'Original day is not part of this trip');
   const labels=[...(first?[item.row[6],item.row[28]]:[]),...(stop.time===undefined?[]:Array.isArray(stop.time)?stop.time:[stop.time])];
   assert.ok(labels.length,'A split card needs its own prepared clock aliases');
   const inactivePlanning=kernel.planning(rules)&&Boolean(stop.scheduleState?.skipped||stop.scheduleState?.unscheduled);
   assert.ok(labels.every(value=>typeof value==='string'&&(/^(?:[01]\d|2[0-3]):[0-5]\d(?:[–-](?:[01]\d|2[0-3]):[0-5]\d)?$/.test(value)||inactivePlanning&&value.trim()&&!/\d{1,2}:/.test(value))),'Preserve curated clocks through source review');
   records.push({id,date:day.date,start:stop.timing.start,minutes:stop.timing.minutes,skipped:stop.scheduleState?.skipped??false,...(stop.scheduleState?.unscheduled?{unscheduled:true}:{}),origin,row:item.row,index:item.index,overlay:stop,splitPart:!first});
  }
  assert.equal(seenSources.size,dated.length,'Every source row needs a retained primary card');
  for(const group of route.journey??[])for(const meal of group.meals??[]){
   const constraint=rules.stops.find(stop=>stop.id===meal.id);
   assert.ok(constraint&&(constraint.kind===meal.kind||meal.kind==='breakfast'&&constraint.kind==='fixed'),'Journey meal needs matching explicit constraints');
   assert.equal(constraint.parallelGroup,group.parallelGroup,'Journey meal and constraint groups disagree');
   records.push({id:meal.id,date:day.date,start:meal.timing.start,minutes:meal.timing.minutes,skipped:false,origin:day.date,overlay:meal,journeyMeal:true});
  }
  if(route.dinner){
   const dinner=route.dinner,constraint=rules.stops.find(stop=>stop.id===dinner.id);
   assert.ok(dinner.id&&dinner.timing&&constraint?.kind==='dinner','Separate dinner needs an explicit ID, timing and dinner constraints');
   assert.equal(constraint.parallelGroup,undefined,'Separate dinner is a shared meal');
   assert.equal(dinner.suggestedStart,dinner.timing.start,'Dinner clock differs from prepared timing');
   assert.ok(records.filter(record=>record.date===day.date&&!record.skipped&&!record.unscheduled).every(record=>minutes(record.start)<minutes(dinner.timing.start)),'Separate dinner must follow the active source cards');
   records.push({id:dinner.id,date:day.date,start:dinner.timing.start,minutes:dinner.timing.minutes,skipped:false,origin:day.date,overlay:dinner,separateDinner:true});
  }
  routes.push({date:day.date,index:configs[0].index,route});
 }
 const plan=records.map(({id,date,start,minutes,skipped,unscheduled})=>({id,date,start,minutes,skipped,...(unscheduled?{unscheduled:true}:{})}));
 ({rules,templates}=scopeTools.derive(imported,{rules,plan,templates}));
 const warnings=kernel.validatePlan(plan,rules,now);assert.equal(new Set(records.map(record=>record.id)).size,records.length,'Stop IDs must be unique across the trip');
 const labels=new Map();
 for(const template of templates){
  assert.ok(rules.days.some(day=>day.date===template.date)&&require('./schedule-routes.cjs').path(template).slice(1).every((to,i)=>rules.links.some(link=>link.date===template.date&&link.from===require('./schedule-routes.cjs').path(template)[i]&&link.to===to)),'Prepared route has no verified travel allowance');
  for(const [point,label]of [[template.from,template.journey.legs[0].from],[template.to,template.journey.legs.at(-1).to]]){
   const key=template.date+'/'+point;if(labels.has(key)){if(!kernel.planning(rules))assert.deepEqual(label,labels.get(key),'Prepared routes disagree about an endpoint');}else labels.set(key,label);
  }
 }
 const separateDinners=records.filter(record=>record.separateDinner).map(record=>record.id),journeyMeals=records.filter(record=>record.journeyMeal).map(record=>record.id),expected=journeys(plan,rules,templates,{separateDinners,fixedParts,journeyMeals});
 for(const route of routes)assert.deepEqual(route.route.journey,expected.get(route.date),'Active journey content or clocks do not match the prepared route graph');
 const scheduleSlots=rows.map((row,index)=>row[14]&&scope.supportedDates.includes(row[14])?index:-1).filter(index=>index>=0);
 assert.ok(!scheduleSlots.length||scheduleSlots.length===records.filter(record=>!record.separateDinner&&!record.journeyMeal).length,'Schedule aliases must cover every source stop or be absent');
 return {rows,imported,source,rules,templates,records,routes,slots:slots.sort((a,b)=>a-b),days,plan,warnings,scheduleSlots,separateDinners,fixedParts,journeyMeals,scope};
}
const orderFor=require('./schedule-routes.cjs').orderFor;
function semantic(state){
 const remaining=copy(state.rows),steps=stepBindings(state),optional=optionalBindings(state);
 for(const index of state.slots)for(const column of [...dayColumns,5,...stopColumns,22,23])remaining[index][column]='';
 for(const index of state.scheduleSlots)for(let column=14;column<18;column++)remaining[index][column]='';
 for(const route of state.routes){const value=withoutOptionalBindings(copy(route.route));delete value.stops;delete value.journey;delete value.scheduleAdjusted;if(value.dinner){delete value.dinner.timing;delete value.dinner.suggestedStart;}remaining[route.index][12]=JSON.stringify(value);}
 if(steps.index>=0){const value=copy(steps.value);delete value.perStopByDate;remaining[steps.index][12]=JSON.stringify(value);}
 // Pad source rows equivalently: the Sheets API omits trailing empty cells.
 for(const row of remaining)while(row.length&&row.at(-1)==='')row.pop();
 return {remaining,optional,protectedStepBindings:Object.fromEntries(Object.entries(steps.value?.perStopByDate??{}).filter(([date])=>state.scope.protectedDates.includes(date)).map(([date,entries])=>[date,copy(entries)])),steps:steps.entries.map(({id,entry,date})=>{const value=copy(entry),protectedDate=state.scope.protectedDates.includes(date);if(!protectedDate){delete value.sourceId;delete value.sourceOrder;}return {id,...(protectedDate?{date}:{}),value};}).sort((a,b)=>a.id.localeCompare(b.id)),days:state.imported.days.map(day=>({date:day.date,dayNumber:day.dayNumber,title:day.title,titleZh:day.titleZh,summary:day.summary,summaryZh:day.summaryZh,lodging:day.lodging,recommendation:day.recommendation??null})),
  stops:state.records.filter(record=>!record.separateDinner).map(record=>({id:record.id,origin:record.origin,raw:record.splitPart||record.journeyMeal?[]:stopColumns.filter(column=>![6,28].includes(column)).map(column=>literal(record.row,column)),overlay:overlayCore(record.overlay)})).sort((a,b)=>a.id.localeCompare(b.id))};
}
function factory(trip,policy=false,now=Date.now(),{storedAssetPaths}={}){
 return createAdapter(null);
 function createAdapter(choicesBaseline){
 const baseline=rows=>choicesBaseline?.rows===rows?choicesBaseline.state:null;
 function validate(before,after){
  const old=baseline(before)??load(before,trip,policy,now,{storedAssetPaths}),next=load(after,trip,policy,now,{storedAssetPaths});
  scopeTools.assertImmutable(before,old.imported,after,next.imported,old.scope);
  assert.equal(digest(semantic(old)),digest(semantic(next)),'Flexible scheduling changed immutable itinerary or source content');
  for(const stop of old.plan){const current=next.plan.find(item=>item.id===stop.id),kind=old.rules.stops.find(rule=>rule.id===stop.id).kind;
   if(['fixed','transfer'].includes(kind))assert.deepEqual(current,stop,'Fixed booking or essential transfer cannot change');
   if(kernel.contained(old.rules).has(stop.id))assert.deepEqual(current,stop,'Contained meal clocks cannot change');
   if(['lunch','dinner'].includes(kind))assert.ok(current.date===stop.date&&!current.skipped,'Daily meals cannot move dates or be skipped');
  }
  enforcePreservation(compareItineraries(preservationSource(old),preservationSource(next)));
 }
 const adapter={describe(rows){const state=load(rows,trip,policy,now,{storedAssetPaths});return {v:1,mode:'flexible',evidenceMode:kernel.planning(state.rules)?'planning':'verified',sourceRevision:digest(rows),...(state.scope.scoped?{supportedDates:state.scope.supportedDates,protectedDates:state.scope.protectedDates}:{}),plan:state.plan,warnings:state.warnings,
  stops:state.records.map(record=>{const rule=state.rules.stops.find(rule=>rule.id===record.id);return {id:record.id,date:record.date,originDate:record.origin,title:record.separateDinner?['Dinner','晚餐']:Array.isArray(record.overlay.title)?record.overlay.title:typeof record.overlay.title==='string'?[record.overlay.title,record.overlay.title]:[record.row[7],record.row[20]],kind:rule.kind,canEdit:!['fixed','transfer'].includes(rule.kind)&&!kernel.contained(state.rules).has(record.id),minimumMinutes:rule.minimumMinutes,mealException:rule.mealException,windows:rule.windows};}),fixed:state.rules.stops.filter(rule=>['fixed','transfer'].includes(rule.kind)).map(rule=>rule.id)};},
  prepare(rows,operations){
   const retained=baseline(rows),state=retained?{...copy({...retained,days:undefined}),days:new Map([...retained.days].map(([date,value])=>[date,copy(value)]))}:load(rows,trip,policy,now,{storedAssetPaths});scopeTools.assertOperations(state.scope,operations);
   const result=kernel.prepare(state.plan,state.rules,{v:1,before:digest({plan:state.plan,rules:state.rules}),operations},now),next=copy(rows);
   const groups=journeys(result.plan,state.rules,state.templates,{separateDinners:state.separateDinners,fixedParts:state.fixedParts,journeyMeals:state.journeyMeals}),ordered=[];
   const beforeTargets=new Map(state.imported.days.flatMap(day=>day.stops.map((stop,index)=>[stop.id,{date:day.date,order:index+1}])));
   for(const day of state.imported.days){
    if(!state.scope.supportedDates.includes(day.date))continue;
    const stops=result.plan.filter(stop=>stop.date===day.date&&!state.separateDinners.includes(stop.id)&&!state.journeyMeals.includes(stop.id)).sort(orderFor(state.rules)),route=state.routes.find(route=>route.date===day.date),metadata=state.days.get(day.date);
    if(route.route.dinner){const dinner=result.plan.find(stop=>stop.id===route.route.dinner.id);route.route.dinner.timing={start:dinner.start,minutes:dinner.minutes};route.route.dinner.suggestedStart=dinner.start;}
    let sourceOrder=0;
    route.route.stops=stops.map((stop,index)=>{
     const original=state.records.find(record=>record.id===stop.id),overlay=copy(original.overlay),range=stop.start+'–'+clock(minutes(stop.start)+stop.minutes);
     if(!original.splitPart)sourceOrder++;
     overlay.sourceOrder=sourceOrder;overlay.timing={start:stop.start,minutes:stop.minutes};const clocksChanged=stop.start!==original.start||stop.minutes!==original.minutes;if(clocksChanged&&overlay.time!==undefined)overlay.time=Array.isArray(overlay.time)?[range,range]:range;
     // Preserve the first home date through repeated moves, skips and restores.
     if(stop.skipped||stop.unscheduled||stop.date!==original.origin||original.overlay.scheduleState)overlay.scheduleState={originDate:original.origin,skipped:stop.skipped,...(stop.unscheduled?{unscheduled:true}:{})};
     ordered.push({stop,original,metadata,order:sourceOrder,range,clocksChanged,recommendation:index===0?metadata.recommendation:null});return overlay;
    });
    route.route.journey=groups.get(day.date);
    if(digest(state.plan.filter(stop=>stop.date===day.date))!==digest(result.plan.filter(stop=>stop.date===day.date)))route.route.scheduleAdjusted=true;
    next[route.index][12]=JSON.stringify(route.route);
   }
   for(const [i,item]of ordered.filter(item=>!item.original.splitPart).entries()){
    const row=next[state.slots[i]];for(const column of dayColumns)row[column]=literal(item.metadata.meta,column);
    for(const column of stopColumns)row[column]=literal(item.original.row,column);
    row[5]=item.order;if(item.clocksChanged){row[6]=item.range;row[28]=item.range;}row[22]=item.recommendation?.[0]??'';row[23]=item.recommendation?.[1]??'';
   }
   // Compare actual primary positions, not a retained estimate's legacy alias.
   // Build supported targets afresh so a missing primary cannot hide in the old map.
   const targets=new Map([...beforeTargets].filter(([,target])=>state.scope.protectedDates.includes(target.date)));
   for(const item of ordered.filter(item=>!item.original.splitPart)){
    assert.ok(beforeTargets.has(item.stop.id)&&!targets.has(item.stop.id),'Unknown or duplicate retained primary source');
    targets.set(item.stop.id,{date:item.stop.date,order:item.order});
   }
   assert.equal(targets.size,beforeTargets.size,'Primary source identity coverage changed');
   const changedTargets=new Set();
   for(const [id,before]of beforeTargets){const target=targets.get(id);assert.ok(target,'Primary source lost its retained identity');if(before.date!==target.date||before.order!==target.order)changedTargets.add(id);}
   const estimates=stepBindings(state);
   if(estimates.value?.perStopByDate){
    const grouped=Object.fromEntries(Object.keys(estimates.value.perStopByDate).map(date=>[date,[]]));
    for(const {id,entry,date}of estimates.entries){
     if(state.scope.protectedDates.includes(date)){grouped[date].push(copy(entry));continue;}
     const target=targets.get(id);assert.ok(target,'Step estimate lost its retained source');
     if(!changedTargets.has(id)){grouped[date].push(copy(entry));continue;}
     if(!grouped[target.date])grouped[target.date]=[];grouped[target.date].push({...entry,sourceId:id,...(entry.sourceOrder===undefined?{}:{sourceOrder:target.order})});
    }
    estimates.value.perStopByDate=grouped;next[estimates.index][12]=JSON.stringify(estimates.value);
   }
   const optional=optionalBindings(state),optionalDates=new Set();
   for(const id of optional)if(changedTargets.has(id)){optionalDates.add(beforeTargets.get(id).date);optionalDates.add(targets.get(id).date);}
   for(const route of state.routes){
    if(!optionalDates.has(route.date))continue;
    const value=JSON.parse(next[route.index][12]),orders=optional.filter(id=>targets.get(id)?.date===route.date).map(id=>targets.get(id).order).sort((a,b)=>a-b);
    if(value.walkingPlan?.optionalSourceOrders!==undefined||orders.length){if(!value.walkingPlan)value.walkingPlan={};value.walkingPlan.optionalSourceOrders=orders;next[route.index][12]=JSON.stringify(value);}
   }
   if(state.scheduleSlots.length)for(const [i,item]of ordered.entries()){const schedule=next[state.scheduleSlots[i]];schedule[14]=item.stop.date;schedule[15]=i-ordered.findIndex(value=>value.stop.date===item.stop.date)+1;schedule[16]=item.stop.start;schedule[17]=item.stop.minutes;}
   validate(rows,next);
   const writes=[];for(let r=0;r<rows.length;r++)for(let c=0;c<Math.max(rows[r].length,next[r].length);c++)if(digest(rows[r][c]??'')!==digest(next[r][c]??''))writes.push({row:r,column:c,before:rows[r][c]??'',value:next[r][c]??''});
   return {writes};
  },choiceValidator(rows){
   // Owned only by one choices request. Callers cannot mutate the retained
   // source, and every candidate still loads and validates its complete result.
   const ownedRows=copy(rows),ownedAdapter=createAdapter({rows:ownedRows,state:load(ownedRows,trip,policy,now,{storedAssetPaths})});
   return operations=>ownedAdapter.prepare(ownedRows,operations);
  },validate,validateUndo(before,after){validate(before,after);}
 };
 return adapter;
 }
}
module.exports={factory,journeys,core,readState:load,preservationSource};
