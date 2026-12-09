// Existing dated card-rate history only. Never changes an expense FX snapshot.
export const RATE_HEADERS=['Requested date','Currency','To','Network','Rate','Rate type','Source response date','Retrieved UTC','Source URL','Archive revision','Verification'];
export const REQUEST_HEADERS=['Date','Currency','Mastercard','Visa'];
const currencies=['JPY','CNY','MYR'],networks=['mastercard','visa'],types=['archive','manual','ecb-estimate'];
const check=(value,code='rates_invalid')=>{if(!value)throw Error(code);};
const date=value=>{check(typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value);return value;};
const instant=value=>{check(typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value);return value;};
const key=(day,currency,network)=>{date(day);check(currencies.includes(currency)&&networks.includes(network));};
const shift=(day,amount)=>new Date(Date.parse(date(day))+amount*86400000).toISOString().slice(0,10);
const slug=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
const clone=value=>JSON.parse(JSON.stringify(value));
export function decimalRate1e8(raw){
 check(typeof raw==='string'&&raw.length<=64&&/^\d+(?:\.\d+)?(?:[eE][+-]?\d{1,3})?$/.test(raw));
 const [mantissa,exp='0']=raw.toLowerCase().split('e'),[whole,fraction='']=mantissa.split('.'),power=8+Number(exp)-fraction.length;
 check(Math.abs(power)<=100);let scaled=BigInt(whole+fraction);
 if(power>=0)scaled*=10n**BigInt(power);else{const divisor=10n**BigInt(-power);scaled=(scaled+divisor/2n)/divisor;}
 check(scaled>0n&&scaled<=1000000000000n);return Number(scaled);
}
function archiveURL(network,day,revision){return `https://raw.githubusercontent.com/cary17/daily-exchange-rates/${revision}/history/${day.slice(0,4)}/${day.slice(5,7)}/${network}/${day}.json`;}
export function validateRateRow(row,rawDecimal=String(row?.[4])){
 check(Array.isArray(row)&&row.length===11);key(row[0],row[1],row[3]);check(row[2]==='SGD'&&types.includes(row[5]));
 check((typeof row[4]==='number'||typeof row[4]==='string')&&Number.isFinite(Number(row[4]))&&Number(row[4])>0&&Number(row[4])<=1000000&&Number(rawDecimal)===Number(row[4]));decimalRate1e8(rawDecimal);
 if(row[5]!=='manual'||row[6]!==''){date(row[6]);check(row[6]<=row[0]&&Date.parse(row[0])-Date.parse(row[6])<=7*86400000);}
 if(row[5]!=='manual'||row[7]!=='')instant(row[7]);
 check(typeof row[8]==='string'&&row[8].length<=1600&&typeof row[9]==='string'&&typeof row[10]==='string'&&row[10].length<=2000);
 if(row[5]==='archive')check(/^[a-f0-9]{40}$/.test(row[9])&&row[8]===archiveURL(row[3],row[0],row[9]));
 if(row[5]==='ecb-estimate')check(row[8].startsWith('https://api.frankfurter.dev/v2/rates?')&&row[9]==='');
 check(new TextEncoder().encode(JSON.stringify(row)).length<=8192);return {row:clone(row),rawDecimal};
}
function verification(row){
 const samples={JPY:0.0080919,CNY:0.1946365,MYR:0.3114231};
 if(row[0]==='2026-12-04'&&row[3]==='mastercard'&&Number(row[4])===samples[row[1]])return 'User calculator sample matched';
 if(row[0]==='2026-12-04'&&row[3]==='visa'&&row[1]==='JPY'&&Number(row[4])===0.0080906432)return 'User calculator display matched (6dp)';
 return 'Awaiting calculator comparison';
}
export function createRateStore(db){
 check(db?.prepare&&db?.batch);
 async function service(allowPrepared=false){const value=await db.prepare('SELECT mode,source_digest FROM managed_rate_service WHERE singleton=1').first();check(value&&/^[a-f0-9]{64}$/.test(value.source_digest)&&['prepared','active','paused'].includes(value.mode),'rates_unavailable');check(value.mode==='active'||allowPrepared&&value.mode==='prepared',value.mode==='paused'?'rates_paused':'rates_not_active');return value;}
 async function load(day,currency,network,{allowPrepared=false}={}){
  key(day,currency,network);await service(allowPrepared);const value=await db.prepare('SELECT revision,rate_type,raw_decimal,row_json FROM managed_rate_quotes WHERE requested_date=? AND currency=? AND network=?').bind(day,currency,network).first();
  if(!value)return null;check(Number.isSafeInteger(value.revision)&&value.revision>=0,'rates_corrupt');let row;try{row=JSON.parse(value.row_json);}catch{throw Error('rates_corrupt');}
  const saved=validateRateRow(row,value.raw_decimal);check(row[0]===day&&row[1]===currency&&row[3]===network&&row[5]===value.rate_type,'rates_corrupt');return {revision:value.revision,...saved};
 }
 async function save(input,{rawDecimal=String(input?.[4]),expectedRevision=null,allowPrepared=false,collectorLease=null}={}){
  const value=validateRateRow(input,rawDecimal),row=value.row;check(expectedRevision===null||Number.isSafeInteger(expectedRevision)&&expectedRevision>=0&&expectedRevision<Number.MAX_SAFE_INTEGER);
  if(collectorLease!==null)check(typeof collectorLease.token==='string'&&collectorLease.token.length<=100&&typeof collectorLease.now==='function');await service(allowPrepared);
  const prior=await load(row[0],row[1],row[3],{allowPrepared});check((prior?.revision??null)===expectedRevision,'rates_stale');
  if(prior&&JSON.stringify(prior.row)===JSON.stringify(value.row)&&prior.rawDecimal===rawDecimal)return prior;
  // Collector may improve an estimate, but confirmed history/manual overrides
  // are immutable here. An explicit future correction requires its own review.
  check(!prior||prior.row[5]==='ecb-estimate','rates_final');
  const revision=prior?prior.revision+1:0,token=crypto.randomUUID(),allowed=allowPrepared?"mode IN ('prepared','active')":"mode='active'";
  const leaseSQL=collectorLease?" AND EXISTS(SELECT 1 FROM managed_rate_runs WHERE singleton=1 AND token=? AND lease_until>? AND lease_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))":'';
  const guard=db.prepare(`INSERT INTO managed_rate_guards(token,accepted) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM managed_rate_service WHERE singleton=1 AND ${allowed}) AND ((? IS NULL AND NOT EXISTS(SELECT 1 FROM managed_rate_quotes WHERE requested_date=? AND currency=? AND network=?)) OR EXISTS(SELECT 1 FROM managed_rate_quotes WHERE requested_date=? AND currency=? AND network=? AND revision=?))${leaseSQL} THEN 1 ELSE 0 END`).bind(token,expectedRevision,row[0],row[1],row[3],row[0],row[1],row[3],expectedRevision,...(collectorLease?[collectorLease.token,instant(new Date(collectorLease.now()).toISOString())]:[]));
  try{const result=await db.batch([guard,db.prepare('INSERT INTO managed_rate_quotes(requested_date,currency,network,revision,rate_type,raw_decimal,row_json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(requested_date,currency,network) DO UPDATE SET revision=excluded.revision,rate_type=excluded.rate_type,raw_decimal=excluded.raw_decimal,row_json=excluded.row_json').bind(row[0],row[1],row[3],revision,row[5],rawDecimal,JSON.stringify(row)),db.prepare('DELETE FROM managed_rate_guards WHERE token=?').bind(token)]);check(result?.length===3&&result.every(item=>item.success===true),'rates_save_unknown');}catch(error){if(String(error.message).includes('managed_rate_cas'))throw Error('rates_stale');throw error;}
  return {revision,...value};
 }
 return {service,load,save};
}
export async function readPublicRate(request,store,{now=Date.now}={}){
 const url=new URL(request.url),params=url.searchParams,keys=[...params.keys()].sort();
 check(request.method==='GET'&&JSON.stringify(keys)===JSON.stringify(['date','from','provider','v'])&&params.get('v')==='1');
 const day=params.get('date'),currency=params.get('from'),network=params.get('provider');key(day,currency,network);check(day<=new Date(now()+8*3600000).toISOString().slice(0,10));
 const saved=await store.load(day,currency,network),rows=[RATE_HEADERS.slice()];
 if(saved?.row[5]==='archive'){check(Date.parse(saved.row[7])<=now(),'rates_corrupt');const row=clone(saved.row);row[4]=saved.rawDecimal;row[10]=verification(row);rows.push(row);}
 return {v:1,rows};
}
// Bounded policy expansion advances an indexed cursor, rather than enqueueing
// or loading every retained year of history on each daily run.
export function planRateDates({today,currency,start,end,through=null,completed=false,limit=32}){
 date(today);date(start);date(end);check(currencies.includes(currency)&&start<=end&&Number.isInteger(limit)&&limit>0&&limit<=128);
 if(through!==null)date(through);if(completed)return {dates:[],through};
 const stop=end<today?end:today,dates=[];let day=through!==null?shift(through,1):start;if(day<start)day=start;
 while(day<=stop&&dates.length<limit){dates.push(day);day=shift(day,1);}return {dates,through:dates.at(-1)??through};
}
export function tripRateWindow(trip){
 check(trip&&slug(trip.id)&&currencies.includes(trip.currency)&&typeof trip.completed==='boolean');date(trip.start);date(trip.end);check(trip.start<=trip.end&&Date.parse(trip.end)-Date.parse(trip.start)<=366*86400000);
 return {currency:trip.currency,start:shift(trip.start,-1),end:shift(trip.end,1),completed:trip.completed};
}
export function validateRequestRows(rows){
 check(Array.isArray(rows)&&JSON.stringify(rows[0])===JSON.stringify(REQUEST_HEADERS)&&rows.length<=50001);const result=[];
 for(let index=1;index<rows.length;index++){
  const row=rows[index];check(Array.isArray(row)&&row.length<=4);if(row.every(value=>value===''||value===null))continue;
  date(row[0]);check(currencies.includes(row[1])&&[row[2],row[3]].every(flag=>flag===true||flag===false||flag===''));result.push({index,row:clone(row)});
 }return result;
}
function officialSourceMatches(raw,network,currency,day){
 try{
  check(typeof raw==='string'&&raw.length<=1600);const url=new URL(raw),params=url.searchParams;
  check(!url.username&&!url.password&&!url.port&&!url.hash&&[...new Set(params.keys())].length===[...params.keys()].length);
  if(network==='mastercard')return url.origin+url.pathname==='https://www.mastercard.com/marketingservices/public/mccom-services/currency-conversions/conversion-rates'&&params.get('exchange_date')===day&&params.get('transaction_currency')===currency&&params.get('cardholder_billing_currency')==='SGD'&&/^0(?:\.0+)?$/.test(params.get('bank_fee')??'')&&Number(params.get('transaction_amount'))>0;
  const us=day.slice(5,7)+'/'+day.slice(8,10)+'/'+day.slice(0,4);
  return url.origin+url.pathname==='https://www.visa.com.sg/cmsapi/fx/rates'&&params.get('fromCurr')==='SGD'&&params.get('toCurr')===currency&&params.get('exchangedate')===us&&params.get('utcConvertedDate')===us&&/^0(?:\.0+)?$/.test(params.get('fee')??'')&&Number(params.get('amount'))>0;
 }catch{return false;}
}
export function parseArchiveQuotes({network,day,currencies:selected,revision,body,metadata,retrievedAt}){
 check(networks.includes(network)&&/^[a-f0-9]{40}$/.test(revision)&&Array.isArray(selected)&&selected.length>0&&selected.length<=3&&new Set(selected).size===selected.length&&selected.every(value=>currencies.includes(value)));date(day);instant(retrievedAt);
 check(typeof body==='string'&&new TextEncoder().encode(body).length<=16000000);
 // Reviver context retains the original decimal token, including Visa's 10dp.
 // A runtime lacking this standard fails closed rather than rounding evidence.
 const data=JSON.parse(body,(name,value,context)=>name==='rateData'?(check(typeof value==='number'&&typeof context?.source==='string'),{raw:context.source,value}):value);
 check(data?.curDate===day&&Array.isArray(data.exchangeRateJson)&&data.exchangeRateJson.length>0&&data.exchangeRateJson.length<=40000);
 check(metadata?.provider===network&&metadata.requested_date===day&&metadata.rate_direction==='base currency per one transaction currency'&&metadata.pair_count===data.exchangeRateJson.length&&Array.isArray(metadata.source_urls)&&Number.isFinite(Date.parse(metadata.fetched_at_utc))&&Date.parse(metadata.fetched_at_utc)<=Date.parse(retrievedAt)+300000);
 check(Array.isArray(metadata.response_dates)&&metadata.response_dates.length===metadata.pair_count);
 const dates=new Set(metadata.response_dates.map(item=>{
  let value=network==='mastercard'?item?.fields?.['data.fxDate']:item?.fields?.['originalValues.asOfDate'];
  if(network==='visa'){check(typeof value==='number'&&Number.isFinite(value));value=new Date(value*1000).toISOString().slice(0,10);}return date(value);
 }));
 check(dates.size===1);const effective=[...dates][0];check(effective<=day&&Date.parse(day)-Date.parse(effective)<=7*86400000);
 return selected.map(currency=>{
  const matches=data.exchangeRateJson.filter(item=>item.baseCur==='SGD'&&item.transCur===currency);check(matches.length===1&&matches[0].rateData?.value>0&&matches[0].rateData.value<=1000000&&metadata.source_urls.some(raw=>officialSourceMatches(raw,network,currency,day)));
  const rawDecimal=matches[0].rateData.raw,row=[day,currency,'SGD',network,matches[0].rateData.value,'archive',effective,retrievedAt,archiveURL(network,day,revision),revision,''];row[10]=verification(row);return validateRateRow(row,rawDecimal);
 });
}
