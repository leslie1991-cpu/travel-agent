// Standalone Rates workbook. No trip workbooks, expense ledgers or payment writes.
var RATE_HEADERS=['Requested date','Currency','To','Network','Rate','Rate type','Source response date','Retrieved UTC','Source URL','Archive revision','Verification'];
var REQUEST_HEADERS=['Date','Currency','Mastercard','Visa'];
var RATE_CURRENCIES=['JPY','CNY','MYR'];
var RATE_NETWORKS=['mastercard','visa'];
var RATE_VERIFIED_SAMPLES={JPY:0.0080919,CNY:0.1946365,MYR:0.3114231};
var RATE_TRIP_HEADERS=['Trip','Currency','Start date','End date'];
var RATE_TRIP_CATALOG='https://go.emilie-travel.workers.dev/trips.json';
var RATE_MYR_START='2026-12-05';
var RATE_TEST_REVISION='e31b516ec8961465e2d1e2567687f56ad171b98f';

// Owner cutover property, never a browser/admin endpoint. Missing preserves the
// installed Sheets behavior; unknown values fail closed instead of restarting it.
function rateStorageAuthority_(){
  var value=PropertiesService.getScriptProperties().getProperty('RATE_STORAGE_AUTHORITY');
  if(value===null||value===undefined)return 'sheets';
  if(['sheets','d1','paused'].indexOf(value)<0)throw Error('Invalid rate storage authority');
  return value;
}
function rateRequireSheetWriter_(){if(rateStorageAuthority_()!=='sheets')throw Error('Rate Sheets writer inactive');}

