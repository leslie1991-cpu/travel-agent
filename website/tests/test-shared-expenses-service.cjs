const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const createLedger=require('../src/shared-expenses.js');
const {check}=require('../scripts/apps-script-syntax.cjs');
const service=fs.readFileSync(path.join(__dirname,'../shared-expenses/Code.gs'),'utf8');
const api=createLedger(),people=[{id:'alex',name:['Alex','阿力']},{id:'bea',name:['Bea','贝儿']}];
const fileId='private-expense-ledger-00001';

function harness(engine=api,serviceSource=service){
 const h={actor:'organizer@example.invalid',effective:null,opens:[],reads:0,writes:0,releases:0,locks:0,locked:false,lockAvailable:true,share:'PRIVATE',mime:'application/json',trashed:false,content:JSON.stringify(engine.initial('example',people)),afterWrite:null,beforeLock:null};
 h.config={example:{fileId,currency:'SGD',organizers:['organizer@example.invalid'],editors:['editor@example.invalid'],viewers:['viewer@example.invalid']}};
 const file={isTrashed:()=>h.trashed,getSharingAccess:()=>h.share,getMimeType:()=>h.mime,getSize:()=>h.content.length,getBlob:()=>({getDataAsString:()=>{h.reads++;return h.content;}}),setContent:content=>{assert.equal(h.locked,true,'Every write must hold the service lock');h.writes++;h.content=content;if(h.afterWrite)h.afterWrite();}};
 h.ctx=vm.createContext({ExpenseLedger:engine,Session:{getActiveUser:()=>({getEmail:()=>h.actor}),getEffectiveUser:()=>({getEmail:()=>h.effective??h.actor})},PropertiesService:{getScriptProperties:()=>({getProperty:key=>key==='EXPENSE_TRIPS'?JSON.stringify(h.config):null})},DriveApp:{Access:{PRIVATE:'PRIVATE'},getFileById:id=>{h.opens.push(id);if(id!==fileId)throw Error('Private backend path');return file;}},LockService:{getScriptLock:()=>({tryLock:()=>{h.locks++;if(h.beforeLock)h.beforeLock();h.locked=h.lockAvailable;return h.lockAvailable;},releaseLock:()=>{h.locked=false;h.releases++;}})},HtmlService:{createTemplateFromFile:name=>({evaluate(){h.rendered=this.expenseContext;h.template=name;return {setTitle(){return this;},addMetaTag(){return this;}};}})}});
 vm.runInContext(serviceSource,h.ctx);
 h.state=()=>JSON.parse(h.content);
 h.save=request=>h.ctx.saveExpenseLedger('example',request);
 return h;
}
let sequence=0;
const expense=(revision=0)=>({id:'request-'+(++sequence),revision,type:'expense',payload:{id:'expense-'+sequence,description:'Synthetic dinner',note:'',currency:'SGD',total:12000,date:'2099-01-01',payers:[{personId:'alex',amount:12000}],split:{mode:'equal',basis:'person',entries:people.map(p=>({personId:p.id,value:1}))}}});
function checkRateResolution(engine,serviceSource){
 for(const actor of ['editor@example.invalid','organizer@example.invalid']){
  const h=harness(engine,serviceSource);h.actor=actor;const now=new Date().toISOString(),date=now.slice(0,10),r=expense();
  const reference={provider:'ECB',from:'JPY',to:'SGD',date,rate1e8:900000,sourceUrl:'https://api.frankfurter.dev/v2/rates',quotedAt:now};
  Object.assign(r.payload,{currency:'JPY',total:1000,date,payers:[{personId:'alex',amount:1000}],fx:{rate1e8:900000,feeBps:325,source:'reference',date,reference,pendingCard:'visa'}});h.save(r);
  const save=(type,payload)=>h.save({id:'resolve-flow-'+(++sequence),revision:h.state().revision,type,payload});
  save('refund',{id:'resolve-refund',originalId:r.payload.id,amount:100,date});save('partial_void',{id:'resolve-void',originalId:r.payload.id,amount:100,date});
  save('payment',{id:'resolve-payment',from:'a_bea',to:'a_alex',amount:100,currency:'SGD',date});
  const before=h.state(),quote={provider:'visa',from:'JPY',to:'SGD',date,rate1e8:1000000,sourceUrl:'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html',quotedAt:now};
  const request={id:'resolve-request-'+(++sequence),revision:before.revision,type:'resolve_rate',payload:{quote}};
  h.actor='viewer@example.invalid';assert.throws(()=>h.save(request),/access/);h.actor=actor;h.save(request);
  const after=h.state();assert.deepEqual(after.payments,before.payments,'Rate resolution preserves actual repayments');
  for(let i=0;i<after.expenses.length;i++){assert.deepEqual({...after.expenses[i],fx:undefined},{...before.expenses[i],fx:undefined});assert.equal(after.expenses[i].fx.source,'card-network');assert.equal(after.expenses[i].fx.rate1e8,quote.rate1e8);assert.equal(after.expenses[i].fx.feeBps,325);assert.equal(after.expenses[i].fx.pendingCard,undefined);}
  assert.equal(after.audit.at(-1).action,'resolve_rate');assert.equal(after.audit.at(-1).actor,actor);
  const writes=h.writes;h.save(request);assert.equal(h.writes,writes,'Resolution retry cannot duplicate or reprice again');
 }
}
checkRateResolution(api,service);

