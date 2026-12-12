// Synthetic native-runtime DOM journeys; no live source, result or remote writes.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {JSDOM,VirtualConsole}=require('../itinerary-editor/node_modules/jsdom'),{importTrip,renderPages}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),copy=structuredClone,key='emilie-schedule-draft:v1:example',endpoint='/api/trips/example/schedule';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v,digest=v=>crypto.createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const tick=()=>new Promise(resolve=>setImmediate(resolve));async function until(check){const end=Date.now()+5000;while(!check()){assert(Date.now()<end,'Timed out native DOM journey');await tick();}}
function source(){const value=projectExport({trips:{example:importTrip(require('./fixtures/schedule.cjs').fixture(),'example')}}).trips.example;value.sections.arrival={};value.sections.overview.scheduleEditor={endpoint:'https://script.google.com/macros/s/synthetic-family-editor-0001/exec',supportedDates:value.days.map(d=>d.date)};value.sections.overview.dataFeed={endpoint:'https://script.google.com/macros/s/synthetic-public-feed-000001/exec'};for(const day of value.days)for(const[i,stop]of value.sections.route[day.date].stops.entries())stop.sourceId=day.stops[i].id;return value;}
const uuid=n=>'12345678-1234-4234-8234-'+String(n).padStart(12,'0');
function server(data=source()){
 let model=copy(data),revision=1;const receipts=new Map();
 const packet=()=>({v:1,ok:true,trip:'example',mode:'active',authority:'d1',revision,version:uuid(revision),stored:{checksum:'a'.repeat(64),runtimeChecksum:digest(model)},runtime:model,source:{revision,version:uuid(100+revision),publicDigest:digest(model)}});
 return {initial:data,receipts,packet,get data(){return model;},apply(body){const old=receipts.get(body.attempt);if(old)return {...old,replayed:true};const next=copy(model);for(const route of Object.values(next.sections.route))for(const stop of route.stops)if(stop.sourceId===body.operation.id)stop.scheduleState={...(stop.scheduleState??{}),skipped:body.operation.kind==='skip'};model=next;revision++;const ack={v:1,ok:true,trip:'example',attempt:body.attempt,status:'saved',replayed:false,source:packet().source,operation:copy(body.operation)};receipts.set(body.attempt,ack);return ack;},advance(){revision++;},retime(id,start){model=copy(model);for(const route of Object.values(model.sections.route))for(const stop of route.stops)if(stop.sourceId===id)stop.timing.start=start;revision++;}};
}
async function open({storage=new Map(),remote=server(),language='en',capability=true,behavior='normal',runtime=true,discoveryGate=null,discoveryFailure=false}={}){
 const raw=remote.initial,id=raw.days[0].stops[0].id,errors=[],calls=[],posts=[],runtimeReads=[],console=new VirtualConsole();let failing=false,remainingBehavior=behavior,runtimeFailure=false,runtimeGate=null,postGate=null,failReadback=false,corruptNextRead=false;
 console.on('jsdomError',error=>{if(error.type==='unhandled exception')errors.push(error.message);});
 const data={updated:new Date().toISOString(),registry:[{key:'example',code:'EX',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Singapore',href:'/example/'}],pastTrips:[],trips:{example:raw}},html=[...renderPages(data,template).values()][0];
 const dom=new JSDOM(html,{url:'https://synthetic.invalid/example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
  w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Uint8Array=Uint8Array;w.AbortController=AbortController;w.AbortSignal=AbortSignal;Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.setInterval=()=>1;w.scrollTo=()=>{};
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>{if(k===key&&corruptNextRead){corruptNextRead=false;return 'unconfirmed-readback';}return storage.get(k)??null;},setItem(k,v){if(failing&&k===key)throw Error('Device storage full');storage.set(k,String(v));if(failReadback&&k===key){failReadback=false;corruptNextRead=true;}},removeItem:k=>storage.delete(k)}});storage.set('travel-language',language);
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.fetch=async(url,options={})=>{const target=new URL(url,'https://synthetic.invalid');calls.push({url:target.href,method:options.method??'GET'});
   if(target.pathname==='/api/sync/config'){if(discoveryGate)await discoveryGate;if(discoveryFailure)throw Error('Discovery offline');return Response.json({v:1,ok:true,trip:'example',services:{expenses:false,quiz:false,lunch:false,dinner:false},capabilities:{registry:false,content:false,preferences:false,rates:false,weather:false,runtime,...(capability?{schedule:capability===true?{v:1,mode:'active',endpoint,ids:[id]}:capability}:{})}});}
   if(target.pathname==='/schedule-options.json'){
    const engine=require('../src/schedule-options.js'),model={publicRevision:digest(raw),evidenceMode:'planning',fixed:[],stops:engine.records(raw).map(record=>({id:record.id,canEdit:true,kind:record.meal??'flexible',minimumMinutes:1,windows:raw.days.map(day=>({date:day.date,start:'07:00',end:'23:00'}))}))};
    return Response.json({v:1,trips:{example:engine.project(model,raw,'example',digest(raw),digest(engine.identity(raw)))}});
   }
   if(target.pathname==='/api/trips/example/runtime'){if(runtimeGate){const gate=runtimeGate;runtimeGate=null;await gate;}if(runtimeFailure)throw Error('Runtime offline');runtimeReads.push({ack:JSON.parse(storage.get(key)??'null')?.attempt?.ack??null});return Response.json(remote.packet());}
   if(target.pathname===endpoint){assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.credentials,'same-origin');const body=JSON.parse(options.body);assert.deepEqual(JSON.parse(storage.get(key)).attempt.body,body,'Immutable attempt is durable BEFORE POST');posts.push(options.body);if(postGate){const gate=postGate;postGate=null;await gate;}
    if(remainingBehavior==='committed-superseded-conflict'){remote.apply(body);remote.retime(id,'10:30');remainingBehavior='conflict';}
    if(remainingBehavior==='unavailable')return Response.json({v:1,ok:false,error:'schedule_recovery'},{status:503});
    if(remainingBehavior==='bad-conflict')return Response.json({v:1,ok:false,error:'schedule_conflict',extra:true},{status:409});
    if(remainingBehavior==='conflict')return Response.json({v:1,ok:false,error:'schedule_conflict'},{status:409});
    const ack=remote.apply(body);if(remainingBehavior==='timeout-after-commit'){remainingBehavior='normal';throw Error('Response lost after commit');}
    if(remainingBehavior==='wrong-ack')ack.attempt='unrelated-attempt-0001';
    if(remainingBehavior==='stale-runtime'){const committed=remote.packet();const original=copy(committed);original.runtime=raw;original.stored.runtimeChecksum=digest(raw);original.source={...body.base};original.revision=body.base.revision;original.version=uuid(body.base.revision);remote.packet=()=>original;remote.restore=()=>{remote.packet=()=>committed;};}
    if(remainingBehavior==='state-mismatch'){const p=remote.packet();p.runtime=copy(raw);p.stored.runtimeChecksum=digest(raw);remote.packet=()=>p;}
    return Response.json(ack);
   }
   throw Error('Provider not part of native scheduling fixture');
  };
 }}),w=dom.window,d=w.document,ev=code=>w.eval(code);if(discoveryGate)return {w,d,ev,calls,errors,close:()=>w.close()};await until(()=>ev('managedContentReady()'));await ev('managedContentBootJob');await tick();ev('show(0)');
 return {w,d,ev,id,storage,remote,calls,posts,runtimeReads,errors,setCapability:value=>{capability=value;},control:intent=>d.querySelector('[data-schedule-stop="'+id+'"][data-schedule-intent="'+intent+'"]'),draft:()=>JSON.parse(storage.get(key)??'null'),refresh:()=>ev('syncScheduleDrafts()'),failStorage:()=>{failing=true;},failNextReadback:()=>{failReadback=true;},setRuntimeFailure:value=>{runtimeFailure=value;},holdNextRuntime(){let release;runtimeGate=new Promise(resolve=>{release=resolve;});return release;},holdNextPost(){let release;postGate=new Promise(resolve=>{release=resolve;});return release;},async close(){await ev('managedContentBootJob');w.close();}};
}

