// Read-only availability for the same constrained plan and route graph used by
// flexible Apply. Known arrivals use the fast path; untimed returns require
// full Apply validation against a request-owned baseline.
const assert=require('node:assert/strict');
const flexible=require('./schedule-flex.cjs'),kernel=require('./schedule-constraints.cjs');
const {digest}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
const clock=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
function candidateStarts(state,rule,day,windows,minutes,id){
 // Each window must contain the entire visit. Merge START ranges only: joining
 // adjacent opening windows first could incorrectly bridge a closure.
 const ranges=windows.map(window=>[Math.max(minute(day.start),minute(window.start)),Math.min(1439-minutes,minute(day.end)-minutes,minute(window.end)-minutes)]).filter(([start,end])=>start<=end).sort((a,b)=>a[0]-b[0]),merged=[];
 for(const range of ranges){const last=merged.at(-1);if(last&&range[0]<=last[1]+1)last[1]=Math.max(last[1],range[1]);else merged.push(range);}
 const rules=new Map(state.rules.stops.map(stop=>[stop.id,stop]));
 const occupied=state.plan.filter(stop=>stop.id!==id&&stop.date===day.date&&!stop.skipped&&!stop.unscheduled&&(!rule.parallelGroup||!rules.get(stop.id).parallelGroup||rules.get(stop.id).parallelGroup===rule.parallelGroup)).map(stop=>[minute(stop.start),minute(stop.start)+stop.minutes]);
 const starts=[];
 for(const [first,last] of merged)for(let start=first;start<=last;start++)if(!occupied.some(([from,to])=>start<to&&start+minutes>from))starts.push(start);
 return starts;
}
function choices(rows,trip,id,minutes,{now=Date.now(),publicFlightDetails=false,storedAssetPaths}={}){
 const state=flexible.readState(rows,trip,publicFlightDetails,now,{storedAssetPaths}),rule=state.rules.stops.find(stop=>stop.id===id),original=state.plan.find(stop=>stop.id===id);
 assert.ok(rule&&original&&!kernel.contained(state.rules).has(id)&&!['fixed','transfer'].includes(rule.kind),'Fixed arrangement or unprepared stop is read-only');
 assert.ok(Number.isSafeInteger(minutes)&&minutes>0&&minutes<1440,'Enter a positive whole-minute duration');
 const validateCandidate=kernel.validator(state.rules,now);
 let validateUnknownArrival;
 const warnings=new Map(state.warnings.map(warning=>[JSON.stringify(warning),warning]));
 const dates=state.rules.days.filter(day=>rule.kind==='flexible'||day.date===original.date).map(day=>{
  const windows=rule.windows.filter(window=>window.date===day.date),times=[];
  if(!windows.length)return {date:day.date,times,blocked:'city'};
  if(minutes<rule.minimumMinutes)return {date:day.date,times,blocked:'duration'};
  const plan=clone(state.plan),stop=plan.find(stop=>stop.id===id);
  Object.assign(stop,{date:day.date,minutes,skipped:false});
  delete stop.unscheduled;
  for(const start of candidateStarts(state,rule,day,windows,minutes,id)){
   stop.start=clock(start);
   try{
    const candidateWarnings=validateCandidate(plan);
    // Separate food-choice widgets render after the day's source cards. Apply
    // preserves that layout, so a numerically valid later attraction is not a
    // usable slot unless this presentation constraint also holds.
    for(const id of state.separateDinners){const dinner=plan.find(stop=>stop.id===id);assert.ok(plan.filter(stop=>stop.date===dinner.date&&!stop.skipped&&!stop.unscheduled&&stop.id!==id).every(stop=>minute(stop.start)<minute(dinner.start)),'Separate dinner must follow the active source cards');}
    const groups=flexible.journeys(plan,state.rules,state.templates,{separateDinners:state.separateDinners,fixedParts:state.fixedParts,journeyMeals:state.journeyMeals});
    // Missing unknown links may legitimately omit a travel widget in planning
    // mode, but Apply still requires each lodging day to render its endpoint.
    let needsFullApply=false;
    for(const day of state.imported.days.filter(day=>state.scope.supportedDates.includes(day.date))){
     const rendered=groups.get(day.date)??[];assert.ok(rendered.length,'Missing rendered journey');
     if(!day.lodging)continue;
     const lanes=[...new Set(plan.filter(stop=>stop.date===day.date&&!stop.skipped&&!stop.unscheduled).map(stop=>state.rules.stops.find(rule=>rule.id===stop.id).parallelGroup).filter(Boolean))];
     for(const lane of lanes.length?lanes:[null]){
      const end=rendered.filter(group=>group.placement==='end'&&(!group.parallelGroup||group.parallelGroup===lane)).at(-1);
      assert.ok(end,'Missing hotel return');
      if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end.suggestedArrival??'')){
       assert.ok(kernel.planning(state.rules)&&end.suggestedArrival===undefined,'Missing hotel return');
       needsFullApply=true;
      }
     }
    }
    // An untimed return needs the actual adjusted-route schema and preservation
    // checks, including its retained bilingual note. Preparing never writes.
    if(needsFullApply){
     if(!validateUnknownArrival)validateUnknownArrival=flexible.factory(trip,publicFlightDetails,now,{storedAssetPaths}).choiceValidator(rows);
     validateUnknownArrival([{id,kind:'time',date:day.date,start:stop.start,minutes}]);
    }
    candidateWarnings.forEach(warning=>warnings.set(JSON.stringify(warning),warning));
    times.push(stop.start);
   }catch(error){if(error.code!=='ERR_ASSERTION')throw error;}
  }
  return {date:day.date,times,blocked:times.length?null:'conflict'};
 });
 return {v:1,trip,id,minutes,sourceRevision:digest(rows),dates,evidenceMode:kernel.planning(state.rules)?'planning':'verified',warnings:[...warnings.values()]};
}
module.exports={choices};
