// Pure explicit owner reconciliation. No source intake, IO, database or activation.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const {extractManagedContent:extract}=require('./managed-content.cjs');
const {validatePublicRuntime,verifyManagedRuntime}=require('./managed-catalog-source.cjs');
const {delta,snapshot}=require('./prepare-source-catalog-refresh.cjs');
const own=(v,k)=>v!==null&&typeof v==='object'&&Object.hasOwn(v,k),copy=structuredClone;
const same=(a,b)=>a===undefined||b===undefined?a===b:digest(a)===digest(b);
const exact=(v,keys)=>assert.deepEqual(Object.keys(v).sort(),keys.slice().sort(),'Unexpected reconciliation review fields');
const pointer=p=>'/'+p.map(x=>String(x).replaceAll('~','~0').replaceAll('/','~1')).join('/');
function resolve(runtime,target){
 if(target.kind==='path'){let p=runtime;for(const k of target.path){if(!own(p,k))return null;p=p[k];}return {parent:p,key:target.field,path:[...target.path,target.field]};}
 if(['day','day-stop'].includes(target.kind)){const i=runtime.days.findIndex(d=>d.date===target.date);if(i<0)return null;let p=runtime.days[i],path=['days',i];if(target.kind==='day-stop'){const j=p.stops.findIndex(s=>s.id===target.stopId);if(j<0)return null;p=p.stops[j];path.push('stops',j);}return {parent:p,key:target.field,path:[...path,target.field]};}
 const matches=[];for(const kind of ['route','arrival'])for(const[date,root]of Object.entries(runtime.sections?.[kind]??{}))for(const[index,stop]of(root.stops??[]).entries()){
  const base=runtime.days.find(d=>d.date===date)?.stops??[],source=stop.sourceId??base[(stop.sourceOrder??0)-1]?.id;
  if(target.kind==='card'?stop.sourceId===target.sourceId&&(stop.sourcePart??null)===target.sourcePart:kind===target.section&&date===target.date&&source===target.stopId)matches.push({parent:stop,key:target.field,path:['sections',kind,date,'stops',index,target.field]});
 }assert(matches.length<=1,'Ambiguous managed target');return matches[0]??null;
}
function translationPointers(runtime,records){return records.filter(r=>r.family==='translation').flatMap(r=>{const found=resolve(runtime,r.target);return found&&own(found.parent,found.key)?[pointer(found.path)]:[];});}
function identity(v){if(!v||typeof v!=='object'||Array.isArray(v))return null;if(typeof v.id==='string')return 'id:'+v.id;if(typeof v.date==='string')return 'date:'+v.date;if(typeof v.sourceId==='string')return 'source:'+v.sourceId+':'+(v.sourcePart??'');return null;}
function merge(before,after,current,path=''){
 if(same(before,after))return copy(current);
 if(same(before,current)||same(after,current))return copy(after);
 if(before&&after&&current&&[before,after,current].every(v=>typeof v==='object')){
  if([before,after,current].every(v=>!Array.isArray(v))){const result={};for(const key of new Set([...Object.keys(before),...Object.keys(after),...Object.keys(current)])){const v=merge(before[key],after[key],current[key],path+'/'+key);if(v!==undefined)result[key]=v;}return result;}
  if([before,after,current].every(Array.isArray)&&[before,after,current].every(a=>a.every(v=>identity(v)!==null)&&new Set(a.map(identity)).size===a.length)){
   const b=new Map(before.map(v=>[identity(v),v])),a=new Map(after.map(v=>[identity(v),v])),c=new Map(current.map(v=>[identity(v),v]));const result=[];
   for(const[key,value]of a){const v=merge(b.get(key),value,c.get(key),path+'/'+key);if(v!==undefined)result.push(v);}
   for(const[key,value]of c)if(!a.has(key)){if(b.has(key))assert(same(value,b.get(key)),'Concurrent removal conflict: '+path+'/'+key);else result.push(copy(value));}return result;
  }
 }
 assert.fail('Concurrent source/manual conflict: '+path);
}
function prepared(beforeRuntime,afterRuntime,current,trip){
 const options={trip,includePublicFlightDetails:true};for(const r of [beforeRuntime,afterRuntime])validatePublicRuntime(r,options);
 assert(current&&current.trip===trip&&['active','prepared','paused'].includes(current.mode),'Wrong current managed head');assert(Number.isSafeInteger(current.revision)&&current.revision>=0,'Invalid catalog revision');
 verifyManagedRuntime(current.payload.runtime,{trip,source:current.payload.source,managed:current.payload.managed,bundle:current.payload.bundle},options);
 const translated=current.payload.bundle.records.filter(r=>r.family==='translation');
 const b=extract(beforeRuntime,{trip,generatedTranslations:translationPointers(beforeRuntime,translated)}),a=extract(afterRuntime,{trip,generatedTranslations:translationPointers(afterRuntime,translated)});
 const managedDelta=delta(b.bundle.records,a.bundle.records);
 return {options,b,a,translated,managedDelta};
}
function describeManagedReconciliation(beforeRuntime,afterRuntime,currentHead,{trip}={}){
 const before=snapshot(beforeRuntime),after=snapshot(afterRuntime),current=snapshot(currentHead);const p=prepared(before,after,current,trip);
 return {v:1,trip,beforeRuntimeDigest:digest(before),afterRuntimeDigest:digest(after),currentPayloadDigest:digest(current.payload),delta:delta(before,after),managedDelta:p.managedDelta};
}
function reconcileManagedCatalog(beforeRuntime,afterRuntime,currentHead,{trip,review,checklistSourceReview}={}){
 const before=snapshot(beforeRuntime),after=snapshot(afterRuntime),current=snapshot(currentHead),approved=snapshot(review),p=prepared(before,after,current,trip);
 exact(approved,['v','trip','beforeRuntimeDigest','afterRuntimeDigest','currentPayloadDigest','delta','managedDelta','evidenceDigest','reviewDigest']);for(const key of ['evidenceDigest','reviewDigest'])assert.match(approved[key]??'',/^[a-f0-9]{64}$/,'Independent review/evidence digest required');
 const description=describeManagedReconciliation(before,after,current,{trip});for(const[key,value]of Object.entries(description))assert.deepEqual(approved[key],value,'Exact reviewed reconciliation differs: '+key);
 return reconcilePrepared(before,after,current,p,{trip,reviewDigest:approved.reviewDigest,checklistSourceReview});
}
function reconcilePrepared(before,after,current,p,{trip,reviewDigest,checklistSourceReview}){
 // Epochs and financial/booking projections have separate authority contracts.
 const epochs=(v,path='')=>v&&typeof v==='object'?Object.entries(v).flatMap(([k,x])=>k==='resultsEpoch'?[{path:path+'/'+k,value:x}]:epochs(x,path+'/'+k)):[];
 assert.deepEqual(epochs(before),epochs(after),'Result epochs changed');assert.deepEqual(epochs(current.payload.runtime),epochs(after),'Current result epochs changed');
 for(const key of ['finances','bookings','stays','weather','weatherHistory'])assert.deepEqual(after.sections[key],before.sections[key],'Protected section requires separate owner intake: '+key);
 // Only the source-owned PUBLIC checklist projection can use this exact,
 // separately reviewed binding. It does not permit actual booking/stay changes.
 const checklistChanged=!same(before.sections.bookingChecklist,after.sections.bookingChecklist);
 if(checklistChanged||checklistSourceReview!==undefined){
  const bound=snapshot(checklistSourceReview);exact(bound,['v','trip','beforeChecklistDigest','afterChecklistDigest','reviewDigest']);assert.equal(bound.v,1);assert.equal(bound.trip,trip);
  assert.equal(bound.beforeChecklistDigest,digest(before.sections.bookingChecklist??null),'Checklist source before differs');assert.equal(bound.afterChecklistDigest,digest(after.sections.bookingChecklist??null),'Checklist source after differs');assert.match(bound.reviewDigest??'',/^[a-f0-9]{64}$/,'Scoped checklist review required');
 }

 const b=new Map(p.b.bundle.records.map(r=>[r.id,r])),a=new Map(p.a.bundle.records.map(r=>[r.id,r])),c=new Map(current.payload.bundle.records.map(r=>[r.id,r]));
 const source=merge(p.b.source,p.a.source,extract(current.payload.runtime,{trip,generatedTranslations:translationPointers(current.payload.runtime,p.translated)}).source),chosen=[];
 for(const id of new Set([...b.keys(),...a.keys(),...c.keys()])){
  const old=b.get(id),next=a.get(id),existing=c.get(id);
  if(!next&&old){assert(!existing||same(existing,old),'Concurrent managed removal conflict: '+id);continue;}
  let selected,locator=next??existing;
  if(!next){assert(existing);selected=existing;}
  else if(old&&next.valueDigest===old.valueDigest){assert(existing,'Current managed target removed: '+id);selected=existing;}
  else {assert(!existing&&!old||existing&&old&&same(existing,old)||existing&&same(existing,next),'Concurrent managed value conflict: '+id);selected=next;}
  if(next?.family==='translation'&&old&&next.sourceDigest!==old.sourceDigest)assert(next.valueDigest!==old.valueDigest,'Generated translation source changed; regenerate or reconcile manual provenance');
  const target=resolve(source,locator.target);assert(target,'Managed target missing after source merge: '+id);assert(!own(target.parent,target.key)||locator.mode==='pair','Managed target overlaps source: '+id);
  if(locator.mode==='pair'){assert(Array.isArray(target.parent[target.key])&&target.parent[target.key].length===1,'Translation pair source invalid');target.parent[target.key]=[target.parent[target.key][0],copy(selected.value)];}else target.parent[target.key]=copy(selected.value);
  chosen.push(locator);
 }
 const generatedTranslations=translationPointers(source,chosen.filter(r=>r.family==='translation'));
 validatePublicRuntime(source,p.options);const final=extract(source,{trip,generatedTranslations}),previous=current.payload;
 const payload={v:1,trip,source:{revision:previous.source.revision+(previous.source.digest!==final.bundle.sourceDigest?1:0),digest:final.bundle.sourceDigest},managed:{revision:previous.managed.revision+(previous.managed.digest!==final.bundle.manifestDigest?1:0),digest:final.bundle.manifestDigest},bundle:final.bundle,runtime:source};
 for(const component of [payload.source,payload.managed])assert(Number.isSafeInteger(component.revision)&&component.revision>=0&&component.revision<Number.MAX_SAFE_INTEGER,'Managed revision overflow');
 verifyManagedRuntime(source,{trip,source:payload.source,managed:payload.managed,bundle:payload.bundle},p.options);
 return {payload,expected:{revision:current.revision,sourceRevision:previous.source.revision,managedRevision:previous.managed.revision},preservedMode:current.mode,...(reviewDigest===undefined?{}:{reviewDigest}),generatedTranslations,...(checklistSourceReview===undefined?{}:{checklistSourceReviewDigest:digest(checklistSourceReview)}),delta:delta(current.payload.runtime,source)};
}
// This policy accepts no asserted approval or after-runtime. It derives the only
// permitted change from the existing constrained scheduling engine itself.
function prepareScheduledCatalog(beforePacket,command,context,currentHead){
 const proposal=require('./trip-source-schedule.cjs').prepare(beforePacket,command,context);
 const entity=require('./entity-sheet-source.cjs'),options={includePublicFlightDetails:context.publicFlightDetails===true,storedAssetPaths:context.storedAssetPaths};
 const before=JSON.parse(JSON.stringify(entity.compile(beforePacket,options).public.trips[command.trip]));
 const after=JSON.parse(JSON.stringify(entity.compile(proposal.packet,options).public.trips[command.trip]));
 assert.deepEqual(after.sections.bookingChecklist,before.sections.bookingChecklist,'Scheduling changed booking checklist');
 const current=snapshot(currentHead),p=prepared(before,after,current,command.trip);
 return {...reconcilePrepared(before,after,current,p,{trip:command.trip}),proposal};
}
module.exports={describeManagedReconciliation,reconcileManagedCatalog,prepareScheduledCatalog};
