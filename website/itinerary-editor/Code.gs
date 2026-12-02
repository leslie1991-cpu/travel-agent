// Separate authenticated editor Google project; never extend the public quiz endpoint.
const EDITOR_REGISTRY = '10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M';
const EDITOR_TAB = 'Schedule Requests';
const EDITOR_HEADERS = ['Request ID','Trip','Source revision','Payload hash','Created at','State','Changes (JSON)'];
function editorOwner_() {
  const properties = PropertiesService.getScriptProperties();
  const legacy = (properties.getProperty('EDITOR_OWNER') || '').trim().toLowerCase();
  const configured = properties.getProperty('EDITOR_EDITORS');
  let allowed;
  try {allowed = configured ? JSON.parse(configured) : legacy ? [legacy] : [];} catch (_) {throw new Error('Editor allowlist is not configured');}
  if(!Array.isArray(allowed)||allowed.length<1||allowed.length>2||allowed.some(email=>typeof email!=='string'||email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(allowed).size!==allowed.length)throw new Error('Editor allowlist is not configured');
  const active = (Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  const effective = (Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  if (!active || active !== effective || !allowed.includes(active)) throw new Error('Owner Google sign-in required: authorized editor account');
  return properties;
}
function editorBook_(trip) {
  const properties = editorOwner_();
  const allowed = JSON.parse(properties.getProperty('EDITOR_TRIPS') || '[]');
  if (!Array.isArray(allowed) || !allowed.includes(trip) || !/^[a-z][a-z0-9-]{0,79}$/.test(trip)) throw new Error('Trip is not enabled for scheduling');
  const registry = Sheets.Spreadsheets.Values.get(EDITOR_REGISTRY, "'Trip Registry'!A:G").values || [];
  if (JSON.stringify(registry[0]) !== JSON.stringify(['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'])) throw new Error('Registry headers changed');
  const entries = registry.slice(1).filter(row => row[0] === trip);
  if (entries.length !== 1 || !/^[A-Za-z0-9_-]{20,100}$/.test(entries[0][6])) throw new Error('Trip Registry mapping unavailable');
  const book = SpreadsheetApp.openById(entries[0][6]), tab = book.getSheetByName('Website Data');
  if (!tab) throw new Error('Website Data tab missing');
  return {id:entries[0][6],book,tab,policy:properties.getProperty('EDITOR_PUBLIC_FLIGHT_DETAILS') === 'true'};
}
function editorRows_(book) {
  return Sheets.Spreadsheets.Values.get(book.id,"'Website Data'!A:AF",{
    valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'
  }).values || [];
}
function editorRequests_(book) {
  const tab = book.book.getSheetByName(EDITOR_TAB);
  if (!tab) return {tab:null,rows:[]};
  if (tab.getLastRow() > 2001) throw new Error('Schedule request history needs owner review');
  const data = tab.getDataRange().getValues();
  if (JSON.stringify(data[0]) !== JSON.stringify(EDITOR_HEADERS)) throw new Error('Schedule Requests headers changed');
  return {tab,rows:data.slice(1).filter(row=>row.some(Boolean))};
}
function doGet(e) {
  editorOwner_();
  const trip = String(e && e.parameter && e.parameter.trip || '');
  editorBook_(trip);
  const page = HtmlService.createTemplateFromFile('Editor');page.trip = trip;
  return page.evaluate().setTitle('Emilie Travel · Adjust schedule');
}
function getEditor(trip) {
  const book = editorBook_(trip), model = ItineraryEditor.model(editorRows_(book),trip,book.policy);
  model.pending = editorRequests_(book).rows.filter(row=>row[1] === trip && row[5] === 'pending_review').map(row=>({id:row[0],createdAt:row[4]}));
  return model;
}
function saveEditor(request) {
  editorOwner_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another save is in progress. Try again.');
  try {
    const book = editorBook_(request && request.trip), rows = editorRows_(book);
    const candidate = ItineraryEditor.proposal(rows,request,book.policy);
    const history = editorRequests_(book), matches = history.rows.filter(row=>row[0] === candidate.attempt);
    if (matches.length > 1 || matches.length && matches[0][3] !== candidate.payloadHash) throw new Error('Request identity conflict');
    if (matches.length) return {v:1,status:'already_saved',requestId:candidate.attempt,cells:[],conflicts:candidate.conflicts,model:getEditor(request.trip)};
    if (!candidate.entries.length) return {v:1,status:'unchanged',cells:[],conflicts:candidate.conflicts,model:getEditor(request.trip)};
    if (history.rows.length >= 2000) throw new Error('Schedule request history needs owner review');
    // No source writes. Reject a source race even though only the queue is writable.
    if (JSON.stringify(editorRows_(book)) !== JSON.stringify(rows)) throw new Error('Sheet changed during validation. Reload and retry.');
    let tab = history.tab;
    if (!tab) {tab=book.book.insertSheet(EDITOR_TAB);tab.getRange(1,1,1,EDITOR_HEADERS.length).setValues([EDITOR_HEADERS]);SpreadsheetApp.flush();}
    const values = [[candidate.attempt,request.trip,candidate.sourceRevision,candidate.payloadHash,new Date().toISOString(),'pending_review',JSON.stringify(candidate.entries)]];
    if(values[0][6].length > 45000) throw new Error('Submit fewer stop changes in one request');
    let range;
    try {range=Sheets.Spreadsheets.Values.append({values},book.id,"'Schedule Requests'!A:G",{valueInputOption:'RAW',insertDataOption:'INSERT_ROWS'}).updates.updatedRange;}
    catch (_) {throw new Error('Save outcome unknown. Reload before retrying; keep the same request ID.');}
    const reread = Sheets.Spreadsheets.Values.get(book.id,range,{valueRenderOption:'UNFORMATTED_VALUE'}).values;
    if(JSON.stringify(reread) !== JSON.stringify(values)) throw new Error('Request read-back differs. Inspect Schedule Requests before retrying.');
    return {v:1,status:'pending_review',requestId:candidate.attempt,cells:[range],conflicts:candidate.conflicts,model:getEditor(request.trip)};
  } finally {lock.releaseLock();}
}
