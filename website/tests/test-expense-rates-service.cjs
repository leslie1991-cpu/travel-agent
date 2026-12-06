const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ledger=require('../src/shared-expenses.js')(),rates=require('../src/expense-rates.js')();
const code=fs.readFileSync(path.join(__dirname,'../shared-expenses/Code.gs'),'utf8'),service=fs.readFileSync(path.join(__dirname,'../shared-expenses/ExpenseRates.gs'),'utf8');
require('../scripts/apps-script-syntax.cjs').check(service,'FX service');
assert.doesNotMatch(service,/UrlFetchApp|SpreadsheetApp|DriveApp|setSharing|createFile|createTrigger|Logger\.|console\./);
const now=new Date().toISOString(),date=now.slice(0,10),quote=provider=>({provider,from:'JPY',to:'SGD',date,rate1e8:provider==='mastercard'?850000:860000,quotedAt:now,sourceUrl:provider==='mastercard'?'https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html':'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html'}),quotes=[quote('mastercard'),quote('visa')];
function harness(){
 const h={actor:'owner@example.invalid',effective:null,writes:0,releases:0,locked:false,lockAvailable:true,failReadback:false};
 h.data={EXPENSE_TRIPS:JSON.stringify({example:{fileId:'private-file-0000000000000',currency:'SGD',organizers:['owner@example.invalid'],editors:['editor@example.invalid'],viewers:['viewer@example.invalid']},second:{fileId:'private-file-1111111111111',currency:'SGD',organizers:['owner@example.invalid'],editors:[],viewers:[]}})};
 const properties={getProperty:key=>h.failReadback&&key.startsWith('EXPENSE_RATE_CACHE_V1_')?'{}':h.data[key]||null,setProperty:(key,value)=>{assert.equal(h.locked,true);h.data[key]=value;h.writes++;}};
 h.ctx=vm.createContext({ExpenseLedger:ledger,ExpenseRates:rates,Session:{getActiveUser:()=>({getEmail:()=>h.actor}),getEffectiveUser:()=>({getEmail:()=>h.effective??h.actor})},PropertiesService:{getScriptProperties:()=>properties},DriveApp:{getFileById:()=>{throw Error('Rate service must never read the ledger');}},LockService:{getScriptLock:()=>({tryLock:()=>{h.locked=h.lockAvailable;return h.lockAvailable;},releaseLock:()=>{h.locked=false;h.releases++;}})}});
 vm.runInContext(code+'\n'+service,h.ctx);return h;
}
{
 const h=harness();assert.equal(h.ctx.getExpenseRates('example','JPY',date).status,'unavailable');assert.equal(h.writes,0);
 h.actor='stranger@example.invalid';assert.throws(()=>h.ctx.getExpenseRates('example','JPY',date),/access/);assert.throws(()=>h.ctx.importExpenseRates('example',quotes),/access/);assert.equal(h.writes,0);
 h.actor='viewer@example.invalid';assert.equal(h.ctx.getExpenseRates('example','JPY',date).status,'unavailable');assert.throws(()=>h.ctx.importExpenseRates('example',quotes),/access/);
 h.actor='editor@example.invalid';assert.throws(()=>h.ctx.importExpenseRates('example',quotes),/access/);
 h.actor='owner@example.invalid';assert.throws(()=>h.ctx.getExpenseRates('../example','JPY',date),/access/);assert.throws(()=>h.ctx.getExpenseRates('example','../USD',date),/rate_quote/);
 assert.throws(()=>h.ctx.getExpenseRates('example','JPY',date,'average'),/rate_quote/);
}
{
 const h=harness(),result=h.ctx.importExpenseRates('example',quotes);assert.equal(result.status,'available');assert.equal(result.rate1e8,855000);assert.equal(h.writes,1);assert.equal(h.releases,1);
 assert.equal(h.ctx.getExpenseRates('example','JPY',date).rate1e8,855000);assert.equal(h.ctx.getExpenseRates('second','JPY',date).status,'unavailable','Trip rate imports must be isolated');
 for(const provider of ['mastercard','visa'])assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).rate1e8,quote(provider).rate1e8,'Selected network never returns the mean');
 const record=JSON.parse(h.data['EXPENSE_RATE_CACHE_V1_example_JPY_'+date]);assert.equal(record.method,'organizer-import');assert.equal(record.importedBy,'owner@example.invalid');assert.deepEqual(record.quotes,quotes);
 const old=quotes.map(q=>({...q,quotedAt:new Date(Date.now()-rates.maxAgeMs-1000).toISOString()}));assert.throws(()=>h.ctx.importExpenseRates('example',old),/rate_quote/);assert.equal(h.writes,1,'Stale imports cannot replace a valid quote pair');
 record.quotes=old;h.data['EXPENSE_RATE_CACHE_V1_example_JPY_'+date]=JSON.stringify(record);assert.equal(h.ctx.getExpenseRates('example','JPY',date).reason,'stale');
}
for(const provider of ['mastercard','visa']){
 const h=harness(),other=provider==='visa'?'mastercard':'visa',key='EXPENSE_RATE_CACHE_V1_example_JPY_'+date;
 const result=h.ctx.importExpenseRates('example',[quote(provider)]);assert.equal(result.provider,provider);assert.equal(result.rate1e8,quote(provider).rate1e8);assert.equal(result.quotes.length,1);
 assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).status,'available');assert.equal(h.ctx.getExpenseRates('example','JPY',date,other).reason,'missing');assert.equal(h.ctx.getExpenseRates('example','JPY',date).reason,'missing');
 for(const actor of ['viewer@example.invalid','editor@example.invalid']){h.actor=actor;assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).rate1e8,result.rate1e8);assert.throws(()=>h.ctx.importExpenseRates('example',[quote(other)]),/access/);}
 h.actor='owner@example.invalid';h.ctx.importExpenseRates('example',[quote(other)]);assert.equal(JSON.parse(h.data[key]).quotes.length,2);assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).rate1e8,quote(provider).rate1e8);
 const replacement={...quote(provider),rate1e8:880000};h.ctx.importExpenseRates('example',[replacement]);assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).rate1e8,880000);assert.equal(h.ctx.getExpenseRates('example','JPY',date,other).rate1e8,quote(other).rate1e8,'Reimport preserves the other network');
 const writes=h.writes,before=h.data[key],stale={...quote(provider),quotedAt:new Date(Date.now()-rates.maxAgeMs-1000).toISOString()};
 const olderFresh={...quote(provider),quotedAt:new Date(Date.parse(now)-60000).toISOString(),rate1e8:840000};
 for(const invalid of [[],[quote(provider),quote(provider)],[stale],[olderFresh],[quote(provider),{...quote(other),from:'USD'}],[{...quote(provider),quotedAt:new Date(Date.now()+10*60*1000).toISOString()}]])assert.throws(()=>h.ctx.importExpenseRates('example',invalid),/rate_quote/);
 assert.equal(h.writes,writes);assert.equal(h.data[key],before,'Invalid imports preserve the existing network cache');
 const record=JSON.parse(before);record.quotes.find(q=>q.provider===other).quotedAt=stale.quotedAt;h.data[key]=JSON.stringify(record);
 assert.equal(h.ctx.importExpenseRates('example',[quote(provider)]).status,'available','A stale opposite network cannot reject a fresh single import');
 assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).status,'available');assert.equal(h.ctx.getExpenseRates('example','JPY',date,other).reason,'stale');
 assert.equal(h.ctx.getExpenseRates('example','JPY',date).reason,'stale');
 for(const malformed of ['not json',JSON.stringify({...record,quotes:[quote(provider),quote(provider)]})]){
  h.data[key]=malformed;assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).reason,'invalid');
  h.ctx.importExpenseRates('example',[quote(provider)]);assert.equal(h.ctx.getExpenseRates('example','JPY',date,provider).status,'available','Organizer can repair malformed caches');assert.equal(JSON.parse(h.data[key]).quotes.length,1);
 }
}
{
 const h=harness();h.failReadback=true;assert.throws(()=>h.ctx.importExpenseRates('example',quotes),/save_unknown/);assert.equal(h.locked,false);assert.equal(h.releases,1);
 const busy=harness();busy.lockAvailable=false;assert.throws(()=>busy.ctx.importExpenseRates('example',quotes),/busy/);assert.equal(busy.writes,0);
}
{
 const h=harness();assert.throws(()=>h.ctx.refreshExpenseRateCache_(),/access/);h.data.EXPENSE_RATE_MAINTAINER=h.actor;assert.equal(h.ctx.refreshExpenseRateCache_().reason,'import_missing');
 h.data.EXPENSE_RATE_IMPORT_V1=JSON.stringify({v:1,trip:'example',quotes});assert.equal(h.ctx.refreshExpenseRateCache_().updated,1);assert.equal(h.ctx.getExpenseRates('example','JPY',date).status,'available');
 const single=harness();single.data.EXPENSE_RATE_MAINTAINER=single.actor;single.data.EXPENSE_RATE_IMPORT_V1=JSON.stringify({v:1,trip:'example',quotes:[quotes[0],{...quotes[1],from:'USD'}]});assert.equal(single.ctx.refreshExpenseRateCache_().updated,2);assert.equal(single.writes,2);assert.equal(single.ctx.getExpenseRates('example','JPY',date,'mastercard').status,'available');assert.equal(single.ctx.getExpenseRates('example','JPY',date,'visa').reason,'missing');assert.equal(single.ctx.getExpenseRates('example','USD',date,'visa').status,'available');
 const bad=harness();bad.data.EXPENSE_RATE_MAINTAINER=bad.actor;bad.data.EXPENSE_RATE_IMPORT_V1=JSON.stringify({v:1,trip:'example',quotes:[quotes[0],{...quotes[1],from:'USD'},{...quotes[1],from:'USD'}]});assert.throws(()=>bad.ctx.refreshExpenseRateCache_(),/rate_quote/);assert.equal(bad.writes,0,'Validate all groups and duplicate providers before importing a batch');
 bad.data.EXPENSE_RATE_IMPORT_V1=JSON.stringify({v:1,trip:'example',quotes:[quotes[0],{...quotes[1],from:'USD',quotedAt:new Date(Date.now()-rates.maxAgeMs-1000).toISOString()}]});assert.throws(()=>bad.ctx.refreshExpenseRateCache_(),/rate_quote/);assert.equal(bad.writes,0,'A later stale single quote blocks the whole staging batch');
 bad.data.EXPENSE_RATE_IMPORT_V1=JSON.stringify({v:1,trip:'unknown',quotes});assert.throws(()=>bad.ctx.refreshExpenseRateCache_(),/access/);assert.equal(bad.writes,0);
 const regression=harness();regression.ctx.importExpenseRates('example',[{...quotes[1],from:'USD'}]);const before={...regression.data},writes=regression.writes;regression.data.EXPENSE_RATE_MAINTAINER=regression.actor;
 regression.data.EXPENSE_RATE_IMPORT_V1=JSON.stringify({v:1,trip:'example',quotes:[quotes[0],{...quotes[1],from:'USD',quotedAt:new Date(Date.parse(now)-60000).toISOString()}]});
 assert.throws(()=>regression.ctx.refreshExpenseRateCache_(),/rate_quote/);assert.equal(regression.writes,writes,'An older still-fresh quote in a later group blocks all batch writes');assert.equal(regression.data['EXPENSE_RATE_CACHE_V1_example_JPY_'+date],undefined);assert.equal(regression.data['EXPENSE_RATE_CACHE_V1_example_USD_'+date],before['EXPENSE_RATE_CACHE_V1_example_USD_'+date]);
}
console.log('Expense rate service: authenticated scoped imports, cache freshness, private fixed properties, scheduled staging validation and read-back checks passed.');
