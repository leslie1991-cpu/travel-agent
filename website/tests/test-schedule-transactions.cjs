const assert=require('node:assert/strict');
const {run,cancel,validRecord}=require('../scripts/schedule-transactions.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const state={rows:[['header'],['09:00','unchanged'],['12:00']],records:[],commits:0,guard:true,formula:false};
 const storage={
  guard(){assert.ok(state.guard,'Coordinator maintenance');},read:()=>clone(state.rows),history:()=>clone(state.records),
  prepare(record){state.records.push(clone(record));},
  abort(record){state.records.find(item=>item.id===record.id).state='aborted';},
  assertLiteral(){assert.ok(!state.formula,'Formula cannot be overwritten');},
  commit(record){const rows=clone(state.rows);for(const write of record.writes)rows[write.row][write.column]=write.value;
   state.rows=rows;state.records.find(item=>item.id===record.id).state='committed';state.commits++;
  }
 };
 const adapter={prepare(rows,operations){return {writes:operations.map(operation=>{assert.deepEqual(Object.keys(operation).sort(),['kind','value']);assert.equal(operation.kind,'time');return {row:1,column:0,before:rows[1][0],value:operation.value};})};},validate(before,after){assert.equal(after[1][1],before[1][1]);assert.match(after[1][0],/^\d\d:\d\d$/);},validateUndo(before,after){this.validate(before,after);}};
 const request={v:1,trip:'example',attempt:'synthetic-attempt-0001',before:digest(state.rows),action:{kind:'apply',operations:[{kind:'time',value:'10:00'}]}};
 return {state,storage,adapter,request};
}
function save(f){return run(f.storage,f.adapter,f.request,'editor@example.invalid','2026-12-02T00:00:00Z');}
{
 const f=fixture();f.request.action.operations=[{id:'retained-stop',kind:'skip',date:'2099-01-01',start:'09:00',minutes:60}];
 f.storage.read=()=>{throw Error('Source must not be read for a caller-supplied inverse');};
 assert.throws(()=>save(f),/Unexpected transaction fields/,'Nonstructural Google RPC cannot pass a targeted skip through to the kernel');
 assert.equal(f.state.commits,0);assert.equal(f.state.records.length,0);
}
{
 const f=fixture(),response=save(f);assert.equal(response.status,'committed');assert.equal(f.state.rows[1][0],'10:00');assert.equal(f.state.commits,1);assert.deepEqual(save(f),response);assert.equal(f.state.commits,1);
 f.state.rows[2][0]='12:30';assert.equal(save(f).currentRevision,digest(f.state.rows),'Old ACK never overwrites a newer source');
 const undo={v:1,trip:'example',attempt:'synthetic-undo-000001',before:digest(f.state.rows),action:{kind:'undo',transaction:f.request.attempt}};
 run(f.storage,f.adapter,undo,'second@example.invalid');assert.equal(f.state.rows[1][0],'09:00');assert.equal(f.state.rows[2][0],'12:30','Undo preserves unrelated newer edit');
 assert.throws(()=>run(f.storage,f.adapter,{...undo,attempt:'synthetic-undo-000002',before:digest(f.state.rows)},'second@example.invalid'),/already undone/);
 assert.throws(()=>run(f.storage,f.adapter,f.request,'second@example.invalid'),/identity conflict/);
}
for(const stage of ['prepare-before','prepare-after','commit-before','commit-after','readback']){
 const f=fixture(),prepare=f.storage.prepare,commit=f.storage.commit,history=f.storage.history;let fail=true;
 f.storage.prepare=record=>{if(fail&&stage==='prepare-before'){fail=false;throw new Error('network');}prepare(record);if(fail&&stage==='prepare-after'){fail=false;throw new Error('network');}};
 f.storage.commit=record=>{if(fail&&stage==='commit-before'){fail=false;throw new Error('network');}commit(record);if(fail&&stage==='commit-after'){fail=false;throw new Error('network');}};
 f.storage.history=()=>{if(fail&&stage==='readback'&&f.state.commits){fail=false;throw new Error('network');}return history();};
 assert.throws(()=>save(f));assert.equal(save(f).status,'committed');assert.equal(f.state.commits,1,stage+' recovery cannot duplicate a source write');
}
{
 const f=fixture();f.storage.commit=()=>{throw new Error('timeout');};assert.throws(()=>save(f),/outcome unknown/);assert.equal(f.state.records[0].state,'prepared');
 const newRequest={...f.request,attempt:'synthetic-attempt-0002'};assert.throws(()=>run(f.storage,f.adapter,newRequest,'editor@example.invalid'),/pending transaction/);
 f.state.rows[2][0]='13:00';assert.throws(()=>save(f),/aborted/);assert.equal(f.state.records[0].state,'aborted');assert.equal(f.state.rows[1][0],'09:00');
}
{
 const f=fixture();save(f);f.state.rows[1][0]='11:00';
 assert.throws(()=>run(f.storage,f.adapter,{v:1,trip:'example',attempt:'synthetic-undo-conflict',before:digest(f.state.rows),action:{kind:'undo',transaction:f.request.attempt}},'editor@example.invalid'),/cell changed/);
 assert.equal(f.state.rows[1][0],'11:00');
 f.state.guard=false;assert.throws(()=>save(f),/maintenance/,'Idempotent ACK is authenticated/guarded too');
}
{
 const f=fixture();f.state.formula=true;assert.throws(()=>save(f),/Formula/);assert.equal(f.state.commits,0);
 const record=clone(f.state.records[0]);record.writes[0].value='11:00';assert.throws(()=>validRecord(record),/integrity/);
}
for(const mutate of [r=>r.workbook='other',r=>r.action.path='anything',r=>r.action.operations=[],r=>r.before='stale',r=>r.action.kind='delete']){
 const f=fixture();mutate(f.request);assert.throws(()=>save(f));assert.equal(f.state.commits,0);
}
{
 const f=fixture(),commit=f.storage.commit;f.storage.commit=()=>{throw Error('timeout');};assert.throws(()=>save(f));
 const result=cancel(f.storage,f.request,'editor@example.invalid');assert.equal(result.status,'aborted');assert.equal(cancel(f.storage,f.request,'editor@example.invalid').status,'aborted');assert.equal(f.state.rows[1][0],'09:00');
 f.storage.commit=commit;f.request.attempt='synthetic-after-cancel';assert.equal(save(f).status,'committed');assert.equal(cancel(f.storage,f.request,'editor@example.invalid').status,'committed','Cancellation never rolls back a committed edit');
 assert.throws(()=>cancel(f.storage,f.request,'other@example.invalid'),/identity conflict/);
}
{
 const f=fixture();f.storage.commit=()=>{throw Error('timeout');};assert.throws(()=>save(f));f.adapter.validate=()=>{throw Error('Evidence expired');};assert.throws(()=>save(f),/expired/);assert.equal(f.state.records[0].state,'aborted','Expired evidence cannot leave a permanent pending transaction');
}
{
 const f=fixture(),commit=f.storage.commit;f.storage.commit=record=>{commit(record);f.state.rows[2][0]='14:00';};
 assert.throws(()=>save(f),/changed after commit/);const ack=save(f);assert.equal(ack.status,'committed');assert.equal(ack.currentRevision,digest(f.state.rows));assert.notEqual(ack.currentRevision,ack.revision);assert.equal(f.state.commits,1,'Post-commit source change never causes a replay');
}
console.log('Schedule transaction regressions passed: atomic source/journal contract, exact retries, both editors, prepared recovery, private history integrity, formula guard, narrow compensating Undo and intervening edits.');
module.exports={fixture};