function rateDate_(value) {
  if(Object.prototype.toString.call(value)==='[object Date]')value=Utilities.formatDate(value,'Asia/Singapore','yyyy-MM-dd');
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('Invalid rate date');
  return value;
}
function rateToday_(){return Utilities.formatDate(new Date(),'Asia/Singapore','yyyy-MM-dd');}
function rateShiftDate_(date,days){return new Date(Date.parse(rateDate_(date)) + days*86400000).toISOString().slice(0,10);}
function rateTripRows_(){
  var catalog=rateJSON_(RATE_TRIP_CATALOG,false),rows=[RATE_TRIP_HEADERS],seen=Object.create(null);
  var currencies={'Asia/Tokyo':'JPY','Asia/Shanghai':'CNY','Asia/Kuala_Lumpur':'MYR','Asia/Kuching':'MYR'};
  if(!catalog||!Array.isArray(catalog.registry)||catalog.registry.length>500||!catalog.trips||typeof catalog.trips!=='object')throw Error('Invalid published trip catalog');
  catalog.registry.forEach(function(trip){
    if(!trip||typeof trip.key!=='string'||!trip.key||seen[trip.key])throw Error('Invalid or duplicate published trip');seen[trip.key]=true;
    var data=catalog.trips[trip.key],overview=data&&data.sections&&data.sections.overview,configured=overview&&overview.sharedExpenses&&overview.sharedExpenses.currency;
    var currency=RATE_CURRENCIES.indexOf(configured)>=0?configured:currencies[trip.timezone];if(!currency)return;
    if(!data||!Array.isArray(data.days)||!data.days.length||data.days.length>366)throw Error('Missing published trip dates');
    var dates=data.days.map(function(day){return rateDate_(day.date);}).sort();
    if(Date.parse(dates[dates.length-1])-Date.parse(dates[0])>366*86400000)throw Error('Invalid published trip window');
    rows.push([trip.key,currency,dates[0],dates[dates.length-1]]);
  });
  return rows;
}
function ratePolicyRows_(tripRows,today){
  rateDate_(today);if(!Array.isArray(tripRows)||JSON.stringify(tripRows[0])!==JSON.stringify(RATE_TRIP_HEADERS))throw Error('Invalid rate trip headers');
  var requests=[],seen={};
  function addDays(start,end,currency){
    end=end<today?end:today;if(start>end)return;
    if((Date.parse(end)-Date.parse(start))/86400000>36600)throw Error('Rate collection window too large');
    for(var date=start;date<=end;date=rateShiftDate_(date,1)){var key=date+'|'+currency;if(!seen[key]){seen[key]=true;requests.push([date,currency,true,true]);}}
  }
  addDays(RATE_MYR_START,today,'MYR');
  tripRows.slice(1).forEach(function(row){
    if(row.every(function(value){return value==='';}))return;
    if(typeof row[0]!=='string'||!row[0]||RATE_CURRENCIES.indexOf(row[1])<0)throw Error('Invalid rate trip currency');
    var start=rateDate_(row[2]),end=rateDate_(row[3]);if(end<start||Date.parse(end)-Date.parse(start)>366*86400000)throw Error('Invalid rate trip window');
    if(row[1]!=='MYR')addDays(rateShiftDate_(start,-1),rateShiftDate_(end,1),row[1]);
  });
  return requests;
}
function rateJSON_(url,optional) {
  rateRequireSheetWriter_();
  var response=UrlFetchApp.fetch(url,{method:'get',muteHttpExceptions:true,followRedirects:false,headers:{Accept:'application/json'}}),status=response.getResponseCode();
  rateRequireSheetWriter_();
  if(optional&&status===404)return null;
  if(status!==200)throw Error('Rate source unavailable (HTTP '+status+')');
  var body=response.getContentText();if(body.length>16000000)throw Error('Rate source exceeds size limit');
  return JSON.parse(body);
}
function rateRevision_(){
  var data=rateJSON_('https://api.github.com/repos/cary17/daily-exchange-rates/commits/data',false);
  if(!data||typeof data.sha!=='string'||!/^\w{40}$/.test(data.sha)||!/^[a-f0-9]+$/.test(data.sha))throw Error('Invalid archive revision');
  return data.sha;
}
function rateQuery_(url,prefix) {
  if(typeof url!=='string'||url.length>1600||url.indexOf(prefix)!==0)return null;
  var suffix=url.slice(prefix.length);if(suffix.indexOf('/?')===0)suffix=suffix.slice(1);if(suffix.charAt(0)!=='?')return null;
  var pairs=suffix.slice(1).split('&'),params=Object.create(null);
  for(var i=0;i<pairs.length;i++){var part=pairs[i].split('=');if(part.length!==2)return null;var k=decodeURIComponent(part[0]),v=decodeURIComponent(part[1]);if(Object.prototype.hasOwnProperty.call(params,k))return null;params[k]=v;}
  return params;
}
function rateSourceMatches_(url,network,currency,date){
  var p;
  if(network==='mastercard'){
    p=rateQuery_(url,'https://www.mastercard.com/marketingservices/public/mccom-services/currency-conversions/conversion-rates');
    return !!p&&p.exchange_date===date&&p.transaction_currency===currency&&p.cardholder_billing_currency==='SGD'&&/^0(?:\.0+)?$/.test(p.bank_fee||'')&&Number(p.transaction_amount)>0;
  }
  p=rateQuery_(url,'https://www.visa.com.sg/cmsapi/fx/rates');var us=date.slice(5,7)+'/'+date.slice(8,10)+'/'+date.slice(0,4);
  return !!p&&p.fromCurr==='SGD'&&p.toCurr===currency&&p.exchangedate===us&&p.utcConvertedDate===us&&/^0(?:\.0+)?$/.test(p.fee||'')&&Number(p.amount)>0;
}
function rateEffectiveDate_(metadata,network,date){
  if(!Array.isArray(metadata.response_dates)||metadata.response_dates.length!==metadata.pair_count)throw Error('Missing source date evidence');
  var dates={};
  metadata.response_dates.forEach(function(row){
    var fields=row.fields||{},value=network==='mastercard'?fields['data.fxDate']:fields['originalValues.asOfDate'];
    if(network==='visa'){if(typeof value!=='number'||!isFinite(value))throw Error('Missing Visa effective date');value=new Date(value*1000).toISOString().slice(0,10);}
    value=rateDate_(value);dates[value]=true;
  });
  var all=Object.keys(dates);if(all.length!==1||all[0]>date||Date.parse(date)-Date.parse(all[0])>7*86400000)throw Error('Inconsistent source effective date');
  return all[0];
}
function rateArchive_(network,date,currencies,revision){
  if(RATE_NETWORKS.indexOf(network)<0||!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid archive request');rateDate_(date);
  currencies.forEach(function(currency){if(RATE_CURRENCIES.indexOf(currency)<0)throw Error('Unsupported currency');});
  var path='history/'+date.slice(0,4)+'/'+date.slice(5,7)+'/'+network+'/'+date+'.json';
  var base='https://raw.githubusercontent.com/cary17/daily-exchange-rates/'+revision+'/',url=base+path,data=rateJSON_(url,true);if(!data)return [];
  if(data.curDate!==date||!Array.isArray(data.exchangeRateJson)||!data.exchangeRateJson.length||data.exchangeRateJson.length>40000)throw Error('Invalid archive date or records');
  var metadata=rateJSON_(base+'metadata/'+path,false);
  if(metadata.provider!==network||metadata.requested_date!==date||metadata.rate_direction!=='base currency per one transaction currency'||metadata.pair_count!==data.exchangeRateJson.length||!Array.isArray(metadata.source_urls)||!isFinite(Date.parse(metadata.fetched_at_utc))||Date.parse(metadata.fetched_at_utc)>Date.now()+300000)throw Error('Invalid archive provenance');
  var effective=rateEffectiveDate_(metadata,network,date),now=new Date().toISOString();
  return currencies.map(function(currency){
    var matches=data.exchangeRateJson.filter(function(row){return row.baseCur==='SGD'&&row.transCur===currency;});
    if(matches.length!==1||typeof matches[0].rateData!=='number'||!isFinite(matches[0].rateData)||matches[0].rateData<=0||matches[0].rateData>1000000)throw Error('Missing, duplicate or invalid currency pair');
    if(!metadata.source_urls.some(function(source){return rateSourceMatches_(source,network,currency,date);}))throw Error('Missing zero-fee source evidence');
    return {date:date,from:currency,to:'SGD',provider:network,rate:matches[0].rateData,type:'archive',effectiveDate:effective,retrievedAt:now,sourceUrl:url,revision:revision,verification:rateVerification_(network,date,currency,matches[0].rateData)};
  });
}
function rateVerification_(network,date,currency,rate){
  if(date==='2026-12-04'&&network==='mastercard'&&rate===RATE_VERIFIED_SAMPLES[currency])return 'User calculator sample matched';
  if(date==='2026-12-04'&&network==='visa'&&currency==='JPY'&&rate===0.0080906432)return 'User calculator display matched (6dp)';
  return 'Awaiting calculator comparison';
}
function testArchivedCardRates(){
  rateRequireSheetWriter_();
  var rates=[];RATE_NETWORKS.forEach(function(network){rates=rates.concat(rateArchive_(network,'2026-12-04',RATE_CURRENCIES,RATE_TEST_REVISION));});
  if(rates.length!==6)throw Error('Archive test did not return all six rates');
  var samples=RATE_VERIFIED_SAMPLES;rates.forEach(function(rate){if(rate.provider==='mastercard'&&rate.rate!==samples[rate.from])throw Error('Archive differs from user calculator sample');});
  var report={status:'available',source:'Third-party archive of network rates',rates:rates};console.log(JSON.stringify(report));return report;
}
function rateSheet_(spreadsheet,name,headers){
  rateRequireSheetWriter_();
  var sheet=spreadsheet.getSheetByName(name);if(!sheet){sheet=spreadsheet.insertSheet(name);sheet.getRange(1,1,1,headers.length).setValues([headers]);sheet.setFrozenRows(1);sheet.getRange(1,1,1,headers.length).setFontWeight('bold');}
  var actual=sheet.getRange(1,1,1,headers.length).getValues()[0];if(JSON.stringify(actual)!==JSON.stringify(headers))throw Error('Unexpected '+name+' sheet headers; no data overwritten');
  return sheet;
}
function rateWorkbook_(){var id=PropertiesService.getScriptProperties().getProperty('RATE_SHEET_ID');if(!id)throw Error('Run setupRatesSheet first');return SpreadsheetApp.openById(id);}
function rateKey_(date,currency,network){return date+'|'+currency+'|'+network;}
function rateRow_(rate){return [rate.date,rate.from,rate.to,rate.provider,rate.rate,rate.type,rate.effectiveDate,rate.retrievedAt,rate.sourceUrl,rate.revision||'',rate.verification];}
function rateECBFallback_(date,currency,network){
  var url='https://api.frankfurter.dev/v2/rates?base='+currency+'&quotes=SGD&providers=ECB&date='+date,data=rateJSON_(url,false);
  if(!Array.isArray(data)||data.length!==1||data[0].base!==currency||data[0].quote!=='SGD'||typeof data[0].rate!=='number'||!isFinite(data[0].rate)||data[0].rate<=0)throw Error('Invalid ECB estimate');
  var effective=rateDate_(data[0].date);if(effective>date||Date.parse(date)-Date.parse(effective)>7*86400000)throw Error('ECB estimate date is out of range');
  return {date:date,from:currency,to:'SGD',provider:network,rate:data[0].rate,type:'ecb-estimate',effectiveDate:effective,retrievedAt:new Date().toISOString(),sourceUrl:url,revision:'',verification:'Estimated; selected network rate pending'};
}
function rateBackfill_(spreadsheet,preloaded){
  rateRequireSheetWriter_();
  var requests=rateSheet_(spreadsheet,'Requests',REQUEST_HEADERS),rates=rateSheet_(spreadsheet,'Rates',RATE_HEADERS),rows=rates.getDataRange().getValues(),existing={},groups={},seen={},today=rateToday_();
  for(var i=1;i<rows.length;i++){if(rows[i].every(function(v){return v==='';}))continue;var key=rateKey_(rateDate_(rows[i][0]),rows[i][1],rows[i][3]);if(RATE_CURRENCIES.indexOf(rows[i][1])<0||rows[i][2]!=='SGD'||RATE_NETWORKS.indexOf(rows[i][3])<0||typeof rows[i][4]!=='number'||!isFinite(rows[i][4])||rows[i][4]<=0||['archive','ecb-estimate','manual'].indexOf(rows[i][5])<0)throw Error('Invalid saved rate row; no data overwritten');if(existing[key])throw Error('Duplicate saved rate key');existing[key]={index:i+1,row:rows[i]};}
  var requestedRows=requests.getDataRange().getValues(),tripRows=[RATE_TRIP_HEADERS],tripPolicyPending=false;
  try{tripRows=rateTripRows_();}catch(error){tripPolicyPending=true;console.warn('Published trip dates unavailable; MYR and explicit requests continue. Trip-window collection will retry next run.');}
  var policyRows=ratePolicyRows_(tripRows,today);
  requestedRows.slice(1).concat(policyRows).forEach(function(row){
    if(row.every(function(v){return v==='';}))return;var date=rateDate_(row[0]),currency=row[1];if(RATE_CURRENCIES.indexOf(currency)<0)throw Error('Requests accepts JPY, CNY or MYR only');
    if(date>today)return;
    RATE_NETWORKS.forEach(function(network,n){var flag=row[n+2];if(flag!==true&&flag!==false&&flag!=='')throw Error('Network request must use a checkbox');if(flag!==true)return;
      var key=rateKey_(date,currency,network);if(seen[key])return;seen[key]=true;
      if(existing[key]&&['archive','manual'].indexOf(existing[key].row[5])>=0)return;
      var groupKey=date+'|'+network;if(!groups[groupKey])groups[groupKey]={date:date,network:network,currencies:[]};groups[groupKey].currencies.push(currency);
    });
  });
  var keys=Object.keys(groups);if(!keys.length)return {updated:0,pending:0,tripPolicyPending:tripPolicyPending};var revision=null,revisionError=null;
  var needsArchive=keys.some(function(key){var group=groups[key];return !preloaded||!group.currencies.every(function(currency){return preloaded.some(function(rate){return rate.date===group.date&&rate.provider===group.network&&rate.from===currency;});});});
  if(needsArchive)try{revision=rateRevision_();}catch(error){revisionError=error;}
  var staged=[],pending=0;
  keys.forEach(function(key){var group=groups[key],found=[];
    try{if(preloaded&&group.currencies.every(function(currency){return preloaded.some(function(rate){return rate.date===group.date&&rate.provider===group.network&&rate.from===currency;});}))found=preloaded.filter(function(r){return r.provider===group.network&&r.date===group.date&&group.currencies.indexOf(r.from)>=0;});else{if(revisionError)throw revisionError;found=rateArchive_(group.network,group.date,group.currencies,revision);}}catch(error){console.warn('Selected archive batch unavailable; preserving saved rates and trying labelled estimates.');}
    group.currencies.forEach(function(currency){var quote=found.filter(function(r){return r.from===currency;})[0];if(!quote){pending++;try{quote=rateECBFallback_(group.date,currency,group.network);}catch(error){return;}}staged.push(quote);});
  });
  if(JSON.stringify(rates.getDataRange().getValues())!==JSON.stringify(rows)||JSON.stringify(requests.getDataRange().getValues())!==JSON.stringify(requestedRows))throw Error('Rates or Requests changed during lookup; rerun to preserve newer edits');
  rateRequireSheetWriter_();
  var expectedRows=rows;
  staged.forEach(function(quote){
    rateRequireSheetWriter_();
    if(JSON.stringify(rates.getDataRange().getValues())!==JSON.stringify(expectedRows))throw Error('Rates changed during write; inspect and rerun');var key=rateKey_(quote.date,quote.from,quote.provider),row=rateRow_(quote),saved=existing[key],index=saved?saved.index:rates.getLastRow()+1;
    // Never downgrade an archive row or write a second row for the same key.
    if(saved&&['archive','manual'].indexOf(saved.row[5])>=0)return;
    rates.getRange(index,1,1,RATE_HEADERS.length).setNumberFormat('@');rates.getRange(index,5).setNumberFormat('0.0000000000');rates.getRange(index,1,1,RATE_HEADERS.length).setValues([row]);SpreadsheetApp.flush();
    var actual=rates.getRange(index,1,1,RATE_HEADERS.length).getValues()[0];if(JSON.stringify(actual)!==JSON.stringify(row))throw Error('Rate write readback differs; inspect before retrying');
    existing[key]={index:index,row:row};expectedRows=rates.getDataRange().getValues();
  });
  return {updated:staged.length,pending:pending,tripPolicyPending:tripPolicyPending};
}
function rateEnsureDailySchedule_(){
  rateRequireSheetWriter_();
  var properties=PropertiesService.getScriptProperties(),triggers=ScriptApp.getProjectTriggers().filter(function(trigger){return trigger.getHandlerFunction()==='backfillRequestedRates';});
  if(properties.getProperty('RATE_BACKFILL_HOURS')==='24'&&triggers.length===1)return;
  // Create the replacement before removing this project's old backfill triggers.
  rateRequireSheetWriter_();
  ScriptApp.newTrigger('backfillRequestedRates').timeBased().everyHours(24).create();
  triggers.forEach(function(trigger){rateRequireSheetWriter_();ScriptApp.deleteTrigger(trigger);});
  rateRequireSheetWriter_();
  properties.setProperty('RATE_BACKFILL_HOURS','24');
}
function setupRatesSheet(){
  var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('Rates setup already running');
  try{
    rateRequireSheetWriter_();var test=testArchivedCardRates();rateRequireSheetWriter_();
    var properties=PropertiesService.getScriptProperties(),id=properties.getProperty('RATE_SHEET_ID'),spreadsheet;
    if(id)spreadsheet=SpreadsheetApp.openById(id);else{spreadsheet=SpreadsheetApp.create('Emilie Travel — Exchange Rates');properties.setProperty('RATE_SHEET_ID',spreadsheet.getId());}
    var requests=rateSheet_(spreadsheet,'Requests',REQUEST_HEADERS);rateSheet_(spreadsheet,'Rates',RATE_HEADERS);
    if(requests.getLastRow()===1){requests.getRange(2,1,3,2).setNumberFormat('@');requests.getRange(2,1,3,4).setValues(RATE_CURRENCIES.map(function(currency){return ['2026-12-04',currency,true,true];}));requests.getRange(2,3,3,2).insertCheckboxes();requests.getRange(2,3,3,2).setValues([[true,true],[true,true],[true,true]]);}
    var result=rateBackfill_(spreadsheet,id?undefined:test.rates);
    rateEnsureDailySchedule_();
    result.spreadsheetUrl=spreadsheet.getUrl();result.schedule='Every 24 hours';console.log(JSON.stringify(result));return result;
  }finally{lock.releaseLock();}
}
function backfillRequestedRates(){var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('Rate backfill already running');try{rateRequireSheetWriter_();var spreadsheet=rateWorkbook_();rateEnsureDailySchedule_();var result=rateBackfill_(spreadsheet);console.log(JSON.stringify(result));return result;}finally{lock.releaseLock();}}