test('native scope enables only skip/Revert; load, focus and polling never write',async()=>{
 for(const language of ['en','zh-Hans']){const h=await open({language});try{assert.equal(h.control('skip').disabled,false);assert.equal(h.control('time').disabled,true);h.w.dispatchEvent(new h.w.Event('focus'));await h.ev('refreshSharedData(true)');assert.equal(h.posts.length,0);assert(!h.calls.some(c=>new URL(c.url).hostname.endsWith('google.com')));assert.deepEqual(h.errors,[]);}finally{await h.close();}}
});
test('local skip and local Revert cancel without a write; ACK is persisted before exact runtime confirmation',async()=>{
 const h=await open();try{h.control('skip').click();assert.equal(h.posts.length,0);assert.equal(h.draft().operations[0].kind,'skip');h.control('restore').click();assert.equal(h.draft().operations.length,0);h.control('skip').click();await h.refresh();assert.equal(h.posts.length,1);assert(h.runtimeReads.at(-1).ack,'ACK is durable before new runtime GET');assert.equal(h.draft().attempt,null);assert.equal(h.draft().operations.length,0);assert.equal(h.draft().confirmedSlots.length,1);assert.equal(h.ev('scheduleDraftContext().status'),'synced');assert.equal(h.control('restore').disabled,false);
  h.control('restore').click();assert.equal(h.draft().operations[0].kind,'restore');await h.refresh();assert.equal(h.posts.length,2);assert.deepEqual(Object.keys(JSON.parse(h.posts[1]).operation).sort(),['id','kind']);assert.equal(h.draft().operations.length,0);assert.equal(h.draft().confirmedSlots.length,0);assert.deepEqual(h.errors,[]);
 }finally{await h.close();}
});
test('lost response/reload retries identical immutable command and receipt instead of reapplying',async()=>{
 const storage=new Map(),remote=server();let h=await open({storage,remote,behavior:'timeout-after-commit'});let body;
 try{h.control('skip').click();await h.refresh();body=h.posts[0];assert.equal(h.ev('scheduleDraftContext().status'),'recovery');assert.equal(h.draft().attempt.ack,null);assert.equal(remote.receipts.size,1);}finally{await h.close();}
 h=await open({storage,remote});try{assert.equal(h.posts.length,0);await h.refresh();assert.equal(h.posts[0],body);assert.equal(remote.receipts.size,1);assert.notEqual(h.ev('tripData.sections.route[tripData.days[0].date].localDraft'),true,'Unchanged confirming runtime still removes the pending overlay');assert.equal(h.draft().attempt,null);assert.equal(h.draft().operations.length,0);assert.deepEqual(h.errors,[]);}finally{await h.close();}
});
test('ACK with stale runtime keeps pending until exact source and state arrive',async()=>{
 const h=await open({behavior:'stale-runtime'});try{h.control('skip').click();await h.refresh();assert(h.draft().attempt.ack);assert.equal(h.draft().operations.length,1);assert.equal(h.ev('scheduleDraftContext().status'),'awaiting-feed');h.remote.restore();await h.refresh();assert.equal(h.posts.length,1,'An acknowledged retry only reads runtime');assert.equal(h.draft().attempt,null);}finally{await h.close();}
});
test('matching source identity with wrong operation state cannot clear ACK',async()=>{
 const h=await open({behavior:'state-mismatch'});try{h.control('skip').click();await h.refresh();assert(h.draft().attempt.ack);assert.equal(h.draft().operations.length,1);assert.equal(h.ev('scheduleDraftContext().status'),'changed-after-save');}finally{await h.close();}
});
test('wrong ACK and409 both preserve exact immutable attempt and all pending data',async()=>{
 for(const behavior of ['wrong-ack','conflict']){const h=await open({behavior});try{h.control('skip').click();await h.refresh();const first=copy(h.draft());assert(first.attempt);assert.equal(first.attempt.ack,null);await h.refresh();assert.equal(h.posts[1],h.posts[0]);assert.deepEqual(h.draft(),first);assert.equal(h.ev('scheduleDraftContext().status'),behavior==='conflict'?'conflict':'recovery');}finally{await h.close();}}
});
test('unsupported legacy time, unschedule and multi-stop drafts remain byteexact and never POST',async()=>{
 for(const kind of ['time','unschedule','multi']){const storage=new Map();let h=await open({storage});try{const record=h.ev('scheduleDraftOriginal(scheduleDraftRecord(tripData,tripData.days[0].stops[0].id))'),operation=kind==='time'?{id:h.id,kind:'time',date:record.date,start:'11:15',minutes:45}:{id:h.id,kind:kind==='multi'?'skip':'unschedule'},operations=[operation],originals=[record];if(kind==='multi'){const second=h.ev('scheduleDraftOriginal(scheduleDraftRecord(tripData,tripData.days[0].stops[1].id))');operations.push({id:second.id,kind:'skip'});originals.push(second);}h.ev('Object.assign(scheduleDraftContext(),'+JSON.stringify({operations,originals})+');persistScheduleDraft(scheduleDraftContext());');}finally{await h.close();}
 const before=storage.get(key);h=await open({storage});try{await h.refresh();assert.equal(h.posts.length,0);assert.equal(storage.get(key),before);assert([...h.d.querySelectorAll('[data-schedule-stop="'+h.id+'"]')].every(button=>button.disabled));assert.equal(h.ev('stageScheduleDraft({id:'+JSON.stringify(h.id)+',kind:"skip"})'),false);}finally{await h.close();}}
});
test('timed restore must exactly match held slot; storage failure cannot start a write',async()=>{
 const h=await open();try{h.control('skip').click();await h.refresh();const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')');assert.equal(h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'restore',date:record.date,start:'23:00',minutes:record.minutes})+')'),false);h.control('restore').click();h.failStorage();await h.refresh();assert.equal(h.posts.length,1);assert.equal(h.draft().attempt,null);assert.equal(h.draft().operations[0].kind,'restore');}finally{await h.close();}
});
test('missing native capability leaves controls unavailable without archived writer fallback',async()=>{
 const h=await open({capability:false});try{assert.equal(h.control('skip').disabled,true);await h.refresh();assert.equal(h.posts.length,0);assert(!h.calls.some(c=>new URL(c.url).hostname.endsWith('google.com')));}finally{await h.close();}
});

