// Mocked Apps Script acceptance checks. These do not certify live Google permissions,
// third-party archive accuracy, provider availability, or production integration.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8');
require('../scripts/apps-script-syntax.cjs').check(source,'Standalone rates sheet');
const revision='e31b516ec8961465e2d1e2567687f56ad171b98f',now='2026-12-06T08:00:00.000Z',currencies=['JPY','CNY','MYR'];
const clone=value=>JSON.parse(JSON.stringify(value)),rates={mastercard:{JPY:0.0080919,CNY:0.1946365,MYR:0.3114231},visa:{JPY:0.0081,CNY:0.1947,MYR:0.3115}};
let passed=0;
function test(name,run){try{run();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
function harness(options={}){
 const h={properties:{},books:new Map(),created:0,sheetWrites:0,flushes:0,calls:[],triggers:[],createdSchedules:[],deletedTriggers:[],locked:false,lockAvailable:true,releases:0,logs:[],frozen:[]};
 class Range{
  constructor(sheet,row,col,height=1,width=1){Object.assign(this,{sheet,row,col,height,width});}
  getValues(){return Array.from({length:this.height},(_,r)=>Array.from({length:this.width},(_,c)=>this.sheet.rows[this.row+r-1]?.[this.col+c-1]??''));}
  setValues(values){assert.equal(values.length,this.height);for(let r=0;r<this.height;r++){assert.equal(values[r].length,this.width);const row=this.sheet.rows[this.row+r-1]||(this.sheet.rows[this.row+r-1]=[]);for(let c=0;c<this.width;c++)row[this.col+c-1]=values[r][c];}h.sheetWrites++;return this;}
  setFontWeight(){return this;}setNumberFormat(){return this;}setNumberFormats(){return this;}insertCheckboxes(){return this;}
 }
 class Sheet{
  constructor(name){this.name=name;this.rows=[];}
  getRange(...args){return new Range(this,...args);}
  getDataRange(){return this.getRange(1,1,Math.max(1,this.rows.length),Math.max(1,...this.rows.map(r=>r.length)));}
  getLastRow(){return this.rows.length;}getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length));}
  setFrozenRows(rows){h.frozen.push([this.name,rows]);return this;}
  autoResizeColumns(){return this;}getMaxRows(){return 1000;}getMaxColumns(){return 26;}
 }
 function book(id){const b={id,sheets:new Map(),getId(){return id;},getUrl(){return 'https://docs.google.com/spreadsheets/d/'+id+'/edit';},getSheetByName(name){return this.sheets.get(name)||null;},insertSheet(name){assert.ok(!this.sheets.has(name));const s=new Sheet(name);this.sheets.set(name,s);return s;},getSheets(){return [...this.sheets.values()];}};h.books.set(id,b);return b;}
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return Date.parse(now);}}
 function sourceUrl(provider,currency,date){return provider==='mastercard'?'https://www.mastercard.com/marketingservices/public/mccom-services/currency-conversions/conversion-rates?exchange_date='+date+'&transaction_currency='+currency+'&cardholder_billing_currency=SGD&bank_fee=0&transaction_amount=1000':'https://www.visa.com.sg/cmsapi/fx/rates?amount=1000&fee=0&utcConvertedDate='+encodeURIComponent(date.slice(5,7)+'/'+date.slice(8)+'/'+date.slice(0,4))+'&exchangedate='+encodeURIComponent(date.slice(5,7)+'/'+date.slice(8)+'/'+date.slice(0,4))+'&fromCurr=SGD&toCurr='+currency;}
 h.sourceUrl=sourceUrl;
 function fetch(url,settings){
  h.calls.push({url,settings});assert.equal(settings.method,'get');assert.equal(settings.followRedirects,false,'No unverified redirect traversal');assert.ok(!settings.headers?.Authorization,'Public archive requests need no credentials');
  let status=200,data;
  const archive=/\/(metadata\/)?history\/\d{4}\/\d{2}\/(mastercard|visa)\/(\d{4}-\d{2}-\d{2})\.json$/.exec(url);
  if(url==='https://api.github.com/repos/cary17/daily-exchange-rates/commits/data')data={sha:revision};
  else if(archive){
   const [,metadata,provider,date]=archive,kind=metadata?'metadata':'normalized';
   if(options.missing?.includes(provider))status=404;
   if(metadata){const effective=options.visaEffectiveDate&&provider==='visa'?options.visaEffectiveDate:date;data={provider,requested_date:date,rate_direction:'base currency per one transaction currency',pair_count:3,fetched_at_utc:'2026-12-05T00:00:00.000Z',response_dates:currencies.map(()=>({fields:provider==='mastercard'?{'data.fxDate':effective}:{'originalValues.asOfDate':Date.parse(effective+'T00:00:00Z')/1000}})),source_urls:currencies.map(currency=>sourceUrl(provider,currency,date))};}
   else data={curDate:date,exchangeRateJson:currencies.map(currency=>({transCur:currency,baseCur:'SGD',rateData:rates[provider][currency]}))};
   if(options.mutate)data=options.mutate(clone(data),{kind,provider,date})??data;
  }else if(url.startsWith('https://api.frankfurter.dev/v2/rates?')){
   const parsed=new URL(url),currency=parsed.searchParams.get('base'),date=parsed.searchParams.get('date');data=[{base:currency,quote:'SGD',date,rate:currency==='JPY'?0.0080494:currency==='CNY'?0.19:0.30}];if(options.ecbFailure)status=503;if(options.ecbMutate)data=options.ecbMutate(data);
  }else throw Error('Unexpected request URL '+url);
  if(options.status)status=options.status(url,status);
  return {getResponseCode:()=>status,getContentText:()=>JSON.stringify(data)};
 }
 h.ctx=vm.createContext({Date:Clock,console:{log:value=>h.logs.push(value),warn:value=>h.logs.push(value)},Utilities:{formatDate:value=>new Date(value).toISOString().slice(0,10)},UrlFetchApp:{fetch},PropertiesService:{getScriptProperties:()=>({getProperty:key=>h.properties[key]??null,setProperty:(key,value)=>{h.properties[key]=value;}})},SpreadsheetApp:{create:()=>{h.created++;return book('synthetic-rate-sheet-'+h.created);},openById:id=>{assert.ok(h.books.has(id));return h.books.get(id);},flush:()=>h.flushes++},LockService:{getScriptLock:()=>({tryLock:()=>{if(!h.lockAvailable)return false;assert.equal(h.locked,false);h.locked=true;return true;},releaseLock:()=>{assert.equal(h.locked,true);h.locked=false;h.releases++;}})},ScriptApp:{getProjectTriggers:()=>h.triggers.map(name=>({getHandlerFunction:()=>name})),deleteTrigger:trigger=>{const name=trigger.getHandlerFunction();h.deletedTriggers.push(name);h.triggers.splice(h.triggers.indexOf(name),1);},newTrigger:name=>({timeBased:()=>({everyHours:hours=>({create:()=>{assert.equal(hours,24);h.createdSchedules.push(hours);h.triggers.push(name);}})})})}});
 vm.runInContext(source,h.ctx);
 h.workbook=()=>h.books.get(h.properties.RATE_SHEET_ID);
 h.rateRows=()=>h.workbook().getSheetByName('Rates').rows.slice(1);
 h.requestRows=()=>h.workbook().getSheetByName('Requests').rows;
 h.setup=()=>h.ctx.setupRatesSheet();
 return h;
}

