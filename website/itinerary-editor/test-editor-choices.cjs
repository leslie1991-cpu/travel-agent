'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {digest}=require('../scripts/itinerary-diff.cjs'),code=fs.readFileSync(__dirname+'/EditorChoices.gs','utf8');
function fixture(){const rows=[['synthetic']],state={authorized:true,locked:false,protected:true,reads:0,choices:0,book:{trip:'demo',table:true}},request={v:1,trip:'demo',before:digest(rows),id:'synthetic-stop',minutes:1};const context={Date,JSON,Error,Number,editorScheduleAccess_:()=>{if(!state.authorized)throw Error('unauthorized');},editorHttpExact_:(v,keys)=>{if(!v||Object.keys(v).sort().join()!==keys.sort().join())throw Error('invalid');},LockService:{getScriptLock:()=>({tryLock:()=>{state.locked=true;return true;},releaseLock:()=>{state.locked=false;}})},editorBook_:()=>state.book,editorImmediateGuard_:()=>{if(!state.protected)throw Error('protection');},editorRows_:()=>{assert(state.locked);state.reads++;return rows;},editorAdapter_:()=>({describe:()=>({sourceRevision:digest(rows),stops:[{id:'synthetic-stop',canEdit:true}],fixed:[]})}),TableSchedule:{choices:(value,id,minutes)=>{assert(state.locked);state.choices++;return {v:1,trip:'demo',sourceRevision:digest(value),id,minutes,dates:[{date:'2030-01-01',times:['12:00']}]};}},ImmediateSchedule:{digest}};vm.createContext(context);vm.runInContext(code,context);return {context,state,request,rows};}
let tests=0;function test(name,fn){fn();tests++;console.log('ok '+name);}
test('actual revision bounded choices and positive duration1',()=>{const f=fixture(),reply=f.context.getImmediateChoices(f.request);assert.equal(reply.minutes,1);assert.equal(f.state.reads,2);assert.equal(f.state.choices,1);assert.equal(f.state.locked,false);});
test('identity checked before source or body',()=>{const f=fixture();f.state.authorized=false;assert.throws(()=>f.context.getImmediateChoices(null),/unauthorized/);assert.equal(f.state.reads,0);});
test('caller cannot select workbook unknown fields or unbounded duration',()=>{for(const extra of [{workbook:'forged'},{minutes:0},{minutes:1440},{minutes:1.1},{trip:'../jp3'},{trip:12},{before:'forged'}]){const f=fixture();assert.throws(()=>f.context.getImmediateChoices({...f.request,...extra}),/invalid/);assert.equal(f.state.reads,0);}});
test('unsupported adapters and protection changes failclosed',()=>{for(const kind of ['entity','structural','nontable','nondemo','protection']){const f=fixture();if(kind==='entity'||kind==='structural')f.state.book[kind]=true;else if(kind==='nontable')f.state.book.table=false;else if(kind==='nondemo')f.state.book.trip='japan';else f.state.protected=false;assert.throws(()=>f.context.getImmediateChoices(f.request),/unavailable|protection/);assert.equal(f.state.choices,0);}});
test('stale revisions fixed stops and concurrent changes rejected',()=>{const f=fixture();assert.throws(()=>f.context.getImmediateChoices({...f.request,before:'a'.repeat(64)}),/source_changed/);const g=fixture();g.context.editorAdapter_=()=>({describe:()=>({sourceRevision:g.request.before,stops:[{id:g.request.id,canEdit:false}],fixed:[g.request.id]})});assert.throws(()=>g.context.getImmediateChoices(g.request),/read_only/);const h=fixture(),read=h.context.editorRows_;h.context.editorRows_=()=>{const rows=read();return h.state.reads===2?[['changed']]:rows;};assert.throws(()=>h.context.getImmediateChoices(h.request),/source_changed/);});
test('compact structural choices use real envelope source revision and public policy',()=>{
 const f=fixture(),envelope={trip:'china',manifestTable:[['synthetic']],tabs:{Plan:[['synthetic']]}};let reads=0,choiceCalls=0;
 Object.assign(f.state.book,{trip:'china',structural:true,entity:true,policy:true});f.request.trip='china';
 f.context.editorRows_=()=>{assert(f.state.locked);reads++;return envelope;};
 f.context.editorAdapter_=()=>({describe:value=>{assert.equal(value,envelope);return {sourceRevision:f.request.before,stops:[{id:f.request.id,canEdit:true}],fixed:[]};}});
 f.context.EntityStructural={planner:{choices:(value,id,minutes,options)=>{assert.equal(value,envelope);assert.equal(id,f.request.id);assert.equal(minutes,1);assert.equal(options.publicFlightDetails,true);assert.equal(typeof options.now,'number');choiceCalls++;return {v:1,trip:'china',id,minutes,sourceRevision:f.request.before,dates:[]};}},source:{read:(value,options)=>{assert.equal(value,envelope);assert.equal(options.publicFlightDetails,true);return {sourceRevision:f.request.before};}}};
 assert.equal(f.context.getImmediateChoices(f.request).trip,'china');assert.equal(reads,2);assert.equal(choiceCalls,1);assert.equal(f.state.locked,false);
 f.context.EntityStructural.source.read=()=>({sourceRevision:'b'.repeat(64)});assert.throws(()=>f.context.getImmediateChoices(f.request),/source_changed/);assert.equal(f.state.locked,false);
 f.context.EntityStructural.planner.choices=()=>({v:1,trip:'china',id:f.request.id,minutes:2,sourceRevision:f.request.before,dates:[]});assert.throws(()=>f.context.getImmediateChoices(f.request),/source_changed/);
});
test('structural choices repeat owner and protection guards after computing slots',()=>{
 for(const invalidate of ['identity','protection']){
  const f=fixture();f.state.book.structural=true;f.context.EntityStructural={planner:{choices:()=>{if(invalidate==='identity')f.state.authorized=false;else f.state.protected=false;return {v:1,trip:'demo',id:f.request.id,minutes:1,sourceRevision:f.request.before,dates:[]};}},source:{read:()=>({sourceRevision:f.request.before})}};
  assert.throws(()=>f.context.getImmediateChoices(f.request),/unauthorized|protection/);assert.equal(f.state.locked,false);
 }
});
test('read-only choices preserve server-derived planning metadata and reject caller mode injection',()=>{
 const f=fixture(),original=f.context.TableSchedule.choices;f.context.TableSchedule.choices=(...args)=>({...original(...args),evidenceMode:'planning',warnings:[{code:'unknown_travel_time',date:'2030-01-01'}]});const result=f.context.getImmediateChoices(f.request);assert.equal(result.evidenceMode,'planning');assert.equal(result.warnings[0].code,'unknown_travel_time');assert.throws(()=>f.context.getImmediateChoices({...f.request,evidenceMode:'verified'}),/invalid/);
});
const html=fs.readFileSync(__dirname+'/ImmediateEditor.html','utf8');
assert.match(html,/width:min\(460px/);assert.match(html,/focus-days/);assert.match(html,/getImmediateChoices\(\{v:1,trip,before,id,minutes:duration\}\)/);assert.match(html,/if\(!scheduleBridge&&!focusOpened&&!pending&&!blocked/);assert.match(html,/begin\(\{kind:'apply',operations:\[operation\]\}\)/);assert.match(html,/if\(attraction\)\{days=/);assert.match(html,/plan\.skipped&&intent==='time'/);assert.doesNotMatch(html,/fetch\(|Bearer |access_token/);assert.match(html,/replace\(\/</);console.log(tests+' slot checks + authenticated popup invariants passed');
function popupHarness({meal=false,intent='time',pending=false,skipped=false,lang='en',embedded=false,bridge=false,unscheduled=false,evidenceMode,warnings=[],savedRequest=null}={}){
 class Element{constructor(tag='div'){this.tag=tag;this.children=[];this.handlers={};this.hidden=false;this.disabled=false;this.open=false;this._value=undefined;}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;this._value=undefined;}get options(){return this.children;}get value(){return this._value!==undefined?this._value:(this.tag==='select'?this.children[0]?.value||'':'');}set value(value){this._value=String(value);}addEventListener(name,fn){this.handlers[name]=fn;}setAttribute(key,value){this[key]=key==='open'?true:value;}querySelectorAll(selector){return this.children.flatMap(child=>typeof child==='object'?[...(selector.split(',').includes(child.tag)?[child]:[]),...child.querySelectorAll(selector)]:[]);}reportValidity(){return true;}showModal(){this.open=true;}close(){this.open=false;}}
 const elements=new Map(),rpc=[],storage=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new Element(id==='day'?'select':id==='focus-dialog'?'dialog':'div'));return elements.get(id);};get('focus-config').textContent=JSON.stringify({stop:'synthetic-stop',intent,lang,embedded,bridge:bridge?'a'.repeat(36):'',parent:bridge?'http://127.0.0.1:8082':''});
 const model={v:1,trip:'demo',mode:'flexible',...(evidenceMode?{evidenceMode}:{}),warnings,sourceRevision:'a'.repeat(64),actorKey:'synthetic-actor',fixed:[],history:[],plan:[{id:'synthetic-stop',date:'2030-01-01',start:'12:00',minutes:90,skipped,...(unscheduled?{unscheduled:true}:{})}],stops:[{id:'synthetic-stop',date:'2030-01-01',title:['Synthetic stop','示例'],canEdit:true,minimumMinutes:1,kind:meal?'lunch':'flexible',sourceKind:meal?'lunch':'attraction',windows:[{date:'2030-01-01',start:'09:00',end:'22:00'},{date:'2030-01-02',start:'09:00',end:'22:00'}]}]};
 if(pending||savedRequest)storage.set('emilie-schedule-outbox-v1:demo:synthetic-actor',JSON.stringify(savedRequest||{v:1,trip:'demo',attempt:'pending-synthetic-0001'}));
 const events={},messages=[],top={postMessage:(value,origin)=>messages.push({value,origin})};
 const context={document:{documentElement:new Element(),getElementById:get,createElement:tag=>new Element(tag)},window:{top,addEventListener(name,fn){events[name]=fn;}},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},crypto:{randomUUID:()=> 'synthetic-popup-save-0001'},confirm:()=>true,google:{script:{run:{withSuccessHandler(success){return {withFailureHandler(failure){const push=kind=>request=>rpc.push({kind,request,success,failure});return {getImmediateEditor:push('load'),getImmediateChoices:push('choices'),saveImmediateEditor:push('save'),cancelImmediateEditor:push('cancel')};}};}}}}};
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('<?!= JSON.stringify(trip) ?>','"demo"');vm.createContext(context);vm.runInContext(script,context);assert.equal(rpc[0].kind,'load');rpc.shift().success(JSON.parse(JSON.stringify(model)));return {context,model,rpc,storage,get,events,messages,top,reply(call,minutes=90){call.success({v:1,trip:'demo',...(evidenceMode?{evidenceMode}:{}),warnings,sourceRevision:model.sourceRevision,id:'synthetic-stop',minutes,dates:[{date:'2030-01-01',times:['12:00','13:00']},{date:'2030-01-02',times:meal?[]:['12:00'],blocked:meal?'city':null}]});}};
}
{
 const h=popupHarness(),dialog=h.get('focus-dialog');assert.equal(dialog.open,true);assert.equal(h.rpc.length,1);assert.equal(h.rpc[0].kind,'choices','Deep links only load/check; never write');h.reply(h.rpc.shift());const apply=dialog.querySelectorAll('button')[0];assert.equal(apply.disabled,false);apply.handlers.click();const call=h.rpc.shift();assert.equal(call.kind,'save');assert.equal(h.storage.size,1,'Popup uses existing durable outbox');assert.equal(dialog.open,false);assert.equal(call.request.action.operations[0].kind,'time');
}
{
 const h=popupHarness({intent:'skip'}),dialog=h.get('focus-dialog');assert.equal(dialog.open,true);assert.equal(h.rpc.length,0,'Skip URL opens confirmation without saving');dialog.querySelectorAll('button')[0].handlers.click();assert.equal(h.rpc.shift().request.action.operations[0].kind,'skip');
}
{
 const h=popupHarness({meal:true}),dialog=h.get('focus-dialog');assert.equal(dialog.querySelectorAll('fieldset').length,0,'Meal popup never offers cross-day moves');const old=h.rpc.shift(),duration=dialog.querySelectorAll('input').find(node=>node.type==='number');assert.equal(duration.min,1);duration.value='1';duration.handlers.input();const current=h.rpc.shift();h.reply(current,1);h.reply(old,90);assert.equal(duration.value,'1');assert.equal(dialog.querySelectorAll('button')[0].disabled,false,'Late old duration reply ignored');
}
{
 const h=popupHarness({pending:true});assert.equal(h.get('focus-dialog').open,false);assert.equal(h.rpc.length,0,'Recovered pending save prevents deep-link popup');
}
console.log('Authenticated popup controller passed: deep-link read-only load, explicit skip confirmation, current-slot checks, duration1, stale replies, meal same-day, existing outbox and recovery.');

{
 const h=popupHarness({skipped:true}),dialog=h.get('focus-dialog'),apply=dialog.querySelectorAll('button')[0];
 assert.equal(dialog.open,true);assert.equal(apply.textContent,'Add to day');assert.equal(apply.disabled,true);
 const cardAdd=h.get('stops').querySelectorAll('button')[0];assert.equal(cardAdd.textContent,'Add to day');
 assert.equal(h.rpc.length,1);assert.equal(h.rpc[0].kind,'choices','Add back checks existing record availability without writing');
 h.reply(h.rpc.shift());const nextDay=dialog.querySelectorAll('input').find(node=>node.type==='radio'&&node.value==='2030-01-02');nextDay.handlers.change();
 apply.handlers.click();const call=h.rpc.shift();assert.equal(call.kind,'save');assert.deepEqual(JSON.parse(JSON.stringify(call.request.action.operations)),[{id:'synthetic-stop',kind:'restore',date:'2030-01-02',start:'12:00',minutes:90}]);
 assert.equal(h.storage.size,1,'Atomic restore uses the durable outbox');assert.equal(dialog.open,false);
 const request=JSON.stringify(call.request);call.failure({message:'uncertain'});h.get('retry').handlers.click();assert.equal(JSON.stringify(h.rpc.shift().request),request,'Uncertain restore retries the exact same transaction');
}
{
 const h=popupHarness({skipped:true,lang:'zh'}),dialog=h.get('focus-dialog');assert.equal(h.get('stops').querySelectorAll('button')[0].textContent,'加入行程');assert.equal(dialog.querySelectorAll('button')[0].textContent,'加入行程');
 h.rpc.shift().failure({message:'choices_adapter_unavailable'});const apply=dialog.querySelectorAll('button')[0];assert.equal(apply.disabled,true);apply.handlers.click();assert.equal(h.rpc.length,0);assert.equal(h.storage.size,0,'Unavailable choices never fabricate a slot or write');
}
{
 const h=popupHarness({skipped:true}),dialog=h.get('focus-dialog'),call=h.rpc.shift();
 call.success({v:1,trip:'demo',sourceRevision:h.model.sourceRevision,id:'synthetic-stop',minutes:90,dates:[{date:'2030-01-01',times:[],blocked:'city'}]});
 const apply=dialog.querySelectorAll('button')[0];assert.equal(apply.disabled,true);apply.handlers.click();assert.equal(h.rpc.length,0,'No safe slots means no restore');
}
{
 const h=popupHarness({skipped:true,pending:true});assert.equal(h.get('focus-dialog').open,false);assert.equal(h.rpc.length,0);
}
{
 const h=popupHarness({skipped:true,intent:'skip'}),dialog=h.get('focus-dialog');dialog.querySelectorAll('button')[1].handlers.click();
 vm.runInContext("drafts['another-stop']={kind:'skip'}",h.context);h.get('stops').querySelectorAll('button')[0].handlers.click();
 assert.equal(dialog.open,false);assert.equal(h.rpc.length,0);assert.match(h.get('status').textContent,/Save or reload/);assert.equal(vm.runInContext("drafts['another-stop'].kind",h.context),'skip','Opening restore never discards existing drafts');
}
console.log('Optional add-back controller passed: bilingual action, checked date/time, one atomic restore, unavailable/no-slot guards, preserved drafts and pending requests, exact durable retry.');

function visibleCopy(node){return [node.textContent??'',...node.children.flatMap(child=>typeof child==='object'?[visibleCopy(child)]:[String(child)])].join(' ');}
for(const lang of ['en','zh']){
 const warnings=[{code:'planning_mode'},{code:'unverified_opening_hours',id:'synthetic-stop',date:'2030-01-01'},{code:'unknown_travel_time',from:'synthetic-stop',to:'endpoint',date:'2030-01-01'},{code:'estimated_travel_time',from:'synthetic-stop',date:'2030-01-02'},{code:'unknown_private_code',message:['PRIVATE','私密']}];
 const h=popupHarness({evidenceMode:'planning',warnings,lang}),dialog=h.get('focus-dialog'),apply=dialog.querySelectorAll('button')[0];
 assert.equal(h.get('evidence-note').hidden,false);assert.match(visibleCopy(h.get('evidence-note')),lang==='en'?/Planning mode.*Opening hours unverified.*Travel time unknown/:/规划模式.*开放时间未核实.*交通时间未知/);assert.doesNotMatch(visibleCopy(h.get('evidence-note')),/PRIVATE|私密/);
 assert.match(apply.textContent,lang==='en'?/Save plan/:/保存计划/);assert.equal(apply.disabled,true);h.reply(h.rpc.shift());
 assert.match(visibleCopy(dialog),lang==='en'?/Possible times · estimates/:/可能时段 · 估算/);assert.doesNotMatch(visibleCopy(dialog),/Times include travel and fixed commitments|时段已检查交通及固定安排/);assert.match(visibleCopy(dialog),lang==='en'?/Travel time unknown/:/交通时间未知/);
 const nextDay=dialog.querySelectorAll('input').find(node=>node.type==='radio'&&node.value==='2030-01-02');nextDay.handlers.change();assert.match(visibleCopy(dialog),lang==='en'?/Travel time estimated/:/交通时间为估算/);assert.doesNotMatch(visibleCopy(dialog),/Travel time unknown|交通时间未知/);
 apply.handlers.click();const save=h.rpc.shift();assert.equal(save.kind,'save');assert.deepEqual(JSON.parse(JSON.stringify(save.request.action.operations[0])),{id:'synthetic-stop',kind:'time',date:'2030-01-02',start:'12:00',minutes:90});
 save.success({v:1,trip:'demo',transaction:save.request.attempt,status:'committed',revision:'b'.repeat(64),currentRevision:'b'.repeat(64)});const reload=h.rpc.shift();assert.equal(reload.kind,'load');reload.success(JSON.parse(JSON.stringify(h.model)));assert.match(h.get('status').textContent,lang==='en'?/Plan saved and read back.*unverified/:/计划已保存.*未经核实/);assert.equal(h.storage.size,0,'Planning display preserves exact existing acknowledged-save outbox semantics');
}
{
 const h=popupHarness({evidenceMode:'planning',skipped:true}),dialog=h.get('focus-dialog');h.rpc.shift().success({v:1,trip:'demo',evidenceMode:'planning',warnings:[{code:'unknown_travel_time',id:'synthetic-stop'}],sourceRevision:h.model.sourceRevision,id:'synthetic-stop',minutes:90,dates:[{date:'2030-01-01',times:[],blocked:'conflict'}]});const apply=dialog.querySelectorAll('button')[0];assert.equal(apply.disabled,true);apply.handlers.click();assert.equal(h.rpc.length,0,'Planning warnings do not bypass hard conflicts or invent usable times');
}
{
 const h=popupHarness({evidenceMode:'verified'}),dialog=h.get('focus-dialog');h.reply(h.rpc.shift());assert.equal(h.get('evidence-note').hidden,true);assert.match(visibleCopy(dialog),/Times include travel and fixed commitments/);assert.doesNotMatch(visibleCopy(dialog),/Planning mode/);
}
console.log('Planning-mode editor presentation passed: bilingual source warnings and estimated-time language, day-scoped notices, unchanged durable save/read-back, verified-mode compatibility and hard conflict refusal.');

for(const lang of ['en','zh']){const h=popupHarness({embedded:true,lang}),dialog=h.get('focus-dialog');assert.equal(dialog.open,true);assert.equal(h.context.document.documentElement['data-embedded'],'');h.reply(h.rpc.shift());dialog.querySelectorAll('button')[0].handlers.click();const save=h.rpc.shift();assert.equal(save.kind,'save');assert.equal(dialog.open,false);save.failure({message:'unconfirmed'});assert.equal(h.get('retry').hidden,false);h.get('retry').handlers.click();assert.deepEqual(h.rpc.shift().request,save.request,'Embedded editing keeps exact durable retries');}
console.log('Embedded focus mode retains bilingual checked choices and durable retry recovery.');
for(const intent of ['skip','restore']){
 const h=popupHarness({embedded:true,bridge:true,intent,skipped:intent==='restore'}),token='a'.repeat(36),origin='http://127.0.0.1:8082',command={v:1,type:'execute-schedule-action',bridge:token};
 assert.equal(h.rpc.length,0,'Bridge GET only reads and announces readiness; it never saves');assert.equal(h.get('focus-dialog').open,false);assert.equal(h.messages.at(-1).value.state,'ready');
 for(const event of [{source:{},origin,data:command},{source:h.top,origin:'https://evil.invalid',data:command},{source:h.top,origin,data:{...command,bridge:'b'.repeat(36)}},{source:h.top,origin,data:{...command,operations:[]}}])h.events.message(event);
 assert.equal(h.rpc.length,0,'Wrong source/origin/nonce/extra fields never write');
 h.events.message({source:h.top,origin,data:command});const save=h.rpc.shift();assert.equal(save.kind,'save');assert.equal(save.request.action.operations[0].kind,intent==='restore'?'unschedule':intent);
 if(intent==='restore')assert.deepEqual(JSON.parse(JSON.stringify(save.request.action.operations[0])),{id:'synthetic-stop',kind:'unschedule'});
 h.events.message({source:h.top,origin,data:command});assert.equal(h.rpc.length,0,'Duplicate command cannot create another attempt');
 save.failure({message:'uncertain'});assert.equal(h.messages.at(-1).value.state,'recovery');assert.equal(h.storage.size,1);h.get('retry').handlers.click();const retry=h.rpc.shift();assert.deepEqual(retry.request,save.request,'Unconfirmed direct action retries the same outbox request');
 retry.success({v:1,trip:'demo',transaction:save.request.attempt,status:'committed',revision:'b'.repeat(64),currentRevision:'b'.repeat(64)});assert.notEqual(h.messages.at(-1).value.state,'saved','Save acknowledgement alone is insufficient before fresh reread');const reload=h.rpc.shift();reload.success(JSON.parse(JSON.stringify(h.model)));assert.equal(h.messages.at(-1).value.state,'saved');assert.equal(h.storage.size,0);
}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'skip',pending:true});assert.equal(h.messages.at(-1).value.state,'recovery');h.events.message({source:h.top,origin:'http://127.0.0.1:8082',data:{v:1,type:'execute-schedule-action',bridge:'a'.repeat(36)}});assert.equal(h.rpc.length,0,'An existing unresolved outbox blocks a fresh direct action');
}
console.log('Direct skip/Revert bridge passed: read-only GET, trusted explicit command, nonce/source/origin guards, one retained-slot operation, recovery and fresh-read acknowledgement.');

