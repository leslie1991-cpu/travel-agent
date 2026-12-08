const assert=require('node:assert/strict'),vm=require('node:vm');
const {fenceLegacy}=require('../scripts/fence-legacy-results.cjs');
for(const protocol of [1,2]){
 const files=[{name:'Code',type:'SERVER_JS',source:'function doGet(e){reads++;if(e&&e.parameter&&e.parameter.deployment==="1")return {identity:"obsolete-writable-package"};return "old-read";} function doPost(e){writes++;return "old-write";}'},{name:'appsscript',type:'JSON',source:'{"runtimeVersion":"V8"}'}],before=JSON.stringify(files),output=fenceLegacy(files,protocol);
 assert.equal(JSON.stringify(files),before);assert.deepEqual(output[1],files[1]);
 const state={reads:0,writes:0,locked:false,releases:0,canLock:true,ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(type){assert.equal(type,'json');return this;}})},LockService:{getScriptLock:()=>({tryLock:ms=>{assert.equal(ms,10000);state.locked=state.canLock;return state.canLock;},releaseLock:()=>{state.locked=false;state.releases++;}})}};
 vm.createContext(state);vm.runInContext(output[0].source,state);
 assert.deepEqual(JSON.parse(state.doPost({}).text),{v:protocol,ok:false,error:'storage_moved'});assert.equal(state.writes,0);assert.equal(state.doGet({parameter:{trip:'example'}}),'old-read');
 const readCount=state.reads,deployment=JSON.parse(state.doGet({parameter:{deployment:'1'}}).text);assert.deepEqual(deployment,{v:protocol,ok:false,error:'storage_moved',fenced:true,protocol});assert.equal(state.reads,readCount,'Deployment probes never execute the obsolete identity handler');assert.doesNotMatch(JSON.stringify(deployment),/obsolete|identity/);
 const fence=JSON.parse(state.doGet({parameter:{d1fence:'1'}}).text);assert.equal(fence.fenced,true);assert.equal(fence.protocol,protocol);assert.ok(Number.isFinite(Date.parse(fence.barrierAt)));assert.equal(state.releases,1);assert.equal(state.locked,false);
 const combined=JSON.parse(state.doGet({parameter:{d1fence:'1',deployment:'1'}}).text);assert.equal(combined.fenced,true);assert.ok(combined.barrierAt,'The lock barrier retains priority when both probes are requested');assert.equal(state.releases,2);assert.equal(state.reads,readCount);
 state.canLock=false;assert.deepEqual(JSON.parse(state.doGet({parameter:{d1fence:'1'}}).text),{v:1,ok:false,error:'busy'});assert.equal(state.releases,2,'A failed barrier never releases a lock it did not obtain');assert.equal(state.reads,readCount);
 assert.equal(state.doGet(),'old-read');assert.equal(state.doGet({parameter:{deployment:'0'}}),'old-read');assert.equal(state.reads,readCount+2);assert.throws(()=>fenceLegacy(output,protocol),/already fenced/);
}
console.log('Legacy result fence: POST denial, fenced deployment metadata, unchanged reads/package, lock barrier/busy handling and no Google writes passed.');
