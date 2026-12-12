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
 let model=copy(data),revision=1;const receipts=new Map(),history=new Map();
 const slots=(model,ids)=>ids.map(id=>{const day=model.days.find(day=>day.stops.some(stop=>stop.id===id)),stop=model.sections.route[day.date].stops.find(stop=>stop.sourceId===id);return {id,date:day.date,start:stop.timing.start,minutes:stop.timing.minutes,skipped:Boolean(stop.scheduleState?.skipped),unscheduled:Boolean(stop.scheduleState?.unscheduled)};});
 const operations=body=>body.action.kind==='undo'?history.get(body.action.transaction):body.action.operations;
 const applyTimes=(target,ops)=>{for(const op of ops)for(const route of Object.values(target.sections.route))for(const stop of route.stops)if(stop.sourceId===op.id)stop.timing={start:op.start,minutes:op.minutes};return target;};
 const packet=()=>({v:1,ok:true,trip:'example',mode:'active',authority:'d1',revision,version:uuid(revision),stored:{checksum:'a'.repeat(64),runtimeChecksum:digest(model)},runtime:model,source:{revision,version:uuid(100+revision),publicDigest:digest(model)}});
 return {initial:data,receipts,packet,read(body){const action=body.action,common={v:2,ok:true,trip:'example',source:packet().source,requestDigest:digest(body),evidenceMode:'planning',warnings:[{code:'unverified_opening_hours',ids:[],date:null,minutes:null}]};if(action.kind==='choices')return {...common,status:'choices',id:action.id,date:action.date,minutes:action.minutes,times:['09:00','10:00','11:00','15:00']};const ops=operations({...body,action:{...action,kind:action.kind==='preview-undo'?'undo':action.kind}}),before=slots(model,ops.map(op=>op.id)),result=slots(applyTimes(copy(model),ops),ops.map(op=>op.id));return {...common,status:'preview',result,changes:result.map((slot,i)=>({id:slot.id,date:slot.date,kind:'stop',before:{start:before[i].start,minutes:before[i].minutes,arrival:null},after:{start:slot.start,minutes:slot.minutes,arrival:null}}))};},get data(){return model;},apply(body){const old=receipts.get(body.attempt);if(old)return {...old,replayed:true};if(body.v===2){const ops=operations(body);history.set(body.attempt,slots(model,ops.map(op=>op.id)).map(slot=>({id:slot.id,kind:'time',date:slot.date,start:slot.start,minutes:slot.minutes})));model=applyTimes(copy(model),ops);revision++;const ack={v:2,ok:true,trip:'example',attempt:body.attempt,status:'saved',replayed:false,source:packet().source,commandDigest:digest(body),transaction:body.attempt,undoOf:body.action.kind==='undo'?body.action.transaction:'',result:slots(model,ops.map(op=>op.id))};receipts.set(body.attempt,ack);return ack;}const next=copy(model);for(const route of Object.values(next.sections.route))for(const stop of route.stops)if(stop.sourceId===body.operation.id)stop.scheduleState={...(stop.scheduleState??{}),skipped:body.operation.kind==='skip'};model=next;revision++;const ack={v:1,ok:true,trip:'example',attempt:body.attempt,status:'saved',replayed:false,source:packet().source,operation:copy(body.operation)};receipts.set(body.attempt,ack);return ack;},advance(){revision++;},retime(id,start){model=copy(model);for(const route of Object.values(model.sections.route))for(const stop of route.stops)if(stop.sourceId===id)stop.timing.start=start;revision++;}};
}
async function open({storage=new Map(),remote=server(),language='en',theme='light',capability=true,behavior='normal',runtime=true,discoveryGate=null,discoveryFailure=false}={}){
 const raw=remote.initial,id=raw.days[0].stops[0].id,errors=[],calls=[],posts=[],runtimeReads=[],console=new VirtualConsole();let failing=false,remainingBehavior=behavior,runtimeFailure=false,runtimeGate=null,postGate=null,timingReadGate=null,failReadback=false,corruptNextRead=false;
 console.on('jsdomError',error=>{if(error.type==='unhandled exception')errors.push(error.message);});
 const data={updated:new Date().toISOString(),registry:[{key:'example',code:'EX',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Singapore',href:'/example/'}],pastTrips:[],trips:{example:raw}},html=[...renderPages(data,template).values()][0];
 const dom=new JSDOM(html,{url:'https://synthetic.invalid/example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
  w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Uint8Array=Uint8Array;w.AbortController=AbortController;w.AbortSignal=AbortSignal;Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.setInterval=()=>1;w.scrollTo=()=>{};
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>{if(k===key&&corruptNextRead){corruptNextRead=false;return 'unconfirmed-readback';}return storage.get(k)??null;},setItem(k,v){if(failing&&k===key)throw Error('Device storage full');storage.set(k,String(v));if(failReadback&&k===key){failReadback=false;corruptNextRead=true;}},removeItem:k=>storage.delete(k)}});storage.set('travel-language',language);storage.set('travel-theme',theme);
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.fetch=async(url,options={})=>{const target=new URL(url,'https://synthetic.invalid');calls.push({url:target.href,method:options.method??'GET'});
   if(target.pathname==='/api/sync/config'){if(discoveryGate)await discoveryGate;if(discoveryFailure)throw Error('Discovery offline');return Response.json({v:1,ok:true,trip:'example',services:{expenses:false,quiz:false,lunch:false,dinner:false},capabilities:{registry:false,content:false,preferences:false,rates:false,weather:false,runtime,...(capability?{schedule:capability===true?{v:1,mode:'active',endpoint,ids:[id]}:capability==='timing'?{v:2,mode:'active',endpoint,ids:[id],time:{v:1,ids:raw.days[0].stops.map(stop=>stop.id),maxOperations:16,choices:true,preview:true,undo:true}}:capability}:{})}});}
   if(target.pathname==='/schedule-options.json'){
    const engine=require('../src/schedule-options.js'),model={publicRevision:digest(raw),evidenceMode:'planning',fixed:[],stops:engine.records(raw).map(record=>({id:record.id,canEdit:true,kind:record.meal??'flexible',minimumMinutes:1,windows:raw.days.map(day=>({date:day.date,start:'07:00',end:'23:00'}))}))};
    return Response.json({v:1,trips:{example:engine.project(model,raw,'example',digest(raw),digest(engine.identity(raw)))}});
   }
   if(target.pathname==='/api/trips/example/runtime'){if(runtimeGate){const gate=runtimeGate;runtimeGate=null;await gate;}if(runtimeFailure)throw Error('Runtime offline');runtimeReads.push({ack:JSON.parse(storage.get(key)??'null')?.attempt?.ack??null});return Response.json(remote.packet());}
   if(target.pathname===endpoint){assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.credentials,'same-origin');const body=JSON.parse(options.body);if(body.v===2&&['choices','preview','preview-undo'].includes(body.action.kind)){const value=remote.read(body);if(timingReadGate){const gate=timingReadGate;timingReadGate=null;await gate;}if(remainingBehavior==='bad-preview')value.requestDigest='0'.repeat(64);return Response.json(value);}
    assert.deepEqual(JSON.parse(storage.get(key)).attempt.body,body,'Immutable attempt is durable BEFORE POST');posts.push(options.body);if(postGate){const gate=postGate;postGate=null;await gate;}
    if(remainingBehavior==='committed-superseded-conflict'){remote.apply(body);remote.retime(id,'10:30');remainingBehavior='conflict';}
    if(remainingBehavior==='unavailable')return Response.json({v:1,ok:false,error:'schedule_recovery'},{status:503});
    if(remainingBehavior==='bad-conflict')return Response.json({v:1,ok:false,error:'schedule_conflict',extra:true},{status:409});
    if(remainingBehavior==='conflict')return Response.json({v:1,ok:false,error:'schedule_conflict'},{status:409});
    const ack=remote.apply(body);if(remainingBehavior==='timeout-after-commit'){remainingBehavior='normal';throw Error('Response lost after commit');}
    if(remainingBehavior==='wrong-ack')ack.attempt='unrelated-attempt-0001';if(remainingBehavior==='wrong-digest')ack.commandDigest='0'.repeat(64);if(remainingBehavior==='wrong-result')ack.result[0].start='22:00';
    if(remainingBehavior==='stale-runtime'){const committed=remote.packet();const original=copy(committed);original.runtime=raw;original.stored.runtimeChecksum=digest(raw);original.source={...body.base};original.revision=body.base.revision;original.version=uuid(body.base.revision);remote.packet=()=>original;remote.restore=()=>{remote.packet=()=>committed;};}
    if(remainingBehavior==='state-mismatch'){const p=remote.packet();p.runtime=copy(raw);p.stored.runtimeChecksum=digest(raw);remote.packet=()=>p;}
    return Response.json(ack);
   }
   throw Error('Provider not part of native scheduling fixture');
  };
 }}),w=dom.window,d=w.document,ev=code=>w.eval(code);if(discoveryGate)return {w,d,ev,calls,errors,close:()=>w.close()};await until(()=>ev('managedContentReady()'));await ev('managedContentBootJob');await tick();ev('show(0)');
 return {w,d,ev,id,storage,remote,calls,posts,runtimeReads,errors,setCapability:value=>{capability=value;},control:intent=>d.querySelector('[data-schedule-stop="'+id+'"][data-schedule-intent="'+intent+'"]'),draft:()=>JSON.parse(storage.get(key)??'null'),refresh:()=>ev('syncScheduleDrafts()'),failStorage:()=>{failing=true;},failNextReadback:()=>{failReadback=true;},setRuntimeFailure:value=>{runtimeFailure=value;},holdNextTimingRead(){let release;timingReadGate=new Promise(resolve=>{release=resolve;});return release;},holdNextRuntime(){let release;runtimeGate=new Promise(resolve=>{release=resolve;});return release;},holdNextPost(){let release;postGate=new Promise(resolve=>{release=resolve;});return release;},async close(){await ev('managedContentBootJob');w.close();}};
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