test('capability off/on updates action state without pretending runtime changed; malformed scope fails closed',async()=>{
 const h=await open();try{const data=h.ev('tripData'),button=h.control('skip');h.setCapability(false);await h.ev('refreshSharedData(true)');await h.ev('managedContentBootJob');assert.equal(h.ev('tripData'),data);assert.equal(h.control('skip'),button);assert.equal(button.disabled,true);
  h.setCapability(true);await h.ev('refreshSharedData(true)');await h.ev('managedContentBootJob');assert.equal(h.ev('tripData'),data);assert.equal(h.control('skip'),button);assert.equal(button.disabled,false);assert.doesNotMatch(button.getAttribute('aria-label'),/not available/);
  for(const capability of [{v:1,mode:'active',endpoint:'https://elsewhere.invalid/schedule',ids:[h.id]},{v:1,mode:'active',endpoint,ids:[h.id,h.id]},{v:1,mode:'active',endpoint,ids:[h.id],extra:true}]){h.setCapability(capability);await h.ev('discoverAppSync("example",{force:true})');h.ev('updateScheduleDraftStatus()');assert.equal(h.ev('appSyncState("example").schedule'),null);assert(!h.control('skip')||h.control('skip').disabled);}
  assert.equal(h.posts.length,0);assert(!h.calls.some(c=>new URL(c.url).hostname.endsWith('google.com')));
 }finally{await h.close();}
});

