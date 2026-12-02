// Conservative production adapter: normalized SAME-DAY time changes only.
// Skip/day moves need prepared replacement journey content, not numeric links.
const assert=require('node:assert/strict');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const kernel=require('./schedule-constraints.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
function clock(value){assert.ok(Number.isSafeInteger(value)&&value>=0&&value<1440,'Journey clock crosses day boundary');return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');}
function read(rows,trip,policy,now){
 const imported=importTrip(rows,trip),source={trips:{[trip]:imported}};
 checkPrivacy(projectExport(source),{includePublicFlightDetails:policy===true});
 assert.equal(imported.sections.overview?.timelineTiming,'planned','Prepare the full day timeline before direct saves');
 const rules=imported.sections.itineraryRules?.scheduling,bindings=imported.sections.itineraryRules?.schedulingJourneys;
 assert.ok(rules&&bindings,'Verified constraints and explicit journey bindings are required');kernel.validateJourneys(bindings);
 const records=[],routes=[];
 assert.equal(imported.days.length,rules.days.length,'Constraints must cover every day');
 for(const day of imported.days){
  const matches=rows.map((row,index)=>({row,index})).filter(item=>item.row[11]==='route '+day.date);
  assert.equal(matches.length,1,'Missing unique route configuration');
  const route=JSON.parse(matches[0].row[12]),base=rows.map((row,index)=>({row,index})).filter(item=>item.row[0]===day.date);
  assert.equal(route.stops?.length,base.length,'Split or unbound stops need source preparation');
  assert.ok(!route.dinner,'Separate dinner choices need explicit scheduling integration');
  assert.ok(!(imported.sections.arrival[day.date]?.journey?.length),'Arrival journeys need explicit scheduling integration');
  for(const [index,item] of base.entries()){
   const overlay=route.stops[index],id=item.row[10];
   assert.ok(id&&overlay.sourceId===id&&overlay.sourceOrder===index+1&&Number(item.row[5])===index+1&&!overlay.sourcePart,'Every stop needs a unique explicit source binding');
   assert.ok(!overlay.parallelGroup&&!overlay.optional,'Parallel/optional branches need explicit scheduling integration');
   const constraint=rules.stops.find(stop=>stop.id===id);assert.ok(constraint,'Missing stop constraints');
   if(/flight|航班/i.test([item.row[8],item.row[29],overlay.type].flat().join(' ')))assert.ok(['fixed','transfer'].includes(constraint.kind),'Flights must have fixed constraints');
   if(overlay.meal)assert.equal(constraint.kind,overlay.meal,'Meal kind conflicts with constraints');
   else assert.ok(!['lunch','dinner'].includes(constraint.kind),'Meal constraint needs an explicit meal card');
   const labels=[item.row[6],item.row[28],...(overlay.time===undefined?[]:Array.isArray(overlay.time)?overlay.time:[overlay.time])];
   assert.ok(labels.every(label=>typeof label==='string'&&/^\d{2}:\d{2}(?:[–-]\d{2}:\d{2})?$/.test(label)),'Curated/missing clocks need source preparation');
   records.push({id,date:day.date,start:overlay.timing.start,minutes:overlay.timing.minutes,skipped:false,index:item.index,overlay,route});
  }
  routes.push({date:day.date,index:matches[0].index,route});
 }
 const plan=records.map(({id,date,start,minutes,skipped})=>({id,date,start,minutes,skipped}));kernel.validatePlan(plan,rules,now);
 const ordered=plan.filter(stop=>!stop.skipped);
 assert.equal(new Set(records.map(record=>record.id)).size,records.length,'Duplicate source identity');
 const edges=[];
 for(const day of rules.days){
  const stops=ordered.filter(stop=>stop.date===day.date),route=routes.find(route=>route.date===day.date).route;
  assert.ok(stops.every((stop,index)=>!index||minute(stops[index-1].start)<minute(stop.start)),'Source order and clocks disagree');
  const points=[day.startPoint,...stops.map(stop=>stop.id),day.endPoint];
  assert.equal(route.journey?.length,points.length-1,'Every leg needs a distinct bound journey');
  for(let i=1;i<points.length;i++){
   const bound=bindings.filter(binding=>binding.date===day.date&&binding.from===points[i-1]&&binding.to===points[i]);
   assert.equal(bound.length,1,'Missing or ambiguous journey edge binding');
   const group=route.journey.find(group=>group.id===bound[0].id);assert.ok(group,'Journey binding does not resolve');
   assert.ok(!group.meals?.length,'Journey meals need explicit scheduling integration');
   const placement=i===1?'start':i===points.length-1?'end':'before';assert.equal(group.placement,placement,'Journey placement conflicts with its source edge');
   if(placement==='before')assert.equal(group.sourceOrder,i,'Journey source order conflicts with binding');
   const link=rules.links.find(link=>link.date===day.date&&link.from===points[i-1]&&link.to===points[i]);assert.ok(link,'Verified route allowance missing');
   const departure=placement==='end'?minute(stops.at(-1).start)+stops.at(-1).minutes:minute(stops[i-1].start)-link.minutes;
   const start=clock(departure),arrival=placement==='end'?clock(departure+link.minutes):null;
   assert.equal(group.suggestedStart,start,'Existing journey clock needs source coordination');
   if(arrival!==null)assert.equal(group.suggestedArrival,arrival,'Existing hotel arrival clock needs source coordination');
   edges.push({group,start,arrival});
  }
 }
 assert.equal(bindings.length,edges.length,'Unused scheduling journey bindings');
 return {source,imported,rules,records,routes,plan,edges};
}
function factory(trip,policy=false,now=Date.now()){
 function validate(before,after){
  const old=read(before,trip,policy,now),next=read(after,trip,policy,now);
  // Fixed/transfer schedules never change, including on a compensating Undo.
  for(const stop of old.plan){const other=next.plan.find(item=>item.id===stop.id),kind=old.rules.stops.find(item=>item.id===stop.id).kind;
   assert.equal(other?.date,stop.date,'Cross-day source adapter not yet enabled');
   if(['fixed','transfer'].includes(kind))assert.deepEqual(other,stop,'Fixed booking or transfer changed');
  }
  assert.deepEqual(old.rules,next.rules,'Scheduling constraints cannot be edited by the app');
  for(const edge of next.edges){assert.equal(edge.group.suggestedStart,edge.start,'Journey clock is not coordinated');if(edge.arrival!==null)assert.equal(edge.group.suggestedArrival,edge.arrival,'Hotel arrival clock is not coordinated');}
  // Only clocks may differ. This independently protects all immutable content,
  // source-only booking fields, optional plans, guides, images and financial data.
  const scrub=rows=>{const copy=clone(rows);for(const row of copy){if(row[0]){row[6]='';row[28]='';}if(row[14]){row[16]='';row[17]='';}if(String(row[11]).startsWith('route ')){const route=JSON.parse(row[12]);for(const stop of route.stops){delete stop.timing;delete stop.time;}for(const group of route.journey){delete group.suggestedStart;delete group.suggestedArrival;}row[12]=JSON.stringify(route);}}return copy;};
  assert.equal(digest(scrub(before)),digest(scrub(after)),'Schedule edit altered immutable source content');
  enforcePreservation(compareItineraries(old.source,next.source));
 }
 return {
  describe(rows){const current=read(rows,trip,policy,now);return {v:1,sourceRevision:digest(rows),mode:'same_day_time',plan:current.plan,stops:current.records.map(record=>({id:record.id,date:record.date,title:[rows[record.index][7],rows[record.index][20]],kind:current.rules.stops.find(stop=>stop.id===record.id).kind,mealException:current.rules.stops.find(stop=>stop.id===record.id).mealException,minimumMinutes:current.rules.stops.find(stop=>stop.id===record.id).minimumMinutes,windows:current.rules.stops.find(stop=>stop.id===record.id).windows.filter(window=>window.date===record.date)})),fixed:current.rules.stops.filter(stop=>['fixed','transfer'].includes(stop.kind)).map(stop=>stop.id)};},
  prepare(rows,operations){
   const before=read(rows,trip,policy,now);
   for(const operation of operations){assert.equal(operation.kind,'time','Skip/restore needs prepared replacement routes');assert.equal(operation.date,before.plan.find(stop=>stop.id===operation.id)?.date,'Cross-day moves need prepared replacement routes');}
   const result=kernel.prepare(before.plan,before.rules,{v:1,before:digest({plan:before.plan,rules:before.rules}),operations},now),next=clone(rows);
   for(const target of before.records){const changed=result.plan.find(stop=>stop.id===target.id);if(changed.start===target.start&&changed.minutes===target.minutes)continue;
    const range=changed.start+'–'+clock(minute(changed.start)+changed.minutes),row=next[target.index];row[6]=range;row[28]=range;
    target.overlay.timing={start:changed.start,minutes:changed.minutes};if(target.overlay.time!==undefined)target.overlay.time=Array.isArray(target.overlay.time)?[range,range]:range;
    for(const schedule of next)if(schedule[14]===target.date&&Number(schedule[15])===target.overlay.sourceOrder){schedule[16]=changed.start;schedule[17]=changed.minutes;}
   }
   // Recompute from new stop clocks, never from a guessed duration/map label.
   for(const route of before.routes){
    for(const group of route.route.journey){
     const binding=before.imported.sections.itineraryRules.schedulingJourneys.find(item=>item.date===route.date&&item.id===group.id);
     const link=before.rules.links.find(item=>item.date===route.date&&item.from===binding.from&&item.to===binding.to);
     const from=result.plan.find(stop=>stop.id===binding.from),to=result.plan.find(stop=>stop.id===binding.to);
     const departure=group.placement==='end'?minute(from.start)+from.minutes:minute(to.start)-link.minutes;
     group.suggestedStart=clock(departure);if(group.placement==='end')group.suggestedArrival=clock(departure+link.minutes);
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