test('negotiated timing dialog retains fields, previews public changes and saves only a local draft in both languages',async()=>{
 for(const language of ['en','zh-Hans'])for(const theme of ['light','dark']){const h=await open({capability:'timing',language,theme});try{
  assert(h.calls.filter(call=>new URL(call.url).pathname==='/api/sync/config').every(call=>new URL(call.url).searchParams.get('v')==='3'));
  assert.equal(h.control('time').disabled,false);h.control('time').click();const dialog=h.d.getElementById('schedule-editor-dialog'),form=dialog.querySelector('form'),start=form.querySelector('input[type=time]'),minutes=form.querySelector('input[type=number]'),save=form.querySelector('[type=submit]');assert(start&&minutes&&form.querySelector('[name=schedule-date]'));start.value='15:00';start.dispatchEvent(new h.w.Event('input'));await until(()=>!save.disabled);
  assert.match(dialog.textContent,/Opening availability unverified|开放情况尚未核实/);assert(dialog.querySelector('.schedule-change-preview li'));assert.equal(h.posts.length,0);form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));assert.equal(h.draft().operations[0].start,'15:00');assert.equal(h.posts.length,0);assert(!h.d.getElementById('schedule-editor-dialog'));
  await h.refresh();assert.equal(h.posts.length,1);const body=JSON.parse(h.posts[0]);assert.equal(body.v,2);assert.equal(body.action.kind,'time-batch');assert.equal(h.draft().attempt,null);assert.equal(h.draft().lastNativeTransaction.transaction,body.attempt);assert(h.runtimeReads.at(-1).ack);assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'15:00');assert.deepEqual(h.errors,[]);
 }finally{await h.close();}}
});
test('timing request syntax rejects cross-day duplicate mixed-kind oversized and injected commands; capability off stays unavailable',async()=>{
 const h=await open({capability:'timing'});try{const original=h.ev('scheduleDraftOriginal(scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+'))'),op={id:h.id,kind:'time',date:original.date,start:'15:00',minutes:60};for(const ops of [[op,op],[{...op,kind:'skip'}],[{...op,start:'24:00'}],Array.from({length:17},(_,i)=>({...op,id:'stop-'+i})),[op,{...op,id:'another',date:'2099-02-30'}]])assert.equal(h.ev('validNativeTimeOperations('+JSON.stringify(ops)+')'),false);const body={v:2,trip:'example',attempt:'synthetic-attempt-0001',base:h.remote.packet().source,action:{kind:'time-batch',operations:[op]}};for(const extra of [{packet:{}},{actor:'a'.repeat(64)},{inverse:[]},{action:{...body.action,extra:true}}])assert.equal(h.ev('validNativeScheduleBody('+JSON.stringify({...body,...extra})+',"example","synthetic-attempt-0001")'),false);
 h.setCapability(true);await h.ev('discoverAppSync("example",{force:true})');h.ev('updateScheduleDraftStatus()');assert.equal(h.control('time').disabled,true);assert.equal(h.posts.length,0);
 }finally{await h.close();}
});
test('same-day timing batches retain originals and reject skip mixing; exact ACK gates all changed slots',async()=>{
 const h=await open({capability:'timing'});try{const ids=h.ev('tripData.days[0].stops.slice(0,2).map(stop=>stop.id)'),ops=ids.map(id=>{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(id)+')');return {id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes};});assert.equal(h.ev('stageScheduleDraftBatch('+JSON.stringify(ops)+')'),true);assert.equal(h.draft().originals.length,2);assert.equal(h.ev('stageScheduleDraft({id:'+JSON.stringify(h.id)+',kind:"skip"})'),false);await h.refresh();assert.equal(JSON.parse(h.posts[0]).action.operations.length,2);assert.equal(h.draft().operations.length,0);assert.equal(h.draft().attempt,null);assert.deepEqual(h.errors,[]);}finally{await h.close();}
});
test('saved Undo has a separate read-only preview, stages locally, survives reload and only explicit Refresh writes it',async()=>{
 const storage=new Map(),remote=server();let h=await open({capability:'timing',storage,remote});let saved;
 try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')');h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')');await h.refresh();saved=h.draft().lastNativeTransaction;assert(h.d.querySelector('[data-draft-saved-undo]'));await h.ev('openNativeSavedUndo()');const form=h.d.querySelector('#schedule-editor-dialog form');assert.equal(h.posts.length,1);form.dispatchEvent(new h.w.Event('submit',{cancelable:true}));assert.equal(h.draft().nativeUndo.transaction,saved.transaction);assert.equal(h.posts.length,1);assert.equal(h.control('time').disabled,true);assert.equal(h.draft().operations.length,0);}finally{await h.close();}
 h=await open({capability:'timing',storage,remote});try{assert.equal(h.posts.length,0);assert.equal(h.draft().nativeUndo.transaction,saved.transaction);await h.refresh();assert.equal(h.posts.length,1);const body=JSON.parse(h.posts[0]);assert.deepEqual(body.action,{kind:'undo',transaction:saved.transaction});assert.equal(h.draft().nativeUndo,null);assert.equal(h.draft().lastNativeTransaction,null);assert.equal(h.draft().attempt,null);assert.equal(h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+').start'),'09:00');assert(!h.d.querySelector('[data-draft-saved-undo]'));assert.deepEqual(h.errors,[]);}finally{await h.close();}
});
test('lost timing ACK reload replays immutable bytes after capability falls back to v1',async()=>{
 const storage=new Map(),remote=server();let h=await open({capability:'timing',storage,remote,behavior:'timeout-after-commit'});let wire;
 try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')');h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')');await h.refresh();wire=h.posts[0];assert.equal(h.draft().attempt.ack,null);}finally{await h.close();}
 h=await open({capability:true,storage,remote});try{assert.equal(h.posts.length,0);await h.refresh();assert.equal(h.posts[0],wire);assert.equal(remote.receipts.size,1);assert.equal(h.draft().attempt,null);assert.deepEqual(h.errors,[]);}finally{await h.close();}
});
test('wrong timing digest/result and stale public runtime retain durable recovery state',async()=>{
 for(const behavior of ['wrong-digest','wrong-result','stale-runtime','state-mismatch']){const h=await open({capability:'timing',behavior});try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')');h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')');await h.refresh();assert(h.draft().attempt);assert.equal(h.draft().operations.length,1);assert.equal(Boolean(h.draft().attempt.ack),['stale-runtime','state-mismatch'].includes(behavior));assert.equal(h.draft().lastNativeTransaction,undefined);}finally{await h.close();}}
});
test('source-bound timing previews reject bad digest and delayed responses after a draft changes',async()=>{
 const bad=await open({capability:'timing',behavior:'bad-preview'});try{const record=bad.ev('scheduleDraftRecord(tripData,'+JSON.stringify(bad.id)+')');await assert.rejects(bad.ev('readNativeTiming('+JSON.stringify({kind:'choices',id:bad.id,date:record.date,minutes:record.minutes,draftOperations:[]})+')'),/schedule_conflict/);assert.equal(bad.posts.length,0);}finally{await bad.close();}
 const h=await open({capability:'timing'});try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')'),release=h.holdNextTimingRead(),pending=h.ev('readNativeTiming('+JSON.stringify({kind:'choices',id:h.id,date:record.date,minutes:record.minutes,draftOperations:[]})+')');await tick();h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')');release();await assert.rejects(pending,/schedule_conflict/);assert.equal(h.posts.length,0);}finally{await h.close();}
});
test('v2 ACK reload validates command digest before clearing; storage failure never sends timing writes',async()=>{
 const storage=new Map(),remote=server();let h=await open({capability:'timing',storage,remote,behavior:'stale-runtime'});try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')');h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')');await h.refresh();const saved=h.draft();saved.attempt.ack.commandDigest='0'.repeat(64);saved.attempt.ack.response.commandDigest='0'.repeat(64);storage.set(key,JSON.stringify(saved));}finally{await h.close();}remote.restore();h=await open({capability:'timing',storage,remote});try{assert(h.draft().attempt);assert.equal(h.posts.length,0);assert.notEqual(h.ev('scheduleDraftContext().status'),'synced');}finally{await h.close();}
 const failed=await open({capability:'timing'});try{const record=failed.ev('scheduleDraftRecord(tripData,'+JSON.stringify(failed.id)+')');failed.failStorage();assert.equal(failed.ev('stageScheduleDraft('+JSON.stringify({id:failed.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')'),false);await failed.refresh();assert.equal(failed.posts.length,0);}finally{await failed.close();}
});


