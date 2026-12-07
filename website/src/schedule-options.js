// Public planning windows only. Fresh full-plan validation remains on explicit Refresh.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.scheduleOptionsEngine=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/,date=/^\d{4}-\d\d-\d\d$/,id=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
 const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3)),time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 function exact(v,keys){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.slice().sort().join();}
 function records(data){
  const out=[];
  for(const day of data.days??[]){const route=data.sections.route?.[day.date]??data.sections.arrival?.[day.date],seen=new Set();
   const add=(stop,canonical)=>{const key=stop?.sourceId??stop?.id;if(!key||seen.has(key)||!stop.timing)return;seen.add(key);out.push({...canonical,...stop,id:key,date:day.date});};
   for(const stop of route?.stops??[])add(stop,day.stops?.find(s=>s.id===(stop.sourceId??stop.id)));
   for(const stop of day.stops??[])add(stop);
   for(const meal of [route?.lunch,route?.dinner,...(route?.journey??[]).flatMap(g=>g.meals??[])])add(meal);
  }
  return out;
 }
 function validate(value,data,trip){
  const ids=new Set(records(data).map(r=>r.id)),dates=new Set(data.days.map(d=>d.date));
  if(!exact(value,['v','trip','publicRevision','identityDigest','evidenceMode','stops'])||value.v!==1||value.trip!==trip||!/^[a-f0-9]{64}$/.test(value.publicRevision)||!/^[a-f0-9]{64}$/.test(value.identityDigest)||!['planning','verified'].includes(value.evidenceMode)||!Array.isArray(value.stops)||value.stops.length>500||new Set(value.stops.map(s=>s?.id)).size!==value.stops.length)return false;
  return value.stops.every(s=>exact(s,['id','canEdit','kind','minimumMinutes','windows'])&&id.test(s.id)&&ids.has(s.id)&&typeof s.canEdit==='boolean'&&['flexible','lunch','dinner','rest','fixed','transfer'].includes(s.kind)&&Number.isSafeInteger(s.minimumMinutes)&&s.minimumMinutes>=1&&s.minimumMinutes<1440&&Array.isArray(s.windows)&&s.windows.length>0&&s.windows.length<=100&&s.windows.every(w=>exact(w,['date','start','end'])&&date.test(w.date)&&dates.has(w.date)&&clock.test(w.start)&&clock.test(w.end)&&minute(w.start)<minute(w.end)));
 }
 function project(model,data,trip,revision,identityDigest){
  if(model?.publicRevision!==revision||!['planning','verified'].includes(model.evidenceMode))throw Error('Scheduling options do not match public itinerary');
  const ids=new Set(records(data).map(r=>r.id));
  const result={v:1,trip,publicRevision:revision,identityDigest,evidenceMode:model.evidenceMode,stops:model.stops.filter(s=>ids.has(s.id)).map(s=>({id:s.id,canEdit:s.canEdit===true&&!model.fixed.includes(s.id),kind:s.kind,minimumMinutes:s.minimumMinutes,windows:s.windows.map(w=>({date:w.date,start:w.start,end:w.end}))}))};
  if(!validate(result,data,trip))throw Error('Invalid public scheduling options');return result;
 }
 function choices(data,metadata,stopId,minutes,referenceData=data){
  const all=records(data),reference=records(referenceData),current=all.find(r=>r.id===stopId),original=reference.find(r=>r.id===stopId)??current,rule=metadata?.stops.find(s=>s.id===stopId);
  if(!current||!rule)return {status:'unavailable',dates:[]};
  if(!rule.canEdit||['fixed','transfer'].includes(rule.kind))return {status:'fixed',dates:[]};
  if(!Number.isSafeInteger(minutes)||minutes<rule.minimumMinutes||minutes>=1440)return {status:'duration',dates:[]};
  const allowed=rule.kind==='flexible'?rule.windows:rule.windows.filter(w=>w.date===current.date),results=[];
  for(const day of data.days){const windows=allowed.filter(w=>w.date===day.date);if(!windows.length)continue;
   const active=all.filter(r=>r.id!==stopId&&r.date===day.date&&!r.scheduleState?.skipped&&!r.scheduleState?.unscheduled&&clock.test(r.timing?.start)),route=data.sections.route?.[day.date]??data.sections.arrival?.[day.date];
   const startBound=Math.min(...all.filter(r=>r.date===day.date&&!r.scheduleState?.skipped&&!r.scheduleState?.unscheduled&&clock.test(r.timing?.start)).map(r=>minute(r.timing.start))),endBound=Math.max(...active.map(r=>minute(r.timing.start)+r.timing.minutes),minute(current.timing.start)+minutes);
   const valid=start=>{
    if(!clock.test(start))return false;const n=minute(start),end=n+minutes;if(!windows.some(w=>minute(w.start)<=n&&end<=minute(w.end)))return false;
    const occupied=active.filter(r=>!current.parallelGroup||!r.parallelGroup||current.parallelGroup===r.parallelGroup);
    if(occupied.some(r=>n<minute(r.timing.start)+r.timing.minutes&&end>minute(r.timing.start)))return false;
    // Retain the prepared inbound travel allowance when a visit changes day or predecessor.
    const before=occupied.filter(r=>minute(r.timing.start)+r.timing.minutes<=n).sort((a,b)=>minute(b.timing.start)-minute(a.timing.start))[0];
    const originalBefore=reference.filter(r=>r.id!==stopId&&r.date===original.date&&!r.scheduleState?.skipped&&!r.scheduleState?.unscheduled&&minute(r.timing?.start??'99:99')+r.timing?.minutes<=minute(original.timing.start)).sort((a,b)=>minute(b.timing.start)-minute(a.timing.start))[0];
    const inbound=(referenceData.sections.route?.[original.date]??referenceData.sections.arrival?.[original.date])?.journey?.find(g=>g.placement==='before'&&g.sourceOrder===original.sourceOrder&&clock.test(g.suggestedStart));
    if(before&&inbound&&n<minute(before.timing.start)+before.timing.minutes+Math.max(0,minute(original.timing.start)-minute(inbound.suggestedStart)))return false;
    if(day.date===original.date&&!before&&!originalBefore&&inbound&&n<minute(original.timing.start))return false;
    const after=occupied.filter(r=>minute(r.timing.start)>=end).sort((a,b)=>minute(a.timing.start)-minute(b.timing.start))[0],referenceAfter=after&&reference.find(r=>r.id===after.id&&r.date===day.date);
    const outbound=referenceAfter&&(referenceData.sections.route?.[day.date]??referenceData.sections.arrival?.[day.date])?.journey?.find(g=>g.placement==='before'&&g.sourceOrder===referenceAfter.sourceOrder&&clock.test(g.suggestedStart));
    const referencePredecessor=referenceAfter&&reference.filter(r=>r.id!==after.id&&r.date===referenceAfter.date&&!r.scheduleState?.skipped&&!r.scheduleState?.unscheduled&&clock.test(r.timing?.start)&&(!r.parallelGroup||!referenceAfter.parallelGroup||r.parallelGroup===referenceAfter.parallelGroup)&&minute(r.timing.start)+r.timing.minutes<=minute(referenceAfter.timing.start)).sort((a,b)=>minute(b.timing.start)-minute(a.timing.start))[0];
    // An existing allowance belongs to its directed leg, not every new predecessor.
    if(outbound&&referencePredecessor?.id===stopId&&end+Math.max(0,minute(referenceAfter.timing.start)-minute(outbound.suggestedStart))>minute(after.timing.start))return false;
    return true;
   };
   const starts=new Set([current.timing.start,...windows.map(w=>w.start),...active.map(r=>time(minute(r.timing.start)+r.timing.minutes))]);
   for(let n=Math.ceil(startBound/15)*15;n+minutes<=endBound&&n<1440;n+=15)starts.add(time(n));
   const times=[...starts].filter(start=>minute(start)>=startBound&&valid(start)).sort();
   results.push({date:day.date,times,windows,valid});
  }
  return {status:'ready',dates:results};
 }
 function identity(data){return {dates:data.days.map(d=>d.date).sort(),stops:records(data).map(r=>[r.id,r.type??'']).sort((a,b)=>a[0].localeCompare(b[0]))};}
 return {records,validate,project,choices,minute,time,identity};
});
