const assert=require('node:assert/strict'),reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),planner=require('../scripts/entity-structural-schedule.cjs'),tx=require('../scripts/entity-structural-transactions.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs'),clone=v=>JSON.parse(JSON.stringify(v));
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies(),stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')]));
const prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical},original={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:prepared.tables},options={now,publicFlightDetails:true},actor='a'.repeat(64),otherActor='b'.repeat(64),model=planner.describe(original,options),first=model.plan[0],other=model.plan[3];
function harness(){
 const state={source:clone(original),history:[],guards:0,commits:0,authorized:true,fail:'',afterPrepare:null};
 const storage={guard(){state.guards++;assert.ok(state.authorized,'Google identity/protection rejected');},read:()=>clone(state.source),history:()=>clone(state.history),
  prepare(record){state.history.push(clone(record));if(state.afterPrepare)state.afterPrepare();},abort(record){state.history.find(r=>r.id===record.id).state='aborted';},
  commit(record,candidate,planning){assert.deepEqual(planner.verify(state.source,planning,candidate,options).transition,record.transition);if(state.fail==='before')throw Error('Timeout before commit');state.source=clone(candidate);state.history.find(r=>r.id===record.id).state='committed';state.commits++;if(state.fail==='after')throw Error('Timeout after commit');}};
 return {state,storage};
}
let sequence=0;
const request=(h,operations)=>({v:1,trip:'example',attempt:'synthetic-structural-'+String(++sequence).padStart(6,'0'),before:feed.read(h.state.source,options).sourceRevision,action:{kind:'apply',operations}});
const move={id:first.id,kind:'time',date:other.date,start:'15:00',minutes:60};
{
 const h=harness(),skip=request(h,[{id:first.id,kind:'skip'}]);tx.run(h.storage,skip,actor,options);const before=planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id);
 const untime=request(h,[{id:first.id,kind:'unschedule'}]);h.state.fail='after';assert.throws(()=>tx.run(h.storage,untime,actor,options),/outcome unknown/);h.state.fail='';
 assert.equal(tx.run(h.storage,untime,actor,options).status,'committed');assert.equal(h.state.commits,2,'An uncertain untimed restore is committed at most once');
 const restored=planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id);assert.deepEqual(restored,{...before,skipped:false,unscheduled:true});
 const record=h.state.history.find(r=>r.id===untime.attempt);assert.deepEqual(record.inverse,[{id:first.id,kind:'skip'}]);
 tx.run(h.storage,{v:1,trip:'example',attempt:'synthetic-untime-undo-0001',before:feed.read(h.state.source,options).sourceRevision,action:{kind:'undo',transaction:untime.attempt}},otherActor,options);
 assert.deepEqual(planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id),before,'Undo returns to the exact skipped source state');
 assert.throws(()=>tx.run(h.storage,request(h,[{...move,kind:'unschedule'}]),actor,options),/fields/,'Public unschedule cannot carry forged target clocks');
}
{
 const h=harness(),untime=request(h,[{id:first.id,kind:'unschedule'}]);tx.run(h.storage,untime,actor,options);const untimed=planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id);
 const assigned=request(h,[move]);tx.run(h.storage,assigned,actor,options);assert.ok(!planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id).unscheduled);
 const record=h.state.history.find(r=>r.id===assigned.attempt);assert.deepEqual(record.inverse,[{id:first.id,kind:'unschedule',date:first.date,start:first.start,minutes:first.minutes}]);
 tx.run(h.storage,{v:1,trip:'example',attempt:'synthetic-assignment-undo-0001',before:feed.read(h.state.source,options).sourceRevision,action:{kind:'undo',transaction:assigned.attempt}},otherActor,options);
 assert.deepEqual(planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id),untimed,'Undo of assignment restores the untimed state and exact old reference slot');
}
{
 const h=harness(),untime=request(h,[{id:first.id,kind:'unschedule'}]);tx.run(h.storage,untime,actor,options);const record=h.state.history.find(r=>r.id===untime.attempt);assert.deepEqual(record.inverse,[{id:first.id,kind:'restore',date:first.date,start:first.start,minutes:first.minutes}]);
 tx.run(h.storage,{v:1,trip:'example',attempt:'synthetic-unschedule-timed-undo',before:feed.read(h.state.source,options).sourceRevision,action:{kind:'undo',transaction:untime.attempt}},otherActor,options);assert.deepEqual(planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id),first,'Undo from a timed activity restores its exact assigned slot');
}
{
 const h=harness(),skip=request(h,[{id:first.id,kind:'skip'}]);tx.run(h.storage,skip,actor,options);
 const before=planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id);
 const restore=request(h,[{...move,kind:'restore'}]);h.state.fail='after';assert.throws(()=>tx.run(h.storage,restore,actor,options),/outcome unknown/);h.state.fail='';
 assert.equal(tx.run(h.storage,restore,actor,options).status,'committed');assert.equal(h.state.commits,2,'Restored target is applied exactly once');
 const record=h.state.history.find(record=>record.id===restore.attempt);assert.deepEqual(record.inverse,[{id:first.id,kind:'skip',date:before.date,start:before.start,minutes:before.minutes}]);
 tx.run(h.storage,{v:1,trip:'example',attempt:'synthetic-addback-undo-0001',before:feed.read(h.state.source,options).sourceRevision,action:{kind:'undo',transaction:restore.attempt}},otherActor,options);
 assert.deepEqual(planner.describe(h.state.source,options).plan.find(stop=>stop.id===first.id),before,'Undo restores the exact original skipped day/time/duration');
 assert.throws(()=>tx.run(h.storage,request(h,[{...move,kind:'skip'}]),actor,options),/fields/,'Caller-supplied skip targets never enter the trusted inverse path');
 for(const changes of [{start:undefined},{extra:true}]){const op={...move,kind:'restore',...changes};if(op.start===undefined)delete op.start;assert.throws(()=>tx.run(h.storage,request(h,[op]),actor,options),/fields/);}
}
{
 const h=harness(),r=request(h,[{id:first.id,kind:'skip'}]),retained=clone(h.state.source);
 const bogus={sourceRevision:r.before,plan:[]};
 const prepared=tx.prepare(h.state.source,r,actor,[],{...options,model:bogus,beforePlan:bogus.plan,afterPlan:bogus.plan});
 assert.deepEqual(prepared.beforePlan,model.plan,'Plan evidence is freshly derived, never taken from caller options');
 assert.deepEqual(prepared.afterPlan,planner.describe(prepared.candidate,options).plan);
 for(const plan of [prepared.beforePlan,prepared.afterPlan]){
  assert.ok(Object.isFrozen(plan));assert.ok(plan.every(Object.isFrozen));
  assert.throws(()=>plan.push({id:'forged'}),/extensible|read only|frozen/i);
  const before=plan[0].start;Reflect.set(plan[0],'start','00:01');assert.equal(plan[0].start,before);
 }
 const beforePlan=clone(prepared.beforePlan),afterPlan=clone(prepared.afterPlan);
 prepared.candidate.tabs.Plan[1][0]='mutated proposal';prepared.record.inverse[0].start='00:01';prepared.planning.operations[0].id='forged';
 assert.deepEqual(prepared.beforePlan,beforePlan);assert.deepEqual(prepared.afterPlan,afterPlan);assert.deepEqual(h.state.source,retained);
 assert.throws(()=>tx.prepare(h.state.source,{...r,before:'0'.repeat(64)},actor,[],{...options,model:bogus,beforePlan:model.plan,afterPlan:model.plan}),/Source changed/);
}
for(const operation of [move,{id:first.id,kind:'skip'}]){
 const h=harness(),r=request(h,[operation]),ack=tx.run(h.storage,r,actor,options);
 assert.equal(ack.status,'committed');assert.equal(h.state.commits,1);assert.equal(ack.currentRevision,feed.read(h.state.source,options).sourceRevision);
 assert.deepEqual(tx.run(h.storage,r,actor,options),ack);assert.equal(h.state.commits,1,'Exact retry does not apply twice');
 const undo={v:1,trip:'example',attempt:'synthetic-compensating-'+String(sequence).padStart(6,'0'),before:ack.revision,action:{kind:'undo',transaction:r.attempt}};
 assert.equal(tx.run(h.storage,undo,otherActor,options).status,'committed');
 assert.deepEqual(planner.describe(h.state.source,options).plan.find(p=>p.id===first.id),first,'Server-controlled Undo restores schedule state');
 assert.throws(()=>tx.run(h.storage,{...undo,attempt:'synthetic-second-undo-0001',before:feed.read(h.state.source,options).sourceRevision},actor,options),/already undone/);
 assert.throws(()=>tx.run(h.storage,r,otherActor,options),/identity conflict/);
 h.state.authorized=false;assert.throws(()=>tx.run(h.storage,r,actor,options),/identity\/protection/,'Even committed retries must reauthenticate');
}
for(const fail of ['before','after']){
 const h=harness(),r=request(h,[move]);h.state.fail=fail;assert.throws(()=>tx.run(h.storage,r,actor,options),/outcome unknown/);
 assert.equal(h.state.history[0].state,fail==='before'?'prepared':'committed');h.state.fail='';
 assert.equal(tx.run(h.storage,r,actor,{...options,now:now+1000}).status,'committed');assert.equal(h.state.commits,1,'Retry/recovery must commit at most once');
}
{
 const h=harness(),r=request(h,[move]);h.state.fail='before';assert.throws(()=>tx.run(h.storage,r,actor,options));
 assert.throws(()=>tx.run(h.storage,request(h,[{id:first.id,kind:'skip'}]),actor,options),/pending transaction/);
 assert.throws(()=>tx.run(h.storage,{...r,action:{kind:'apply',operations:[{id:first.id,kind:'skip'}]}},actor,options),/identity conflict/);
 assert.equal(tx.cancel(h.storage,r,actor,options).status,'aborted');assert.throws(()=>tx.run(h.storage,r,actor,options),/aborted/);
 assert.equal(tx.cancel(h.storage,r,actor,options).status,'aborted');assert.equal(h.state.commits,0);
}
{
 const h=harness(),r=request(h,[move]);h.state.fail='after';assert.throws(()=>tx.run(h.storage,r,actor,options));assert.equal(tx.cancel(h.storage,r,actor,options).status,'committed','Discard after a timeout cannot undo a committed save');
}
{
 const h=harness(),r=request(h,[move]);h.state.fail='before';assert.throws(()=>tx.run(h.storage,r,actor,options));
 h.state.source.registryTrips[1][1]='New name';const retained=clone(h.state.source);
 assert.throws(()=>tx.run(h.storage,r,actor,options),/Source changed before commit/);assert.equal(h.state.history[0].state,'aborted');assert.deepEqual(h.state.source,retained,'Recovery never overwrites newer source');
}
{
 const h=harness(),r=request(h,[move]);h.state.fail='before';assert.throws(()=>tx.run(h.storage,r,actor,options));
 assert.throws(()=>tx.run(h.storage,r,actor,{...options,now:Date.parse('2100-01-01T00:00:00Z')+1}),/expired|evidence/i);assert.equal(h.state.history[0].state,'aborted','Expired evidence retires a pending preparation');
}
{
 const h=harness(),r=request(h,[move]);tx.run(h.storage,r,actor,options);const undo={v:1,trip:'example',attempt:'synthetic-undo-guard-001',before:'',action:{kind:'undo',transaction:r.attempt}};
 h.state.source.registryTrips[1][1]='New trip name';undo.before=feed.read(h.state.source,options).sourceRevision;
 assert.equal(tx.run(h.storage,undo,otherActor,options).status,'committed');assert.equal(h.state.source.registryTrips[1][1],'New trip name','Unrelated later data survives Undo');
}
{
 const h=harness(),r=request(h,[move]);tx.run(h.storage,r,actor,options);
 const later=request(h,[{id:first.id,kind:'time',date:other.date,start:'16:00',minutes:60}]);tx.run(h.storage,later,actor,options);
 assert.throws(()=>tx.run(h.storage,{v:1,trip:'example',attempt:'synthetic-conflict-undo-001',before:feed.read(h.state.source,options).sourceRevision,action:{kind:'undo',transaction:r.attempt}},actor,options),/affected table/);
 const corrupt=clone(h.state.history[0]);corrupt.inverse[0].start='10:00';assert.throws(()=>tx.validRecord(corrupt),/integrity/);
}
console.log('Compact structural transactions passed: constrained moves/skips, exact authenticated retry/recovery, timeout before/after atomic commit, cancellation, source races, expired evidence, server-only compensating Undo, retained unrelated edits, affected-table conflicts and strict history integrity. Actual Google/browser activation remains separate.');
