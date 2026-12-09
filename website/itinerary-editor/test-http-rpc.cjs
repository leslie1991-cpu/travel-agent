'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
function run(){
 const state={active:'owner@example.invalid',effective:'owner@example.invalid',calls:[],failure:null};
 const properties={EDITOR_EDITORS:'["owner@example.invalid"]'};
 const context=vm.createContext({
  PropertiesService:{getScriptProperties:()=>({getProperty:key=>properties[key]??null})},
  Session:{getActiveUser:()=>({getEmail:()=>state.active}),getEffectiveUser:()=>({getEmail:()=>state.effective})},
  Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})},
  ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:type=>({type,text})})}
 });
 vm.runInContext(source,context);
 const model={sourceRevision:'a'.repeat(64),evidenceMode:'planning',warnings:[{code:'unknown_travel_time',date:'2099-01-01'}],mode:'flexible',fixed:['flight'],stops:[{id:'museum',windows:[{date:'2099-01-01',start:'09:00',end:'18:00'}]}],plan:[{id:'museum',date:'2099-01-01',start:'10:00',minutes:60,skipped:false}],actorKey:'server-derived-only',history:[]};
 context.getImmediateEditor=trip=>{state.calls.push(['get',trip]);if(state.failure)throw state.failure;return copy(model);};
 context.saveImmediateEditor=request=>{state.calls.push(['save',copy(request)]);if(state.failure)throw state.failure;return{v:1,trip:request.trip,status:'committed',transaction:request.attempt};};
 const event=value=>({postData:{type:'application/json; charset=utf-8',contents:JSON.stringify(value)}});
 const post=value=>{const reply=context.doPost(event(value));assert.equal(reply.type,'application/json');return JSON.parse(reply.text);};
 const request={v:1,trip:'demo',attempt:'synthetic-request-0001',before:'a'.repeat(64),action:{kind:'apply',operations:[{id:'museum',kind:'time',date:'2099-01-01',start:'10:30',minutes:1}]}};
 // Authentication precedes both attacker body access and any source operation.
 for(const identity of ['', 'other@example.invalid']){
  state.active=identity;let parsed=false;
  const reply=context.doPost({get postData(){parsed=true;throw Error('Body must not be read');}});
  assert.equal(JSON.parse(reply.text).error,'unauthorized');assert.equal(parsed,false);
 }
 state.active='owner@example.invalid';state.effective='other@example.invalid';assert.equal(post({}).error,'unauthorized');
 state.effective=state.active;properties.EDITOR_EDITORS='not json';assert.equal(post({}).error,'unauthorized');properties.EDITOR_EDITORS='["owner@example.invalid"]';assert.deepEqual(state.calls,[]);
 // HTTP getEditor intentionally invokes the immediate adapter, never the queue.
 assert.deepEqual(post({v:1,action:'getEditor',trip:'demo'}),{v:1,ok:true,result:model});
 const choices=post({v:1,action:'choices',trip:'demo'});assert.equal(choices.ok,true);assert.deepEqual(choices.result.stops,model.stops);assert.equal(choices.result.evidenceMode,'planning');assert.deepEqual(choices.result.warnings,model.warnings);assert.ok(!('actorKey' in choices.result));assert.ok(!('history' in choices.result));
 assert.equal(post({v:1,action:'apply',request}).ok,true);assert.deepEqual(state.calls.at(-1),['save',request]);
 assert.equal(post({v:1,action:'apply',request}).result.transaction,request.attempt,'Identical retry forwards identical transaction identity');
 const undo={...copy(request),attempt:'synthetic-request-0002',action:{kind:'undo',transaction:request.attempt}};
 assert.equal(post({v:1,action:'undo',request:undo}).ok,true);assert.deepEqual(state.calls.at(-1),['save',undo]);
 // Restore targets are optional only as one complete strict group; identity stays unchanged.
 for(const operation of [{id:'museum',kind:'restore'},{id:'museum',kind:'restore',date:'2099-01-02',start:'11:00',minutes:1}]){
  const restored={...copy(request),action:{kind:'apply',operations:[operation]}};assert.equal(post({v:1,action:'apply',request:restored}).ok,true);assert.deepEqual(state.calls.at(-1),['save',restored]);
 }
 const restoreBase={id:'museum',kind:'restore',date:'2099-01-02',start:'11:00',minutes:1};
 for(const change of [r=>delete r.date,r=>delete r.start,r=>delete r.minutes,r=>r.minutes=0,r=>r.minutes=1.5,r=>r.minutes=1440,r=>r.date=12,r=>r.start='24:00',r=>r.kind='skip',r=>r.workbook='forged']){
  const operation={...restoreBase};change(operation);const before=state.calls.length;assert.equal(post({v:1,action:'apply',request:{...copy(request),action:{kind:'apply',operations:[operation]}}}).error,'invalid_request');assert.equal(state.calls.length,before);
 }
 // Unknown fields/actions and forged identity/source selectors never dispatch.
 const baseline=state.calls.length;
 const bad=[null,[],{}, {v:2,action:'getEditor',trip:'demo'}, {v:1,action:'setup',trip:'demo'}, {v:1,action:'getEditor',trip:'demo',actor:'owner@example.invalid'}, {v:1,action:'getEditor',trip:'demo',workbook:'injected'}, {v:1,action:'getEditor',trip:'../japan'}, {v:1,action:'apply',request:undo}, {v:1,action:'undo',request}, {v:1,action:'apply',request:{...request,email:'owner@example.invalid'}}, {v:1,action:'apply',request:{...request,before:'invalid'}}, {v:1,action:'apply',request:{...request,attempt:'short'}}];
 for(const item of bad)assert.equal(post(item).error,'invalid_request');
 for(const mutate of [r=>r.action.operations=[],r=>r.action.operations=Array.from({length:101},()=>({id:'museum',kind:'skip'})),r=>r.action.operations.push(copy(r.action.operations[0])),r=>r.action.operations[0].minutes=0,r=>r.action.operations[0].minutes=1.5,r=>r.action.operations[0].minutes=1440,r=>r.action.operations[0].start='24:00',r=>r.action.operations[0].date=12,r=>r.action.operations[0].name='rename',r=>r.action.operations[0].kind='delete']){const r=copy(request);mutate(r);assert.equal(post({v:1,action:'apply',request:r}).error,'invalid_request');}
 for(const contents of ['{', 'x'.repeat(32769),JSON.stringify({v:1,action:'getEditor',trip:'demo'})]){
  const reply=context.doPost({postData:{type:contents.startsWith('{"')?'text/plain':'application/json',contents}});assert.equal(JSON.parse(reply.text).error,'invalid_request');
 }
 assert.equal(state.calls.length,baseline);
 // No raw source/error data escapes, even when a commit may have preceded failure.
 state.failure=Error('private@example.invalid raw booking payload TOKEN-PRIVATE');
 const failure=post({v:1,action:'apply',request});assert.deepEqual(failure,{v:1,ok:false,error:'operation_failed',retrySameRequest:true});
 const failedGet=post({v:1,action:'getEditor',trip:'demo'});assert.equal(failedGet.retrySameRequest,false);assert.ok(!JSON.stringify(failedGet).includes('private'));
 console.log('Authenticated editor HTTP RPC passed: identity before input/source, strict bounded actions, unchanged coordinator request/retry/Undo dispatch, safe errors and no setup/actor/source injection. Synthetic transport test only; no Google save claimed.');
}
module.exports={run};if(require.main===module)run();
// Provisioning is an authenticated narrow action, never arbitrary Sheet access.
{
 const ctx=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})},ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:()=>({text})})}});vm.runInContext(source,ctx);ctx.editorOwner_=()=>({});let calls=0;
 const request={v:1,attempt:'synthetic-new-trip-0001',spec:{slug:'example'},newUsers:[]};
 const post=request=>JSON.parse(ctx.doPost({postData:{type:'application/json',contents:JSON.stringify({v:1,action:'createTrip',request})}}).text);
 ctx.createTrip=r=>{calls++;assert.deepEqual(copy(r),request);return {status:'draft'};};assert.equal(post(request).result.status,'draft');
 for(const invalid of [{...request,workbook:'forged'},{...request,attempt:'short'},{...request,newUsers:Array(5).fill({})}])assert.equal(post(invalid).error,'invalid_request');assert.equal(calls,1);
 for(const [message,expected]of [['new_trip_creation_uncertain','new_trip_creation_uncertain'],['new_trip_legacy_attempt_unverified','new_trip_legacy_attempt_unverified'],['new_trip_authority_stale','new_trip_authority_stale'],['new_trip_authority_denied','new_trip_authority_denied'],['private@example.invalid secret token','operation_failed']]){ctx.createTrip=()=>{throw Error(message);};assert.deepEqual(post(request),{v:1,ok:false,error:expected,retrySameRequest:true});}
}
// Admin transport inputs are fixed demo-only IDs; real authorization remains in
// the enrollment functions and cannot be inferred from a selected profile.
{
 const ctx=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})}});vm.runInContext(source,ctx);
 for(const action of ['configureDemo','prepareDemo','activateDemo']){
  const request={v:1,trip:'demo',attempt:'synthetic-enrollment-0001'};
  const event=value=>({postData:{type:'application/json',contents:JSON.stringify(value)}});
  assert.equal(ctx.editorHttpRequest_(event({v:1,action,request})).action,action);
  for(const mutate of [r=>r.trip='japan',r=>r.workbook='forged',r=>r.sourceRevision='a'.repeat(64),r=>r.administrator='forged@example.invalid',r=>r.attempt='short']){const copyRequest=copy(request);mutate(copyRequest);assert.throws(()=>ctx.editorHttpRequest_(event({v:1,action,request:copyRequest})),/invalid_request/);}
 }
}
{
 const ctx=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})},ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:()=>({text})})}});vm.runInContext(source,ctx);ctx.editorOwner_=()=>({});
 const attempt='synthetic-enrollment-0001',request={v:1,trip:'demo',attempt};
 for(const [action,fn] of [['configureDemo','configureDemoEnrollment'],['prepareDemo','prepareDemoEnrollment'],['activateDemo','activateDemoEnrollment']]){
  for(const [message,expected] of [['timeout TOKEN-PRIVATE private@example.invalid','operation_failed'],['enrollment_source_changed','enrollment_source_changed'],['Specified permissions are not sufficient to call SpreadsheetApp.openById. Required permissions: private','google_authorization_required']]){
   let received;ctx[fn]=r=>{received=copy(r);throw Error(message);};const response=JSON.parse(ctx.doPost({postData:{type:'application/json',contents:JSON.stringify({v:1,action,request})}}).text);
   assert.deepEqual(received,request);assert.deepEqual(response,{v:1,ok:false,error:expected,retrySameRequest:true});assert.ok(!JSON.stringify(response).includes('private'));
  }
 }
}
{
 const ctx=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})},ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:()=>({text})})}});vm.runInContext(source,ctx);ctx.editorOwner_=()=>({});let calls=0;
 const request={v:1,trip:'demo',before:'a'.repeat(64),id:'synthetic-lunch',minutes:1};ctx.getImmediateChoices=r=>{calls++;assert.ok(['demo','china'].includes(r.trip));assert.deepEqual(copy(r),{...request,trip:r.trip});return {v:1,dates:[]};};
 const post=r=>JSON.parse(ctx.doPost({postData:{type:'application/json',contents:JSON.stringify({v:1,action:'timeChoices',request:r})}}).text);
 assert.equal(post(request).ok,true);assert.equal(post({...request,trip:'china'}).ok,true);assert.equal(calls,2);
 for(const r of [{v:1,trip:'demo',attempt:'synthetic-admin-attempt'}, {...request,trip:'../japan'},{...request,trip:12},{...request,minutes:0},{...request,workbook:'forged'}])assert.equal(post(r).error,'invalid_request');assert.equal(calls,2);
}
{
 const ctx=vm.createContext({Utilities:{newBlob:text=>({getBytes:()=>Array.from(Buffer.from(text))})},ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:()=>({text})})}});vm.runInContext(source,ctx);ctx.editorOwner_=()=>({});let calls=0;ctx.getDemoSnapshot=r=>{calls++;assert.deepEqual(copy(r),{v:1,trip:'demo'});return {v:1,trip:'demo',data:{trips:{demo:{}}}};};
 const post=request=>JSON.parse(ctx.doPost({postData:{type:'application/json',contents:JSON.stringify({v:1,action:'getDemoSnapshot',request})}}).text);
 assert.equal(post({v:1,trip:'demo'}).ok,true);for(const request of [{v:1,trip:'japan'},{v:1,trip:'demo',workbook:'forged'},{v:2,trip:'demo'}])assert.equal(post(request).error,'invalid_request');assert.equal(calls,1);
}
