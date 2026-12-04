const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {factory}=require('../scripts/schedule-source.cjs'),{fixture}=require('./test-schedule-source.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const html=fs.readFileSync(path.resolve(__dirname,'../itinerary-editor/ImmediateEditor.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('<?!= JSON.stringify(trip) ?>','"example"');
function harness(seed=new Map(),flex=false){
 class Element{
  constructor(tag='div'){this.tag=tag;this.children=[];this.handlers={};this._value='';this.hidden=false;this.disabled=false;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;this._value='';}
  get options(){return this.children;}
  get value(){return this._value|| (this.tag==='select'?this.children[0]?.value||'':'');}set value(value){this._value=value;}
  addEventListener(event,handler){this.handlers[event]=handler;}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(selector.split(',').includes(child.tag)?[child]:[]),...child.querySelectorAll(selector)]);}
  reportValidity(){return true;}
  setAttribute(key,value){this[key]=value;}
 }
 const elements=new Map(),rpc=[],state={storageFailure:false};const element=id=>{if(!elements.has(id))elements.set(id,new Element(id==='day'?'select':'div'));return elements.get(id);};
 const context=vm.createContext({document:{documentElement:{},getElementById:element,createElement:tag=>new Element(tag)},window:{addEventListener(){}},localStorage:{getItem:key=>{if(state.storageFailure)throw Error('unavailable');return seed.get(key)||null;},setItem:(key,value)=>{if(state.storageFailure)throw Error('unavailable');seed.set(key,value);},removeItem:key=>{if(state.storageFailure)throw Error('unavailable');seed.delete(key);}},crypto:{randomUUID:()=> 'synthetic-browser-save-0001'},confirm:()=>true,
  google:{script:{run:{withSuccessHandler(success){return {withFailureHandler(failure){return {getImmediateEditor:trip=>rpc.push({kind:'get',trip,success,failure}),saveImmediateEditor:request=>rpc.push({kind:'save',request:clone(request),success,failure}),cancelImmediateEditor:request=>rpc.push({kind:'cancel',request:clone(request),success,failure})};}};}}}}
 });
 vm.runInContext(script,context);
 const model={...(flex?require('../scripts/schedule-flex.cjs').factory('example',true).describe(require('./test-schedule-flex.cjs').fixture()):factory('example',true).describe(fixture())),actorKey:'synthetic-actor-hash',history:[]};
 rpc.shift().success(clone(model));
 return {context,elements,element,rpc,seed,state,model};
}
function draft(h){const input=h.element('stops').querySelectorAll('input')[0];input.value='09:30';input.handlers.input();assert.equal(h.element('save').disabled,false);h.element('save').handlers.click();return h.rpc.shift();}
{
 const h=harness(),save=draft(h);assert.equal(save.kind,'save');assert.equal(h.seed.size,1,'Persist exact command before transmission');assert.equal(h.element('save').disabled,true);
 save.failure({message:'Network timeout'});assert.equal(h.element('retry').hidden,false);h.element('retry').handlers.click();const retry=h.rpc.shift();assert.deepEqual(retry.request,save.request,'Unknown result retries the exact immutable command');
 retry.success({v:1,trip:'example',transaction:save.request.attempt,status:'committed',revision:'new',currentRevision:'new'});assert.equal(h.seed.size,0);assert.equal(h.rpc.shift().kind,'get','Always reread source after acknowledged commit');
}
{
 const h=harness(),save=draft(h);save.success({v:1,trip:'example',transaction:'wrong',status:'committed'});assert.equal(h.seed.size,1,'Unrelated ACK cannot clear outbox');assert.equal(h.element('retry').hidden,false);
 const reloaded=harness(h.seed);assert.equal(reloaded.element('retry').hidden,false);reloaded.element('retry').handlers.click();assert.deepEqual(reloaded.rpc.shift().request,save.request,'Reload recovers same request ID and body');
}
{
 const h=harness();h.element('language').handlers.click();assert.equal(h.element('title').textContent,'调整行程时间');assert.equal(h.element('language').textContent,'English');
 h.state.storageFailure=true;const first=h.element('stops').querySelectorAll('input')[0];first.value='09:30';first.handlers.input();h.element('save').handlers.click();assert.equal(h.rpc.length,0,'No write if recovery command cannot be persisted');assert.equal(h.element('save').disabled,true);
}
{
 const h=harness(),save=draft(h);save.failure({message:'Disconnected'});h.element('discard').handlers.click();const cancel=h.rpc.shift();assert.equal(cancel.kind,'cancel');assert.equal(h.seed.size,1,'Keep outbox until cancellation is acknowledged');cancel.success({v:1,trip:'example',transaction:save.request.attempt,status:'aborted'});assert.equal(h.seed.size,0);assert.equal(h.rpc.shift().kind,'get');
}
{
 const h=harness(new Map(),true),card=h.element('stops').children[0],toggle=card.querySelectorAll('button')[0];toggle.handlers.click();h.element('save').handlers.click();const save=h.rpc.shift();assert.deepEqual(save.request.action.operations,[{id:h.model.plan[0].id,kind:'skip'}]);
}
{
 const h=harness(new Map(),true),selector=h.element('stops').querySelectorAll('select')[0];selector.value=h.model.plan[3].date;selector.handlers.change();h.element('save').handlers.click();const save=h.rpc.shift();assert.equal(save.request.action.operations[0].date,h.model.plan[3].date);assert.equal(save.request.action.operations[0].kind,'time');
 assert.equal(h.element('stops').querySelectorAll('select').length,1,'Meals never offer day selection');
}

assert.match(html,/font-weight:700/);assert.match(html,/prefers-color-scheme:dark/);assert.match(html,/type==='number'/);
console.log('Immediate editor client passed: bilingual controls, persistent per-authenticated-editor outbox, exact retries, ACK identity, reload recovery, storage refusal and fresh read after save. Rendered browser QA is separate.');
