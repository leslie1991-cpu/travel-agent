// Separate authenticated project. Only configured private ledgers are writable.
// Never add these RPCs to quiz, voting, feed or itinerary-editor deployments.
function expenseDenied_() { throw new Error('access'); }
function expenseObject_(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(function(key) { return allowed.indexOf(key) < 0; })) expenseDenied_();
}
function expenseAccess_(trip) {
  if (typeof trip !== 'string' || !/^[a-z][a-z0-9-]{0,79}$/.test(trip)) expenseDenied_();
  var active = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  var effective = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  if (!active || active !== effective) expenseDenied_();
  var raw = PropertiesService.getScriptProperties().getProperty('EXPENSE_TRIPS');
  if (!raw || raw.length > 20000) expenseDenied_();
  var trips;
  try { trips = JSON.parse(raw); } catch (_) { expenseDenied_(); }
  if (!trips || typeof trips !== 'object' || Array.isArray(trips) || !Object.prototype.hasOwnProperty.call(trips, trip)) expenseDenied_();
  var config = trips[trip];
  expenseObject_(config, ['fileId', 'sheetId', 'currency', 'currencies', 'organizers', 'editors', 'viewers']);
  var hasFile=Object.prototype.hasOwnProperty.call(config,'fileId'),hasSheet=Object.prototype.hasOwnProperty.call(config,'sheetId');
  if(hasFile===hasSheet)expenseDenied_();
  var storageId=hasSheet?config.sheetId:config.fileId;
  if(typeof storageId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(storageId))expenseDenied_();
  var seen = {}, role = '';
  ['organizers', 'editors', 'viewers'].forEach(function(key) {
    if (!Array.isArray(config[key]) || config[key].length > 200 || key === 'organizers' && !config[key].length) expenseDenied_();
    config[key].forEach(function(email) {
      if (typeof email !== 'string' || email !== email.trim().toLowerCase() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || Object.prototype.hasOwnProperty.call(seen, email)) expenseDenied_();
      seen[email] = true;
      if (email === active) role = key === 'organizers' ? 'organizer' : key === 'editors' ? 'editor' : 'viewer';
    });
  });
  if (!role) expenseDenied_();
  ExpenseLedger.digits(config.currency);
  var currencies=config.currencies===undefined?['SGD'].concat(config.currency==='SGD'?[]:[config.currency]):config.currencies;
  if(!Array.isArray(currencies)||!currencies.length||currencies.length>5||currencies.indexOf('SGD')<0||currencies.indexOf(config.currency)<0)expenseDenied_();
  var used={};currencies.forEach(function(currency){ExpenseLedger.digits(currency);if(used[currency])expenseDenied_();used[currency]=true;});
  var access={tripId:trip,currency:config.currency,currencies:currencies.slice(),actor:active,role:role};
  access[hasSheet?'sheetId':'fileId']=storageId;return access;
}
function expenseFile_(access) {
  var file;
  try {
    file = DriveApp.getFileById(access.sheetId||access.fileId);
    var types=access.sheetId?['application/vnd.google-apps.spreadsheet']:['application/json','text/plain'];
    if (file.isTrashed() || file.getSharingAccess() !== DriveApp.Access.PRIVATE || types.indexOf(file.getMimeType()) < 0) expenseDenied_();
  } catch (_) { expenseDenied_(); }
  return file;
}
function expenseTextSize_(text){
  if(typeof text!=='string'||text.length>3000000)throw new Error('limit');
  var size=0;for(var i=0;i<text.length;i++){var value=text.charCodeAt(i);if(value<128)size++;else if(value<2048)size+=2;else if(value>=55296&&value<=56319&&i+1<text.length&&text.charCodeAt(i+1)>=56320&&text.charCodeAt(i+1)<=57343){size+=4;i++;}else size+=3;if(size>3000000)throw new Error('limit');}return size;
}
function expenseRead_(file, trip) {
  var raw, state;
  try {
    if (file.getSize() > 3000000) throw new Error('limit');
    raw = file.getBlob().getDataAsString('UTF-8');
    expenseTextSize_(raw);
    var parsed=JSON.parse(raw),migration=null;
    if(parsed&&parsed.storageVersion!==undefined){var stored=expenseStoredDecode_(raw,trip);state=stored.state;migration=stored.migration;}
    else state = ExpenseLedger.validate(parsed);
    if (state.tripId !== trip) throw new Error('invalid');
  } catch (_) { throw new Error('ledger'); }
  return {raw:raw, state:state,migration:migration};
}
function doGet(e) {
  var trip=e&&e.parameter&&e.parameter.trip,context=getExpenseContext(trip),page=HtmlService.createTemplateFromFile('Expenses');
  // This legacy page requires the accessing Google identity; no private ACL/ID.
  page.expenseContext=JSON.stringify({tripId:context.tripId,currency:context.currency,role:context.role}).replace(/</g,'\\u003c');
  return page.evaluate().setTitle('Emilie Travel · Shared expenses').addMetaTag('viewport','width=device-width, initial-scale=1');
}
function getExpenseContext(trip) {
  var access = expenseAccess_(trip);
  var loaded = expenseLoad_(access);
  return {tripId:trip, currency:access.currency,currencies:access.currencies, role:access.role, state:loaded.state};
}
function getExpenseLedger(trip) {
  var access = expenseAccess_(trip);
  return expenseLoad_(access).state;
}
function expenseLoad_(access){
  var file=expenseFile_(access);
  return access.sheetId?expenseSheetRead_(expenseSheet_(access),access.tripId):expenseRead_(file,access.tripId);
}
function expenseWrite_(access,loaded,next,migration){
  var serialized=migration?expenseStoredEncode_(next,migration):JSON.stringify(next);expenseTextSize_(serialized);
  var current=expenseAccess_(access.tripId);
  if(JSON.stringify(current)!==JSON.stringify(access))throw new Error('stale');
  var fresh=expenseLoad_(current);
  if(fresh.raw!==loaded.raw||fresh.snapshot!==loaded.snapshot)throw new Error('stale');
  if(access.sheetId)return expenseSheetWrite_(access,loaded,next,migration);
  var file=expenseFile_(access);
  try{file.setContent(serialized);}catch(_){throw new Error('save_unknown');}
  var verified;try{verified=expenseLoad_(access);}catch(_){throw new Error('save_unknown');}
  if(verified.raw!==serialized)throw new Error('save_unknown');return verified.state;
}
function saveExpenseLedger(trip, request) {
  var access = expenseAccess_(trip);
  if (access.role === 'viewer') expenseDenied_();
  if (!request || typeof request !== 'object' || Array.isArray(request) || JSON.stringify(request).length > 50000) throw new Error('invalid');
  if (['person', 'group', 'expense', 'void', 'refund', 'partial_void', 'payment', 'reverse', 'resolve_rate'].indexOf(request.type) < 0) throw new Error('invalid');
  // Group membership, extra participants and reversals belong to the organizer.
  if (['person', 'group', 'reverse'].indexOf(request.type) >= 0 && access.role !== 'organizer') expenseDenied_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('busy');
  try {
    // Reauthorize inside the lock: a queued request cannot retain revoked access.
    access = expenseAccess_(trip);
    if (access.role === 'viewer' || ['person', 'group', 'reverse'].indexOf(request.type) >= 0 && access.role !== 'organizer') expenseDenied_();
    var loaded = expenseLoad_(access);
    var next = ExpenseLedger.apply(loaded.state, request, access.actor, new Date().toISOString());
    if (next.revision === loaded.state.revision) return loaded.state;
    return expenseWrite_(access,loaded,next,loaded.migration);
  } finally { lock.releaseLock(); }
}
function importExpenseLedger(trip,request){
  var access=expenseAccess_(trip);if(access.role!=='organizer')expenseDenied_();
  expenseObject_(request,['id','revision','state']);
  if(Object.keys(request).length!==3||typeof request.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(request.id)||request.revision!==0)throw new Error('invalid');
  expenseTextSize_(JSON.stringify(request));
  var state=ExpenseLedger.validate(JSON.parse(JSON.stringify(request.state)));if(state.tripId!==trip)throw new Error('invalid');
  var hash=expenseSHA_(JSON.stringify(state)),lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('busy');
  try{
    access=expenseAccess_(trip);if(access.role!=='organizer')expenseDenied_();var loaded=expenseLoad_(access);
    if(loaded.migration){if(loaded.migration.id===request.id&&loaded.migration.hash===hash)return loaded.state;throw new Error('conflict');}
    if(loaded.state.revision!==0||loaded.state.expenses.length||loaded.state.payments.length||loaded.state.audit.length||loaded.state.requests.length)throw new Error('conflict');
    var migration={id:request.id,hash:hash,actor:access.actor,at:new Date().toISOString()};
    return expenseWrite_(access,loaded,state,migration);
  }finally{lock.releaseLock();}
}
