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
  const config=typeof tableConfig_==='function'?tableConfig_(trip):null;
  if(config){const book=SpreadsheetApp.openById(config.workbook),tab=book.getSheetByName('Plan');if(!tab)throw new Error('Plan tab missing');return {id:config.workbook,book,tab,trip,table:true,policy:properties.getProperty('EDITOR_PUBLIC_FLIGHT_DETAILS')==='true'};}
  const registry = Sheets.Spreadsheets.Values.get(EDITOR_REGISTRY, "'Trip Registry'!A:G").values || [];
  if (JSON.stringify(registry[0]) !== JSON.stringify(['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'])) throw new Error('Registry headers changed');
  const entries = registry.slice(1).filter(row => row[0] === trip);
  if (entries.length !== 1 || !/^[A-Za-z0-9_-]{20,100}$/.test(entries[0][6])) throw new Error('Trip Registry mapping unavailable');
  const book = SpreadsheetApp.openById(entries[0][6]), tab = book.getSheetByName('Website Data');
  if (!tab) throw new Error('Website Data tab missing');
  return {id:entries[0][6],book,tab,trip,policy:properties.getProperty('EDITOR_PUBLIC_FLIGHT_DETAILS') === 'true'};
}
function editorAdapter_(book){return book.table?TableSchedule.factory(Date.now(),{publicFlightDetails:book.policy}):ImmediateSchedule.factory(book.trip||'',book.policy);}
function editorRows_(book) {
  if(book.table)return TableSchedule.encode(tableRead_(book.trip));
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
  const book=editorBook_(trip),properties=editorOwner_();
  const immediate=properties.getProperty('EDITOR_IMMEDIATE_ENABLED')==='true';
  if(book.table&&!immediate)throw new Error('Normalized scheduling requires separately verified immediate activation');
  if(immediate)editorImmediateGuard_(book);
  const page = HtmlService.createTemplateFromFile(immediate?'ImmediateEditor':'Editor');page.trip = trip;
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

// Direct-save RPCs are distinct from legacy pending requests. Disabled by default.
// Deployment requires coordinated app/sidebar writes and protected canonical tabs.
// A Sheet owner can still bypass protection: raw grid edits are a maintenance
// operation, not concurrent supported writes. ScriptLock alone is NOT a Sheet CAS.
const EDITOR_HISTORY_TAB = 'Schedule History';
const EDITOR_HISTORY_HEADERS = ['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)'];
function editorImmediateGuard_(book) {
  const props=editorOwner_();
  if(props.getProperty('EDITOR_IMMEDIATE_ENABLED')!=='true'||props.getProperty('EDITOR_GRID_POLICY')!=='coordinator-only')throw new Error('Immediate scheduling is not activated; source coordination is required');
  for(const name of (book.table?['Plan','Days','Availability','Travel links','Schedule days','Schedule policy','Schedule followers',...(book.book.getSheetByName('Meal exceptions')?['Meal exceptions']:[]),EDITOR_HISTORY_TAB]:['Website Data',EDITOR_HISTORY_TAB])){
    const tab=book.book.getSheetByName(name);
    const protectedSheet=tab&&tab.getProtections(SpreadsheetApp.ProtectionType.SHEET).find(protection=>
      protection.getDescription()==='Emilie Travel coordinated scheduling'&&!protection.isWarningOnly()&&!protection.canDomainEdit()&&!protection.getUnprotectedRanges().length);
    if(!protectedSheet)throw new Error('Scheduling tabs need coordinator protection; use maintenance mode before grid edits');
    const allowed=JSON.parse(props.getProperty('EDITOR_EDITORS')||JSON.stringify([props.getProperty('EDITOR_OWNER')]));
    if(protectedSheet.getEditors().some(user=>!allowed.includes(user.getEmail().trim().toLowerCase())))throw new Error('Scheduling protection has an unexpected editor');
  }
}
function editorHistory_(book) {
  const tab=book.book.getSheetByName(EDITOR_HISTORY_TAB);
  if(!tab)throw new Error('Schedule History is not prepared');
  if(tab.getLastRow()>1001)throw new Error('Schedule history needs private archival');
  const rows=Sheets.Spreadsheets.Values.get(book.id,"'Schedule History'!A:F",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[];
  if(JSON.stringify(rows[0])!==JSON.stringify(EDITOR_HISTORY_HEADERS))throw new Error('Schedule History headers changed');
  return rows.slice(1).map((row,index)=>{
    let record;try{record=ImmediateSchedule.validRecord(JSON.parse(row[5]));}catch(_){throw new Error('Schedule history integrity failed');}
    if(row[0]!==record.id||row[1]!==record.trip||row[2]!==record.requestHash||row[3]!==record.createdAt||row[4]!==record.state)throw new Error('Schedule history columns disagree');
    return {record,index:index+1};
  });
}
function editorCell_(row,column){let name='';for(let n=column+1;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name+(row+1);}
function editorStorage_(book) {
  const history=()=>editorHistory_(book);
  const historyRequest=(record,state)=>{
    const matches=history().filter(item=>item.record.id===record.id);if(matches.length!==1)throw new Error('History identity changed');
    const next=Object.assign({},record,{state});
    return {updateCells:{range:{sheetId:book.book.getSheetByName(EDITOR_HISTORY_TAB).getSheetId(),startRowIndex:matches[0].index,endRowIndex:matches[0].index+1,startColumnIndex:4,endColumnIndex:6},rows:[{values:[{userEnteredValue:{stringValue:state}},{userEnteredValue:{stringValue:JSON.stringify(next)}}]}],fields:'userEnteredValue'}};
  };
  return {
    guard:()=>editorImmediateGuard_(book),read:()=>editorRows_(book),history:()=>history().map(item=>item.record),
    prepare:record=>{
      const values=[[record.id,record.trip,record.requestHash,record.createdAt,record.state,JSON.stringify(record)]];
      try{Sheets.Spreadsheets.Values.append({values},book.id,"'Schedule History'!A:F",{valueInputOption:'RAW',insertDataOption:'INSERT_ROWS'});}
      catch(_){throw new Error('Preparation outcome unknown. Retry the same request ID.');}
    },
    abort:record=>Sheets.Spreadsheets.batchUpdate({requests:[historyRequest(record,'aborted')]},book.id),
    assertLiteral:writes=>{
      const ranges=writes.map(write=>"'"+(book.table?'Plan':'Website Data')+"'!"+editorCell_(write.row,write.column));
      const result=Sheets.Spreadsheets.Values.batchGet(book.id,{ranges,valueRenderOption:'FORMULA'});
      if(!result.valueRanges||result.valueRanges.length!==writes.length)throw new Error('Formula check unavailable');
      for(const range of result.valueRanges){const value=range.values&&range.values[0]&&range.values[0][0];if(typeof value==='string'&&value.startsWith('='))throw new Error('Scheduling cannot overwrite a formula');}
    },
    commit:record=>{
      const sheetId=book.tab.getSheetId();
      const requests=record.writes.map(write=>({updateCells:{range:{sheetId,startRowIndex:write.row,endRowIndex:write.row+1,startColumnIndex:write.column,endColumnIndex:write.column+1},rows:[{values:[{userEnteredValue:typeof write.value==='number'?{numberValue:write.value}:typeof write.value==='boolean'?{boolValue:write.value}:{stringValue:write.value}}]}],fields:'userEnteredValue'}}));
      requests.push(historyRequest(record,'committed'));
      Sheets.Spreadsheets.batchUpdate({requests},book.id);
    }
  };
}
function getImmediateEditor(trip) {
  const book=editorBook_(trip);editorImmediateGuard_(book);
  const rows=editorRows_(book),adapter=editorAdapter_(book);
  const result=adapter.describe(rows);
  result.actorKey=ImmediateSchedule.digest({trip,email:Session.getActiveUser().getEmail().trim().toLowerCase()});
  result.history=editorHistory_(book).filter(item=>item.record.trip===trip&&item.record.state==='committed').map(item=>({id:item.record.id,createdAt:item.record.createdAt,undoOf:item.record.undoOf,cells:item.record.writes.map(write=>editorCell_(write.row,write.column))}));
  return result;
}
function saveImmediateEditor(request) {
  editorOwner_();const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('Another scheduling save is in progress. Retry the same request.');
  try{
    const book=editorBook_(request&&request.trip),storage=editorStorage_(book);
    const actor=ImmediateSchedule.digest({trip:request.trip,email:Session.getActiveUser().getEmail().trim().toLowerCase()});
    return ImmediateSchedule.run(storage,editorAdapter_(book),request,actor);
  }finally{lock.releaseLock();}
}
// Manual operator setup, never invoked by doGet or a browser RPC. Run only after
// source readiness and the coordinator-only editing policy have been reviewed.
function setupImmediateScheduling_(trip) {
  const book=editorBook_(trip);editorAdapter_(book).describe(editorRows_(book));
  const props=editorOwner_();if(props.getProperty('EDITOR_GRID_POLICY')!=='coordinator-only')throw new Error('Review the coordinator-only editing policy first');
  const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('Another save is in progress');
  try{
    if(book.book.getSheetByName(EDITOR_HISTORY_TAB))throw new Error('History already exists; never reset it');
    const allowed=JSON.parse(props.getProperty('EDITOR_EDITORS')||JSON.stringify([props.getProperty('EDITOR_OWNER')]));
    const tab=book.book.insertSheet(EDITOR_HISTORY_TAB);tab.getRange(1,1,1,EDITOR_HISTORY_HEADERS.length).setValues([EDITOR_HISTORY_HEADERS]);
    for(const sheet of (book.table?['Plan','Days','Availability','Travel links','Schedule days','Schedule policy','Schedule followers',...(book.book.getSheetByName('Meal exceptions')?['Meal exceptions']:[])].map(name=>book.book.getSheetByName(name)).concat(tab):[book.tab,tab])){
      const protection=sheet.protect().setDescription('Emilie Travel coordinated scheduling');
      protection.setWarningOnly(false);protection.addEditors(allowed);
      const others=protection.getEditors().filter(user=>!allowed.includes(user.getEmail().trim().toLowerCase()));if(others.length)protection.removeEditors(others);
      if(protection.canDomainEdit())protection.setDomainEdit(false);
    }
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}

// Cancel only an uncommitted preparation. A committed save is returned as such;
// discarding browser state is never represented as undoing an applied edit.
function cancelImmediateEditor(request) {
  editorOwner_();const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('Another save is in progress. Retry cancellation.');
  try{
    const book=editorBook_(request&&request.trip);
    const actor=ImmediateSchedule.digest({trip:request.trip,email:Session.getActiveUser().getEmail().trim().toLowerCase()});
    return ImmediateSchedule.cancel(editorStorage_(book),request,actor);
  }finally{lock.releaseLock();}
}
