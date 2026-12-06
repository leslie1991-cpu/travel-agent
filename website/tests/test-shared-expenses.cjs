const assert=require('node:assert/strict');
const api=require('../src/shared-expenses.js')();
const clone=value=>structuredClone(value);
const people=['alex','blair','casey','devon','erin','fran'].map(id=>({id,name:[id,id]}));
const day='2099-01-01';
let sequence=0,passed=0,failed=0;
function test(label,run){try{run();passed++;}catch(error){failed++;console.error('FAIL '+label+'\n'+error.stack);}}
function initial(count=people.length){return api.initial('synthetic-trip',people.slice(0,count));}
function request(state,type,payload){return {id:'request-'+(++sequence),revision:state.revision,type,payload};}
function apply(state,type,payload){return api.apply(state,request(state,type,payload),'synthetic-editor',day+'T12:00:00.000Z');}
function expense(state,{id='expense-'+(++sequence),total=12000,currency='SGD',date=day,payer='alex',included=state.people.map(p=>p.id),mode='equal',basis='person',values,payers,fx}={}){
 return apply(state,'expense',{id,description:'Synthetic shared dinner',note:'Synthetic fixture only',total,currency,date,payers:payers||[{personId:payer,amount:total}],split:{mode,basis,entries:included.map((personId,index)=>({personId,value:values?.[index]??1}))},...(fx?{fx}:{})});
}
function group(state,id,members){return apply(state,'group',{id,name:[id,id],members,contactId:members[0]});}
function allocations(state,index=-1){return Object.fromEntries(state.expenses.at(index).allocations.map(a=>[a.personId,a.amount]));}
function accountNet(state,currency='SGD'){return Object.fromEntries(Object.entries(api.balances(state,currency).accounts).map(([id,value])=>[id,value.net]));}
function checkPlanClears(state,currency='SGD'){
 const original=JSON.stringify(state),plan=api.plan(state,currency),nonzero=Object.values(accountNet(state,currency)).filter(Boolean).length;
 assert.ok(plan.length<=Math.max(0,nonzero-1));
 let result=state;
 for(const payment of plan){assert.notEqual(payment.from,payment.to);assert.ok(payment.amount>0&&Number.isSafeInteger(payment.amount));result=apply(result,'payment',{...payment,id:'payment-'+(++sequence),date:day});}
 assert.ok(Object.values(accountNet(result,currency)).every(value=>value===0));assert.deepEqual(api.plan(result,currency),[]);
 assert.equal(JSON.stringify(state),original,'Calculating and recording on a derived ledger must not mutate the input');return result;
}