check(service,'Shared expense service test');
const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../shared-expenses/appsscript.json'),'utf8'));
assert.equal(manifest.webapp.executeAs,'USER_ACCESSING');
assert.equal(manifest.webapp.access,'ANYONE');
assert.equal(manifest.exceptionLogging,'NONE');
assert.deepEqual(manifest.oauthScopes,['https://www.googleapis.com/auth/drive','https://www.googleapis.com/auth/spreadsheets','https://www.googleapis.com/auth/userinfo.email']);
assert.doesNotMatch(service,/SpreadsheetApp|Sheets\.|UrlFetchApp|setSharing|addEditor|addViewer|createFile|console\.|Logger\./);

{
 const h=harness();h.actor='stranger@example.invalid';assert.throws(()=>h.ctx.getExpenseLedger('example'),/access/);assert.equal(h.opens.length,0);assert.throws(()=>h.save(expense()),/access/);assert.equal(h.writes,0);
 h.actor='';assert.throws(()=>h.ctx.getExpenseContext('example'),/access/);
 h.actor='organizer@example.invalid';h.effective='deployer@example.invalid';assert.throws(()=>h.ctx.getExpenseLedger('example'),/access/);assert.equal(h.opens.length,0);
}
{
 const h=harness();for(const trip of ['other','../example',fileId,'constructor',{trip:'example'}])assert.throws(()=>h.ctx.getExpenseLedger(trip),/access/);assert.equal(h.opens.length,0);
 assert.throws(()=>h.ctx.getExpenseLedger('EXAMPLE'),/access/);
 h.config.example.unexpected='private-path';assert.throws(()=>h.ctx.getExpenseLedger('example'),/access/);
}
{
 const h=harness();h.actor='viewer@example.invalid';assert.equal(h.ctx.getExpenseContext('example').role,'viewer');assert.equal(h.ctx.getExpenseLedger('example').tripId,'example');assert.throws(()=>h.save(expense()),/access/);assert.equal(h.writes,0);
 h.actor='editor@example.invalid';for(const type of ['person','group','reverse'])assert.throws(()=>h.save({id:'request-role',revision:0,type,payload:{}}),/access/);
 assert.equal(h.writes,0);h.save(expense());assert.equal(h.writes,1);assert.equal(h.state().audit[0].actor,'editor@example.invalid');
}
{
 const h=harness();assert.throws(()=>h.save({id:'unsupported-request',revision:0,type:'unsupported',payload:{}}),/invalid/);assert.equal(h.locks,0);assert.equal(h.writes,0);
}
for(const actor of ['editor@example.invalid','organizer@example.invalid']){
 const h=harness();h.actor=actor;const r=expense();h.save(r);const original=h.state().expenses[0];
 const adjust=(type,id,amount)=>({id:'request-'+id,revision:h.state().revision,type,payload:{id,originalId:original.id,amount,date:'2099-01-02'}});
 h.save(adjust('refund','refund-one',2000));const partial=adjust('partial_void','partial-void-one',3000);h.save(partial);
 assert.deepEqual(h.state().expenses[0],original,'Partial void preserves the original expense');
 const adjustment=h.state().expenses.find(e=>e.id==='partial-void-one');assert.equal(adjustment.refundOf,original.id);assert.equal(adjustment.adjustment,'void');assert.equal(adjustment.total,3000);
 assert.equal(h.state().audit.at(-1).actor,actor);assert.equal(h.state().audit.at(-1).action,'partial_void');assert.equal(api.plan(h.state(),'SGD')[0].amount,3500);
 const writes=h.writes;h.save(partial);assert.equal(h.writes,writes,'Partial-void retry does not duplicate the adjustment');
 for(const type of ['refund','partial_void'])assert.throws(()=>h.save(adjust(type,'too-much-'+type,7001)),/refund/);
 assert.equal(h.writes,writes,'Refund and partial-void caps reject writes');
 h.actor='viewer@example.invalid';assert.throws(()=>h.save(adjust('partial_void','viewer-void',1)),/access/);assert.equal(h.writes,writes);h.actor=actor;
 h.save({id:'undo-partial-void',revision:h.state().revision,type:'void',payload:{id:'partial-void-one'}});
 assert.equal(h.state().expenses.find(e=>e.id==='partial-void-one').void,true);assert.equal(api.plan(h.state(),'SGD')[0].amount,5000);
 h.save(adjust('partial_void','remaining-void',10000));assert.equal(api.plan(h.state(),'SGD').length,0);assert.deepEqual(h.state().expenses[0],original);
}
{
 const h=harness(),r=expense();h.save(r);assert.equal(h.state().revision,1);assert.equal(h.writes,1);assert.equal(h.releases,1);assert.equal(h.ctx.getExpenseLedger('example').expenses.length,1);
 h.save(r);assert.equal(h.writes,1,'Idempotent replay must not write again');assert.equal(h.state().revision,1);
 const changed=structuredClone(r);changed.payload.total++;assert.throws(()=>h.save(changed),/conflict/);assert.equal(h.writes,1);
 assert.throws(()=>h.save(expense(0)),/stale/);assert.equal(h.writes,1);
 const spoofed=expense(1);spoofed.actor='other@example.invalid';assert.throws(()=>h.save(spoofed),/invalid/);assert.equal(h.writes,1);
 assert.ok(h.opens.every(id=>id===fileId));assert.equal(h.locked,false);
}
{
 const h=harness();h.beforeLock=()=>{h.config.example.organizers=['new-organizer@example.invalid'];h.config.example.viewers=['organizer@example.invalid'];};assert.throws(()=>h.save(expense()),/access/);assert.equal(h.writes,0);assert.equal(h.releases,1);
 const busy=harness();busy.lockAvailable=false;assert.throws(()=>busy.save(expense()),/busy/);assert.equal(busy.writes,0);assert.equal(busy.opens.length,0);
}
{
 const h=harness();h.share='ANYONE_WITH_LINK';assert.throws(()=>h.ctx.getExpenseLedger('example'),/access/);assert.equal(h.reads,0);
 h.share='PRIVATE';h.mime='application/vnd.google-apps.spreadsheet';assert.throws(()=>h.ctx.getExpenseLedger('example'),/access/);
 h.mime='application/json';h.content='not a ledger';assert.throws(()=>h.ctx.getExpenseLedger('example'),/ledger/);
 h.content=JSON.stringify(api.initial('other',people));assert.throws(()=>h.ctx.getExpenseLedger('example'),/ledger/);
}
{
 const h=harness(),r=expense();h.afterWrite=()=>{h.afterWrite=null;throw Error('Network uncertainty after persisted write');};assert.throws(()=>h.save(r),/save_unknown/);assert.equal(h.writes,1);assert.equal(h.state().revision,1);assert.equal(h.locked,false);
 h.save(r);assert.equal(h.writes,1,'Same-ID retry acknowledges the persisted request without duplication');
 const corrupt=harness();corrupt.afterWrite=()=>{corrupt.content+=' ';};assert.throws(()=>corrupt.save(expense()),/save_unknown/);assert.equal(corrupt.releases,1);
}
{
 const h=harness();h.ctx.doGet({parameter:{trip:'example'}});assert.equal(h.template,'Expenses');const context=JSON.parse(h.rendered);assert.deepEqual(Object.keys(context).sort(),['currency','role','tripId']);assert.equal(h.rendered.includes(fileId),false);assert.equal(h.rendered.includes('organizer@example.invalid'),false);
 h.actor='stranger@example.invalid';assert.throws(()=>h.ctx.doGet({parameter:{trip:'example'}}),/access/);
}

