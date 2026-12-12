// Actual rendered template and bundled clients in synthetic DOMs. No live writes.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {JSDOM,VirtualConsole}=require('../itinerary-editor/node_modules/jsdom'),{renderPages,importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{extractManagedContent}=require('../scripts/managed-content.cjs');
const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),copy=v=>JSON.parse(JSON.stringify(v)),trip='example',feed='https://script.google.com/macros/s/synthetic-public-feed-000001/exec';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v,digest=v=>crypto.createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const tick=()=>new Promise(r=>setTimeout(r,0));
// A browser response.json() creates objects in its own realm. Node Response
// otherwise returns host objects, correctly rejected by the plain-JSON engine.
function browserReply(w,value){const response=Response.json(value);response.json=async()=>w.JSON.parse(JSON.stringify(value));return response;}
async function until(check){const end=Date.now()+5000;while(!check()){assert(Date.now()<end,'Timed out mount');await tick();}}
function source({feedEnabled=false}={}){
 const model=projectExport({trips:{example:importTrip(require('./fixtures/schedule.cjs').fixture(),'example')}}).trips.example;
 model.sections.arrival={};model.sections.overview.scheduleEditor={endpoint:'https://script.google.com/macros/s/synthetic-family-editor-0001/exec',supportedDates:model.days.map(d=>d.date)};
 if(feedEnabled)model.sections.overview.dataFeed={endpoint:feed};else delete model.sections.overview.dataFeed;
 for(const day of model.days)for(const [i,stop]of model.sections.route[day.date].stops.entries())stop.sourceId=day.stops[i].id;
 model.sections.route[model.days[0].date].stops[0].guide={about:['Old Sheet museum fact','手写博物馆知识']};return model;
}
function packet(model,{revision=2,generatedTranslations=[]}={}){const prepared=extractManagedContent(model,{trip,generatedTranslations});return {ok:true,v:1,trip,mode:'active',revision,version:'12345678-1234-4234-8234-123456789abc',source:{revision:revision-1,digest:prepared.bundle.sourceDigest},managed:{revision:revision-1,digest:prepared.bundle.manifestDigest},stored:{checksum:'a'.repeat(64),runtimeChecksum:digest(model)},bundle:prepared.bundle};}
function runtimePacket(model,revision=3){return {ok:true,v:1,trip,mode:'active',authority:'d1',revision,version:'12345678-1234-4234-8234-123456789abc',stored:{checksum:'a'.repeat(64),runtimeChecksum:digest(model)},runtime:model,source:{revision:1,version:'23456789-1234-4234-8234-123456789abc',publicDigest:'b'.repeat(64)},provenance:{feedRevision:'c'.repeat(64),checkedAt:'2026-12-10T14:00:00.000Z',changedAt:'2026-12-10T13:00:00.000Z'}};}
function newer(model){const value=copy(model);value.sections.route[value.days[0].date].stops[0].guide.about=['Verified D1 museum fact','D1博物馆知识'];return value;}
function open({mode='active',raw=source(),held=false,content,contentStatus=200,language='en',registry=null,quizCatalogInactive=false}={}){
 let discoveryMode=mode,releaseDiscovery,payload=content||(mode==='runtime'?runtimePacket(newer(raw)):packet(newer(raw))),status=contentStatus,holdContent=null,registryState=registry;
 let fullDirectoryClones=0;
 const calls=[],requests=[],errors=[],console=new VirtualConsole();console.on('jsdomError',error=>{if(error.type==='unhandled exception')errors.push(error.message);});
 const data={updated:new Date().toISOString(),registry:[{key:trip,code:'EX',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Singapore',href:'/example/'}],pastTrips:[],trips:{example:raw}},html=[...renderPages(data,template).values()][0];
 const discovery=()=>{if(discoveryMode==='error')throw Error('Offline discovery');if(discoveryMode==='inactive')return new Response('',{status:404});return Response.json({v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false},capabilities:{registry:Boolean(registryState),content:discoveryMode!=='runtime',preferences:false,rates:false,weather:false,...(discoveryMode==='runtime'?{runtime:true}:{})}});};
 const dom=new JSDOM(html,{url:'https://synthetic.invalid/example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
  w.structuredClone=value=>{if(value?.registry&&value?.trips)fullDirectoryClones++;return structuredClone(value);};w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Uint8Array=Uint8Array;w.AbortController=AbortController;w.AbortSignal=AbortSignal;Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.setInterval=()=>1;w.scrollTo=()=>{};w.localStorage.setItem('travel-language',language);
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.fetch=async(url,options={})=>{const u=new URL(url,'https://synthetic.invalid');calls.push(u.href);
   if(u.pathname==='/api/sync/config'){if(held){held=false;await new Promise(resolve=>releaseDiscovery=resolve);}return discovery();}
   if(u.pathname==='/api/trips/example/quiz-catalog'&&quizCatalogInactive)return Response.json({v:1,ok:false,error:'quiz_catalog_inactive'},{status:404});
   if(u.pathname==='/api/registry'&&registryState){registryState.beforeDiscovery?.();return Response.json({v:1,ok:true,revision:registryState.revision,trips:[{key:trip,code:'EX',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Singapore',start:raw.days[0].date,end:raw.days.at(-1).date,filename:'',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'}]});}
   if(u.pathname==='/api/trips/example/roster'&&registryState)return Response.json({v:1,ok:true,trip,mode:'active',revision:registryState.rosterRevision??registryState.revision,participants:registryState.participants,images:registryState.images??{}});
   if(u.pathname==='/api/trips/example/content'||u.pathname==='/api/trips/example/runtime'){assert.equal(u.origin,'https://synthetic.invalid');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');if(holdContent){const wait=holdContent;holdContent=null;return wait;}return Response.json(payload,{status});}
   if(u.href.startsWith(feed))return new Promise(resolve=>requests.push({url:u.href,resolve}));
   throw Error('Unrelated provider is off');
  };
 }}),w=dom.window,d=w.document,ev=code=>w.eval(code);
 return {dom,w,d,ev,raw,calls,requests,errors,get fullDirectoryClones(){return fullDirectoryClones;},ready:()=>ev('managedContentReady()'),get registry(){return registryState;},set registry(v){registryState=v;},get content(){return payload;},set content(v){payload=v;},set status(v){status=v;},set mode(v){discoveryMode=v;},release(){releaseDiscovery();},hold(){let release;holdContent=new Promise(resolve=>release=resolve);return release;},async replyFeed(value){await until(()=>requests.length);const pending=requests.shift(),now=new Date().toISOString();pending.resolve(browserReply(w,{v:1,ok:true,contract:1,trip,revision:digest(value),checkedAt:now,changedAt:now,data:value}));await ev('tripFeedContext().state.finished');},async close(){await ev('managedContentBootJob');await tick();await tick();w.eval('expenseController?.destroy();');w.close();}};
}
const firstGuide=expr=>expr+'.sections.route['+expr+'.days[0].date].stops[0].guide.about[0]';

test('cold Registry verification overlaps held runtime and the latest mount composes native data once',async()=>{
 const raw=nativePeople(source()),native=newer(raw);native.days[0].title=['Verified native day','原生日期'];
 const f=open({mode:'runtime',raw,content:runtimePacket(native),registry:currentRoster(),held:true});
 const releaseRuntime=f.hold();let released=false;
 try{
  f.release();
  await until(()=>f.calls.filter(url=>new URL(url).pathname==='/api/registry').length===2);
  assert.equal(f.ready(),false,'do not display the embedded model before native verification');
  const latest=f.ev('mountManagedContent(scheduleDraftContext().base,activeTrip.key)');
  await tick();releaseRuntime(Response.json(f.content));released=true;
  await latest;await until(f.ready);await tick();
  assert.equal(f.ev('tripData.days[0].title[0]'),'Verified native day');
  assert.equal(f.ev('profileParticipants()[0].name[0]'),'Current Bea');
  assert.equal(f.calls.filter(url=>new URL(url).pathname==='/api/registry').length,2);
  assert.equal(f.calls.filter(url=>new URL(url).pathname==='/api/trips/example/runtime').length,1);
  assert.deepEqual(f.errors,[]);
 }finally{if(!released)releaseRuntime(Response.json(f.content));await f.close();}
});

test('startup freezes the parsed dataset without a second whole-directory clone',async()=>{
 const f=open({held:true});
 try{
  assert.equal(f.fullDirectoryClones,0,'Freshly parsed embedded JSON needs no duplicate whole-directory allocation');
  assert.equal(f.ev('managedContentEmbedded.trips.example===scheduleDraftContext().base'),true);
  assert.equal(f.ev('Object.isFrozen(scheduleDraftContext().base.sections.route)'),true);
  const before=JSON.stringify(f.raw);
  f.release();await until(f.ready);await f.ev('managedContentBootJob');
  assert.equal(JSON.stringify(f.raw),before,'Source fixture and immutable raw base survive display overlays');
  assert.equal(f.ev('managedContentEmbedded.trips.example.days[0].titleZh'),f.raw.days[0].titleZh);
  assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

test('native startup verifies once without a forced second mount, while finance still starts',async()=>{
 for(const language of ['en','zh-Hans']){
  const f=open({mode:'runtime',raw:nativePeople(source({feedEnabled:true})),registry:currentRoster(),quizCatalogInactive:true,language});
  try{
   await until(f.ready);await f.ev('managedContentBootJob');await tick();await tick();
   const count=path=>f.calls.filter(url=>new URL(url).pathname===path).length;
   assert.equal(count('/api/sync/config'),1,'reuse the discovery already verified at startup');
   assert.equal(count('/api/trips/example/runtime'),1,'do not download the native trip twice');
   assert.equal(count('/api/registry'),2,'one complete Registry verification, including final fence');
   assert.equal(count('/api/trips/example/roster'),1);
   assert.equal(count('/api/trips/example/quiz-catalog'),1);
   assert.equal(count('/api/trips/example/finance'),1,'ancillary bootstrap remains active');
   assert(!f.calls.some(url=>new URL(url).hostname.endsWith('google.com')));
   assert.deepEqual(f.errors,[]);
  }finally{await f.close();}
 }
});

test('focus and visibility share one complete native refresh without replacing unchanged controls',async()=>{
 const f=open({mode:'runtime',raw:nativePeople(source()),registry:currentRoster()});
 let release;
 try{
  await until(f.ready);await f.ev('managedContentBootJob');await tick();await tick();
  const count=()=>f.calls.filter(url=>new URL(url).pathname==='/api/trips/example/runtime').length;
  const before=count(),model=f.ev('tripData');f.ev('about()');
  const children=[...f.d.getElementById('itinerary').children];release=f.hold();
  const first=f.ev('refreshSharedData()');await until(()=>count()===before+1);
  f.w.dispatchEvent(new f.w.Event('focus'));f.d.dispatchEvent(new f.w.Event('visibilitychange'));
  assert.equal(f.ev('refreshSharedData()'),first,'Lifecycle events join the outstanding native/Registry cycle');
  release(Response.json(f.content));release=null;await first;await tick();
  assert.equal(count(),before+1,'Only one native download for overlapping events');
  assert.equal(f.ev('tripData'),model);assert.deepEqual([...f.d.getElementById('itinerary').children],children);
  assert.deepEqual(f.errors,[]);
 }finally{if(release)release(Response.json(f.content));await f.close();}
});

test('background native refresh still fetches a changed runtime after the quiet bootstrap',async()=>{
 const f=open({mode:'runtime',raw:nativePeople(source()),registry:currentRoster()});
 try{
  await until(f.ready);await f.ev('managedContentBootJob');await tick();await tick();
  const next=newer(f.raw);next.sections.route[next.days[0].date].stops[0].guide.about[0]='External native update';
  f.content={...runtimePacket(next,4),version:'34567890-1234-4234-8234-123456789abc'};
  f.ev('refreshSharedData(true)');
  await until(()=>f.ev(firstGuide('tripData'))==='External native update');
  assert.equal(f.calls.filter(url=>new URL(url).pathname==='/api/trips/example/runtime').length,2);
  assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

test('native failed refresh warns once, preserves the view and recovers quietly on the same verified identity',async()=>{
 for(const language of ['en','zh-Hans']){
  const f=open({mode:'runtime',raw:nativePeople(source()),registry:currentRoster(),language});
  try{
   await until(f.ready);await f.ev('managedContentBootJob');await tick();await tick();f.ev('about()');
   const status=f.d.getElementById('trip-feed-status'),panel=f.d.getElementById('itinerary'),model=f.ev('tripData'),children=[...panel.children];
   assert(status);assert.equal(status.textContent,'');
   const mutations=[],observer=new f.w.MutationObserver(rows=>mutations.push(...rows));observer.observe(status,{childList:true,characterData:true,subtree:true});
   f.status=503;
   const refresh=()=>f.ev('mountManagedContent(scheduleDraftContext().base,activeTrip.key,{force:true})');
   await refresh();await tick();
   assert.match(status.textContent,language==='en'?/refresh unavailable; showing last verified plan/:/刷新暂不可用，显示上次验证的行程/);
   assert.equal(f.ready(),true);assert.equal(f.ev('tripData'),model);assert.deepEqual([...panel.children],children);assert.equal(mutations.length,1);
   await refresh();await tick();assert.equal(mutations.length,1,'unchanged failures do not repeat a status announcement');assert.deepEqual([...panel.children],children);
   f.status=200;await refresh();await tick();
   assert.equal(status.textContent,'');assert.equal(mutations.length,2,'same-identity success clears the warning once');assert.equal(f.ev('tripData'),model);assert.deepEqual([...panel.children],children);
   await refresh();await tick();assert.equal(mutations.length,2,'unchanged success does not rewrite the status node');
   observer.disconnect();assert.deepEqual(f.errors,[]);
  }finally{await f.close();}
 }
});

test('native pending refresh uses the existing status until safe adoption and clears it afterwards',async()=>{
 for(const language of ['en','zh-Hans']){
  const f=open({mode:'runtime',raw:nativePeople(source()),registry:currentRoster(),language});
  try{
   await until(f.ready);await f.ev('managedContentBootJob');await tick();f.ev('about()');
   const control=f.d.querySelector('#itinerary button');assert(control);control.focus();
   const next=newer(f.raw);next.sections.route[next.days[0].date].stops[0].guide.about[0]='New native content held for interaction';
   f.content={...runtimePacket(next,4),version:'34567890-1234-4234-8234-123456789abc'};
   await f.ev('mountManagedContent(scheduleDraftContext().base,activeTrip.key,{force:true})');
   assert(control.isConnected);assert.match(f.d.getElementById('trip-feed-status').textContent,language==='en'?/update ready/:/更新已就绪/);
   assert.notEqual(f.ev(firstGuide('tripData')),'New native content held for interaction');
   control.blur();await tick();assert.equal(f.ev(firstGuide('tripData')),'New native content held for interaction');
   assert.equal(f.d.getElementById('trip-feed-status').textContent,'');assert.deepEqual(f.errors,[]);
  }finally{await f.close();}
 }
});

test('native initial failure never claims a last verified plan, and a late other-trip failure cannot change current status',async()=>{
 for(const language of ['en','zh-Hans']){
  const f=open({mode:'runtime',contentStatus:503,language});
  try{
   await f.ev('managedContentBootJob');assert.equal(f.ready(),false);
   assert.match(f.d.getElementById('itinerary').textContent,language==='en'?/Trip content unavailable/:/行程内容暂不可用/);
   assert.equal(f.ev('feedStatus()'),'');
   f.status=200;await f.ev('mountManagedContent(scheduleDraftContext().base,activeTrip.key,{force:true})');assert.equal(f.ready(),true);f.ev('about()');
   const release=f.hold(),late=f.ev('mountManagedContent(scheduleDraftContext().base,activeTrip.key,{force:true})');
   await until(()=>f.calls.filter(u=>u.endsWith('/runtime')).length>=3);
   const node=f.d.getElementById('trip-feed-status');node.textContent='Current other-trip status';
   f.ev('activeTrip={...activeTrip,key:"other"};');release(new Response('',{status:503}));await late;
   assert.equal(node.textContent,'Current other-trip status');assert.equal(f.ev('managedContentState("other").error'),false);assert.deepEqual(f.errors,[]);
  }finally{await f.close();}
 }
});

test('focus during cold discovery never starts an archived Google read for a native trip',async()=>{
 const f=open({mode:'runtime',raw:nativePeople(source({feedEnabled:true})),registry:currentRoster(),held:true});
 let released=false;
 try{
  const refresh=f.ev('refreshSharedData()');await tick();
  assert.equal(f.requests.length,0,'wait for authority discovery before selecting a Sheet feed');
  f.release();released=true;await refresh;await until(f.ready);await f.ev('managedContentBootJob');await tick();
  assert.equal(f.requests.length,0);assert(!f.calls.some(url=>new URL(url).hostname.endsWith('google.com')));
  assert.deepEqual(f.errors,[]);
 }finally{if(!released)f.release();await f.close();}
});

test('failed discovery cannot start a legacy feed, and a later successful refresh recovers',async()=>{
 const f=open({mode:'error',raw:source({feedEnabled:true})});
 try{
  await f.ev('managedContentBootJob');await f.ev('refreshSharedData(true)');await tick();
  assert.equal(f.requests.length,0);assert.equal(f.ready(),false);
  assert(!f.calls.some(url=>new URL(url).hostname.endsWith('google.com')));
  f.mode='runtime';f.content=runtimePacket(newer(f.raw));
  await f.ev('refreshSharedData(true)');await until(f.ready);
  assert.equal(f.ev('managedContentDisplay.entry.fullRuntime'),true);
  assert.equal(f.requests.length,0);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

test('quiet bootstrap retains the initial Sheet refresh for a verified legacy itinerary',async()=>{
 for(const language of ['en','zh-Hans']){
  const f=open({mode:'inactive',raw:source({feedEnabled:true}),language});
  try{
   await until(f.ready);await until(()=>f.requests.length===1);
   assert.equal(f.calls.filter(url=>new URL(url).hostname==='script.google.com').length,1);
   await f.replyFeed(f.raw);
   assert.equal(f.ev('tripFeedContext().state.status'),'ready');
   assert.equal(f.ev('managedContentDisplay.entry.authority'),'legacy');
   assert.deepEqual(f.errors,[]);
  }finally{await f.close();}
 }
});

test('actual bundle gates cold init on discovery, hides legacy fallback and composes D1 while Google is off',async()=>{
 const f=open({held:true});try{
  assert.equal(f.d.getElementById('itinerary-fallback').hidden,true);assert.match(f.d.getElementById('itinerary').textContent,/Loading trip content/);assert.equal(f.calls.filter(u=>u.endsWith('/content')).length,0);f.d.getElementById('language').click();assert.equal(f.d.getElementById('today').hidden,true);
  f.release();await until(f.ready);assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert.equal(f.ev(firstGuide('scheduleDraftContext().base')),'Old Sheet museum fact');assert.equal(f.ev('Object.isFrozen(managedContentEmbedded.trips.example)'),true);assert.equal(f.ev('typeof EmilieManagedContent.overlayManagedContent'),'function');assert.equal(f.ev('typeof createManagedContent'),'function');assert(!f.calls.some(url=>new URL(url).hostname.endsWith('google.com')));assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('known inactive keeps legacy content only after async discovery, in both languages',async()=>{
 for(const language of ['en','zh-Hans']){const f=open({mode:'inactive',held:true,language});try{assert.equal(f.ready(),false);f.release();await until(f.ready);assert.equal(f.ev(firstGuide('tripData')),'Old Sheet museum fact');assert.equal(f.calls.filter(u=>u.endsWith('/content')).length,0);assert.equal(f.d.querySelector('.bottom-nav').hidden,false);assert.deepEqual(f.errors,[]);}finally{await f.close();}}
});
test('unknown discovery and active service error never render raw managed content; existing Refresh retries',async()=>{
 for(const options of [{mode:'error'},{contentStatus:503}]){const f=open(options);try{await until(()=>/unavailable/.test(f.d.getElementById('itinerary').textContent));assert.equal(f.ready(),false);assert.equal(f.d.getElementById('today').hidden,true);assert.equal(f.d.getElementById('itinerary-fallback').hidden,true);f.d.querySelector('[data-view="day"]').click();assert.equal(f.d.getElementById('today').hidden,true);f.mode='active';f.status=200;f.d.getElementById('reload-page').click();await until(f.ready);assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert.deepEqual(f.errors,[]);}finally{await f.close();}}
});
test('current migration empty provenance blocks any new generated target, preserving manual Chinese',async()=>{
 const raw=source(),content=packet(newer(raw),{generatedTranslations:['/days/0/titleZh']}),f=open({raw,content});try{await until(()=>/unavailable/.test(f.d.getElementById('itinerary').textContent));assert.equal(f.ready(),false);assert.equal(f.ev('scheduleDraftContext().base.days[0].titleZh'),raw.days[0].titleZh);assert.equal(f.ev('managedContentEmbedded.trips.example.days[0].titleZh'),raw.days[0].titleZh);}finally{await f.close();}
});
test('D1 composition stays under local draft projection; raw source, operations and storage remain intact',async()=>{
 const f=open();try{await until(f.ready);const before=f.ev('JSON.stringify(scheduleDraftContext().base)'),sourceId=f.raw.days[0].stops[0].id;f.ev('scheduleDraftContext().operations=[{id:'+JSON.stringify(sourceId)+',kind:"skip"}];renderScheduleDrafts();');assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert.equal(f.ev('JSON.stringify(scheduleDraftContext().base)'),before);assert.equal(f.ev('scheduleDraftContext().operations.length'),1);assert.equal(f.ev('scheduleDraftRecord(tripData,'+JSON.stringify(sourceId)+').skipped'),true);assert.deepEqual(f.errors,[]);}finally{await f.close();}
});
test('actual validated feed refresh retains current bookings/notes/manual Chinese and raw acknowledgement source',async()=>{
 const raw=source({feedEnabled:true}),f=open({raw});try{
  await until(f.ready);const fresh=copy(raw);fresh.sections.bookings.sourceNote='Latest prepared booking';fresh.days[0].stops[0].note='Latest Sheet note';fresh.days[0].titleZh='Leslie手写更新';
  const rev=digest(fresh);f.ev('scheduleDraftContext().attempt={id:"synthetic-ack-0000001",operations:[],originals:[],ack:{publicRevision:'+JSON.stringify(rev)+',at:Date.now()}};');await f.replyFeed(fresh);
  assert.equal(f.ev('tripData.sections.bookings.sourceNote'),'Latest prepared booking');assert.equal(f.ev('tripData.days[0].stops[0].note'),'Latest Sheet note');assert.equal(f.ev('tripData.days[0].titleZh'),'Leslie手写更新');assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert.equal(f.ev(firstGuide('scheduleDraftContext().base')),'Old Sheet museum fact');assert.equal(f.ev('scheduleDraftContext().attempt'),null,'ACK matched raw feed, not composed D1 digest');assert.equal(f.ev('tripFeedContext().state.revision'),rev);assert.equal(f.ev('managedContentEmbedded.trips.example.sections.bookings.sourceNote'),undefined);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('unchanged verified source refresh can adopt newer D1 content without replacing raw base',async()=>{
 const raw=source({feedEnabled:true}),f=open({raw});try{await until(f.ready);await f.replyFeed(raw);const oldBase=f.ev('scheduleDraftContext().base');const changed=newer(raw);changed.sections.route[changed.days[0].date].stops[0].guide.about[0]='New D1 revision';f.content=packet(changed,{revision:3});const pending=f.ev('refreshTripFeed(true)');await until(()=>f.requests.length);const request=f.requests.shift(),now=new Date().toISOString();request.resolve(browserReply(f.w,{v:1,ok:true,contract:1,trip,revision:digest(raw),checkedAt:now,changedAt:now,unchanged:true}));await pending;assert.equal(f.ev(firstGuide('tripData')),'New D1 revision');assert.equal(f.ev('scheduleDraftContext().base'),oldBase);assert.equal(f.ev('tripFeedContext().state.revision'),digest(raw));assert.deepEqual(f.errors,[]);}finally{await f.close();}
});
test('incompatible source update preserves the last verified D1 view and raw draft/ACK base',async()=>{
 const raw=source({feedEnabled:true}),f=open({raw});try{
  await until(f.ready);await f.replyFeed(raw);const before=f.ev('scheduleDraftContext().base'),revision=f.ev('tripFeedContext().state.revision'),fresh=copy(raw);
  fresh.days[0].stops[0].title='Different English source';
  const pending=f.ev('refreshTripFeed(true)');await f.replyFeed(fresh);await pending;
  assert.equal(f.ev('scheduleDraftContext().base'),before);assert.equal(f.ev('tripFeedContext().state.revision'),revision);assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert.equal(f.ev('managedContentState("example").error'),true);assert.equal(f.ready(),true);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('new source/trip generations reject late preparation before publication',async()=>{
 const f=open();try{await until(f.ready);const release=f.hold(),a=copy(f.raw),b=copy(f.raw);a.sections.bookings.marker='Older source';b.sections.bookings.marker='Newer source';f.w.a=JSON.stringify(a);f.w.b=JSON.stringify(b);const old=f.ev('globalThis.rawA=JSON.parse(a);prepareManagedContent(rawA,"example",{force:true})');await until(()=>f.calls.filter(u=>u.endsWith('/content')).length>=2);const latest=f.ev('globalThis.rawB=JSON.parse(b);prepareManagedContent(rawB,"example",{force:true})');release(Response.json(f.content));assert.equal(await old,null);assert.equal((await latest).data.sections.bookings.marker,'Newer source');assert.equal(f.ev('managedContentState("example").views.has(rawA)'),false);assert.equal(f.ev('tripData.sections.bookings.marker'),undefined);
  const releaseTrip=f.hold(),late=f.ev('prepareManagedContent(rawB,"example",{force:true})');await tick();f.ev('activeTrip={...activeTrip,key:"other"};');releaseTrip(Response.json(f.content));assert.equal(await late,null);assert.equal(f.ev('tripData.sections.bookings.marker'),undefined);
 }finally{await f.close();}
});
test('legacy activation invalidates the raw cached view before awaiting D1 content',async()=>{
 const f=open({mode:'inactive'});try{await until(f.ready);f.mode='active';const release=f.hold();await f.ev('discoverAppSync("example",{force:true})');await until(()=>f.calls.some(u=>u.endsWith('/content')));assert.equal(f.ready(),false);assert.equal(f.d.getElementById('today').hidden,true);f.d.querySelector('[data-view="day"]').click();assert.equal(f.d.getElementById('today').hidden,true);release(Response.json(f.content));await until(f.ready);assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert.deepEqual(f.errors,[]);}finally{await f.close();}
});

test('no-feed background refresh skips unchanged rendering and defers changed content until focusout',async()=>{
 const f=open();try{await until(f.ready);await f.ev('managedContentBootJob');await tick();f.ev('show(0)');
  const control=f.d.querySelector('#itinerary button');assert(control);control.focus();
  await f.ev('mountManagedContent(scheduleDraftContext().base,"example",{force:true})');assert(control.isConnected);assert.equal(f.d.activeElement,control);assert.equal(f.ev('managedContentPending'),null,'unchanged composition causes no pending rerender');
  const changed=newer(f.raw);changed.sections.route[changed.days[0].date].stops[0].guide.about[0]='Fresh D1 content';f.content=packet(changed,{revision:3});
  f.ev('refreshSharedData(true)');await tick();await f.ev('managedContentBootJob');assert(control.isConnected);assert.equal(f.d.activeElement,control);assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');assert(f.ev('Boolean(managedContentPending)'));
  control.blur();await tick();assert.equal(f.ev(firstGuide('tripData')),'Fresh D1 content');assert.equal(f.ev('managedContentPending'),null);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});
test('no-feed adoption waits for a dialog and retains open disclosures, selected day and scroll',async()=>{
 const f=open();try{await until(f.ready);await f.ev('managedContentBootJob');await tick();f.ev('show(0)');
  const disclosure=f.d.querySelector('#itinerary details');assert(disclosure);disclosure.open=true;f.w.managedKey=f.ev('managedContentDisclosureKey(document.querySelector("#itinerary details"))');
  Object.defineProperty(f.w,'scrollY',{configurable:true,value:234});const scrolls=[];f.w.scrollTo=(...args)=>scrolls.push(args);
  const dialog=f.d.createElement('dialog');f.d.body.append(dialog);dialog.showModal();const changed=newer(f.raw);changed.sections.route[changed.days[0].date].stops[0].guide.about[0]='Dialog-safe D1 content';f.content=packet(changed,{revision:3});
  await f.ev('mountManagedContent(scheduleDraftContext().base,"example",{force:true})');assert(disclosure.isConnected);assert.equal(f.ev(firstGuide('tripData')),'Verified D1 museum fact');
  dialog.close();await tick();assert.equal(f.ev(firstGuide('tripData')),'Dialog-safe D1 content');assert.equal(f.ev('selectedDay'),0);assert(f.ev('[...document.querySelectorAll("#itinerary details[open]")].some(node=>managedContentDisclosureKey(node)===managedKey)'));assert.deepEqual(scrolls.at(-1),[0,234]);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

// Whole-trip authority uses the same mount/interaction mechanisms, never Google.
test('full D1 runtime cold mount replaces itinerary and disables archived Sheet writes',async()=>{
 const raw=source({feedEnabled:true}),next=newer(raw);next.days[0].stops[0].title=['New native stop','原生新景点'];
 const f=open({mode:'runtime',raw,content:runtimePacket(next)});try{await until(f.ready);assert.equal(f.ev('tripData.days[0].stops[0].title[0]'),'New native stop');assert.equal(f.ev('tripFeedContext()'),null);assert.match(f.ev('scheduleEditorUrl()'),/script.google.com/);f.ev('show(0)');assert(f.d.querySelectorAll('[data-schedule-stop]').length);assert([...f.d.querySelectorAll('[data-schedule-stop]')].every(b=>b.disabled));assert.equal(f.ev('openScheduleEditor(document.querySelector("[data-schedule-stop]"))'),null);await f.ev('syncScheduleDrafts()');assert(!f.calls.some(u=>new URL(u).hostname.endsWith('google.com')));assert.equal(f.ev('managedContentDisplay.entry.fullRuntime'),true);assert.equal(f.w.localStorage.getItem('emilie-app-managed:v1:example:runtime'),'1');assert.deepEqual(f.errors,[]);}finally{await f.close();}
});
test('full runtime failed refresh preserves confirmed view and sticky authority without Google fallback',async()=>{
 const f=open({mode:'runtime',raw:source({feedEnabled:true})});try{await until(f.ready);const before=f.ev('tripData.days[0].stops[0].id');f.status=503;await f.ev('mountManagedContent(scheduleDraftContext().base,activeTrip.key,{force:true})');assert.equal(f.ev('tripData.days[0].stops[0].id'),before);assert.equal(f.ev('tripFeedContext()'),null);f.mode='inactive';await f.ev('discoverAppSync(activeTrip.key,{force:true})');assert.match(f.ev("appManagedEndpoint(activeTrip.key,'runtime')"),/runtime$/);assert(!f.calls.some(u=>new URL(u).hostname.endsWith('google.com')));}finally{await f.close();}
});

test('runtime activation retains existing draft and rejects an older in-flight Google reply',async()=>{
 const f=open({mode:'inactive',raw:source({feedEnabled:true})});try{await until(f.ready);const sourceId=f.raw.days[0].stops[0].id;f.ev('scheduleDraftContext().operations=[{id:'+JSON.stringify(sourceId)+',kind:"skip"}];');const before=f.ev('JSON.stringify(scheduleDraftContext().operations)');
  await until(()=>f.requests.length);const old=f.requests.shift();f.content=runtimePacket(newer(f.raw));f.mode='runtime';await f.ev('discoverAppSync("example",{force:true})');await until(()=>f.ev('managedContentDisplay?.entry.fullRuntime')===true);
  const now=new Date().toISOString(),stale=copy(f.raw);stale.days[0].stops[0].title=['Old Google title','旧表格标题'];old.resolve(browserReply(f.w,{v:1,ok:true,contract:1,trip,revision:digest(stale),checkedAt:now,changedAt:now,data:stale}));await tick();await tick();
  assert.notEqual(f.ev('tripData.days[0].stops[0].title[0]'),'Old Google title');assert.equal(f.ev('JSON.stringify(scheduleDraftContext().operations)'),before);assert.equal(f.ev('tripFeedContext()'),null);assert.match(f.d.getElementById('schedule-draft-status').textContent,/local edits are kept/);assert.deepEqual(f.errors,[]);
 }finally{await f.close();}
});

function nativePeople(model){const value=copy(model);value.sections.overview.participants=[{id:'alex',name:['Archived Alex','旧亚力']},{id:'bea',name:['Archived Bea','旧小贝']}];return value;}
function currentRoster(revision=7){return {revision,participants:[{id:'bea',name:['Current Bea','新小贝']},{id:'alex',name:['Current Alex','新亚力'],image:'alex-current'}],images:{'alex-current':{path:'https://example.invalid/alex.jpg',alt:['Current portrait','新头像'],credit:'Synthetic family',source:'https://example.invalid/portraits'}}};}
test('native mount overlays verified current Registry names/order/media while keeping native packet and all unrelated content intact',async()=>{
 for(const language of ['en','zh-Hans']){const raw=nativePeople(source({feedEnabled:true})),native=newer(raw),proof=runtimePacket(native),before=JSON.stringify(proof),f=open({mode:'runtime',raw,content:proof,registry:currentRoster(),language});try{
  await until(f.ready);await f.ev('managedContentBootJob');await tick();assert.deepEqual(JSON.parse(f.ev('JSON.stringify(tripData.sections.overview.participants)')),f.registry.participants);assert.equal(f.ev('tripData.images["alex-current"].path'),'https://example.invalid/alex.jpg');
  assert.deepEqual(JSON.parse(f.ev('JSON.stringify(tripData.days)')),native.days);assert.deepEqual(JSON.parse(f.ev('JSON.stringify(tripData.sections.bookings)')),native.sections.bookings);
  const entry='managedContentDisplay.entry';assert.equal(f.ev(entry+'.registryRevision'),7);assert.equal(f.ev(entry+'.runtimePacket.stored.runtimeChecksum'),digest(native));assert.equal(f.ev(entry+'.runtimePacket.source.revision'),proof.source.revision);assert.equal(f.ev('Object.isFrozen('+entry+'.runtimePacket.runtime)'),true);assert.equal(f.ev(entry+'.runtimePacket.runtime.sections.overview.participants[0].name[0]'),'Archived Alex');assert.equal(JSON.stringify(proof),before);
  const runtimeReads=f.calls.filter(u=>u.endsWith('/runtime')).length,first=f.ev(entry+'.data'),oldIdentity=f.ev(entry+'.runtimeIdentity');const next=copy(proof);next.source={...next.source,revision:2,version:'34567890-1234-4234-8234-123456789abc'};f.content=next;
  await f.ev('mountManagedContent(scheduleDraftContext().base,"example",{force:true})');assert.notEqual(f.ev(entry+'.runtimeIdentity'),oldIdentity);assert.notEqual(f.ev(entry+'.data'),first);assert.equal(f.ev(entry+'.runtimePacket.source.revision'),2);assert.equal(f.ev(entry+'.registryRevision'),7);
  f.registry=currentRoster(8);f.registry.participants.reverse();f.registry.participants[0].name=['Newest Alex','最新亚力'];f.registry.images['alex-current'].path='https://example.invalid/alex-new.jpg';
  await f.ev('mountManagedContent(scheduleDraftContext().base,"example",{force:true})');assert.equal(f.ev(entry+'.registryRevision'),8);assert.equal(f.ev('tripData.sections.overview.participants[0].name[0]'),'Newest Alex');assert.equal(f.ev('tripData.images["alex-current"].path'),'https://example.invalid/alex-new.jpg');assert.equal(f.ev(entry+'.runtimePacket.stored.runtimeChecksum'),digest(native));
  assert.equal(f.calls.filter(u=>u.endsWith('/runtime')).length,runtimeReads+2,'one existing native read per refresh, no additional native verification GET');assert(!f.calls.some(u=>new URL(u).hostname.endsWith('google.com')));assert.deepEqual(f.errors,[]);
 }finally{await f.close();}}
});
test('native Registry omissions, image conflicts and revision races fail closed without Sheet fallback',async()=>{
 for(const fault of ['omitted','image','revision']){const raw=nativePeople(source({feedEnabled:true})),native=newer(raw),roster=currentRoster();
  if(fault==='omitted')roster.participants=roster.participants.filter(p=>p.id!=='bea');
  if(fault==='image')native.images['alex-current']={path:'https://example.invalid/attraction.jpg',alt:['Unrelated sight','无关景点'],credit:'Synthetic',source:'https://example.invalid/sight'};
  if(fault==='revision')roster.rosterRevision=8;
  const f=open({mode:'runtime',raw,content:runtimePacket(native),registry:roster});try{await until(()=>/unavailable/.test(f.d.getElementById('itinerary').textContent));assert.equal(f.ready(),false);assert.equal(f.ev('managedContentDisplay?.entry.fullRuntime??false'),false);assert.equal(f.ev('tripFeedContext()'),null);assert(!f.calls.some(u=>new URL(u).hostname.endsWith('google.com')));assert.deepEqual(f.errors,[]);}finally{await f.close();}
 }
});
test('native checksum failure and source-version regression preserve the previous independently verified Registry composition',async()=>{
 for(const fault of ['checksum','source-regression']){const raw=nativePeople(source({feedEnabled:true})),f=open({mode:'runtime',raw,registry:currentRoster()});try{await until(f.ready);await f.ev('managedContentBootJob');await tick();const before=f.ev('managedContentDisplay.entry'),bad=copy(f.content);if(fault==='checksum')bad.stored.runtimeChecksum='0'.repeat(64);else bad.source={...bad.source,revision:0,version:'34567890-1234-4234-8234-123456789abc'};f.content=bad;f.registry=currentRoster(8);
  await f.ev('mountManagedContent(scheduleDraftContext().base,"example",{force:true})');assert.equal(f.ev('managedContentDisplay.entry'),before);assert.equal(f.ev('managedContentDisplay.entry.registryRevision'),7);assert.equal(f.ev('managedContentState("example").error'),true);assert(!f.calls.some(u=>new URL(u).hostname.endsWith('google.com')));assert.deepEqual(f.errors,[]);
 }finally{await f.close();}}
});
