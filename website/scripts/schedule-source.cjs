// Conservative production adapter: SAME-DAY time changes only.
// Skip/day moves need prepared replacement journey content, not numeric links.
const assert=require('node:assert/strict');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const kernel=require('./schedule-constraints.cjs'),scopeHelper=require('./schedule-scope.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
function clock(value){assert.ok(Number.isSafeInteger(value)&&value>=0&&value<1440,'Journey clock crosses day boundary');return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');}
function edgeClocks(edge,plan){
 const from=plan.find(stop=>stop.id===edge.departFrom),to=plan.find(stop=>stop.id===edge.departTo);
 const departure=edge.departTerminal?minute(from.start)+from.minutes:minute(to.start)-edge.departLink.minutes;
 const tail=plan.find(stop=>stop.id===edge.returnFrom),destination=plan.find(stop=>stop.id===edge.to);
 return {start:clock(departure),arrival:edge.hasArrival?clock(edge.terminal?minute(tail.start)+tail.minutes+edge.returnLink.minutes:minute(destination.start)):null};
}
function read(rows,trip,policy,now){
 const imported=importTrip(rows,trip),source={trips:{[trip]:imported}};
 checkPrivacy(projectExport(source),{includePublicFlightDetails:policy===true});
 assert.equal(imported.sections.overview?.timelineTiming,'planned','Prepare the full day timeline before direct saves');
 const originalRules=imported.sections.itineraryRules?.scheduling,originalBindings=imported.sections.itineraryRules?.schedulingJourneys,scope=scopeHelper.partition(imported);
 let rules=originalRules,bindings=originalBindings;assert.ok(!rules?.containedMeals,'Contained meals require the structural adapter');
 assert.ok(rules&&bindings,'Verified constraints and explicit journey bindings are required');assert.ok(!kernel.planning(rules),'Planning edits require the coordinated flexible adapter');kernel.validateJourneys(bindings);
 if(imported.sections.itineraryRules.schedulingScope?.v===2)assert.ok(bindings.every(binding=>scope.supportedDates.includes(binding.date)&&[binding.from,binding.to,...(binding.through??[])].every(id=>!scope.protectedIds.includes(id))),'Journey binding references a read-only date or stop');
 const records=[],routes=[],presentations=new Map();
 scopeHelper.assertCoverage(imported,rules);
 for(const day of imported.days.filter(day=>scope.supportedDates.includes(day.date))){
  const matches=rows.map((row,index)=>({row,index})).filter(item=>item.row[11]==='route '+day.date);
  assert.equal(matches.length,1,'Missing unique route configuration');
  const route=JSON.parse(matches[0].row[12]),base=rows.map((row,index)=>({row,index})).filter(item=>item.row[0]===day.date);
  assert.ok(!imported.sections.arrival[day.date],'Arrival layouts need explicit scheduling integration');
  const sourceRecords=[],seenBase=new Set(),partIds=new Set();
  for(const [index,overlay] of (route.stops??[]).entries()){
   const item=base.find(item=>item.row[10]&&item.row[10]===overlay.sourceId);
   assert.ok(item&&Number(item.row[5])===overlay.sourceOrder,'Every stop needs a unique explicit source binding');
   const first=!seenBase.has(overlay.sourceId);seenBase.add(overlay.sourceId);
   if(first)assert.equal(overlay.sourcePart,undefined,'The primary source card must precede its split parts');
   else assert.match(overlay.sourcePart??'',/^[a-z][a-z0-9-]{0,39}$/,'Split cards require stable source parts');
   const id=first?overlay.sourceId:overlay.sourceId+'-part-'+overlay.sourcePart;
   assert.ok(!partIds.has(id),'Duplicate split-card identity');partIds.add(id);
   const constraint=rules.stops.find(stop=>stop.id===id);assert.ok(constraint,'Missing stop constraints');
   assert.equal(constraint.parallelGroup,overlay.parallelGroup,'Parallel card and constraint groups disagree');
   assert.ok(!overlay.leg||['fixed','transfer'].includes(constraint.kind),'Embedded transfers must remain fixed until their clocks are explicitly integrated');
   const type=[item.row[8],item.row[29],overlay.type].flat().join(' ');
   if(/flight|transit|transfer|hotel|stay|航班|交通|接送|酒店|住宿/i.test(type))assert.ok(['fixed','transfer'].includes(constraint.kind),'Flights, transport and hotel anchors must have fixed constraints');
   if(/food|meal|用餐/i.test(type))assert.ok(['lunch','dinner','fixed'].includes(constraint.kind),'Food cannot become flexible sightseeing');
   if(overlay.meal)assert.ok(constraint.kind===overlay.meal||overlay.meal==='breakfast'&&constraint.kind==='fixed','Meal kind conflicts with constraints');
   else assert.ok(!['lunch','dinner'].includes(constraint.kind),'Meal constraint needs an explicit meal card');
   const labels=[...(first?[item.row[6],item.row[28]]:[]),...(overlay.time===undefined?[]:Array.isArray(overlay.time)?overlay.time:[overlay.time])];
   assert.ok(labels.length,'A split card needs its own prepared clock aliases');
   assert.ok(labels.every(label=>typeof label==='string'&&/^\d{2}:\d{2}(?:[–-]\d{2}:\d{2})?$/.test(label)),'Curated/missing clocks need source preparation');
   const range=overlay.timing.start+'–'+clock(minute(overlay.timing.start)+overlay.timing.minutes);
   assert.ok(labels.every(label=>label===overlay.timing.start||label.replace('-','–')===range),'Source clocks disagree with prepared timing');
   const record={id,date:day.date,start:overlay.timing.start,minutes:overlay.timing.minutes,skipped:false,index:first?item.index:undefined,scheduleOrder:index+1,overlay,route,title:Array.isArray(overlay.title)?overlay.title:[item.row[7],item.row[20]],parallelGroup:overlay.parallelGroup};
   records.push(record);sourceRecords.push(record);
  }
  assert.equal(seenBase.size,base.length,'Every source stop must retain its primary card');
  // Keep meals in their original journey groups; IDs and clocks already exist
  // in the canonical source. No new dated rows, prose or meal widgets are added.
  const tokens=[],usedGroups=new Set();
  const addGroups=(placement,order,parallelGroup)=>{
   for(const group of (route.journey??[]).filter(group=>group.placement===placement&&(placement!=='before'||group.sourceOrder===order))){
    assert.ok(!usedGroups.has(group.id),'Repeated journey presentation');usedGroups.add(group.id);
    if(parallelGroup&&group.parallelGroup!==undefined)assert.equal(group.parallelGroup,parallelGroup,'Journey belongs to a different source branch');
    const lane=group.parallelGroup??parallelGroup;
    const meals=group.meals??[];
    const addMeals=placement=>{for(const meal of meals.filter(meal=>meal.placement===placement)){
     const constraint=rules.stops.find(stop=>stop.id===meal.id);
     assert.ok(constraint&&(constraint.kind===meal.kind||meal.kind==='breakfast'&&constraint.kind==='fixed'),'Journey meal needs matching explicit constraints');
     assert.equal(constraint.parallelGroup,lane,'Journey meal and constraint groups disagree');
     const record={id:meal.id,date:day.date,start:meal.timing.start,minutes:meal.timing.minutes,skipped:false,overlay:meal,route,title:meal.title,parallelGroup:lane};
     records.push(record);tokens.push({record,lane,ownerGroup:group});
    }};
    addMeals('before');tokens.push({group,lane});addMeals('after');
   }
  };
  addGroups('start');
  for(const record of sourceRecords){if(record.index!==undefined)addGroups('before',record.overlay.sourceOrder,record.parallelGroup);tokens.push({record,lane:record.parallelGroup});}
  addGroups('dinner');
  if(route.dinner){
   const dinner=route.dinner,constraint=rules.stops.find(stop=>stop.id===dinner.id);
   assert.ok(dinner.id&&dinner.timing&&constraint?.kind==='dinner','Separate dinner needs an explicit ID, timing and dinner constraints');
   assert.equal(constraint.parallelGroup,undefined,'Separate dinner choices are a shared group meal');
   assert.equal(dinner.suggestedStart,dinner.timing.start,'Dinner clock differs from prepared timing');
   const record={id:dinner.id,date:day.date,start:dinner.timing.start,minutes:dinner.timing.minutes,skipped:false,overlay:dinner,route,title:['Dinner','晚餐'],clockField:'suggestedStart'};
   records.push(record);tokens.push({record});
  }
  addGroups('end');assert.equal(usedGroups.size,route.journey?.length??0,'Unplaced journey group');
  presentations.set(day.date,tokens);
  routes.push({date:day.date,index:matches[0].index,route});
 }
 const plan=records.map(({id,date,start,minutes,skipped})=>({id,date,start,minutes,skipped}));
 rules=scopeHelper.derive(imported,{rules:originalRules,plan}).rules;bindings=originalBindings.filter(binding=>scope.supportedDates.includes(binding.date));kernel.validatePlan(plan,rules,now);
 assert.equal(new Set(records.map(record=>record.id)).size,records.length,'Duplicate source identity');
 const edges=[];
 for(const day of rules.days){
  const allTokens=presentations.get(day.date),lanes=[...new Set(allTokens.filter(token=>token.record).map(token=>token.lane).filter(Boolean))];
  assert.ok(allTokens.every(token=>!token.lane||lanes.includes(token.lane)),'Journey group lacks an explicit scheduled branch');
  for(const lane of lanes.length?lanes:[null]){
  const tokens=allTokens.filter(token=>!token.lane||token.lane===lane),stops=tokens.filter(token=>token.record).map(token=>token.record);
  assert.ok(stops.every((stop,index)=>!index||minute(stops[index-1].start)<minute(stop.start)),'Source order and clocks disagree');
  const points=[day.startPoint,...stops.map(stop=>stop.id),day.endPoint];
  const covered=new Set();
  for(const [index,token]of tokens.entries())if(token.group){
   const group=token.group,bound=bindings.filter(binding=>binding.date===day.date&&binding.id===group.id);
   assert.equal(bound.length,1,'Missing or ambiguous journey edge binding');const binding=bound[0];
   const owned=tokens.map((item,i)=>item.group===group||item.ownerGroup===group?i:-1).filter(i=>i>=0),first=binding.through?owned[0]:index,last=binding.through?owned.at(-1):index;
   const previous=tokens.slice(0,first).findLast(item=>item.record)?.record,next=tokens.slice(last+1).find(item=>item.record)?.record;
   const fromIndex=previous?points.indexOf(previous.id):0,toIndex=next?points.indexOf(next.id):points.length-1;
   const path=points.slice(fromIndex,toIndex+1);
   assert.ok(binding.from===path[0]&&binding.to===path.at(-1),'Journey binding conflicts with presentation');
   if(binding.through){assert.deepEqual(binding.through,tokens.filter(item=>item.ownerGroup===group).map(item=>item.record.id),'Journey meal path differs from source ownership');assert.deepEqual(path.slice(1,-1),binding.through,'Journey meal path is not contiguous');}
   for(let i=fromIndex+1;i<=toIndex;i++){assert.ok(!covered.has(i),'Multiple journey groups overlap one scheduling edge');covered.add(i);}
   const departFrom=tokens.slice(0,index).findLast(item=>item.record)?.record.id??day.startPoint,departRecord=tokens.slice(index+1).find(item=>item.record)?.record,departTo=departRecord?.id??day.endPoint,departIndex=departRecord?points.indexOf(departRecord.id):points.length-1;
   const departLink=rules.links.find(link=>link.date===day.date&&link.from===departFrom&&link.to===departTo);assert.ok(departLink,'Verified departure allowance missing');
   // Before-journey meals stay at the prior location unless a separate source
   // journey explicitly represents their travel. Never hide transport there.
   if(binding.through)for(let i=fromIndex+1;i<departIndex;i++)assert.equal(rules.links.find(link=>link.date===day.date&&link.from===points[i-1]&&link.to===points[i])?.minutes,0,'Before-journey meal transport needs separate integration');
   const terminal=toIndex===points.length-1,returnFrom=points[toIndex-1],returnLink=rules.links.find(link=>link.date===day.date&&link.from===returnFrom&&link.to===binding.to);
   const edge={group,from:binding.from,to:binding.to,path,departFrom,departTo,departTerminal:departTo===day.endPoint,departLink,terminal,returnFrom,returnLink,hasArrival:terminal||group.suggestedArrival!==undefined};
   const {start,arrival}=edgeClocks(edge,plan);
   assert.equal(group.suggestedStart,start,'Existing journey clock needs source coordination');
   if(arrival!==null)assert.equal(group.suggestedArrival,arrival,'Existing hotel arrival clock needs source coordination');
   const prior=edges.find(edge=>edge.group===group);
   if(prior){assert.ok(prior.start===start&&prior.arrival===arrival&&digest(prior.path)===digest(path),'Shared journey differs across parallel branches');}
   else edges.push({...edge,start,arrival});
  }
  for(let i=1;i<points.length;i++){
   const link=rules.links.find(link=>link.date===day.date&&link.from===points[i-1]&&link.to===points[i]);assert.ok(link,'Verified route allowance missing');
   if(!covered.has(i))assert.equal(link.minutes,0,'Nonzero travel needs a bound source journey');
  }
  }
 }
 assert.equal(bindings.length,edges.length,'Unused scheduling journey bindings');
 return {source,imported,rules,originalRules,originalBindings,scope,records,routes,plan,edges};
}
function factory(trip,policy=false,now=Date.now()){
 function validate(before,after){
  const old=read(before,trip,policy,now),next=read(after,trip,policy,now);
  // Fixed/transfer schedules never change, including on a compensating Undo.
  for(const stop of old.plan){const other=next.plan.find(item=>item.id===stop.id),kind=old.rules.stops.find(item=>item.id===stop.id).kind;
   assert.equal(other?.date,stop.date,'Cross-day source adapter not yet enabled');
   if(['fixed','transfer'].includes(kind))assert.deepEqual(other,stop,'Fixed booking or transfer changed');
  }
  assert.deepEqual(old.originalRules,next.originalRules,'Scheduling constraints cannot be edited by the app');assert.deepEqual(old.originalBindings,next.originalBindings,'Scheduling journey bindings cannot be edited by the app');
  scopeHelper.assertImmutable(before,old.imported,after,next.imported,old.scope);
  for(const edge of next.edges){assert.equal(edge.group.suggestedStart,edge.start,'Journey clock is not coordinated');if(edge.arrival!==null)assert.equal(edge.group.suggestedArrival,edge.arrival,'Hotel arrival clock is not coordinated');}
  // Only clocks may differ. This independently protects all immutable content,
  // source-only booking fields, optional plans, guides, images and financial data.
  const scrub=rows=>{const copy=clone(rows);for(const row of copy){if(old.scope.supportedDates.includes(row[0])){row[6]='';row[28]='';}if(old.scope.supportedDates.includes(row[14])){row[16]='';row[17]='';}if(String(row[11]).startsWith('route ')&&old.scope.supportedDates.includes(row[11].slice(6))){const route=JSON.parse(row[12]);for(const stop of route.stops){delete stop.timing;delete stop.time;}for(const group of route.journey){delete group.suggestedStart;delete group.suggestedArrival;for(const meal of group.meals??[])delete meal.timing;}if(route.dinner){delete route.dinner.timing;delete route.dinner.suggestedStart;}row[12]=JSON.stringify(route);}}return copy;};
  assert.equal(digest(scrub(before)),digest(scrub(after)),'Schedule edit altered immutable source content');
  enforcePreservation(compareItineraries(old.source,next.source));
 }
 return {
  describe(rows){const current=read(rows,trip,policy,now);return {v:1,sourceRevision:digest(rows),mode:'same_day_time',...(current.scope.scoped?{supportedDates:current.scope.supportedDates,protectedDates:current.scope.protectedDates}:{}),plan:current.plan,stops:current.records.map(record=>({id:record.id,date:record.date,title:record.title,kind:current.rules.stops.find(stop=>stop.id===record.id).kind,mealException:current.rules.stops.find(stop=>stop.id===record.id).mealException,minimumMinutes:current.rules.stops.find(stop=>stop.id===record.id).minimumMinutes,windows:current.rules.stops.find(stop=>stop.id===record.id).windows.filter(window=>window.date===record.date)})),fixed:current.rules.stops.filter(stop=>['fixed','transfer'].includes(stop.kind)).map(stop=>stop.id)};},
  prepare(rows,operations){
   const before=read(rows,trip,policy,now);scopeHelper.assertOperations(before.scope,operations);
   for(const operation of operations){assert.equal(operation.kind,'time','Skip/restore needs prepared replacement routes');assert.equal(operation.date,before.plan.find(stop=>stop.id===operation.id)?.date,'Cross-day moves need prepared replacement routes');}
   const result=kernel.prepare(before.plan,before.rules,{v:1,before:digest({plan:before.plan,rules:before.rules}),operations},now),next=clone(rows);
   for(const target of before.records){const changed=result.plan.find(stop=>stop.id===target.id);if(changed.start===target.start&&changed.minutes===target.minutes)continue;
    const range=changed.start+'–'+clock(minute(changed.start)+changed.minutes);
    if(target.index!==undefined){const row=next[target.index];row[6]=range;row[28]=range;}
    target.overlay.timing={start:changed.start,minutes:changed.minutes};if(target.overlay.time!==undefined)target.overlay.time=Array.isArray(target.overlay.time)?[range,range]:range;
    if(target.clockField)target.overlay[target.clockField]=changed.start;
    if(target.scheduleOrder!==undefined)for(const schedule of next)if(schedule[14]===target.date&&Number(schedule[15])===target.scheduleOrder){schedule[16]=changed.start;schedule[17]=changed.minutes;}
   }
   // Recompute from new stop clocks, never from a guessed duration/map label.
   for(const route of before.routes){
    for(const group of route.route.journey){
     const edge=before.edges.find(item=>item.group===group),clocks=edgeClocks(edge,result.plan);
     group.suggestedStart=clocks.start;if(clocks.arrival!==null)group.suggestedArrival=clocks.arrival;
    }
    next[route.index][12]=JSON.stringify(route.route);
   }
   validate(rows,next);
   const writes=[];for(let r=0;r<rows.length;r++)for(let c=0;c<Math.max(rows[r].length,next[r].length);c++)if(digest(rows[r][c]??'')!==digest(next[r][c]??''))writes.push({row:r,column:c,before:rows[r][c]??'',value:next[r][c]??''});
   return {writes};
  },validate,
  validateUndo(before,after){validate(before,after);}
 };
}
module.exports={factory};
