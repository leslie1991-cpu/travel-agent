// Local planning alternatives only. Explicit Refresh still performs authoritative validation.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./schedule-options.js'));else root.scheduleAdjustments=factory(root.scheduleOptionsEngine);})(typeof globalThis==='object'?globalThis:this,function(engine){
 'use strict';
 const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/,date=/^\d{4}-\d\d-\d\d$/;
 const copy=value=>JSON.parse(JSON.stringify(value));
 const minute=value=>engine.minute(value),time=value=>engine.time(value);
 const active=record=>!record.scheduleState?.skipped&&!record.scheduleState?.unscheduled&&clock.test(record.timing?.start)&&Number.isSafeInteger(record.timing?.minutes)&&record.timing.minutes>0;
 const compatible=(a,b)=>!a.parallelGroup||!b.parallelGroup||a.parallelGroup===b.parallelGroup;
 const begin=record=>minute(record.timing.start),end=record=>begin(record)+record.timing.minutes;
 const sorted=records=>records.slice().sort((a,b)=>begin(a)-begin(b)||a.id.localeCompare(b.id));
 const value=record=>({date:record.date,start:record.timing.start,minutes:record.timing.minutes});
 const same=(a,b)=>a.date===b.date&&a.start===b.start&&a.minutes===b.minutes;
 const editable=rule=>rule?.canEdit===true&&!['fixed','transfer'].includes(rule.kind);
 const windowFits=(rule,slot)=>rule.windows.some(window=>window.date===slot.date&&minute(window.start)<=minute(slot.start)&&minute(slot.start)+slot.minutes<=minute(window.end));
 function propose(data,metadata,id,draft,referenceData=data){
  const blocked=[],alternatives=[],uncertainties=[];
  const result=()=>({direct:null,alternatives,blocked,planning:true,uncertainties});
  const refuse=(kind,code,stopId)=>{if(!blocked.some(item=>item.kind===kind&&item.code===code&&item.id===stopId))blocked.push({kind,code,...(stopId?{id:stopId}:{})});};
  if(!engine||!metadata||!draft||typeof draft!=='object'||Array.isArray(draft)||!date.test(draft.date??'')||!clock.test(draft.start??'')||!Number.isSafeInteger(draft.minutes)||draft.minutes<1||draft.minutes>1439){refuse('direct','invalid',id);return result();}
  try{if(!engine.validate(metadata,data,metadata.trip))throw Error();}catch{refuse('direct','unavailable',id);return result();}
  const records=engine.records(data),reference=engine.records(referenceData),selected=records.find(record=>record.id===id),rules=new Map((metadata.stops??[]).map(rule=>[rule.id,rule])),rule=rules.get(id);
  if(!selected||!rule){refuse('direct','unavailable',id);return result();}
  if(!editable(rule)){refuse('direct','fixed',id);return result();}
  if(draft.minutes<rule.minimumMinutes){refuse('direct','duration',id);return result();}
  if(!data.days.some(day=>day.date===draft.date)||rule.kind!=='flexible'&&draft.date!==selected.date){refuse('direct','day',id);return result();}
  if(minute(draft.start)+draft.minutes>=1440){refuse('direct','midnight',id);return result();}
  const current=records.filter(active),targets=sorted(current.filter(record=>record.id!==id&&record.date===draft.date&&compatible(selected,record)));
  const planRecords=operations=>records.map(record=>{const operation=operations.find(operation=>operation.id===record.id);return operation?{...record,date:operation.date,timing:{start:operation.start,minutes:operation.minutes},scheduleState:{...record.scheduleState,skipped:false,unscheduled:false}}:copy(record);});
  const scenario=planned=>({days:data.days.map(day=>({date:day.date,stops:planned.filter(record=>record.date===day.date).map(record=>({id:record.id,title:record.title,type:record.type}))})),sections:{route:Object.fromEntries(data.days.map(day=>[day.date,{stops:planned.filter(record=>record.date===day.date).map(record=>({...record,sourceId:record.id})),journey:copy((data.sections.route?.[day.date]??data.sections.arrival?.[day.date])?.journey??[])}])),arrival:{}}});
  const operation=(record,slot)=>({id:record.id,kind:'time',date:slot.date,start:slot.start,minutes:slot.minutes});
  const changedOperation=(record,slot)=>same(value(record),slot)&&active(record)?null:operation(record,slot);
  function allowance(previous,next){
   const nextReference=reference.find(record=>record.id===next.id),route=nextReference&&(referenceData.sections.route?.[nextReference.date]??referenceData.sections.arrival?.[nextReference.date]);
   const journey=nextReference&&route?.journey?.find(group=>group.placement==='before'&&group.sourceOrder===nextReference.sourceOrder&&clock.test(group.suggestedStart)&&minute(group.suggestedStart)<=begin(nextReference));
   const originalPrevious=nextReference&&sorted(reference.filter(record=>record.id!==next.id&&record.date===nextReference.date&&active(record)&&compatible(record,nextReference)&&end(record)<=begin(nextReference))).at(-1);
   // Keep the selected stop's approach; changed onward legs remain unverified.
   if(journey&&(next.id===id||originalPrevious&&previous?.id===originalPrevious.id))return {minutes:begin(nextReference)-minute(journey.suggestedStart),certainty:'prepared'};
   return {minutes:null,certainty:'unknown'};
  }
  // Unknown travel has no verified duration. In planning mode it warns rather
  // than turning every idle gap into an invented protected travel allowance.
  const requiredStart=(previous,allowance)=>allowance.minutes===null?end(previous):end(previous)+allowance.minutes;
  const latestFinish=(next,allowance)=>allowance.minutes===null?begin(next):begin(next)-allowance.minutes;
  function inspect(operations){
   const planned=planRecords(operations),projected=scenario(planned),warnings=[],changed=new Set(operations.map(operation=>operation.id));
   const warning=(previous,next,allowance)=>{if(allowance.certainty!=='unknown')return;const item={code:'unknown_travel',date:next.date,from:previous?.id??'day-start',to:next.id,minutes:null};if(!warnings.some(other=>other.date===item.date&&other.from===item.from&&other.to===item.to))warnings.push(item);};
   for(const operation of operations){
    const record=planned.find(record=>record.id===operation.id),constraint=rules.get(operation.id);
    if(!record||!editable(constraint))return {ok:false,code:'fixed',id:operation.id};
    if(operation.date!==records.find(record=>record.id===operation.id).date&&constraint.kind!=='flexible')return {ok:false,code:'day',id:operation.id};
    if(!clock.test(operation.start)||!Number.isSafeInteger(operation.minutes)||operation.minutes<constraint.minimumMinutes||minute(operation.start)+operation.minutes>=1440)return {ok:false,code:'duration',id:operation.id};
    if(!windowFits(constraint,operation))return {ok:false,code:'window',id:operation.id};
    const checked=engine.choices(projected,metadata,operation.id,operation.minutes,referenceData),option=checked.dates.find(day=>day.date===operation.date);
    if(checked.status!=='ready'||!option?.valid(operation.start))return {ok:false,code:'conflict',id:operation.id};
   }
   for(const day of data.days){
    const dayPlan=sorted(planned.filter(record=>record.date===day.date&&active(record)));
    for(const next of dayPlan){
     const before=dayPlan.filter(record=>record.id!==next.id&&compatible(record,next)&&begin(record)<=begin(next)).sort((a,b)=>begin(b)-begin(a)||a.id.localeCompare(b.id))[0];
     if(!changed.has(next.id)&&!changed.has(before?.id))continue;
     const travel=allowance(before,next);warning(before,next,travel);
     if(before&&requiredStart(before,travel)>begin(next))return {ok:false,code:'travel',id:next.id};
    }
   }
   return {ok:true,warnings};
  }
  function build(kind,operations){
   operations=operations.filter(Boolean);if(new Set(operations.map(operation=>operation.id)).size!==operations.length||operations.length>100)return {ok:false,code:'limit',id};
   const checked=inspect(operations);if(!checked.ok)return checked;
   const changes=operations.map(operation=>{const record=records.find(record=>record.id===operation.id);return {id:record.id,title:copy(record.title??record.id),before:value(record),after:{date:operation.date,start:operation.start,minutes:operation.minutes}};});
   return {ok:true,proposal:{kind,operations,changes,planning:true,uncertainties:checked.warnings}};
  }
  const direct=build('direct',[changedOperation(selected,draft)]);
  if(direct.ok)return {...result(),direct:direct.proposal,uncertainties:direct.proposal.uncertainties};
  refuse('direct',direct.code,direct.id);
  // The chosen stop may be shorter; every neighbor retains its full duration.
  const firstFollowing=selected.date===draft.date&&active(selected)?targets.find(record=>begin(record)>=begin(selected)):targets.find(record=>end(record)>minute(draft.start));
  {
   const selectedAtDraft={...selected,date:draft.date,timing:{start:draft.start,minutes:draft.minutes}},latestEnd=firstFollowing?latestFinish(firstFollowing,allowance(selectedAtDraft,firstFollowing)):1439;
   const windowEnd=Math.max(...rule.windows.filter(window=>window.date===draft.date&&minute(window.start)<=minute(draft.start)).map(window=>minute(window.end)));
   const maximum=Math.min(draft.minutes-1,latestEnd-minute(draft.start),windowEnd-minute(draft.start));
   if(Number.isSafeInteger(maximum)&&maximum>=rule.minimumMinutes){const shortened=build('shorten',[changedOperation(selected,{...draft,minutes:maximum})]);if(shortened.ok)alternatives.push(shortened.proposal);else refuse('shorten',shortened.code,shortened.id);}else refuse('shorten','duration',id);
  }
  if(!windowFits(rule,draft)){refuse('shift','window',id);return {...result(),uncertainties:alternatives.flatMap(alternative=>alternative.uncertainties)};}
  const operations=[changedOperation(selected,draft)].filter(Boolean);
  let previous={...selected,date:draft.date,timing:{start:draft.start,minutes:draft.minutes}},failed=null;
  const followers=firstFollowing?targets.slice(targets.findIndex(record=>record.id===firstFollowing.id)):[];
  // Shared activities preceding independent branches require separate branch planning.
  if(!selected.parallelGroup&&new Set(followers.map(record=>record.parallelGroup).filter(Boolean)).size>1)failed={code:'parallel',id};
  for(const next of followers){
   if(failed)break;
   const travel=allowance(previous,next),needed=requiredStart(previous,travel);
   if(needed<=begin(next))break;
   const constraint=rules.get(next.id);
   if(!editable(constraint)){failed={code:'fixed',id:next.id};break;}
   if(needed+next.timing.minutes>=1440){failed={code:'midnight',id:next.id};break;}
   const slot={date:next.date,start:time(needed),minutes:next.timing.minutes};
   if(!windowFits(constraint,slot)){failed={code:'window',id:next.id};break;}
   const op=changedOperation(next,slot);if(op)operations.push(op);
   previous={...next,timing:{start:slot.start,minutes:slot.minutes}};
  }
  if(failed)refuse('shift',failed.code,failed.id);
  else if(operations.length>1){const shifted=build('shift',operations);if(shifted.ok)alternatives.push(shifted.proposal);else refuse('shift',shifted.code,shifted.id);}
  else refuse('shift','conflict',id);
  const unique=new Map();for(const alternative of alternatives)for(const item of alternative.uncertainties)unique.set(JSON.stringify(item),item);
  return {...result(),uncertainties:[...unique.values()]};
 }
 return {propose};
});
