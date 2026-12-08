/* Shared by the trip renderer, Node checks and the authenticated expense service. */
function createExpenseLedger() {
 'use strict';
 const limit=1000000000000;
 const clone=value=>JSON.parse(JSON.stringify(value));
 const currencyCodes='AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VED VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL'.split(' ');
 function requireValue(ok,code){if(!ok)throw new Error(code);}
 function object(value){return value&&typeof value==='object'&&!Array.isArray(value);}
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 function fields(value,allowed){requireValue(object(value)&&Object.keys(value).every(key=>allowed.split(' ').includes(key)),'invalid');}
 function id(value){requireValue(typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(value),'invalid');return value;}
 function name(value){requireValue(Array.isArray(value)&&value.length===2&&value.every(x=>typeof x==='string'&&x.trim()&&x.length<=120),'name');}
 function amount(value,zero=false){requireValue(Number.isSafeInteger(value)&&value>=(zero?0:1)&&value<=limit,'amount');return value;}
 function date(value){requireValue(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value,'date');}
 function digits(currency){requireValue(typeof currency==='string'&&/^[A-Z]{3}$/.test(currency)&&(typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('currency'):currencyCodes).includes(currency),'currency');return new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits;}
 function minor(value,currency){
  const places=digits(currency),raw=String(value).trim();
  requireValue(new RegExp('^\\d+(?:\\.\\d{1,'+Math.max(places,1)+'})?$').test(raw)&&!(places===0&&raw.includes('.')),'amount');
  const [whole,fraction='']=raw.split('.');return amount(Number(BigInt(whole)*BigInt(10)**BigInt(places)+BigInt(fraction.padEnd(places,'0')||'0')),true);
 }
 function decimal(value,currency){return (amount(value,true)/10**digits(currency)).toFixed(digits(currency));}
 function money(value,currency,language='en'){return new Intl.NumberFormat(language,{style:'currency',currency,currencyDisplay:'code'}).format(value/10**digits(currency));}
 function archiveQuote(quote){
  const match=typeof quote.sourceUrl==='string'&&quote.sourceUrl.match(/^https:\/\/raw\.githubusercontent\.com\/cary17\/daily-exchange-rates\/([a-f0-9]{40})\/history\/(\d{4})\/(\d{2})\/(mastercard|visa)\/(\d{4}-\d{2}-\d{2})\.json$/);
  return !!match&&match[4]===quote.provider&&match[5]===quote.date&&match[2]===quote.date.slice(0,4)&&match[3]===quote.date.slice(5,7);
 }
 function fxSnapshot(fx,currency){
  fields(fx,'rate1e8 feeBps source date quotes reference pendingCard');requireValue(currency!=='SGD','fx');digits(currency);
  requireValue(Number.isSafeInteger(fx.rate1e8)&&fx.rate1e8>0&&Number.isInteger(fx.feeBps)&&fx.feeBps>=0&&fx.feeBps<=10000&&['manual','card-average','card-network','reference'].includes(fx.source),'fx');date(fx.date);
  if(own(fx,'pendingCard'))requireValue(fx.source==='reference'&&['mastercard','visa'].includes(fx.pendingCard),'fx');
  if(fx.source==='reference'){
   const q=fx.reference;fields(q,'provider from to date rate1e8 sourceUrl quotedAt');
   requireValue(fx.quotes===undefined&&q.provider==='ECB'&&q.from===currency&&q.to==='SGD'&&q.date===fx.date&&q.rate1e8===fx.rate1e8&&q.sourceUrl==='https://api.frankfurter.dev/v2/rates','fx');
   requireValue(typeof q.quotedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(q.quotedAt)&&Number.isFinite(Date.parse(q.quotedAt))&&new Date(q.quotedAt).toISOString()===q.quotedAt,'fx');
  }else requireValue(fx.reference===undefined,'fx');
  if(fx.quotes!==undefined){
   requireValue(Array.isArray(fx.quotes)&&fx.quotes.length>0&&fx.quotes.length<=2&&new Set(fx.quotes.map(q=>q?.provider)).size===fx.quotes.length,'fx');
   for(const q of fx.quotes){
    fields(q,'provider from to date rate1e8 sourceUrl quotedAt');
    requireValue(['mastercard','visa'].includes(q.provider)&&q.from===currency&&q.to==='SGD'&&q.date===fx.date&&Number.isSafeInteger(q.rate1e8)&&q.rate1e8>0,'fx');date(q.date);
    requireValue(typeof q.sourceUrl==='string'&&q.sourceUrl.length<=2000,'fx');
    const host=/^https:\/\/([^/?#]+)(?:\/[^?#\s]*)?$/.exec(q.sourceUrl)?.[1],hosts=q.provider==='mastercard'?['www.mastercard.com','developer.mastercard.com']:['www.visa.com.sg','www.visa.com','usa.visa.com','www.visa.co.uk','developer.visa.com'];requireValue(hosts.includes(host)||archiveQuote(q),'fx');
    requireValue(typeof q.quotedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(q.quotedAt)&&Number.isFinite(Date.parse(q.quotedAt))&&new Date(q.quotedAt).toISOString()===q.quotedAt,'fx');
   }
  }
  if(fx.source==='card-average')requireValue(fx.quotes?.length===2&&BigInt(fx.rate1e8)===(fx.quotes.reduce((n,q)=>n+BigInt(q.rate1e8),BigInt(0))+BigInt(1))/BigInt(2),'fx');
  if(fx.source==='card-network')requireValue(fx.quotes?.length===1&&fx.quotes[0].rate1e8===fx.rate1e8,'fx');
  return fx;
 }
 function convertedTotal(total,currency,fx){
  amount(total,true);fxSnapshot(fx,currency);
  const numerator=BigInt(total)*BigInt(fx.rate1e8)*BigInt(100)*BigInt(10000+fx.feeBps),denominator=BigInt(10)**BigInt(digits(currency))*BigInt(100000000)*BigInt(10000);
  return amount(Number((numerator+denominator/BigInt(2))/denominator),true);
 }
 function sum(values){const result=values.reduce((n,value)=>n+value,0);requireValue(Number.isSafeInteger(result)&&Math.abs(result)<=limit,'amount');return result;}
 function weighted(total,entries){
  amount(total,true);requireValue(entries.length>0&&new Set(entries.map(x=>x.id)).size===entries.length,'participants');
  entries.forEach(x=>{id(x.id);amount(x.weight,true);});
  const denominator=entries.reduce((n,x)=>n+BigInt(x.weight),BigInt(0));requireValue(denominator>BigInt(0),'shares');
  const pieces=entries.map(x=>{const product=BigInt(total)*BigInt(x.weight);return {id:x.id,amount:Number(product/denominator),remainder:product%denominator};});
  let left=total-sum(pieces.map(x=>x.amount));
  pieces.sort((a,b)=>a.remainder===b.remainder?(a.id<b.id?-1:1):a.remainder>b.remainder?-1:1);
  for(let i=0;i<left;i++)pieces[i].amount++;
  return pieces.map(({id,amount})=>({personId:id,amount})).sort((a,b)=>a.personId<b.personId?-1:1);
 }
 // Refund conversion uses the cumulative foreign amount, so repeated tiny
 // refunds cannot create extra SGD cents. Per-person caps preserve the original
 // converted contributions even when foreign and SGD rounding disagree.
 function cappedRefund(total,entries,caps){
  const result=caps.map(x=>({personId:x.personId,amount:0}));let left=total;
  while(left>0){
   const available=caps.map((x,i)=>({id:x.personId,cap:x.amount-result[i].amount,weight:entries.find(e=>e.personId===x.personId)?.amount||0})).filter(x=>x.cap>0);
   requireValue(available.length>0,'refund');if(!available.some(x=>x.weight>0))available.forEach(x=>{x.weight=x.cap;});
   const pieces=weighted(left,available.map(x=>({id:x.id,weight:x.weight})));
   for(const piece of pieces){const item=result.find(x=>x.personId===piece.personId),cap=available.find(x=>x.id===piece.personId).cap,take=Math.min(piece.amount,cap);item.amount+=take;left-=take;}
  }
  return result;
 }
 function convertedRecords(state){
  const records=new Map();
  for(const e of state.expenses.filter(e=>!e.refundOf&&e.fx)){
   const total=convertedTotal(e.total,e.currency,e.fx),entry={currency:'SGD',total,payers:weighted(total,e.payers.map(x=>({id:x.personId,weight:x.amount}))),allocations:weighted(total,e.allocations.map(x=>({id:x.personId,weight:x.amount})))};records.set(e.id,entry);
   if(e.void)continue;
   let refunded=0,refundedSGD=0;const remaining={payers:clone(entry.payers),allocations:clone(entry.allocations)};
   for(const refund of state.expenses.filter(x=>x.refundOf===e.id&&!x.void)){
    refunded+=refund.total;const next=total-convertedTotal(e.total-refunded,e.currency,e.fx),value=next-refundedSGD,converted={currency:'SGD',total:value};
    for(const key of ['payers','allocations']){converted[key]=cappedRefund(value,refund[key],remaining[key]);for(const piece of converted[key])remaining[key].find(x=>x.personId===piece.personId).amount-=piece.amount;}
    records.set(refund.id,converted);refundedSGD=next;
   }
  }
  return records;
 }
 function converted(expense,state){
  if(!expense.fx)return {currency:expense.currency,total:expense.total,payers:clone(expense.payers),allocations:clone(expense.allocations)};
  if(expense.refundOf){requireValue(state,'refund');const result=convertedRecords(state).get(expense.id);requireValue(result,'refund');return result;}
  const total=convertedTotal(expense.total,expense.currency,expense.fx);
  return {currency:'SGD',total,payers:weighted(total,expense.payers.map(x=>({id:x.personId,weight:x.amount}))),allocations:weighted(total,expense.allocations.map(x=>({id:x.personId,weight:x.amount})))};
 }
 function allocate(state,total,split){
  fields(split,'mode basis entries');requireValue(['equal','percent','exact','shares'].includes(split.mode)&&['person','account'].includes(split.basis),'split');
  requireValue(Array.isArray(split.entries)&&split.entries.length>0&&split.entries.length<=200,'participants');
  const people=new Map(state.people.map(p=>[p.id,p])),seen=new Set(),groups=new Map();
  for(const entry of split.entries){fields(entry,'personId value accountId');requireValue(people.has(entry.personId)&&!seen.has(entry.personId),'participants');seen.add(entry.personId);const account=entry.accountId||people.get(entry.personId).accountId;id(account);groups.set(account,[...(groups.get(account)||[]),entry.personId]);}
  let units;
  if(split.basis==='account'){
   units=[...groups].map(([accountId,members])=>{const values=split.entries.filter(e=>members.includes(e.personId)).map(e=>e.value);requireValue(values.every(x=>x===values[0]),'split');return {id:accountId,weight:values[0]};});
  }else units=split.entries.map(e=>({id:e.personId,weight:e.value}));
  if(split.mode==='equal')units=units.map(u=>({...u,weight:1}));
  else units.forEach(u=>amount(u.weight,true));
  if(split.mode==='percent')requireValue(sum(units.map(u=>u.weight))===10000,'percent');
  let allocations;
  if(split.mode==='exact'){requireValue(sum(units.map(u=>u.weight))===total,'exact');allocations=units.map(u=>({personId:u.id,amount:u.weight}));}
  else allocations=weighted(total,units);
  if(split.basis==='account')allocations=allocations.flatMap(a=>weighted(a.amount,groups.get(a.personId).map(personId=>({id:personId,weight:1}))));
  return allocations.sort((a,b)=>a.personId<b.personId?-1:1);
 }
 function initial(tripId,people=[]){
  id(tripId);requireValue(Array.isArray(people)&&people.length<=200,'participants');
  const result={v:1,tripId,revision:0,people:people.map(p=>({id:p.id,name:p.name,accountId:'a_'+p.id})),accounts:people.map(p=>({id:'a_'+p.id,name:p.name,contactId:p.id})),expenses:[],payments:[],audit:[],requests:[]};
  validate(result);return result;
 }
 function paymentPeople(state,payment){
  return {fromPersonId:payment.fromPersonId??state.accounts.find(a=>a.id===payment.from)?.contactId,toPersonId:payment.toPersonId??state.accounts.find(a=>a.id===payment.to)?.contactId};
 }
 function validate(state){
  fields(state,'v tripId revision people accounts expenses payments audit requests resetEpoch');requireValue(state.v===1,'invalid');id(state.tripId);amount(state.revision,true);if(own(state,'resetEpoch'))requireValue(Number.isSafeInteger(state.resetEpoch)&&state.resetEpoch>0,'invalid');
  for(const key of ['people','accounts','expenses','payments','audit','requests'])requireValue(Array.isArray(state[key]),'invalid');
  requireValue(state.people.length<=200&&state.accounts.length<=200&&state.expenses.length<=1000&&state.payments.length<=1000&&state.audit.length<=4000&&state.requests.length<=4000,'limit');
  const people=new Map(),accounts=new Map(),expenseIds=new Set(),paymentIds=new Set();
  for(const p of state.people){fields(p,'id name accountId');id(p.id);name(p.name);id(p.accountId);requireValue(!people.has(p.id),'participants');people.set(p.id,p);}
  for(const a of state.accounts){fields(a,'id name contactId');id(a.id);name(a.name);requireValue(!accounts.has(a.id)&&people.has(a.contactId)&&(!state.people.some(p=>p.accountId===a.id)||people.get(a.contactId)?.accountId===a.id),'group');accounts.set(a.id,a);}
  state.people.forEach(p=>requireValue(accounts.has(p.accountId),'group'));
  function contributions(entries,total){requireValue(Array.isArray(entries)&&entries.length>0&&new Set(entries.map(x=>x.personId)).size===entries.length,'participants');for(const e of entries){fields(e,'personId amount');requireValue(people.has(e.personId),'participants');amount(e.amount,true);}requireValue(sum(entries.map(x=>x.amount))===total,'exact');}
  for(const e of state.expenses){
   fields(e,'id description note currency total date payers split allocations void refundOf fx adjustment');id(e.id);requireValue(!expenseIds.has(e.id),'invalid');expenseIds.add(e.id);
   requireValue(typeof e.description==='string'&&e.description.trim()&&e.description.length<=160&&typeof e.note==='string'&&e.note.length<=1000,'description');digits(e.currency);amount(e.total);date(e.date);requireValue(typeof e.void==='boolean','invalid');
   contributions(e.payers,e.total);contributions(e.allocations,e.total);const expected=allocate(state,e.total,e.split);
   requireValue(JSON.stringify(expected)===JSON.stringify(e.allocations),'split');
   if(e.fx!==undefined){fxSnapshot(e.fx,e.currency);convertedTotal(e.total,e.currency,e.fx);}
   if(e.refundOf!==undefined)id(e.refundOf);
   if(own(e,'adjustment'))requireValue(e.adjustment==='void'&&e.refundOf!==undefined,'refund');
  }
  for(const e of state.expenses.filter(e=>e.refundOf)){
   const original=state.expenses.find(x=>x.id===e.refundOf);requireValue(original&&!original.refundOf,'refund');if(e.void)continue;
   requireValue(!original.void&&original.currency===e.currency,'refund');
   requireValue(JSON.stringify(original.fx)===JSON.stringify(e.fx),'refund');
   requireValue(sum(state.expenses.filter(x=>x.refundOf===original.id&&!x.void).map(x=>x.total))<=original.total,'refund');
   for(const key of ['payers','allocations']){
    requireValue(e[key].every(x=>original[key].some(y=>y.personId===x.personId)),'refund');
    for(const person of original[key])requireValue(sum(state.expenses.filter(x=>x.refundOf===original.id&&!x.void).map(x=>x[key].find(y=>y.personId===person.personId)?.amount||0))<=person.amount,'refund');
   }
  }
  for(const p of state.payments){
   fields(p,'id from to amount currency date reversed fromPersonId toPersonId');id(p.id);requireValue(!paymentIds.has(p.id),'invalid');paymentIds.add(p.id);requireValue(p.from!==p.to&&accounts.has(p.from)&&accounts.has(p.to),'group');amount(p.amount);digits(p.currency);date(p.date);requireValue(typeof p.reversed==='boolean','invalid');
   if(own(p,'fromPersonId')||own(p,'toPersonId')){id(p.fromPersonId);id(p.toPersonId);requireValue(people.has(p.fromPersonId)&&people.has(p.toPersonId)&&(p.reversed||p.fromPersonId!==p.toPersonId),'participants');}
  }
  const requests=new Set();for(const r of state.requests){fields(r,'id payload');id(r.id);requireValue(!requests.has(r.id)&&typeof r.payload==='string','invalid');requests.add(r.id);}
  for(const a of state.audit){fields(a,'revision at actor action recordId before');amount(a.revision);requireValue(a.revision<=state.revision&&typeof a.at==='string'&&!Number.isNaN(Date.parse(a.at))&&typeof a.actor==='string'&&a.actor.length<=200&&typeof a.action==='string'&&typeof a.recordId==='string'&&typeof a.before==='string','invalid');}
  return state;
 }
 function balances(state,currency){
  digits(currency);const people=Object.fromEntries(state.people.map(p=>[p.id,{id:p.id,paid:0,share:0,net:0}]));
  const conversions=currency==='SGD'?convertedRecords(state):new Map();
  for(const e of state.expenses.filter(e=>!e.void&&(e.fx?currency==='SGD':e.currency===currency))){const value=e.fx?conversions.get(e.id):e;requireValue(value,'refund');const sign=e.refundOf?-1:1;for(const p of value.payers)people[p.personId].paid+=sign*p.amount;for(const a of value.allocations)people[a.personId].share+=sign*a.amount;}
  const accounts=Object.fromEntries(state.accounts.map(a=>[a.id,{id:a.id,paid:0,share:0,sent:0,received:0,net:0}]));
  for(const p of state.people){const value=people[p.id];value.net=sum([value.paid,-value.share]);const account=accounts[p.accountId];account.paid+=value.paid;account.share+=value.share;}
  for(const p of state.payments.filter(p=>!p.reversed&&p.currency===currency)){const ids=paymentPeople(state,p),from=state.people.find(x=>x.id===ids.fromPersonId),to=state.people.find(x=>x.id===ids.toPersonId);requireValue(from&&to,'participants');accounts[from.accountId].sent+=p.amount;accounts[to.accountId].received+=p.amount;}
  for(const a of Object.values(accounts))a.net=sum([a.paid,-a.share,a.sent,-a.received]);
  requireValue(sum(Object.values(accounts).map(a=>a.net))===0,'invalid');return {people,accounts};
 }
 function plan(state,currency){
  const values=Object.values(balances(state,currency).accounts),debtors=values.filter(x=>x.net<0).map(x=>({id:x.id,remaining:-x.net})),creditors=values.filter(x=>x.net>0).map(x=>({id:x.id,remaining:x.net})),result=[];
  const order=(a,b)=>b.remaining-a.remaining||(a.id<b.id?-1:1);
  while(debtors.length&&creditors.length){debtors.sort(order);creditors.sort(order);const d=debtors[0],c=creditors[0],value=Math.min(d.remaining,c.remaining);result.push({from:d.id,to:c.id,amount:value,currency});d.remaining-=value;c.remaining-=value;if(!d.remaining)debtors.shift();if(!c.remaining)creditors.shift();}
  return result;
 }
 function apply(state,request,actor='device',at=new Date().toISOString()){
  validate(state);fields(request,'id revision type payload resetEpoch');id(request.id);amount(request.revision,true);requireValue(typeof actor==='string'&&actor.length<=200,'invalid');
  if(own(request,'resetEpoch'))requireValue(Number.isSafeInteger(request.resetEpoch)&&request.resetEpoch>0,'invalid');requireValue(request.resetEpoch===state.resetEpoch,'reset');
  const payload=JSON.stringify({type:request.type,payload:request.payload}),prior=state.requests.find(r=>r.id===request.id);
  if(prior){requireValue(prior.payload===payload,'conflict');return clone(state);}
  requireValue(request.revision===state.revision,'stale');const next=clone(state),p=request.payload;requireValue(object(p),'invalid');let before='',recordId=p.id||request.id;
  function entry(list){const found=list.find(x=>x.id===p.id);requireValue(found,'invalid');before=JSON.stringify(found);return found;}
  switch(request.type){
   case 'person':{
    fields(p,'id name');id(p.id);name(p.name);requireValue(!next.people.some(x=>x.id===p.id),'participants');const accountId='a_'+p.id;id(accountId);next.people.push({id:p.id,name:p.name,accountId});next.accounts.push({id:accountId,name:p.name,contactId:p.id});break;
   }
   case 'group':{
    fields(p,'id name members contactId');id(p.id);name(p.name);requireValue(Array.isArray(p.members)&&p.members.length>0&&new Set(p.members).size===p.members.length&&p.members.includes(p.contactId)&&p.members.every(personId=>next.people.some(x=>x.id===personId)),'group');
    const legacy=next.payments.filter(x=>!own(x,'fromPersonId'));
    before=JSON.stringify({accounts:next.accounts,people:next.people.map(x=>({id:x.id,accountId:x.accountId})),payments:legacy});
    // Freeze legacy contacts before renaming, changing contacts or moving any
    // member. Original payment accounts/amounts and reversed records stay intact.
    for(const payment of legacy)Object.assign(payment,paymentPeople(next,payment));
    // Removing a member restores an individual account; historical accounts remain named.
    next.people.forEach(x=>{if(x.accountId===p.id&&!p.members.includes(x.id)){x.accountId='a_'+x.id;while(x.accountId===p.id||next.people.some(y=>y.id!==x.id&&y.accountId===x.accountId))x.accountId='i_'+x.accountId;if(!next.accounts.some(a=>a.id===x.accountId))next.accounts.push({id:x.accountId,name:x.name,contactId:x.id});}if(p.members.includes(x.id))x.accountId=p.id;});
    next.accounts=next.accounts.filter(a=>a.id!==p.id&&(next.people.some(x=>x.accountId===a.id)||next.payments.some(x=>x.from===a.id||x.to===a.id)));next.accounts.push({id:p.id,name:p.name,contactId:p.contactId});
    for(const a of next.accounts){const members=next.people.filter(x=>x.accountId===a.id);if(members.length&&!members.some(x=>x.id===a.contactId))a.contactId=members[0].id;}break;
   }
   case 'expense':{
    fields(p,'id description note currency total date payers split fx');const existing=next.expenses.find(e=>e.id===p.id);
    if(existing){requireValue(!existing.void&&!existing.refundOf&&!next.expenses.some(x=>x.refundOf===existing.id&&!x.void),'refund');before=JSON.stringify(existing);}
    const split=clone(p.split);fields(split,'mode basis entries');requireValue(Array.isArray(split.entries),'participants');split.entries=split.entries.map(e=>{fields(e,'personId value');return {...e,...(split.basis==='account'?{accountId:next.people.find(x=>x.id===e.personId)?.accountId}:{})};});
    const expense={...clone(p),split,allocations:allocate(next,p.total,split),void:false};if(existing)next.expenses[next.expenses.indexOf(existing)]=expense;else next.expenses.push(expense);break;
   }
   case 'void':{fields(p,'id');const e=entry(next.expenses);requireValue(!e.void&&!next.expenses.some(x=>x.refundOf===e.id&&!x.void),'refund');e.void=true;break;}
   case 'refund':case 'partial_void':{
    fields(p,'id originalId amount date');const e=next.expenses.find(x=>x.id===p.originalId);requireValue(e&&!e.void&&!e.refundOf,'refund');amount(p.amount);requireValue(p.amount<=e.total,'refund');
    const previous=next.expenses.filter(x=>x.refundOf===e.id&&!x.void),remaining=entries=>entries.map(x=>({id:x.personId,weight:x.amount-previous.reduce((n,r)=>n+(r[entries===e.allocations?'allocations':'payers'].find(y=>y.personId===x.personId)?.amount||0),0)}));
    requireValue(p.amount<=e.total-sum(previous.map(x=>x.total)),'refund');const allocations=weighted(p.amount,remaining(e.allocations));next.expenses.push({id:p.id,description:e.description,note:'',currency:e.currency,total:p.amount,date:p.date,payers:weighted(p.amount,remaining(e.payers)),split:{mode:'exact',basis:'person',entries:allocations.map(x=>({personId:x.personId,value:x.amount}))},allocations,refundOf:e.id,void:false,...(e.fx?{fx:clone(e.fx)}:{}),...(request.type==='partial_void'?{adjustment:'void'}:{})});break;
   }
   case 'resolve_rate':{
    fields(p,'quote');const q=p.quote;fields(q,'provider from to date rate1e8 sourceUrl quotedAt');requireValue(Object.keys(q).length===7,'fx');
    fxSnapshot({rate1e8:q.rate1e8,feeBps:0,source:'card-network',date:q.date,quotes:[q]},q.from);requireValue(q.to==='SGD','fx');
    const age=Date.parse(at)-Date.parse(q.quotedAt),archived=archiveQuote(q);requireValue(Number.isFinite(age)&&age>=(archived?0:-5*60*1000)&&(archived||age<=36*60*60*1000)&&(!archived||q.date<=new Date(Date.parse(at)+8*60*60*1000).toISOString().slice(0,10)),'fx');
    const eligible=next.expenses.filter(e=>!e.void&&!e.refundOf&&e.fx?.source==='reference'&&e.fx.pendingCard===q.provider&&e.currency===q.from&&e.date===q.date);
    requireValue(eligible.length>0,'rate_pending');const ids=new Set(eligible.map(e=>e.id)),changed=next.expenses.filter(e=>!e.void&&(ids.has(e.id)||ids.has(e.refundOf)));before=JSON.stringify(changed);
    // Only explicitly provisional snapshots can resolve. Active negative
    // adjustments follow their original; recorded payments and voided history
    // remain intact while remaining settlement balances use the final rate.
    for(const e of changed)e.fx={rate1e8:q.rate1e8,feeBps:e.fx.feeBps,source:'card-network',date:q.date,quotes:[clone(q)]};
    recordId='rate_'+q.provider+'_'+q.from+'_'+q.date;break;
   }
   case 'payment':{
    fields(p,'id from to amount currency date');requireValue(!next.payments.some(x=>x.id===p.id),'invalid');const b=balances(next,p.currency).accounts;
    requireValue(b[p.from]?.net<0&&b[p.to]?.net>0&&p.amount<=Math.min(-b[p.from].net,b[p.to].net),'payment');next.payments.push({...p,...paymentPeople(next,p),reversed:false});break;
   }
   case 'reverse':{fields(p,'id');const payment=entry(next.payments);requireValue(!payment.reversed,'invalid');payment.reversed=true;break;}
   default:throw new Error('invalid');
  }
  next.revision++;next.audit.push({revision:next.revision,at,actor,action:request.type,recordId,before});next.requests.push({id:request.id,payload});validate(next);return next;
 }
 return {initial,validate,apply,allocate,weighted,balances,plan,digits,minor,decimal,money,fxSnapshot,convertedTotal,converted};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseLedger;
else globalThis.EmilieExpenses=createExpenseLedger();
