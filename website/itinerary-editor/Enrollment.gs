// Isolated existing-demo setup. Trusted config is generated privately after
// independent review; no browser identity, workbook or digest grants authority.
function enrollmentExact_(value,keys){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join()!==keys.slice().sort().join())throw Error('enrollment_invalid');
}
function enrollmentConfig_(){
 if(typeof editorEnrollmentConfig_!=='function')throw Error('enrollment_not_configured');
 const config=editorEnrollmentConfig_();
 enrollmentExact_(config,['v','administrator','editors','trip','workbook','registry','sourceRevision','publicFlightDetails','reviewId']);
 const email=value=>typeof value==='string'&&value===value.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
 if(config.v!==1||config.trip!=='demo'||!email(config.administrator)||!Array.isArray(config.editors)||config.editors.length<1||config.editors.length>2||config.editors.some(value=>!email(value))||new Set(config.editors).size!==config.editors.length||!config.editors.includes(config.administrator)||![config.workbook,config.registry].every(value=>typeof value==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value))||!/^[a-f0-9]{64}$/.test(config.sourceRevision)||typeof config.publicFlightDetails!=='boolean'||typeof config.reviewId!=='string'||!/^[A-Za-z0-9-]{16,100}$/.test(config.reviewId))throw Error('enrollment_not_configured');
 return config;
}
function enrollmentAdmin_(){
 const props=editorOwner_(),config=enrollmentConfig_();
 const active=(Session.getActiveUser().getEmail()||'').trim().toLowerCase(),effective=(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
 if(active!==config.administrator||effective!==config.administrator)throw Error('enrollment_administrator_required');
 return {props,config};
}
function enrollmentBinding_(props,config){
 const enabled=JSON.parse(props.getProperty('EDITOR_IMMEDIATE_TRIPS')||'{}');
 if(!enabled||typeof enabled!=='object'||Array.isArray(enabled)||Object.values(enabled).some(value=>typeof value!=='boolean')||enabled.demo===true||props.getProperty('EDITOR_GRID_POLICY')!=='coordinator-only')throw Error('enrollment_policy_changed');
 const mapping=tableConfig_('demo');
 if(!mapping||mapping.workbook!==config.workbook||mapping.registry!==config.registry)throw Error('enrollment_binding_changed');
 const allowed=JSON.parse(props.getProperty('EDITOR_EDITORS')||JSON.stringify([props.getProperty('EDITOR_OWNER')]));
 if(JSON.stringify(allowed.slice().sort())!==JSON.stringify(config.editors.slice().sort())||(props.getProperty('EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS')==='true')!==config.publicFlightDetails)throw Error('enrollment_policy_changed');
 return ImmediateSchedule.digest({mapping,config,allowed,grid:props.getProperty('EDITOR_GRID_POLICY'),immediate:props.getProperty('EDITOR_IMMEDIATE_ENABLED'),trips:enabled});
}
function enrollmentSource_(config){
 const rows=TableSchedule.encode(tableRead_('demo'));
 if(ImmediateSchedule.digest(rows)!==config.sourceRevision)throw Error('enrollment_source_changed');
 const model=TableSchedule.factory(Date.now(),{publicFlightDetails:config.publicFlightDetails}).describe(rows);
 if(model.sourceRevision!==config.sourceRevision||model.mode!=='flexible')throw Error('enrollment_source_not_ready');
 return rows;
}
function enrollmentMetadata_(workbook){
 const reply=Sheets.Spreadsheets.get(workbook,{fields:'sheets(properties(sheetId,title),protectedRanges(protectedRangeId,range,description,warningOnly,editors,unprotectedRanges))'});
 if(!reply||!Array.isArray(reply.sheets))throw Error('enrollment_metadata_unavailable');
 const names=reply.sheets.map(sheet=>sheet.properties.title),ids=reply.sheets.map(sheet=>sheet.properties.sheetId);
 if(new Set(names).size!==names.length||new Set(ids).size!==ids.length)throw Error('enrollment_metadata_invalid');
 return reply.sheets;
}
function enrollmentNames_(sheets){
 const names=['Plan','Days','Availability','Travel links','Schedule days','Schedule policy','Schedule followers'];
 if(sheets.some(sheet=>sheet.properties.title==='Meal exceptions'))names.push('Meal exceptions');
 for(const name of names)if(!sheets.some(sheet=>sheet.properties.title===name))throw Error('enrollment_source_tab_missing');
 return names;
}
function enrollmentArtifacts_(sheets,receipt,config){
 enrollmentExact_(receipt,['v','attempt','binding','sourceRevision','historyId','targets','state']);
 const expected=enrollmentNames_(sheets).concat([EDITOR_HISTORY_TAB]);
 if(receipt.v!==1||!Number.isSafeInteger(receipt.historyId)||receipt.historyId<0||typeof receipt.attempt!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(receipt.attempt)||!Array.isArray(receipt.targets)||JSON.stringify(receipt.targets.map(item=>item.name))!==JSON.stringify(expected)||receipt.targets.some(item=>{enrollmentExact_(item,['name','sheetId','protectionId']);return !Number.isSafeInteger(item.sheetId)||item.sheetId<0||!Number.isSafeInteger(item.protectionId)||item.protectionId<1;})||receipt.targets[receipt.targets.length-1].sheetId!==receipt.historyId)throw Error('enrollment_receipt_conflict');
 const allIds=sheets.flatMap(sheet=>(sheet.protectedRanges||[]).map(range=>range.protectedRangeId));
 if(new Set(allIds).size!==allIds.length)throw Error('enrollment_protection_collision');
 const history=sheets.find(sheet=>sheet.properties.title===EDITOR_HISTORY_TAB);
 if(!history||history.properties.sheetId!==receipt.historyId)throw Error('enrollment_history_changed');
 const values=Sheets.Spreadsheets.Values.get(config.workbook,"'"+EDITOR_HISTORY_TAB+"'!A:Z",{valueRenderOption:'FORMULA'}).values||[];
 if(values.length!==1||JSON.stringify(values[0])!==JSON.stringify(EDITOR_HISTORY_HEADERS))throw Error('enrollment_history_changed');
 for(const item of receipt.targets){
  const sheet=sheets.find(value=>value.properties.title===item.name);
  if(!sheet||sheet.properties.sheetId!==item.sheetId)throw Error('enrollment_source_tab_changed');
  const ranges=sheet.protectedRanges||[];
  if(ranges.length!==1)throw Error('enrollment_protection_changed');
  const range=ranges[0],editors=range.editors||{};
  if(range.protectedRangeId!==item.protectionId||range.description!=='Emilie Travel coordinated scheduling'||range.warningOnly===true||(!range.range||Object.keys(range.range).length!==1||range.range.sheetId!==item.sheetId)||(range.unprotectedRanges||[]).length||editors.domainUsersCanEdit===true||(editors.groups||[]).length||JSON.stringify((editors.users||[]).slice().sort())!==JSON.stringify(config.editors.slice().sort()))throw Error('enrollment_protection_changed');
 }
}
function prepareDemoEnrollment(request){
 // Authenticate before inspecting caller fields or reading any source.
 const auth=enrollmentAdmin_(),props=auth.props,config=auth.config;
 enrollmentExact_(request,['v','trip','attempt']);
 if(request.v!==1||request.trip!=='demo'||typeof request.attempt!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(request.attempt))throw Error('enrollment_invalid');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('enrollment_busy');
 try{
  enrollmentAdmin_();const binding=enrollmentBinding_(props,config),first=enrollmentSource_(config);
  let sheets=enrollmentMetadata_(config.workbook),names=enrollmentNames_(sheets);
  const key='EDITOR_DEMO_ENROLLMENT_RECEIPT',stored=props.getProperty(key);
  let receipt=stored?JSON.parse(stored):null;
  if(receipt){
   enrollmentExact_(receipt,['v','attempt','binding','sourceRevision','historyId','targets','state']);
   if(!Array.isArray(receipt.targets)||JSON.stringify(receipt.targets.map(item=>item.name))!==JSON.stringify(names.concat([EDITOR_HISTORY_TAB]))||receipt.targets.some(item=>{enrollmentExact_(item,['name','sheetId','protectionId']);return !Number.isSafeInteger(item.sheetId)||item.sheetId<0||!Number.isSafeInteger(item.protectionId)||item.protectionId<1;})||new Set(receipt.targets.map(item=>item.protectionId)).size!==receipt.targets.length||!Number.isSafeInteger(receipt.historyId)||receipt.targets[receipt.targets.length-1].sheetId!==receipt.historyId)throw Error('enrollment_receipt_conflict');
   if(receipt.v!==1||receipt.attempt!==request.attempt||receipt.binding!==binding||receipt.sourceRevision!==config.sourceRevision||!['prepared','pending'].includes(receipt.state))throw Error('enrollment_receipt_conflict');
  }else{
   if(sheets.some(sheet=>sheet.properties.title===EDITOR_HISTORY_TAB)||sheets.some(sheet=>names.includes(sheet.properties.title)&&(sheet.protectedRanges||[]).length))throw Error('enrollment_existing_history_or_protection');
   const occupied=new Set(sheets.flatMap(sheet=>[sheet.properties.sheetId,...(sheet.protectedRanges||[]).map(range=>range.protectedRangeId)]));
   const seed=parseInt(ImmediateSchedule.digest({binding,attempt:request.attempt}).slice(0,7),16)+100000;
   const ids=Array.from({length:names.length+2},(_,index)=>seed+index);
   if(ids.some(id=>occupied.has(id)))throw Error('enrollment_identifier_collision');
   receipt={v:1,attempt:request.attempt,binding,sourceRevision:config.sourceRevision,historyId:ids[0],targets:names.map((name,index)=>({name,sheetId:sheets.find(sheet=>sheet.properties.title===name).properties.sheetId,protectionId:ids[index+1]})).concat([{name:EDITOR_HISTORY_TAB,sheetId:ids[0],protectionId:ids[ids.length-1]}]),state:'pending'};
  }
  if(JSON.stringify(enrollmentSource_(config))!==JSON.stringify(first)||enrollmentBinding_(props,config)!==binding)throw Error('enrollment_source_changed');
  sheets=enrollmentMetadata_(config.workbook);
  const history=sheets.find(sheet=>sheet.properties.title===EDITOR_HISTORY_TAB);
  if(history){
   enrollmentArtifacts_(sheets,receipt,config);
   receipt.state='prepared';props.setProperty(key,JSON.stringify(receipt));
   return {v:1,trip:'demo',status:'already_prepared',attempt:receipt.attempt,sourceRevision:receipt.sourceRevision,immediateEnabled:false};
  }
  if(receipt.state==='prepared'||sheets.some(sheet=>names.includes(sheet.properties.title)&&(sheet.protectedRanges||[]).length))throw Error('enrollment_artifacts_changed');
  for(const item of receipt.targets.filter(item=>item.name!==EDITOR_HISTORY_TAB))if(!sheets.some(sheet=>sheet.properties.title===item.name&&sheet.properties.sheetId===item.sheetId))throw Error('enrollment_source_tab_changed');
  const requests=[{addSheet:{properties:{sheetId:receipt.historyId,title:EDITOR_HISTORY_TAB,gridProperties:{rowCount:2001,columnCount:6}}}},{updateCells:{start:{sheetId:receipt.historyId,rowIndex:0,columnIndex:0},rows:[{values:EDITOR_HISTORY_HEADERS.map(value=>({userEnteredValue:{stringValue:value}}))}],fields:'userEnteredValue'}}];
  for(const target of receipt.targets)requests.push({addProtectedRange:{protectedRange:{protectedRangeId:target.protectionId,range:{sheetId:target.sheetId},description:'Emilie Travel coordinated scheduling',warningOnly:false,editors:{users:config.editors.slice(),domainUsersCanEdit:false}}}});
  // Persist the exact intent before the atomic Google batch. A response timeout
  // retries this same identity and verifies existing artifacts; never reset.
  props.setProperty(key,JSON.stringify(receipt));
  Sheets.Spreadsheets.batchUpdate({requests},config.workbook);
  enrollmentArtifacts_(enrollmentMetadata_(config.workbook),receipt,config);
  if(JSON.stringify(enrollmentSource_(config))!==JSON.stringify(first)||enrollmentBinding_(props,config)!==binding)throw Error('enrollment_source_changed_after_setup');
  receipt.state='prepared';props.setProperty(key,JSON.stringify(receipt));
  return {v:1,trip:'demo',status:'prepared',attempt:receipt.attempt,sourceRevision:receipt.sourceRevision,immediateEnabled:false};
 }finally{lock.releaseLock();}
}

// Readiness only; does not enable either the master switch or any trip. The
// activator must hold the same lock and recheck this exact result before its
// separately reviewed per-trip property change. Never use the result as caller
// approval or run a second unlocked mutation after returning it to a browser.
function demoEnrollmentReadiness_(){
 if(!LockService.getScriptLock().hasLock())throw Error('enrollment_lock_required');
 const auth=enrollmentAdmin_(),props=auth.props,config=auth.config;
 const receipt=JSON.parse(props.getProperty('EDITOR_DEMO_ENROLLMENT_RECEIPT')||'null');
 if(!receipt||receipt.state!=='prepared')throw Error('enrollment_not_prepared');
 const binding=enrollmentBinding_(props,config);
 if(receipt.binding!==binding||receipt.sourceRevision!==config.sourceRevision)throw Error('enrollment_receipt_conflict');
 const first=enrollmentSource_(config);
 enrollmentArtifacts_(enrollmentMetadata_(config.workbook),receipt,config);
 if(JSON.stringify(enrollmentSource_(config))!==JSON.stringify(first)||enrollmentBinding_(props,config)!==binding)throw Error('enrollment_source_changed');
 return {v:1,trip:'demo',attempt:receipt.attempt,sourceRevision:config.sourceRevision,reviewId:config.reviewId,ready:true,immediateEnabled:false};
}

// One-time private configuration only. Never accepts arbitrary property values,
// changes real-trip mappings, enables a trip, or mutates a source workbook.
function configureDemoEnrollment(request){
 const auth=enrollmentAdmin_(),props=auth.props,config=auth.config;
 enrollmentExact_(request,['v','trip','attempt']);
 if(request.v!==1||request.trip!=='demo'||typeof request.attempt!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(request.attempt))throw Error('enrollment_invalid');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('enrollment_busy');
 const changed=[];
 try{
  enrollmentAdmin_();
  const parse=(key,fallback)=>JSON.parse(props.getProperty(key)||fallback);
  const mappings=parse('TABLE_TRIPS','{}'),trips=parse('EDITOR_TRIPS','[]'),enabled=parse('EDITOR_IMMEDIATE_TRIPS','{}');
  if(!mappings||typeof mappings!=='object'||Array.isArray(mappings)||!Array.isArray(trips)||trips.some(value=>typeof value!=='string')||new Set(trips).size!==trips.length||!enabled||typeof enabled!=='object'||Array.isArray(enabled)||Object.values(enabled).some(value=>typeof value!=='boolean')||enabled.demo===true)throw Error('enrollment_configuration_conflict');
  const desired={registry:config.registry,workbook:config.workbook};
  if(mappings.demo&&(Object.keys(mappings.demo).sort().join()!=='registry,workbook'||mappings.demo.registry!==config.registry||mappings.demo.workbook!==config.workbook))throw Error('enrollment_configuration_conflict');
  const grid=props.getProperty('EDITOR_GRID_POLICY'),policy=props.getProperty('EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS');
  if(grid!==null&&grid!=='coordinator-only'||policy!==null&&policy!==String(config.publicFlightDetails))throw Error('enrollment_configuration_conflict');
  const updates={TABLE_TRIPS:JSON.stringify(Object.assign({},mappings,{demo:desired})),EDITOR_TRIPS:JSON.stringify(trips.includes('demo')?trips:trips.concat(['demo'])),EDITOR_IMMEDIATE_TRIPS:JSON.stringify(Object.assign({},enabled,{demo:false})),EDITOR_GRID_POLICY:'coordinator-only',EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS:String(config.publicFlightDetails)};
  for(const key of Object.keys(updates))if(props.getProperty(key)!==updates[key])changed.push({key,before:props.getProperty(key),after:updates[key]});
  for(const item of changed)props.setProperty(item.key,item.after);
  const binding=enrollmentBinding_(props,config),first=enrollmentSource_(config);
  if(JSON.stringify(enrollmentSource_(config))!==JSON.stringify(first)||enrollmentBinding_(props,config)!==binding)throw Error('enrollment_source_changed');
  return {v:1,trip:'demo',status:changed.length?'configured':'already_configured',attempt:request.attempt,sourceRevision:config.sourceRevision,immediateEnabled:false};
 }catch(error){
  // Restore only values this execution still owns; never overwrite a newer
  // operator change. This path cannot have committed source/history writes.
  for(const item of changed.slice().reverse())if(props.getProperty(item.key)===item.after){if(item.before===null)props.deleteProperty(item.key);else props.setProperty(item.key,item.before);}
  throw error;
 }finally{lock.releaseLock();}
}
