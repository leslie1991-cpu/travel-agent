/* Shared pure boundary for the page observer, isolated panel and Node tests. */
function createCardRateCapture() {
 'use strict';
 const maxBody=65536;
 const sources={mastercard:'https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html',visa:'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html'};
 const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v,keys)=>object(v)&&Object.keys(v).sort().join('|')===keys.slice().sort().join('|');
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const instant=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 const currency=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v)&&v!=='SGD'&&(typeof Intl.supportedValuesOf!=='function'||Intl.supportedValuesOf('currency').includes(v));
 function scaled(value){
  if(!['string','number'].includes(typeof value)||typeof value==='string'&&value.length>40)return null;
  const raw=String(value),m=/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(raw);if(!m)return null;
  const exponent=8+Number(m[3]||0)-(m[2]||'').length;if(Math.abs(exponent)>30)return null;
  let n=BigInt(m[1]+(m[2]||''));if(exponent>=0)n*=BigInt(10)**BigInt(exponent);else{const d=BigInt(10)**BigInt(-exponent);n=(n+d/BigInt(2))/d;}
  const result=Number(n);return Number.isSafeInteger(result)&&result>0&&result<=1000000000000?result:null;
 }
 function endpoint(raw){
  try{
   if(typeof raw!=='string'||raw.length>2000)return null;const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return null;
   if(u.hostname==='www.mastercard.com'&&/^\/settlement\/currencyrate\/(?:[^/]+\/)?conversion-rate$/.test(u.pathname)){
    const p=new URLSearchParams(u.search);const matrix=/^\/settlement\/currencyrate\/([^/]+)\/conversion-rate$/.exec(u.pathname);
    if(matrix){if(u.search)return null;for(const [k,v]of new URLSearchParams(decodeURIComponent(matrix[1]).replace(/;/g,'&')))p.append(k,v);}
    const keys=['fxDate','transCurr','crdhldBillCurr','bankFee','transAmt'];if([...p.keys()].some(k=>!keys.includes(k))||keys.some(k=>p.getAll(k).length!==1))return null;
    if(!currency(p.get('transCurr'))||p.get('crdhldBillCurr')!=='SGD'||!date(p.get('fxDate'))||!/^0(?:\.0+)?$/.test(p.get('bankFee'))||!/^\d+(?:\.\d+)?$/.test(p.get('transAmt'))||!(Number(p.get('transAmt'))>0))return null;
    return {provider:'mastercard',from:p.get('transCurr'),to:'SGD',params:p};
   }
   if(u.hostname==='www.visa.com.sg'&&u.pathname==='/cmsapi/fx/rates'){
    const p=u.searchParams,allowed=['amount','fee','utcConvertedDate','exchangedate','fromCurr','toCurr'];if([...p.keys()].some(k=>!allowed.includes(k))||['amount','fee','fromCurr','toCurr'].some(k=>p.getAll(k).length!==1))return null;
    // The public consumer implementation uses billing currency in fromCurr.
    // This establishes the requested pair, not the response rate's direction.
    if(p.get('fromCurr')!=='SGD'||!currency(p.get('toCurr'))||!/^0(?:\.0+)?$/.test(p.get('fee'))||!/^\d+(?:\.\d+)?$/.test(p.get('amount'))||!(Number(p.get('amount'))>0))return null;
    if(['utcConvertedDate','exchangedate'].some(k=>p.getAll(k).length>1)||!['utcConvertedDate','exchangedate'].some(k=>p.has(k)))return null;
    return {provider:'visa',from:p.get('toCurr'),to:'SGD',params:p};
   }
  }catch{}return null;
 }
 function extract(raw,body,quotedAt){
  if(typeof body!=='string'||body.length>maxBody)return null;
  let data;try{data=JSON.parse(body);}catch{return null;}return extractJSON(raw,data,quotedAt);
 }
 function extractJSON(raw,data,quotedAt){
  const e=endpoint(raw);if(!e||!instant(quotedAt)||!object(data)||data.type==='error'||own(data,'Errors')||own(data,'error')||own(data,'errorCode')||own(data,'status')&&!['success','SUCCESS',200,'200'].includes(data.status))return null;
  let rate1e8,sourceDate=null,direction='check-calculator';
  if(e.provider==='mastercard'){
   const d=data.data;if(!object(d)||own(d,'errorCode')||own(d,'errorMessage'))return null;
   if(own(d,'bankFee')&&(String(d.bankFee).length>30||!/^0(?:\.0+)?$/.test(String(d.bankFee))))return null;
   if(own(d,'transCurr')&&d.transCurr!==e.from||own(d,'crdhldBillCurr')&&d.crdhldBillCurr!=='SGD')return null;
   rate1e8=scaled(d.conversionRate);if(own(d,'fxDate')){if(!date(d.fxDate))return null;sourceDate=d.fxDate;}
   if(d.transCurr===e.from&&d.crdhldBillCurr==='SGD')direction='response-pair';
  }else{
   const d=data.originalValues;
   if(object(d)&&own(d,'fxRateVisa'))rate1e8=scaled(d.fxRateVisa);
   else if(own(data,'fxRateWithAdditionalFee'))rate1e8=scaled(data.fxRateWithAdditionalFee);
   else return null;
   // No documented response field proves fxRateVisa orientation/source date.
   // Never invert it or substitute the request date. The user must confirm both.
  }
  if(rate1e8===null)return null;
  return {v:1,provider:e.provider,from:e.from,to:'SGD',date:sourceDate,rate1e8,sourceUrl:sources[e.provider],quotedAt,direction};
 }
 function validateCandidate(v){
  return exact(v,['v','provider','from','to','date','rate1e8','sourceUrl','quotedAt','direction'])&&v.v===1&&own(sources,v.provider)&&currency(v.from)&&v.to==='SGD'&&(v.date===null||date(v.date))&&Number.isSafeInteger(v.rate1e8)&&v.rate1e8>0&&v.rate1e8<=1000000000000&&v.sourceUrl===sources[v.provider]&&instant(v.quotedAt)&&['response-pair','check-calculator'].includes(v.direction);
 }
 function message(v){return exact(v,['type','candidate'])&&v.type==='emilie-card-rate-observed'&&validateCandidate(v.candidate);}
 function normalized(candidate,direction){
  if(!validateCandidate(candidate)||!['sgd-per-foreign','foreign-per-sgd'].includes(direction))throw Error('Choose the observed rate direction.');
  const d=BigInt(candidate.rate1e8),rate1e8=direction==='sgd-per-foreign'?candidate.rate1e8:Number((BigInt(10000000000000000)+d/BigInt(2))/d);
  if(!Number.isSafeInteger(rate1e8)||rate1e8<=0||rate1e8>1000000000000)throw Error('The normalized rate is outside the supported range.');return rate1e8;
 }
 function quote(candidate,sourceDate,confirmed,direction){
  if(!validateCandidate(candidate)||!date(sourceDate)||confirmed!==true)throw Error('Confirm the rate, direction, zero fee and source date against the calculator.');
  return {provider:candidate.provider,from:candidate.from,to:'SGD',date:sourceDate,rate1e8:normalized(candidate,direction),sourceUrl:candidate.sourceUrl,quotedAt:candidate.quotedAt};
 }
 const rateText=value=>(value/100000000).toFixed(8).replace(/0+$/,'').replace(/\.$/,'');
 return {maxBody,sources,date,instant,scaled,endpoint,extract,extractJSON,validateCandidate,message,normalized,quote,rateText};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createCardRateCapture;
else globalThis.EmilieCardCapture=createCardRateCapture();
