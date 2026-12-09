// Native extractor and actual generated browser wrapper; no Google or live writes.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const createManagedContent=require('../src/managed-content-client.js'),engine=require('../scripts/managed-content.cjs'),{buildManagedBrowserBundle}=require('../scripts/managed-browser-bundle.cjs');
const code=fs.readFileSync(require.resolve('../src/managed-content-client.js'),'utf8'),copy=v=>JSON.parse(JSON.stringify(v));
const day='2099-01-01',next='2099-01-02',trip='example',origin='https://synthetic.invalid',endpoint=origin+'/api/trips/example/content',version='12345678-1234-4234-8234-123456789abc';
const generatedTranslations=['/days/0/summaryZh','/days/0/stops/0/titleZh','/sections/overview/title'];
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
function fixture(){return {days:[{date:day,title:'Museum day',titleZh:'手写标题',summary:'Explore history',summaryZh:'探索历史',stops:[{id:'museum',title:'Museum',titleZh:'博物馆',time:'09:00',note:'Useful note',noteZh:'手写备注'},{id:'garden',title:'Garden',time:'11:00'}]},{date:next,title:'Next day',stops:[]}],images:{},schedules:{keep:true},sections:{
 overview:{title:['Trip','旅行'],participants:[{id:'alex',name:['Alex','小亚']}],quiz:{id:'main-quiz',title:['Quiz','问答'],questions:[{id:'one',prompt:['Why?','为什么？'],answer:0}],resultsEpoch:2,sync:{endpoint:'https://synthetic.invalid/legacy'}}},
 points:{museum:[35,139,'Museum','博物馆'],garden:[35.1,139.1,'Garden','花园']},estimatedSteps:{byDate:{[day]:1000}},
 route:{[day]:{title:['Museum day','手写路线'],cityGuide:{id:'city',overview:['History','历史']},walkingPlan:{totalSteps:1000},stops:[{sourceId:'museum',sourceOrder:1,guide:{about:['A specific museum fact','具体博物馆知识'],photos:[]},estimatedSteps:1000},{sourceId:'garden',sourceOrder:2,guide:null}],lunch:{id:'lunch-one',city:['Museum day','博物馆日'],timing:{start:'12:00',minutes:90},groups:[[['Local','本地'],[{id:'cafe',name:['Cafe','咖啡馆']}]]]},map:{walk:['museum','garden']},actions:[{from:'museum',to:'garden',mode:'walk'}]},[next]:{stops:[]}},arrival:{},bookings:{latest:'Original booking'},finances:{currency:'SGD',byCategory:{food:42}}}};}
function baseline(model=fixture()){return {v:1,trip,values:Object.fromEntries(engine.extractManagedContent(model,{trip,generatedTranslations}).bundle.records.filter(r=>r.family==='translation').map(r=>[r.id,r.valueDigest]))};}
function packet(model=fixture(),patch={},translations=generatedTranslations){const {bundle}=engine.extractManagedContent(model,{trip,generatedTranslations:translations});return {ok:true,v:1,trip,mode:'active',revision:2,version,source:{revision:1,digest:bundle.sourceDigest},managed:{revision:1,digest:bundle.manifestDigest},stored:{checksum:'a'.repeat(64),runtimeChecksum:hash(model)},bundle,...patch};}
const response=(value,status=200,headers={})=>new Response(typeof value==='string'?value:JSON.stringify(value),{status,headers:{'content-type':'application/json',...headers}});
function native(options={}){const previous=globalThis.location;globalThis.location={origin};try{return createManagedContent({trip,endpoint,engine,translationBaseline:baseline(),...options});}finally{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;}}
function browser({fetchImpl=async()=>response(packet()),now=()=>0,fastDeadline=false,translationBaseline=baseline()}={}){
 const context=vm.createContext({TextEncoder,TextDecoder,URL,AbortController,Uint8Array,location:{origin},setTimeout:(fn,ms)=>setTimeout(fn,fastDeadline&&ms===8000?5:ms),clearTimeout,fetch:fetchImpl,now,baselineSerialized:JSON.stringify(translationBaseline)});
 vm.runInContext(buildManagedBrowserBundle()+'\n'+code,context);vm.runInContext('const client=createManagedContent({trip:"example",endpoint:"/api/trips/example/content",now,translationBaseline:JSON.parse(baselineSerialized)});',context);
 return {context,compose(source,options={}){context.serialized=JSON.stringify({source,options});return vm.runInContext('(async()=>{const input=JSON.parse(serialized);return client.compose(input.source,input.options);})()',context).then(copy);}};
}
const reject=promise=>assert.rejects(promise,error=>error.message==='content_unavailable');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject};};
const resign=p=>{p.bundle.manifestDigest=hash(Object.fromEntries(Object.entries(p.bundle).filter(([k])=>k!=='manifestDigest')));p.managed.digest=p.bundle.manifestDigest;return p;};
function stripWalking(model){delete model.sections.estimatedSteps;const route=model.sections.route[day];delete route.walkingPlan;delete route.stops[0].estimatedSteps;return model;}

