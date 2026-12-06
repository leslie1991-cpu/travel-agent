// Separate authenticated project. Only configured private JSON ledgers are writable.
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
  expenseObject_(config, ['fileId', 'currency', 'organizers', 'editors', 'viewers']);
  if (typeof config.fileId !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(config.fileId)) expenseDenied_();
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
  return {tripId:trip, fileId:config.fileId, currency:config.currency, actor:active, role:role};
}
function expenseFile_(access) {
  var file;
  try {
    file = DriveApp.getFileById(access.fileId);
    if (file.isTrashed() || file.getSharingAccess() !== DriveApp.Access.PRIVATE || ['application/json', 'text/plain'].indexOf(file.getMimeType()) < 0) expenseDenied_();
  } catch (_) { expenseDenied_(); }
  return file;
}
function expenseRead_(file, trip) {
  var raw, state;
  try {
    if (file.getSize() > 3000000) throw new Error('limit');
    raw = file.getBlob().getDataAsString('UTF-8');
    if (raw.length > 3000000) throw new Error('limit');
    state = ExpenseLedger.validate(JSON.parse(raw));
    if (state.tripId !== trip) throw new Error('invalid');
  } catch (_) { throw new Error('ledger'); }
  return {raw:raw, state:state};
}
function doGet(e) {
  var trip = e && e.parameter && e.parameter.trip;
  var context = getExpenseContext(trip);
  var page = HtmlService.createTemplateFromFile('Expenses');
  // Context contains no ledger entries, private file IDs or ACLs.
  page.expenseContext = JSON.stringify({tripId:context.tripId, currency:context.currency, role:context.role}).replace(/</g, '\\u003c');
  return page.evaluate().setTitle('Emilie Travel · Shared expenses').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function getExpenseContext(trip) {
  var access = expenseAccess_(trip);
  var loaded = expenseRead_(expenseFile_(access), trip);
  return {tripId:trip, currency:access.currency, role:access.role, state:loaded.state};
}
function getExpenseLedger(trip) {
  var access = expenseAccess_(trip);
  return expenseRead_(expenseFile_(access), trip).state;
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
    var file = expenseFile_(access), loaded = expenseRead_(file, trip);
    var next = ExpenseLedger.apply(loaded.state, request, access.actor, new Date().toISOString());
    if (next.revision === loaded.state.revision) return loaded.state;
    var serialized = JSON.stringify(next);
    if (serialized.length > 3000000) throw new Error('limit');
    // A manual Drive edit is not protected by this lock; detect one before writing.
    if (expenseRead_(file, trip).raw !== loaded.raw) throw new Error('stale');
    try { file.setContent(serialized); }
    catch (_) { throw new Error('save_unknown'); }
    var verified;
    try { verified = expenseRead_(expenseFile_(access), trip); }
    catch (_) { throw new Error('save_unknown'); }
    if (verified.raw !== serialized) throw new Error('save_unknown');
    return verified.state;
  } finally { lock.releaseLock(); }
}
