// Synthetic end-to-end DOM journeys. No live trip data or Google writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {JSDOM,VirtualConsole}=require('../itinerary-editor/node_modules/jsdom');
const {importTrip,inlineExpenseScripts}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {fixture}=require('./fixtures/schedule.cjs');
const template=fs.readFileSync(process.env.EMILIE_TEST_SITE_HTML||path.join(__dirname,'../src/index.html'),'utf8');
const editorEndpoint='https://script.google.com/macros/s/synthetic-family-editor-0001/exec',feedEndpoint='https://script.google.com/macros/s/synthetic-public-feed-000001/exec';
const optionsEngine=require('../src/schedule-options.js');
const storageKey='emilie-schedule-draft:v1:example',copy=v=>JSON.parse(JSON.stringify(v)),tick=()=>new Promise(r=>setImmediate(r));
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>crypto.createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const batchBody=request=>{const {bridge,...body}=request;return body;};
function publicFixture(){
 const data=projectExport({trips:{example:importTrip(fixture(),'example')}}).trips.example;
 data.sections.arrival={};
 data.sections.overview.scheduleEditor={endpoint:editorEndpoint,supportedDates:data.days.map(d=>d.date)};
 data.sections.overview.dataFeed={endpoint:feedEndpoint};
 for(const day of data.days){const route=data.sections.route[day.date];for(const [i,stop]of route.stops.entries())stop.sourceId=day.stops[i].id;route.journey[0].legs[0].note=['Use the garden side entrance','请使用花园侧门'];}
 return data;
}
function html(data){return inlineExpenseScripts(template).replaceAll('__TRIP_SLUG__','example').replace('<!--TRIP_DATA-->',()=>JSON.stringify({updated:'2099-01-01T00:00:00Z',registry:[{key:'example',href:'/example/',name:'Synthetic trip',nameZh:'示例行程',flag:'',code:'SYN',timezone:'Asia/Singapore'}],pastTrips:[],trips:{example:data}}).replaceAll('<','\\u003c'));}
async function harness({lang='en',theme='light',storage=new Map(),data=publicFixture(),storageFailure=false,optionRules={}}={}){
 const optionModel={publicRevision:digest(data),evidenceMode:'planning',fixed:[],stops:optionsEngine.records(data).map(r=>({id:r.id,canEdit:true,kind:r.meal??(/food/i.test(r.type)?'lunch':'flexible'),minimumMinutes:1,windows:data.days.filter(d=>!r.meal||d.date===r.date).map(d=>({date:d.date,start:'07:00',end:'23:00'}))}))};for(const rule of optionModel.stops)Object.assign(rule,optionRules[rule.id]??{});const metadata={v:1,trips:{example:optionsEngine.project(optionModel,data,'example',digest(data),digest(optionsEngine.identity(data)))}};
 const errors=[],requests=[],console=new VirtualConsole();console.on('jsdomError',e=>{if(e.type==='unhandled exception')errors.push(e.message);});
 const dom=new JSDOM(html(data),{url:'https://synthetic.invalid/example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
  w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.AbortSignal=AbortSignal;w.AbortController=AbortController;Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});
  w.visualViewport=Object.assign(new w.EventTarget(),{height:740,offsetTop:0});
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.setInterval=()=>1;w.scrollTo=()=>{};w.open=()=>{throw Error('Editing must stay in this page');};
  Object.defineProperty(w,'localStorage',{value:{getItem:k=>{if(storageFailure)throw Error('Storage unavailable');return storage.get(k)??null;},setItem:(k,v)=>{if(storageFailure)throw Error('Storage unavailable');storage.set(k,String(v));},removeItem:k=>{if(storageFailure)throw Error('Storage unavailable');storage.delete(k);}}});
  storage.set('travel-language',lang);storage.set('travel-theme',theme);
  w.fetch=(url,options={})=>new URL(url,'https://synthetic.invalid').pathname==='/api/sync/config'?Promise.resolve(new Response('',{status:404})):String(url)==='/schedule-options.json'?Promise.resolve(new Response(JSON.stringify(metadata))):new Promise((resolve,reject)=>{requests.push({url:String(url),options,resolve,reject,settled:false});});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 }});
 await tick();const w=dom.window,d=w.document,ev=code=>w.eval(code);await ev('loadScheduleOptions()');ev('show(0)');
 assert.equal(ev('activeTrip.key'),'example');assert.equal(d.documentElement.lang,lang);assert.equal(d.documentElement.dataset.theme,theme);assert.doesNotMatch(d.getElementById('itinerary').textContent,/Interactive controls are unavailable/);assert.deepEqual(errors,[]);
 const google=()=>requests.filter(r=>new URL(r.url,'https://synthetic.invalid').hostname.endsWith('google.com'));
 const control=(id,intent)=>d.querySelector('[data-schedule-stop="'+id+'"][data-schedule-intent="'+intent+'"]');
 const draft=()=>storage.has(storageKey)?JSON.parse(storage.get(storageKey)):null;
 const feedRequests=()=>requests.filter(r=>r.url.startsWith(feedEndpoint)&&!r.settled);
 const feedReply=async(next=data)=>{
  const pending=feedRequests()[0];assert.ok(pending,'A normal feed request is waiting');pending.settled=true;
  const revision=digest(next),now=new Date().toISOString();
  pending.resolve(new Response(JSON.stringify({v:1,ok:true,contract:1,trip:'example',revision,checkedAt:now,changedAt:now,data:next})));
  await Promise.race([ev('tripFeedContext().state.finished'),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Validated feed request timed out')),3000);timer.unref();})]);
  assert.equal(ev('tripFeedContext().state.busy'),false,'The actual validated feed request completed');return revision;
 };
 const unchangedReply=async()=>{
  const pending=feedRequests()[0];assert.ok(pending,'A normal conditional feed request is waiting');pending.settled=true;
  const revision=ev('tripFeedContext().state.revision'),now=new Date().toISOString();assert.ok(revision);assert.equal(new URL(pending.url).searchParams.get('revision'),revision);
  pending.resolve(new Response(JSON.stringify({v:1,ok:true,contract:1,trip:'example',revision,checkedAt:now,changedAt:now,unchanged:true})));
  await Promise.race([ev('tripFeedContext().state.finished'),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Validated feed request timed out')),3000);timer.unref();})]);
  assert.equal(ev('tripFeedContext().state.busy'),false,'The validated unchanged response completed');
 };
 const edit=(id,start,minutes=60,dateValue)=>{
  const button=control(id,'time');assert.ok(button,'Pencil exists for '+id);button.click();
  const dialog=d.querySelector('dialog[open]');assert.ok(dialog,'Pencil opens a modal immediately');assert.equal(dialog.querySelector('iframe'),null,'Local editing never loads Google');
  const form=dialog.querySelector('form'),fields=[...form.querySelectorAll('input')],time=fields.find(n=>n.type==='time'),duration=fields.find(n=>n.type==='number');assert.ok(time&&duration);
  if(dateValue){const date=fields.find(n=>n.name==='schedule-date');assert.equal(date.disabled,false);date.value=dateValue;date.dispatchEvent(new w.Event('input',{bubbles:true}));}
  time.value=start;time.dispatchEvent(new w.Event('input',{bubbles:true}));duration.value=String(minutes);duration.dispatchEvent(new w.Event('input',{bubbles:true}));const save=form.querySelector('[type="submit"]');assert.equal(save.disabled,false,'Valid local fields can save before any network reply');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(d.querySelector('dialog[open]'),null,'Saving a local edit closes the popup');
 };
 const startSync=async()=>{
  d.getElementById('reload-page').focus();d.getElementById('reload-page').click();await tick();
  const frames=[...d.querySelectorAll('iframe')].filter(f=>new URL(f.src).searchParams.get('intent')==='batch');
  assert.equal(frames.length,1,'Refresh opens exactly one batch bridge');const frame=frames[0],token=new URL(frame.src).searchParams.get('bridge'),commands=[];
  frame.contentWindow.postMessage=(value,origin)=>commands.push({value:copy(value),origin});
  const send=(state,fields={})=>w.dispatchEvent(new w.MessageEvent('message',{origin:'https://n-synthetic-script.googleusercontent.com',source:frame.contentWindow,data:{v:1,trip:'example',stop:'',bridge:token,supportsUntimed:true,supportsTime:true,supportsBatch:true,state,attempt:'',...fields}}));
  send('ready');await tick();const sync=commands.filter(c=>c.value.type==='sync-schedule-batch');assert.equal(sync.length,1,'Only one batch command is sent when the bridge is ready');
  return {frame,token,commands,request:sync[0].value,send};
 };
 return {dom,w,d,ev,storage,errors,requests,google,control,draft,edit,feedRequests,feedReply,unchangedReply,startSync,data,failStorage:()=>{storageFailure=true;},close:()=>dom.window.close()};
}
(async()=>{
 // Real shared flight cards occupy their prepared timeline slots, with one fallback.
 for(const lang of ['en','zh-Hans']){
  const data=publicFixture(),date=data.days[0].date,nextDate=data.days[1].date;
  const stop=(id,title,type,start,minutes,note)=>({id,title,titleZh:title,type,typeZh:type==='Flight'?'航班':'用餐',time:start,note,noteZh:note});
  data.days[0].stops=[stop('meal-before','Lunch before flight','Food','11:30',45,'Meal note'),stop('flight-one','ZZ101 airport connection','Flight','13:40',295,'First flight note'),stop('flight-two','ZZ202 onward flight','Flight','20:00',60,'Second flight note')];
  data.sections.route[date]={stops:data.days[0].stops.map((s,index)=>({sourceId:s.id,sourceOrder:index+1,timing:{start:['11:30','13:40','20:00'][index],minutes:[45,295,60][index]}})),journey:[]};
  data.days[1].stops=[stop('flight-next','ZZ101 next date','Flight','09:00',60,'Next-date note')];data.sections.route[nextDate]={stops:[{sourceId:'flight-next',sourceOrder:1,timing:{start:'09:00',minutes:60}}],journey:[]};
  const passenger=(en,seat,bookingCode)=>({en,zh:en,seat,bookingCode,cabin:'Economy',ticket:'https://synthetic.invalid/'+seat});
  data.sections.bookings={flights:[{date:nextDate,number:'ZZ101',time:'09:00–10:00',route:'C → D',travellers:[]},{date,number:'ZZ101',time:'13:40–18:35',route:'A → B',travellers:[passenger('Alpha','12A','PARTYA'),passenger('Beta','14C','PARTYB'),passenger('Gamma','12B','PARTYA')]},{date,number:'ZZ202',time:'20:00–21:00',route:'B → C',travellers:[]},{date,number:'ZZ999',time:'08:00–09:00',route:'X → Y',travellers:[]}]};
  const before=JSON.stringify(data),h=await harness({lang,data});try{
   await h.feedReply();const timeline=h.d.querySelector('.day-timeline'),first=h.d.querySelector('[data-event-id="flight-one"]'),second=h.d.querySelector('[data-event-id="flight-two"]');
   assert.deepEqual([...timeline.querySelectorAll('[data-event-id]')].map(node=>node.dataset.eventId),['meal-before','flight-one','flight-two'],'Meal and flights retain prepared chronological order');
   assert.equal(h.d.querySelectorAll('.flight-card').length,1);assert.equal(first.querySelectorAll('.flight-party').length,2,'Split booking parties stay inside the original standard widget');assert.equal(first.querySelector('time').dateTime,'13:40');assert.equal(second.querySelector('time').dateTime,'20:00');
   assert.deepEqual([...first.querySelectorAll('[data-seat-flight]')].map(node=>[node.dataset.seatFlight,node.dataset.seatPassenger]),[['1','0'],['1','2'],['1','1']],'Seat actions retain original booking/passenger indices despite party grouping');
   assert.equal((h.d.getElementById('itinerary').textContent.match(/First flight note/g)??[]).length,1);assert.equal(h.d.querySelectorAll('.flight-summary').length,2,'One onward flight plus one unmatched top fallback');const fallback=[...h.d.querySelectorAll('.flight-summary')].find(card=>card.textContent.includes('ZZ999'));assert.ok(fallback.compareDocumentPosition(timeline)&h.w.Node.DOCUMENT_POSITION_FOLLOWING,'Unmatched flight retains its top fallback');assert.doesNotMatch(timeline.textContent,/ZZ999|Next-date note/);
   h.ev('show(1)');assert.equal(h.d.querySelectorAll('.flight-summary').length,1);assert.match(h.d.querySelector('[data-event-id="flight-next"]').textContent,/ZZ101/);assert.doesNotMatch(h.d.getElementById('itinerary').textContent,/First flight note|ZZ202|ZZ999/);
   assert.equal(JSON.stringify(data),before);assert.equal(h.draft(),null);assert.equal(h.requests.some(request=>request.options.method==='POST'),false);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  const h=await harness({lang,theme});try{
   await h.feedReply();const baseline=h.google().length,original=JSON.stringify(h.data);h.edit('stop-0-0','10:15',45);
   const previous=[...h.d.querySelectorAll('.journey-group')].find(n=>/Previous route|原路线/.test(n.textContent));assert.ok(previous);assert.match(previous.textContent,lang==='en'?/Walk/:/步行/);assert.match(previous.textContent,lang==='en'?/Use the garden side entrance/:/请使用花园侧门/);assert.doesNotMatch(previous.textContent,/10 min|10分钟|08:30/,'Previous route retains useful guidance without stale travel timings');assert.equal(previous.querySelector('a'),null,'Previous route does not expose stale map links');
   assert.equal(h.d.querySelector('.schedule-local-note'),null,'Local changes use their existing status control without a loose planning caption');
   assert.equal(h.google().length,baseline,'Pencil and local Save add no Google requests');assert.equal(h.d.querySelector('iframe'),null);
   assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:15');assert.equal(h.ev('scheduleEditRecord("stop-0-0").minutes'),45);
   assert.ok(h.draft()?.operations.some(o=>o.id==='stop-0-0'&&o.start==='10:15'&&o.minutes===45));
   assert.equal(JSON.stringify(h.data),original,'The confirmed input snapshot stays immutable');
   h.control('stop-0-0','skip').click();assert.equal(h.google().length,baseline);const skipped=h.control('stop-0-0','restore');assert.ok(skipped,'Skip immediately exposes Revert');assert.ok(skipped.closest('.schedule-skipped-card'),'Skipped card has its standard dotted style');
   skipped.click();assert.equal(h.google().length,baseline);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:15','Revert restores the last locally edited slot');assert.ok(h.draft().operations.some(o=>o.id==='stop-0-0'&&o.kind==='time'&&o.start==='10:15'&&o.minutes===45));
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
 // Compact local form: optional times, concrete route warnings, reachable actions and safe cancellation.
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  const h=await harness({lang,theme});try{
   await h.feedReply();const requests=h.google().length,trigger=h.control('stop-0-0','time');trigger.click();
   const dialog=h.d.querySelector('dialog[open]'),form=dialog.querySelector('form'),body=form.querySelector('.schedule-local-body'),actions=form.querySelector('.schedule-quick-actions'),time=form.querySelector('[type=time]'),other=form.querySelector('.schedule-time-disclosure'),warnings=form.querySelector('.schedule-travel-warnings');
   assert.ok(dialog.classList.contains('schedule-local-dialog'),'Compact layout is scoped away from sync/recovery dialogs');
   assert.equal(dialog.getAttribute('aria-labelledby'),form.querySelector('h3').id);assert.equal(h.d.activeElement,form.querySelector('h3'),'Opening does not focus a time field and summon the phone keyboard');
   assert.equal(body.contains(actions),false,'Save and Cancel sit outside the scrolling form body');assert.equal(actions.lastElementChild.type,'submit');
   assert.match(time.labels[0].nextElementSibling.textContent,lang==='en'?/Duration \(min\)/:/时长（分钟）/);
   assert.equal(other.open,false,'Extra time choices start collapsed');assert.equal(form.querySelector('.schedule-quick-status').textContent,'','Valid unchanged fields add no boilerplate status');assert.equal(warnings.hidden,true,'Unchanged schedule invents no changed-leg warning');
   time.value='15:00';time.dispatchEvent(new h.w.Event('input',{bubbles:true}));
   const expected=h.ev('(()=>{const c=scheduleOptionContext(),o=scheduleOptionsEngine.choices(tripData,c.metadata,"stop-0-0",60,scheduleDraftContext().base).dates[0],t=o.times;return [t.filter(v=>v<"15:00").at(-1),t.find(v=>v>"15:00")].filter(Boolean);})()');
   assert.deepEqual([...form.querySelectorAll('[data-schedule-suggested-time]')].map(n=>n.dataset.scheduleSuggestedTime),copy(expected),'Available times follow the typed time rather than the original visit');
   assert.equal(other.hidden,false);assert.equal(other.open,false);other.open=true;
   const next=form.querySelector('[data-schedule-suggested-time="'+expected.at(-1)+'"]');assert.ok(next.getAttribute('aria-label'));next.click();assert.equal(time.value,expected.at(-1));assert.equal(other.open,true,'Choosing a time preserves the open disclosure');
   assert.equal(warnings.hidden,false,'Changed unknown travel is still visible as a missing-data disclosure');assert.ok(warnings.querySelector('li').textContent.includes(' → '));assert.doesNotMatch(warnings.textContent,/stop-0-|day-start/,'Travel warnings identify places instead of internal IDs');
   assert.doesNotMatch(form.textContent,/Planning · travel and opening hours|规划时段 · 交通及开放时间/);
   h.w.visualViewport.height=350;h.w.visualViewport.offsetTop=80;h.w.visualViewport.dispatchEvent(new h.w.Event('resize'));
   assert.equal(dialog.style.getPropertyValue('--schedule-viewport-height'),'350px');assert.equal(dialog.style.getPropertyValue('--schedule-viewport-top'),'80px');
   h.ev('scheduleOptionContext().status="unavailable"');dialog.dispatchEvent(new h.w.Event('schedule-options-ready'));
   assert.equal(form.querySelector('[type=submit]').disabled,true);assert.equal(warnings.hidden,true);assert.equal(other.hidden,true);assert.match(form.querySelector('[role=status]').textContent,lang==='en'?/unavailable/:/暂时无法读取/);
   actions.querySelector('[type=button]').click();assert.equal(h.draft(),null,'Cancel stages nothing');assert.equal(h.d.activeElement,trigger,'Cancel restores the originating pencil');
   h.w.visualViewport.height=700;h.w.visualViewport.dispatchEvent(new h.w.Event('resize'));assert.equal(dialog.style.getPropertyValue('--schedule-viewport-height'),'350px','Closing removes viewport listeners');
   assert.equal(h.google().length,requests,'Opening, suggestions, validation and Cancel add no Google calls');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A checkout-date booking must not become another overnight card after the departure journey.
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  const data=publicFixture(),last=data.days.at(-1),date=last.date;last.lodging=null;
  data.sections.bookings={...data.sections.bookings,hotel:{name:'Example Hotel',nameZh:'示例酒店',dates:[data.days[0].date,date],address:'1 Example Road',addressZh:'示例路1号'}};
  data.sections.stays={...data.sections.stays,'Example Hotel':{bookingHotel:true,nameZh:'示例酒店',address:['1 Example Road','示例路1号']}};
  data.sections.route[date].journey=[{id:'departure',placement:'start',title:['Hotel check-out → airport','酒店退房 → 机场'],suggestedStart:'10:00',legs:[{from:['Example Hotel','示例酒店'],to:['Airport','机场'],mode:['Taxi','出租车'],duration:['30 min','30分钟'],map:'https://example.org/airport'}]}];
  const original=JSON.stringify(data),h=await harness({lang,theme,data});try{
   await h.feedReply();h.ev('show(trip.length-1)');const panel=h.d.getElementById('itinerary');
   assert.equal(panel.querySelector('.hotel-booking'),null,'Checkout metadata does not append a legacy standalone hotel card');assert.equal(panel.querySelector('.hotel-endpoint'),null,'No overnight stay is invented');
   const departure=panel.querySelector('.journey-group');
   assert.match(departure.querySelector('summary').textContent,lang==='en'?/Example Hotel.*Airport/:/示例酒店.*机场/,'Departure header identifies the prepared hotel and airport');
   assert.ok(departure.querySelector('a[href="https://example.org/airport"]'),'Actual checkout/airport journey retains its prepared map');
   assert.equal(JSON.stringify(data),original,'Booking dates and hotel source records remain unchanged');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Day choices replace the calendar and follow stop-specific city/departure windows.
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  const data=publicFixture(),date=data.days[0].date,route=data.sections.route[date];route.stops[0].timing={start:'09:30',minutes:45};route.journey.push({id:'morning-drive',placement:'before',sourceOrder:1,suggestedStart:'08:45',title:['Hotel to garden','酒店到花园'],legs:[]});
  for(const [id,start,minutes,type]of [['morning-breakfast','08:00',45,'Food'],['station-transfer','10:15',165,'Transit']]){data.days[0].stops.push({id,title:id,titleZh:id,type,typeZh:type});route.stops.push({sourceId:id,sourceOrder:data.days[0].stops.length,timing:{start,minutes},type});}
  const h=await harness({lang,theme,data});try{
   await h.feedReply();h.ev('scheduleOptionContext().metadata.stops.forEach(s=>{if(s.id==="stop-0-0")s.windows=s.windows.filter(w=>w.date==="'+date+'").map(w=>({...w,end:"12:45"}));if(["morning-breakfast","station-transfer"].includes(s.id)){s.canEdit=false;s.kind="fixed";}})');
   h.control('stop-0-0','time').click();const dialog=h.d.querySelector('dialog[open]');assert.equal(dialog.querySelector('[type="date"]'),null,'No calendar input');assert.deepEqual([...dialog.querySelectorAll('[data-schedule-date]')].map(b=>b.dataset.scheduleDate),[date],'No later-city or unprepared-day choices');assert.equal(dialog.querySelector('[data-schedule-suggested-time]'),null,'Breakfast, drive and train transfer leave no earlier or later gap');assert.equal(dialog.querySelector('[type="submit"]').disabled,false,'The current slot remains valid');
   const start=dialog.querySelector('[type="time"]');start.value='08:45';start.dispatchEvent(new h.w.Event('input',{bubbles:true}));assert.equal(dialog.querySelector('[type="submit"]').disabled,true,'Known inbound travel is preserved');dialog.querySelector('form').dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(h.draft(),null,'An impossible local choice is not staged');assert.equal(h.d.querySelector('iframe'),null);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Skip holds the effective slot in place; icon Revert restores only that stop.
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  let h=await harness({lang,theme});try{
   await h.feedReply();h.edit('stop-0-1','12:30',60);h.edit('stop-0-0','10:15',45);
   const order=()=>[...h.d.querySelectorAll('.timed-stop[data-event-id]')].map(n=>n.dataset.eventId),before=order(),other=copy(h.draft().operations.find(o=>o.id==='stop-0-1')),google=h.google().length;
   h.control('stop-0-0','skip').click();assert.deepEqual(order(),before,'Skip retains its neighbors and timeline position');
   let card=h.control('stop-0-0','restore').closest('.timed-stop');assert.equal(card.querySelector('time.rail-time').dateTime,'10:15');assert.match(card.querySelector('.stop-duration').textContent,/45/);assert.ok(card.querySelector('.schedule-skipped-card'));
   const revert=h.control('stop-0-0','restore');assert.ok(revert.querySelector('svg'),'Revert uses an icon');assert.equal(revert.textContent.trim(),'','No visible Revert word takes card space');assert.ok(revert.title&&revert.getAttribute('aria-label'));assert.equal(h.google().length,google,'Skip contacts no Google service');
   const storage=h.storage;h.close();h=await harness({lang,theme,storage});await h.feedReply();assert.deepEqual(order(),before,'Reload preserves the held gap');assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,'10:15');
   h.control('stop-0-0','restore').click();assert.deepEqual(order(),before);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:15');assert.equal(h.ev('scheduleEditRecord("stop-0-0").minutes'),45);assert.equal(h.control('stop-0-0','skip').closest('.schedule-card').classList.contains('schedule-skipped-card'),false,'Restored card returns to solid/full opacity style');assert.deepEqual(h.draft().operations.find(o=>o.id==='stop-0-1'),other,'Unrelated local changes survive');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A source-time skip/revert cancels itself; Undo and Discard retain other edits.
 {
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-1','12:30',60);const other=copy(h.draft().operations);h.control('stop-0-0','skip').click();h.control('stop-0-0','restore').click();assert.deepEqual(h.draft().operations,other);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'09:00');
   h.d.querySelector('[data-draft-undo]').click();assert.ok(h.control('stop-0-0','restore'),'Undo returns to the held gap');assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,'09:00');h.d.querySelector('[data-draft-discard]').click();assert.equal(h.draft().slots.length,0);assert.equal(h.draft().operations.length,0);assert.ok(h.control('stop-0-0','skip'));assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A local cross-day move keeps its destination slot through skip and restore.
 {
  const h=await harness();try{
   await h.feedReply();const date=h.data.days[1].date;h.edit('stop-0-0','10:30',45,date);h.ev('show(1)');const before=copy(h.ev('tripData.sections.route[trip[1].date].stops.map(s=>s.sourceId)'));h.control('stop-0-0','skip').click();assert.deepEqual(copy(h.ev('tripData.sections.route[trip[1].date].stops.map(s=>s.sourceId)')),before);assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,'10:30');h.control('stop-0-0','restore').click();assert.equal(h.ev('scheduleEditRecord("stop-0-0").date'),date);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:30');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Acknowledged skip retains the local gap without inventing another Sheet op.
 {
  let h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:15',45);h.control('stop-0-0','skip').click();const accepted=copy(h.data);accepted.days[0].stops[0].scheduleState={skipped:true};accepted.sections.route[accepted.days[0].date].stops[0].scheduleState={skipped:true};const sync=await h.startSync();assert.deepEqual(sync.request.operations,[{id:'stop-0-0',kind:'skip'}],'Held timing is presentation metadata, not an unsupported service payload');
   sync.send('saved',{attempt:sync.request.attempt,transaction:sync.request.attempt,publicRevision:digest(accepted),sourceRevision:'c'.repeat(64)});await tick();await h.feedReply(accepted);assert.equal(h.draft().operations.length,0);assert.equal(h.draft().confirmedSlots[0].start,'10:15');assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,'10:15');assert.equal(h.ev('Boolean(tripData.sections.route[trip[0].date].localDraft)'),false,'Acknowledged held card is not a pending edit');
   const storage=h.storage;h.close();h=await harness({storage,data:accepted});await h.feedReply();assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,'10:15');h.control('stop-0-0','restore').click();assert.deepEqual(h.draft().operations,[{id:'stop-0-0',kind:'restore',date:accepted.days[0].date,start:'10:15',minutes:45}]);assert.equal(h.draft().originals[0].skipped,true);h.d.querySelector('[data-draft-discard]').click();assert.ok(h.control('stop-0-0','restore'),'Discard retains the confirmed skipped gap');
   h.ev('document.activeElement?.blur();refreshTripFeed(true)');await h.feedReply(publicFixture());assert.equal(h.draft().slots.length,0,'A remote active restore clears stale local gap metadata');assert.equal(h.draft().confirmedSlots.length,0);assert.ok(h.control('stop-0-0','skip'));assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A newer remote skipped slot invalidates an older confirmed local gap.
 {
  const data=publicFixture(),id='stop-0-0',date=data.days[0].date;data.days[0].stops[0].scheduleState={skipped:true};data.sections.route[date].stops[0].scheduleState={skipped:true};
  const source={id,date,start:'09:00',minutes:30,skipped:true,unscheduled:false},slot={...source,start:'10:15',minutes:45,skipped:false};source.minutes=data.sections.route[date].stops[0].timing.minutes;
  const saved={v:1,trip:'example',endpoint:editorEndpoint,operations:[],originals:[],undo:[],slots:[slot],confirmedSlots:[slot],confirmedSlotSources:[source],attempt:null},storage=new Map([[storageKey,JSON.stringify(saved)]]),h=await harness({data,storage});try{
   const newer=copy(data);newer.sections.route[date].stops[0].timing.start='14:00';await h.feedReply(newer);assert.equal(h.draft().slots.length,0,'Newer remote skipped timing supersedes stale held metadata');assert.equal(h.draft().confirmedSlots.length,0);assert.equal(h.draft().confirmedSlotSources.length,0);assert.equal(h.control(id,'restore').closest('.timed-stop').querySelector('time'),null);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Old v1 drafts remain readable; malformed gap metadata stays recoverable.
 for(const malformed of [false,true]){
  let h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:15',45);const storage=h.storage,saved=copy(h.draft());delete saved.slots;delete saved.confirmedSlots;for(const item of saved.undo)delete item.slots;if(malformed)saved.slots=[{id:'stop-0-0'}];const raw=JSON.stringify(saved);storage.set(storageKey,raw);h.close();h=await harness({storage});assert.equal(h.ev('scheduleDraftContext().storage'),!malformed);assert.equal(storage.get(storageKey),raw,'Loading never overwrites an incompatible retained draft');if(!malformed)assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:15');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Legacy pending skips recover their effective pre-skip slot from existing history.
 for(const priorEdit of [false,true]){
  let h=await harness();try{
   await h.feedReply();if(priorEdit)h.edit('stop-0-0','10:15',45);h.control('stop-0-0','skip').click();h.edit('stop-0-1','12:30',60);const storage=h.storage,saved=copy(h.draft());delete saved.slots;delete saved.confirmedSlots;for(const item of saved.undo)delete item.slots;storage.set(storageKey,JSON.stringify(saved));h.close();h=await harness({storage});const expected=priorEdit?'10:15':'09:00';h.d.querySelector('[data-draft-undo]').click();assert.equal(h.draft().operations.some(op=>op.id==='stop-0-1'),false);assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,expected);h.control('stop-0-0','restore').click();assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),expected);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Skip alone cannot reorder other source cards, including untimed backups.
 {
  const data=publicFixture(),date=data.days[0].date;data.sections.route[date].stops.reverse();const h=await harness({data});try{
   await h.feedReply();const before=[...h.d.querySelectorAll('.timed-stop[data-event-id]')].map(n=>n.dataset.eventId);h.control('stop-0-0','skip').click();assert.deepEqual([...h.d.querySelectorAll('.timed-stop[data-event-id]')].map(n=>n.dataset.eventId),before,'Skip preserves source order even where it differs from clock order');h.control('stop-0-0','restore').click();assert.deepEqual([...h.d.querySelectorAll('.timed-stop[data-event-id]')].map(n=>n.dataset.eventId),before);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Cross-day drafts preserve stable IDs, content and source-order joins.
 {
  const h=await harness();try{
   await h.feedReply();const original=copy(h.data),origin=original.days[0],target=original.days[1],id='stop-0-0',oldOverlay=original.sections.route[origin.date].stops.find(s=>s.sourceId===id),google=h.google().length;
   h.edit(id,'10:30',45,target.date);const projected=copy(h.ev('tripData'));
   assert.equal(projected.days.flatMap(d=>d.stops).filter(s=>s.id===id).length,1,'A move retains exactly one visit');assert.equal(projected.days[0].stops.some(s=>s.id===id),false);assert.equal(projected.days[1].stops.some(s=>s.id===id),true);
   for(const day of projected.days)for(const stop of projected.sections.route[day.date].stops)assert.equal(day.stops[stop.sourceOrder-1]?.id,stop.sourceId,'Every overlay keeps its exact canonical source-order join');
   const moved=projected.sections.route[target.date].stops.find(s=>s.sourceId===id),content=value=>{const result=copy(value);for(const k of ['sourceOrder','timing','scheduleState'])delete result[k];return result;};
   assert.deepEqual(content(moved),content(oldOverlay),'Guide, photo and descriptive content travel intact');assert.deepEqual(projected.days[1].stops.find(s=>s.id===id),original.days[0].stops.find(s=>s.id===id),'Canonical source content remains unchanged');
   assert.deepEqual(moved.timing,{start:'10:30',minutes:45});h.ev('show(1)');assert.ok(h.control(id,'time'));assert.match(h.control(id,'time').closest('.schedule-card').textContent,/Fixed guide content/);assert.equal(h.google().length,google);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Unsupported destination layouts cannot persist an invisible cross-day move.
 for(const missing of ['route','stops']){
  const data=publicFixture(),target=data.days[1].date;if(missing==='route')delete data.sections.route[target];else delete data.sections.route[target].stops;
  const h=await harness({data});try{
   await h.feedReply();const before=JSON.stringify(h.ev('tripData'));h.control('stop-0-0','time').click();const dialog=h.d.querySelector('dialog[open]'),form=dialog.querySelector('form'),date=form.querySelector('[name="schedule-date"]');date.value=target;date.dispatchEvent(new h.w.Event('input',{bubbles:true}));form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));
   assert.equal(dialog.open,true,'A rejected move keeps the form available to correct');assert.equal(h.draft()?.operations.length??0,0,'A missing destination '+missing+' never becomes a durable draft');assert.equal(JSON.stringify(h.ev('tripData')),before,'A rejected move cannot vanish from the current day');assert.match(form.textContent,/not been saved|尚未保存/);assert.equal(h.d.querySelector('iframe'),null);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A retained cross-day draft survives a missing destination on reload or passive feed.
 for(const update of ['reload','passive'])for(const resolution of ['undo','discard']){
  let h=await harness();try{
   await h.feedReply();const data=copy(h.data),target=data.days[1].date;h.edit('stop-0-0','10:30',45,target);const saved=copy(h.draft()),storage=h.storage;delete data.sections.route[target].stops;
   if(update==='reload'){h.close();h=await harness({storage,data});await h.feedReply();}else{h.d.getElementById('reload-page').focus();h.ev('refreshTripFeed(true)');await h.feedReply(data);}
   assert.deepEqual(h.draft().operations,saved.operations,'Unavailable destination retains the durable move');assert.equal(h.ev('scheduleDraftContext().storage'),true,'A well-shaped unavailable draft is recoverable rather than corrupt');assert.match(h.d.getElementById('schedule-draft-status').textContent,/no longer available/);assert.equal(h.ev('tripData.days[0].stops.some(s=>s.id==="stop-0-0")'),true,'Defensive projection keeps the original stop visible');assert.ok(h.d.querySelector('[data-draft-undo]'));assert.ok(h.d.querySelector('[data-draft-discard]'));
   h.d.getElementById('reload-page').click();await tick();assert.equal(h.d.querySelector('iframe'),null,'An unavailable move cannot start a batch');assert.equal(h.draft().attempt,null);
   h.d.querySelector('[data-draft-'+resolution+']').click();assert.equal(h.draft().operations.length,0,'The retained draft can be resolved through '+resolution);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A delay previews the whole chain and saves it as one reversible device edit.
 for(const lang of ['en','zh-Hans'])for(const strategy of ['shift','shorten']){
  const data=publicFixture(),date=data.days[0].date,route=data.sections.route[date];route.journey=[];
  for(const [index,start,minutes]of [[0,'14:00',60],[1,'15:00',30],[2,'15:30',30]]){
   data.days[0].stops[index].type='Visit';data.days[0].stops[index].typeZh='游览';delete route.stops[index].meal;route.stops[index].timing={start,minutes};
  }
  let h=await harness({data,lang});try{
   await h.feedReply();const requests=h.google().length;h.control('stop-0-0','time').click();
   const dialog=h.d.querySelector('dialog[open]'),form=dialog.querySelector('form'),start=form.querySelector('[type=time]'),save=form.querySelector('[type=submit]');
   start.value='14:30';start.dispatchEvent(new h.w.Event('input',{bubbles:true}));
   assert.equal(save.disabled,true,'A conflicting time needs an explicit strategy');assert.equal(h.draft(),null,'Preview never mutates the device plan');
   assert.ok(form.querySelector('[data-schedule-strategy=shorten]'));assert.ok(form.querySelector('[data-schedule-strategy=shift]'));
   form.querySelector('[data-schedule-strategy='+strategy+']').click();assert.equal(save.disabled,false);
   const preview=form.querySelector('.schedule-change-preview');assert.equal(preview.children.length,strategy==='shift'?3:1);
   if(strategy==='shift'){assert.match(preview.textContent,lang==='en'?/03:00pm.*03:30pm/:/15:00.*15:30/);assert.match(preview.textContent,lang==='en'?/03:30pm.*04:00pm/:/15:30.*16:00/);}
   assert.equal(h.ev('scheduleEditRecord("stop-0-1").start'),'15:00','Neighbors stay unchanged until Save');
   form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(h.d.querySelector('dialog[open]'),null);
   assert.equal(h.draft().operations.length,strategy==='shift'?3:1);assert.equal(h.draft().undo.length,1,'The whole chain is one Undo step');assert.equal(h.google().length,requests,'Preview and local Save never call Google');assert.equal(h.d.querySelector('iframe'),null);
   assert.equal(h.ev('scheduleEditRecord("stop-0-0").minutes'),strategy==='shift'?60:30);assert.equal(h.ev('scheduleEditRecord("stop-0-1").start'),strategy==='shift'?'15:30':'15:00');assert.equal(h.ev('scheduleEditRecord("stop-0-2").start'),strategy==='shift'?'16:00':'15:30');
   const storage=h.storage;h.close();h=await harness({data,lang,storage});await h.feedReply();assert.equal(h.draft().operations.length,strategy==='shift'?3:1,'The chosen chain survives reload');
   h.d.querySelector('[data-draft-undo]').click();assert.equal(h.draft().operations.length,0);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'14:00');assert.equal(h.ev('scheduleEditRecord("stop-0-1").start'),'15:00');assert.equal(h.ev('scheduleEditRecord("stop-0-2").start'),'15:30');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A prepared day stays selectable when moving its neighbors is the only way to fit.
 {
  const data=publicFixture(),[first,second]=data.days.map(day=>day.date),id='stop-0-0';
  for(const day of data.days){const route=data.sections.route[day.date];route.journey=[];for(const [index,start]of ['14:00','14:30','15:00'].entries()){route.stops[index].timing={start,minutes:30};delete route.stops[index].meal;day.stops[index].type='Visit';}}
  data.sections.route[first].stops[0].timing={start:'14:00',minutes:60};
  data.days[1].stops.shift();data.sections.route[second].stops.shift();
  const h=await harness({data,optionRules:{[id]:{windows:[{date:first,start:'14:00',end:'16:00'},{date:second,start:'14:00',end:'16:00'}]}}});try{
   await h.feedReply();h.control(id,'time').click();const form=h.d.querySelector('dialog[open] form'),day=form.querySelector('[data-schedule-date="'+second+'"]');assert.ok(day,'A day needing shortening or a ripple remains visible');assert.equal(day.disabled,false);day.click();assert.ok(form.querySelector('[data-schedule-strategy=shorten]'));assert.ok(form.querySelector('[data-schedule-strategy=shift]'));assert.equal(h.draft(),null);form.querySelector('[data-schedule-strategy=shift]').click();form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(h.ev('scheduleEditRecord("'+id+'").date'),second);assert.equal(h.draft().undo.length,1);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A shorter-visit day remains discoverable after its known inbound travel allowance.
 for(const lang of ['en','zh-Hans']){
  const data=publicFixture(),[first,second]=data.days.map(day=>day.date),id='stop-0-0',origin=data.sections.route[first],destination=data.sections.route[second];
  origin.stops[0].timing={start:'15:15',minutes:120};origin.journey=[{id:'known-approach',placement:'before',sourceOrder:1,suggestedStart:'14:55',title:['Hotel to visit','酒店到景点'],legs:[]}];
  destination.journey=[];destination.stops[0].timing={start:'08:00',minutes:45};destination.stops[1].timing={start:'10:15',minutes:165};delete destination.stops[1].meal;data.days[1].stops[1].type='Transit';
  const h=await harness({lang,data,optionRules:{[id]:{minimumMinutes:45,windows:[{date:first,start:'14:00',end:'18:00'},{date:second,start:'08:45',end:'10:15'}]},'stop-1-0':{canEdit:false,kind:'fixed'},'stop-1-1':{canEdit:false,kind:'transfer'}}});try{
   await h.feedReply();const requests=h.google().length;h.control(id,'time').click();const form=h.d.querySelector('dialog[open] form'),day=form.querySelector('[data-schedule-date="'+second+'"]');assert.ok(day&&!day.disabled,'A shorter visit can reveal a day beyond its inbound travel buffer');day.click();
   assert.equal(form.querySelector('[type=number]').value,'120','Finding a day never silently shortens the visit');assert.equal(form.querySelector('[type=time]').value,'09:15','The candidate retains the known20m approach after breakfast');assert.equal(form.querySelector('[type=submit]').disabled,true);assert.equal(h.draft(),null);
   const shorter=form.querySelector('[data-schedule-strategy=shorten]');assert.ok(shorter);shorter.click();assert.equal(form.querySelector('[type=submit]').disabled,false);assert.equal(h.draft(),null,'Choosing a preview still needs Save');form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));
   assert.equal(h.ev('scheduleEditRecord("'+id+'").date'),second);assert.equal(h.ev('scheduleEditRecord("'+id+'").minutes'),60);assert.equal(h.ev('scheduleEditRecord("stop-1-1").start'),'10:15');assert.equal(h.draft().undo.length,1);assert.equal(h.google().length,requests);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A meal attached to a journey stays on its day when its anchor is skipped or moved.
 for(const action of ['skip','move']){
  const data=publicFixture(),date=data.days[0].date,meal={id:'anchored-lunch',kind:'lunch',title:['Anchored lunch','衔接午餐'],note:['Preserved meal detail','保留餐点说明'],timing:{start:'08:00',minutes:40},placement:'before'};
  data.sections.route[date].journey.push({id:'meal-route',placement:'before',sourceOrder:1,suggestedStart:'08:40',title:['Meal to garden','午餐到花园'],legs:[{from:['Lunch stop','午餐地点'],to:['Garden','花园'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://example.org/synthetic-route'}],meals:[copy(meal)]});
  const h=await harness({data});try{
   await h.feedReply();assert.equal(h.d.querySelectorAll('[data-schedule-stop="anchored-lunch"][data-schedule-intent="time"]').length,1);
   if(action==='skip')h.control('stop-0-0','skip').click();else h.edit('stop-0-0','10:30',45,data.days[1].date);
   const projected=copy(h.ev('tripData')),meals=Object.entries(projected.sections.route).flatMap(([day,route])=>(route.journey??[]).flatMap(g=>(g.meals??[]).filter(m=>m.id===meal.id).map(m=>({day,meal:m}))));
   assert.deepEqual(meals,[{day:date,meal}],'The journey meal is preserved exactly once on its original date');assert.equal(h.d.querySelectorAll('[data-schedule-stop="anchored-lunch"][data-schedule-intent="time"]').length,1,'The meal remains rendered once after changing its attraction anchor');h.ev('show(1)');assert.equal(h.d.querySelectorAll('[data-schedule-stop="anchored-lunch"]').length,0,'A moved attraction never carries a meal into the next day');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Retained optional alternatives use the same compact controls, even while skipped.
 for(const lang of ['en','zh-Hans'])for(const theme of ['light','dark']){
  const data=publicFixture(),date=data.days[0].date,id='stop-0-0';
  for(const stop of [data.days[0].stops[0],data.sections.route[date].stops[0]])Object.assign(stop,{type:['Optional alternative','备选方案'],optional:true,scheduleState:{skipped:true}});
  const original=JSON.stringify(data),h=await harness({lang,theme,data});try{
   await h.feedReply();const google=h.google().length,card=h.control(id,'restore').closest('.timed-stop'),shell=card.querySelector('.attraction-style');
   assert.ok(shell,'Optional alternatives retain the shared attraction layout');
   assert.deepEqual([...shell.querySelectorAll('.schedule-stop-tools>button')].map(button=>button.dataset.scheduleIntent??'expand'),['restore','time','expand'],'Restore, edit and disclosure keep the normal traffic-control ordering');
   const expand=shell.querySelector('[data-attraction-expand]'),details=shell.querySelector('details.timed-stop-card');
   assert.ok(expand);assert.equal(details.open,false);expand.click();assert.equal(details.open,true);assert.equal(expand.getAttribute('aria-expanded'),'true');assert.equal(h.draft(),null,'Expansion does not change the itinerary');
   h.control(id,'restore').click();assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'','Source-skipped alternatives restore untimed without fabricating a free slot');
   h.edit(id,'11:30',25);assert.deepEqual(h.draft().operations,[{id,kind:'restore',date,start:'11:30',minutes:25}]);
   assert.equal(h.google().length,google,'Restore and edit remain device-local until explicit Refresh');assert.equal(JSON.stringify(data),original,'Source records and skipped history are preserved');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Bottom navigation uses the same day renderer and retains pending drafts.
 for(const lang of ['en','zh-Hans']){
  const h=await harness({lang});try{
   await h.feedReply();h.edit('stop-0-0','10:15',45);const draft=copy(h.draft()),google=h.google().length;
   let nav=h.d.querySelector('.day-pagination');assert.equal(nav,h.d.getElementById('itinerary').lastElementChild,'Pagination follows all day content');assert.equal(nav.querySelector('button').disabled,true);assert.match(nav.lastElementChild.textContent,lang==='en'?/Day 2/:/第2天/);
   assert.ok(nav.lastElementChild.textContent.includes(new Intl.DateTimeFormat(lang==='en'?'en-GB':'zh-CN',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(h.data.days[1].date+'T12:00:00Z'))));
   nav.lastElementChild.click();assert.equal(h.ev('selectedDay'),1);nav=h.d.querySelector('.day-pagination');assert.equal(nav.lastElementChild.disabled,true);assert.match(nav.firstElementChild.getAttribute('aria-label'),lang==='en'?/Previous day/:/前一天/);nav.firstElementChild.click();assert.equal(h.ev('selectedDay'),0);assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'10:15');assert.deepEqual(h.draft(),draft);assert.equal(h.google().length,google);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Editing a retained skipped visit coalesces through untimed Revert into one restore.
 {
  const data=publicFixture();data.days[0].stops[0].scheduleState={skipped:true};data.sections.route[data.days[0].date].stops[0].scheduleState={skipped:true};
  const h=await harness({data});try{
   await h.feedReply();h.control('stop-0-0','restore').click();assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'');h.edit('stop-0-0','11:30',25);
   assert.deepEqual(h.draft().operations,[{id:'stop-0-0',kind:'restore',date:data.days[0].date,start:'11:30',minutes:25}]);assert.equal(h.draft().originals.length,1);assert.equal(h.draft().originals[0].skipped,true);assert.equal(h.draft().originals[0].start,'09:00','The original reference time remains available for source conflict checks');assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'11:30');h.control('stop-0-0','skip').click();assert.equal(h.control('stop-0-0','restore').closest('.timed-stop').querySelector('time').dateTime,'11:30');h.control('stop-0-0','restore').click();assert.equal(h.ev('scheduleEditRecord("stop-0-0").start'),'11:30');assert.equal(h.draft().operations[0].kind,'restore');
  }finally{h.close();}
 }
 // A failed durable save must not look like a completed local edit.
 {
  const h=await harness();try{
   await h.feedReply();h.failStorage();h.control('stop-0-0','time').click();const dialog=h.d.querySelector('dialog[open]'),form=dialog.querySelector('form');
   const time=form.querySelector('[type="time"]');time.value='10:15';time.dispatchEvent(new h.w.Event('input',{bubbles:true}));form.dispatchEvent(new h.w.Event('submit',{bubbles:true,cancelable:true}));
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
 // An active attempt stays visibly locked through language and view changes.
 {
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);const before=copy(h.draft().operations),sync=await h.startSync();
   const locked=()=>{const buttons=[...h.d.querySelectorAll('#itinerary [data-schedule-stop]')];assert.ok(buttons.length);assert.ok(buttons.every(b=>b.disabled),'Every rendered edit control remains disabled during the attempt');};locked();
   h.d.getElementById('language').click();assert.equal(h.d.documentElement.lang,'zh-Hans');locked();assert.match(h.d.getElementById('schedule-draft-status').textContent,/同步/);
   h.d.querySelector('.bottom-nav [data-view="overview"]').click();assert.match(h.d.getElementById('schedule-draft-status').textContent,/同步/);h.d.querySelector('.bottom-nav [data-view="day"]').click();locked();h.ev('show(1)');locked();
   h.d.getElementById('language').click();assert.equal(h.d.documentElement.lang,'en');locked();assert.match(h.d.getElementById('schedule-draft-status').textContent,/Syncing/);assert.deepEqual(h.draft().operations,before);assert.equal(sync.commands.filter(c=>c.value.type==='sync-schedule-batch').length,1);
   sync.send('recovery',{attempt:sync.request.attempt});await tick();const details=h.d.querySelector('[data-draft-recovery]');assert.ok(details);details.click();const dialog=h.d.getElementById('schedule-sync-dialog');assert.equal(dialog.open,true);assert.equal(dialog.querySelector('iframe'),sync.frame,'Recovery uses the exact same iframe and outbox');assert.equal(sync.frame.hidden,false);details.click();assert.equal(h.d.querySelectorAll('#schedule-sync-dialog').length,1);dialog.querySelector('button').click();assert.equal(h.d.getElementById('schedule-sync-dialog'),dialog);assert.equal(dialog.open,false);assert.equal(sync.frame.parentElement,dialog);assert.equal(h.ev('scheduleDraftContext().bridge.source===scheduleDraftContext().bridge.frame.contentWindow'),true,'Opening and closing Details preserves the authenticated iframe context');assert.deepEqual(h.draft().operations,before);locked();assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // Proven no-commit cancellation unlocks the retained draft for a distinct next batch.
 {
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);const before=copy(h.draft()),sync=await h.startSync();
   sync.send('recovery',{attempt:sync.request.attempt});await tick();h.d.querySelector('[data-draft-recovery]').click();const dialog=h.d.getElementById('schedule-sync-dialog');assert.equal(dialog.querySelector('iframe'),sync.frame);
   sync.send('cancelled',{attempt:'wrong-attempt',cancelStatus:'aborted'});await tick();assert.equal(h.draft().attempt.id,sync.request.attempt,'Cancellation for another attempt is ignored');assert.equal(sync.frame.isConnected,true);assert.equal(h.control('stop-0-0','time').disabled,true);
   sync.send('cancelled',{attempt:sync.request.attempt});await tick();assert.equal(h.draft().attempt.id,sync.request.attempt,'An unproven cancellation cannot unlock a possibly committed attempt');
   sync.send('cancelled',{attempt:sync.request.attempt,cancelStatus:'aborted'});await tick();assert.equal(h.draft().attempt,null);assert.deepEqual(h.draft().operations,before.operations,'Cancellation retains the saved local edits');assert.deepEqual(h.draft().originals,before.originals);assert.deepEqual(h.draft().undo,before.undo);assert.equal(sync.frame.isConnected,false);assert.equal(h.control('stop-0-0','time').disabled,false,'Proven cancellation unlocks editing');
   if(dialog.isConnected)dialog.querySelector('button').click();h.edit('stop-0-0','11:15',30);const next=await h.startSync();assert.notEqual(next.request.attempt,sync.request.attempt,'The revised batch gets a fresh durable UUID');assert.notDeepEqual(next.request.operations,sync.request.operations);assert.deepEqual(next.request.operations,[{id:'stop-0-0',kind:'time',date:h.data.days[0].date,start:'11:15',minutes:30}]);assert.deepEqual(next.request.originals,sync.request.originals,'The revised batch still checks the original confirmed source');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A passive verified feed can precede ACK; the next conditional GET may be unchanged.
 for(const touchedMatches of [true,false]){
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);const intended=copy(h.ev('tripData')),sync=await h.startSync(),passive=copy(intended);if(!touchedMatches)passive.sections.route[passive.days[0].date].stops.find(s=>s.sourceId==='stop-0-0').timing.start='10:30';
   h.ev('refreshTripFeed(true)');await h.feedReply(passive);assert.equal(h.draft().operations.length,1,'A feed observed before ACK cannot clear the attempt');
   sync.send('recovery',{attempt:sync.request.attempt});await tick();h.d.querySelector('[data-draft-recovery]').click();const dialog=h.d.getElementById('schedule-sync-dialog');assert.equal(dialog.open,true);
   sync.send('saved',{attempt:sync.request.attempt,transaction:sync.request.attempt,publicRevision:digest(intended),sourceRevision:'e'.repeat(64)});await tick();await h.unchangedReply();
   assert.equal(h.draft().operations.length,1,'An open recovery dialog defers feed application without losing local edits');assert.equal(h.ev('Boolean(tripFeedContext().state.pending)'),true);dialog.querySelector('button').click();for(let i=0;i<5;i++)await tick();
   assert.equal(h.ev('Boolean(tripFeedContext().state.pending)'),false,'Closing the dialog applies the pending unchanged reply');assert.equal(h.draft()?.operations.length??0,touchedMatches?0:1,touchedMatches?'The verified pre-ACK base confirms the unchanged response and clears the intended batch':'An unchanged response with differing touched states cannot clear the draft');assert.equal(h.ev('scheduleDraftContext().attempt===null'),touchedMatches);assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A later unrelated server update cannot strand an already acknowledged sync.
 for(const touchedChanged of [false,true]){
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);const accepted=copy(h.ev('tripData')),sync=await h.startSync();
   sync.send('saved',{attempt:sync.request.attempt,transaction:sync.request.attempt,publicRevision:digest(accepted),sourceRevision:'d'.repeat(64)});await tick();
   const newer=copy(accepted);newer.sections.overview.places=['A newer unrelated fact','较新的无关资料'];if(touchedChanged)newer.sections.route[newer.days[0].date].stops.find(s=>s.sourceId==='stop-0-0').timing.start='10:30';assert.notEqual(digest(newer),digest(accepted));
   await h.feedReply(newer);await tick();assert.equal(h.draft()?.operations.length??0,touchedChanged?1:0,touchedChanged?'A newer conflicting touched state keeps the draft recoverable':'A newer validated feed with all intended touched states clears the acknowledged batch');assert.equal(h.ev('tripData.sections.overview.places[0]'),'A newer unrelated fact','Newer unrelated content is retained');assert.deepEqual(h.errors,[]);
  }finally{h.close();}
 }
 // A changed touched source must leave a visible, recoverable local draft.
 {
  const h=await harness();try{
   await h.feedReply();h.edit('stop-0-0','10:00',45);const before=copy(h.draft().operations),sync=await h.startSync();
   sync.send('conflict',{attempt:sync.request.attempt,error:'source_changed'});await tick();assert.deepEqual(h.draft().operations,before);assert.equal(sync.commands.filter(c=>c.value.type==='sync-schedule-batch').length,1,'A conflict never silently retries or overwrites newer source');assert.match(h.d.body.textContent,/conflict|changed|冲突|更改|变化/i,'The sync conflict is visible');
  }finally{h.close();}
 }
 console.log('Local itinerary drafts passed: immediate native edits, in-place skip gaps and icon timed Revert, durable collapsed drafts and reload, passive-feed merge, storage failure, explicit batch Refresh, frozen in-flight edits, cross-day joins/content, anchored journey meals, skipped restore coalescing, same-attempt recovery across reload, newer-feed acknowledgement, unchanged-response verification, unavailable-destination recovery, language/view locking, same-context recovery details, cancellation/re-edit and conflict retention. Both languages/themes; DOM only.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