test('empty ledger is settled and duplicate participants are rejected',()=>{
 const state=initial();assert.equal(state.revision,0);assert.deepEqual(api.plan(state,'SGD'),[]);assert.throws(()=>api.initial('trip',[people[0],people[0]]));
});
test('money parsing uses currency-specific minor units without binary floating-point drift',()=>{
 assert.equal(api.minor('0.29','SGD'),29);assert.equal(api.minor('120','JPY'),120);assert.equal(api.minor('1.234','KWD'),1234);assert.equal(api.minor('0','SGD'),0);
 assert.equal(api.decimal(29,'SGD'),'0.29');assert.equal(api.decimal(120,'JPY'),'120');
 for(const [value,currency] of [['1.001','SGD'],['1.0','JPY'],['-1','SGD'],['NaN','SGD'],['1e3','SGD'],['Infinity','SGD'],['10000000000000000','SGD']])assert.throws(()=>api.minor(value,currency));
 assert.throws(()=>api.minor('1','BAD'));assert.throws(()=>api.minor('1','sgd'));
});
test('equal splits distribute remainder deterministically in stable ID order',()=>{
 const state=expense(initial(3),{total:100,included:['casey','alex','blair']});assert.deepEqual(allocations(state),{alex:34,blair:33,casey:33});
 const reordered=expense(initial(3),{total:100,included:['blair','casey','alex']});assert.deepEqual(allocations(reordered),allocations(state));
 checkPlanClears(state);
});
test('payer may be excluded from participation and subset participants alone receive shares',()=>{
 const state=expense(initial(3),{total:1000,payer:'alex',included:['blair','casey']});assert.deepEqual(allocations(state),{blair:500,casey:500});assert.equal(accountNet(state).a_alex,1000);checkPlanClears(state);
});
test('multiple payer contributions must equal total and combine with allocations',()=>{
 const state=expense(initial(3),{total:1200,payers:[{personId:'alex',amount:800},{personId:'blair',amount:400}]});assert.deepEqual(accountNet(state),{a_alex:400,a_blair:0,a_casey:-400});checkPlanClears(state);
 assert.throws(()=>expense(initial(3),{total:1200,payers:[{personId:'alex',amount:799},{personId:'blair',amount:400}]}));
 assert.throws(()=>expense(initial(3),{total:1200,payers:[{personId:'alex',amount:800},{personId:'alex',amount:400}]}));
});
test('percentage splits sum to 100 percent and support zero shares',()=>{
 const state=expense(initial(3),{total:101,mode:'percent',values:[5000,5000,0]});assert.deepEqual(allocations(state),{alex:51,blair:50,casey:0});
 assert.throws(()=>expense(initial(3),{mode:'percent',values:[4000,4000,1000]}),/percent/);checkPlanClears(state);
});
test('exact amounts sum to the total',()=>{
 const state=expense(initial(3),{total:1001,mode:'exact',values:[1,1000,0]});assert.deepEqual(allocations(state),{alex:1,blair:1000,casey:0});
 assert.throws(()=>expense(initial(3),{total:1001,mode:'exact',values:[1,999,0]}),/exact/);checkPlanClears(state);
});
test('weighted shares support adults and children with deterministic minor units',()=>{
 const state=expense(initial(3),{total:100,mode:'shares',values:[100,100,50]});assert.deepEqual(allocations(state),{alex:40,blair:40,casey:20});
 assert.throws(()=>expense(initial(3),{mode:'shares',values:[0,0,0]}),/shares/);checkPlanClears(state);
});
test('per-person and per-family splits distinguish unequal family sizes',()=>{
 let state=group(initial(),'family-four',['alex','blair','casey','devon']);state=group(state,'couple',['erin','fran']);
 const perPerson=expense(state),perFamily=expense(state,{basis:'account'});
 assert.equal(api.balances(perPerson,'SGD').accounts['family-four'].share,8000);assert.equal(api.balances(perPerson,'SGD').accounts.couple.share,4000);
 assert.equal(api.balances(perFamily,'SGD').accounts['family-four'].share,6000);assert.equal(api.balances(perFamily,'SGD').accounts.couple.share,6000);
 assert.deepEqual(allocations(perFamily),{alex:1500,blair:1500,casey:1500,devon:1500,erin:3000,fran:3000});checkPlanClears(perFamily);
});
test('family selection can include only a subset of members',()=>{
 let state=group(initial(),'family-four',['alex','blair','casey','devon']);state=group(state,'couple',['erin','fran']);
 state=expense(state,{total:101,basis:'account',included:['alex','casey','erin']});
 assert.deepEqual(allocations(state),{alex:25,casey:25,erin:51});checkPlanClears(state);
});
test('custom percentages and exact amounts can be entered per family',()=>{
 let state=group(initial(3),'couple',['alex','blair']);
 state=expense(state,{total:1000,basis:'account',mode:'percent',values:[6000,6000,4000]});assert.deepEqual(allocations(state),{alex:300,blair:300,casey:400});
 state=expense(state,{total:101,basis:'account',mode:'exact',values:[51,51,50]});assert.deepEqual(allocations(state),{alex:26,blair:25,casey:50});checkPlanClears(state);
});
test('regrouping preserves historical personal allocations including per-family expenses',()=>{
 let state=group(initial(3),'couple',['alex','blair']);state=expense(state,{total:1001,basis:'account'});const original=clone(state.expenses[0]);
 state=group(state,'new-family',['blair','casey']);assert.deepEqual(state.expenses[0],original);assert.equal(state.accounts.find(a=>a.id==='couple').contactId,'alex');checkPlanClears(state);
});
test('removing a family member restores their individual account',()=>{
 let state=group(initial(3),'family',['alex','blair','casey']);state=group(state,'family',['alex','blair']);
 assert.equal(state.people.find(p=>p.id==='casey').accountId,'a_casey');assert.ok(state.accounts.some(a=>a.id==='a_casey'));
});
test('removing the original owner from a renamed individual account actually ungroups that person',()=>{
 let state=group(initial(2),'a_alex',['alex','blair']);state=group(state,'a_alex',['blair']);
 assert.notEqual(state.people.find(p=>p.id==='alex').accountId,'a_alex');assert.equal(state.people.find(p=>p.id==='blair').accountId,'a_alex');
 assert.equal(state.accounts.find(a=>a.id===state.people.find(p=>p.id==='alex').accountId).name[0],'alex');
});
test('settlement nets an indirect debt chain into fewer payments',()=>{
 let state=expense(initial(3),{id:'dinner',total:6000,payer:'blair',included:['alex']});state=expense(state,{id:'taxi',total:4000,payer:'casey',included:['blair']});
 assert.deepEqual(api.plan(state,'SGD'),[{from:'a_alex',to:'a_casey',amount:4000,currency:'SGD'},{from:'a_alex',to:'a_blair',amount:2000,currency:'SGD'}]);checkPlanClears(state);
});
test('family internal debts cancel and do not produce internal transfers',()=>{
 let state=group(initial(3),'couple',['alex','blair']);state=expense(state,{total:3000,included:['blair']});assert.deepEqual(api.plan(state,'SGD'),[]);
});
test('partial repayments reduce remaining balances and reversal restores them',()=>{
 let state=expense(initial(2),{total:1000});const before=accountNet(state);state=apply(state,'payment',{id:'partial',from:'a_blair',to:'a_alex',amount:200,currency:'SGD',date:day});assert.equal(accountNet(state).a_blair,-300);
 assert.doesNotThrow(()=>group(state,'couple',['alex','blair']));state=apply(state,'reverse',{id:'partial'});assert.deepEqual(accountNet(state),before);checkPlanClears(state);
});
test('reversed payments retain account names during later regrouping',()=>{
 let state=expense(initial(3),{total:1000,included:['blair']});state=apply(state,'payment',{id:'payment',from:'a_blair',to:'a_alex',amount:1000,currency:'SGD',date:day});state=apply(state,'reverse',{id:'payment'});state=group(state,'family',['alex','blair']);
 assert.equal(state.accounts.find(a=>a.id==='a_alex').name[0],'alex');assert.equal(state.accounts.find(a=>a.id==='a_blair').name[0],'blair');assert.deepEqual(api.plan(state,'SGD'),[]);
});
test('recorded payments pin designated people and survive merging and splitting their accounts',()=>{
 let state=expense(initial(2),{total:1000});const expenses=clone(state.expenses),personal=clone(api.balances(state,'SGD').people);
 state=apply(state,'payment',{id:'regroup-payment',from:'a_blair',to:'a_alex',amount:200,currency:'SGD',date:day});const original=clone(state.payments[0]);
 assert.equal(original.fromPersonId,'blair');assert.equal(original.toPersonId,'alex');
 state=group(state,'family',['alex','blair']);assert.equal(accountNet(state).family,0);assert.equal(api.balances(state,'SGD').accounts.family.sent,200);assert.equal(api.balances(state,'SGD').accounts.family.received,200);assert.deepEqual(api.plan(state,'SGD'),[]);
 state=group(state,'family',['alex']);assert.equal(accountNet(state).family,300);assert.equal(accountNet(state).a_blair,-300);assert.deepEqual(state.payments[0],original);assert.deepEqual(state.expenses,expenses);assert.deepEqual(api.balances(state,'SGD').people,personal,'Personal contribution view excludes family repayments');checkPlanClears(state);
 state=apply(state,'reverse',{id:original.id});assert.equal(accountNet(state).family,500);assert.equal(accountNet(state).a_blair,-500);assert.deepEqual({...state.payments[0],reversed:false},original);
});
test('payment credits move with designated people when members change families',()=>{
 let state=expense(initial(3),{total:1200});state=apply(state,'payment',{id:'moving-payment',from:'a_blair',to:'a_alex',amount:250,currency:'SGD',date:day});const original=clone(state.payments[0]);
 state=group(state,'blair-casey',['blair','casey']);assert.equal(accountNet(state)['blair-casey'],-550);assert.equal(accountNet(state).a_alex,550);
 state=group(state,'alex-blair',['alex','blair']);assert.equal(accountNet(state)['alex-blair'],400);assert.equal(accountNet(state)['blair-casey'],-400);assert.deepEqual(state.payments[0],original);checkPlanClears(state);
 state=group(state,'alex-blair',['blair']);assert.equal(api.balances(state,'SGD').accounts.a_alex.received,250);assert.equal(api.balances(state,'SGD').accounts['alex-blair'].sent,250);assert.equal(accountNet(state).a_alex,550);assert.equal(accountNet(state)['alex-blair'],-150);assert.equal(accountNet(state)['blair-casey'],-400);checkPlanClears(state);
});
test('renaming and changing the designated contact cannot reassign a recorded payment',()=>{
 let state=group(initial(3),'family',['alex','blair']);state=expense(state,{total:1200,payer:'casey',included:['alex','blair']});state=apply(state,'payment',{id:'family-payment',from:'family',to:'a_casey',amount:300,currency:'SGD',date:day});
 const original=clone(state.payments[0]),before=accountNet(state);
 state=apply(state,'group',{id:'family',name:['Renamed family','家庭改名'],members:['alex','blair'],contactId:'blair'});assert.deepEqual(accountNet(state),before);assert.deepEqual(state.payments[0],original);assert.equal(state.payments[0].fromPersonId,'alex');
 state=group(state,'family',['blair']);assert.equal(api.balances(state,'SGD').accounts.a_alex.sent,300);assert.equal(api.balances(state,'SGD').accounts.family.sent,0);assert.equal(accountNet(state).a_alex,-300);assert.equal(accountNet(state).family,-600);assert.equal(accountNet(state).a_casey,900);checkPlanClears(state);
});
test('legacy active and reversed payments freeze contacts before the first group event',()=>{
 let state=group(initial(3),'family',['alex','blair']);state=expense(state,{total:1200,payer:'casey',included:['alex','blair']});state=apply(state,'payment',{id:'legacy-active',from:'family',to:'a_casey',amount:200,currency:'SGD',date:day});state=apply(state,'payment',{id:'legacy-reversed',from:'family',to:'a_casey',amount:100,currency:'SGD',date:day});state=apply(state,'reverse',{id:'legacy-reversed'});
 for(const payment of state.payments){delete payment.fromPersonId;delete payment.toPersonId;}const previous=clone(state),expected=accountNet(state);assert.doesNotThrow(()=>api.validate(state));
 state=apply(state,'group',{id:'family',name:['Legacy renamed','历史改名'],members:['alex','blair'],contactId:'blair'});assert.deepEqual(previous.payments.map(p=>p.fromPersonId),[undefined,undefined]);assert.deepEqual(accountNet(state),expected);
 for(const p of state.payments){assert.equal(p.fromPersonId,'alex');assert.equal(p.toPersonId,'casey');assert.deepEqual(Object.fromEntries(Object.entries(p).filter(([key])=>!['fromPersonId','toPersonId'].includes(key))),previous.payments.find(x=>x.id===p.id));}
 const audit=JSON.parse(state.audit.at(-1).before);assert.deepEqual(audit.payments,previous.payments);assert.deepEqual(audit.accounts,previous.accounts);assert.equal(state.audit.at(-1).action,'group');
 state=group(state,'family',['blair']);assert.equal(api.balances(state,'SGD').accounts.a_alex.sent,200);assert.equal(api.balances(state,'SGD').accounts.family.sent,0);state=apply(state,'reverse',{id:'legacy-active'});assert.equal(api.balances(state,'SGD').accounts.a_alex.sent,0);checkPlanClears(state);
});
test('legacy reversed payments tolerate coincident historical contacts without blocking regrouping',()=>{
 let state=group(initial(2),'family',['alex']);state=expense(state,{total:1000,payer:'blair',included:['alex']});state=apply(state,'payment',{id:'old-reversed',from:'family',to:'a_blair',amount:200,currency:'SGD',date:day});state=apply(state,'reverse',{id:'old-reversed'});state=group(state,'family',['blair']);
 // Older v1 grouped after reversal without recording original people. Its two
 // retained account contacts can now coincide; this inert history stays valid.
 delete state.payments[0].fromPersonId;delete state.payments[0].toPersonId;assert.equal(state.accounts.find(a=>a.id==='family').contactId,'blair');assert.equal(state.accounts.find(a=>a.id==='a_blair').contactId,'blair');assert.doesNotThrow(()=>api.validate(state));const before=accountNet(state);
 state=group(state,'renamed-family',['blair']);assert.equal(state.payments[0].fromPersonId,'blair');assert.equal(state.payments[0].toPersonId,'blair');assert.equal(state.payments[0].reversed,true);assert.equal(accountNet(state)['renamed-family'],before.family);checkPlanClears(state);
});
test('payment snapshot validation rejects partial, malformed and forged request identities',()=>{
 let state=expense(initial(2),{total:1000});state=apply(state,'payment',{id:'strict-payment',from:'a_blair',to:'a_alex',amount:200,currency:'SGD',date:day});
 for(const mutate of [p=>{delete p.fromPersonId;},p=>{delete p.toPersonId;},p=>{p.fromPersonId=undefined;},p=>{p.fromPersonId=null;},p=>{p.fromPersonId='missing';},p=>{p.toPersonId=12;},p=>{p.fromPersonId='bad/id';},p=>{p.fromPersonId=p.toPersonId;},p=>{p.contactId='alex';}]){const bad=clone(state);mutate(bad.payments[0]);assert.throws(()=>api.validate(bad));}
 assert.throws(()=>apply(state,'payment',{id:'forged-payment',from:'a_blair',to:'a_alex',amount:1,currency:'SGD',date:day,fromPersonId:'alex',toPersonId:'blair'}),/invalid/);
 const old=clone(state);delete old.payments[0].fromPersonId;delete old.payments[0].toPersonId;assert.doesNotThrow(()=>api.validate(old));assert.deepEqual(api.balances(old,'SGD'),api.balances(state,'SGD'));
});
test('regrouped payment reconciliation preserves independent original and converted currencies',()=>{
 let state=expense(initial(3),{total:1200});state=expense(state,{total:600,currency:'JPY',payer:'blair'});state=expense(state,{total:10000,currency:'MYR',fx:{rate1e8:30000000,feeBps:0,source:'manual',date:day},payer:'casey'});
 state=apply(state,'payment',{id:'sgd-move',from:'a_alex',to:'a_casey',amount:100,currency:'SGD',date:day});state=apply(state,'payment',{id:'jpy-move',from:'a_casey',to:'a_blair',amount:50,currency:'JPY',date:day});const payments=clone(state.payments),expenses=clone(state.expenses),oldSGD=accountNet(state),oldJPY=accountNet(state,'JPY');
 state=group(state,'couple',['alex','casey']);assert.equal(accountNet(state).couple,oldSGD.a_alex+oldSGD.a_casey);assert.equal(accountNet(state,'JPY').couple,oldJPY.a_alex+oldJPY.a_casey);
 state=group(state,'couple',['alex']);assert.equal(accountNet(state).couple,oldSGD.a_alex);assert.equal(accountNet(state).a_casey,oldSGD.a_casey);assert.equal(accountNet(state,'JPY').couple,oldJPY.a_alex);assert.equal(accountNet(state,'JPY').a_casey,oldJPY.a_casey);assert.deepEqual(state.payments,payments);assert.deepEqual(state.expenses,expenses);checkPlanClears(state);checkPlanClears(state,'JPY');
});
test('overpayments and payments between settled or same accounts are rejected',()=>{
 const state=expense(initial(2),{total:1000});
 for(const p of [{from:'a_blair',to:'a_alex',amount:501},{from:'a_alex',to:'a_blair',amount:100},{from:'a_alex',to:'a_alex',amount:100},{from:'unknown',to:'a_alex',amount:100}])assert.throws(()=>apply(state,'payment',{id:'bad',currency:'SGD',date:day,...p}));
});
test('currencies are settled separately without accidental FX netting',()=>{
 let state=expense(initial(2),{total:1000,currency:'SGD'});state=expense(state,{total:1000,currency:'JPY',payer:'blair'});
 assert.equal(accountNet(state,'SGD').a_alex,500);assert.equal(accountNet(state,'JPY').a_alex,-500);
 const settledSGD=checkPlanClears(state,'SGD');assert.equal(accountNet(settledSGD,'JPY').a_alex,-500);checkPlanClears(settledSGD,'JPY');
});
const snapshot=(rate1e8,feeBps=325)=>({rate1e8,feeBps,source:'manual',date:day});
const cardQuotes=()=>['mastercard','visa'].map((provider,i)=>({provider,from:'CNY',to:'SGD',date:day,rate1e8:19000000+i*1000000,sourceUrl:provider==='mastercard'?'https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html':'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html',quotedAt:day+'T12:00:00.000Z'}));
const pendingSnapshot=(provider='mastercard',currency='JPY',feeBps=325)=>({rate1e8:900000,feeBps,source:'reference',date:'2098-12-31',pendingCard:provider,reference:{provider:'ECB',from:currency,to:'SGD',date:'2098-12-31',rate1e8:900000,sourceUrl:'https://api.frankfurter.dev/v2/rates',quotedAt:day+'T12:00:00.000Z'}});
const pendingQuote=(provider='mastercard')=>({...cardQuotes().find(q=>q.provider===provider),from:'JPY',rate1e8:1000000});
test('only reference snapshots accept an explicit pending network marker',()=>{
 for(const provider of ['mastercard','visa'])assert.doesNotThrow(()=>expense(initial(2),{currency:'JPY',fx:pendingSnapshot(provider)}));
 for(const provider of [null,undefined,'other',false])assert.throws(()=>api.fxSnapshot({...pendingSnapshot(),pendingCard:provider},'JPY'),/fx/);
 for(const fx of [snapshot(19000000),{...snapshot(19000000),source:'card-network',quotes:[cardQuotes()[0]]},{...snapshot(19500000),source:'card-average',quotes:cardQuotes()}])assert.throws(()=>api.fxSnapshot({...fx,pendingCard:'mastercard'},'CNY'),/fx/);
});
test('historical pinned network archives finalize estimates without changing manual rates or payments',()=>{
 const sourceUrl='https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+'a'.repeat(40)+'/history/2099/01/mastercard/'+day+'.json',quote={...pendingQuote(),sourceUrl,quotedAt:'2098-12-01T12:00:00.000Z'};
 let state=expense(initial(2),{id:'archived-pending',currency:'JPY',fx:pendingSnapshot()});
 state=expense(state,{id:'fixed-rate',currency:'JPY',fx:snapshot(900000)});
 const fixed=clone(state.expenses[1]),payments=clone(state.payments),resolved=apply(state,'resolve_rate',{quote});
 assert.equal(resolved.expenses[0].fx.source,'card-network');assert.equal(resolved.expenses[0].fx.quotes[0].sourceUrl,sourceUrl);
 assert.deepEqual(resolved.expenses[1],fixed);assert.deepEqual(resolved.payments,payments);
 for(const bad of [sourceUrl.replace('/mastercard/','/visa/'),sourceUrl.replace('/2099/01/','/2099/02/'),sourceUrl.replace('a'.repeat(40),'data'),sourceUrl+'?token=private'])assert.throws(()=>api.fxSnapshot({...resolved.expenses[0].fx,quotes:[{...quote,sourceUrl:bad}]},'JPY'),/fx/);
 for(const quotedAt of ['2099-01-02T00:00:00.000Z','2099-01-01T12:00:00.001Z'])assert.throws(()=>apply(state,'resolve_rate',{quote:{...quote,quotedAt}}),/fx/);
});
test('resolution updates every matching provisional original and audits its prior snapshot',()=>{
 let state=expense(initial(3),{id:'pending-one',currency:'JPY',total:1001,fx:pendingSnapshot(),payers:[{personId:'alex',amount:501},{personId:'blair',amount:500}]});
 state=expense(state,{id:'pending-two',currency:'JPY',total:731,fx:pendingSnapshot('mastercard','JPY',0)});
 const legacy=pendingSnapshot();delete legacy.pendingCard;
 for(const options of [{id:'visa',fx:pendingSnapshot('visa')},{id:'different-day',date:'2098-12-31',fx:pendingSnapshot()},{id:'currency',currency:'CNY',fx:pendingSnapshot('mastercard','CNY')},{id:'manual',fx:snapshot(900000)},{id:'final',fx:{rate1e8:1000000,feeBps:325,source:'card-network',date:day,quotes:[pendingQuote()]}},{id:'legacy',fx:legacy},{id:'voided',fx:pendingSnapshot()}])state=expense(state,{currency:'JPY',total:1001,...options});
 state=apply(state,'void',{id:'voided'});const before=clone(state),quote=pendingQuote(),originalQuote=clone(quote),resolved=apply(state,'resolve_rate',{quote});
 assert.deepEqual(state,before);assert.deepEqual(quote,originalQuote);assert.deepEqual(resolved.expenses.slice(2),before.expenses.slice(2));
 for(let i=0;i<2;i++){
  const old=before.expenses[i],updated=resolved.expenses[i];assert.deepEqual({...updated,fx:old.fx},old);
  assert.deepEqual(updated.fx,{rate1e8:quote.rate1e8,feeBps:old.fx.feeBps,source:'card-network',date:day,quotes:[quote]});
 }
 assert.deepEqual(JSON.parse(resolved.audit.at(-1).before),before.expenses.slice(0,2));assert.equal(resolved.audit.at(-1).recordId,'rate_mastercard_JPY_'+day);assert.equal(resolved.revision,before.revision+1);checkPlanClears(resolved);
 quote.rate1e8=1;assert.equal(resolved.expenses[0].fx.quotes[0].rate1e8,1000000);
 assert.throws(()=>apply(resolved,'resolve_rate',{quote:pendingQuote()}),/rate_pending/);
});
test('resolution carries active refunds and partial voids while preserving voided adjustment history',()=>{
 let state=expense(initial(3),{id:'pending-adjusted',currency:'JPY',total:1001,fx:pendingSnapshot(),payers:[{personId:'alex',amount:501},{personId:'blair',amount:500}]});
 state=apply(state,'refund',{id:'old-refund',originalId:'pending-adjusted',amount:1,date:day});state=apply(state,'void',{id:'old-refund'});
 state=apply(state,'refund',{id:'active-refund',originalId:'pending-adjusted',amount:251,date:day});state=apply(state,'partial_void',{id:'active-void',originalId:'pending-adjusted',amount:250,date:day});
 const before=clone(state);state=apply(state,'resolve_rate',{quote:pendingQuote()});assert.deepEqual(state.expenses[1],before.expenses[1]);
 for(const index of [0,2,3]){assert.deepEqual({...state.expenses[index],fx:before.expenses[index].fx},before.expenses[index]);assert.deepEqual(state.expenses[index].fx,state.expenses[0].fx);}
 assert.deepEqual(JSON.parse(state.audit.at(-1).before),[before.expenses[0],before.expenses[2],before.expenses[3]]);
 const fx=state.expenses[0].fx,remaining=500;for(const key of ['paid','share'])assert.equal(Object.values(api.balances(state,'SGD').people).reduce((sum,p)=>sum+p[key],0),api.convertedTotal(remaining,'JPY',fx));checkPlanClears(state);
 state=apply(state,'partial_void',{id:'remaining-void',originalId:'pending-adjusted',amount:remaining,date:day});assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.paid===0&&p.share===0));
 const original=api.converted(state.expenses[0]);for(const key of ['payers','allocations'])for(const person of original[key])assert.equal(state.expenses.filter(e=>e.refundOf&&!e.void).reduce((sum,e)=>sum+api.converted(e,state)[key].find(p=>p.personId===person.personId).amount,0),person.amount);
});
test('resolution preserves actual repayments and changes only outstanding settlement',()=>{
 let state=expense(initial(2),{id:'pending-paid',currency:'JPY',total:1000,fx:pendingSnapshot('visa','JPY',0)});state=checkPlanClears(state);const payments=clone(state.payments);
 state=apply(state,'resolve_rate',{quote:pendingQuote('visa')});assert.deepEqual(state.payments,payments);assert.deepEqual(api.plan(state,'SGD'),[{from:'a_blair',to:'a_alex',amount:50,currency:'SGD'}]);checkPlanClears(state);
});
test('resolution freshness is bounded relative to mutation time with inclusive limits',()=>{
 const state=expense(initial(2),{currency:'JPY',fx:pendingSnapshot()}),at=day+'T12:00:00.000Z',stamp=Date.parse(at);
 for(const age of [36*60*60*1000,-5*60*1000]){const quote={...pendingQuote(),quotedAt:new Date(stamp-age).toISOString()};assert.doesNotThrow(()=>api.apply(state,request(state,'resolve_rate',{quote}),'synthetic-editor',at));}
 for(const age of [36*60*60*1000+1,-5*60*1000-1]){const quote={...pendingQuote(),quotedAt:new Date(stamp-age).toISOString()};assert.throws(()=>api.apply(state,request(state,'resolve_rate',{quote}),'synthetic-editor',at),/fx/);}
});
test('resolution rejects malformed quote fields and unmatched provisional expenses atomically',()=>{
 const state=expense(initial(2),{currency:'JPY',fx:pendingSnapshot()}),before=clone(state);
 for(const mutate of [q=>{delete q.quotedAt;},q=>{q.extra='untrusted';},q=>{q.provider='other';},q=>{q.from='SGD';},q=>{q.to='USD';},q=>{q.date='2099-02-30';},q=>{q.rate1e8=0;},q=>{q.rate1e8=0.5;},q=>{q.sourceUrl+='?private=secret';},q=>{q.sourceUrl='https://www.mastercard.com.evil.invalid/rates';},q=>{q.quotedAt=day;},q=>{q.quotedAt='2099-02-30T12:00:00.000Z';}]){const quote=pendingQuote();mutate(quote);assert.throws(()=>apply(state,'resolve_rate',{quote}));assert.deepEqual(state,before);}
 for(const quote of [pendingQuote('visa'),{...pendingQuote(),from:'CNY'},{...pendingQuote(),date:'2098-12-31'}])assert.throws(()=>apply(state,'resolve_rate',{quote}),/rate_pending/);
 assert.throws(()=>apply(initial(2),'resolve_rate',{quote:pendingQuote()}),/rate_pending/);assert.deepEqual(state,before);
});
test('resolution requests are idempotent after expiry and reject conflicts or stale revisions',()=>{
 const state=expense(initial(2),{currency:'JPY',fx:pendingSnapshot()}),req=request(state,'resolve_rate',{quote:pendingQuote()}),resolved=api.apply(state,req,'synthetic-editor',day+'T12:00:00.000Z');
 assert.deepEqual(api.apply(resolved,req,'synthetic-editor','2099-02-01T12:00:00.000Z'),resolved);
 const conflicting=clone(req);conflicting.payload.quote.rate1e8++;assert.throws(()=>api.apply(resolved,conflicting,'synthetic-editor',day+'T12:00:00.000Z'),/conflict/);
 const stale=request(state,'resolve_rate',{quote:pendingQuote()});assert.throws(()=>api.apply(resolved,stale,'synthetic-editor',day+'T12:00:00.000Z'),/stale/);
});
test('FX converts JPY, CNY and MYR with exact fee-inclusive half-up rounding',()=>{
 for(const [currency,total,rate,expected] of [['JPY',1000,900000,929],['CNY',10000,19000000,1962],['MYR',10000,30000000,3098]]){
  const fx=snapshot(rate),state=expense(initial(3),{total,currency,fx,payers:[{personId:'blair',amount:total-1},{personId:'alex',amount:1}]});
  assert.equal(api.convertedTotal(total,currency,fx),expected);const converted=api.converted(state.expenses[0]);assert.equal(converted.currency,'SGD');assert.equal(converted.total,expected);
  for(const key of ['payers','allocations'])assert.equal(converted[key].reduce((n,x)=>n+x.amount,0),expected);
  assert.deepEqual(converted.allocations,api.weighted(expected,state.expenses[0].allocations.map(x=>({id:x.personId,weight:x.amount}))));
  assert.deepEqual(api.plan(state,currency),[],'A converted expense never produces a duplicate foreign debt');checkPlanClears(state);
 }
 assert.equal(api.convertedTotal(10000,'MYR',snapshot(30000000,0)),3000,'Explicit zero fee overrides a later UI default');
 assert.equal(api.convertedTotal(1,'JPY',snapshot(500000,0)),1,'Exactly half a cent rounds up');
 assert.equal(api.convertedTotal(1,'KWD',snapshot(400000000,0)),0,'Three-decimal currencies can convert below one cent');
 assert.throws(()=>api.convertedTotal(1000000000000,'JPY',snapshot(Number.MAX_SAFE_INTEGER,0)),/amount/,'Converted amounts retain the ledger bound');
});
test('FX snapshots remain immutable and edits retain the prior rate and fee in audit history',()=>{
 const fx=snapshot(19000000),state=expense(initial(2),{id:'foreign',currency:'CNY',total:10000,fx}),before=clone(state);fx.rate1e8=1;fx.feeBps=0;
 assert.deepEqual(state.expenses[0].fx,snapshot(19000000),'Caller changes cannot alter a persisted snapshot');
 const edited=expense(state,{id:'foreign',currency:'CNY',total:10000,fx:snapshot(20000000,0)});
 assert.deepEqual(JSON.parse(edited.audit.at(-1).before).fx,snapshot(19000000));assert.deepEqual(state,before);
 assert.equal(api.converted(state.expenses[0]).total,1962);assert.equal(api.converted(edited.expenses[0]).total,2000);
});
test('stored card-average snapshots require both matching official quotes and preserve historical rates',()=>{
 const fx={...snapshot(19500000),source:'card-average',quotes:cardQuotes()};
 const state=expense(initial(2),{currency:'CNY',total:10000,fx});assert.equal(api.converted(state.expenses[0]).total,2013);
 assert.deepEqual(state.expenses[0].fx,fx);assert.doesNotThrow(()=>api.validate(state),'Saved snapshots do not expire with provider caches');
 for(const mutate of [x=>{x.source='invented';},x=>{x.extra=1;},x=>{x.rate1e8=0;},x=>{x.rate1e8=1.5;},x=>{x.rate1e8=Number.MAX_SAFE_INTEGER+1;},x=>{delete x.feeBps;},x=>{x.feeBps=-1;},x=>{x.feeBps=10001;},x=>{x.feeBps=1.5;},x=>{x.date='2099-02-30';},x=>{x.quotes.pop();},x=>{x.quotes[0].provider='visa';},x=>{x.quotes[0].from='MYR';},x=>{x.quotes[0].to='USD';},x=>{x.quotes[0].date='2099-01-02';},x=>{x.quotes[0].rate1e8=-1;},x=>{x.quotes[0].extra='secret';},x=>{x.quotes[0].sourceUrl='https://www.mastercard.com.evil.invalid/';},x=>{x.quotes[0].sourceUrl='https://www.mastercard.com/path?token=secret';},x=>{x.quotes[0].sourceUrl='https://www.visa.com/path';},x=>{x.quotes[0].sourceUrl='https://user:secret@www.mastercard.com/';},x=>{x.quotes[0].sourceUrl='http://www.mastercard.com/';},x=>{x.quotes[0].quotedAt=day;},x=>{x.rate1e8++;}]){
  const bad=clone(fx);mutate(bad);assert.throws(()=>expense(initial(2),{currency:'CNY',fx:bad}));
 }
 assert.throws(()=>expense(initial(2),{currency:'SGD',fx:snapshot(100000000)}),/fx/);
 assert.throws(()=>expense(initial(2),{currency:'CNY',fx:{...snapshot(19500000),source:'card-average'}}),/fx/);
});
test('selected Mastercard or Visa snapshots keep their own rate through refunds and partial voids',()=>{
 for(const quote of cardQuotes()){
  const fx={...snapshot(quote.rate1e8),source:'card-network',quotes:[quote]};let state=expense(initial(3),{id:'selected-card',currency:'CNY',total:10000,fx}),original=clone(state.expenses[0]);
  assert.equal(api.converted(original).total,quote.provider==='mastercard'?1962:2065);assert.equal(original.fx.quotes.length,1);assert.equal(original.fx.quotes[0].provider,quote.provider);assert.doesNotThrow(()=>api.validate(state),'Frozen network snapshots do not expire');
  fx.quotes[0].rate1e8=1;assert.deepEqual(state.expenses[0],original,'Selected provenance is cloned when saved');state=apply(state,'refund',{id:'selected-refund',originalId:original.id,amount:3000,date:day});state=apply(state,'partial_void',{id:'selected-void',originalId:original.id,amount:2000,date:day});
  for(const adjustment of state.expenses.slice(1))assert.deepEqual(adjustment.fx,original.fx);assert.deepEqual(state.expenses[0],original);assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.paid,0),api.convertedTotal(5000,'CNY',original.fx));checkPlanClears(state);
  state=apply(state,'void',{id:'selected-void'});assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.paid,0),api.convertedTotal(7000,'CNY',original.fx));
 }
});
test('selected card snapshots reject missing, competing or mismatched quote provenance',()=>{
 const fx={...snapshot(19000000),source:'card-network',quotes:[cardQuotes()[0]]};
 for(const mutate of [x=>{delete x.quotes;},x=>{x.quotes=[];},x=>{x.quotes=cardQuotes();},x=>{x.quotes.push(clone(x.quotes[0]));},x=>{x.rate1e8++;},x=>{x.date='2098-12-31';},x=>{x.quotes[0].provider='visa';},x=>{x.quotes[0].provider='other';},x=>{x.quotes[0].from='JPY';},x=>{x.quotes[0].to='USD';},x=>{x.quotes[0].date='2098-12-31';},x=>{x.quotes[0].rate1e8++;},x=>{x.quotes[0].sourceUrl='https://www.visa.com.sg/rates';},x=>{x.quotes[0].quotedAt='2099-02-30T12:00:00.000Z';},x=>{x.reference={provider:'ECB'};}]){const bad=clone(fx);mutate(bad);assert.throws(()=>expense(initial(2),{currency:'CNY',fx:bad}));}
});
test('legacy averaged card snapshots remain unchanged and refundable beside selected networks',()=>{
 const legacy={...snapshot(19500000),source:'card-average',quotes:cardQuotes()};let state=expense(initial(2),{id:'legacy-average',currency:'CNY',total:10000,fx:legacy});const prior=clone(state.expenses[0]);
 state=expense(state,{id:'new-selected',currency:'CNY',total:10000,fx:{...snapshot(19000000),source:'card-network',quotes:[cardQuotes()[0]]}});state=apply(state,'refund',{id:'legacy-refund',originalId:'legacy-average',amount:10000,date:day});assert.deepEqual(state.expenses[0],prior);assert.deepEqual(state.expenses[2].fx,legacy);assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.paid,0),1962);checkPlanClears(state);
});
test('ECB reference snapshots preserve their actual source date and immutable quote through edits and refunds',()=>{
 const fx={...snapshot(900000),source:'reference',date:'2098-12-31',reference:{provider:'ECB',from:'JPY',to:'SGD',date:'2098-12-31',rate1e8:900000,sourceUrl:'https://api.frankfurter.dev/v2/rates',quotedAt:day+'T12:00:00.000Z'}};
 let state=expense(initial(2),{id:'reference-fx',total:1000,currency:'JPY',fx});const saved=clone(state.expenses[0].fx);fx.reference.rate1e8=1;
 assert.deepEqual(state.expenses[0].fx,saved,'Provider metadata cannot remain aliased to caller input');assert.equal(api.converted(state.expenses[0]).total,929);assert.doesNotThrow(()=>api.validate(state),'Historical source dates never expire saved snapshots');
 const edited=expense(state,{id:'reference-fx',total:1001,currency:'JPY',fx:saved});assert.deepEqual(JSON.parse(edited.audit.at(-1).before).fx,saved);
 state=apply(state,'refund',{id:'reference-refund',originalId:'reference-fx',amount:1000,date:day});assert.deepEqual(state.expenses[1].fx,saved);assert.ok(Object.values(accountNet(state)).every(n=>n===0));
 for(const mutate of [x=>{delete x.reference;},x=>{x.reference=null;},x=>{x.reference.provider='Mastercard';},x=>{x.reference.from='CNY';},x=>{x.reference.to='USD';},x=>{x.reference.date=day;},x=>{x.reference.rate1e8++;},x=>{x.reference.sourceUrl+='?token=secret';},x=>{x.reference.sourceUrl='https://api.frankfurter.dev.evil.invalid/v2/rates';},x=>{x.reference.quotedAt=day;},x=>{x.reference.quotedAt='2099-02-30T12:00:00.000Z';},x=>{x.reference.extra='private';},x=>{x.quotes=cardQuotes();},x=>{x.source='manual';},x=>{x.source='card-average';}]){const bad=clone(saved);mutate(bad);assert.throws(()=>expense(initial(2),{currency:'JPY',total:1000,fx:bad}));}
 const manual={...saved,source:'manual'};delete manual.reference;assert.doesNotThrow(()=>expense(initial(2),{currency:'JPY',total:1000,fx:manual}),'Manual override explicitly drops reference provenance');
});
test('converted and unconverted entries consolidate only in their actual settlement currencies',()=>{
 let state=expense(initial(3),{total:1000,currency:'SGD'});state=expense(state,{currency:'MYR',total:10000,fx:snapshot(30000000,0),payer:'blair'});state=expense(state,{currency:'JPY',total:300,payer:'casey'});
 assert.deepEqual(accountNet(state),{a_alex:-334,a_blair:1667,a_casey:-1333});assert.deepEqual(accountNet(state,'MYR'),{a_alex:0,a_blair:0,a_casey:0});assert.deepEqual(accountNet(state,'JPY'),{a_alex:-100,a_blair:-100,a_casey:200});
 const settled=checkPlanClears(state);assert.deepEqual(accountNet(settled,'JPY'),accountNet(state,'JPY'));checkPlanClears(settled,'JPY');
});
test('FX refunds inherit the snapshot and cumulative converted cents never exceed the original',()=>{
 let state=expense(initial(3),{id:'foreign',currency:'JPY',total:1001,fx:snapshot(900000)}),original=api.converted(state.expenses[0]);
 state=apply(state,'refund',{id:'foreign-r1',originalId:'foreign',amount:500,date:day});assert.deepEqual(state.expenses[1].fx,state.expenses[0].fx);
 assert.equal(api.converted(state.expenses[1],state).total,original.total-api.convertedTotal(501,'JPY',snapshot(900000)));
 const bad=clone(state);bad.expenses[1].fx.feeBps=0;assert.throws(()=>api.validate(bad),/refund/);
 state=apply(state,'refund',{id:'foreign-r2',originalId:'foreign',amount:501,date:day});
 assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.paid===0&&p.share===0));assert.equal(state.expenses.slice(1).reduce((n,e)=>n+api.converted(e,state).total,0),original.total);assert.deepEqual(api.plan(state,'JPY'),[]);
});
test('tiny FX refunds handle zero-cent increments and bound every converted person contribution',()=>{
 let state=expense(initial(2),{id:'tiny-fx',total:2,currency:'JPY',fx:snapshot(500000,0)});
 state=apply(state,'refund',{id:'tiny-fx-r1',originalId:'tiny-fx',amount:1,date:day});assert.equal(api.converted(state.expenses[1],state).total,0);
 state=apply(state,'refund',{id:'tiny-fx-r2',originalId:'tiny-fx',amount:1,date:day});assert.equal(api.converted(state.expenses[2],state).total,1);assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.paid===0&&p.share===0));
 state=apply(state,'void',{id:'tiny-fx-r1'});assert.equal(api.converted(state.expenses[2],state).total,0);assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.share,0),1);
 state=apply(state,'void',{id:'tiny-fx-r2'});checkPlanClears(state);
});
test('FX refunds after repayment preserve currency-specific reversal and further settlement',()=>{
 let state=expense(initial(2),{id:'repaid-fx',total:10000,currency:'MYR',fx:snapshot(30000000,0)});state=checkPlanClears(state);
 state=apply(state,'refund',{id:'repaid-refund',originalId:'repaid-fx',amount:5000,date:day});assert.deepEqual(api.plan(state,'SGD'),[{from:'a_alex',to:'a_blair',amount:750,currency:'SGD'}]);checkPlanClears(state);
});
test('generated FX refunds conserve converted cents for original and multiple payer contributions',()=>{
 let seed=29381;const random=max=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%max;};
 for(let i=0;i<30;i++){
  const total=2+random(10000),first=1+random(total-1),currency=['JPY','CNY','MYR'][i%3],fx=snapshot(1+random(40000000),i%2?0:325);
  let state=expense(initial(3),{id:'generated-fx',total,currency,fx,payers:[{personId:'alex',amount:first},{personId:'blair',amount:total-first}]}),remaining=total;const original=api.converted(state.expenses[0]);
  for(let j=0;j<4&&remaining;j++){
   const refund=j===3?remaining:1+random(remaining);state=apply(state,'refund',{id:'generated-refund-'+j,originalId:'generated-fx',amount:refund,date:day});remaining-=refund;
   for(const key of ['paid','share'])assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p[key],0),api.convertedTotal(remaining,currency,fx));
   for(const key of ['payers','allocations'])for(const person of original[key])assert.ok(state.expenses.slice(1).reduce((n,e)=>n+api.converted(e,state)[key].find(x=>x.personId===person.personId).amount,0)<=person.amount);
  }
  assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.paid===0&&p.share===0));
 }
});
test('partial and full refunds reverse original payment and allocation contributions',()=>{
 let state=expense(initial(3),{id:'purchase',total:1001});state=apply(state,'refund',{id:'refund-one',originalId:'purchase',amount:500,date:day});
 assert.equal(state.expenses[1].refundOf,'purchase');assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.share,0),501);
 state=apply(state,'refund',{id:'refund-two',originalId:'purchase',amount:501,date:day});assert.ok(Object.values(accountNet(state)).every(value=>value===0));
 assert.throws(()=>apply(state,'refund',{id:'refund-three',originalId:'purchase',amount:1,date:day}),/refund/);
});
test('partial void records a distinct adjustment without changing the original expense',()=>{
 let state=expense(initial(3),{id:'cancel-original',total:1001,payers:[{personId:'alex',amount:501},{personId:'blair',amount:500}]}),before=clone(state),original=clone(state.expenses[0]);
 state=apply(state,'partial_void',{id:'cancel-part',originalId:'cancel-original',amount:501,date:day});const adjustment=state.expenses[1];
 assert.equal(adjustment.adjustment,'void');assert.equal(adjustment.refundOf,original.id);assert.equal(adjustment.total,501);assert.equal(adjustment.currency,'SGD');assert.equal(adjustment.void,false);assert.deepEqual(state.expenses[0],original);assert.equal(before.expenses.length,1);assert.equal(state.audit.at(-1).action,'partial_void');
 for(const key of ['payers','allocations'])assert.equal(adjustment[key].reduce((n,p)=>n+p.amount,0),501);
 assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.share,0),500);checkPlanClears(state);
 assert.throws(()=>expense(state,{id:original.id,total:1200}),/refund/);assert.throws(()=>apply(state,'void',{id:original.id}),/refund/);
});
test('refunds and partial voids share remaining amount and per-person rounding caps',()=>{
 let state=expense(initial(3),{id:'mixed-cancellation',total:1001});const original=clone(state.expenses[0]);
 state=apply(state,'partial_void',{id:'mixed-void-one',originalId:original.id,amount:1,date:day});state=apply(state,'refund',{id:'mixed-refund',originalId:original.id,amount:500,date:day});assert.equal(state.expenses[2].adjustment,undefined,'Actual refunds retain their existing shape');
 assert.deepEqual(Object.fromEntries(Object.entries(api.balances(state,'SGD').people).map(([id,p])=>[id,p.share])),{alex:166,blair:167,casey:167});
 assert.throws(()=>apply(state,'partial_void',{id:'mixed-over',originalId:original.id,amount:501,date:day}),/refund/);assert.throws(()=>apply(state,'refund',{id:'mixed-over-refund',originalId:original.id,amount:501,date:day}),/refund/);
 state=apply(state,'partial_void',{id:'mixed-void-rest',originalId:original.id,amount:500,date:day});assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.paid===0&&p.share===0));assert.deepEqual(state.expenses[0],original);
 for(const type of ['refund','partial_void'])assert.throws(()=>apply(state,type,{id:'mixed-extra-'+type,originalId:original.id,amount:1,date:day}),/refund/);
});
test('partial void reversal restores the remaining amount and permits later full original void',()=>{
 let state=expense(initial(2),{id:'undo-cancellation',total:1000});const before=accountNet(state);
 state=apply(state,'partial_void',{id:'undo-part',originalId:'undo-cancellation',amount:700,date:day});state=apply(state,'void',{id:'undo-part'});assert.deepEqual(accountNet(state),before);assert.equal(state.expenses[1].adjustment,'void');assert.equal(JSON.parse(state.audit.at(-1).before).void,false);
 state=apply(state,'partial_void',{id:'undo-full-rest',originalId:'undo-cancellation',amount:1000,date:day});assert.deepEqual(api.plan(state,'SGD'),[]);state=apply(state,'void',{id:'undo-full-rest'});state=expense(state,{id:'undo-cancellation',total:1200});state=apply(state,'void',{id:'undo-cancellation'});assert.deepEqual(api.plan(state,'SGD'),[]);assert.equal(state.expenses.length,3);
});
test('FX partial voids inherit snapshots and conserve cumulative converted cents with refunds',()=>{
 for(const [total,rate1e8,first,feeBps]of [[2,500000,1,0],[1001,900000,500,325]]){
  let state=expense(initial(3),{id:'fx-cancel',total,currency:'JPY',fx:snapshot(rate1e8,feeBps)});const original=clone(state.expenses[0]),converted=api.converted(original);
  state=apply(state,'partial_void',{id:'fx-part',originalId:original.id,amount:first,date:day});assert.deepEqual(state.expenses[1].fx,original.fx);assert.equal(api.converted(state.expenses[1],state).total,converted.total-api.convertedTotal(total-first,'JPY',original.fx));
  state=apply(state,'refund',{id:'fx-rest',originalId:original.id,amount:total-first,date:day});assert.equal(state.expenses.slice(1).reduce((n,e)=>n+api.converted(e,state).total,0),converted.total);assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.paid===0&&p.share===0));assert.deepEqual(api.plan(state,'JPY'),[]);
  state=apply(state,'void',{id:'fx-part'});assert.equal(Object.values(api.balances(state,'SGD').people).reduce((n,p)=>n+p.share,0),api.convertedTotal(first,'JPY',original.fx));checkPlanClears(state);
 }
});
test('partial cancellation after settlement retains actual repayments and can settle the resulting credit',()=>{
 let state=expense(initial(2),{id:'paid-cancellation',total:1000});state=checkPlanClears(state);const payments=clone(state.payments);
 state=apply(state,'partial_void',{id:'paid-part',originalId:'paid-cancellation',amount:400,date:day});assert.deepEqual(state.payments,payments);assert.deepEqual(api.plan(state,'SGD'),[{from:'a_alex',to:'a_blair',amount:200,currency:'SGD'}]);checkPlanClears(state);
 state=apply(state,'void',{id:'paid-part'});assert.deepEqual(api.plan(state,'SGD'),[]);assert.deepEqual(state.payments,payments);
});
test('partial void requests are revision-safe and reject invalid amounts, markers and nested adjustments',()=>{
 const original=expense(initial(2),{id:'strict-cancel',total:1000}),requestValue=request(original,'partial_void',{id:'strict-part',originalId:'strict-cancel',amount:200,date:day}),state=api.apply(original,requestValue);
 assert.deepEqual(api.apply(state,requestValue),state);assert.throws(()=>api.apply(state,{...requestValue,type:'refund'}),/conflict/);assert.throws(()=>api.apply(state,{...requestValue,id:'stale-part'}),/stale/);
 for(const amount of [0,-1,1.5,801,Infinity]){const before=clone(state);assert.throws(()=>apply(state,'partial_void',{id:'bad-part',originalId:'strict-cancel',amount,date:day}));assert.deepEqual(state,before);}
 for(const type of ['refund','partial_void'])assert.throws(()=>apply(state,type,{id:'nested-part-'+type,originalId:'strict-part',amount:1,date:day}),/refund/);
 assert.throws(()=>apply(state,'partial_void',{id:'spoof-part',originalId:'strict-cancel',amount:1,date:day,adjustment:'refund'}),/invalid/);
 for(const mutate of [s=>{s.expenses[0].adjustment='void';},s=>{s.expenses[1].adjustment='refund';},s=>{s.expenses[1].adjustment=null;},s=>{s.expenses[1].adjustment=undefined;},s=>{delete s.expenses[1].refundOf;}]){const bad=clone(state);mutate(bad);assert.throws(()=>api.validate(bad),/refund/);}
});
test('repeated tiny refunds never over-refund one person because of rounding',()=>{
 let state=expense(initial(3),{id:'tiny',total:2});state=apply(state,'refund',{id:'r1',originalId:'tiny',amount:1,date:day});state=apply(state,'refund',{id:'r2',originalId:'tiny',amount:1,date:day});
 assert.ok(Object.values(api.balances(state,'SGD').people).every(p=>p.share===0&&p.paid===0));
});
test('expenses with active refunds cannot be edited or voided',()=>{
 let state=expense(initial(2),{id:'purchase',total:1000});state=apply(state,'refund',{id:'refund',originalId:'purchase',amount:500,date:day});
 assert.throws(()=>expense(state,{id:'purchase',total:1200}),/refund/);assert.throws(()=>apply(state,'void',{id:'purchase'}),/refund/);
});
test('voiding a refund allows voiding the original while preserving both records',()=>{
 let state=expense(initial(2),{id:'purchase',total:1000});state=apply(state,'refund',{id:'refund',originalId:'purchase',amount:500,date:day});state=apply(state,'void',{id:'refund'});state=apply(state,'void',{id:'purchase'});
 assert.equal(state.expenses.length,2);assert.ok(state.expenses.every(e=>e.void));assert.deepEqual(api.plan(state,'SGD'),[]);
});
test('voided refund history does not prevent editing the original expense currency',()=>{
 let state=expense(initial(2),{id:'purchase',total:1000});state=apply(state,'refund',{id:'refund',originalId:'purchase',amount:500,date:day});state=apply(state,'void',{id:'refund'});state=expense(state,{id:'purchase',total:1000,currency:'JPY'});
 assert.equal(state.expenses[0].currency,'JPY');assert.equal(state.expenses[1].currency,'SGD');assert.equal(state.expenses[1].void,true);checkPlanClears(state,'JPY');
});
test('editing and voiding retain auditable previous records and do not mutate old state',()=>{
 let state=expense(initial(2),{id:'purchase',total:1000}),before=clone(state);state=expense(state,{id:'purchase',total:1200});assert.equal(state.expenses.length,1);assert.equal(JSON.parse(state.audit.at(-1).before).total,1000);assert.equal(before.expenses[0].total,1000);
 state=apply(state,'void',{id:'purchase'});assert.equal(JSON.parse(state.audit.at(-1).before).total,1200);assert.deepEqual(api.plan(state,'SGD'),[]);
});
test('request IDs are idempotent, conflicting replay and stale edits fail',()=>{
 let state=initial(2);const req=request(state,'person',{id:'extra',name:['Extra','额外成员']});state=api.apply(state,req,'editor');const replay=api.apply(state,req,'editor');assert.deepEqual(replay,state);assert.notEqual(replay,state);
 assert.throws(()=>api.apply(state,{...req,payload:{id:'different',name:['Other','其他']}}),/conflict/);
 assert.throws(()=>api.apply(state,{...request(state,'void',{id:'unknown'}),revision:0}),/stale/);
 assert.equal(state.audit.at(-1).actor,'editor');assert.equal(state.audit.length,1);assert.equal(state.requests.length,1);
});
test('failed requests leave input ledger untouched',()=>{
 const state=initial(3),before=JSON.stringify(state);assert.throws(()=>expense(state,{total:100,mode:'percent',values:[1,2,3]}));assert.equal(JSON.stringify(state),before);
});
test('invalid input types and duplicate participants cannot enter the ledger',()=>{
 const state=initial(3);for(const options of [{total:0},{total:-1},{total:1.5},{total:Number.MAX_SAFE_INTEGER},{included:[]},{included:['alex','alex']},{included:['missing']}])assert.throws(()=>expense(state,options));
 assert.throws(()=>expense(state,{mode:'shares',values:[1,-1,1]}));assert.throws(()=>apply(state,'person',{id:'bad/id',name:['Bad','坏']}));
});
test('import validation rejects unknown fields, allocation tampering and broken references',()=>{
 const state=expense(initial(3),{id:'purchase',total:1000});
 for(const mutate of [s=>{s.token='secret';},s=>{s.expenses[0].allocations[0].amount++;},s=>{s.expenses[0].payers[0].personId='missing';},s=>{s.expenses[0].currency='BAD';},s=>{s.people[0].accountId='missing';},s=>{s.expenses[0].date='2099-02-30';},s=>{s.accounts[0].contactId='missing';}]){const bad=clone(state);mutate(bad);assert.throws(()=>api.validate(bad));}
});
test('import validation rejects refunds allocated to someone who did not incur that expense',()=>{
 let state=expense(initial(3),{id:'purchase',total:1000,included:['alex','blair']});state=apply(state,'refund',{id:'refund',originalId:'purchase',amount:500,date:day});
 const bad=clone(state),refund=bad.expenses.at(-1);refund.allocations=[{personId:'casey',amount:500}];refund.split={mode:'exact',basis:'person',entries:[{personId:'casey',value:500}]};assert.throws(()=>api.validate(bad),/refund/);
});
test('import validation rejects refund payer amounts exceeding original payer contributions',()=>{
 let state=expense(initial(3),{id:'purchase',total:1000,payers:[{personId:'alex',amount:250},{personId:'blair',amount:750}]});state=apply(state,'refund',{id:'refund',originalId:'purchase',amount:500,date:day});const bad=clone(state);bad.expenses.at(-1).payers=[{personId:'alex',amount:500}];assert.throws(()=>api.validate(bad),/refund/);
});
test('import validation bounds cumulative refund allocations per original participant',()=>{
 let state=expense(initial(2),{id:'purchase',total:1000});state=apply(state,'refund',{id:'refund-one',originalId:'purchase',amount:400,date:day});state=apply(state,'refund',{id:'refund-two',originalId:'purchase',amount:400,date:day});
 const bad=clone(state);for(const refund of bad.expenses.filter(e=>e.refundOf)){refund.allocations=[{personId:'alex',amount:400}];refund.split={mode:'exact',basis:'person',entries:[{personId:'alex',value:400}]};}assert.throws(()=>api.validate(bad),/refund/);
});
test('deterministic generated ledgers preserve zero-sum and settle exactly',()=>{
 let seed=718293;const random=max=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%max;};
 for(let iteration=0;iteration<40;iteration++){
  let state=initial(2+random(5));if(state.people.length>3)state=group(state,'family',['alex','blair']);
  for(let i=0;i<12;i++){
   const included=state.people.filter(()=>random(3)>0).map(p=>p.id);if(!included.length)included.push(state.people[0].id);
   const total=1+random(100000),payer=state.people[random(state.people.length)].id,mode=random(2)?'equal':'shares',values=included.map(()=>mode==='equal'?1:1+random(10));
   state=expense(state,{total,payer,included,mode,values,basis:mode==='equal'&&random(2)?'account':'person'});
   assert.equal(Object.values(accountNet(state)).reduce((n,value)=>n+value,0),0);assert.equal(state.expenses.at(-1).allocations.reduce((n,a)=>n+a.amount,0),total);
  }
  checkPlanClears(state);
 }
});
console.log('Shared expenses engine: '+passed+' passed'+(failed?', '+failed+' failed':'.'));
if(failed)process.exitCode=1;