test('v2 read decoder rejects private extras and response limits while accepting a full1440-clock response',async()=>{
 const h=await open({capability:'timing'});try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')'),request={v:2,trip:'example',base:h.remote.packet().source,action:{kind:'choices',id:h.id,date:record.date,minutes:record.minutes,draftOperations:[]}},good=h.remote.read(request);for(const bad of [{...good,packet:{}},{...good,warnings:[{...good.warnings[0],reason:'private constraint'}]},{...good,times:['24:00']},{...good,source:{...good.source,revision:999}}])assert.equal(h.ev('validNativeTimingRead('+JSON.stringify(bad)+','+JSON.stringify(request)+')'),false);
 const many={...good,times:Array.from({length:1440},(_,n)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'))};h.w.syntheticResponse=Response.json(many);assert.equal(JSON.parse(await h.ev('readNativeTimingResponse(syntheticResponse)')).times.length,1440);h.w.syntheticResponse=new Response('x'.repeat(65537));await assert.rejects(h.ev('readNativeTimingResponse(syntheticResponse)'),/schedule_unavailable/);h.w.syntheticResponse=new Response(Uint8Array.from([255]));await assert.rejects(h.ev('readNativeTimingResponse(syntheticResponse)'));assert.equal(h.posts.length,0);assert.equal(h.ev('validNativeTimeOperations(new Array(1))'),false);
 }finally{await h.close();}
});
test('capability changes retire an in-flight preview and local Undo remains device-only',async()=>{
 const h=await open({capability:'timing'});try{const record=h.ev('scheduleDraftRecord(tripData,'+JSON.stringify(h.id)+')'),release=h.holdNextTimingRead(),pending=h.ev('readNativeTiming('+JSON.stringify({kind:'choices',id:h.id,date:record.date,minutes:record.minutes,draftOperations:[]})+')');await tick();h.setCapability(true);await h.ev('discoverAppSync("example",{force:true})');release();await assert.rejects(pending,/schedule_conflict/);assert.equal(h.posts.length,0);h.setCapability('timing');await h.ev('discoverAppSync("example",{force:true})');h.ev('stageScheduleDraft('+JSON.stringify({id:h.id,kind:'time',date:record.date,start:'15:00',minutes:record.minutes})+')');h.d.querySelector('[data-draft-undo]').click();assert.equal(h.draft().operations.length,0);assert.equal(h.posts.length,0);assert.equal(h.draft().lastNativeTransaction,undefined);assert.deepEqual(h.errors,[]);}finally{await h.close();}
});