{const h=popupHarness({embedded:true,unscheduled:true}),dialog=h.get('focus-dialog');h.reply(h.rpc.shift());const start=dialog.querySelectorAll('select')[0],apply=dialog.querySelectorAll('button')[0];assert.equal(start.value,'');assert.equal(apply.disabled,true,'An unscheduled attraction has no preselected time');start.value='13:00';start.handlers.change();assert.equal(apply.disabled,false);apply.handlers.click();const save=h.rpc.shift();assert.equal(save.request.action.operations[0].kind,'time');assert.equal(save.request.action.operations[0].start,'13:00');}
console.log('Restored unscheduled attraction requires an explicitly selected time before assignment.');

function batchMessage(h,overrides={}){return {v:1,type:'sync-schedule-batch',bridge:'a'.repeat(36),attempt:'synthetic-parent-batch-0001',operations:[{id:'synthetic-stop',kind:'time',date:'2030-01-01',start:'13:00',minutes:60}],originals:[{id:'synthetic-stop',date:'2030-01-01',start:'12:00',minutes:90,skipped:false,unscheduled:false}],...overrides};}
function postBatch(h,value){h.events.message({source:h.top,origin:'http://127.0.0.1:8082',data:value});}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'}),message=batchMessage(h);
 assert.equal(h.rpc.length,0,'Batch GET has no availability calls or writes');assert.equal(h.messages.at(-1).value.state,'ready');assert.equal(h.messages.at(-1).value.supportsBatch,true);
 for(const event of [{source:{},origin:'http://127.0.0.1:8082',data:message},{source:h.top,origin:'https://evil.invalid',data:message},{source:h.top,origin:'http://127.0.0.1:8082',data:{...message,bridge:'b'.repeat(36)}}])h.events.message(event);
 assert.equal(h.rpc.length,0);postBatch(h,message);const save=h.rpc.shift();assert.equal(save.kind,'save');assert.equal(save.request.attempt,message.attempt);assert.equal(save.request.before,h.model.sourceRevision);assert.deepEqual(JSON.parse(JSON.stringify(save.request.action.operations)),message.operations);
 assert.equal(h.storage.size,1);postBatch(h,message);assert.equal(h.rpc.length,0,'In-flight duplicate cannot create another save');
 save.success({v:1,trip:'demo',transaction:message.attempt,status:'committed',revision:'b'.repeat(64),currentRevision:'b'.repeat(64)});
 assert.equal(h.storage.size,1,'Batch outbox survives ACK until fresh read confirms editor state');const reload=h.rpc.shift();assert.equal(reload.kind,'load');reload.failure({message:'read interrupted'});assert.equal(h.storage.size,1);assert.equal(h.messages.at(-1).value.state,'recovery');
 postBatch(h,message);const retry=h.rpc.shift();assert.deepEqual(retry.request,save.request,'Retry after ACK/read failure retains exact original private revision and attempt');retry.success({v:1,trip:'demo',transaction:message.attempt,status:'committed',revision:'b'.repeat(64),currentRevision:'b'.repeat(64)});
 const current={...JSON.parse(JSON.stringify(h.model)),publicRevision:'c'.repeat(64),sourceRevision:'b'.repeat(64)};h.rpc.shift().success(current);assert.equal(h.storage.size,0);const result=h.messages.at(-1).value;assert.equal(result.state,'saved');assert.equal(result.attempt,message.attempt);assert.equal(result.publicRevision,current.publicRevision);assert.equal(result.sourceRevision,current.sourceRevision);
}
for(const mutate of [v=>v.originals[0].start='11:00',v=>v.originals[0].skipped=true,v=>v.originals[0].unscheduled=true,v=>v.originals[0].date='2030-01-02',v=>v.originals[0].minutes=45]){
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'}),message=batchMessage(h);mutate(message);postBatch(h,message);assert.equal(h.messages.at(-1).value.state,'conflict');assert.equal(h.rpc.length,0);assert.equal(h.storage.size,0,'Changed touched source never creates an outbox');
}
for(const override of [{operations:[]},{originals:[]},{operations:[{id:'synthetic-stop',kind:'skip',arbitrary:'forged'}]},{operations:[{id:'synthetic-stop',kind:'time',date:'2030-02-30',start:'12:00',minutes:1}]},{operations:[{id:'synthetic-stop',kind:'time',date:'2030-01-01',start:'25:00',minutes:1}]},{operations:[{id:'synthetic-stop',kind:'time',date:'2030-01-01',start:'12:00',minutes:0}]},{operations:Array.from({length:101},()=>({id:'synthetic-stop',kind:'skip'}))}]){
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'});postBatch(h,batchMessage(h,override));assert.equal(h.messages.at(-1).value.state,'recovery');assert.equal(h.rpc.length,0);assert.equal(h.storage.size,0);
}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'}),message=batchMessage(h);postBatch(h,message);const saved=h.rpc.shift().request;
 const recovered=popupHarness({embedded:true,bridge:true,intent:'batch',savedRequest:JSON.parse(JSON.stringify(saved))});vm.runInContext("model.plan[0].start='13:00';model.sourceRevision='b'.repeat(64)",recovered.context);
 assert.equal(recovered.messages.at(-1).value.state,'recovery');postBatch(recovered,{...message,attempt:'different-parent-attempt-0001'});assert.equal(recovered.rpc.length,0,'An unrelated pending request cannot be replaced');postBatch(recovered,message);assert.deepEqual(JSON.parse(JSON.stringify(recovered.rpc.shift().request)),JSON.parse(JSON.stringify(saved)),'Recreated iframe retries the exact stored request before comparing old original values');
}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'batch',meal:true}),message=batchMessage(h,{operations:[{id:'synthetic-stop',kind:'skip'}]});postBatch(h,message);assert.equal(h.messages.at(-1).value.state,'conflict');assert.equal(h.rpc.length,0,'Meals cannot be skipped');
 const g=popupHarness({embedded:true,bridge:true,intent:'batch',meal:true});postBatch(g,batchMessage(g,{operations:[{id:'synthetic-stop',kind:'time',date:'2030-01-02',start:'12:00',minutes:60}]}));assert.equal(g.messages.at(-1).value.state,'conflict');assert.equal(g.rpc.length,0,'Meals cannot cross dates');
}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'});vm.runInContext("model.fixed.push('synthetic-stop')",h.context);postBatch(h,batchMessage(h));assert.equal(h.messages.at(-1).value.state,'conflict');assert.equal(h.rpc.length,0);
}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'});vm.runInContext("model.plan.push({...model.plan[0],id:'second-stop',start:'15:00'});model.stops.push({...model.stops[0],id:'second-stop'})",h.context);
 const message=batchMessage(h);message.operations.push({id:'second-stop',kind:'skip'});message.originals.push({...message.originals[0],id:'second-stop',start:'15:00'});postBatch(h,message);const save=h.rpc.shift();assert.equal(save.kind,'save');assert.equal(save.request.action.operations.length,2);assert.equal(h.rpc.length,0,'Multiple local edits use one atomic server request');
}
console.log('Local-draft batch bridge passed: read-only startup, exact trusted parent command, 100-operation bound, touched-source conflict checks, fixed/meal guards, one batch, durable parent attempt and exact retry across ACK/read failure and iframe recreation.');

