// Server-only transaction coordinator. The caller holds the shared writer lock.
// Storage.commit must atomically write the narrow patch AND committed journal
// marker in one Sheets batchUpdate; an append followed by source writes is unsafe.
const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function exact(value,keys){assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'Expected schedule transaction');assert.deepEqual(Object.keys(value).sort(),keys.slice().sort(),'Unexpected transaction fields');}
function revision(value){assert.match(value??'',/^[a-f0-9]{64}$/,'Invalid source revision');}
function command(value){
 exact(value,['v','trip','attempt','before','action']);assert.equal(value.v,1,'Unknown transaction version');
 assert.match(value.trip??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid trip');assert.match(value.attempt??'',/^[A-Za-z0-9-]{16,80}$/,'Invalid transaction identity');revision(value.before);
 assert.ok(value.action&&typeof value.action==='object','Missing schedule action');
 if(value.action.kind==='undo'){exact(value.action,['kind','transaction']);assert.match(value.action.transaction??'',/^[A-Za-z0-9-]{16,80}$/,'Invalid Undo identity');}
 else {exact(value.action,['kind','operations']);assert.equal(value.action.kind,'apply','Unknown transaction action');assert.ok(Array.isArray(value.action.operations)&&value.action.operations.length>0&&value.action.operations.length<=100,'Expected bounded operations');
  // Targeted skips exist only as server-generated structural Undo inverses.
  // google.script.run reaches this coordinator without the HTTP validator.
  for(const operation of value.action.operations)if(['skip','unschedule'].includes(operation?.kind))exact(operation,['id','kind']);
 }
}
function patch(rows,writes){
 assert.ok(Array.isArray(writes)&&writes.length>0&&writes.length<=200,'Expected bounded source patch');const next=clone(rows),seen=new Set();
 for(const write of writes){
  exact(write,['row','column','before','value']);
  assert.ok(Number.isSafeInteger(write.row)&&write.row>0&&write.row<rows.length&&Number.isSafeInteger(write.column)&&write.column>=0&&write.column<32,'Invalid source cell');
  const key=write.row+':'+write.column;assert.ok(!seen.has(key),'Duplicate source cell');seen.add(key);
  for(const value of [write.before,write.value])assert.ok(['string','number','boolean'].includes(typeof value)&&!(typeof value==='number'&&!Number.isFinite(value)),'Expected literal source cell');
  assert.equal(digest(rows[write.row][write.column]??''),digest(write.before),'Source cell changed');
  assert.notEqual(digest(write.before),digest(write.value),'Empty source patch');
  while(next[write.row].length<=write.column)next[write.row].push('');next[write.row][write.column]=write.value;
 }
 return next;
}
function validRecord(record){
 exact(record,['v','id','trip','actor','requestHash','createdAt','state','beforeRevision','afterRevision','writes','undoOf','proof']);
 assert.equal(record.v,1,'Unknown schedule history version');assert.ok(['prepared','committed','aborted'].includes(record.state),'Unknown transaction state');
 revision(record.requestHash);revision(record.beforeRevision);revision(record.afterRevision);revision(record.proof);
 const body=clone(record);delete body.proof;delete body.state;
 assert.equal(digest(body),record.proof,'Schedule history integrity failed');
 return record;
}
function seal(record){const body=clone(record);delete body.state;return {...record,proof:digest(body)};}
function run(storage,adapter,request,actor,now=new Date().toISOString()){
 command(request);assert.ok(typeof actor==='string'&&actor.trim()===actor&&actor.length>0&&actor.length<=254,'Authenticated actor required');
 // Real authentication and coordinator/maintenance guard are checked on EVERY
 // retry, before reading private history or returning an acknowledgement.
 storage.guard();
 const records=storage.history().map(validRecord);
 assert.ok(records.length<=1000,'Schedule history needs private archival');
 assert.equal(new Set(records.map(record=>record.id)).size,records.length,'Duplicate schedule history identity');
 const requestHash=digest({request,actor}),known=records.find(record=>record.id===request.attempt);
 if(known){
  assert.ok(known.trip===request.trip&&known.actor===actor&&known.requestHash===requestHash,'Transaction identity conflict');
  if(known.state==='committed')return ack(known,storage.read());
  assert.equal(known.state,'prepared','Transaction was aborted; reload and use a new request ID');
 }
 assert.ok(!records.some(record=>record.state==='prepared'&&record.id!==request.attempt),'Recover the pending transaction before another save');
 const rows=storage.read();
 if(known&&digest(rows)!==known.beforeRevision){
  // The atomic committed marker is absent: never replay an old patch over a
  // newer source. Leave the changed source intact and retire this preparation.
  storage.abort(known);throw new Error('Source changed before commit; transaction aborted. Reload.');
 }
 assert.equal(digest(rows),request.before,'Source changed; reload before saving');
 let record=known;
 if(!record){
  assert.ok(records.length<1000,'Schedule history needs private archival');
  let result;
  if(request.action.kind==='undo'){
   const original=records.find(record=>record.id===request.action.transaction&&record.trip===request.trip&&record.state==='committed');
   assert.ok(original,'Committed Undo history unavailable');
   assert.ok(!records.some(record=>record.state==='committed'&&record.undoOf===original.id),'This change was already undone');
   // A compensating edit touches only the original cells. Independent source
   // edits survive, but ANY changed affected cell prevents Undo.
   const inverse=original.writes.map(write=>({...write,before:write.value,value:write.before}));
   const next=patch(rows,inverse);adapter.validateUndo(rows,next,original);
   result={writes:inverse};
  }else result=adapter.prepare(rows,clone(request.action.operations));
  const writes=result.writes.map(write=>({row:write.row,column:write.column,before:write.before,value:write.value}));
  const next=patch(rows,writes);
  adapter.validate(rows,next);
  record=seal({v:1,id:request.attempt,trip:request.trip,actor,requestHash,createdAt:now,state:'prepared',beforeRevision:digest(rows),afterRevision:digest(next),writes,undoOf:request.action.kind==='undo'?request.action.transaction:''});
  assert.ok(JSON.stringify(record).length<=42000,'Submit fewer changes in one save');
  storage.prepare(record);
  const persisted=storage.history().find(item=>item.id===record.id);assert.deepEqual(persisted,record,'Preparation read-back failed; retry the same request');
 }
 // Revalidate on recovered preparations, including newly expired evidence.
 const next=patch(rows,record.writes);assert.equal(digest(next),record.afterRevision,'Prepared patch integrity failed');
 try{adapter.validate(rows,next);}catch(error){storage.abort(record);throw error;}storage.guard();
 assert.equal(digest(storage.read()),record.beforeRevision,'Source changed during validation; retry the same request to recover');
 storage.assertLiteral(record.writes);
 // All-or-nothing source changes and commit marker. If the transport times out,
 // retry exactly this request; the journal determines whether it committed.
 try{storage.commit(record);}catch(_){throw new Error('Save outcome unknown. Retry the same request ID.');}
 const committed=storage.history().find(item=>item.id===record.id);
 assert.deepEqual(committed,{...record,state:'committed'},'Commit read-back failed; retry the same request ID');
 const current=storage.read();assert.equal(digest(current),record.afterRevision,'Source changed after commit. Reload; do not overwrite.');
 return ack(committed,current);
}
function ack(record,current){return {v:1,trip:record.trip,status:'committed',transaction:record.id,requestHash:record.requestHash,revision:record.afterRevision,currentRevision:digest(current),cells:record.writes.map(write=>({row:write.row,column:write.column})),undoOf:record.undoOf};}
function cancel(storage,request,actor){
 command(request);storage.guard();
 const records=storage.history().map(validRecord),matches=records.filter(record=>record.id===request.attempt);
 assert.ok(matches.length<=1,'Duplicate schedule history identity');
 const record=matches[0];
 if(!record)return {v:1,trip:request.trip,status:'not_saved',transaction:request.attempt};
 assert.ok(record.trip===request.trip&&record.actor===actor&&record.requestHash===digest({request,actor}),'Transaction identity conflict');
 if(record.state==='committed')return ack(record,storage.read());
 if(record.state==='prepared')storage.abort(record);
 const reread=storage.history().find(item=>item.id===record.id);
 assert.deepEqual(reread,{...record,state:'aborted'},'Cancellation read-back failed; retry cancellation');
 return {v:1,trip:record.trip,status:'aborted',transaction:record.id};
}
module.exports={run,cancel,patch,validRecord};
