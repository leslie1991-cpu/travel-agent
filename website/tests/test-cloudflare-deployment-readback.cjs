'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {latestDeployment,reconcileDeployment,assertReleaseSettings}=require('../scripts/cloudflare-deployment-readback.cjs');
const old='11111111-1111-4111-8111-111111111111',expected='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const state=(version,id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')=>({id,versions:[{version_id:version,percentage:100}]}),previous=state(old),current=state(expected,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
function fixture(values){let reads=0,clock=0;const delays=[],signals=[];return {options:{expectedVersion:expected,previous,readLatest:async({signal})=>{signals.push(signal);return values[Math.min(reads++,values.length-1)];},now:()=>clock,delay:async ms=>{clock+=ms;delays.push(ms);}},reads:()=>reads,delays,signals};}
test('known previous read followed by accepted version reconciles without repeating deployment',async()=>{
 const f=fixture([previous,current]),r=await reconcileDeployment(f.options);
 assert.equal(r.state,'deployment_verified');assert.equal(f.reads(),2);assert.deepEqual(f.delays,[2000]);assert.equal(r.remoteWrites,0);assert.equal(r.nextAction,'verify_exact_static_runtime_and_bindings');assert.equal(r.observations.length,2);assert.equal(r.elapsedMs,2000);assert(f.signals.every(s=>s instanceof AbortSignal));
});
test('immediate accepted read needs no wait and never certifies static/runtime checks',async()=>{
 const f=fixture([current]),r=await reconcileDeployment(f.options);assert.equal(r.state,'deployment_verified');assert.equal(f.reads(),1);assert.deepEqual(f.delays,[]);assert(!Object.hasOwn(r,'runtimeVerified'));assert(!Object.hasOwn(r,'browserVerified'));
});
test('persistent prior state is bounded by reads and deadline with no deployment retry',async()=>{
 const f=fixture([previous]),r=await reconcileDeployment({...f.options,maxReads:3});assert.equal(r.state,'deployment_pending');assert.equal(f.reads(),3);assert.equal(r.elapsedMs,4000);
 const g=fixture([previous]),s=await reconcileDeployment({...g.options,maxWaitMs:2500});assert.equal(s.state,'deployment_pending');assert.equal(g.reads(),2);assert.deepEqual(g.delays,[2000,500]);assert.equal(s.elapsedMs,2500);
});
test('another release, another deployment of the old version, and mixed rollout stop immediately',async()=>{
 for(const changed of [state(other),state(old,current.id),state(expected,previous.id),{id:current.id,versions:[{version_id:expected,percentage:50},{version_id:old,percentage:50}]}]){
  const f=fixture([changed,current]),r=await reconcileDeployment(f.options);assert.equal(r.state,'deployment_changed');assert.equal(f.reads(),1);assert.equal(r.nextAction,'owner_review_without_write_retry');assert.deepEqual(f.delays,[]);
 }
});
test('transport and malformed read errors are bounded, sanitized and not retried',async()=>{
 const f=fixture([{}]),r=await reconcileDeployment(f.options);assert.equal(r.state,'verification_failed');assert.equal(f.reads(),1);
 const g=fixture([current]),s=await reconcileDeployment({...g.options,readLatest:async()=>{throw Error('private-token-do-not-leak');}});assert.equal(s.state,'verification_failed');assert(!JSON.stringify(s).includes('private-token'));
});
test('a read that ignores abort cannot hang reconciliation',async()=>{
 let signal;const f=fixture([current]),r=await reconcileDeployment({...f.options,readTimeoutMs:15,readLatest:({signal:s})=>{signal=s;return new Promise(()=>{});}});assert.equal(r.state,'verification_failed');assert(signal.aborted);assert.equal(r.observations[0].outcome,'read_failed');
});
test('a late valid read cannot be accepted after the total deadline',async()=>{
 let clock=0;const f=fixture([current]),r=await reconcileDeployment({...f.options,maxWaitMs:10,now:()=>clock,readLatest:async()=>{clock=11;return current;}});assert.equal(r.state,'deployment_pending');assert.equal(r.observations[0].outcome,'deadline_exceeded');
});
test('the real global deadline bounds a stalled delay even if the supplied clock stops',async()=>{
 const f=fixture([previous]),started=performance.now();
 const r=await reconcileDeployment({...f.options,maxWaitMs:15,delay:()=>new Promise(()=>{})});
 assert.equal(r.state,'deployment_pending');assert.equal(f.reads(),1);assert(performance.now()-started<1000);
});
test('the real global deadline aborts a stalled read before its longer per-read timeout',async()=>{
 const f=fixture([current]);let signal;
 const r=await reconcileDeployment({...f.options,maxWaitMs:15,readTimeoutMs:5000,readLatest:({signal:s})=>{signal=s;return new Promise(()=>{});}});
 assert.equal(r.state,'deployment_pending');assert(signal.aborted);assert.equal(r.observations[0].outcome,'deadline_exceeded');
});
test('failed delay is sanitized and cannot trigger another read or deploy',async()=>{
 const f=fixture([previous,current]),r=await reconcileDeployment({...f.options,delay:async()=>{throw Error('private-delay-secret');}});
 assert.equal(r.state,'verification_failed');assert.equal(f.reads(),1);assert(!JSON.stringify(r).includes('private-delay-secret'));assert.equal(r.observations.at(-1).outcome,'wait_failed');
});
test('bad targets, unsafe bounds and mixed prior state reject before reads',async()=>{
 for(const override of [{expectedVersion:'bad'},{expectedVersion:old},{maxWaitMs:60001},{maxReads:21},{intervalMs:0},{readTimeoutMs:0},{previous:{id:previous.id,versions:[{version_id:old,percentage:50},{version_id:other,percentage:50}]}}]){
  const f=fixture([current]);await assert.rejects(reconcileDeployment({...f.options,...override}));assert.equal(f.reads(),0);
 }
});
test('bad or backwards clock cannot extend the deadline',async()=>{
 const f=fixture([previous]);let n=0;await assert.rejects(reconcileDeployment({...f.options,now:()=>n++===0?10:9}),/clock/);assert.equal(f.reads(),0);
});
test('management adapter discards private metadata and rejects malformed versions',()=>{
 const response={success:true,result:{deployments:[{...current,strategy:'percentage',author_email:'private@example.invalid',annotations:{private:'secret'}}]}};
 assert.deepEqual(latestDeployment(response),current);assert(!JSON.stringify(latestDeployment(response)).includes('private'));
 for(const v of [{success:false}, {success:true,result:{deployments:[]}}, {success:true,result:{deployments:[{...current,strategy:'unknown'}]}}, {success:true,result:{deployments:[{...current,strategy:'percentage',versions:[{version_id:expected,percentage:99}]}]}}])assert.throws(()=>latestDeployment(v));
});
const settings=()=>({compatibility_date:'2026-12-01',compatibility_flags:['nodejs_compat'],bindings:[{type:'d1',name:'TRAVEL_DB',id:'private-db-id'}],annotations:{'workers/tag':'old-tag','workers/message':'old message','workers/triggered_by':'upload',unknown:'retained'},metadata:{cron:'0 0 * * *'},future_setting:{retain:true}});
const issued={tag:'reviewed-release',message:'Reviewed small release'};
const annotated=before=>({...structuredClone(before),annotations:{...before.annotations,'workers/tag':issued.tag,'workers/message':issued.message}});
test('release settings accept only the exact issued annotations without mutating inputs',()=>{
 const before=settings(),after=annotated(before),originalBefore=structuredClone(before),originalAfter=structuredClone(after);
 assert.equal(assertReleaseSettings(before,after,issued),true);
 assert.deepEqual(before,originalBefore);assert.deepEqual(after,originalAfter);
 assert.equal(assertReleaseSettings(after,after,issued),true);
});
test('release settings preserve triggered_by, unknown annotations, bindings, cron and future settings',()=>{
 for(const change of [
  value=>{value.annotations['workers/triggered_by']='dashboard';},
  value=>{value.annotations.unknown='changed';},
  value=>{value.annotations.added='new';},
  value=>{delete value.annotations.unknown;},
  value=>{value.bindings[0].id='private-changed-binding';},
  value=>{value.metadata.cron='0 * * * *';},
  value=>{value.future_setting.retain=false;},
 ]){
  const before=settings(),after=annotated(before);change(after);
  assert.throws(()=>assertReleaseSettings(before,after,issued),error=>error.message==='Release settings changed beyond the explicitly issued tag/message'&&!error.message.includes('private'));
 }
});
test('release settings reject wrong tag/message and missing or implicit annotation expectations',()=>{
 for(const field of ['workers/tag','workers/message']){
  const before=settings(),after=annotated(before);after.annotations[field]='wrong';assert.throws(()=>assertReleaseSettings(before,after,issued));
 }
 for(const expectation of [undefined,{}, {tag:issued.tag},{...issued,ignore:['bindings']},{...issued,tag:null}])assert.throws(()=>assertReleaseSettings(settings(),annotated(settings()),expectation));
 for(const before of [null,[],{annotations:null},{annotations:[]}])assert.throws(()=>assertReleaseSettings(before,annotated(settings()),issued));
});