for(const cancelStatus of ['aborted','not_saved']){
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'}),message=batchMessage(h);postBatch(h,message);h.rpc.shift().failure({message:'Known constraint rejected this batch'});
 assert.equal(h.messages.at(-1).value.state,'recovery');assert.equal(h.storage.size,1);h.get('discard').handlers.click();const cancel=h.rpc.shift();assert.equal(cancel.kind,'cancel');assert.equal(cancel.request.attempt,message.attempt);
 cancel.success({v:1,trip:'demo',transaction:message.attempt,status:cancelStatus});const cancelled=h.messages.at(-1).value;assert.equal(cancelled.state,'cancelled');assert.equal(cancelled.attempt,message.attempt);assert.equal(cancelled.cancelStatus,cancelStatus);assert.equal(h.storage.size,0);
 assert.equal(h.rpc[0].kind,'load');h.rpc.shift().success(JSON.parse(JSON.stringify(h.model)));assert.equal(h.messages.at(-1).value.state,'ready');
 const corrected=batchMessage(h,{attempt:'synthetic-corrected-batch-0002',operations:[{id:'synthetic-stop',kind:'time',date:'2030-01-01',start:'13:00',minutes:45}]});postBatch(h,corrected);const save=h.rpc.shift();assert.equal(save.kind,'save');assert.equal(save.request.attempt,corrected.attempt,'Successful not-saved cancellation unlocks a new corrected batch');
}
{
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'}),message=batchMessage(h);postBatch(h,message);const first=h.rpc.shift();first.failure({message:'Outcome unknown'});h.get('discard').handlers.click();const cancel=h.rpc.shift();
 cancel.success({v:1,trip:'demo',transaction:message.attempt,status:'committed',revision:'b'.repeat(64),currentRevision:'b'.repeat(64)});assert.notEqual(h.messages.at(-1).value.state,'cancelled','Cancellation cannot mislabel a transaction that committed');assert.equal(h.storage.size,1,'Committed cancellation retains exact recovery until fresh read');
 h.rpc.shift().success({...JSON.parse(JSON.stringify(h.model)),sourceRevision:'b'.repeat(64),publicRevision:'c'.repeat(64)});assert.equal(h.messages.at(-1).value.state,'saved');assert.equal(h.messages.at(-1).value.attempt,message.attempt);assert.equal(h.storage.size,0);
}
for(const bad of ['failure','wrong-attempt','wrong-status']){
 const h=popupHarness({embedded:true,bridge:true,intent:'batch'}),message=batchMessage(h);postBatch(h,message);h.rpc.shift().failure({message:'Outcome unknown'});h.get('discard').handlers.click();const cancel=h.rpc.shift();
 if(bad==='failure')cancel.failure({message:'Cancellation uncertain'});else cancel.success({v:1,trip:'demo',transaction:bad==='wrong-attempt'?'unrelated-attempt':message.attempt,status:bad==='wrong-status'?'unknown':'not_saved'});
 assert.ok(h.messages.every(item=>item.value.state!=='cancelled'));assert.equal(h.storage.size,1,'Unconfirmed cancellation never discards the exact original request');postBatch(h,message);assert.equal(h.rpc.shift().kind,'save','Same original attempt remains retryable after unconfirmed cancellation');
}
console.log('Batch cancellation recovery passed: rejected→coordinator-confirmed not-saved→fresh corrected batch, committed-cancel ACK recovery, and failed/mismatched cancellation retains the original attempt.');