test('factory is idle and validates the actual same-origin fixed trip path',async()=>{
 let calls=0;const client=native({fetchImpl:async(url,options)=>{calls++;assert.equal(url,endpoint);assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.headers.Accept,'application/json');return response(packet());}});assert.equal(calls,0);assert.deepEqual((await client.compose(fixture())).data,fixture());assert.equal(calls,1);
 for(const value of ['https://other.invalid/api/trips/example/content',endpoint+'?x=1',endpoint+'#x',origin+'/api/trips/other/content',origin+'/api/trips/example/content/',origin.replace('https://','https://user:secret@')+'/api/trips/example/content'])assert.throws(()=>native({endpoint:value}),/content_unavailable/);
 assert.throws(()=>createManagedContent({trip,endpoint,engine}),/content_unavailable/);assert.throws(()=>native({trip:'../other'}),/content_unavailable/);
});
test('native and actual browser wrapper compose managed fields identically, preserving current Sheet-owned state',async()=>{
 const old=fixture(),p=packet(old),current=fixture();current.sections.bookings.latest='Newer booking';current.sections.finances.byCategory.food=99;current.days[0].stops[0].note='Fresh source note';current.days[0].titleZh='新手写标题';current.days[0].stops[0].noteZh='新手写备注';current.sections.overview.participants.push({id:'bea',name:['Bea','小贝']});current.sections.overview.quiz.questions=[];current.sections.route[day].stops[0].guide={about:['Old Sheet copy','旧的表格副本']};
 const before=copy(current),client=native({fetchImpl:async()=>response(p)}),actual=await client.compose(current),web=await browser({fetchImpl:async()=>response(p)}).compose(current);
 assert.deepEqual(actual,web);assert.equal(actual.data.sections.bookings.latest,'Newer booking');assert.equal(actual.data.sections.finances.byCategory.food,99);assert.equal(actual.data.days[0].stops[0].note,'Fresh source note');assert.equal(actual.data.days[0].titleZh,'新手写标题');assert.equal(actual.data.days[0].stops[0].noteZh,'新手写备注');assert.equal(actual.data.sections.overview.participants.length,2);assert.equal(actual.data.sections.overview.quiz.resultsEpoch,2);assert.deepEqual(actual.data.sections.overview.quiz.questions,old.sections.overview.quiz.questions);assert.deepEqual(actual.data.sections.route[day].stops[0].guide,old.sections.route[day].stops[0].guide);assert.deepEqual(current,before);assert.deepEqual(p,packet(old));
 actual.data.sections.bookings.latest='Returned object changed';assert.equal((await client.compose(current)).data.sections.bookings.latest,'Newer booking');
});
test('translation pointers use stable identities after day/stop ordering changes and retain manual Chinese',async()=>{
 const old=stripWalking(fixture()),p=packet(old),current=copy(old);current.days.reverse();current.days[1].stops.reverse();current.sections.route[day].stops.reverse();const result=await native({fetchImpl:async()=>response(p)}).compose(current);
 assert.equal(result.data.days[1].summaryZh,'探索历史');assert.equal(result.data.days[1].stops[1].titleZh,'博物馆');assert.equal(result.data.days[1].titleZh,'手写标题');assert.deepEqual(await browser({fetchImpl:async()=>response(p)}).compose(current),result);
});
test('trusted translation baseline rejects initial ambiguity and every later manual Chinese edit',async()=>{
 const current=fixture();current.days[0].summaryZh='Leslie manual revision';await reject(native({fetchImpl:async()=>response(packet())}).compose(current));await reject(browser({fetchImpl:async()=>response(packet())}).compose(current));
 let incoming=packet();const client=native({fetchImpl:async()=>response(incoming)});await client.compose(fixture());const updated=fixture();updated.days[0].summaryZh='New generated Chinese';updated.sections.overview.title[1]='新生成旅行';incoming=packet(updated,{revision:3,managed:{revision:2,digest:packet(updated).managed.digest}});
 const result=await client.compose(fixture(),{force:true});assert.equal(result.data.days[0].summaryZh,'New generated Chinese');assert.deepEqual(result.data.sections.overview.title,['Trip','新生成旅行']);
 for(const value of ['Leslie later manual revision','New generated Chinese']){const manual=fixture();manual.days[0].summaryZh=value;const before=copy(manual);await reject(client.compose(manual));assert.deepEqual(manual,before,'Manual Chinese remains intact even when it equals the new generated value');}
 await reject(native({translationBaseline:undefined,fetchImpl:async()=>response(packet())}).compose(fixture()));
 const noTranslations=packet(fixture(),{},[]);assert.deepEqual((await native({translationBaseline:undefined,fetchImpl:async()=>response(noTranslations)}).compose(fixture())).data,fixture());
});
test('translation baseline is an immutable trip-bound exact stable-ID digest map, never first-seen inference',async()=>{
 const malformed=[null,{v:2,trip,values:{}},{v:1,trip:'other',values:{}},{v:1,trip,values:[]},{...baseline(),extra:true},{v:1,trip,values:{bad:'a'.repeat(64)}},{v:1,trip,values:{['a'.repeat(64)]:17}}];
 for(const value of malformed)assert.throws(()=>native({translationBaseline:value}),/content_unavailable/);
 const missing=baseline();delete missing.values[Object.keys(missing.values)[0]];await reject(native({translationBaseline:missing,fetchImpl:async()=>response(packet())}).compose(fixture()));
 const extra=baseline();extra.values['f'.repeat(64)]='a'.repeat(64);await reject(native({translationBaseline:extra,fetchImpl:async()=>response(packet())}).compose(fixture()));
 const input=baseline(),client=native({translationBaseline:input,fetchImpl:async()=>response(packet())});input.trip='other';input.values={};assert.deepEqual((await client.compose(fixture())).data,fixture());
 const getter={v:1,trip};Object.defineProperty(getter,'values',{enumerable:true,get(){throw Error('PRIVATE_BASELINE_GETTER');}});assert.throws(()=>native({translationBaseline:getter}),/^Error: content_unavailable$/);
});
test('every English/route guard and exact managed target set fails closed without Sheet fallback',async()=>{
 for(const change of [s=>s.days[0].summary='New English',s=>s.days[0].stops[0].title='Other museum',s=>s.days[0].stops[0].time='10:00',s=>s.sections.points.museum[0]=36,s=>s.sections.route[day].stops[0].optional=true,s=>s.sections.route[day].actions[0].mode='taxi',s=>delete s.sections.route[day].cityGuide,s=>s.sections.route[next].topicGuides=[],s=>s.days[0].stops.push(copy(s.days[0].stops[0]))]){const current=fixture();change(current);await reject(native({fetchImpl:async()=>response(packet())}).compose(current));}
});
test('malformed envelopes, metadata, private snapshot extras, bundle corruption and unsafe targets reject',async()=>{
 for(const change of [p=>p.ok=false,p=>p.mode='prepared',p=>p.trip='other',p=>p.revision='2',p=>p.version='bad',p=>p.runtime=fixture(),p=>p.rosterRevision=2,p=>p.source.extra=true,p=>p.source.digest='0'.repeat(64),p=>p.stored.checksum=42,p=>p.bundle.records[0].value=['Corrupt'],p=>{p.bundle.records.push(copy(p.bundle.records[0]));resign(p);},p=>{p.bundle.records[0].target={kind:'path',path:['sections','bookings'],field:'latest'};p.bundle.records[0].id=hash([trip,p.bundle.records[0].family,p.bundle.records[0].target]);resign(p);}]){const p=packet();change(p);await reject(native({fetchImpl:async()=>response(p)}).compose(fixture()));}
 const bad=packet();bad.bundle.records[0].value=['Changed'];bad.bundle.records[0].valueDigest='0'.repeat(64);await reject(native({fetchImpl:async()=>response(resign(bad))}).compose(fixture()));
});
test('thirty-second cache coalesces concurrent calls but composes each current source independently',async()=>{
 let now=0,calls=0;const pending=deferred(),client=native({now:()=>now,fetchImpl:async()=>{calls++;return calls===1?pending.promise:response(packet());}}),one=fixture(),two=fixture();two.sections.bookings.latest='Second caller';const a=client.compose(one),b=client.compose(two);one.sections.bookings.latest='Changed during await';pending.resolve(response(packet()));
 assert.equal((await a).data.sections.bookings.latest,'Original booking');assert.equal((await b).data.sections.bookings.latest,'Second caller');assert.equal(calls,1);now=29999;await client.compose(two);assert.equal(calls,1);now=30000;await client.compose(two);assert.equal(calls,2);await client.compose(two,{force:true});assert.equal(calls,3);
});
test('network failure reuses only a previously validated guard-matching bundle explicitly stale',async()=>{
 let now=0,offline=false,calls=0;const client=native({now:()=>now,fetchImpl:async()=>{calls++;if(offline)throw Error('PRIVATE_NETWORK_ERROR');return response(packet());}});await client.compose(fixture());now=30000;offline=true;const current=fixture();current.sections.bookings.latest='Offline newer booking';const result=await client.compose(current);assert.equal(result.stale,true);assert.equal(result.data.sections.bookings.latest,'Offline newer booking');await client.compose(current);assert.equal(calls,2);current.days[0].summary='Changed English';await reject(client.compose(current));await reject(native({fetchImpl:async()=>{throw Error('PRIVATE_NETWORK_ERROR');}}).compose(fixture()));now=60000;offline=false;assert.equal((await client.compose(fixture())).stale,false);
});
test('invalid successful replies and HTTP errors cannot fall back or revive a previously valid cache',async()=>{
 let current=packet(),broken=false;const client=native({fetchImpl:async()=>{if(broken)throw Error('Offline');return response(current);}});await client.compose(fixture());current={...packet(),mode:'paused'};await reject(client.compose(fixture(),{force:true}));broken=true;await reject(client.compose(fixture(),{force:true}));
 for(const status of [403,404,409,500,503]){const other=native({fetchImpl:async()=>response('Unavailable',status)});await reject(other.compose(fixture()));}
});
test('monotonic heads and same-revision version/component/checksum consistency are enforced',async()=>{
 const cases=[p=>p.revision=1,p=>p.version='a'.repeat(36),p=>p.stored.checksum='b'.repeat(64),p=>p.stored.runtimeChecksum='b'.repeat(64),p=>p.source.revision=0,p=>p.managed.revision=0,p=>p.source.revision=2];
 for(const change of cases){let current=packet();const client=native({fetchImpl:async()=>response(current)});await client.compose(fixture());current=packet();change(current);await reject(client.compose(fixture(),{force:true}));}
 let current=packet();const client=native({fetchImpl:async()=>response(current)});await client.compose(fixture());current=packet(fixture(),{revision:3});assert.equal((await client.compose(fixture(),{force:true})).revision,3);
});
test('a new valid bundle may update managed values while fresh source bookings remain intact',async()=>{
 const updated=fixture();updated.sections.route[day].stops[0].guide.about=['New reviewed fact','新核实事实'];const p=packet(updated,{revision:3,managed:{revision:2,digest:packet(updated).managed.digest}});let current=packet();const client=native({fetchImpl:async()=>response(current)});await client.compose(fixture());current=p;const source=fixture();source.sections.bookings.latest='New booking';const result=await client.compose(source,{force:true});assert.equal(result.revision,3);assert.deepEqual(result.data.sections.route[day].stops[0].guide.about,updated.sections.route[day].stops[0].guide.about);assert.equal(result.data.sections.bookings.latest,'New booking');
});
test('body/header/UTF8/JSON bounds and content type reject without accepting partial content',async()=>{
 const oversized='旅'.repeat(5600000);
 for(const reply of [()=>response(packet(),200,{'content-length':String(16*1024*1024+1)}),()=>response(oversized),()=>response('{broken'),()=>response(packet(),200,{'content-type':'text/html'}),()=>new Response(new Uint8Array([255]),{headers:{'content-type':'application/json'}})])await reject(native({fetchImpl:async()=>reply()}).compose(fixture()));
 const huge=fixture();huge.sections.bookings.large='x'.repeat(16*1024*1024);let calls=0;await reject(native({fetchImpl:async()=>{calls++;return response(packet());}}).compose(huge));assert.equal(calls,0);
});
test('raw cyclic/accessor/nonplain source objects reject before transport with sanitized errors',async()=>{
 let calls=0;const client=native({fetchImpl:async()=>{calls++;return response(packet());}});const cyclic=fixture();cyclic.self=cyclic;const getter=fixture();Object.defineProperty(getter,'secret',{enumerable:true,get(){throw Error('PRIVATE_GETTER_EXECUTED')}});const unsupported=fixture();unsupported.sections.bad=new Date();for(const source of [cyclic,getter,unsupported])await reject(client.compose(source));assert.equal(calls,0);
});
test('browser deadline covers fetch and slow body; late replies cannot replace newer validated cache',async()=>{
 let mode='initial',now=0;const late=deferred(),b=browser({fastDeadline:true,now:()=>now,fetchImpl:async()=>{if(mode==='late')return late.promise;if(mode==='slow-body')return {ok:true,status:200,headers:new Headers({'content-type':'application/json'}),text:()=>new Promise(()=>{})};return response(packet(fixture(),{revision:mode==='new'?3:2}));}});
 await b.compose(fixture());mode='late';now=30000;assert.equal((await b.compose(fixture())).stale,true);mode='new';assert.equal((await b.compose(fixture(),{force:true})).revision,3);late.resolve(response(packet(fixture(),{revision:9})));await new Promise(r=>setTimeout(r,10));assert.equal((await b.compose(fixture())).revision,3);mode='slow-body';assert.equal((await b.compose(fixture(),{force:true})).stale,true);
 const cold=browser({fastDeadline:true,fetchImpl:()=>new Promise(()=>{})});await reject(cold.compose(fixture()));
});
test('actual managedRuntime.publicContent envelope composes with native and browser engines while Google is off',async()=>{
 const {createManagedRuntime}=await import('../worker/managed-runtime.mjs'),{managedCatalogDigest}=await import('../worker/managed-catalog.mjs'),model=fixture(),bundle=packet(model).bundle,payload={v:1,trip,source:{revision:1,digest:bundle.sourceDigest},managed:{revision:1,digest:bundle.manifestDigest},bundle,runtime:model};
 const raw=crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'),head={v:1,trip,mode:'active',revision:2,version,checksum:raw,runtimeChecksum:await managedCatalogDigest(model),source:payload.source,managed:payload.managed,payload};
 const runtime=createManagedRuntime({enabled:true,store:{load:async()=>copy(head),readRuntime:async()=>copy(head)},loadRegistry:async()=>({v:1,trip,mode:'active',participants:model.sections.overview.participants}),validateRuntime:()=>true});const content={ok:true,...await runtime.publicContent(trip)};assert.deepEqual(content,packet(model,{stored:{checksum:raw,runtimeChecksum:head.runtimeChecksum}}));let calls=0;
 const fetchImpl=async(url)=>{calls++;assert.equal(url,endpoint,'No Google/provider call');return response(content);},source=fixture();source.sections.bookings.latest='Current Sheet booking';const nativeResult=await native({fetchImpl}).compose(source),web=await browser({fetchImpl}).compose(source);assert.deepEqual(nativeResult,web);assert.equal(nativeResult.data.sections.bookings.latest,'Current Sheet booking');assert.equal(calls,2);
});
