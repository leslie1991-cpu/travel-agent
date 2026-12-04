const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const api=require('../scripts/table-schedule.cjs'),{dummy}=require('../scripts/trip-workbook-dummy.cjs'),registry=require('../scripts/registry-users.cjs');
function fixture(now=Date.now()){
 const staged=registry.stage(dummy().tabs);staged.tabs['Plan origins']=[['Event ID','Original day'],...staged.tabs.Plan.slice(1).map(r=>[r[12],r[0]])];staged.tabs['Trip setup'].find(r=>r[0]==='Source format')[1]='trip-tables-preview-1';staged.tabs['Trip setup'].push(['Schedule editor endpoint','https://script.google.com/macros/s/syntheticEditor123456789012345/exec']);
 return require('../scripts/table-schedule-demo.cjs').prepare({v:1,trip:'demo',tabs:staged.tabs,sharedProfiles:staged.shared,retrievedAt:new Date(now).toISOString()},new Date(now).toISOString());
}
function run(){
 const now=Date.now(),e=fixture(now),rows=api.encode(e),before=JSON.stringify(rows),snapshot=api.publicSnapshot(rows,{now,publicFlightDetails:true});
 assert.equal(snapshot.trip,'demo');assert.equal(snapshot.sourceRevision,api.digest(rows));assert.equal(snapshot.model.sourceRevision,snapshot.sourceRevision);assert.equal(snapshot.checkedAt,new Date(now).toISOString());assert.ok(snapshot.data.registry[0].name);assert.equal(snapshot.data.trips.demo.days.length,4);assert.deepEqual(snapshot.model.history,[]);assert.equal(JSON.stringify(rows),before);assert.throws(()=>api.publicSnapshot(rows,{now,publicFlightDetails:false}),'Policy remains explicit');
 assert.deepEqual(Object.keys(snapshot).sort(),['checkedAt','data','model','sourceRevision','trip','v']);assert.ok(!JSON.stringify(snapshot).includes('schedule-context-v1'));
 const state={authenticated:true,reads:0,guards:0,locks:0,releases:0,changed:false,busy:false};
 const c=vm.createContext({LockService:{getScriptLock:()=>({tryLock:()=>{state.locks++;return !state.busy;},releaseLock:()=>state.releases++})},editorOwner_:()=>{if(!state.authenticated)throw Error('denied');},editorHttpExact_:(value,keys)=>assert.equal(Object.keys(value).sort().join(),Array.from(keys).sort().join()),editorBook_:trip=>{assert.equal(trip,'demo');return{trip:'demo',table:true,policy:true};},editorImmediateGuard_:()=>state.guards++,editorRows_:()=>{state.reads++;return state.changed?[...rows,['changed']]:rows;},TableSchedule:api,Date});
 vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'../itinerary-editor/DemoSnapshot.gs'),'utf8'),c);
 const result=c.getDemoSnapshot({v:1,trip:'demo'});assert.equal(result.sourceRevision,snapshot.sourceRevision);assert.equal(state.reads,2);assert.equal(state.guards,2);assert.equal(state.locks,1);assert.equal(state.releases,1);
 state.authenticated=false;let inputRead=false;assert.throws(()=>c.getDemoSnapshot({get v(){inputRead=true;return 1;}}),/denied/);assert.equal(inputRead,false);assert.equal(state.reads,2);assert.equal(state.locks,1);
 state.authenticated=true;state.busy=true;assert.throws(()=>c.getDemoSnapshot({v:1,trip:'demo'}),/snapshot_busy/);assert.equal(state.releases,1);
 state.busy=false;const original=c.editorRows_;let repeat=0;c.editorRows_=book=>{const result=original(book);return ++repeat===2?[...result,['concurrent-change']]:result;};assert.throws(()=>c.getDemoSnapshot({v:1,trip:'demo'}),/snapshot_source_changed/);assert.equal(state.releases,2);
 console.log('Demo snapshot passed: actual-source compiler and public projection, source-derived registry, explicit privacy policy, identity-before-input, immediate guards and zero source writes. Synthetic Google I/O only.');return snapshot;
}
module.exports={fixture,run};if(require.main===module)run();
