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
// Family-link access is deployment-local, never supplied by browser input.
// Owner/admin authorization above remains unchanged. The family package removes
// admin handlers and only exposes the existing bounded scheduling coordinator.
function editorFamily_(){return typeof EDITOR_FAMILY_DEPLOYMENT!=='undefined'&&EDITOR_FAMILY_DEPLOYMENT===true;}
function editorScheduleAccess_(trip){
  if(!editorFamily_())return editorOwner_();
  const props=PropertiesService.getScriptProperties();
  let editors,trips,history;
  try{
    editors=JSON.parse(props.getProperty('EDITOR_EDITORS')||'[]');
    trips=JSON.parse(props.getProperty('FAMILY_EDITOR_WRITE_TRIPS')||'[]');
    history=JSON.parse(props.getProperty('FAMILY_EDITOR_HISTORY_TRIPS')||'[]');
  }catch(_){throw Error('family_editor_unavailable');}
  const valid=value=>Array.isArray(value)&&value.length<=100&&new Set(value).size===value.length&&value.every(slug=>typeof slug==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(slug));
  const effective=(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  if(!Array.isArray(editors)||editors.length<1||editors.length>2||editors.some(email=>typeof email!=='string'||email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(editors).size!==editors.length||!effective||!editors.includes(effective)||!valid(trips)||!valid(history)||trips.some(slug=>!history.includes(slug)))throw Error('family_editor_unavailable');
  if(trip!==undefined&&(!trips.includes(trip)||!editorImmediateEnabled_(props,trip)))throw Error('family_trip_unavailable');
  return props;
}
function editorActor_(trip){
  editorScheduleAccess_(trip);
  return editorFamily_()?ImmediateSchedule.digest({trip,kind:'family-link',v:1}):ImmediateSchedule.digest({trip,email:Session.getActiveUser().getEmail().trim().toLowerCase()});
}
// Scoped overrides preserve every other trip's legacy flight-detail policy.
function editorPublicFlightDetails_(properties,trip,legacyDemo) {
  const raw=properties.getProperty('EDITOR_PUBLIC_FLIGHT_DETAILS_TRIPS');
  if(raw!==null){
    let map;try{map=JSON.parse(raw);}catch(_){throw Error('Editor flight policy is not configured');}
    if(!map||typeof map!=='object'||Array.isArray(map)||Object.keys(map).some(key=>!/^[a-z][a-z0-9-]{0,79}$/.test(key))||Object.values(map).some(value=>typeof value!=='boolean'))throw Error('Editor flight policy is not configured');
    if(Object.prototype.hasOwnProperty.call(map,trip))return map[trip];
  }
  return (legacyDemo&&trip==='demo'?(properties.getProperty('EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS')||properties.getProperty('EDITOR_PUBLIC_FLIGHT_DETAILS')):properties.getProperty('EDITOR_PUBLIC_FLIGHT_DETAILS'))==='true';
}
// Real structural trips have separate gates; the legacy demo receipt binds
// its original raw trip list/map and must never be rewritten to add a real trip.
function editorStructuralScope_(properties) {
  const raw=properties.getProperty('EDITOR_STRUCTURAL_TRIPS'),enabledRaw=properties.getProperty('EDITOR_STRUCTURAL_IMMEDIATE_TRIPS');
  if(raw===null&&enabledRaw===null)return null;
  let trips,enabled;try{trips=JSON.parse(raw);enabled=JSON.parse(enabledRaw);}catch(_){throw Error('Structural editor scope is not configured');}
  if(!Array.isArray(trips)||trips.length>100||new Set(trips).size!==trips.length||trips.some(trip=>typeof trip!=='string'||trip==='demo'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))||!enabled||typeof enabled!=='object'||Array.isArray(enabled)||Object.keys(enabled).some(trip=>!trips.includes(trip))||Object.values(enabled).some(value=>typeof value!=='boolean'))throw Error('Structural editor scope is not configured');
  return {trips,enabled};
}
function editorBook_(trip) {
  const properties = editorScheduleAccess_(trip);
  const allowed = JSON.parse(properties.getProperty('EDITOR_TRIPS') || '[]'),scope=editorStructuralScope_(properties);
  if (!Array.isArray(allowed) || !(allowed.includes(trip)||scope?.trips.includes(trip)) || !/^[a-z][a-z0-9-]{0,79}$/.test(trip)) throw new Error('Trip is not enabled for scheduling');
  if(properties.getProperty('TABLE_REGISTRY_AUTHORITY')==='d1'&&typeof entityTableRegistryEnabled_!=='function')throw Error('Compact D1 Registry reader upgrade is required');
  const d1=typeof entityTableRegistryEnabled_==='function'&&entityTableRegistryEnabled_();
  const configured=d1?entityTableConfig_(trip):JSON.parse(properties.getProperty('TABLE_TRIPS')||'{}')[trip];
  if(configured?.sourceFormat==='normalized-entity-tables-v1'){
    if(typeof entityTableConfig_!=='function')throw Error('Compact editor reader upgrade is required');
    const rootConfig=entityTableConfig_(trip),book=SpreadsheetApp.openById(rootConfig.workbook),structural=properties.getProperty('EDITOR_COMPACT_MODE')==='structural'&&(!scope||scope.trips.includes(trip));
    if(structural&&(typeof EntityStructural==='undefined'||typeof entityTableScheduleContext_!=='function'||properties.getProperty('EDITOR_STRUCTURAL_READER_READY')!=='true'))throw Error('Structural reader/coordinator cutover is not reviewed');
    const context=structural&&book.getSheetByName('Schedule History')?entityTableScheduleContext_(trip,rootConfig,JSON.parse(properties.getProperty('EDITOR_EDITORS')||'[]')):null;
    const config=context?context.config:rootConfig,manifestTable=entityTableBatch_(config.workbook,[config.manifestSheet])[config.manifestSheet];
    const description=EntityTimeSchedule.source.describe(manifestTable,config.manifestDigest);
    if(!description.manifest.physical||description.manifest.trip!==trip)throw Error('Compact editor source is not prepared');
    return {id:config.workbook,book,trip,table:true,entity:true,structural,rootConfig,config,domains:Object.keys(description.manifest.physical.groups),policy:editorPublicFlightDetails_(properties,trip)};
  }
  const config=typeof tableConfig_==='function'?tableConfig_(trip):null;
  if(config){const book=SpreadsheetApp.openById(config.workbook),tab=book.getSheetByName('Plan');if(!tab)throw new Error('Plan tab missing');return {id:config.workbook,book,tab,trip,table:true,policy:editorPublicFlightDetails_(properties,trip,true)};}
  const registry = Sheets.Spreadsheets.Values.get(EDITOR_REGISTRY, "'Trip Registry'!A:G").values || [];
  if (JSON.stringify(registry[0]) !== JSON.stringify(['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'])) throw new Error('Registry headers changed');
  const entries = registry.slice(1).filter(row => row[0] === trip);
  if (entries.length !== 1 || !/^[A-Za-z0-9_-]{20,100}$/.test(entries[0][6])) throw new Error('Trip Registry mapping unavailable');
  const book = SpreadsheetApp.openById(entries[0][6]), tab = book.getSheetByName('Website Data');
  if (!tab) throw new Error('Website Data tab missing');
  return {id:entries[0][6],book,tab,trip,policy:editorPublicFlightDetails_(properties,trip)};
}
function editorAdapter_(book){return book.structural?{describe:source=>Object.assign({},EntityStructural.planner.describe(source,{now:Date.now(),publicFlightDetails:book.policy}),{mode:'flexible'})}:book.entity?EntityTimeSchedule.factory(Date.now(),{publicFlightDetails:book.policy}):book.table?TableSchedule.factory(Date.now(),{publicFlightDetails:book.policy}):ImmediateSchedule.factory(book.trip||'',book.policy);}
function editorRows_(book) {
  if(book.structural){const context=book.book.getSheetByName('Schedule History')?entityTableScheduleContext_(book.trip,book.rootConfig,JSON.parse(editorScheduleAccess_(book.trip).getProperty('EDITOR_EDITORS')||'[]')):null;return entityTableReadConfig_(book.trip,context?context.config:book.rootConfig,context);}
  if(book.entity)return EntityTimeSchedule.encode(entityTableRead_(book.trip));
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
  const immediate=editorImmediateEnabled_(properties,trip);
  if(book.table&&!immediate)throw new Error('Normalized scheduling requires separately verified immediate activation');
  if(immediate)editorImmediateGuard_(book);
  const page = HtmlService.createTemplateFromFile(immediate?'ImmediateEditor':'Editor');page.trip = trip;
  const parameters=e&&e.parameter||{};
  page.initialStop=typeof parameters.stop==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(parameters.stop)?parameters.stop:'';
  page.initialIntent=['time','skip','restore'].includes(parameters.intent)?parameters.intent:'time';
  page.initialLang=parameters.lang==='zh'?'zh':'en';
  return page.evaluate().setTitle('Emilie Travel · Adjust schedule');
}
// Authenticated HTTP adapter for the existing immediate coordinator. This does
// separately administered demo enrollment is bound to a private reviewed source.
// It never accepts arbitrary properties or exposes the review-request queue.
// Google USER_ACCESSING plus editorOwner_ determines identity on every request.
function editorHttpExact_(value,keys) {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join()!==keys.slice().sort().join())throw Error('invalid_request');
}
function editorHttpRequest_(e) {
  if(!e||!e.postData||typeof e.postData.contents!=='string'||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(e.postData.type||''))throw Error('invalid_request');
  const text=e.postData.contents;
  if(text.length<2||text.length>32768||Utilities.newBlob(text).getBytes().length>65536)throw Error('invalid_request');
  const value=JSON.parse(text);
  if(value.v!==1||!['getEditor','choices','apply','undo','configureDemo','prepareDemo','activateDemo','timeChoices','getDemoSnapshot','createTrip'].includes(value.action))throw Error('invalid_request');
  if(value.action==='getEditor'||value.action==='choices'){
    editorHttpExact_(value,['v','action','trip']);
    if(typeof value.trip!=='string'||!(/^[a-z][a-z0-9-]{0,79}$/).test(value.trip))throw Error('invalid_request');
  }else if(value.action==='createTrip'){
    editorHttpExact_(value,['v','action','request']);
    editorHttpExact_(value.request,['v','attempt','spec','newUsers']);
    if(value.request.v!==1||typeof value.request.attempt!=='string'||!(/^[A-Za-z0-9-]{16,80}$/).test(value.request.attempt)||!Array.isArray(value.request.newUsers)||value.request.newUsers.length>4)throw Error('invalid_request');
  }else if(value.action==='getDemoSnapshot'){
    editorHttpExact_(value,['v','action','request']);
    editorHttpExact_(value.request,['v','trip']);
    if(value.request.v!==1||value.request.trip!=='demo')throw Error('invalid_request');
  }else if(value.action==='timeChoices'){
    editorHttpExact_(value,['v','action','request']);
    editorHttpExact_(value.request,['v','trip','before','id','minutes']);
    const r=value.request;if(r.v!==1||typeof r.trip!=='string'||!(/^[a-z][a-z0-9-]{0,79}$/).test(r.trip)||typeof r.before!=='string'||!(/^[a-f0-9]{64}$/).test(r.before)||typeof r.id!=='string'||r.id.length<1||r.id.length>160||!Number.isSafeInteger(r.minutes)||r.minutes<1||r.minutes>1439)throw Error('invalid_request');
  }else if(['configureDemo','prepareDemo','activateDemo'].includes(value.action)){
    editorHttpExact_(value,['v','action','request']);
    editorHttpExact_(value.request,['v','trip','attempt']);
    if(value.request.v!==1||value.request.trip!=='demo'||typeof value.request.attempt!=='string'||!(/^[A-Za-z0-9-]{16,80}$/).test(value.request.attempt))throw Error('invalid_request');
  }else{
    editorHttpExact_(value,['v','action','request']);
    const request=value.request;editorHttpExact_(request,['v','trip','attempt','before','action']);
    if(request.v!==1||typeof request.trip!=='string'||!(/^[a-z][a-z0-9-]{0,79}$/).test(request.trip)||typeof request.attempt!=='string'||!(/^[A-Za-z0-9-]{16,80}$/).test(request.attempt)||typeof request.before!=='string'||!(/^[a-f0-9]{64}$/).test(request.before))throw Error('invalid_request');
    if(value.action==='undo'){
      editorHttpExact_(request.action,['kind','transaction']);
      if(request.action.kind!=='undo'||typeof request.action.transaction!=='string'||!(/^[A-Za-z0-9-]{16,80}$/).test(request.action.transaction))throw Error('invalid_request');
    }else{
      editorHttpExact_(request.action,['kind','operations']);
      if(request.action.kind!=='apply'||!Array.isArray(request.action.operations)||!request.action.operations.length||request.action.operations.length>100)throw Error('invalid_request');
      const ids=[];
      for(const operation of request.action.operations){
        const targeted=operation&&(operation.kind==='time'||operation.kind==='restore'&&['date','start','minutes'].some(key=>Object.prototype.hasOwnProperty.call(operation,key)));
        editorHttpExact_(operation,targeted?['id','kind','date','start','minutes']:['id','kind']);
        if(typeof operation.id!=='string'||operation.id.length<1||operation.id.length>160||ids.includes(operation.id)||!['time','skip','restore','unschedule'].includes(operation.kind))throw Error('invalid_request');
        ids.push(operation.id);
        if(targeted&&(typeof operation.date!=='string'||!(/^\d{4}-\d{2}-\d{2}$/).test(operation.date)||typeof operation.start!=='string'||!(/^(?:[01]\d|2[0-3]):[0-5]\d$/).test(operation.start)||!Number.isSafeInteger(operation.minutes)||operation.minutes<1||operation.minutes>1439))throw Error('invalid_request');
      }
    }
  }
  return value;
}
function editorHttpJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  // Authenticate before even parsing a caller-selected action or touching source.
  try{editorOwner_();}catch(_){return editorHttpJson_({v:1,ok:false,error:'unauthorized'});}
  let input;
  try{input=editorHttpRequest_(e);}catch(_){return editorHttpJson_({v:1,ok:false,error:'invalid_request'});}
  try{
    let result;
    if(input.action==='createTrip')result=createTrip(input.request);
    else if(input.action==='configureDemo')result=configureDemoEnrollment(input.request);
    else if(input.action==='prepareDemo')result=prepareDemoEnrollment(input.request);
    else if(input.action==='activateDemo')result=activateDemoEnrollment(input.request);
    else if(input.action==='getDemoSnapshot')result=getDemoSnapshot(input.request);
    else if(input.action==='timeChoices')result=getImmediateChoices(input.request);
    else if(input.action==='getEditor')result=getImmediateEditor(input.trip);
    else if(input.action==='choices'){
      const model=getImmediateEditor(input.trip);
      // Prepared windows are candidates, not approval of a move or route.
      result={sourceRevision:model.sourceRevision,mode:model.mode,fixed:model.fixed,stops:model.stops,plan:model.plan,...(model.evidenceMode?{evidenceMode:model.evidenceMode}:{}),...(Array.isArray(model.warnings)?{warnings:model.warnings}:{})};
    }else result=saveImmediateEditor(input.request);
    return editorHttpJson_({v:1,ok:true,result});
  }catch(error){
    // Narrow administrative diagnostics use fixed codes, never raw source text.
    if(input.action==='createTrip'){
      const message=String(error&&error.message||'');
      const known=['new_trip_not_configured','new_trip_administrator_required','new_trip_invalid_request','new_trip_invalid_user','new_trip_busy','new_trip_binding_changed','new_trip_attempt_conflict','new_trip_reservation_uncertain','new_trip_slug_reserved','new_trip_registry_invalid','new_trip_registry_conflict','new_trip_user_conflict','new_trip_template_invalid','new_trip_creation_uncertain','new_trip_workbook_changed','new_trip_workbook_unverified','new_trip_registry_changed','new_trip_registry_unverified','new_trip_legacy_attempt_unverified','new_trip_authority_config','new_trip_authority_invalid','new_trip_authority_limit','new_trip_authority_unavailable','new_trip_authority_stale','new_trip_authority_conflict','new_trip_authority_inactive','new_trip_authority_denied'];
      const code=known.includes(message)?message:/Specified permissions are not sufficient|Authorization is required|Required permissions:|does not have permission to perform/i.test(message)?'google_authorization_required':'operation_failed';
      return editorHttpJson_({v:1,ok:false,error:code,retrySameRequest:true});
    }
    if(['configureDemo','prepareDemo','activateDemo'].includes(input.action)){
      const message=String(error&&error.message||'');
      const known=['enrollment_not_configured','enrollment_administrator_required','enrollment_configuration_conflict','enrollment_policy_changed','enrollment_binding_changed','enrollment_source_changed','enrollment_source_not_ready','enrollment_existing_history_or_protection','enrollment_receipt_conflict','enrollment_history_changed','enrollment_protection_changed','activation_other_trip_enabled','activation_not_prepared','activation_receipt_conflict','activation_incomplete','activation_readiness_changed'];
      const code=known.includes(message)?message:/Specified permissions are not sufficient|Authorization is required|Required permissions:|does not have permission to perform/i.test(message)?'google_authorization_required':'operation_failed';
      return editorHttpJson_({v:1,ok:false,error:code,retrySameRequest:true});
    }
    // Never export raw Google/source errors, email addresses, stack traces or
    // tokens. A failed write response can follow a commit: keep the exact ID.
    return editorHttpJson_({v:1,ok:false,error:'operation_failed',retrySameRequest:input.action==='apply'||input.action==='undo'});
  }
}
function getEditor(trip) {
  const book = editorBook_(trip);if(book.entity)throw Error('Compact sources use the separately activated immediate editor');
  const model = ItineraryEditor.model(editorRows_(book),trip,book.policy);
  model.pending = editorRequests_(book).rows.filter(row=>row[1] === trip && row[5] === 'pending_review').map(row=>({id:row[0],createdAt:row[4]}));
  return model;
}
function saveEditor(request) {
  editorOwner_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another save is in progress. Try again.');
  try {
    const book = editorBook_(request && request.trip);if(book.entity)throw Error('Compact sources use the separately activated immediate editor');
    const rows = editorRows_(book);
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
function editorProtectedTabs_(book){
 if(book.entity)return [...book.domains.map(name=>book.config.tablePrefix+name),book.config.manifestSheet,EDITOR_HISTORY_TAB];
 return book.table?['Plan','Days','Availability','Travel links','Schedule days','Schedule policy','Schedule followers',...(book.book.getSheetByName('Meal exceptions')?['Meal exceptions']:[]),EDITOR_HISTORY_TAB]:['Website Data',EDITOR_HISTORY_TAB];
}
function editorImmediateEnabled_(props,trip) {
  if(props.getProperty('EDITOR_IMMEDIATE_ENABLED')!=='true')return false;
  let scope;try{scope=editorStructuralScope_(props);}catch(_){return false;}
  if(scope?.trips.includes(trip))return scope.enabled[trip]===true;
  const raw=props.getProperty('EDITOR_IMMEDIATE_TRIPS');
  // Preserve existing reviewed installations until they adopt per-trip gates.
  if(raw===null||raw===undefined||raw==='')return true;
  let enabled;try{enabled=JSON.parse(raw);}catch(_){return false;}
  return !!enabled&&typeof enabled==='object'&&!Array.isArray(enabled)&&Object.keys(enabled).every(key=>/^[a-z][a-z0-9-]{0,79}$/.test(key))&&Object.values(enabled).every(value=>typeof value==='boolean')&&enabled[trip]===true;
}
function editorBookingParseMode_(raw) {
  if(raw===null||raw===undefined||raw===''||raw==='sheets')return {v:1,trips:{},legacy:'sheets'};
  if(raw==='d1')return {v:1,trips:{},legacy:'d1'};
  let value=raw;
  if(typeof raw==='string'){try{value=JSON.parse(raw);}catch(_){throw Error('table_booking_config');}}
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||!Object.prototype.hasOwnProperty.call(value,'v')||!Object.prototype.hasOwnProperty.call(value,'trips')||value.v!==1)throw Error('table_booking_config');
  const trips=value.trips;
  if(!trips||typeof trips!=='object'||Array.isArray(trips))throw Error('table_booking_config');
  const selected={};
  for(const trip of Object.keys(trips)){
    if(!['japan','china','penang7'].includes(trip)||!['sheets','d1','native'].includes(trips[trip]))throw Error('table_booking_config');
    if(trip==='china'&&trips[trip]==='d1')throw Error('table_booking_config');
    selected[trip]=trips[trip];
  }
  return {v:1,trips:selected,legacy:null};
}
function editorBookingResolveMode_(raw,trip) {
  const config=editorBookingParseMode_(raw);
  if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw Error('table_booking_invalid');
  // A legacy global opt-in must never route native China through typed archives.
  if(config.legacy==='d1'){
    if(trip==='china')throw Error('table_booking_config');
    return 'd1';
  }
  if(config.legacy===null&&!['japan','china','penang7'].includes(trip))throw Error('table_booking_invalid');
  return Object.prototype.hasOwnProperty.call(config.trips,trip)?config.trips[trip]:'sheets';
}
function editorImmediateGuard_(book) {
  const props=editorScheduleAccess_(book.trip);
  const bookingMode=editorBookingResolveMode_(props.getProperty('TABLE_BOOKING_AUTHORITY'),book.trip);
  if(bookingMode!=='sheets')throw Error('Booking authority scheduling requires reviewed dependency and Undo support; activation is pending');
  if(!editorImmediateEnabled_(props,book.trip)||props.getProperty('EDITOR_GRID_POLICY')!=='coordinator-only')throw new Error('Immediate scheduling is not activated; source coordination is required');
  if(book.trip==='demo'&&props.getProperty('EDITOR_IMMEDIATE_TRIPS')){
    if(typeof demoEnrollmentActivationGuard_!=='function')throw Error('Reviewed demo activation is required');
    demoEnrollmentActivationGuard_();
  }
  if(book.structural){
    // Repeat the complete guard at every existing transaction boundary, using
    // one metadata request instead of fetching each tab's native protections.
    if(typeof entityTableScheduleGuard_!=='function')throw new Error('Structural protection guard is unavailable');
    const allowed=JSON.parse(props.getProperty('EDITOR_EDITORS')||JSON.stringify([props.getProperty('EDITOR_OWNER')]));
    entityTableScheduleGuard_(book.id,editorProtectedTabs_(book),allowed);
    return;
  }
  for(const name of editorProtectedTabs_(book)){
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
    let record;try{const parsed=JSON.parse(row[5]);record=parsed.v===2&&typeof EntityStructural!=='undefined'?EntityStructural.transactions.validRecord(parsed):ImmediateSchedule.validRecord(parsed);}catch(_){throw new Error('Schedule history integrity failed');}
    if(row[0]!==record.id||row[1]!==record.trip||row[2]!==record.requestHash||row[3]!==record.createdAt||row[4]!==record.state)throw new Error('Schedule history columns disagree');
    return {record,index:index+1};
  });
}
function editorCell_(row,column){let name='';for(let n=column+1;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name+(row+1);}
function editorWriteCells_(book,writes){
 if(!book.entity)return writes.map(write=>Object.assign({},write,{sheet:book.table?'Plan':'Website Data'}));
 const rows=editorRows_(book),names=book.domains.map(name=>book.config.tablePrefix+name),loaded=entityTableBatch_(book.id,names),physical=Object.fromEntries(book.domains.map((name,i)=>[name,loaded[names[i]]]));
 return EntityTimeSchedule.locate(rows,physical,writes).map(cell=>Object.assign({},cell,{sheet:book.config.tablePrefix+cell.sheet}));
}
function editorLiteralCells_(book,cells){
 const ranges=cells.map(cell=>"'"+cell.sheet.replace(/'/g,"''")+"'!"+editorCell_(cell.row,cell.column));
 const result=Sheets.Spreadsheets.Values.batchGet(book.id,{ranges,valueRenderOption:'FORMULA'});
 if(!result.valueRanges||result.valueRanges.length!==cells.length)throw Error('Formula check unavailable');
 for(const range of result.valueRanges){const value=range.values&&range.values[0]&&range.values[0][0];if(typeof value==='string'&&value.startsWith('='))throw Error('Scheduling cannot overwrite a formula');}
}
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
    assertLiteral:writes=>editorLiteralCells_(book,editorWriteCells_(book,writes)),
    commit:record=>{
      const cells=editorWriteCells_(book,record.writes);editorLiteralCells_(book,cells);
      const requests=cells.map(write=>({updateCells:{range:{sheetId:book.book.getSheetByName(write.sheet).getSheetId(),startRowIndex:write.row,endRowIndex:write.row+1,startColumnIndex:write.column,endColumnIndex:write.column+1},rows:[{values:[{userEnteredValue:typeof write.value==='number'?{numberValue:write.value}:typeof write.value==='boolean'?{boolValue:write.value}:{stringValue:write.value}}]}],fields:'userEnteredValue'}}));
      requests.push(historyRequest(record,'committed'));
      Sheets.Spreadsheets.batchUpdate({requests},book.id);
    }
  };
}
function getImmediateEditor(trip) {
  const book=editorBook_(trip);editorImmediateGuard_(book);
  const rows=editorRows_(book),adapter=editorAdapter_(book);
  const result=adapter.describe(rows);
  result.actorKey=editorActor_(trip);
  if(editorFamily_())result.actorType='family-link';
  const historyRows=book.entity&&!book.structural?editorRows_(book):null;
  result.history=editorHistory_(book).filter(item=>item.record.trip===trip&&item.record.state==='committed'&&(book.structural?item.record.v===2:item.record.v===1)).map(item=>({id:item.record.id,createdAt:item.record.createdAt,undoOf:item.record.undoOf,cells:book.structural?item.record.guards.map(guard=>guard.table):book.entity?EntityTimeSchedule.labels(historyRows,item.record.writes):item.record.writes.map(write=>editorCell_(write.row,write.column))}));
  return result;
}
function saveImmediateEditor(request) {
  editorScheduleAccess_(request&&request.trip);const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('Another scheduling save is in progress. Retry the same request.');
  try{
    const book=editorBook_(request&&request.trip),storage=book.structural?editorStructuralStorage_(book):editorStorage_(book);
    const actor=editorActor_(request.trip);
    return book.structural?EntityStructural.transactions.run(storage,request,actor,{now:Date.now(),publicFlightDetails:book.policy}):ImmediateSchedule.run(storage,editorAdapter_(book),request,actor);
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
    for(const sheet of editorProtectedTabs_(book).map(name=>book.book.getSheetByName(name))){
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
  editorScheduleAccess_(request&&request.trip);const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('Another save is in progress. Retry cancellation.');
  try{
    const book=editorBook_(request&&request.trip);
    const actor=editorActor_(request.trip);
    return book.structural?EntityStructural.transactions.cancel(editorStructuralStorage_(book),request,actor,{now:Date.now(),publicFlightDetails:book.policy}):ImmediateSchedule.cancel(editorStorage_(book),request,actor);
  }finally{lock.releaseLock();}
}

// Resolves current physical markers and complete formulas for every resized
// section; the source/layout and committed history marker share ONE Google batch.
function editorStructuralStorage_(book){
 const storage=editorStorage_(book);
 storage.commit=(record,candidate,planning)=>{
  const before=editorRows_(book),names=book.domains.map(name=>book.config.tablePrefix+name),loaded=entityTableBatch_(book.id,[...names,book.config.manifestSheet]);
  const physical=Object.fromEntries(book.domains.map((name,index)=>[name,loaded[names[index]]])),description=EntityStructural.source.describe(before.manifestTable,before.manifestDigest);
  const changed=EntityStructural.source.compactGroups(description.manifest,record.guards.map(guard=>guard.table)).map(name=>book.config.tablePrefix+name),touched=[...changed,book.config.manifestSheet];
  const formulaReply=Sheets.Spreadsheets.Values.batchGet(book.id,{ranges:touched.map(name=>"'"+name.replace(/'/g,"''")+"'"),valueRenderOption:'FORMULA'});
  if(formulaReply.valueRanges?.length!==touched.length)throw Error('Complete structural formula reads unavailable');
  const formulas=Object.fromEntries(touched.map((name,index)=>[name,formulaReply.valueRanges[index].values||[]])),metadata=Object.fromEntries([...names,book.config.manifestSheet].map(name=>{
   const sheet=book.book.getSheetByName(name);if(!sheet)throw Error('Structural source sheet disappeared');return [name,{id:sheet.getSheetId(),rows:sheet.getMaxRows(),columns:sheet.getMaxColumns()}];
  }));
  const entries=editorHistory_(book).filter(item=>item.record.id===record.id);if(entries.length!==1)throw Error('Prepared structural history changed');
  const stored=entries[0].record,history={sheetId:book.book.getSheetByName(EDITOR_HISTORY_TAB).getSheetId(),row:entries[0].index,record:stored,current:[stored.id,stored.trip,stored.requestHash,stored.createdAt,stored.state,JSON.stringify(stored)]};
  const batch=EntityStructural.writer.plan(before,planning,candidate,{physical,layout:loaded[book.config.manifestSheet],formulas,metadata,history,manifestSheet:book.config.manifestSheet,prefix:book.config.tablePrefix},{now:Date.now(),publicFlightDetails:book.policy});
  editorImmediateGuard_(book);
  if(EntityStructural.source.read(editorRows_(book),{publicFlightDetails:book.policy}).sourceRevision!==record.transition.beforeSourceRevision)throw Error('Structural source changed immediately before commit');
  Sheets.Spreadsheets.batchUpdate({requests:batch.requests},book.id);
 };
 return storage;
}
