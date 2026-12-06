const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('../itinerary-editor/node_modules/jsdom');
const html=fs.readFileSync(__dirname+'/../itinerary-editor/ImmediateEditor.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('<?!= JSON.stringify(trip) ?>','"sample"');
const token='a'.repeat(36),origin='http://127.0.0.1:8082',clone=value=>JSON.parse(JSON.stringify(value));
function harness({kind='attraction',skipped=false,unscheduled=false,pending=false,storageFailure=false,fixed=false,canEdit=true}={}){
 const dom=new JSDOM(html.replace(/<script id="focus-config"[^]*?<\/script>/,'<script id="focus-config" type="application/json">{}</script>'),{runScripts:'outside-only',url:'https://n-synthetic-script.googleusercontent.com/'}),w=dom.window;
 w.document.getElementById('focus-config').textContent=JSON.stringify({stop:'selected',intent:'time',lang:'en',embedded:true,bridge:token,parent:origin});
 const rpc=[],messages=[],storage=new Map(),model={v:1,trip:'sample',mode:'flexible',sourceRevision:'a'.repeat(64),actorKey:'synthetic-actor',fixed:fixed?['selected']:[],history:[],evidenceMode:'planning',warnings:[{code:'unverified_opening_hours',id:'selected',date:'2030-01-01'}],plan:[{id:'selected',date:'2030-01-01',start:'12:00',minutes:60,skipped,unscheduled}],stops:[{id:'selected',date:'2030-01-01',title:['Synthetic stop','示例'],kind:kind==='attraction'?'flexible':kind,sourceKind:kind,canEdit,minimumMinutes:1,windows:[{date:'2030-01-01',start:'09:00',end:'22:00'},{date:'2030-01-02',start:'09:00',end:'22:00'}]}]};
 if(pending)storage.set('emilie-schedule-outbox-v1:sample:synthetic-actor',JSON.stringify({v:1,trip:'sample',attempt:'pending-synthetic-0001'}));
 Object.defineProperty(w,'localStorage',{value:{getItem:key=>{if(storageFailure)throw Error('blocked');return storage.get(key)||null;},setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}});
 w.confirm=()=>true;w.postMessage=(value,target)=>messages.push({value:clone(value),target});
 w.google={script:{run:{withSuccessHandler(success){return {withFailureHandler(failure){const call=kind=>request=>rpc.push({kind,request:clone(request),success,failure});return {getImmediateEditor:call('load'),getImmediateChoices:call('choices'),saveImmediateEditor:call('save'),cancelImmediateEditor:call('cancel')};}};}}}};
 w.eval(script+'\nwindow.testBridgeChange=kind=>{if(kind==="revision")model.sourceRevision="b".repeat(64);else drafts.selected={kind:"time"};};');assert.equal(rpc.length,1);assert.equal(rpc[0].kind,'load');rpc.shift().success(clone(model));
 const command=(data,options={})=>w.dispatchEvent(new w.MessageEvent('message',{data:{v:1,bridge:token,...data},origin:options.origin||origin,source:options.source||w}));
 const check=(serial=1,fields={})=>command({type:'check-schedule-time',serial,date:'2030-01-01',start:'13:00',minutes:45,...fields});
 const reply=(call,extra={})=>call.success({v:1,trip:'sample',sourceRevision:model.sourceRevision,id:'selected',minutes:call.request.minutes,dates:[{date:'2030-01-01',times:['12:00','13:00']},{date:'2030-01-02',times:['13:00']}],...extra});
 return {w,dom,model,rpc,messages,storage,command,check,reply,last:()=>messages.at(-1).value,close:()=>dom.window.close()};
}
{
 const h=harness();assert.equal(h.rpc.length,0,'GET readiness never checks or saves');assert.equal(h.last().state,'ready');assert.equal(h.last().supportsTime,true);assert.deepEqual(h.last().editable,{date:'2030-01-01',start:'12:00',minutes:60,unscheduled:false,canMove:true,minimumMinutes:1});assert.equal(h.last().planning,true);assert.ok(h.last().warnings.length);assert.equal(h.messages.at(-1).target,origin);
 const input={type:'check-schedule-time',serial:1,date:'2030-01-01',start:'13:00',minutes:45};
 for(const options of [{origin:'https://evil.invalid'},{source:{}}])h.command(input,options);
 for(const fields of [{bridge:'b'.repeat(36)},{extra:true},{serial:0},{serial:1.5},{serial:'1'}])h.command({...input,...fields});
 assert.equal(h.rpc.length,0,'Wrong source/origin/nonce or malformed envelope cannot dispatch');
 let serial=1;for(const fields of [{date:'2030-02-30'},{date:20300101},{start:'24:00'},{start:1300},{minutes:'45'},{minutes:0},{minutes:1440}]){h.check(serial++,fields);assert.equal(h.last().valid,false);assert.equal(h.rpc.length,0);}
 h.command({type:'save-schedule-time',serial:serial-1});assert.equal(h.rpc.length,0,'No save without a valid check');
 h.check(serial);const first=h.rpc.shift();assert.equal(first.kind,'choices');assert.deepEqual(first.request,{v:1,trip:'sample',before:'a'.repeat(64),id:'selected',minutes:45});h.check(serial);assert.equal(h.rpc.length,0,'Duplicate checks do not dispatch');
 h.check(++serial,{start:'12:00'});const second=h.rpc.shift();h.reply(first);assert.notEqual(h.last().valid,true,'Superseded responses cannot validate a draft');h.reply(second);assert.equal(h.last().valid,true);assert.deepEqual(h.last().times,['12:00','13:00']);assert.equal(h.storage.size,0,'Checking remains read-only');
 h.command({type:'save-schedule-time',serial:serial-1});assert.equal(h.rpc.length,0);h.command({type:'save-schedule-time',serial,extra:true});assert.equal(h.rpc.length,0);
 h.command({type:'save-schedule-time',serial});const save=h.rpc.shift();assert.equal(save.kind,'save');assert.deepEqual(save.request.action.operations,[{id:'selected',kind:'time',date:'2030-01-01',start:'12:00',minutes:45}]);assert.equal(h.storage.size,1);
 h.command({type:'save-schedule-time',serial});h.check(++serial);assert.equal(h.rpc.length,0,'A started bridge cannot create a second save/check');
 save.failure({message:'unconfirmed'});assert.equal(h.last().state,'recovery');h.w.document.getElementById('retry').click();const retry=h.rpc.shift();assert.deepEqual(retry.request,save.request,'Recovery retries the exact persisted request');
 retry.success({v:1,trip:'sample',transaction:save.request.attempt,status:'committed',revision:'b'.repeat(64),currentRevision:'b'.repeat(64)});assert.notEqual(h.last().state,'saved');const reload=h.rpc.shift();assert.equal(reload.kind,'load');reload.success(clone(h.model));assert.equal(h.last().state,'saved','Saved requires acknowledged commit and fresh read');h.close();
}
for(const options of [{pending:true},{storageFailure:true},{fixed:true},{canEdit:false}]){
 const h=harness(options);assert.equal(h.last().state,'recovery');h.check();assert.equal(h.rpc.length,0);h.command({type:'save-schedule-time',serial:1});assert.equal(h.rpc.length,0);h.close();
}
for(const kind of ['lunch','dinner','rest']){
 const h=harness({kind});assert.equal(h.last().editable.canMove,false);h.check(1,{date:'2030-01-02'});assert.equal(h.rpc.length,0,'Meals/rest never move across days');h.close();
}
for(const options of [{skipped:true},{unscheduled:true}]){
 const h=harness(options);assert.equal(h.last().editable.start,'');assert.equal(h.last().editable.unscheduled,true);h.check();h.reply(h.rpc.shift());h.command({type:'save-schedule-time',serial:1});assert.equal(h.rpc.shift().request.action.operations[0].kind,options.skipped?'restore':'time');h.close();
}
for(const extra of [{sourceRevision:'b'.repeat(64)},{trip:'wrong'},{id:'wrong'},{minutes:46},{dates:[{date:'2030-01-01',times:['25:00','13:00']}]},{dates:[{date:'2030-01-01',times:['12:00']}]}]){
 const h=harness();h.check();h.reply(h.rpc.shift(),extra);assert.equal(h.last().valid,false);h.command({type:'save-schedule-time',serial:1});assert.equal(h.rpc.length,0,'Malformed/stale/unavailable choices never save');h.close();
}
{
 const h=harness();h.check();h.reply(h.rpc.shift());h.check(2,{start:'14:00'});h.command({type:'save-schedule-time',serial:1});assert.equal(h.rpc.length,1,'A newer check immediately invalidates the old checked draft');h.rpc.shift().failure({message:'private details'});assert.equal(h.last().valid,false);assert.ok(!JSON.stringify(h.last()).includes('private details'));h.command({type:'save-schedule-time',serial:2});assert.equal(h.rpc.length,0);h.close();
}
for(const change of ['revision','draft']){
 const h=harness();h.check();h.reply(h.rpc.shift());h.w.testBridgeChange(change);h.command({type:'save-schedule-time',serial:1});assert.equal(h.rpc.length,0,'Changed model or recovery drafts invalidate a checked save');assert.equal(h.last().state,'recovery','Rejected checked saves expose recovery rather than leaving the parent saving');h.close();
}
console.log('Child time bridge passed: read-only readiness/checks, exact messages, source/origin/nonce/serial guards, checked-only one-shot saves, stale response rejection, same-day meals/rest, explicit skipped/unscheduled assignment and exact durable recovery. DOM only.');
