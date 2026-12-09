// Pure device-draft intents. Refresh remains the authoritative source transaction.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./schedule-options.js'),require('./schedule-adjustments.js'));else root.scheduleIntents=factory(root.scheduleOptionsEngine,root.scheduleAdjustments);})(typeof globalThis==='object'?globalThis:this,function(engine,adjustments){
 'use strict';
 const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 const active=r=>!r.scheduleState?.skipped&&!r.scheduleState?.unscheduled&&clock.test(r.timing?.start)&&Number.isSafeInteger(r.timing?.minutes)&&r.timing.minutes>0;
 const begin=r=>engine.minute(r.timing.start),end=r=>begin(r)+r.timing.minutes;
 const sorted=records=>records.slice().sort((a,b)=>begin(a)-begin(b)||a.id.localeCompare(b.id));
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();
 const refuse=(id,code)=>({direct:null,alternatives:[],blocked:[{kind:'intent',code,id}],planning:true,uncertainties:[]});
 function edges(records){
  const output=[];
  for(const date of [...new Set(records.filter(active).map(r=>r.date))].sort()){
   const day=sorted(records.filter(r=>active(r)&&r.date===date));
   for(let n=0;n<=day.length;n++)if(day.length)output.push({date,from:day[n-1]?.id??'day-start',to:day[n]?.id??'day-end',fromEnd:day[n-1]?engine.time(end(day[n-1])):null,toStart:day[n]?.timing.start??null});
  }
  return output;
 }
 function decorate(proposal,records){
  const operations=new Map(proposal.operations.map(op=>[op.id,op])),planned=records.map(r=>{const op=operations.get(r.id);return op?{...r,date:op.date,timing:{start:op.start,minutes:op.minutes}}:r;});
  const before=edges(records),after=edges(planned),key=edge=>JSON.stringify(edge),oldKeys=new Set(before.map(key)),newKeys=new Set(after.map(key));
  const edgeChanges={removed:before.filter(edge=>!newKeys.has(key(edge))),added:after.filter(edge=>!oldKeys.has(key(edge)))};
  // Even a retained pair has a new time context. Never carry a prepared journey
  // certification over to these edges; retained allowances are only buffers.
  const warnings=[...proposal.uncertainties,...edgeChanges.added.filter(edge=>edge.to!=='day-end').map(edge=>({code:'unknown_travel',...edge,minutes:null}))];
  const unique=new Map(warnings.map(w=>[JSON.stringify([w.code,w.date,w.from,w.to]),w]));
  return {...proposal,edgeChanges,uncertainties:[...unique.values()]};
 }
 function propose(data,metadata,id,intent,referenceData=data){
  if(!engine||!adjustments)return refuse(id,'unavailable');
  const relative=exact(intent,['kind','minutes'])&&intent.kind==='relative'&&[-15,15].includes(intent.minutes);
  const ordering=exact(intent,['kind','targetId'])&&['before','after'].includes(intent.kind)&&typeof intent.targetId==='string'&&intent.targetId!==id;
  if(!relative&&!ordering)return refuse(id,'invalid');
  try{if(!engine.validate(metadata,data,metadata.trip))return refuse(id,'unavailable');}catch{return refuse(id,'unavailable');}
  const records=engine.records(data),selected=records.find(r=>r.id===id),rule=metadata.stops.find(r=>r.id===id);
  if(!selected||!active(selected)||!rule)return refuse(id,'unavailable');
  if(!rule.canEdit||['fixed','transfer'].includes(rule.kind))return refuse(id,'fixed');
  const day=records.filter(r=>r.date===selected.date&&active(r));
  if(new Set(day.map(r=>r.parallelGroup).filter(Boolean)).size>1)return refuse(id,'parallel');
  let draft;
  if(relative){
   const start=begin(selected)+intent.minutes;
   if(start<0||start+selected.timing.minutes>=1440)return refuse(id,'midnight');
   draft={date:selected.date,start:engine.time(start),minutes:selected.timing.minutes};
  }else{
   const target=records.find(r=>r.id===intent.targetId);
   if(!target||!active(target))return refuse(id,'unavailable');
   if(target.date!==selected.date)return refuse(id,'day');
   // A target may be a fixed anchor, but never changes. No crossing a protected
   // endpoint/transfer on the way to a different gap.
   const low=Math.min(begin(selected),begin(target)),high=Math.max(begin(selected),begin(target));
   if(day.some(r=>r.id!==id&&r.id!==target.id&&begin(r)>low&&begin(r)<high&&['fixed','transfer'].includes(metadata.stops.find(rule=>rule.id===r.id)?.kind)))return refuse(id,'fixed');
   const neighbors=sorted(day.filter(r=>r.id!==id)),index=neighbors.findIndex(r=>r.id===target.id),previous=neighbors[index-1],next=neighbors[index+1];
   const lower=intent.kind==='before'?(previous?end(previous):0):end(target);
   const upper=intent.kind==='before'?begin(target):(next?begin(next):1439);
   const choices=engine.choices(data,metadata,id,selected.timing.minutes,referenceData),available=choices.dates.find(d=>d.date===selected.date);
   if(choices.status!=='ready'||!available)return refuse(id,'unavailable');
   let found=null;
   // Search only the adjacent existing gap, closest to the requested anchor.
   // Reordering that needs displacement is outside this engine's safe contract.
   for(let start=intent.kind==='before'?upper-selected.timing.minutes:lower;intent.kind==='before'?start>=lower:start+selected.timing.minutes<=upper;start+=intent.kind==='before'?-1:1){
    if(start>=0&&start+selected.timing.minutes<1440&&available.valid(engine.time(start))){found=start;break;}
   }
   if(found===null)return refuse(id,'ordering_gap');
   draft={date:selected.date,start:engine.time(found),minutes:selected.timing.minutes};
  }
  const result=adjustments.propose(data,metadata,id,draft,referenceData);
  // These intents never authorize shortening. Ordering never authorizes moving
  // a neighbor; relative delay may use the engine's bounded full-duration ripple.
  const accepted=p=>p&&p.operations.every(op=>op.date===selected.date&&op.minutes===records.find(r=>r.id===op.id)?.timing.minutes)&&(relative||p.operations.every(op=>op.id===id));
  const direct=accepted(result.direct)?decorate(result.direct,records):null;
  const alternatives=relative?result.alternatives.filter(p=>p.kind==='shift'&&accepted(p)).map(p=>decorate(p,records)):[];
  const blocked=result.blocked.filter(b=>b.kind!=='shorten');
  if(!direct&&!alternatives.length&&!blocked.length)blocked.push({kind:'intent',code:ordering?'ordering_gap':'conflict',id});
  const uncertainties=new Map();for(const p of [direct,...alternatives].filter(Boolean))for(const w of p.uncertainties)uncertainties.set(JSON.stringify(w),w);
  return {direct,alternatives,blocked,planning:true,uncertainties:[...uncertainties.values()]};
 }
 return {propose};
});