test('durable ACK reload accepts equivalent field order, then only reads the exact confirming runtime',async()=>{
 const storage=new Map(),remote=server();let h=await open({storage,remote,behavior:'stale-runtime'});
 try{h.control('skip').click();await h.refresh();const saved=h.draft(),ack=saved.attempt.ack;assert(ack);saved.attempt.ack.operation={kind:ack.operation.kind,id:ack.operation.id};saved.attempt.ack.source={publicDigest:ack.source.publicDigest,version:ack.source.version,revision:ack.source.revision};storage.set(key,JSON.stringify(saved));}finally{await h.close();}
 remote.restore();h=await open({storage,remote});try{assert.equal(h.ev('scheduleDraftContext().storage'),true);assert.equal(h.draft().attempt,null,'Verified runtime on reload confirms already durable ACK');assert.equal(h.posts.length,0);assert.equal(h.draft().operations.length,0);}finally{await h.close();}
});

test('verified external restore or changed skipped timing clears stale confirmed gaps without a write',async()=>{
 for(const change of ['restore','retime']){const h=await open();try{h.control('skip').click();await h.refresh();assert.equal(h.draft().confirmedSlots.length,1);
  if(change==='restore')h.remote.apply({attempt:'synthetic-other-device-0001',operation:{id:h.id,kind:'restore'}});else h.remote.retime(h.id,'10:15');
  await h.ev('refreshSharedData(true)');await h.ev('managedContentBootJob');assert.equal(h.posts.length,1,'External revision adoption never sends an edit');assert.equal(h.draft().slots.length,0);assert.equal(h.draft().confirmedSlots.length,0);assert.equal(h.draft().confirmedSlotSources.length,0);
  if(change==='retime'){assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'10:15');h.control('restore').click();assert.equal(h.draft().operations[0].start,'10:15','Same-slot Revert uses the current retained source slot after stale metadata is retired');}
 }finally{await h.close();}}
});

