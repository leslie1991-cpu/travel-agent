const assert=require('node:assert/strict');
const crypto=require('node:crypto');
globalThis.crypto??=crypto.webcrypto;
const clone=value=>JSON.parse(JSON.stringify(value));
const endpoint='https://script.google.com/macros/s/'+'A'.repeat(30)+'/exec';
const clock=Date.parse('2026-12-08T01:00:00Z');
const fixture=()=>({days:[{date:'2026-12-08',stops:[]}],images:{},schedules:{},sections:{overview:{dataFeed:{endpoint},participants:[{id:'alex',name:['Alex','亚历克斯']}],quiz:{id:'mixed',title:['Mixed','综合'],questions:Array.from({length:10},(_,index)=>({id:'question-'+index,prompt:['Question '+index,'问题 '+index],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']],answer:index%4}))}},arrival:{},route:{'2026-12-08':{dinner:{groups:[[['Local','本地'],[{id:'alpha',name:['Alpha','甲'],source:'https://example.invalid/alpha'}]]]},lunch:{meal:'lunch',groups:[[['Local','本地'],[{name:'Beta',source:'https://example.invalid/beta'}]]]}}}}});
async function main(){
 const {createCatalogProvider,catalogDigest}=await import('../worker/catalog.mjs');let checks=0;
 const run=async(name,fn)=>{await fn();checks++;};
 const envelope=async(data=fixture(),values={})=>({v:1,ok:true,contract:1,trip:'example',revision:await catalogDigest(data),checkedAt:new Date(clock).toISOString(),changedAt:new Date(clock-1000).toISOString(),data,...values});
 const denied=promise=>assert.rejects(promise,{message:'catalog_unavailable'});
 await run('assets fallback performs no upstream request and isolates mutations',async()=>{
  const data=fixture();delete data.sections.overview.dataFeed;const provider=createCatalogProvider({fetchImpl:()=>{throw Error('unexpected');}});
  const result=await provider.load(data,{trip:'example'});assert.deepEqual(result,data);result.sections.overview.participants.length=0;assert.equal(data.sections.overview.participants.length,1);
 });
 await run('pinned request shape, canonical digest, caching and copy isolation',async()=>{
  let calls=0,time=clock;const live=fixture();live.sections.overview.participants.push({id:'bea',name:['Bea','贝']});
  const provider=createCatalogProvider({now:()=>time,fetchImpl:async(url,options)=>{calls++;const target=new URL(url);assert.equal(target.origin+target.pathname,endpoint);assert.equal(target.search,'?v=1&trip=example');assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');return Response.json(await envelope(live));}});
  const result=await provider.load(fixture(),{trip:'example'});assert.equal(result.sections.overview.participants.length,2);result.sections.overview.participants.length=0;
  assert.equal((await provider.load(fixture(),{trip:'example'})).sections.overview.participants.length,2);assert.equal(calls,1);
  time+=30000;await provider.load(fixture(),{trip:'example'});assert.equal(calls,1);
  time+=30000;await provider.load(fixture(),{trip:'example'});assert.equal(calls,2);
  assert.equal(await catalogDigest({z:1,a:{z:2,a:3}}),await catalogDigest({a:{a:3,z:2},z:1}));
  assert.equal(await catalogDigest(fixture()),require('../scripts/itinerary-diff.cjs').digest(fixture()),'Must match the independently shipped feed digest');
 });
 await run('parallel initial and forced requests coalesce',async()=>{
  let calls=0,release;let gate=new Promise(resolve=>release=resolve);
  const provider=createCatalogProvider({now:()=>clock,fetchImpl:async()=>{calls++;await gate;return Response.json(await envelope());}});
  const a=provider.load(fixture(),{trip:'example'}),b=provider.load(fixture(),{trip:'example',force:true});release();await Promise.all([a,b]);assert.equal(calls,1);
  gate=new Promise(resolve=>release=resolve);const c=provider.load(fixture(),{trip:'example',force:true}),d=provider.load(fixture(),{trip:'example'});release();await Promise.all([c,d]);assert.equal(calls,2);
 });
 await run('live question, option and participant updates arrive without redeploy',async()=>{
  let live=fixture(),calls=0;const provider=createCatalogProvider({now:()=>clock,fetchImpl:async()=>{calls++;return Response.json(await envelope(live));}});
  const old=await provider.load(fixture(),{trip:'example'});live=fixture();live.sections.overview.quiz.questions[0].answer=3;live.sections.route['2026-12-08'].dinner.groups[0][1][0].id='gamma';live.sections.overview.participants[0].id='bea';
  const fresh=await provider.load(fixture(),{trip:'example',force:true});assert.notDeepEqual(old,fresh);assert.equal(fresh.sections.overview.quiz.questions[0].answer,3);assert.equal(fresh.sections.overview.participants[0].id,'bea');assert.equal(fresh.sections.route['2026-12-08'].dinner.groups[0][1][0].id,'gamma');assert.equal(calls,2);
 });
 await run('expired cache and failed forced refresh fail closed',async()=>{
  let time=clock,fail=false,calls=0;const provider=createCatalogProvider({now:()=>time,fetchImpl:async()=>{calls++;if(fail)throw Error(endpoint+' secret upstream detail');return Response.json(await envelope());}});
  await provider.load(fixture(),{trip:'example'});fail=true;time+=60000;await denied(provider.load(fixture(),{trip:'example'}));assert.equal(calls,2);
  fail=false;await provider.load(fixture(),{trip:'example'});fail=true;await denied(provider.load(fixture(),{trip:'example',force:true}));await denied(provider.load(fixture(),{trip:'example'}));assert.equal(calls,5);
 });
 await run('endpoint and trip pins isolate caches',async()=>{
  let calls=0;const provider=createCatalogProvider({now:()=>clock,fetchImpl:async url=>{calls++;const target=new URL(url),data=fixture();data.sections.overview.dataFeed.endpoint=target.origin+target.pathname;return Response.json(await envelope(data,{trip:target.searchParams.get('trip')}));}});
  await provider.load(fixture(),{trip:'example'});await provider.load(fixture(),{trip:'second'});const other=fixture();other.sections.overview.dataFeed.endpoint=endpoint.replace('AAAA','BBBB');await provider.load(other,{trip:'example'});assert.equal(calls,3);
 });
 await run('malformed or arbitrary deployment pins are rejected before fetch',async()=>{
  const provider=createCatalogProvider({fetchImpl:()=>{throw Error('must not fetch');}});
  for(const value of ['https://evil.invalid/exec',endpoint+'?token=secret',endpoint+'#x',endpoint.replace('https:','http:'),endpoint.replace('/exec','/dev'),undefined]){const data=fixture();data.sections.overview.dataFeed={endpoint:value};await denied(provider.load(data,{trip:'example'}));}
  await denied(provider.load(fixture(),{trip:'../example'}));
 });
 await run('reject invalid contracts, identities, hashes and timestamps',async()=>{
  for(const mutate of [reply=>reply.v=2,reply=>reply.ok=false,reply=>reply.contract=2,reply=>reply.trip='another',reply=>reply.extra='x',reply=>reply.revision='0'.repeat(64),reply=>reply.checkedAt=new Date(clock-16*60000).toISOString(),reply=>reply.checkedAt=new Date(clock+61000).toISOString(),reply=>reply.changedAt=new Date(clock+1).toISOString(),reply=>reply.changedAt='invalid',reply=>reply.unchanged=true]){
   const reply=await envelope();mutate(reply);const provider=createCatalogProvider({now:()=>clock,fetchImpl:async()=>Response.json(reply)});await denied(provider.load(fixture(),{trip:'example'}));
  }
 });
 await run('reject malformed current participants, quizzes and meals even with correct digest',async()=>{
  for(const mutate of [data=>data.extra={},data=>data.days.push(clone(data.days[0])),data=>data.sections.overview.participants.push(clone(data.sections.overview.participants[0])),data=>data.sections.overview.participants[0].id='device',data=>data.sections.overview.participants[0].name='Alex',data=>data.sections.overview.quiz.questions[0].answer=4,data=>data.sections.overview.quiz.questions[0].options=[],data=>data.sections.overview.quiz.questions[1].id='question-0',data=>data.sections.overview.quiz.versionIds=['missing'],data=>data.sections.overview.quiz.themes=[{id:'mixed',title:['A','甲'],icon:'quiz',questionIds:Array(10).fill('missing')}],data=>data.sections.route['2026-12-08'].lunch.meal='dinner',data=>data.sections.route['2026-12-08'].dinner.groups[0][1][0].source='file:///x',data=>data.sections.overview.dataFeed.endpoint=endpoint.replace('AAAA','CCCC')]){
   const data=fixture();mutate(data);const provider=createCatalogProvider({now:()=>clock,fetchImpl:async()=>Response.json(await envelope(data))});await denied(provider.load(fixture(),{trip:'example'}));
  }
 });
 await run('valid themed catalog and empty unconfigured catalogs',async()=>{
  const data=fixture();data.sections.overview.quiz.themes=[{id:'theme',title:['Theme','主题'],icon:'quiz',questionIds:data.sections.overview.quiz.questions.map(question=>question.id)}];
  const provider=createCatalogProvider({now:()=>clock,fetchImpl:async()=>Response.json(await envelope(data))});assert.deepEqual(await provider.load(fixture(),{trip:'example'}),data);
  delete data.sections.overview.quiz;data.sections.overview.participants=[];data.sections.route={};assert.deepEqual(await provider.load(fixture(),{trip:'example',force:true}),data);
 });
 await run('honor only normal Google content redirect, refuse arbitrary hosts',async()=>{
  let calls=0;const provider=createCatalogProvider({now:()=>clock,fetchImpl:async url=>{calls++;return url.startsWith(endpoint)?new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/macros/echo?user_content_key=example'}}):Response.json(await envelope());}});await provider.load(fixture(),{trip:'example'});assert.equal(calls,2);
  for(const location of ['https://evil.invalid/','http://script.googleusercontent.com/macros/echo','https://user@script.googleusercontent.com/macros/echo','https://script.googleusercontent.com/other']){let requests=0;const bad=createCatalogProvider({now:()=>clock,fetchImpl:async()=>{requests++;return new Response(null,{status:302,headers:{location}});}});await denied(bad.load(fixture(),{trip:'example'}));assert.equal(requests,1);}
 });
 await run('bounded content length, streaming bytes and valid UTF8',async()=>{
  for(const response of [new Response('{}',{headers:{'content-length':'9999'}}),new Response('x'.repeat(101)),new Response(Uint8Array.of(255)),new Response('{}',{status:403}),new Response('<html>blocked</html>')]){
   const provider=createCatalogProvider({now:()=>clock,maxBytes:100,fetchImpl:async()=>response});await denied(provider.load(fixture(),{trip:'example'}));
  }
 });
 await run('deadline covers upstream fetch and body reads, failed request can retry',async()=>{
  // Advance the actual deadline callback explicitly: healthy crypto/body work
  // must not race a 10ms wall-clock budget on a busy regression machine.
  const healthy=await envelope(),nativeSetTimeout=globalThis.setTimeout,nativeClearTimeout=globalThis.clearTimeout,timers=new Map();let timerId=0;
  globalThis.setTimeout=(fn,ms)=>{assert.equal(ms,10);const id=++timerId;timers.set(id,fn);return id;};
  globalThis.clearTimeout=id=>timers.delete(id);
  const expire=()=>{assert.equal(timers.size,1);const [id,fn]=timers.entries().next().value;timers.delete(id);fn();};
  try{
   let calls=0,fetchSignal;const provider=createCatalogProvider({now:()=>clock,timeoutMs:10,fetchImpl:async(_,options)=>{calls++;fetchSignal=options.signal;return calls===1?new Promise(()=>{}):Response.json(healthy);}});
   const first=provider.load(fixture(),{trip:'example'}),firstDenied=denied(first);assert.equal(calls,1);assert.equal(fetchSignal.aborted,false);expire();await firstDenied;assert.equal(fetchSignal.aborted,true);assert.equal(timers.size,0);
   const recovered=await provider.load(fixture(),{trip:'example'});assert.deepEqual(recovered,healthy.data);assert.equal(calls,2);assert.equal(timers.size,0,'Successful retry clears its deadline');
   let bodySignal,bodyStarted;const reading=new Promise(resolve=>bodyStarted=resolve),stalled=createCatalogProvider({now:()=>clock,timeoutMs:10,fetchImpl:async(_,options)=>{bodySignal=options.signal;return new Response(new ReadableStream({pull(){bodyStarted();}},{highWaterMark:0}));}});
   const body=stalled.load(fixture(),{trip:'example'}),bodyDenied=denied(body);await reading;assert.equal(bodySignal.aborted,false);expire();await bodyDenied;assert.equal(bodySignal.aborted,true);assert.equal(timers.size,0);
  }finally{globalThis.setTimeout=nativeSetTimeout;globalThis.clearTimeout=nativeClearTimeout;}
 });
 await run('exact busy envelopes retry twice with bounded backoff and coalesce',async()=>{
  let calls=0;const delays=[];const provider=createCatalogProvider({now:()=>clock,delayImpl:async ms=>{delays.push(ms);},fetchImpl:async()=>{calls++;return Response.json(calls<=2?{v:1,ok:false,error:'busy'}:await envelope());}});
  const results=await Promise.all([provider.load(fixture(),{trip:'example'}),provider.load(fixture(),{trip:'example',force:true})]);assert.deepEqual(results[0],results[1]);assert.equal(calls,3);assert.deepEqual(delays,[1000,2000]);
  calls=0;delays.length=0;const alwaysBusy=createCatalogProvider({now:()=>clock,delayImpl:async ms=>{delays.push(ms);},fetchImpl:async()=>{calls++;return Response.json({v:1,ok:false,error:'busy'});}});await denied(alwaysBusy.load(fixture(),{trip:'example'}));assert.equal(calls,3);assert.deepEqual(delays,[1000,2000]);
 });
 await run('validation gates and nonexact busy replies never retry',async()=>{
  for(const reply of [{v:1,ok:false,error:'validation_blocked'},{v:1,ok:false,error:'source_changed'},{v:1,ok:false,error:'busy',extra:true},{v:2,ok:false,error:'busy'},{v:1,ok:true,error:'busy'}]){
   let calls=0;const provider=createCatalogProvider({now:()=>clock,delayImpl:async()=>{throw Error('must not retry');},fetchImpl:async()=>{calls++;return Response.json(reply);}});await denied(provider.load(fixture(),{trip:'example'}));assert.equal(calls,1);
  }
 });
 await run('one deadline covers all busy attempts and prevents requests after abort',async()=>{
  let calls=0,signal;const provider=createCatalogProvider({now:()=>clock,timeoutMs:10,delayImpl:async(ms,currentSignal)=>{signal=currentSignal;await new Promise(resolve=>setTimeout(resolve,20));},fetchImpl:async()=>{calls++;return Response.json({v:1,ok:false,error:'busy'});}});
  await denied(provider.load(fixture(),{trip:'example'}));assert.equal(signal.aborted,true);await new Promise(resolve=>setTimeout(resolve,25));assert.equal(calls,1);
 });
 console.log('D1 live catalog: '+checks+' checks passed');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