// Build against the same engine/UI/styles as the browser feature, then execute
// the generated engine without Node globals, native structuredClone or the
// newer Intl.supportedValuesOf API. Keep NumberFormat for currency precision.
{
 const output=fs.mkdtempSync(path.join(os.tmpdir(),'emilie-expense-package-'));
 try{
  require('../shared-expenses/build.cjs').build(output);
  const engine=fs.readFileSync(path.join(output,'Ledger.gs'),'utf8');check(engine,'Generated shared ledger');
  const ctx=vm.createContext({Intl:{NumberFormat:Intl.NumberFormat,DateTimeFormat:Intl.DateTimeFormat,supportedValuesOf:undefined}});
  assert.equal(vm.runInContext('typeof structuredClone',ctx),'undefined');
  vm.runInContext(engine,ctx);
  const generated=ctx.ExpenseLedger;let state=generated.initial('example',people);
  checkRateResolution(generated,fs.readFileSync(path.join(output,'Code.gs'),'utf8'));
  assert.equal(state.tripId,'example');
  assert.equal(generated.minor('120.01','SGD'),12001);
  assert.equal(generated.minor('123','JPY'),123);
  assert.throws(()=>generated.minor('123.01','JPY'),/amount/);
  assert.throws(()=>generated.digits('ZZQ'),/currency/);
  const r=expense();r.payload.total=12001;r.payload.payers[0].amount=12001;
  state=generated.apply(state,r,'organizer@example.invalid','2099-01-01T00:00:00Z');
  assert.deepEqual(JSON.parse(JSON.stringify(state.expenses[0].allocations)),[{personId:'alex',amount:6001},{personId:'bea',amount:6000}],
   'Generated BigInt allocation assigns the rounding remainder deterministically');
  assert.equal(generated.balances(state,'SGD').accounts.a_alex.net,6000);
  assert.match(generated.money(12001,'SGD'),/120\.01/);
  const firstPlan=generated.plan(state,'SGD');
  assert.deepEqual(JSON.parse(JSON.stringify(firstPlan)),[{from:'a_bea',to:'a_alex',amount:6000,currency:'SGD'}]);
  state=generated.apply(state,{id:'generated-payment-request',revision:1,type:'payment',payload:{id:'generated-payment',from:'a_bea',to:'a_alex',amount:2500,currency:'SGD',date:'2099-01-02'}},'editor@example.invalid','2099-01-02T00:00:00Z');
  assert.equal(generated.plan(state,'SGD')[0].amount,3500);
  state=generated.apply(state,{id:'generated-final-payment-request',revision:2,type:'payment',payload:{id:'generated-final-payment',from:'a_bea',to:'a_alex',amount:3500,currency:'SGD',date:'2099-01-03'}},'editor@example.invalid','2099-01-03T00:00:00Z');
  assert.equal(generated.plan(state,'SGD').length,0);
  assert.equal(generated.balances(state,'SGD').accounts.a_alex.net,0);
  assert.equal(generated.balances(state,'SGD').accounts.a_bea.net,0);
  // The generated Google service reconciles completed payments across grouping
  // changes using the same person snapshots as the local app.
  state=generated.apply(state,{id:'generated-regroup-request',revision:state.revision,type:'group',payload:{id:'together',name:['Together','同行'],members:['alex','bea'],contactId:'bea'}},'organizer@example.invalid','2099-01-04T00:00:00Z');
  assert.equal(state.payments[0].fromPersonId,'bea');
  assert.equal(state.payments[0].toPersonId,'alex');
  assert.equal(generated.balances(state,'SGD').accounts.together.net,0);
  state=generated.apply(state,{id:'generated-split-request',revision:state.revision,type:'group',payload:{id:'together',name:['Together','同行'],members:['bea'],contactId:'bea'}},'organizer@example.invalid','2099-01-04T00:00:00Z');
  assert.equal(generated.plan(state,'SGD').length,0);
  // The deployed Apps Script engine must use the same immutable FX and exact
  // refund arithmetic as the browser, without depending on URL or Node APIs.
  const fxDay='2099-01-01';let fxSequence=0;
  const mutate=(current,type,payload)=>generated.apply(current,{id:'generated-fx-request-'+(++fxSequence),revision:current.revision,type,payload},'editor@example.invalid',fxDay+'T12:00:00.000Z');
  for(const [currency,total,rate1e8,expected]of [['JPY',1000,900000,929],['CNY',10000,19000000,1962],['MYR',10000,30000000,3098]]){
   const fx={rate1e8,feeBps:325,source:'manual',date:fxDay};let foreign=generated.initial('example',people);
   foreign=mutate(foreign,'expense',{id:'generated-fx',description:'Synthetic foreign bill',note:'',currency,total,date:fxDay,payers:[{personId:'alex',amount:total}],split:{mode:'equal',basis:'person',entries:people.map(p=>({personId:p.id,value:1}))},fx});
   assert.equal(generated.converted(foreign.expenses[0]).total,expected);assert.equal(generated.plan(foreign,currency).length,0);
   const partial=generated.plan(foreign,'SGD')[0];foreign=mutate(foreign,'payment',{...partial,id:'generated-fx-payment',amount:Math.floor(partial.amount/2),date:fxDay});
   assert.equal(generated.plan(foreign,'SGD')[0].amount,partial.amount-Math.floor(partial.amount/2));
   const original=JSON.stringify(foreign.expenses[0]),voidAmount=Math.floor(total/3);
   foreign=mutate(foreign,'reverse',{id:'generated-fx-payment'});foreign=mutate(foreign,'refund',{id:'generated-fx-refund-one',originalId:'generated-fx',amount:1,date:fxDay});
   foreign=mutate(foreign,'partial_void',{id:'generated-fx-partial-void',originalId:'generated-fx',amount:voidAmount,date:fxDay});
   assert.equal(foreign.expenses.at(-1).adjustment,'void');assert.equal(JSON.stringify(foreign.expenses[0]),original);
   const remaining=total-1-voidAmount;assert.equal(total-foreign.expenses.slice(1).reduce((n,e)=>n+e.total,0),remaining);
   for(const type of ['refund','partial_void'])assert.throws(()=>mutate(foreign,type,{id:'generated-too-large-'+type,originalId:'generated-fx',amount:remaining+1,date:fxDay}),/refund/);
   foreign=mutate(foreign,'refund',{id:'generated-fx-refund-two',originalId:'generated-fx',amount:remaining,date:fxDay});
   assert.equal(foreign.expenses.slice(1).reduce((n,e)=>n+generated.converted(e,foreign).total,0),expected);
   assert.ok(Object.values(generated.balances(foreign,'SGD').people).every(p=>p.paid===0&&p.share===0));
   foreign=mutate(foreign,'void',{id:'generated-fx-partial-void'});
   assert.equal(foreign.expenses.find(e=>e.id==='generated-fx-partial-void').void,true);
   assert.equal(total-foreign.expenses.filter(e=>e.refundOf&&!e.void).reduce((n,e)=>n+e.total,0),voidAmount);
   foreign=mutate(foreign,'partial_void',{id:'generated-fx-replacement-void',originalId:'generated-fx',amount:voidAmount,date:fxDay});
   assert.equal(foreign.expenses.filter(e=>e.refundOf&&!e.void).reduce((n,e)=>n+generated.converted(e,foreign).total,0),expected);
   assert.equal(JSON.stringify(foreign.expenses[0]),original);
   assert.ok(Object.values(generated.balances(foreign,'SGD').people).every(p=>p.paid===0&&p.share===0));
  }
  const html=fs.readFileSync(path.join(output,'Expenses.html'),'utf8');assert.match(html,/google\.script\.run/);assert.match(html,/readOnly:context\.role==='viewer'/);assert.match(html,/importRates:context\.role==='organizer'\?quotes=>call\('importExpenseRates',context\.tripId,quotes\):undefined/);assert.match(html,/\/\* Shared expenses \*\//);assert.doesNotMatch(html,/private-expense-ledger-00001|organizer@example.invalid/);
  assert.equal(fs.readdirSync(output).length,7);
 }finally{fs.rmSync(output,{recursive:true,force:true});}
}
console.log('Shared expense service: Google identity/ACLs, role scope, private fixed-file storage, conflict/replay, lock, read-back and no public financial export checks passed.');
