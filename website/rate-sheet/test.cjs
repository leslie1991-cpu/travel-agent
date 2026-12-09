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
 const h={properties:{},books:new Map(),created:0,opened:0,sheetWrites:0,flushes:0,calls:[],triggers:[],triggerReads:0,createdSchedules:[],deletedTriggers:[],locked:false,lockAvailable:true,releases:0,logs:[],frozen:[]};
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
 class Clock extends Date{constructor(...args){super(...(args.length?args:[options.now||now]));}static now(){return Date.parse(options.now||now);}}
 function sourceUrl(provider,currency,date){return provider==='mastercard'?'https://www.mastercard.com/marketingservices/public/mccom-services/currency-conversions/conversion-rates?exchange_date='+date+'&transaction_currency='+currency+'&cardholder_billing_currency=SGD&bank_fee=0&transaction_amount=1000':'https://www.visa.com.sg/cmsapi/fx/rates?amount=1000&fee=0&utcConvertedDate='+encodeURIComponent(date.slice(5,7)+'/'+date.slice(8)+'/'+date.slice(0,4))+'&exchangedate='+encodeURIComponent(date.slice(5,7)+'/'+date.slice(8)+'/'+date.slice(0,4))+'&fromCurr=SGD&toCurr='+currency;}
 h.sourceUrl=sourceUrl;
 function fetch(url,settings){
  h.calls.push({url,settings});assert.equal(settings.method,'get');assert.equal(settings.followRedirects,false,'No unverified redirect traversal');assert.ok(!settings.headers?.Authorization,'Public archive requests need no credentials');
  let status=200,data;
  const archive=/\/(metadata\/)?history\/\d{4}\/\d{2}\/(mastercard|visa)\/(\d{4}-\d{2}-\d{2})\.json$/.exec(url);
  if(url==='https://go.emilie-travel.workers.dev/trips.json'){data=clone(options.catalog||{registry:[],trips:{}});if(options.catalogFailure)status=503;}
  else if(url==='https://api.github.com/repos/cary17/daily-exchange-rates/commits/data')data={sha:revision};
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
 h.ctx=vm.createContext({Date:Clock,console:{log:value=>h.logs.push(value),warn:value=>h.logs.push(value)},Utilities:{formatDate:(value,zone,pattern)=>{assert.equal(pattern,'yyyy-MM-dd');const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');}},UrlFetchApp:{fetch},PropertiesService:{getScriptProperties:()=>({getProperty:key=>h.properties[key]??null,setProperty:(key,value)=>{h.properties[key]=value;}})},SpreadsheetApp:{create:()=>{h.created++;return book('synthetic-rate-sheet-'+h.created);},openById:id=>{h.opened++;assert.ok(h.books.has(id));return h.books.get(id);},flush:()=>h.flushes++},LockService:{getScriptLock:()=>({tryLock:()=>{if(!h.lockAvailable)return false;assert.equal(h.locked,false);h.locked=true;return true;},releaseLock:()=>{assert.equal(h.locked,true);h.locked=false;h.releases++;}})},ScriptApp:{getProjectTriggers:()=>{h.triggerReads++;return h.triggers.map(name=>({getHandlerFunction:()=>name}));},deleteTrigger:trigger=>{const name=trigger.getHandlerFunction();h.deletedTriggers.push(name);h.triggers.splice(h.triggers.indexOf(name),1);},newTrigger:name=>({timeBased:()=>({everyHours:hours=>({create:()=>{assert.equal(hours,24);h.createdSchedules.push(hours);h.triggers.push(name);}})})})}});
 vm.runInContext(source,h.ctx);
 h.workbook=()=>h.books.get(h.properties.RATE_SHEET_ID);
 h.rateRows=()=>h.workbook().getSheetByName('Rates').rows.slice(1);
 h.requestRows=()=>h.workbook().getSheetByName('Requests').rows;
 h.setup=()=>h.ctx.setupRatesSheet();
 h.dataCalls=()=>h.calls.filter(call=>call.url!=='https://go.emilie-travel.workers.dev/trips.json');
 return h;
}

test('storage authority defaults only when absent and validates exact owner values',()=>{
 const h=harness();assert.equal(h.ctx.rateStorageAuthority_(),'sheets');
 for(const value of ['sheets','d1','paused']){h.properties.RATE_STORAGE_AUTHORITY=value;assert.equal(h.ctx.rateStorageAuthority_(),value);}
 for(const value of ['','D1','Sheets',' d1','sheets ',true,42,'unknown']){h.properties.RATE_STORAGE_AUTHORITY=value;assert.throws(()=>h.ctx.rateStorageAuthority_(),/Invalid rate storage authority/);}
});
test('inactive or malformed authority blocks setup/backfill before workbook provider and trigger operations',()=>{
 for(const authority of ['d1','paused','','D1','unknown'])for(const operation of ['setupRatesSheet','backfillRequestedRates']){
  const h=harness();h.properties.RATE_STORAGE_AUTHORITY=authority;h.properties.UNRELATED='preserve';h.triggers.push('unrelatedHandler');const before=clone(h.properties);
  assert.throws(()=>h.ctx[operation](),/storage authority|writer inactive/);
  assert.equal(h.calls.length,0);assert.equal(h.created,0);assert.equal(h.opened,0);assert.equal(h.sheetWrites,0);assert.equal(h.triggerReads,0);assert.deepEqual(h.createdSchedules,[]);assert.deepEqual(h.deletedTriggers,[]);assert.deepEqual(h.triggers,['unrelatedHandler']);assert.deepEqual(h.properties,before);assert.equal(h.locked,false);assert.equal(h.releases,1);
 }
});
test('authority is checked after the existing script lock is acquired',()=>{
 const h=harness(),get=h.ctx.LockService.getScriptLock;
 h.ctx.LockService.getScriptLock=()=>{const lock=get();return {tryLock:timeout=>{const result=lock.tryLock(timeout);h.properties.RATE_STORAGE_AUTHORITY='d1';return result;},releaseLock:()=>lock.releaseLock()};};
 assert.throws(()=>h.setup(),/writer inactive/);assert.equal(h.calls.length,0);assert.equal(h.created,0);assert.equal(h.triggerReads,0);assert.equal(h.locked,false);
});
test('private mutating helpers cannot bypass inactive authority or inspect data first',()=>{
 const h=harness();h.properties.RATE_STORAGE_AUTHORITY='paused';const data=new Proxy({},{get(){throw Error('data access forbidden');}});
 for(const call of [()=>h.ctx.rateSheet_(data,'Rates',[]),()=>h.ctx.rateBackfill_(data),()=>h.ctx.rateEnsureDailySchedule_(),()=>h.ctx.testArchivedCardRates(),()=>h.ctx.rateJSON_('https://example.invalid/',false)])assert.throws(call,/writer inactive/);
 assert.equal(h.calls.length,0);assert.equal(h.triggerReads,0);assert.equal(h.sheetWrites,0);
});
test('late ownership change during lookup stops further providers and preserves saved history',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','JPY',true,false]);const saved=clone(h.rateRows()),requests=clone(h.requestRows()),writes=h.sheetWrites,fetch=h.ctx.UrlFetchApp.fetch;let stopped=false;
 h.calls.length=0;h.ctx.UrlFetchApp.fetch=(url,settings)=>{const reply=fetch(url,settings);if(url.includes('/history/2026/12/mastercard/2026-12-05.json')){h.properties.RATE_STORAGE_AUTHORITY='d1';stopped=true;}else if(stopped)throw Error('Provider called after ownership changed');return reply;};
 assert.throws(()=>h.ctx.backfillRequestedRates(),/writer inactive/);assert(stopped);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(h.rateRows()),saved);assert.deepEqual(clone(h.requestRows()),requests);assert.equal(h.locked,false);
});
test('authority recheck before trigger replacement preserves existing and unrelated schedules',()=>{
 const h=harness();h.setup();delete h.properties.RATE_BACKFILL_HOURS;h.triggers.push('unrelatedHandler');const before=h.triggers.slice(),created=h.createdSchedules.length;
 const get=h.ctx.ScriptApp.getProjectTriggers;h.ctx.ScriptApp.getProjectTriggers=()=>{const result=get();h.properties.RATE_STORAGE_AUTHORITY='paused';return result;};
 assert.throws(()=>h.ctx.backfillRequestedRates(),/writer inactive/);assert.deepEqual(h.triggers,before);assert.equal(h.createdSchedules.length,created);assert.deepEqual(h.deletedTriggers,[]);assert.equal(h.properties.RATE_BACKFILL_HOURS,undefined);assert.equal(h.locked,false);
});
test('retained public archive GET stays read-only for d1 paused and invalid writer authority',()=>{
 const h=harness();h.setup();h.ctx.ContentService={MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>text})};vm.runInContext(fs.readFileSync(path.join(__dirname,'PublicRates.gs'),'utf8'),h.ctx);
 const rows=clone(h.rateRows()),requests=clone(h.requestRows()),writes=h.sheetWrites,created=h.created,triggerReads=h.triggerReads;h.calls.length=0;
 for(const authority of ['d1','paused','invalid']){h.properties.RATE_STORAGE_AUTHORITY=authority;const response=JSON.parse(h.ctx.doGet({parameter:{v:'1',from:'JPY',date:'2026-12-04',provider:'mastercard'}}));assert.equal(response.rows.length,2);assert.equal(response.rows[1][4],rates.mastercard.JPY);}
 assert.equal(h.calls.length,0);assert.equal(h.sheetWrites,writes);assert.equal(h.created,created);assert.equal(h.triggerReads,triggerReads);assert.deepEqual(clone(h.rateRows()),rows);assert.deepEqual(clone(h.requestRows()),requests);
});
test('explicit sheets authority preserves ordinary setup and backfill behavior',()=>{
 const h=harness();h.properties.RATE_STORAGE_AUTHORITY='sheets';h.setup();assert.equal(h.created,1);assert.equal(h.properties.RATE_STORAGE_AUTHORITY,'sheets');assert.equal(h.ctx.backfillRequestedRates().updated,0);assert.deepEqual(h.triggers,['backfillRequestedRates']);
});
test('pure archive probe verifies both networks and all three approved SGD pairs without Sheet writes',()=>{
 const h=harness(),report=h.ctx.testArchivedCardRates();assert.equal(report.status,'available');assert.equal(report.rates.length,6);assert.equal(h.created,0);assert.equal(h.sheetWrites,0);assert.equal(h.calls.length,4);
 for(const quote of report.rates){assert.equal(quote.date,'2026-12-04');assert.equal(quote.to,'SGD');assert.equal(quote.rate,rates[quote.provider][quote.from]);assert.equal(quote.revision,revision);assert.match(quote.sourceUrl,/raw\.githubusercontent\.com/);assert.equal(quote.type,'archive');}
});
test('setup creates one workbook, three manual requests, automatic MYR provenance rows and one schedule',()=>{
 const h=harness(),result=h.setup();assert.equal(h.created,1);assert.equal(h.requestRows().length,4);assert.deepEqual(clone(h.requestRows().slice(1)),currencies.map(c=>['2026-12-04',c,true,true]));assert.equal(h.rateRows().length,10);assert.equal(new Set(h.rateRows().map(r=>r[0]+'|'+r[1]+'|'+r[3])).size,10);assert.deepEqual(h.triggers,['backfillRequestedRates']);assert.equal(result.spreadsheetUrl,h.workbook().getUrl());assert.equal(h.locked,false);assert.equal(h.releases,1);
 for(const row of h.rateRows()){assert.equal(row[2],'SGD');assert.equal(row[5],'archive');assert.equal(row[6],row[0]);assert.equal(row[9],revision);assert.ok(row[10]);assert.equal(row.length,11);}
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
 const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.dataCalls().length,0);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(h.rateRows()),before);
});
test('future requests wait without network calls or estimates',()=>{
 const h=harness();h.setup();h.requestRows().push(['2099-01-01','JPY',true,true]);h.calls.length=0;const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.dataCalls().length,0);assert.equal(h.rateRows().length,10);
});
test('missing archives use explicitly labelled ECB estimates and later replace the same rows',()=>{
 const h=harness(); // Setup succeeds using the accepted baseline first.
 h.setup();h.requestRows().push(['2026-12-05','JPY',true,true]);const fetch=h.ctx.UrlFetchApp.fetch;let unavailable=true;
 h.ctx.UrlFetchApp.fetch=(url,settings)=>{if(unavailable&&/history\/2026\/12\/(mastercard|visa)\/2026-12-05\.json$/.test(url))return {getResponseCode:()=>404,getContentText:()=>''};return fetch(url,settings);};
 let result=h.ctx.backfillRequestedRates(),added=h.rateRows().filter(r=>r[0]==='2026-12-05'&&r[1]==='JPY');assert.equal(result.updated,2);assert.equal(result.pending,2);assert.equal(added.length,2);for(const row of added){assert.equal(row[5],'ecb-estimate');assert.equal(row[4],0.0080494);assert.match(row[8],/frankfurter/);assert.match(row[10],/Estimated.*pending/);}
 unavailable=false;result=h.ctx.backfillRequestedRates();added=h.rateRows().filter(r=>r[0]==='2026-12-05'&&r[1]==='JPY');assert.equal(result.pending,0);assert.equal(added.length,2);for(const row of added){assert.equal(row[5],'archive');assert.equal(row[4],rates[row[3]].JPY);}assert.equal(h.rateRows().length,12);
});
test('request dates/currencies are deduplicated per network batch with no incidental currency collection',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','JPY',true,false],['2026-12-05','JPY',true,false],['2026-12-05','CNY',true,false]);h.calls.length=0;
 const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,2);assert.equal(h.calls.filter(c=>/\/mastercard\/2026-12-05\.json$/.test(c.url)).length,2,'Exactly one normalized and one metadata request per network/date');assert.equal(h.calls.some(c=>/\/visa\/2026-12-05\.json$/.test(c.url)),false);assert.equal(h.rateRows().filter(r=>r[0]==='2026-12-05'&&r[1]!=='MYR').length,2);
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
 const h=harness();h.setup();const sheet=h.workbook().getSheetByName('Rates');assert.equal(sheet.rows[0][6],'Source response date');sheet.rows[1][4]=0.01234567;sheet.rows[1][5]='manual';sheet.rows[1][10]='Owner-entered rate';const before=clone(sheet.rows);h.calls.length=0;const writes=h.sheetWrites,result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.dataCalls().length,0);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(sheet.rows),before);
});
test('unknown types and invalid saved rates fail before network or Sheet writes',()=>{
 for(const [column,value]of [[5,'official'],[5,''],[4,-1],[4,0],[4,'0.008'],[2,'USD'],[3,'average']]){const h=harness();h.setup();const sheet=h.workbook().getSheetByName('Rates');sheet.rows[1][column]=value;const before=clone(sheet.rows),writes=h.sheetWrites;h.calls.length=0;assert.throws(()=>h.ctx.backfillRequestedRates(),/Invalid saved rate row/);assert.equal(h.dataCalls().length,0);assert.equal(h.sheetWrites,writes);assert.deepEqual(clone(sheet.rows),before);assert.equal(h.locked,false);}
});
for(const editedSheet of ['Rates','Requests'])test('human '+editedSheet+' edits during lookup abort before any backfill writes',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','JPY',true,true]);const sheet=h.workbook().getSheetByName(editedSheet),writes=h.sheetWrites,fetch=h.ctx.UrlFetchApp.fetch;let changed=false;
 h.ctx.UrlFetchApp.fetch=(url,settings)=>{const response=fetch(url,settings);if(!changed&&url.includes('/history/2026/12/mastercard/2026-12-05.json')){changed=true;if(editedSheet==='Rates')sheet.rows[1][10]='Concurrent human note';else sheet.rows.push(['2026-12-05','CNY',true,false]);}return response;};
 assert.throws(()=>h.ctx.backfillRequestedRates(),/changed during lookup/);assert.equal(changed,true);assert.equal(h.sheetWrites,writes);assert.equal(h.rateRows().length,10);assert.equal(h.locked,false);if(editedSheet==='Rates')assert.equal(sheet.rows[1][10],'Concurrent human note');else assert.deepEqual(clone(sheet.rows.at(-1)),['2026-12-05','CNY',true,false]);
});
test('rerunning setup backfills separately requested dates from their archive instead of baseline preload or ECB',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','CNY',false,true]);h.calls.length=0;const result=h.setup(),added=h.rateRows().filter(row=>row[0]==='2026-12-05'&&row[1]==='CNY');assert.equal(result.updated,1);assert.equal(added.length,1);assert.equal(added[0][3],'visa');assert.equal(added[0][5],'archive');assert.equal(added[0][4],rates.visa.CNY);assert.equal(h.calls.some(call=>call.url.includes('frankfurter')),false);assert.equal(h.created,1);assert.equal(h.triggers.length,1);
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
 h.ctx.backfillRequestedRates();assert.deepEqual(h.createdSchedules,[24]);assert.deepEqual(h.deletedTriggers,['backfillRequestedRates']);assert.deepEqual(h.triggers,['unrelatedHandler','backfillRequestedRates']);assert.equal(h.dataCalls().length,0);h.ctx.backfillRequestedRates();assert.deepEqual(h.createdSchedules,[24]);
});
test('failed schedule replacement keeps the old trigger and releases the lock',()=>{
 const h=harness();h.setup();delete h.properties.RATE_BACKFILL_HOURS;h.ctx.ScriptApp.newTrigger=()=>{throw Error('Trigger unavailable');};assert.throws(()=>h.ctx.backfillRequestedRates(),/Trigger unavailable/);assert.deepEqual(h.triggers,['backfillRequestedRates']);assert.equal(h.properties.RATE_BACKFILL_HOURS,undefined);assert.equal(h.locked,false);
});
test('unconfigured backfill creates no trigger and Visa label states the displayed precision',()=>{
 const h=harness();assert.throws(()=>h.ctx.backfillRequestedRates(),/setupRatesSheet/);assert.equal(h.triggers.length,0);assert.equal(h.ctx.rateVerification_('visa','2026-12-04','JPY',0.0080906432),'User calculator display matched (6dp)');assert.equal(h.ctx.rateVerification_('visa','2026-12-04','CNY',0.1945998746),'Awaiting calculator comparison');assert.equal(h.ctx.rateVerification_('visa','2026-12-05','JPY',0.0080906432),'Awaiting calculator comparison');
});
const tripHeader=['Trip','Currency','Start date','End date'];
function policy(h,rows,today){return clone(h.ctx.ratePolicyRows_([tripHeader,...rows],today));}
function policyKeys(rows,currency){return rows.filter(row=>!currency||row[1]===currency).map(row=>row[0]+'|'+row[1]).sort();}
test('automatic MYR policy starts5December and catches up every missed day for both networks',()=>{
 const h=harness();assert.deepEqual(policy(h,[],'2026-12-04'),[]);
 const rows=policy(h,[],'2026-12-08');assert.deepEqual(policyKeys(rows),['2026-12-05|MYR','2026-12-06|MYR','2026-12-07|MYR','2026-12-08|MYR']);for(const row of rows)assert.deepEqual(row.slice(2),[true,true]);
});
test('trip policy includes both one-day buffers, caps at today, and deduplicates overlaps',()=>{
 const h=harness(),rows=policy(h,[['Japan','JPY','2026-12-02','2026-12-04'],['Japan overlap','JPY','2026-12-04','2026-12-07'],['China','CNY','2026-12-06','2026-12-09'],['Future','JPY','2027-01-01','2027-01-04']],'2026-12-06');
 assert.deepEqual(policyKeys(rows,'JPY'),['2026-12-01|JPY','2026-12-02|JPY','2026-12-03|JPY','2026-12-04|JPY','2026-12-05|JPY','2026-12-06|JPY']);assert.deepEqual(policyKeys(rows,'CNY'),['2026-12-05|CNY','2026-12-06|CNY']);assert.equal(new Set(policyKeys(rows)).size,rows.length);assert.equal(rows.some(row=>row[0]>'2026-12-06'),false);
});
test('trip buffers cross calendar-year boundaries without skipping days',()=>{
 const h=harness(),rows=policy(h,[['New year','JPY','2026-12-31','2027-01-01']],'2027-01-02');assert.deepEqual(policyKeys(rows,'JPY'),['2026-12-30|JPY','2026-12-31|JPY','2027-01-01|JPY','2027-01-02|JPY']);
});
test('automatic policy never mutates its trip input or turns future dates into estimates',()=>{
 const h=harness(),rows=[tripHeader,['Future','JPY','2026-12-08','2026-12-10']],before=clone(rows);const result=clone(h.ctx.ratePolicyRows_(rows,'2026-12-06'));assert.deepEqual(rows,before);assert.equal(result.some(row=>row[1]==='JPY'),false);
});
test('Singapore midnight determines today, including the prior UTC date',()=>{
 const h=harness({now:'2026-12-06T16:01:00.000Z'});assert.equal(h.ctx.rateToday_(),'2026-12-07');const rows=policy(h,[],h.ctx.rateToday_());assert.deepEqual(policyKeys(rows),['2026-12-05|MYR','2026-12-06|MYR','2026-12-07|MYR']);
});
test('default setup includes automatic MYR rows but preserves the three manual requests',()=>{
 const h=harness();h.setup();const rows=h.rateRows().filter(row=>row[1]==='MYR'&&row[0]>='2026-12-05');assert.equal(rows.length,4);assert.deepEqual(rows.map(row=>row[0]+'|'+row[3]).sort(),['2026-12-05|mastercard','2026-12-05|visa','2026-12-06|mastercard','2026-12-06|visa']);assert.deepEqual(clone(h.requestRows()),[['Date','Currency','Mastercard','Visa'],...currencies.map(c=>['2026-12-04',c,true,true])]);for(const row of rows)assert.equal(row[5],'archive');
});
test('manual requests overlapping automatic policy do not refetch or duplicate saved rates',()=>{
 const h=harness();h.setup();h.requestRows().push(['2026-12-05','MYR',true,true],['2026-12-06','MYR',true,false]);const before=clone(h.rateRows()),requests=clone(h.requestRows());h.calls.length=0;const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,0);assert.equal(h.dataCalls().length,0);assert.deepEqual(clone(h.rateRows()),before);assert.deepEqual(clone(h.requestRows()),requests);
});
test('unavailable trip catalog leaves MYR and manual requests operational',()=>{
 const h=harness({catalogFailure:true});const setup=h.setup();assert.equal(setup.tripPolicyPending,true);assert.equal(h.rateRows().length,10);h.requestRows().push(['2026-12-05','JPY',true,false]);const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,1);assert.equal(result.tripPolicyPending,true);assert.equal(h.rateRows().filter(row=>row[0]==='2026-12-05'&&row[1]==='JPY').length,1);
});
test('malformed trip policies fail clearly without mutating their input',()=>{
 for(const row of [['Trip','USD','2026-12-05','2026-12-06'],['Trip','JPY','invalid','2026-12-06'],['Trip','CNY','2026-12-08','2026-12-06'],['Trip','JPY','2024-01-01','2026-12-06']]){const h=harness(),input=[tripHeader,row],before=clone(input);assert.throws(()=>h.ctx.ratePolicyRows_(input,'2026-12-06'));assert.deepEqual(input,before);assert.equal(h.calls.length,0);}
 const h=harness();assert.throws(()=>h.ctx.ratePolicyRows_([['wrong header']],'2026-12-06'),/headers/);assert.throws(()=>policy(h,[],'2026-02-30'),/date/);
});
test('catalog parser derives trip windows from published days and supported destination timezones',()=>{
 const catalog={registry:[{key:'japan',timezone:'Asia/Tokyo'},{key:'china',timezone:'Asia/Shanghai'},{key:'malaysia',timezone:'Asia/Kuching'},{key:'other',timezone:'Pacific/Port_Moresby'}],trips:{japan:{days:[{date:'2026-12-10'},{date:'2026-12-08'}]},china:{days:[{date:'2026-12-04'}]},malaysia:{days:[{date:'2026-12-05'}]}}},before=clone(catalog),h=harness({catalog});
 assert.deepEqual(clone(h.ctx.rateTripRows_()),[tripHeader,['japan','JPY','2026-12-08','2026-12-10'],['china','CNY','2026-12-04','2026-12-04'],['malaysia','MYR','2026-12-05','2026-12-05']]);assert.deepEqual(catalog,before);assert.equal(h.created,0);assert.equal(h.sheetWrites,0);
});
test('catalog parser rejects missing dates, invalid dates and duplicate registry keys',()=>{
 for(const catalog of [{registry:[],trips:null},{registry:[{key:'japan',timezone:'Asia/Tokyo'}],trips:{}},{registry:[{key:'japan',timezone:'Asia/Tokyo'}],trips:{japan:{days:[{date:'2026-02-30'}]}}},{registry:[{key:'japan',timezone:'Asia/Tokyo'},{key:'japan',timezone:'Asia/Tokyo'}],trips:{japan:{days:[{date:'2026-12-05'}]}}}]){const h=harness({catalog});assert.throws(()=>h.ctx.rateTripRows_());assert.equal(h.sheetWrites,0);}
});
test('setup collects only due trip currencies and buffers without editing Requests',()=>{
 const catalog={registry:[{key:'japan',timezone:'Asia/Tokyo'},{key:'china',timezone:'Asia/Shanghai'},{key:'future',timezone:'Asia/Tokyo'}],trips:{japan:{days:[{date:'2026-12-04'},{date:'2026-12-05'}]},china:{days:[{date:'2026-12-06'},{date:'2026-12-07'}]},future:{days:[{date:'2027-01-01'}]}}},h=harness({catalog}),result=h.setup();
 assert.equal(result.tripPolicyPending,false);assert.equal(h.rateRows().length,20);assert.equal(new Set(h.rateRows().map(row=>row[0]+'|'+row[1]+'|'+row[3])).size,20);assert.deepEqual(h.rateRows().filter(row=>row[1]==='JPY').map(row=>row[0]).sort(),['2026-12-03','2026-12-03','2026-12-04','2026-12-04','2026-12-05','2026-12-05','2026-12-06','2026-12-06']);assert.deepEqual(h.rateRows().filter(row=>row[1]==='CNY').map(row=>row[0]).sort(),['2026-12-04','2026-12-04','2026-12-05','2026-12-05','2026-12-06','2026-12-06']);assert.equal(h.requestRows().length,4);
 for(const call of h.calls){const date=/\/(\d{4}-\d{2}-\d{2})\.json$/.exec(call.url)?.[1];if(date)assert.ok(date<='2026-12-06');}const before=clone(h.rateRows());h.calls.length=0;h.ctx.backfillRequestedRates();assert.equal(h.dataCalls().length,0);assert.deepEqual(clone(h.rateRows()),before);
});
test('daily catchup adds missed MYR dates once and refreshes published trip windows each run',()=>{
 const options={},h=harness(options);h.setup();const requests=clone(h.requestRows());options.now='2026-12-08T08:00:00.000Z';const result=h.ctx.backfillRequestedRates();assert.equal(result.updated,4);assert.equal(h.rateRows().length,14);assert.deepEqual(clone(h.requestRows()),requests);h.calls.length=0;h.ctx.backfillRequestedRates();assert.equal(h.dataCalls().length,0);
 options.catalog={registry:[{key:'china',timezone:'Asia/Shanghai'}],trips:{china:{days:[{date:'2026-12-08'}]}}};const updated=h.ctx.backfillRequestedRates();assert.equal(updated.updated,4);assert.deepEqual(h.rateRows().filter(row=>row[1]==='CNY'&&row[0]>'2026-12-04').map(row=>row[0]).sort(),['2026-12-07','2026-12-07','2026-12-08','2026-12-08']);assert.deepEqual(clone(h.requestRows()),requests);
});
test('configured expense currency takes precedence over destination timezone and unsupported currency falls back',()=>{
 const catalog={registry:[{key:'override',timezone:'Asia/Tokyo'},{key:'fallback',timezone:'Asia/Shanghai'},{key:'configuredOnly',timezone:'Europe/Paris'}],trips:{override:{days:[{date:'2026-12-06'}],sections:{overview:{sharedExpenses:{currency:'CNY'}}}},fallback:{days:[{date:'2026-12-06'}],sections:{overview:{sharedExpenses:{currency:'EUR'}}}},configuredOnly:{days:[{date:'2026-12-06'}],sections:{overview:{sharedExpenses:{currency:'JPY'}}}}}},h=harness({catalog});assert.deepEqual(clone(h.ctx.rateTripRows_()),[tripHeader,['override','CNY','2026-12-06','2026-12-06'],['fallback','CNY','2026-12-06','2026-12-06'],['configuredOnly','JPY','2026-12-06','2026-12-06']]);
});
test('malformed published trip windows are caught before policy so MYR and explicit requests continue',()=>{
 const catalog={registry:[{key:'bad',timezone:'Asia/Tokyo'}],trips:{bad:{days:[{date:'2024-01-01'},{date:'2026-12-06'}]}}},h=harness({catalog});assert.throws(()=>h.ctx.rateTripRows_(),/window/);const result=h.setup();assert.equal(result.tripPolicyPending,true);assert.equal(h.rateRows().length,10);h.requestRows().push(['2026-12-05','CNY',false,true]);const backfill=h.ctx.backfillRequestedRates();assert.equal(backfill.tripPolicyPending,true);assert.equal(backfill.updated,1);assert.equal(h.rateRows().length,11);
});
assert.doesNotMatch(source,/DriveApp|setSharing|EXPENSE_TRIPS|saveExpenseLedger|UrlFetchApp\.fetchAll|ANYONE_ANONYMOUS/,'The Rates sheet must not mutate ledgers, sharing or unrelated services');
console.log('Standalone Rates sheet: '+passed+' mocked acceptance checks passed; no live Google/provider verification claimed.');
