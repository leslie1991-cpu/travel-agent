// Synthetic end-to-end DOM journeys. No live trip data or Google writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {JSDOM,VirtualConsole}=require('../itinerary-editor/node_modules/jsdom');
const {importTrip,inlineExpenseScripts}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {fixture}=require('./fixtures/schedule.cjs');
const template=fs.readFileSync(process.env.EMILIE_TEST_SITE_HTML||path.join(__dirname,'../src/index.html'),'utf8');
const editorEndpoint='https://script.google.com/macros/s/synthetic-family-editor-0001/exec',feedEndpoint='https://script.google.com/macros/s/synthetic-public-feed-000001/exec';
const storageKey='emilie-schedule-draft:v1:example',copy=v=>JSON.parse(JSON.stringify(v)),tick=()=>new Promise(r=>setImmediate(r));
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>crypto.createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const batchBody=request=>{const {bridge,...body}=request;return body;};
function publicFixture(){
 const data=projectExport({trips:{example:importTrip(fixture(),'example')}}).trips.example;
 data.sections.arrival={};
 data.sections.overview.scheduleEditor={endpoint:editorEndpoint,supportedDates:data.days.map(d=>d.date)};
 data.sections.overview.dataFeed={endpoint:feedEndpoint};
 for(const day of data.days){const route=data.sections.route[day.date];for(const [i,stop]of route.stops.entries())stop.sourceId=day.stops[i].id;}
 return data;
}
function html(data){return inlineExpenseScripts(template).replaceAll('__TRIP_SLUG__','example').replace('<!--TRIP_DATA-->',()=>JSON.stringify({updated:'2099-01-01T00:00:00Z',registry:[{key:'example',href:'/example/',name:'Synthetic trip',nameZh:'示例行程',flag:'',code:'SYN',timezone:'Asia/Singapore'}],pastTrips:[],trips:{example:data}}).replaceAll('<','\\u003c'));}
async function harness({lang='en',theme='light',storage=new Map(),data=publicFixture(),storageFailure=false}={}){
 const errors=[],requests=[],console=new VirtualConsole();console.on('jsdomError',e=>{if(e.type==='unhandled exception')errors.push(e.message);});
 const dom=new JSDOM(html(data),{url:'https://synthetic.invalid/example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
  w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.AbortSignal=AbortSignal;w.AbortController=AbortController;Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.setInterval=()=>1;w.scrollTo=()=>{};w.open=()=>{throw Error('Editing must stay in this page');};
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>{if(storageFailure)throw Error('Storage unavailable');return storage.get(k)??null;},setItem:(k,v)=>{if(storageFailure)throw Error('Storage unavailable');storage.set(k,String(v));},removeItem:k=>{if(storageFailure)throw Error('Storage unavailable');storage.delete(k);}}});
  storage.set('travel-language',lang);storage.set('travel-theme',theme);
  w.fetch=(url,options={})=>new Promise((resolve,reject)=>{requests.push({url:String(url),options,resolve,reject,settled:false});});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 }});
 await tick();const w=dom.window,d=w.document,ev=code=>w.eval(code);ev('show(0)');
 assert.equal(ev('activeTrip.key'),'example');assert.equal(d.documentElement.lang,lang);assert.equal(d.documentElement.dataset.theme,theme);assert.doesNotMatch(d.getElementById('itinerary').textContent,/Interactive controls are unavailable/);assert.deepEqual(errors,[]);
 const google=()=>requests.filter(r=>new URL(r.url,'https://synthetic.invalid').hostname.endsWith('google.com'));
 const control=(id,intent)=>d.querySelector('[data-schedule-stop="'+id+'"][data-schedule-intent="'+intent+'"]');
 const draft=()=>storage.has(storageKey)?JSON.parse(storage.get(storageKey)):null;
 const feedRequests=()=>requests.filter(r=>r.url.startsWith(feedEndpoint)&&!r.settled);
 const feedReply=async(next=data)=>{
  const pending=feedRequests()[0];assert.ok(pending,'A normal feed request is waiting');pending.settled=true;
  const revision=digest(next),now=new Date().toISOString();
  pending.resolve(new Response(JSON.stringify({v:1,ok:true,contract:1,trip:'example',revision,checkedAt:now,changedAt:now,data:next})));
  for(let i=0;i<20;i++){await tick();if(!ev('tripFeedContext().state.busy'))break;}
  assert.equal(ev('tripFeedContext().state.busy'),false,'The actual validated feed request completed');return revision;
 };
 const edit=(id,start,minutes=60)=>{
  const button=control(id,'time');assert.ok(button,'Pencil exists for '+id);button.click();
  const dialog=d.querySelector('dialog[open]');assert.ok(dialog,'Pencil opens a modal immediately');assert.equal(dialog.querySelector('iframe'),null,'Local editing never loads Google');
  const form=dialog.querySelector('form'),fields=[...form.querySelectorAll('input')],time=fields.find(n=>n.type==='time'),duration=fields.find(n=>n.type==='number');assert.ok(time&&duration);
  time.value=start;time.dispatchEvent(new w.Event('input',{bubbles:true}));duration.value=String(minutes);duration.dispatchEvent(new w.Event('input',{bubbles:true}));const save=form.querySelector('[type="submit"]');assert.equal(save.disabled,false,'Valid local fields can save before any network reply');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(d.querySelector('dialog[open]'),null,'Saving a local edit closes the popup');
 };
 const startSync=async()=>{
  d.getElementById('reload-page').click();await tick();
  const frames=[...d.querySelectorAll('iframe')].filter(f=>new URL(f.src).searchParams.get('intent')==='batch');
  assert.equal(frames.length,1,'Refresh opens exactly one batch bridge');const frame=frames[0],token=new URL(frame.src).searchParams.get('bridge'),commands=[];
  frame.contentWindow.postMessage=(value,origin)=>commands.push({value:copy(value),origin});
  const send=(state,fields={})=>w.dispatchEvent(new w.MessageEvent('message',{origin:'https://n-synthetic-script.googleusercontent.com',source:frame.contentWindow,data:{v:1,trip:'example',stop:'',bridge:token,supportsUntimed:true,supportsTime:true,supportsBatch:true,state,attempt:'',...fields}}));
  send('ready');await tick();const sync=commands.filter(c=>c.value.type==='sync-schedule-batch');assert.equal(sync.length,1,'Only one batch command is sent when the bridge is ready');
  return {frame,token,commands,request:sync[0].value,send};
 };
 return {dom,w,d,ev,storage,errors,requests,google,control,draft,edit,feedRequests,feedReply,startSync,data,failStorage:()=>{storageFailure=true;},close:()=>dom.window.close()};
}
(async()=>{
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  const h=await harness({lang,theme});try{
   await h.feedReply();const baseline=h.google().length,original=JSON.stringify(h.data);h.edit('stop-0-0','10:15',45);
   assert.equal(h.google().length,baseline,'Pencil and local Save add no Google requests');assert.equal(h.d.querySelector('iframe'),null);
   assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:15');assert.equal(h.ev('scheduleEditRecord("stop-0-0").minutes'),45);
   assert.ok(h.draft()?.operations.some(o=>o.id==='stop-0-0'&&o.start==='10:15'&&o.minutes===45));
   assert.equal(JSON.stringify(h.data),original,'The confirmed input snapshot stays immutable');
   h.control('stop-0-0','skip').click();assert.equal(h.google().length,baseline);const skipped=h.control('stop-0-0','restore');assert.ok(skipped,'Skip immediately exposes Revert');assert.ok(skipped.closest('.schedule-skipped-card'),'Skipped card has its standard dotted style');
   skipped.click();assert.equal(h.google().length,baseline);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'','Revert restores the visit without a time');assert.ok(h.draft().operations.some(o=>o.id==='stop-0-0'&&o.kind==='unschedule'));
   h.edit('stop-0-0','11:00',30);h.edit('stop-0-1','12:30',60);assert.equal(h.google().length,baseline);assert.equal(h.draft().operations.length,2,'Repeated edits collapse to one final operation per stop');
   // A newer passive feed supplies unrelated content without erasing local edits.
   const newer=copy(h.data);newer.days[1].stops[0].title=['New remote title','远程新标题'];
   h.ev('document.activeElement?.blur()');h.w.__passiveData=newer;
   h.ev('applyTripFeed(tripFeedContext(),{data:__passiveData,revision:"'+('b'.repeat(64))+'",checkedAt:new Date().toISOString(),changedAt:new Date().toISOString()})');
   assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'11:00','Passive feed preserves local timing');
   assert.equal(h.ev('tripData.days[1].stops[0].title[0]'),'New remote title','Unrelated fresh content still updates');
   assert.equal(h.draft().operations.length,2);
   const stored=copy(h.draft()),shared=h.storage;h.close();const restored=await harness({lang,theme,storage:shared});try{assert.deepEqual(restored.draft().operations,stored.operations);assert.equal(restored.ev('scheduleEditRecord("stop-0-0").start'),'11:00');assert.equal(restored.ev('scheduleEditRecord("stop-0-1").start'),'12:30');assert.equal(restored.d.querySelector('iframe'),null,'Reload restores drafts without starting a sync');assert.deepEqual(restored.errors,[]);}finally{restored.close();}
  }finally{h.close();}
 }
 // A failed durable save must not look like a completed local edit.
 {
  const h=await harness();try{
   await h.feedReply();h.failStorage();h.control('stop-0-0','time').click();const dialog=h.d.querySelector('dialog[open]'),form=dialog.querySelector('form');
   const time=form.querySelector('[type="time"]');time.value='11:15';time.dispatchEvent(new h.w.Event('input',{bubbles:true}));form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));
   assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'09:00','Failed storage cannot present an unpersisted edit as saved');assert.equal(h.draft(),null);assert.match(h.d.body.textContent,/storage|save|保存|存储|储存/i,'Storage failure has a visible explanation');assert.equal(h.d.querySelector('iframe'),null);
  }finally{h.close();}
 }
 // One explicit Refresh batches all local edits; an uncertain reply retries exactly.
 {
  let h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);h.edit('stop-0-1','12:30',60);
   const accepted=copy(h.ev('tripData')),originalDraft=copy(h.draft()),first=await h.startSync();
   assert.equal(first.request.operations.length,2);assert.equal(new Set(first.request.operations.map(o=>o.id)).size,2);assert.equal(first.request.originals.length,2);assert.ok(first.request.attempt);
   h.d.getElementById('reload-page').click();await tick();assert.equal(first.commands.filter(c=>c.value.type==='sync-schedule-batch').length,1,'Repeated Refresh during a save cannot send a second batch');
   h.control('stop-0-0','time').click();assert.equal(h.d.querySelector('dialog[open]'),null,'An in-flight attempt freezes additional edits until acknowledgement');assert.deepEqual(h.draft().operations,originalDraft.operations,'No unacknowledged edit can be cleared with this batch');
   first.send('recovery',{attempt:first.request.attempt});await tick();assert.deepEqual(h.draft().operations,originalDraft.operations,'An uncertain save retains all local edits');assert.ok(h.draft().attempt,'Uncertain save retains its durable attempt');
   const shared=h.storage;h.close();h=await harness({storage:shared});await h.feedReply();
   assert.ok(h.draft().attempt,'Uncertain attempt survives a page reload');assert.equal(h.d.querySelector('iframe'),null,'Reload does not silently retry a Google write');
   const retry=await h.startSync();assert.deepEqual(batchBody(retry.request),batchBody(first.request),'Retry sends the exact durable batch and attempt; only the new iframe nonce may differ');
   retry.send('saved',{attempt:retry.request.attempt,transaction:retry.request.attempt,publicRevision:digest(accepted),sourceRevision:'c'.repeat(64)});await tick();
   assert.equal(h.draft().operations.length,2,'Acknowledgement alone cannot clear edits before the normal verified feed');
   await h.feedReply(accepted);await tick();assert.equal(h.draft()?.operations.length??0,0,'Only a matching accepted feed clears the acknowledged local edits');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A changed touched source must leave a visible, recoverable local draft.
 {
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);const before=copy(h.draft().operations),sync=await h.startSync();
   sync.send('conflict',{attempt:sync.request.attempt,error:'source_changed'});await tick();assert.deepEqual(h.draft().operations,before);assert.equal(sync.commands.filter(c=>c.value.type==='sync-schedule-batch').length,1,'A conflict never silently retries or overwrites newer source');assert.match(h.d.body.textContent,/conflict|changed|冲突|更改|变化/i,'The sync conflict is visible');
  }finally{h.close();}
 }
 console.log('Local itinerary drafts passed: immediate native edits/skip/untimed Revert, durable collapsed drafts and reload, passive-feed merge, storage failure, explicit batch Refresh, frozen in-flight edits, same-attempt recovery across reload, acknowledged-feed clearing and conflict retention. Both languages/themes; DOM only.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