test('pure archive probe verifies both networks and all three approved SGD pairs without Sheet writes',()=>{
 const h=harness(),report=h.ctx.testArchivedCardRates();assert.equal(report.status,'available');assert.equal(report.rates.length,6);assert.equal(h.created,0);assert.equal(h.sheetWrites,0);assert.equal(h.calls.length,4);
 for(const quote of report.rates){assert.equal(quote.date,'2026-12-04');assert.equal(quote.to,'SGD');assert.equal(quote.rate,rates[quote.provider][quote.from]);assert.equal(quote.revision,revision);assert.match(quote.sourceUrl,/raw\.githubusercontent\.com/);assert.equal(quote.type,'archive');}
});
test('setup creates one workbook, exactly the three approved requests, six provenance rows and one schedule',()=>{
 const h=harness(),result=h.setup();assert.equal(h.created,1);assert.equal(h.requestRows().length,4);assert.deepEqual(clone(h.requestRows().slice(1)),currencies.map(c=>['2026-12-04',c,true,true]));assert.equal(h.rateRows().length,6);assert.equal(new Set(h.rateRows().map(r=>r[0]+'|'+r[1]+'|'+r[3])).size,6);assert.deepEqual(h.triggers,['backfillRequestedRates']);assert.equal(result.spreadsheetUrl,h.workbook().getUrl());assert.equal(h.locked,false);assert.equal(h.releases,1);
 for(const row of h.rateRows()){assert.equal(row[2],'SGD');assert.equal(row[5],'archive');assert.equal(row[6],'2026-12-04');assert.equal(row[9],revision);assert.ok(row[10]);assert.equal(row.length,11);}
 const before=clone(h.rateRows());h.setup();assert.equal(h.created,1);assert.deepEqual(clone(h.rateRows()),before);assert.equal(h.requestRows().length,4);assert.equal(h.triggers.length,1);
});
test('invalid baseline refuses setup before creating a workbook or modifying properties',()=>{
 const h=harness({mutate:(d,{kind,provider})=>{if(kind==='normalized'&&provider==='visa')d.curDate='2026-12-03';return d;}});assert.throws(()=>h.setup(),/archive|date/i);assert.equal(h.created,0);assert.equal(h.sheetWrites,0);assert.deepEqual(h.properties,{});assert.equal(h.triggers.length,0);
});
test('dated Visa metadata preserves the actual effective date rather than inventing the requested date',()=>{
 const h=harness({visaEffectiveDate:'2026-12-03'}),quotes=h.ctx.testArchivedCardRates().rates.filter(q=>q.provider==='visa');assert.equal(quotes.length,3);for(const quote of quotes){assert.equal(quote.date,'2026-12-04');assert.equal(quote.effectiveDate,'2026-12-03');}
});
for(const [label,mutate]of [
 ['wrong requested date',(d,c)=>{if(c.kind==='normalized')d.curDate='2026-12-03';}],
 ['opposite currency direction',(d,c)=>{if(c.kind==='normalized')d.exchangeRateJson[0]={transCur:'SGD',baseCur:'JPY',rateData:123};}],
 ['duplicate requested pair',(d,c)=>{if(c.kind==='normalized')d.exchangeRateJson[1]={...d.exchangeRateJson[0]};}],
 ['negative rate',(d,c)=>{if(c.kind==='normalized')d.exchangeRateJson[0].rateData=-1;}],
 ['wrong metadata provider',(d,c)=>{if(c.kind==='metadata')d.provider='other';}],
 ['wrong rate direction',(d,c)=>{if(c.kind==='metadata')d.rate_direction='inverse';}],
 ['missing response date proof',(d,c)=>{if(c.kind==='metadata')d.response_dates=[];}],
 ['future source effective date',(d,c)=>{if(c.kind==='metadata'&&c.provider==='mastercard')d.response_dates.forEach(r=>r.fields['data.fxDate']='2026-12-05');}],
 ['non-zero provider fee',(d,c)=>{if(c.kind==='metadata')d.source_urls=d.source_urls.map(url=>url.replace('bank_fee=0','bank_fee=3.25').replace('fee=0','fee=3.25'));}],
 ['untrusted source host',(d,c)=>{if(c.kind==='metadata')d.source_urls=d.source_urls.map(url=>url.replace('https://www.','https://untrusted.'));}]
])test('archive validation rejects '+label,()=>{const h=harness({mutate:(d,c)=>{mutate(d,c);return d;}});assert.throws(()=>h.ctx.testArchivedCardRates());assert.equal(h.created,0);});
test('final historical rates never expire, get refetched, or change when requests are duplicated',()=>{
 const h=harness();h.setup();const before=clone(h.rateRows()),writes=h.sheetWrites;h.requestRows().push(['2026-12-04','JPY',true,true]);h.calls.length=0;
 const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.calls.length,0);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(h.rateRows()),before);
});
test('future requests wait without network calls or estimates',()=>{
 const h=harness();h.setup();h.requestRows().push(['2099-01-01','JPY',true,true]);h.calls.length=0;const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.calls.length,0);assert.equal(h.rateRows().length,6);
});
test('missing archives use explicitly labelled ECB estimates and later replace the same rows',()=>{
 const h=harness(); // Setup succeeds using the accepted baseline first.
 h.setup();h.requestRows().push(['2026-12-05','JPY',true,true]);const fetch=h.ctx.UrlFetchApp.fetch;let unavailable=true;
 h.ctx.UrlFetchApp.fetch=(url,settings)=>{if(unavailable&&/history\/2026\/12\/(mastercard|visa)\/2026-12-05\.json$/.test(url))return {getResponseCode:()=>404,getContentText:()=>''};return fetch(url,settings);};
 let result=h.ctx.backfillRequestedRates(),added=h.rateRows().filter(r=>r[0]==='2026-12-05');assert.equal(result.updated,2);assert.equal(result.pending,2);assert.equal(added.length,2);for(const row of added){assert.equal(row[5],'ecb-estimate');assert.equal(row[4],0.0080494);assert.match(row[8],/frankfurter/);assert.match(row[10],/Estimated.*pending/);}
 unavailable=false;result=h.ctx.backfillRequestedRates();added=h.rateRows().filter(r=>r[0]==='2026-12-05');assert.equal(result.pending,0);assert.equal(added.length,2);for(const row of added){assert.equal(row[5],'archive');assert.equal(row[4],rates[row[3]].JPY);}assert.equal(h.rateRows().length,8);
});
test('request dates/currencies are deduplicated per network batch with no incidental currency collection',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','JPY',true,false],['2026-12-05','JPY',true,false],['2026-12-05','CNY',true,false]);h.calls.length=0;
 const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,2);assert.equal(h.calls.filter(c=>/\/mastercard\/2026-12-05\.json$/.test(c.url)).length,2,'Exactly one normalized and one metadata request per network/date');assert.equal(h.calls.some(c=>/\/visa\/2026-12-05\.json$/.test(c.url)),false);assert.equal(h.rateRows().filter(r=>r[0]==='2026-12-05').length,2);
});
test('bad source batches never rewrite validated history, and failed ECB does not create fake rates',()=>{
 const h=harness({ecbFailure:true});h.setup();const before=clone(h.rateRows());h.requestRows().push(['2026-12-05','JPY',true,false]);const fetch=h.ctx.UrlFetchApp.fetch;h.ctx.UrlFetchApp.fetch=(url,settings)=>/history\/2026\/12\/mastercard\/2026-12-05\.json$/.test(url)?{getResponseCode:()=>403,getContentText:()=>''}:fetch(url,settings);
 const result=h.ctx.backfillRequestedRates();assert.equal(result.pending,1);assert.deepEqual(clone(h.rateRows()),before);assert.equal(h.locked,false);
});
test('malformed requests and duplicate existing rate keys fail without rewriting saved rates',()=>{
 for(const row of [['2026-12-05','USD',true,false],['not-date','JPY',true,false],['2026-12-05','JPY','yes',false]]){const h=harness();h.setup();const before=clone(h.rateRows());h.requestRows().push(row);assert.throws(()=>h.ctx.backfillRequestedRates());assert.deepEqual(clone(h.rateRows()),before);assert.equal(h.locked,false);}
 const h=harness();h.setup();h.workbook().getSheetByName('Rates').rows.push(clone(h.rateRows()[0]));const writes=h.sheetWrites;assert.throws(()=>h.ctx.backfillRequestedRates(),/Duplicate/);assert.equal(h.sheetWrites,writes);assert.equal(h.locked,false);
});
test('calculator comparison label applies only to the exact network, date and verified sample value',()=>{
 const h=harness();for(const quote of h.ctx.testArchivedCardRates().rates)assert.equal(quote.verification,quote.provider==='mastercard'?'User calculator sample matched':'Awaiting calculator comparison');
 const changed=harness({mutate:(d,{kind,provider})=>{if(kind==='normalized'&&provider==='mastercard')d.exchangeRateJson.find(r=>r.transCur==='JPY').rateData+=0.0000001;return d;}});
 const quotes=changed.ctx.rateArchive_('mastercard','2026-12-04',currencies,revision);assert.equal(quotes.find(r=>r.from==='JPY').verification,'Awaiting calculator comparison');assert.equal(quotes.find(r=>r.from==='CNY').verification,'User calculator sample matched');assert.throws(()=>changed.ctx.testArchivedCardRates(),/calculator sample/);
 const otherDate=h.ctx.rateArchive_('mastercard','2026-12-05',currencies,revision);for(const quote of otherDate)assert.equal(quote.verification,'Awaiting calculator comparison');
});
test('manual Rates entries remain fixed and the source-response-date heading is explicit',()=>{
 const h=harness();h.setup();const sheet=h.workbook().getSheetByName('Rates');assert.equal(sheet.rows[0][6],'Source response date');sheet.rows[1][4]=0.01234567;sheet.rows[1][5]='manual';sheet.rows[1][10]='Owner-entered rate';const before=clone(sheet.rows);h.calls.length=0;const writes=h.sheetWrites,result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.calls.length,0);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(sheet.rows),before);
});
test('unknown types and invalid saved rates fail before network or Sheet writes',()=>{
 for(const [column,value]of [[5,'official'],[5,''],[4,-1],[4,0],[4,'0.008'],[2,'USD'],[3,'average']]){const h=harness();h.setup();const sheet=h.workbook().getSheetByName('Rates');sheet.rows[1][column]=value;const before=clone(sheet.rows),writes=h.sheetWrites;h.calls.length=0;assert.throws(()=>h.ctx.backfillRequestedRates(),/Invalid saved rate row/);assert.equal(h.calls.length,0);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(sheet.rows),before);assert.equal(h.locked,false);}
});
for(const editedSheet of ['Rates','Requests'])test('human '+editedSheet+' edits during lookup abort before any backfill writes',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','JPY',true,true]);const sheet=h.workbook().getSheetByName(editedSheet),writes=h.sheetWrites,fetch=h.ctx.UrlFetchApp.fetch;let changed=false;
 h.ctx.UrlFetchApp.fetch=(url,settings)=>{const response=fetch(url,settings);if(!changed&&url.includes('/history/2026/12/mastercard/2026-12-05.json')){changed=true;if(editedSheet==='Rates')sheet.rows[1][10]='Concurrent human note';else sheet.rows.push(['2026-12-05','CNY',true,false]);}return response;};
 assert.throws(()=>h.ctx.backfillRequestedRates(),/changed during lookup/);assert.equal(changed,true);assert.equal(h.sheetWrites,writes);assert.equal(h.rateRows().length,6);assert.equal(h.locked,false);if(editedSheet==='Rates')assert.equal(sheet.rows[1][10],'Concurrent human note');else assert.deepEqual(clone(sheet.rows.at(-1)),['2026-12-05','CNY',true,false]);
});
test('rerunning setup backfills separately requested dates from their archive instead of baseline preload or ECB',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','MYR',false,true]);h.calls.length=0;const result=h.setup(),added=h.rateRows().filter(row=>row[0]==='2026-12-05');assert.equal(result.updated,1);assert.equal(added.length,1);assert.equal(added[0][3],'visa');assert.equal(added[0][5],'archive');assert.equal(added[0][4],rates.visa.MYR);assert.equal(h.calls.some(call=>call.url.includes('frankfurter')),false);assert.equal(h.created,1);assert.equal(h.triggers.length,1);
});
test('a mismatched write readback is reported as failure and the lock is released',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','JPY',true,false]);h.ctx.SpreadsheetApp.flush=()=>{const rows=h.workbook().getSheetByName('Rates').rows;rows.at(-1)[4]=999;};assert.throws(()=>h.ctx.backfillRequestedRates(),/readback/);assert.equal(h.locked,false);
});
test('busy locks prevent workbook creation and release locks after operational failures',()=>{
 const h=harness();h.lockAvailable=false;assert.throws(()=>h.setup(),/running/);assert.equal(h.created,0);assert.equal(h.sheetWrites,0);assert.equal(h.releases,0);
 const b=harness();assert.throws(()=>b.ctx.backfillRequestedRates(),/setup/);assert.equal(b.locked,false);assert.equal(b.releases,1);
});
test('setup installs a24hour schedule and repeated setup does not duplicate it',()=>{
 const h=harness(),result=h.setup();assert.equal(result.schedule,'Every 24 hours');assert.deepEqual(h.createdSchedules,[24]);assert.equal(h.properties.RATE_BACKFILL_HOURS,'24');h.setup();assert.deepEqual(h.createdSchedules,[24]);
});
test('next legacy trigger run replaces only backfill triggers with one daily schedule',()=>{
 const h=harness();h.setup();delete h.properties.RATE_BACKFILL_HOURS;h.triggers.push('unrelatedHandler');h.createdSchedules.length=0;h.deletedTriggers.length=0;h.calls.length=0;
 h.ctx.backfillRequestedRates();assert.deepEqual(h.createdSchedules,[24]);assert.deepEqual(h.deletedTriggers,['backfillRequestedRates']);assert.deepEqual(h.triggers,['unrelatedHandler','backfillRequestedRates']);assert.equal(h.calls.length,0);h.ctx.backfillRequestedRates();assert.deepEqual(h.createdSchedules,[24]);
});
test('failed schedule replacement keeps the old trigger and releases the lock',()=>{
 const h=harness();h.setup();delete h.properties.RATE_BACKFILL_HOURS;h.ctx.ScriptApp.newTrigger=()=>{throw Error('Trigger unavailable');};assert.throws(()=>h.ctx.backfillRequestedRates(),/Trigger unavailable/);assert.deepEqual(h.triggers,['backfillRequestedRates']);assert.equal(h.properties.RATE_BACKFILL_HOURS,undefined);assert.equal(h.locked,false);
});
test('unconfigured backfill creates no trigger and Visa label states the displayed precision',()=>{
 const h=harness();assert.throws(()=>h.ctx.backfillRequestedRates(),/setupRatesSheet/);assert.equal(h.triggers.length,0);assert.equal(h.ctx.rateVerification_('visa','2026-12-04','JPY',0.0080906432),'User calculator display matched (6dp)');assert.equal(h.ctx.rateVerification_('visa','2026-12-04','CNY',0.1945998746),'Awaiting calculator comparison');assert.equal(h.ctx.rateVerification_('visa','2026-12-05','JPY',0.0080906432),'Awaiting calculator comparison');
});
assert.doesNotMatch(source,/DriveApp|setSharing|EXPENSE_TRIPS|saveExpenseLedger|UrlFetchApp\.fetchAll|ANYONE_ANONYMOUS/,'The Rates sheet must not mutate ledgers, sharing or unrelated services');
console.log('Standalone Rates sheet: '+passed+' mocked acceptance checks passed; no live Google/provider verification claimed.');