test('consecutive no-op native refreshes retain the same status/live-announcement DOM and send no edits',async()=>{
 const h=await open();try{h.control('skip').click();await h.refresh();const bar=h.d.getElementById('schedule-draft-status'),status=bar.querySelector('[role=status]'),text=status.textContent;
  for(let i=0;i<3;i++){await h.ev('refreshSharedData(true)');await h.ev('managedContentBootJob');assert.equal(bar.querySelector('[role=status]'),status,'Unchanged background refresh retains aria-live node');assert.equal(status.textContent,text);}
  await h.refresh();assert.equal(bar.querySelector('[role=status]'),status,'Explicit no-op refresh also keeps unchanged announcement node');assert.equal(h.posts.length,1);assert.deepEqual(h.errors,[]);
 }finally{await h.close();}
});


test('explicit latest after verified409 archives the exact uncertain record before clearing the overlay; reload keeps it reachable',async()=>{
 for(const language of ['en','zh-Hans']){const storage=new Map(),remote=server();let h=await open({storage,remote,language,behavior:'committed-superseded-conflict'});let record;
  try{h.control('skip').click();await h.refresh();record=copy(h.draft().attempt);assert.equal(remote.receipts.size,1,'An old save really committed before the later shared revision');assert.equal(h.ev('scheduleDraftContext().status'),'conflict');assert(h.d.querySelector('[data-draft-use-latest]'));assert.equal(h.draft().recoveries,undefined,'No archive or discard without explicit action');
   h.d.querySelector('[data-draft-recovery]').click();let dialog=h.d.getElementById('schedule-native-recovery-dialog');assert(dialog.open);assert.match(dialog.textContent,/conflict does not prove|冲突不代表/);assert(dialog.querySelector('pre').textContent.includes(record.id));dialog.querySelector('button').click();
   const before=h.posts.length;assert.equal(await h.ev('useLatestNativeSchedule()'),true);assert.equal(h.posts.length,before);const saved=h.draft();assert.equal(saved.attempt,null);assert.equal(saved.operations.length,0);assert.equal(saved.undo.length,0);assert.equal(saved.slots.length,0);assert.deepEqual(saved.recoveries[0].attempt,record);assert.deepEqual(saved.recoveries[0].observedSource,remote.packet().source);assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'10:30');assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').skipped'),true,'Latest committed shared state is displayed without an inverse');
  }finally{await h.close();}
  h=await open({storage,remote,language});try{assert.equal(h.posts.length,0);assert.equal(h.draft().attempt,null);assert.deepEqual(h.draft().recoveries[0].attempt,record);h.d.querySelector('[data-draft-recovery]').click();assert(h.d.querySelector('#schedule-native-recovery-dialog pre').textContent.includes(record.id));assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'10:30');assert.deepEqual(h.errors,[]);}finally{await h.close();}
 }
});
test('stale-base409 uses fresh shared view only by explicit action and preserves unrelated confirmed held slots',async()=>{
 const h=await open({behavior:'conflict'});try{const second=h.ev('tripData.days[0].stops[1].id');h.remote.apply({attempt:'synthetic-unrelated-skipped-0001',operation:{id:second,kind:'skip'}});await h.ev('refreshSharedData(true)');await h.ev('managedContentBootJob');h.ev('const unrelated=scheduleDraftOriginal(scheduleDraftRecord(tripData,'+JSON.stringify(second)+'));Object.assign(scheduleDraftContext(),{slots:[unrelated],confirmedSlots:[unrelated],confirmedSlotSources:[unrelated]});persistScheduleDraft(scheduleDraftContext());');
  h.control('skip').click();h.remote.retime(h.id,'11:00');await h.refresh();const record=copy(h.draft().attempt),before=h.posts.length;assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'09:00');assert.equal(await h.ev('useLatestNativeSchedule()'),true);assert.equal(h.posts.length,before);assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'11:00');assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').skipped'),false);assert.deepEqual(h.draft().recoveries[0].attempt,record);assert.deepEqual(h.draft().slots.map(s=>s.id),[second]);assert.deepEqual(h.draft().confirmedSlots.map(s=>s.id),[second]);
 }finally{await h.close();}
});
test('offline conflict GET, unknown503 and malformed409 never offer stale use-latest or archive',async()=>{
 for(const behavior of ['conflict','unavailable','bad-conflict']){const h=await open({behavior});try{h.control('skip').click();if(behavior==='conflict')h.setRuntimeFailure(true);await h.refresh();const pending=copy(h.draft());assert(!h.d.querySelector('[data-draft-use-latest]'));assert.equal(await h.ev('useLatestNativeSchedule()'),false);assert.deepEqual(h.draft(),pending);assert.equal(h.posts.length,1);assert.equal(h.draft().recoveries,undefined);}finally{await h.close();}}
 const h=await open({behavior:'conflict'});try{h.control('skip').click();await h.refresh();const pending=copy(h.draft()),view=h.ev('tripData');h.setRuntimeFailure(true);assert.equal(await h.ev('useLatestNativeSchedule()'),false);assert.deepEqual(h.draft(),pending);assert.equal(h.ev('tripData'),view);assert(!h.d.querySelector('[data-draft-use-latest]'));assert.equal(h.posts.length,1);}finally{await h.close();}
});
test('storage and cross-tab failure retain exact active attempt and projection without extra POST',async()=>{
 for(const failure of ['storage','other-tab']){const h=await open({behavior:'conflict'});try{h.control('skip').click();await h.refresh();const pending=copy(h.draft()),view=h.ev('tripData');if(failure==='storage')h.failStorage();else h.storage.set(key,JSON.stringify({...pending,changedByOtherTab:true}));assert.equal(await h.ev('useLatestNativeSchedule()'),false);assert.equal(h.ev('tripData'),view);assert.deepEqual(JSON.parse(h.ev('JSON.stringify(scheduleDraftContext().attempt)')),pending.attempt);assert.deepEqual(JSON.parse(h.ev('JSON.stringify(scheduleDraftContext().operations)')),pending.operations);assert.equal(h.posts.length,1);if(failure==='storage')assert.deepEqual(h.draft(),pending);else assert.equal(h.draft().changedByOtherTab,true);}finally{await h.close();}}
});
test('no recovery action while POST or verification GET is in flight; archive bound refuses without pruning',async()=>{
 const h=await open({behavior:'conflict'});try{h.control('skip').click();const releasePost=h.holdNextPost(),saving=h.refresh();await until(()=>h.posts.length===1);assert(!h.d.querySelector('[data-draft-use-latest]'));assert.equal(await h.ev('useLatestNativeSchedule()'),false);releasePost();await saving;
  const pending=copy(h.draft()),releaseRead=h.holdNextRuntime(),recovering=h.ev('useLatestNativeSchedule()');await tick();assert.equal(await h.ev('useLatestNativeSchedule()'),false);assert.deepEqual(h.draft(),pending);assert(h.ev('scheduleDraftContext().attempt'));releaseRead();assert.equal(await recovering,true);assert.equal(h.posts.length,1);
 }finally{await h.close();}
 const full=await open({behavior:'conflict'});try{full.control('skip').click();await full.refresh();full.ev('const context=scheduleDraftContext(),record={v:1,reason:"conflict",at:Date.now(),attempt:structuredClone(context.attempt),observedSource:structuredClone(context.nativeConflict.source)};context.recoveries=Array.from({length:20},(_,i)=>({...structuredClone(record),attempt:{...structuredClone(record.attempt),id:"retained-attempt-"+String(i).padStart(4,"0"),body:{...structuredClone(record.attempt.body),attempt:"retained-attempt-"+String(i).padStart(4,"0")}}}));persistScheduleDraft(context);');const pending=copy(full.draft());assert.equal(await full.ev('useLatestNativeSchedule()'),false);assert.deepEqual(full.draft(),pending);assert.equal(full.draft().recoveries.length,20);assert.match(full.d.getElementById('schedule-draft-status').textContent,/history is full/);assert.equal(full.posts.length,1);}finally{await full.close();}
});
test('malformed kept-recovery records fail closed on reload without modifying saved bytes',async()=>{
 const storage=new Map(),remote=server();let h=await open({storage,remote,behavior:'conflict'});try{h.control('skip').click();await h.refresh();await h.ev('useLatestNativeSchedule()');}finally{await h.close();}
 const valid=JSON.parse(storage.get(key));for(const mutate of [v=>v.recoveries[0].observedSource.publicDigest='bad',v=>v.recoveries[0].attempt.body.operation.id='different',v=>v.recoveries[0].reason='guess',v=>v.recoveries.push(copy(v.recoveries[0])),v=>v.recoveries[0].attempt.ack={source:{}}]){const bad=copy(valid);mutate(bad);const wire=JSON.stringify(bad);storage.set(key,wire);h=await open({storage,remote});try{assert.equal(h.ev('scheduleDraftContext().storage'),false);assert.equal(storage.get(key),wire);assert.equal(h.posts.length,0);}finally{await h.close();}}
});


