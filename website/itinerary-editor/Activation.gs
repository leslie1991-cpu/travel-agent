// Explicit administrator activation for the independently reviewed demo only.
// Enrollment remains preparation; real trips cannot be enabled through this API.
function demoActivationBinding_(props,config){
 const mapping=tableConfig_('demo'),allowed=JSON.parse(props.getProperty('EDITOR_EDITORS')||JSON.stringify([props.getProperty('EDITOR_OWNER')])),trips=JSON.parse(props.getProperty('EDITOR_TRIPS')||'[]');
 if(!mapping||mapping.registry!==config.registry||mapping.workbook!==config.workbook||!Array.isArray(allowed)||JSON.stringify(allowed.slice().sort())!==JSON.stringify(config.editors.slice().sort())||!Array.isArray(trips)||!trips.includes('demo')||new Set(trips).size!==trips.length||trips.some(value=>typeof value!=='string')||props.getProperty('EDITOR_GRID_POLICY')!=='coordinator-only'||props.getProperty('EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS')!==String(config.publicFlightDetails))throw Error('activation_binding_changed');
 return ImmediateSchedule.digest({config,mapping,allowed,trips,grid:props.getProperty('EDITOR_GRID_POLICY'),policy:props.getProperty('EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS')});
}
function demoActivationMap_(raw){
 const value=JSON.parse(raw||'{}');
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!/^[a-z][a-z0-9-]{0,79}$/.test(key))||Object.values(value).some(item=>typeof item!=='boolean')||Object.keys(value).some(key=>key!=='demo'&&value[key]===true))throw Error('activation_other_trip_enabled');
 return value;
}
function demoActivationReceipt_(props,config){
 const receipt=JSON.parse(props.getProperty('EDITOR_DEMO_ACTIVATION_RECEIPT')||'null');
 if(!receipt)throw Error('activation_not_configured');
 enrollmentExact_(receipt,['v','attempt','configuration','preparationBinding','priorMaster','priorTrips','enabledTrips','state']);
 if(receipt.v!==1||typeof receipt.attempt!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(receipt.attempt)||!['pending','committed'].includes(receipt.state)||!(/^[a-f0-9]{64}$/).test(receipt.preparationBinding)||receipt.configuration!==demoActivationBinding_(props,config)||![null,'true','false'].includes(receipt.priorMaster)||!(receipt.priorTrips===null||typeof receipt.priorTrips==='string')||typeof receipt.enabledTrips!=='string')throw Error('activation_receipt_conflict');
 const before=demoActivationMap_(receipt.priorTrips),after=demoActivationMap_(receipt.enabledTrips);
 if(before.demo===true||JSON.stringify(Object.assign({},before,{demo:true}))!==receipt.enabledTrips||after.demo!==true)throw Error('activation_receipt_conflict');
 const prep=JSON.parse(props.getProperty('EDITOR_DEMO_ENROLLMENT_RECEIPT')||'null');
 if(!prep||prep.v!==1||prep.state!=='prepared'||prep.attempt!==receipt.attempt||prep.binding!==receipt.preparationBinding||prep.sourceRevision!==config.sourceRevision)throw Error('activation_receipt_conflict');
 return receipt;
}
// Called by the normal demo immediate guard. Other authorized editors can use
// the activated demo; only activation itself requires administrator identity.
// A pending receipt or split property update never grants write authority.
function demoEnrollmentActivationGuard_(){
 const props=editorOwner_(),config=enrollmentConfig_(),receipt=demoActivationReceipt_(props,config);
 if(receipt.state!=='committed'||props.getProperty('EDITOR_IMMEDIATE_ENABLED')!=='true'||props.getProperty('EDITOR_IMMEDIATE_TRIPS')!==receipt.enabledTrips)throw Error('activation_incomplete');
 return receipt;
}
// Best-effort history presentation runs only after strict admin activation,
// guard and journal checks. An acknowledged format batch marks styling applied;
// cosmetic failures stay pending and never block otherwise valid activation.
function demoActivationHistoryStyle_(props,book){
 try{
  const tab=book.book.getSheetByName(EDITOR_HISTORY_TAB);
  if(!tab||book.trip!=='demo')return 'pending';
  const sheetId=tab.getSheetId(),key='EDITOR_DEMO_HISTORY_STYLE_V1';
  const marker=JSON.stringify({v:1,workbook:book.id,sheetId});
  if(props.getProperty(key)===marker)return 'applied';
  Sheets.Spreadsheets.batchUpdate({requests:[
   {repeatCell:{range:{sheetId,startColumnIndex:0,endColumnIndex:6},cell:{userEnteredFormat:{textFormat:{fontFamily:'Arial',fontSize:10,bold:false},wrapStrategy:'CLIP'}},fields:'userEnteredFormat.textFormat,userEnteredFormat.wrapStrategy'}},
   {repeatCell:{range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:6},cell:{userEnteredFormat:{backgroundColor:{red:0.23,green:0.34,blue:0.25},textFormat:{fontFamily:'Arial',fontSize:10,bold:true,foregroundColor:{red:1,green:1,blue:1}},verticalAlignment:'MIDDLE',wrapStrategy:'CLIP'}},fields:'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat,userEnteredFormat.verticalAlignment,userEnteredFormat.wrapStrategy'}},
   {updateSheetProperties:{properties:{sheetId,gridProperties:{frozenRowCount:1,frozenColumnCount:0}},fields:'gridProperties.frozenRowCount,gridProperties.frozenColumnCount'}}
  ]},book.id);
  props.setProperty(key,marker);return 'applied';
 }catch(_){return 'pending';}
}
function activateDemoEnrollment(request){
 const auth=enrollmentAdmin_(),props=auth.props,config=auth.config;
 enrollmentExact_(request,['v','trip','attempt']);
 if(request.v!==1||request.trip!=='demo'||typeof request.attempt!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(request.attempt))throw Error('activation_invalid');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('activation_busy');
 try{
  enrollmentAdmin_();const configuration=demoActivationBinding_(props,config),key='EDITOR_DEMO_ACTIVATION_RECEIPT';
  let receipt;
  if(props.getProperty(key)){
   receipt=demoActivationReceipt_(props,config);
   if(receipt.attempt!==request.attempt)throw Error('activation_receipt_conflict');
   const master=props.getProperty('EDITOR_IMMEDIATE_ENABLED'),trips=props.getProperty('EDITOR_IMMEDIATE_TRIPS');
   if(![receipt.priorMaster,'true'].includes(master)||![receipt.priorTrips,receipt.enabledTrips].includes(trips))throw Error('activation_properties_changed');
   if(receipt.state==='committed'&&master==='true'&&trips===receipt.enabledTrips){
    demoEnrollmentActivationGuard_();const book=editorBook_('demo');editorImmediateGuard_(book);editorHistory_(book);const historyStyle=demoActivationHistoryStyle_(props,book);
    return {v:1,trip:'demo',status:'already_active',attempt:receipt.attempt,immediateEnabled:true,historyStyle};
   }
   // An uncertain pending attempt is finalized only after verifying the same
   // source, untouched headers and exact setup protections again. Normalize
   // only this demo's switches back to their recorded preparation values while
   // the pending receipt keeps the public guard closed.
   props.setProperty(key,JSON.stringify(Object.assign({},receipt,{state:'pending'})));
   if(receipt.priorMaster===null)props.deleteProperty('EDITOR_IMMEDIATE_ENABLED');else props.setProperty('EDITOR_IMMEDIATE_ENABLED',receipt.priorMaster);
   if(receipt.priorTrips===null)props.deleteProperty('EDITOR_IMMEDIATE_TRIPS');else props.setProperty('EDITOR_IMMEDIATE_TRIPS',receipt.priorTrips);
  }else{
   const before=demoActivationMap_(props.getProperty('EDITOR_IMMEDIATE_TRIPS'));
   if(before.demo===true)throw Error('activation_unreceipted_state');
   const master=props.getProperty('EDITOR_IMMEDIATE_ENABLED');if(![null,'true','false'].includes(master))throw Error('activation_properties_changed');
   const prep=JSON.parse(props.getProperty('EDITOR_DEMO_ENROLLMENT_RECEIPT')||'null');
   if(!prep||prep.attempt!==request.attempt||prep.state!=='prepared')throw Error('activation_not_prepared');
   receipt={v:1,attempt:request.attempt,configuration,preparationBinding:prep.binding,priorMaster:master,priorTrips:props.getProperty('EDITOR_IMMEDIATE_TRIPS'),enabledTrips:JSON.stringify(Object.assign({},before,{demo:true})),state:'pending'};
  }
  const first=demoEnrollmentReadiness_(),second=demoEnrollmentReadiness_();
  if(first.attempt!==request.attempt||second.attempt!==request.attempt||JSON.stringify(first)!==JSON.stringify(second)||demoActivationBinding_(props,config)!==configuration)throw Error('activation_readiness_changed');
  props.setProperty(key,JSON.stringify(receipt));
  const committed=Object.assign({},receipt,{state:'committed'});
  props.setProperties({EDITOR_IMMEDIATE_ENABLED:'true',EDITOR_IMMEDIATE_TRIPS:receipt.enabledTrips,EDITOR_DEMO_ACTIVATION_RECEIPT:JSON.stringify(committed)});
  demoEnrollmentActivationGuard_();const book=editorBook_('demo');editorImmediateGuard_(book);editorHistory_(book);const historyStyle=demoActivationHistoryStyle_(props,book);
  return {v:1,trip:'demo',status:'active',attempt:receipt.attempt,immediateEnabled:true,historyStyle};
 }finally{lock.releaseLock();}
}
