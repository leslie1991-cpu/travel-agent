const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const createRates=require('../src/expense-rates.js'),api=createRates();
const now='2099-01-02T00:00:00.000Z',date='2099-01-02';
const quote=(provider,rate1e8)=>({provider,from:'JPY',to:'SGD',date,rate1e8,quotedAt:now,sourceUrl:provider==='mastercard'?'https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html':'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html'});
const quotes=[quote('mastercard',850001),quote('visa',860000)];
const mean=api.average('JPY',date,quotes,{now});
assert.equal(mean.status,'available');assert.equal(mean.rate1e8,855001,'Odd scaled sum rounds half up');assert.equal(mean.to,'SGD');assert.equal(mean.date,date);assert.deepEqual(mean.quotes,quotes);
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
console.log('Expense rates: official provenance, same-date/direction card average, half-up precision, missing/stale rejection and Apps Script runtime checks passed.');