test('failed background verification removes old use-latest availability; failed archive readback keeps active projection',async()=>{
 const h=await open({behavior:'conflict'});try{h.control('skip').click();await h.refresh();assert(h.d.querySelector('[data-draft-use-latest]'));const pending=copy(h.draft()),view=h.ev('tripData');h.setRuntimeFailure(true);await h.ev('refreshSharedData(true)');await h.ev('managedContentBootJob');assert(!h.d.querySelector('[data-draft-use-latest]'));assert.deepEqual(h.draft(),pending);assert.equal(h.ev('tripData'),view);assert.equal(h.posts.length,1);}finally{await h.close();}
 const failed=await open({behavior:'conflict'});try{failed.control('skip').click();await failed.refresh();const pending=copy(failed.draft()),view=failed.ev('tripData');failed.failNextReadback();assert.equal(await failed.ev('useLatestNativeSchedule()'),false);assert.equal(failed.ev('tripData'),view);assert.deepEqual(JSON.parse(failed.ev('JSON.stringify(scheduleDraftContext().attempt)')),pending.attempt);assert.equal(failed.ev('scheduleDraftContext().storage'),false);assert.deepEqual(failed.draft().recoveries[0].attempt,pending.attempt,'Even if the write succeeded but acknowledgement failed, its exact attempt is retained in that archived write');assert.equal(failed.posts.length,1);}finally{await failed.close();}
});


