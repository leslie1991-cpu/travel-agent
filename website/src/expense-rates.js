/* Dated card-network and ECB reference quotes. Saved expense rates stay fixed. */
function createExpenseRates() {
 'use strict';
 const scale=100000000,maxAgeMs=36*60*60*1000;
 const supported='AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VED VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL'.split(' ');
 const hosts={mastercard:['www.mastercard.com','developer.mastercard.com'],visa:['www.visa.com.sg','www.visa.com','usa.visa.com','www.visa.co.uk','developer.visa.com']};
 const sheetEndpoint='https://script.google.com/macros/s/AKfycbzUqit_sqstzKOMZKAJdTrN7hCbZAPuCTUDZ99y5q1hHUBkXF3LzU8lZaTJ-LHVPRIHAQ/exec';
 const referenceUrl='https://api.frankfurter.dev/v2/rates',referenceCache=new Map(),referenceCacheMs=6*60*60*1000;
 function check(ok){if(!ok)throw Error('rate_quote');}
 function currency(value){check(typeof value==='string'&&/^[A-Z]{3}$/.test(value)&&(typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('currency'):supported).includes(value));return value;}
 function date(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value);return value;}
 function timestamp(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString()===value);return value;}
 function rate(value){check(Number.isSafeInteger(value)&&value>0&&value<=1000000000000);return value;}
 function rateFromDecimal(value){
  check(typeof value==='string'&&/^\d+(?:\.\d{1,8})?$/.test(value));
  const [whole,fraction='']=value.split('.');return rate(Number(BigInt(whole)*BigInt(scale)+BigInt(fraction.padEnd(8,'0')||'0')));
 }
 function isArchiveQuote(quote){
  if(!quote||typeof quote.sourceUrl!=='string'||typeof quote.date!=='string')return false;
  const match=quote.sourceUrl.match(/^https:\/\/raw\.githubusercontent\.com\/cary17\/daily-exchange-rates\/([a-f0-9]{40})\/history\/(\d{4})\/(\d{2})\/(mastercard|visa)\/(\d{4}-\d{2}-\d{2})\.json$/);
  return !!match&&match[4]===quote.provider&&match[5]===quote.date&&match[2]===quote.date.slice(0,4)&&match[3]===quote.date.slice(5,7);
 }
 function quoteStale(quote,now){
  if(isArchiveQuote(quote))return Date.parse(quote.quotedAt)>Date.parse(now)||quote.date>new Date(Date.parse(now)+8*60*60*1000).toISOString().slice(0,10);
  return Date.parse(now)-Date.parse(quote.quotedAt)>maxAgeMs||Date.parse(quote.quotedAt)-Date.parse(now)>5*60*1000;
 }
 function validateQuote(quote){
  check(quote&&typeof quote==='object'&&!Array.isArray(quote)&&Object.keys(quote).length===7&&Object.keys(quote).every(key=>['provider','from','to','date','rate1e8','sourceUrl','quotedAt'].includes(key)));
  check(Object.prototype.hasOwnProperty.call(hosts,quote.provider));currency(quote.from);check(quote.from!=='SGD'&&quote.to==='SGD');date(quote.date);rate(quote.rate1e8);timestamp(quote.quotedAt);
  // Canonical public source references only: no credentials, query secrets or fragments.
  const match=typeof quote.sourceUrl==='string'&&quote.sourceUrl.match(/^https:\/\/([a-z0-9.-]+)(\/[A-Za-z0-9_./-]*)$/);
  check((isArchiveQuote(quote)||(match&&hosts[quote.provider].includes(match[1])))&&quote.sourceUrl.length<=500);
  return JSON.parse(JSON.stringify(quote));
 }
 function average(from,requestedDate,quotes,options={}){
  currency(from);date(requestedDate);const now=options.now===undefined?new Date().toISOString():timestamp(options.now);
  const result={from,to:'SGD',date:requestedDate};
  if(from==='SGD')return {...result,status:'base',rate1e8:scale,quotes:[]};
  if(!Array.isArray(quotes)||quotes.length<2)return {...result,status:'unavailable',reason:'missing',quotes:[]};
  let pair;try{check(quotes.length===2);pair=quotes.map(validateQuote);check(new Set(pair.map(q=>q.provider)).size===2);}catch(_){return {...result,status:'unavailable',reason:'invalid',quotes:[]};}
  if(pair.some(q=>q.from!==from||q.to!=='SGD'||q.date!==requestedDate))return {...result,status:'unavailable',reason:'date_or_currency',quotes:[]};
  if(pair.some(q=>quoteStale(q,now)))return {...result,status:'unavailable',reason:'stale',quotes:[]};
  pair.sort((a,b)=>a.provider<b.provider?-1:1);
  const rate1e8=Number((BigInt(pair[0].rate1e8)+BigInt(pair[1].rate1e8)+BigInt(1))/BigInt(2));
  return {...result,status:'available',rate1e8,quotes:pair};
 }
 function card(from,requestedDate,provider,quotes,options={}){
  currency(from);date(requestedDate);check(Object.prototype.hasOwnProperty.call(hosts,provider));const now=options.now===undefined?new Date().toISOString():timestamp(options.now);
  const result={from,to:'SGD',date:requestedDate,source:'card-network',provider},unavailable=reason=>({...result,status:'unavailable',reason,quotes:[]});
  if(from==='SGD')return {...result,status:'base',rate1e8:scale,quotes:[]};
  if(!Array.isArray(quotes)||!quotes.length)return unavailable('missing');
  if(quotes.length>2)return unavailable('invalid');
  const selected=quotes.filter(q=>q?.provider===provider);if(!selected.length)return unavailable('missing');
  let quote;try{check(selected.length===1);quote=validateQuote(selected[0]);}catch(_){return unavailable('invalid');}
  if(quote.from!==from||quote.to!=='SGD'||quote.date!==requestedDate)return unavailable('date_or_currency');
  if(quoteStale(quote,now))return unavailable('stale');
  return {...result,status:'available',rate1e8:quote.rate1e8,quotes:[quote]};
 }
 async function fetchSheet(from,requestedDate,provider,options={}){
  const unavailable=reason=>({status:'unavailable',reason,source:'card-network',provider,from,to:'SGD',date:requestedDate,quotes:[]});let timeout;
  try{
   currency(from);date(requestedDate);check(Object.prototype.hasOwnProperty.call(hosts,provider));const now=options.now===undefined?new Date().toISOString():timestamp(options.now);
   if(from==='SGD')return card(from,requestedDate,provider,[],{now});
   if(requestedDate>new Date(Date.parse(now)+8*60*60*1000).toISOString().slice(0,10))return unavailable('future_date');
   check(typeof options.endpoint==='string'&&options.endpoint.length<=2000);const endpoint=new URL(options.endpoint);
   const managed=typeof globalThis.location?.origin==='string'&&endpoint.origin===globalThis.location.origin&&endpoint.pathname==='/api/rates';
   check((managed||endpoint.origin==='https://script.google.com'&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint.pathname))&&!endpoint.username&&!endpoint.password&&!endpoint.hash&&!endpoint.search);
   endpoint.searchParams.set('v','1');endpoint.searchParams.set('from',from);endpoint.searchParams.set('date',requestedDate);endpoint.searchParams.set('provider',provider);
   const fetchImpl=options.fetchImpl||globalThis.fetch;if(typeof fetchImpl!=='function')return unavailable('transport');let signal;
   if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')signal=AbortSignal.timeout(8000);
   else if(typeof AbortController!=='undefined'){const controller=new AbortController();signal=controller.signal;timeout=setTimeout(()=>controller.abort(),8000);}else return unavailable('transport');
   let response;try{response=await fetchImpl(endpoint.toString(),{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{Accept:'application/json'},signal});}catch(_){return unavailable('network');}
   if(!response||!response.ok)return unavailable('network');
   const length=response.headers&&response.headers.get('content-length');if(length!==null&&length!==undefined)check(Number(length)<=8*1024*1024);
   const body=await response.text();check(typeof body==='string'&&body.length<=8*1024*1024);const reply=JSON.parse(body);check(reply&&typeof reply==='object'&&!Array.isArray(reply)&&reply.v===1&&Array.isArray(reply.rows)&&reply.rows.length<=50000);const rows=reply.rows,headers=['Requested date','Currency','To','Network','Rate','Rate type','Source response date','Retrieved UTC','Source URL','Archive revision','Verification'];
   check(JSON.stringify(rows[0])===JSON.stringify(headers)&&rows.every(row=>Array.isArray(row)&&row.length===11));
   const selected=rows.slice(1).filter(row=>row[0]===requestedDate&&row[1]===from&&row[3]===provider);if(!selected.length)return unavailable('missing');check(selected.length===1);
   const row=selected[0];check(row.length===11&&row[2]==='SGD');if(row[5]!=='archive')return unavailable('missing');
   check((typeof row[4]==='number'||typeof row[4]==='string')&&/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(String(row[4])));date(row[6]);check(row[6]<=requestedDate&&Date.parse(requestedDate)-Date.parse(row[6])<=7*86400000);timestamp(row[7]);
   const quote={provider,from,to:'SGD',date:requestedDate,rate1e8:referenceRate(Number(row[4])),sourceUrl:row[8],quotedAt:row[7]};
   check(isArchiveQuote(quote)&&row[9]===row[8].split('/')[5]);
   return card(from,requestedDate,provider,[quote],{now});
  }catch(_){return unavailable('invalid');}finally{if(timeout!==undefined)clearTimeout(timeout);}
 }
 function referenceRate(value){
  check(typeof value==='number'&&Number.isFinite(value)&&value>0);
  const match=value.toString().match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/);check(match);
  const integer=BigInt(match[1]+(match[2]||'')),exponent=8+Number(match[3]||0)-(match[2]||'').length;
  if(exponent>=0)return rate(Number(integer*BigInt(10)**BigInt(exponent)));
  const denominator=BigInt(10)**BigInt(-exponent);
  return rate(Number((integer+denominator/BigInt(2))/denominator));
 }
 function reference(from,requestedDate,reply,options={}){
  const result={from,to:'SGD',date:requestedDate,source:'reference'};
  try{
   currency(from);date(requestedDate);const now=options.now===undefined?new Date().toISOString():timestamp(options.now),today=now.slice(0,10),asOf=requestedDate<today?requestedDate:today;
   if(from==='SGD')return {...result,status:'base',rate1e8:scale};
   check(Array.isArray(reply)&&reply.length===1);const value=reply[0];
   check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===4&&Object.keys(value).every(key=>['date','base','quote','rate'].includes(key))&&value.base===from&&value.quote==='SGD');date(value.date);
   if(value.date>asOf)return {...result,status:'unavailable',reason:'future_date'};
   if(Date.parse(asOf)-Date.parse(value.date)>7*24*60*60*1000)return {...result,status:'unavailable',reason:'stale'};
   const rate1e8=referenceRate(value.rate),provenance={provider:'ECB',from,to:'SGD',date:value.date,rate1e8,sourceUrl:referenceUrl,quotedAt:now};
   return {...result,status:'available',date:value.date,rate1e8,reference:provenance};
  }catch(_){return {...result,status:'unavailable',reason:'invalid'};}
 }
 async function fetchReference(from,requestedDate,options={}){
  const unavailable=reason=>({status:'unavailable',reason,source:'reference',from,to:'SGD',date:requestedDate});
  let timeout;
  try{
   currency(from);date(requestedDate);const now=options.now===undefined?new Date().toISOString():timestamp(options.now),today=now.slice(0,10),asOf=requestedDate<today?requestedDate:today;
   if(from==='SGD')return {status:'base',source:'reference',from,to:'SGD',date:asOf,rate1e8:scale};
   const key=from+'|'+asOf+'|'+today,cached=referenceCache.get(key),age=cached?Date.parse(now)-cached.at:Infinity;
   if(cached&&age>=0&&age<referenceCacheMs)return JSON.parse(JSON.stringify(cached.value));
   const fetchImpl=options.fetchImpl||globalThis.fetch;if(typeof fetchImpl!=='function')return unavailable('transport');
   let signal;
   if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')signal=AbortSignal.timeout(8000);
   else if(typeof AbortController!=='undefined'){const controller=new AbortController();signal=controller.signal;timeout=setTimeout(()=>controller.abort(),8000);}
   else return unavailable('transport');
   const url=referenceUrl+'?base='+encodeURIComponent(from)+'&quotes=SGD&providers=ECB&date='+encodeURIComponent(asOf);
   const response=await fetchImpl(url,{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{Accept:'application/json'},signal});
   if(!response||!response.ok)return unavailable('network');
   const value=reference(from,requestedDate,await response.json(),{now});
   if(value.status==='available'){
    if(referenceCache.size>=64)referenceCache.delete(referenceCache.keys().next().value);
    referenceCache.set(key,{at:Date.parse(now),value:JSON.parse(JSON.stringify(value))});
   }
   return value;
  }catch(_){return unavailable('network');}
  finally{if(timeout!==undefined)clearTimeout(timeout);}
 }
 return {scale,maxAgeMs,sheetEndpoint,currency,date,timestamp,rate,rateFromDecimal,isArchiveQuote,validateQuote,average,card,fetchSheet,reference,fetchReference};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseRates;
else globalThis.EmilieExpenseRates=createExpenseRates();