test('preview identifies public journey and meal endpoints and shows only changed clocks with bilingual labels',async()=>{
 for(const language of ['en','zh-Hans']){const h=await open({capability:'timing',language});try{
  const value=h.ev('(()=>{const data=nativeScheduleContext().entry.data,date=data.days[0].date,route=data.sections.route[date];return {date,end:route.journey.find(group=>group.placement==="end").id,start:route.journey.find(group=>group.placement==="start").id,meal:data.days[0].stops[1].id};})()');
  const change=(id,kind,before,after)=>({id,date:value.date,kind,before,after}),changes=[
   change(value.end,'hotel-arrival',{start:'20:30',minutes:null,arrival:'20:45'},{start:'20:30',minutes:null,arrival:'21:00'}),
   change(value.start,'journey',{start:'08:30',minutes:null,arrival:'08:40'},{start:'09:00',minutes:null,arrival:'08:40'}),
   change(value.meal,'meal',{start:'12:00',minutes:60,arrival:null},{start:'12:00',minutes:45,arrival:null}),
   change(value.meal,'meal',{start:'12:00',minutes:60,arrival:null},{start:'12:00',minutes:60,arrival:null})
  ];const rows=h.ev('(()=>{const previewUI={preview:document.createElement("ul"),list:document.createElement("ul"),warnings:document.createElement("details")};renderNativeTimingPreview(previewUI,'+JSON.stringify({changes,warnings:[]})+',scheduleDraftContext());return [...previewUI.preview.children].map(node=>node.textContent);})()');assert.equal(rows.length,3,'No redundant unchanged row');
  assert.match(rows[0],language==='en'?/Example Dinner → Example Hotel/:/示例晚餐 → 示例酒店/);assert.match(rows[0],language==='en'?/Arrival 20:45 → 21:00/:/抵达 20:45 → 21:00/);assert.doesNotMatch(rows[0],/20:30|Departure|出发/,'Unchanged departure cannot mask arrival or add a redundant field');
  assert.match(rows[1],language==='en'?/Example Hotel → Example Garden/:/示例酒店 → 示例花园/);assert.match(rows[1],language==='en'?/Departure 08:30 → 09:00/:/出发 08:30 → 09:00/);assert.doesNotMatch(rows[1],/08:40|Arrival|抵达/);
  assert.match(rows[2],language==='en'?/Example Lunch/:/示例午餐/);assert.match(rows[2],language==='en'?/Duration 60 min → 45 min/:/时长 60分钟 → 45分钟/);assert.doesNotMatch(rows[2],/12:00|Start|开始/);assert.equal(h.posts.length,0);assert.deepEqual(h.errors,[]);
 }finally{await h.close();}}
});