test('options loader skips native boot GET, reuses discovery, and retains legacy boot binding/deduplication',async()=>{
 for(const runtime of [true,false]){const h=await open({runtime});try{
  await h.ev('loadScheduleOptions()');await h.ev('loadScheduleOptions()');
  assert.equal(h.calls.filter(call=>new URL(call.url).pathname==='/api/sync/config').length,1,'Options and content mount reuse existing discovery');
  assert.equal(h.calls.filter(call=>new URL(call.url).pathname==='/schedule-options.json').length,runtime?0:1,'Only the legacy boot loads static options, once');
  assert.equal(h.ev('scheduleOptionStates.has("example")'),!runtime);
  if(!runtime)assert.equal(h.ev('scheduleOptionContext().status'),'ready','Legacy options still bind to their exact public source');
  assert.equal(h.posts.length,0);assert.deepEqual(h.errors,[]);
 }finally{await h.close();}}
});

test('options guard holds only its own work through discovery and fences a changed trip',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;}),h=await open({discoveryGate:gate});
 try{
  assert.equal(h.calls.filter(call=>new URL(call.url).pathname==='/api/sync/config').length,1,'Content mount starts and shares discovery while options await it');
  assert.equal(h.calls.filter(call=>new URL(call.url).pathname==='/schedule-options.json').length,0);
  const loader=h.ev('loadScheduleOptions()');h.ev('activeTrip={...activeTrip,key:"another-trip"}');release();await loader;await h.ev('managedContentBootJob');
  assert.equal(h.calls.filter(call=>new URL(call.url).pathname==='/schedule-options.json').length,0,'A late discovery cannot bind options for a different active trip');assert.deepEqual(h.errors,[]);
 }finally{release();h.close();}
});

test('failed discovery keeps known native authority and never loads archived options',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;}),storage=new Map([['emilie-app-managed:v1:example:runtime','1']]),h=await open({storage,discoveryGate:gate,discoveryFailure:true});
 try{const loader=h.ev('loadScheduleOptions()');release();await loader;await h.ev('managedContentBootJob');assert.equal(h.calls.filter(call=>new URL(call.url).pathname==='/schedule-options.json').length,0);assert(!h.calls.some(call=>new URL(call.url).hostname.endsWith('google.com')));assert.deepEqual(h.errors,[]);}finally{release();h.close();}
});
