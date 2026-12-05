/* Dated card-network quotes. Saved expense snapshots keep their original rate. */
function createExpenseRates() {
 'use strict';
 const scale=100000000,maxAgeMs=36*60*60*1000;
 const supported='AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VED VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL'.split(' ');
 const hosts={mastercard:['www.mastercard.com','developer.mastercard.com'],visa:['www.visa.com.sg','www.visa.com','usa.visa.com','www.visa.co.uk','developer.visa.com']};
 function check(ok){if(!ok)throw Error('rate_quote');}
 function currency(value){check(typeof value==='string'&&/^[A-Z]{3}$/.test(value)&&(typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('currency'):supported).includes(value));return value;}
 function date(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value);return value;}
 function timestamp(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString()===value);return value;}
 function rate(value){check(Number.isSafeInteger(value)&&value>0&&value<=1000000000000);return value;}
 function rateFromDecimal(value){
  check(typeof value==='string'&&/^\d+(?:\.\d{1,8})?$/.test(value));
  const [whole,fraction='']=value.split('.');return rate(Number(BigInt(whole)*BigInt(scale)+BigInt(fraction.padEnd(8,'0')||'0')));
 }
 function validateQuote(quote){
  check(quote&&typeof quote==='object'&&!Array.isArray(quote)&&Object.keys(quote).length===7&&Object.keys(quote).every(key=>['provider','from','to','date','rate1e8','sourceUrl','quotedAt'].includes(key)));
  check(Object.prototype.hasOwnProperty.call(hosts,quote.provider));currency(quote.from);check(quote.from!=='SGD'&&quote.to==='SGD');date(quote.date);rate(quote.rate1e8);timestamp(quote.quotedAt);
  // Canonical public source references only: no credentials, query secrets or fragments.
  const match=typeof quote.sourceUrl==='string'&&quote.sourceUrl.match(/^https:\/\/([a-z0-9.-]+)(\/[A-Za-z0-9_./-]*)$/);
  check(match&&hosts[quote.provider].includes(match[1])&&quote.sourceUrl.length<=500);
  return JSON.parse(JSON.stringify(quote));
 }
 function average(from,requestedDate,quotes,options={}){
  currency(from);date(requestedDate);const now=options.now===undefined?new Date().toISOString():timestamp(options.now);
  const result={from,to:'SGD',date:requestedDate};
  if(from==='SGD')return {...result,status:'base',rate1e8:scale,quotes:[]};
  if(!Array.isArray(quotes)||quotes.length<2)return {...result,status:'unavailable',reason:'missing',quotes:[]};
  let pair;try{check(quotes.length===2);pair=quotes.map(validateQuote);check(new Set(pair.map(q=>q.provider)).size===2);}catch(_){return {...result,status:'unavailable',reason:'invalid',quotes:[]};}
  if(pair.some(q=>q.from!==from||q.to!=='SGD'||q.date!==requestedDate))return {...result,status:'unavailable',reason:'date_or_currency',quotes:[]};
  if(pair.some(q=>Date.parse(now)-Date.parse(q.quotedAt)>maxAgeMs||Date.parse(q.quotedAt)-Date.parse(now)>5*60*1000))return {...result,status:'unavailable',reason:'stale',quotes:[]};
  pair.sort((a,b)=>a.provider<b.provider?-1:1);
  const rate1e8=Number((BigInt(pair[0].rate1e8)+BigInt(pair[1].rate1e8)+BigInt(1))/BigInt(2));
  return {...result,status:'available',rate1e8,quotes:pair};
 }
 return {scale,maxAgeMs,currency,date,timestamp,rate,rateFromDecimal,validateQuote,average};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseRates;
else globalThis.EmilieExpenseRates=createExpenseRates();
