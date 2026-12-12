// Server coordinator for compact structural scheduling. Caller holds its writer
// lock. The storage transport must atomically commit source, layout and journal.
// Authentication/protection and downstream pin acceptance remain external gates.
const assert=require('node:assert/strict'),planner=require('./entity-structural-schedule.cjs'),feed=require('./entity-table-feed.cjs');
const time=require('./schedule-transactions.cjs'),{digest}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
// These are outputs of this exact validated preparation, never caller-supplied
// models. Own and freeze the returned plan leaves so a consumer cannot mutate
// the candidate, inverse or another consumer's scheduling proof through aliases.
function ownedPlan(plan){
 const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
 return freeze(clone(plan));
}
const revision=value=>assert.match(value??'',/^[a-f0-9]{64}$/,'Invalid structural digest');
const identity=value=>assert.match(value??'',/^[A-Za-z0-9-]{16,80}$/,'Invalid transaction identity');
function exact(value,keys){assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'Expected structural record');assert.deepEqual(Object.keys(value).sort(),keys.slice().sort(),'Unexpected structural fields');}
function command(request){
 exact(request,['v','trip','attempt','before','action']);assert.equal(request.v,1);identity(request.attempt);revision(request.before);
 assert.match(request.trip??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(request.action,'Missing structural action');
 if(request.action.kind==='undo'){exact(request.action,['kind','transaction']);identity(request.action.transaction);}
 else{exact(request.action,['kind','operations']);assert.equal(request.action.kind,'apply');operations(request.action.operations);}
}
function operations(values,{inverse=false}={}){
 assert.ok(Array.isArray(values)&&values.length>0&&values.length<=100,'Expected bounded operations');const ids=new Set();
 for(const item of values){
  assert.ok(item&&['time','skip','restore','unschedule'].includes(item.kind),'Invalid structural operation');
  const targeted=item.kind==='time'||(item.kind==='restore'||inverse&&['skip','unschedule'].includes(item.kind))&&['date','start','minutes'].some(key=>Object.hasOwn(item,key));
  exact(item,targeted?['id','kind','date','start','minutes']:['id','kind']);
  assert.match(item.id??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(!ids.has(item.id),'Duplicate operation identity');ids.add(item.id);
  if(targeted){assert.match(item.date??'',/^\d{4}-\d\d-\d\d$/);assert.equal(new Date(item.date).toISOString().slice(0,10),item.date,'Invalid date');assert.match(item.start??'',/^(?:[01]\d|2[0-3]):[0-5]\d$/);assert.ok(Number.isSafeInteger(item.minutes)&&item.minutes>0&&item.minutes<1440,'Invalid duration');}
 }
}
function validRecord(record){
 if(record?.v===1)return time.validRecord(record);
 exact(record,['v','kind','id','trip','actor','requestHash','createdAt','state','request','operations','inverse','undoOf','transition','guards','proof']);
 assert.equal(record.v,2);assert.equal(record.kind,'structural-schedule');identity(record.id);revision(record.actor);revision(record.requestHash);revision(record.proof);
 assert.ok(['prepared','committed','aborted'].includes(record.state),'Invalid structural state');command(record.request);
 assert.equal(record.id,record.request.attempt);assert.equal(record.trip,record.request.trip);assert.equal(record.undoOf,record.request.action.kind==='undo'?record.request.action.transaction:'');
 assert.ok(typeof record.createdAt==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(record.createdAt)&&Number.isFinite(Date.parse(record.createdAt)),'Invalid history timestamp');
 exact(record.transition,['beforeSourceRevision','afterSourceRevision','beforeManifest','afterManifest','beforeDigest','afterDigest']);Object.values(record.transition).forEach(revision);
 assert.equal(record.transition.beforeSourceRevision,record.request.before);assert.equal(record.requestHash,digest({request:record.request,actor:record.actor}));
 operations(record.operations,{inverse:record.request.action.kind==='undo'});operations(record.inverse,{inverse:true});
 if(record.request.action.kind==='apply')assert.deepEqual(record.operations,record.request.action.operations);
 assert.ok(Array.isArray(record.guards)&&record.guards.length>0&&record.guards.length<=200,'Invalid Undo guards');const tables=new Set();
 for(const guard of record.guards){exact(guard,['table','after']);assert.ok(typeof guard.table==='string'&&guard.table.length>0&&guard.table.length<=100&&!tables.has(guard.table),'Invalid table guard');tables.add(guard.table);revision(guard.after);}
 const body=clone(record);delete body.state;delete body.proof;assert.equal(digest(body),record.proof,'Structural history integrity failed');
 assert.ok(JSON.stringify(record).length<=42000,'Structural history needs private archival');return record;
}
function records(storage){
 const values=storage.history().map(validRecord);assert.ok(values.length<=1000,'Schedule history needs private archival');assert.equal(new Set(values.map(r=>r.id)).size,values.length,'Duplicate history identity');return values;
}
function read(storage,trip,options){const envelope=storage.read();assert.equal(envelope.trip,trip,'Wrong structural trip');return {envelope,result:feed.read(envelope,options)};}
function inverse(before,after,ops){
 return ops.map(op=>{
  const old=before.plan.find(p=>p.id===op.id),next=after.plan.find(p=>p.id===op.id);assert.ok(old&&next,'Missing retained scheduling identity');
  if(old.unscheduled)return {id:op.id,kind:'unschedule',...(old.date!==next.date||old.start!==next.start||old.minutes!==next.minutes?{date:old.date,start:old.start,minutes:old.minutes}:{})};
  if(old.skipped!==next.skipped)return {id:op.id,kind:old.skipped?'skip':'restore',...(old.date!==next.date||old.start!==next.start||old.minutes!==next.minutes?{date:old.date,start:old.start,minutes:old.minutes}:{})};
  if(next.unscheduled)return {id:op.id,kind:'restore',date:old.date,start:old.start,minutes:old.minutes};
  return {id:op.id,kind:'time',date:old.date,start:old.start,minutes:old.minutes};
 });
}
function prepare(envelope,request,actor,history=[],options={}){
 command(request);revision(actor);assert.equal(request.trip,envelope.trip);
 // planWithPlans independently validates this same exact before revision while
 // loading its owned physical compilation. A preliminary feed read would
 // compile it again without adding a different source or validation fence.
 let ops=request.action.operations;
 if(request.action.kind==='undo'){
  const original=history.find(r=>r.v===2&&r.id===request.action.transaction&&r.trip===request.trip&&r.state==='committed');assert.ok(original,'Committed structural Undo unavailable');validRecord(original);
  assert.ok(!history.some(r=>r.state==='committed'&&r.undoOf===original.id),'Change already undone');
  for(const guard of original.guards)assert.equal(digest(envelope.tabs[guard.table]),guard.after,'Newer changes in an affected table prevent Undo');
  ops=original.inverse;
 }
 const planning={v:1,before:request.before,operations:clone(ops)},prepared=planner.planWithPlans(envelope,planning,options),planned=prepared.planned,before={plan:prepared.beforePlan},after={plan:prepared.afterPlan};
 assert.ok(planned.changedTables.length,'No structural changes');
 const body={v:2,kind:'structural-schedule',id:request.attempt,trip:request.trip,actor,requestHash:digest({request,actor}),createdAt:new Date(options.now??Date.now()).toISOString(),request:clone(request),operations:clone(ops),inverse:inverse(before,after,ops),undoOf:request.action.kind==='undo'?request.action.transaction:'',transition:planned.transition,guards:planned.changedTables.map(table=>({table,after:digest(planned.candidate.tabs[table])}))};
 const record={...body,state:'prepared',proof:digest(body)};validRecord(record);return {record,candidate:planned.candidate,planning,beforePlan:ownedPlan(before.plan),afterPlan:ownedPlan(after.plan)};
}
function acknowledge(record,current){return {v:1,trip:record.trip,status:'committed',transaction:record.id,requestHash:record.requestHash,revision:record.transition.afterSourceRevision,currentRevision:current.sourceRevision,undoOf:record.undoOf,tables:record.guards.map(g=>g.table)};}
function run(storage,request,actor,options={}){
 command(request);revision(actor);storage.guard();const history=records(storage),known=history.find(r=>r.id===request.attempt),hash=digest({request,actor});
 if(known){
  assert.ok(known.v===2&&known.trip===request.trip&&known.actor===actor&&known.requestHash===hash,'Transaction identity conflict');
  if(known.state==='committed')return acknowledge(known,read(storage,request.trip,options).result);
  assert.equal(known.state,'prepared','Transaction aborted; reload and use a new identity');
 }
 assert.ok(!history.some(r=>r.state==='prepared'&&r.id!==request.attempt),'Recover the pending transaction before another save');
 const current=read(storage,request.trip,options);
 if(known&&current.result.sourceRevision!==known.transition.beforeSourceRevision){storage.abort(known);throw Error('Source changed before commit; transaction aborted. Reload.');}
 assert.equal(current.result.sourceRevision,request.before,'Source changed; reload before saving');
 let prepared;
 try{prepared=prepare(current.envelope,request,actor,history,options);}catch(error){if(known)storage.abort(known);throw error;}
 const record=known??prepared.record;
 if(known){
  const rebuilt={...prepared.record,createdAt:known.createdAt};delete rebuilt.proof;delete rebuilt.state;
  assert.equal(digest(rebuilt),known.proof,'Recovered structural operation changed');
 }else{
  assert.ok(history.length<1000,'Schedule history needs private archival');storage.prepare(record);
  assert.deepEqual(records(storage).find(r=>r.id===record.id),record,'Preparation read-back failed; retry the same request');
 }
 storage.guard();assert.equal(read(storage,request.trip,options).result.sourceRevision,record.transition.beforeSourceRevision,'Source changed during validation; retry to recover');
 // The transport repeats physical/formula/history checks immediately before its
 // one atomic batch. A timeout is uncertain, never an instruction to roll back.
 try{storage.commit(record,prepared.candidate,prepared.planning);}catch(_){throw Error('Save outcome unknown. Retry the same request ID.');}
 const committed=records(storage).find(r=>r.id===record.id);assert.deepEqual(committed,{...record,state:'committed'},'Commit read-back failed; retry the same request');
 const after=read(storage,request.trip,options);assert.equal(after.result.sourceRevision,record.transition.afterSourceRevision,'Source changed after commit. Reload; do not overwrite.');return acknowledge(committed,after.result);
}
function cancel(storage,request,actor,options={}){
 command(request);revision(actor);storage.guard();const history=records(storage),record=history.find(r=>r.id===request.attempt);
 if(!record)return {v:1,trip:request.trip,status:'not_saved',transaction:request.attempt};
 assert.ok(record.v===2&&record.trip===request.trip&&record.actor===actor&&record.requestHash===digest({request,actor}),'Transaction identity conflict');
 if(record.state==='committed')return acknowledge(record,read(storage,request.trip,options).result);
 if(record.state==='prepared')storage.abort(record);
 assert.deepEqual(records(storage).find(r=>r.id===record.id),{...record,state:'aborted'},'Cancellation read-back failed');return {v:1,trip:request.trip,status:'aborted',transaction:request.attempt};
}
module.exports={prepare,run,cancel,validRecord};
