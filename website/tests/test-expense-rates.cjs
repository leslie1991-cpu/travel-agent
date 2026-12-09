const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const createRates=require('../src/expense-rates.js'),api=createRates();
const now='2099-01-02T00:00:00.000Z',date='2099-01-02';
const quote=(provider,rate1e8)=>({provider,from:'JPY',to:'SGD',date,rate1e8,quotedAt:now,sourceUrl:provider==='mastercard'?'https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html':'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html'});
const quotes=[quote('mastercard',850001),quote('visa',860000)];
const mean=api.average('JPY',date,quotes,{now});
assert.equal(mean.status,'available');assert.equal(mean.rate1e8,855001,'Odd scaled sum rounds half up');assert.equal(mean.to,'SGD');assert.equal(mean.date,date);assert.deepEqual(mean.quotes,quotes);
for(const [provider,expected]of [['mastercard',850001],['visa',860000]]){
 const selected=api.card('JPY',date,provider,quotes,{now});assert.equal(selected.status,'available');assert.equal(selected.source,'card-network');assert.equal(selected.provider,provider);assert.equal(selected.rate1e8,expected,'Only the selected card network supplies the rate');assert.deepEqual(selected.quotes,[quotes.find(q=>q.provider===provider)]);assert.equal(selected.date,date);assert.equal(selected.to,'SGD');
 const single=api.card('JPY',date,provider,selected.quotes,{now});assert.equal(single.rate1e8,expected,'One selected quote is sufficient');selected.quotes[0].rate1e8=1;assert.equal(quotes.find(q=>q.provider===provider).rate1e8,expected,'Returned provenance cannot alias caller input');
}
for(const [values,reason]of [[[],'missing'],[null,'missing'],[[quotes[1]],'missing'],[[quotes[0],quotes[0]],'invalid'],[[...quotes,quotes[1]],'invalid'],[[{...quotes[0],date:'2099-01-01'},quotes[1]],'date_or_currency'],[[{...quotes[0],from:'USD'},quotes[1]],'date_or_currency'],[[{...quotes[0],quotedAt:'2098-12-30T00:00:00.000Z'},quotes[1]],'stale'],[[{...quotes[0],quotedAt:'2099-01-02T00:06:00.000Z'},quotes[1]],'stale'],[[{...quotes[0],sourceUrl:'https://www.visa.com.sg/rates'},quotes[1]],'invalid'],[[{...quotes[0],extra:'unexpected'}], 'invalid']]){
 const result=api.card('JPY',date,'mastercard',values,{now});assert.equal(result.status,'unavailable');assert.equal(result.reason,reason);assert.deepEqual(result.quotes,[]);assert.equal(Object.hasOwn(result,'rate1e8'),false,'Missing or invalid selected quotes cannot silently use Visa');
}
assert.equal(api.card('JPY',date,'visa',[quotes[0]],{now}).reason,'missing','Missing Visa cannot use Mastercard');
assert.equal(api.card('JPY',date,'mastercard',[quotes[0],{...quotes[1],quotedAt:'2098-12-30T00:00:00.000Z'}],{now}).rate1e8,850001,'An unrelated network does not control selected quote freshness');
assert.equal(api.card('SGD',date,'mastercard',[],{now}).status,'base');
for(const provider of ['average','Visa','constructor','',undefined])assert.throws(()=>api.card('JPY',date,provider,quotes,{now}),/rate_quote/);
assert.throws(()=>api.card('ZZQ',date,'visa',quotes,{now}),/rate_quote/);assert.throws(()=>api.card('JPY','2099-02-30','visa',quotes,{now}),/rate_quote/);
assert.equal(api.rateFromDecimal('0.00855001'),855001);assert.equal(api.rateFromDecimal('1'),100000000);assert.throws(()=>api.rateFromDecimal('0.123456789'),/rate_quote/);assert.throws(()=>api.rateFromDecimal('0'),/rate_quote/);
assert.equal(api.average('SGD',date,[],{now}).rate1e8,100000000);assert.equal(api.average('SGD',date,[],{now}).status,'base');
for(const [values,reason]of [[[],'missing'],[[quotes[0]],'missing'],[[quotes[0],quotes[0]],'invalid'],[[quotes[0],{...quotes[1],date:'2099-01-01'}],'date_or_currency'],[[quotes[0],{...quotes[1],from:'USD'}],'date_or_currency'],[[quotes[0],{...quotes[1],to:'JPY'}],'invalid'],[[quotes[0],{...quotes[1],quotedAt:'2098-12-30T00:00:00.000Z'}],'stale'],[[quotes[0],{...quotes[1],quotedAt:'2099-01-02T00:06:00.000Z'}],'stale']]){
 const result=api.average('JPY',date,values,{now});assert.equal(result.status,'unavailable');assert.equal(result.reason,reason);assert.equal(Object.hasOwn(result,'rate1e8'),false,'Unavailable quotes must not provide a fallback rate');
}
for(const alter of [q=>q.sourceUrl='https://www.mastercard.com.evil.invalid/rates',q=>q.sourceUrl='http://www.mastercard.com/rates',q=>q.sourceUrl='https://user:password@www.mastercard.com/rates',q=>q.sourceUrl='https://www.mastercard.com/rates?token=secret',q=>q.sourceUrl='https://www.mastercard.com/rates#secret',q=>q.sourceUrl='https://www.visa.com.sg/rates',q=>q.provider='constructor',q=>q.rate1e8=Infinity,q=>q.rate1e8=0,q=>q.quotedAt='2099-01-02',q=>q.quotedAt='2099-02-30T00:00:00.000Z',q=>q.date='2099-02-30',q=>q.extra='ignored']){
 const changed=structuredClone(quotes[0]);alter(changed);assert.throws(()=>api.validateQuote(changed),/rate_quote/);
}
assert.throws(()=>api.average('ZZQ',date,quotes,{now}),/rate_quote/);assert.throws(()=>api.average('JPY','2099-02-30',quotes,{now}),/rate_quote/);
const before=JSON.stringify(quotes);api.average('JPY',date,[...quotes].reverse(),{now});assert.equal(JSON.stringify(quotes),before,'Quote validation and sorting must preserve input');
const source=fs.readFileSync(path.join(__dirname,'../src/expense-rates.js'),'utf8').replace(/\nif\(typeof module!==[\s\S]*$/,'');require('../scripts/apps-script-syntax.cjs').check(source,'FX pure module');
const ctx=vm.createContext({Intl:{NumberFormat:Intl.NumberFormat,supportedValuesOf:undefined}});vm.runInContext(source+'\nvar rates=createExpenseRates();',ctx);assert.equal(ctx.rates.average('JPY',date,quotes,{now}).rate1e8,855001);
assert.equal(ctx.rates.card('JPY',date,'mastercard',quotes,{now}).rate1e8,850001);
async function referenceChecks(){
 const reply=[{date:'2099-01-02',base:'JPY',quote:'SGD',rate:0.00855001}],options={now};
 const value=api.reference('JPY',date,reply,options);assert.equal(value.status,'available');assert.equal(value.source,'reference');assert.equal(value.rate1e8,855001);assert.equal(value.date,date);
 assert.deepEqual(value.reference,{provider:'ECB',from:'JPY',to:'SGD',date,rate1e8:855001,sourceUrl:'https://api.frankfurter.dev/v2/rates',quotedAt:now});assert.equal(Object.hasOwn(value,'quotes'),false,'ECB references must never masquerade as card quotes');
 assert.equal(api.reference('JPY','2099-01-09',reply,{now:'2099-01-09T00:00:00.000Z'}).status,'available','Seven-day source lag is permitted');
 assert.equal(api.reference('JPY','2099-01-10',reply,{now:'2099-01-10T00:00:00.000Z'}).reason,'stale');
 assert.equal(api.reference('JPY','2099-01-01',reply,options).reason,'future_date','A quote after the requested historical date is invalid');
 assert.equal(api.reference('JPY','2100-01-01',reply,options).date,'2099-01-02','Future expense dates retain the actual current source date');
 assert.equal(api.reference('JPY','2100-01-01',[{...reply[0],date:'2099-01-03'}],options).reason,'future_date','Future expense dates cannot authorize a future source quote');
 assert.equal(api.reference('JPY',date,[{...reply[0],rate:0.123456785}],options).rate1e8,12345679,'Reference scaling rounds decimal ties exactly');
 assert.equal(api.reference('JPY',date,[{...reply[0],rate:5e-8}],options).rate1e8,5,'Reference scaling accepts small scientific notation');
 for(const bad of [[],[reply[0],reply[0]],{},[{...reply[0],base:'SGD',quote:'JPY'}],[{...reply[0],date:'2099-02-30'}],[{...reply[0],rate:0}],[{...reply[0],rate:-1}],[{...reply[0],rate:Infinity}],[{...reply[0],rate:NaN}],[{...reply[0],rate:'0.0085'}],[{...reply[0],secret:'unexpected'}]])assert.equal(api.reference('JPY',date,bad,options).status,'unavailable');
 const fallback=ctx.rates.reference('JPY',date,reply,options);assert.equal(fallback.rate1e8,855001);

 const fetchApi=createRates(),requests=[];
 const fetchImpl=async(url,request)=>{requests.push({url,request});return {ok:true,json:async()=>reply};};
 const first=await fetchApi.fetchReference('JPY','2100-01-01',{now,fetchImpl});assert.equal(first.status,'available');
 const url=new URL(requests[0].url);assert.equal(url.origin,'https://api.frankfurter.dev');assert.equal(url.pathname,'/v2/rates');assert.equal(url.searchParams.get('base'),'JPY');assert.equal(url.searchParams.get('quotes'),'SGD');assert.equal(url.searchParams.get('providers'),'ECB');assert.equal(url.searchParams.get('date'),date);assert.equal(requests[0].request.credentials,'omit');assert.ok(requests[0].request.signal);assert.equal(requests[0].request.method,'GET');
 first.reference.rate1e8=1;
 const second=await fetchApi.fetchReference('JPY','2100-01-01',{now:'2099-01-02T01:00:00.000Z',fetchImpl});assert.equal(second.reference.rate1e8,855001);assert.equal(second.reference.quotedAt,now,'Cached quotes retain their real retrieval timestamp');assert.equal(requests.length,1);
 await fetchApi.fetchReference('JPY','2100-01-01',{now:'2099-01-02T06:00:00.000Z',fetchImpl});assert.equal(requests.length,2,'A six-hour-old quote is refreshed');
 await fetchApi.fetchReference('JPY','2100-01-01',{now:'2099-01-03T00:00:00.000Z',fetchImpl});assert.equal(requests.length,3,'A new day refreshes the daily cache');
 const missing=await fetchApi.fetchReference('USD',date,{now,fetchImpl:async()=>({ok:false})});assert.equal(missing.status,'unavailable');assert.equal(Object.hasOwn(missing,'rate1e8'),false);
 assert.equal((await createRates().fetchReference('JPY',date,{now,fetchImpl:async()=>{throw Error('Network unavailable');}})).status,'unavailable');
 assert.equal((await createRates().fetchReference('JPY',date,{now,fetchImpl:async()=>({ok:true,json:async()=>[]})})).status,'unavailable');
 assert.equal((await createRates().fetchReference('JPY',date,{now,fetchImpl:async()=>({ok:true,json:async()=>{throw Error('Not JSON');}})})).status,'unavailable');
 const stale=await fetchApi.fetchReference('JPY',date,{now:'2099-01-03T07:00:00.000Z',fetchImpl:async()=>({ok:false})});assert.equal(stale.status,'unavailable','Expired cache must not hide a failed refresh');
 assert.equal((await fetchApi.fetchReference('SGD',date,{now,fetchImpl:()=>{throw Error('No network for SGD');}})).status,'base');
 console.log('Expense rates: selected card-network provenance, legacy averages and live-reference validation, precision, missing/stale rejection, timeout and daily cache checks passed.');
}
async function sheetChecks(){
 const sheetApi=createRates(),requestedDate='2026-12-04',retrieved='2026-12-05T00:00:00.000Z',current='2027-01-15T00:00:00.000Z',revision='e31b516ec8961465e2d1e2567687f56ad171b98f',endpoint='https://script.google.com/macros/s/test-deployment/exec';
 const headers=['Requested date','Currency','To','Network','Rate','Rate type','Source response date','Retrieved UTC','Source URL','Archive revision','Verification'];
 const archiveUrl=provider=>'https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/history/2026/12/'+provider+'/2026-12-04.json';
 const row=(provider='mastercard',amount=0.0080919)=>[requestedDate,'JPY','SGD',provider,amount,'archive',requestedDate,retrieved,archiveUrl(provider),revision,'User calculator sample matched'];
 const requests=[],fetchImpl=async(url,request)=>{requests.push({url,request});return {ok:true,text:async()=>JSON.stringify({v:1,rows:[headers,row()]})};};
 const options={endpoint,now:current,fetchImpl},result=await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',options);
 assert.equal(result.status,'available');assert.equal(result.rate1e8,809190);assert.equal(result.provider,'mastercard');assert.deepEqual(result.quotes,[{provider:'mastercard',from:'JPY',to:'SGD',date:requestedDate,rate1e8:809190,sourceUrl:archiveUrl('mastercard'),quotedAt:retrieved}]);assert.equal(Object.keys(result.quotes[0]).length,7);
 const sent=new URL(requests[0].url);assert.equal(sent.origin,'https://script.google.com');assert.equal(sent.pathname,'/macros/s/test-deployment/exec');assert.equal(sent.searchParams.get('v'),'1');assert.equal(sent.searchParams.get('from'),'JPY');assert.equal(sent.searchParams.get('date'),requestedDate);assert.equal(sent.searchParams.get('provider'),'mastercard');assert.equal(requests[0].request.credentials,'omit');assert.equal(requests[0].request.cache,'no-store');assert.equal(requests[0].request.headers.Accept,'application/json');assert.ok(requests[0].request.signal);assert.equal(requests[0].request.method,'GET');
 result.quotes[0].rate1e8=1;const again=await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',options);assert.equal(again.rate1e8,809190);assert.equal(requests.length,2,'No stale transport cache masks newly available archive rows');assert.equal(again.quotes[0].quotedAt,retrieved,'Original retrieval time remains fixed after repeated reads');
 const load=async(rows,extra={})=>sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify({v:1,rows:[headers,...rows]})}),...extra});
 const visa=await sheetApi.fetchSheet('JPY',requestedDate,'visa',{...options,fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify({v:1,rows:[headers,row('visa','0.0080906432')]})})});assert.equal(visa.rate1e8,809064,'Archive precision rounds to the existing1e8 scale');assert.equal(visa.quotes[0].quotedAt,retrieved);assert.equal(visa.quotes[0].sourceUrl,archiveUrl('visa'));
 assert.equal((await load([row(),row()])).reason,'invalid','Selected key duplicates are rejected');assert.equal((await load([row('visa')])).reason,'missing');assert.equal((await load([])).reason,'missing');
 for(const type of ['ecb-estimate','manual']){const changed=row();changed[5]=type;assert.equal((await load([changed])).reason,'missing','Provisional/manual sheet entries cannot become card quotes');}
 for(const [column,value]of [[2,'JPY'],[4,-0.008],[4,0],[4,'0.008 SGD'],[4,'Infinity'],[6,'2026-12-05'],[6,'2026-11-01'],[7,'not a timestamp'],[8,archiveUrl('visa')],[9,'0'.repeat(40)]]){const changed=row();changed[column]=value;assert.equal((await load([changed])).status,'unavailable','Bad archive column '+column+' must fail');}
 const future=row();future[7]='2027-01-15T00:00:00.001Z';assert.equal((await load([future])).reason,'stale','Even a millisecond-future archive retrieval is rejected');
 const fixed=again.quotes[0];assert.equal(sheetApi.isArchiveQuote(fixed),true);assert.equal(sheetApi.card('JPY',requestedDate,'mastercard',[fixed],{now:current}).status,'available','Immutable historical archive does not expire after36hours');assert.equal(sheetApi.card('JPY',requestedDate,'mastercard',[{...fixed,sourceUrl:quotes[0].sourceUrl}],{now:current}).reason,'stale','Imported official quotes retain36hour freshness');
 for(const sourceUrl of [archiveUrl('mastercard').replace(revision,'data'),archiveUrl('mastercard').replace('/2026/12/','/2026/11/'),archiveUrl('mastercard').replace('/2026-12-04.json','/2026-12-03.json'),archiveUrl('mastercard').replace('cary17','other'),archiveUrl('visa'),archiveUrl('mastercard')+'?token=x',archiveUrl('mastercard')+'#fragment',archiveUrl('mastercard').replace('https:','http:')]){assert.equal(sheetApi.isArchiveQuote({...fixed,sourceUrl}),false);assert.throws(()=>sheetApi.validateQuote({...fixed,sourceUrl}),/rate_quote/);}
 assert.equal(sheetApi.isArchiveQuote({sourceUrl:archiveUrl('mastercard')}),false);assert.equal(sheetApi.isArchiveQuote(null),false);
 const futureDate=await sheetApi.fetchSheet('JPY','2027-01-16','mastercard',{...options,fetchImpl:()=>{throw Error('Future dates must not fetch');}});assert.equal(futureDate.reason,'future_date');
 const singaporeRow=row();singaporeRow[0]='2026-12-05';singaporeRow[6]='2026-12-05';singaporeRow[7]='2026-12-04T16:00:00.000Z';singaporeRow[8]=archiveUrl('mastercard').replace('2026-12-04.json','2026-12-05.json');const singapore=await sheetApi.fetchSheet('JPY','2026-12-05','mastercard',{...options,now:'2026-12-04T16:00:00.000Z',fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify({v:1,rows:[headers,singaporeRow]})})});assert.equal(singapore.status,'available','Singapore calendar day governs future-date gating');
 assert.equal((await sheetApi.fetchSheet('SGD',requestedDate,'visa',{now:current,fetchImpl:()=>{throw Error('SGD requires no lookup');}})).status,'base');
 for(const endpointValue of ['http://script.google.com/macros/s/x/exec','https://evil.invalid/macros/s/x/exec','https://script.google.com/macros/s/x/dev',endpoint+'?from=USD',endpoint+'#secret'])assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,endpoint:endpointValue,fetchImpl:()=>{throw Error('Invalid endpoint must not fetch');}})).reason,'invalid');
 for(const body of ['not JSON',JSON.stringify({v:2,rows:[headers,row()]}),JSON.stringify({v:1,rows:[headers.slice(1),row()]}),JSON.stringify({v:1,rows:[headers,null]}),' '.repeat(8*1024*1024+1)])assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,fetchImpl:async()=>({ok:true,text:async()=>body})})).reason,'invalid');
 assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,fetchImpl:async()=>({ok:true,headers:{get:()=>String(8*1024*1024+1)},text:()=>{throw Error('Oversized declared bodies must not be read');}})})).status,'unavailable');
 assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,fetchImpl:async()=>({ok:false})})).reason,'network');
 assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,fetchImpl:async()=>{throw Error('Network unavailable');}})).reason,'network');
 const currentLocation=globalThis.location;globalThis.location={origin:'https://travel.invalid'};
 try{
  const managedCalls=[],managed=await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,endpoint:'https://travel.invalid/api/rates',fetchImpl:async(url,request)=>{managedCalls.push({url,request});return {ok:true,text:async()=>JSON.stringify({v:1,rows:[headers,row()]})};}});
  assert.equal(managed.status,'available');assert.equal(managed.rate1e8,again.rate1e8);assert.equal(managedCalls.length,1);assert.equal(new URL(managedCalls[0].url).pathname,'/api/rates');assert.equal(managedCalls[0].request.credentials,'omit');
  for(const endpoint of ['https://other.invalid/api/rates','https://travel.invalid/api/admin','https://travel.invalid/api/rates?from=MYR','https://user:password@travel.invalid/api/rates'])assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,endpoint,fetchImpl:()=>{throw Error('Untrusted endpoint must never fetch');}})).reason,'invalid');
  let calls=0;assert.equal((await sheetApi.fetchSheet('JPY',requestedDate,'mastercard',{...options,endpoint:'https://travel.invalid/api/rates',fetchImpl:async()=>{calls++;return {ok:false};}})).reason,'network');assert.equal(calls,1,'Managed endpoint failure must not retry a legacy Google rate reader');
 }finally{if(currentLocation===undefined)delete globalThis.location;else globalThis.location=currentLocation;}
 console.log('Expense rates: public Google and same-origin D1 transport, pinned archive provenance, historical persistence, precision, duplicate/schema/future rejection and request isolation checks passed.');
}
Promise.all([referenceChecks(),sheetChecks()]).catch(error=>{console.error(error);process.exitCode=1;});
