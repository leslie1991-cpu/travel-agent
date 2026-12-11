// Owner tooling only: reconcile an accepted deploy through bounded READS.
// No upload/deploy callback, credentials, network client or retry of a write.
'use strict';
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const keys=(value,list)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()===list.slice().sort().join();
function snapshot(value){
 assert.ok(keys(value,['id','versions'])&&uuid(value.id),'Invalid deployment snapshot');
 assert.ok(Array.isArray(value.versions)&&value.versions.length>0&&value.versions.length<=20&&Object.keys(value.versions).length===value.versions.length,'Invalid deployment versions');
 const seen=new Set(),versions=value.versions.map(item=>{
  assert.ok(keys(item,['version_id','percentage'])&&uuid(item.version_id)&&!seen.has(item.version_id)&&Number.isFinite(item.percentage)&&item.percentage>0&&item.percentage<=100,'Invalid deployment versions');
  seen.add(item.version_id);return Object.freeze({version_id:item.version_id,percentage:item.percentage});
 }).sort((a,b)=>a.version_id.localeCompare(b.version_id));
 assert.ok(Math.abs(versions.reduce((sum,item)=>sum+item.percentage,0)-100)<0.000001,'Invalid deployment percentages');
 return Object.freeze({id:value.id,versions:Object.freeze(versions)});
}
function latestDeployment(response){
 assert.ok(response?.success===true&&Array.isArray(response.result?.deployments)&&response.result.deployments.length>0,'Invalid deployment response');
 const latest=response.result.deployments[0];
 assert.equal(latest?.strategy,'percentage','Unexpected deployment strategy');
 return snapshot({id:latest.id,versions:latest.versions});
}
// Compare management API settings result objects after an explicitly annotated
// release. Only the two values issued by this release may differ; preserve every
// other annotation, setting and binding, including keys not known to this tool.
function assertReleaseSettings(before,after,issued){
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
 assert.ok(object(before)&&object(after)&&object(before.annotations)&&object(after.annotations),'Invalid release settings');
 assert.ok(keys(issued,['tag','message'])&&typeof issued.tag==='string'&&typeof issued.message==='string','Explicit release tag and message required');
 const expected={...before,annotations:{...before.annotations,'workers/tag':issued.tag,'workers/message':issued.message}};
 // Do not include settings (which may contain private binding values) in errors.
 assert.ok(isDeepStrictEqual(after,expected),'Release settings changed beyond the explicitly issued tag/message');
 return true;
}
async function reconcileDeployment({expectedVersion,previous,readLatest,maxWaitMs=30000,maxReads=16,intervalMs=2000,readTimeoutMs=5000,now=()=>performance.now(),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 assert.ok(uuid(expectedVersion),'Invalid expected version');
 const prior=snapshot(previous);
 assert.ok(prior.versions.length===1&&prior.versions[0].percentage===100&&prior.versions[0].version_id!==expectedVersion,'Expected one distinct previous production version');
 assert.equal(typeof readLatest,'function','Read-only deployment callback required');
 for(const [value,min,max]of [[maxWaitMs,1,60000],[maxReads,1,20],[intervalMs,1,5000],[readTimeoutMs,1,10000]])assert.ok(Number.isSafeInteger(value)&&value>=min&&value<=max,'Invalid reconciliation bound');
 assert.ok(typeof now==='function'&&typeof delay==='function','Invalid reconciliation clock');
 const start=now();assert.ok(Number.isFinite(start),'Invalid reconciliation clock');let last=start;
 const observations=[];
 const elapsed=()=>{const current=now();assert.ok(Number.isFinite(current)&&current>=last,'Invalid reconciliation clock');last=current;return current-start;};
 const result=state=>({v:1,state,expectedVersion,observations,elapsedMs:elapsed(),remoteWrites:0,nextAction:state==='deployment_verified'?'verify_exact_static_runtime_and_bindings':state==='deployment_pending'?'owner_read_only_reconciliation':'owner_review_without_write_retry'});
 const expired=Symbol('total deadline');let deadlineTimer;
 const deadline=new Promise(resolve=>{deadlineTimer=setTimeout(()=>resolve(expired),maxWaitMs);});
 try{
 for(let index=0;index<maxReads;index++){
  const remaining=maxWaitMs-elapsed();if(remaining<=0)return result('deployment_pending');
  const controller=new AbortController();let timer,observed;
  try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('read_deadline'));},Math.min(remaining,readTimeoutMs));});
   const value=await Promise.race([Promise.resolve().then(()=>readLatest({signal:controller.signal})),timeout,deadline]);
   if(value===expired){controller.abort();observations.push({read:index+1,elapsedMs:elapsed(),outcome:'deadline_exceeded'});return result('deployment_pending');}
   observed=snapshot(value);
  }catch{
   observations.push({read:index+1,elapsedMs:elapsed(),outcome:'read_failed'});return result('verification_failed');
  }finally{clearTimeout(timer);}
  const done=elapsed();
  if(done>maxWaitMs){observations.push({read:index+1,elapsedMs:done,outcome:'deadline_exceeded'});return result('deployment_pending');}
  observations.push({read:index+1,elapsedMs:done,deployment:observed});
  if(observed.id===prior.id&&JSON.stringify(observed)!==JSON.stringify(prior))return result('deployment_changed');
  if(observed.versions.length===1&&observed.versions[0].version_id===expectedVersion&&observed.versions[0].percentage===100)return result('deployment_verified');
  // Only the exact known prior deployment can be an eventually consistent read.
  // A different/mixed deployment is another owner's state, not a reason to retry.
  if(JSON.stringify(observed)!==JSON.stringify(prior))return result('deployment_changed');
  if(index+1===maxReads||done>=maxWaitMs)return result('deployment_pending');
  try{
   if(await Promise.race([Promise.resolve().then(()=>delay(Math.min(intervalMs,maxWaitMs-done))),deadline])===expired)return result('deployment_pending');
  }catch{
   observations.push({read:index+1,elapsedMs:elapsed(),outcome:'wait_failed'});return result('verification_failed');
  }
 }
 return result('deployment_pending');
 }finally{clearTimeout(deadlineTimer);}
}
module.exports={latestDeployment,reconcileDeployment,assertReleaseSettings};
