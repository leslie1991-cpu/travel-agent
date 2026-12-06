// Import-only until official automated provider access is independently verified.
// Quote cache and staging properties are fixed; browser input cannot select keys/files.
function expenseRateKey_(trip,currency,date) {
  if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw new Error('rate_quote');
  ExpenseRates.currency(currency);ExpenseRates.date(date);
  return 'EXPENSE_RATE_CACHE_V1_'+trip+'_'+currency+'_'+date;
}
function expenseRateCached_(trip,currency,date) {
  var property=PropertiesService.getScriptProperties().getProperty(expenseRateKey_(trip,currency,date)),quotes=[];
  if(property) {
    try {
      var record=JSON.parse(property);
      if(record.v!==1||record.from!==currency||record.date!==date||record.method!=='organizer-import'||!Array.isArray(record.quotes))throw new Error('rate_quote');
      if(record.quotes.length<1||record.quotes.length>2)throw new Error('rate_quote');
      var seen={};
      quotes=record.quotes.map(function(value){var quote=ExpenseRates.validateQuote(value);if(quote.from!==currency||quote.date!==date||seen[quote.provider])throw new Error('rate_quote');seen[quote.provider]=true;return quote;});
    } catch(_) { return null; }
  }
  return quotes;
}
function expenseRateRead_(trip,currency,date,provider) {
  var quotes=expenseRateCached_(trip,currency,date);
  var result=provider===undefined?ExpenseRates.average(currency,date,quotes||[]):ExpenseRates.card(currency,date,provider,quotes||[]);
  if(quotes===null)return {status:'unavailable',reason:'invalid',from:currency,to:'SGD',date:date,quotes:[]};
  return result;
}
function getExpenseRates(trip,currency,date,provider) {
  expenseAccess_(trip);
  return expenseRateRead_(trip,currency,date,provider);
}
function expenseRateValidate_(quotes,trip) {
  if(!Array.isArray(quotes)||quotes.length<1||quotes.length>2)throw new Error('rate_quote');
  quotes=quotes.map(function(quote){return ExpenseRates.validateQuote(quote);});
  var first=quotes[0],seen={};
  quotes.forEach(function(quote){if(quote.from!==first.from||quote.date!==first.date||seen[quote.provider]||ExpenseRates.card(first.from,first.date,quote.provider,[quote]).status!=='available')throw new Error('rate_quote');seen[quote.provider]=true;});
  var cached=expenseRateCached_(trip,first.from,first.date)||[];
  quotes.forEach(function(quote){var previous=cached.filter(function(old){return old.provider===quote.provider;})[0];if(previous&&Date.parse(quote.quotedAt)<Date.parse(previous.quotedAt))throw new Error('rate_quote');});
  return quotes;
}
function expenseRateStore_(trip,quotes,actor) {
  quotes=expenseRateValidate_(quotes,trip);
  var first=quotes[0],cached=expenseRateCached_(trip,first.from,first.date)||[];
  var merged=cached.filter(function(old){return !quotes.some(function(quote){return quote.provider===old.provider;});}).concat(quotes);
  merged.sort(function(a,b){return a.provider<b.provider?-1:1;});
  var result=quotes.length===1?ExpenseRates.card(first.from,first.date,first.provider,merged):ExpenseRates.average(first.from,first.date,merged);
  var key=expenseRateKey_(trip,first.from,first.date),value=JSON.stringify({v:1,method:'organizer-import',from:first.from,date:first.date,quotes:merged,importedAt:new Date().toISOString(),importedBy:actor});
  if(value.length>8000)throw new Error('rate_quote');
  var properties=PropertiesService.getScriptProperties();
  properties.setProperty(key,value);
  if(properties.getProperty(key)!==value)throw new Error('save_unknown');
  return result;
}
function importExpenseRates(trip,quotes) {
  var access=expenseAccess_(trip);
  if(access.role!=='organizer')expenseDenied_();
  var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('busy');
  try {access=expenseAccess_(trip);if(access.role!=='organizer')expenseDenied_();return expenseRateStore_(trip,quotes,access.actor);}
  finally {lock.releaseLock();}
}
// Optional time-trigger target. It validates a project-owner-maintained daily
// import batch; it never claims to fetch rates from either blocked calculator.
// EXPENSE_RATE_IMPORT_V1: {v:1,trip:'registered-slug',quotes:[...official dated quotes...]}
// EXPENSE_RATE_MAINTAINER: exact lower-case Google email running the trigger.
function refreshExpenseRateCache_() {
  var properties=PropertiesService.getScriptProperties();
  var expected=properties.getProperty('EXPENSE_RATE_MAINTAINER');
  var effective=String(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  if(!expected||expected!==effective)expenseDenied_();
  var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('busy');
  try {
    var raw=properties.getProperty('EXPENSE_RATE_IMPORT_V1');
    if(!raw)return {status:'unavailable',reason:'import_missing',updated:0};
    if(raw.length>9000)throw new Error('rate_quote');
    var batch=JSON.parse(raw);expenseObject_(batch,['v','trip','quotes']);
    if(batch.v!==1||!Array.isArray(batch.quotes)||batch.quotes.length>20)throw new Error('rate_quote');
    expenseRateKey_(batch.trip,'SGD','2000-01-01');
    var trips=JSON.parse(properties.getProperty('EXPENSE_TRIPS')||'{}');
    if(!Object.prototype.hasOwnProperty.call(trips,batch.trip)||!Array.isArray(trips[batch.trip].organizers)||trips[batch.trip].organizers.indexOf(effective)<0)expenseDenied_();
    var groups={};
    batch.quotes.forEach(function(value){var quote=ExpenseRates.validateQuote(value),key=quote.from+'_'+quote.date;if(!groups[key])groups[key]=[];groups[key].push(quote);});
    // Validate every network quote in the complete batch before any write.
    var pairs=Object.keys(groups).map(function(key){return expenseRateValidate_(groups[key],batch.trip);});
    pairs.forEach(function(quotes){expenseRateStore_(batch.trip,quotes,effective);});
    return {status:pairs.length?'available':'unavailable',reason:pairs.length?'imported':'import_missing',updated:pairs.length};
  } finally {lock.releaseLock();}
}
