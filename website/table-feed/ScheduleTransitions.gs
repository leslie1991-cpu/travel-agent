// Optional source-pin derivation for an independently activated coordinated
// editor. This is read-only: no property, source or history writes.
function tableScheduleEditors_(){
 const raw=PropertiesService.getScriptProperties().getProperty('TABLE_SCHEDULING_EDITORS');
 if(!raw)return null;let editors;try{editors=JSON.parse(raw);}catch(_){throw Error('schedule_authority_invalid');}
 if(!Array.isArray(editors)||!editors.length||editors.length>2||new Set(editors).size!==editors.length||editors.some(email=>typeof email!=='string'||email!==email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw Error('schedule_authority_invalid');return editors;
}
// Append a distinct shared-link actor without granting it native Sheet access.
// FAMILY_EDITOR_HISTORY_TRIPS survives disabling the public write deployment.
function tableScheduleActors_(trip,editors){
 const raw=PropertiesService.getScriptProperties().getProperty('FAMILY_EDITOR_HISTORY_TRIPS');let trips=[];
 if(raw!==null){try{trips=JSON.parse(raw);}catch(_){throw Error('schedule_family_authority_invalid');}}
 if(!Array.isArray(trips)||trips.length>100||new Set(trips).size!==trips.length||trips.some(value=>typeof value!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(value)))throw Error('schedule_family_authority_invalid');
 return editors.map(email=>TableFeed.digest({trip,email})).concat(trips.includes(trip)?[TableFeed.digest({trip,kind:'family-link',v:1})]:[]);
}
function tableScheduleHistory_(workbook){
 const rows=Sheets.Spreadsheets.Values.get(workbook,"'Schedule History'!A:F",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[];
 if(rows.length>1001||JSON.stringify(rows[0])!==JSON.stringify(['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)']))throw Error('schedule_history_invalid');
 return rows.slice(1).map(row=>{
  let record;try{record=TableFeed.scheduleRecord(JSON.parse(row[5]));}catch(_){throw Error('schedule_history_invalid');}
  if(JSON.stringify(row.slice(0,5))!==JSON.stringify([record.id,record.trip,record.requestHash,record.createdAt,record.state]))throw Error('schedule_history_invalid');return record;
 });
}
function tableScheduleGuard_(workbook,names,editors){
 const metadata=Sheets.Spreadsheets.get(workbook,{fields:'sheets(properties(sheetId,title),protectedRanges(range,description,warningOnly,unprotectedRanges,editors))'});
 for(const name of names){
  const sheet=metadata.sheets?.find(s=>s.properties.title===name);
  const protection=sheet?.protectedRanges?.find(p=>p.description==='Emilie Travel coordinated scheduling'&&!p.warningOnly&&!p.unprotectedRanges?.length&&p.range?.sheetId===sheet.properties.sheetId&&Object.keys(p.range).length===1&&!p.editors?.domainUsersCanEdit&&!p.editors?.groups?.length);
  if(!protection||!Array.isArray(protection.editors?.users)||protection.editors.users.some(email=>!editors.includes(email.trim().toLowerCase())))throw Error('schedule_protection_invalid');
 }
}
function tableScheduleContext_(trip,config,explicitEditors){
 // Public feed/result services share this project-wide authority. A new
 // activation must scope it to reviewed trips so other trips need no journal.
 // Explicit editor authority belongs to its separately gated coordinator.
 const scope=PropertiesService.getScriptProperties().getProperty('TABLE_SCHEDULING_TRIPS');
 if(!explicitEditors&&scope!==null){
  let trips;try{trips=JSON.parse(scope);}catch(_){throw Error('schedule_scope_invalid');}
  if(!Array.isArray(trips)||trips.length>100||new Set(trips).size!==trips.length||trips.some(value=>typeof value!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(value)))throw Error('schedule_scope_invalid');
  if(!trips.includes(trip))return null;
 }
 const editors=explicitEditors||tableScheduleEditors_();if(!editors)return null;
 const actors=tableScheduleActors_(trip,editors),records=tableScheduleHistory_(config.workbook),pin=TableFeed.schedulePin(config.manifestDigest,records,trip,actors);
 const layout=tableBatch_(config.workbook,[config.manifestSheet])[config.manifestSheet],description=TableFeed.describe(layout,pin);
 if(!description.manifest.physical)throw Error('schedule_layout_invalid');
 tableScheduleGuard_(config.workbook,[...Object.keys(description.manifest.physical.groups).map(name=>config.tablePrefix+name),config.manifestSheet,'Schedule History'],editors);
 return {config:Object.assign({},config,{manifestDigest:pin}),records,actors};
}
function tableScheduleRefresh_(trip,file,old){
 const context=tableScheduleContext_(trip,tableConfig_(trip));if(!context||context.config.manifestDigest===old.source.manifestDigest)return null;
 const first=tableReadConfig_(trip,context.config,context),second=tableReadConfig_(trip,context.config,context),again=tableScheduleContext_(trip,tableConfig_(trip));
 if(JSON.stringify(again)!==JSON.stringify(context))throw Error('schedule_history_changed');
 const next=TableFeed.state(TableFeed.scheduleAccept(first,second,old,context.records,context.actors,{publicFlightDetails:tablePolicy_()}),old),original=file.getBlob().getDataAsString();
 if(JSON.stringify(JSON.parse(original))!==JSON.stringify(old))throw Error('schedule_baseline_changed');
 file.setContent(JSON.stringify(next));if(file.getBlob().getDataAsString()!==JSON.stringify(next))throw Error('state_write_not_verified');return next;
}
