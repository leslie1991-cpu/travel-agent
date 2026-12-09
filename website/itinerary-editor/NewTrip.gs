// Authenticated owner provisioning only: one new blank workbook and one Registry
// draft. No service registration, source activation, personal scores or votes.
function newTripExact_(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join()!==keys.slice().sort().join())throw Error('new_trip_invalid_request');}
function newTripAdmin_(){
 const props=editorOwner_();if(typeof tripCreationBinding_!=='function')throw Error('new_trip_not_configured');
 const binding=tripCreationBinding_();newTripExact_(binding,['administrator','registry']);
 if(typeof binding.administrator!=='string'||binding.administrator!==binding.administrator.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(binding.administrator)||typeof binding.registry!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(binding.registry))throw Error('new_trip_not_configured');
 const active=(Session.getActiveUser().getEmail()||'').trim().toLowerCase(),effective=(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
 if(active!==binding.administrator||effective!==binding.administrator)throw Error('new_trip_administrator_required');return {props,binding};
}
function newTripRegistry_(id){
 const book=SpreadsheetApp.openById(id),headers={Trips:NewTripWorkbook.registryHeaders,Users:['User ID','Name','姓名','Portrait asset'],'Profile media':['Asset ID','URL','Alt','替代文字','Credit','Source URL']},tables={},sheets={};
 for(const name of Object.keys(headers)){
  const sheet=book.getSheetByName(name);if(!sheet||sheet.getLastRow()<1||sheet.getLastRow()>5001||sheet.getLastColumn()>headers[name].length)throw Error('new_trip_registry_invalid');
  const range=sheet.getRange(1,1,sheet.getLastRow(),headers[name].length),rows=range.getDisplayValues();if(JSON.stringify(rows[0])!==JSON.stringify(headers[name]))throw Error('new_trip_registry_invalid');tables[name]=rows;sheets[name]=sheet;
 }
 NewTripWorkbook.validateRegistry(tables.Trips);
 return {book,tables,sheets,revision:ImmediateSchedule.digest(tables)};
}
function newTripRows_(sheets){
 if(!sheets||typeof sheets!=='object'||Array.isArray(sheets)||Object.keys(sheets).length<1||Object.keys(sheets).length>30)throw Error('new_trip_template_invalid');
 const value={};for(const name of Object.keys(sheets)){const rows=sheets[name];if(!name||name.length>100||/[\[\]*?:/\\\x00-\x1f]/.test(name)||!Array.isArray(rows)||!rows.length||rows.length>5001||rows.some(row=>!Array.isArray(row)||row.length>64||row.some(cell=>cell!==null&&!['string','number','boolean'].includes(typeof cell)||typeof cell==='number'&&!Number.isFinite(cell))))throw Error('new_trip_template_invalid');value[name]=rows.map(row=>row.map(cell=>cell===null?'':String(cell)));}return value;
}
function newTripWorkbookExact_(book,tabs,rows){
 const current=book.getSheets();if(current.length!==tabs.length)return false;
 for(const item of tabs){const sheet=current.find(value=>value.getSheetId()===item.id&&value.getName()===item.name);if(!sheet)return false;const expected=rows[item.name],width=Math.max(...expected.map(row=>row.length));if(sheet.getLastRow()>expected.length||sheet.getLastColumn()>width)return false;const range=sheet.getRange(1,1,expected.length,width);if(range.getFormulas().some(row=>row.some(Boolean)))return false;const actual=range.getDisplayValues(),padded=expected.map(row=>Array.from({length:width},(_,index)=>row[index]||''));if(JSON.stringify(actual)!==JSON.stringify(padded))return false;}
 return true;
}
// Cosmetic only. Native formatting never writes values, changes routes or
// blocks creation. Inspect live groups first so an uncertain response can retry
// without duplicate outlines or clearing somebody else's protections.
var newTripFormattingDiagnostic_=null;
function newTripFormat_(book,prepared){
 newTripFormattingDiagnostic_=null;let formatStage='planning',formatRequests=[],protectionIssue=null;
 try{
  const props=editorOwner_(),id=book.getId(),sheets=book.getSheets(),byName=Object.fromEntries(sheets.map(sheet=>[sheet.getName(),sheet.getSheetId()]));
  const binding=tripCreationBinding_(),operations=prepared.formatOperations,groups=prepared.columnGroups;
  if(id===binding.registry||!Array.isArray(operations)||!Array.isArray(groups)||JSON.stringify(prepared.readOnlySheets)!==JSON.stringify(['Start'])||!Object.hasOwn(byName,'Start'))return 'pending';
  const key='TRIP_FORMAT_V1_'+id,stamp=ImmediateSchedule.digest({operations,groups,readOnlySheets:prepared.readOnlySheets,byName,startWidths:[180,600]});if(props.getProperty(key)===stamp)return 'complete';
  const metadata=()=>Sheets.Spreadsheets.get(id,{fields:'sheets(properties(sheetId,gridProperties(rowCount,columnCount,frozenRowCount,frozenColumnCount)),columnGroups(range,depth,collapsed),protectedRanges(range,description,warningOnly,editors,unprotectedRanges))'}).sheets||[];
  formatStage='metadata';const before=metadata();formatStage='planning';const requests=formatRequests,integer=value=>Number.isSafeInteger(value)&&value>=0;
  const color=value=>{if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))throw Error('format_invalid');return {red:parseInt(value.slice(1,3),16)/255,green:parseInt(value.slice(3,5),16)/255,blue:parseInt(value.slice(5,7),16)/255};};
  for(const operation of operations){
   const sheetId=byName[operation.sheet_title];if(!Number.isSafeInteger(sheetId))throw Error('format_invalid');
   if(operation.type==='format_cells'){
    const {start_row,end_row,start_col,end_col}=operation;if(![start_row,end_row,start_col,end_col].every(integer)||end_row<=start_row||end_col<=start_col)throw Error('format_invalid');
    const format={},fields=[];const set=(path,value)=>{const parts=path.split('.');let target=format;for(const part of parts.slice(0,-1))target=target[part]||(target[part]={});target[parts[parts.length-1]]=value;fields.push('userEnteredFormat.'+path);};
    for(const [source,target]of [['font_family','textFormat.fontFamily'],['font_size','textFormat.fontSize'],['bold','textFormat.bold'],['vertical_alignment','verticalAlignment'],['wrap_strategy','wrapStrategy']])if(operation[source]!==undefined)set(target,operation[source]);
    if(operation.background_color!==undefined)set('backgroundColor',color(operation.background_color));if(operation.foreground_color!==undefined)set('textFormat.foregroundColor',color(operation.foreground_color));
    if(!fields.length)throw Error('format_invalid');requests.push({repeatCell:{range:{sheetId,startRowIndex:start_row,endRowIndex:end_row,startColumnIndex:start_col,endColumnIndex:end_col},cell:{userEnteredFormat:format},fields:fields.join(',')}});
   }else if(operation.type==='freeze'){
    if(!integer(operation.frozen_row_count)||operation.frozen_column_count!==0)throw Error('format_invalid');requests.push({updateSheetProperties:{properties:{sheetId,gridProperties:{frozenRowCount:operation.frozen_row_count,frozenColumnCount:0}},fields:'gridProperties.frozenRowCount,gridProperties.frozenColumnCount'}});
   }else if(operation.type==='resize_dimension'){
    if(!['ROWS','COLUMNS'].includes(operation.dimension)||![operation.start_index,operation.end_index,operation.pixel_size].every(integer)||operation.end_index<=operation.start_index||operation.pixel_size<1)throw Error('format_invalid');requests.push({updateDimensionProperties:{range:{sheetId,dimension:operation.dimension,startIndex:operation.start_index,endIndex:operation.end_index},properties:{pixelSize:operation.pixel_size},fields:'pixelSize'}});
   }else throw Error('format_invalid');
  }
  const expectedGroups=[];
  for(const group of groups){
   const sheetId=byName[group.sheet_title];if(!Number.isSafeInteger(sheetId)||group.dimension!=='COLUMNS'||group.collapsed!==true||!integer(group.start_index)||!integer(group.end_index)||group.end_index<=group.start_index)throw Error('format_invalid');
   const range={sheetId,dimension:'COLUMNS',startIndex:group.start_index,endIndex:group.end_index},sheet=before.find(value=>value.properties.sheetId===sheetId);if(!sheet)throw Error('format_invalid');
   const overlaps=(sheet.columnGroups||[]).filter(value=>value.range.startIndex<range.endIndex&&range.startIndex<value.range.endIndex),exact=overlaps.filter(value=>value.depth===1&&value.range.startIndex===range.startIndex&&value.range.endIndex===range.endIndex);
   if(overlaps.length!==exact.length||exact.length>1)throw Error('format_existing_group');if(!exact.length)requests.push({addDimensionGroup:{range}});requests.push({updateDimensionGroup:{dimensionGroup:{range,depth:1,collapsed:true},fields:'collapsed'}});expectedGroups.push(range);
  }
  for(const [column,width]of [[0,180],[1,600]])requests.push({updateDimensionProperties:{range:{sheetId:byName.Start,dimension:'COLUMNS',startIndex:column,endIndex:column+1},properties:{pixelSize:width},fields:'pixelSize'}});
  const description='Emilie Travel draft summary',start=before.find(value=>value.properties.sheetId===byName.Start);if(!start)throw Error('format_invalid');
  const protectionProblem=value=>{
   const range=value.range,grid=start.properties.gridProperties||{};
   if(value.description!==description||!range||Object.keys(range).some(key=>!['sheetId','startRowIndex','endRowIndex','startColumnIndex','endColumnIndex'].includes(key))||(range.sheetId??0)!==byName.Start||(range.startRowIndex??0)!==0||(range.startColumnIndex??0)!==0||range.endRowIndex!==undefined&&range.endRowIndex!==grid.rowCount||range.endColumnIndex!==undefined&&range.endColumnIndex!==grid.columnCount)return 'range';
   if(value.warningOnly===true)return 'warning';if((value.unprotectedRanges||[]).length)return 'holes';if(value.editors&&value.editors.domainUsersCanEdit)return 'domain';if((value.editors&&value.editors.groups||[]).length)return 'groups';if(!(value.editors&&value.editors.users||[]).every(email=>email===binding.administrator))return 'editors';return null;
  },safeProtection=value=>protectionProblem(value)===null;
  const ours=(start.protectedRanges||[]).filter(value=>value.description===description);protectionIssue=ours.length>1?'duplicate':ours.length?protectionProblem(ours[0]):null;if(protectionIssue)throw Error('format_existing_protection');
  if(!ours.length)requests.push({addProtectedRange:{protectedRange:{range:{sheetId:byName.Start},description,warningOnly:false,editors:{users:[binding.administrator],domainUsersCanEdit:false}}}});
  formatStage='batch';Sheets.Spreadsheets.batchUpdate({requests},id);
  formatStage='readback';const after=metadata();for(const sheetId of Object.values(byName)){const sheet=after.find(value=>value.properties.sheetId===sheetId);if(!sheet||(sheet.properties.gridProperties.frozenColumnCount||0)!==0)throw Error('format_unverified');}
  for(const range of expectedGroups){const sheet=after.find(value=>value.properties.sheetId===range.sheetId),matches=(sheet.columnGroups||[]).filter(value=>value.depth===1&&value.range.startIndex===range.startIndex&&value.range.endIndex===range.endIndex&&value.collapsed===true);if(matches.length!==1)throw Error('format_unverified');}
  const protectedStart=after.find(value=>value.properties.sheetId===byName.Start);if(!(protectedStart.protectedRanges||[]).some(safeProtection))throw Error('format_unverified');
  formatStage='receipt';props.setProperty(key,stamp);return 'complete';
 }catch(error){
  const message=error&&typeof error.message==='string'?error.message:'',diagnostic={stage:formatStage,code:['format_invalid','format_existing_group','format_existing_protection','format_unverified'].includes(message)?message:'google_api_error'};
  if(message==='format_existing_protection'&&['range','editors','groups','domain','warning','holes','duplicate'].includes(protectionIssue))diagnostic.protectionIssue=protectionIssue;
  if(formatStage==='batch'){const match=message.match(/requests\[(\d{1,5})\]/),index=match?Number(match[1]):-1,request=formatRequests[index],type=request&&Object.keys(request)[0];if(Number.isSafeInteger(index)&&index>=0&&index<formatRequests.length&&['repeatCell','updateSheetProperties','updateDimensionProperties','addDimensionGroup','updateDimensionGroup','addProtectedRange'].includes(type)){diagnostic.requestIndex=index;diagnostic.requestType=type;}}
  if(formatStage==='metadata'||formatStage==='readback'){const match=message.match(/(?:Invalid field selection|Unknown field|Unknown name)[: ]+["']?([A-Za-z]+)/i);if(match&&['sheets','properties','sheetId','gridProperties','frozenRowCount','frozenColumnCount','columnGroups','range','depth','collapsed','protectedRanges','description','warningOnly','editors','unprotectedRanges'].includes(match[1]))diagnostic.field=match[1];}
  newTripFormattingDiagnostic_=diagnostic;return 'pending';
 }
}

// D1 owns canonical Registry records. The original Sheet writer below remains
// the inactive/legacy path; this branch never opens or appends that workbook.
function newTripD1Binding_(binding){const current=newTripAdmin_();if(JSON.stringify(current.binding)!==JSON.stringify(binding)||!NewTripAuthority_.enabled())throw Error('new_trip_binding_changed');}
function newTripD1_(request,auth,hash,key,slugKey,receipt){
 const {props,binding}=auth,markerKey='TRIP_CREATION_D1_ATTEMPT_'+request.attempt;
 const expectedMarker={v:1,attempt:request.attempt,digest:hash},storedMarker=props.getProperty(markerKey);
 let marker=null;if(storedMarker!==null&&storedMarker!==undefined){try{marker=JSON.parse(storedMarker);newTripExact_(marker,['v','attempt','digest']);}catch{throw Error('new_trip_attempt_conflict');}if(marker.v!==1||marker.attempt!==request.attempt||marker.digest!==hash)throw Error('new_trip_attempt_conflict');}
 // Legacy receipts do not prove a D1 owner operation, even if a matching draft
 // was imported. Retain the workbook and fail instead of adopting or creating.
 if(!marker&&(receipt||props.getProperty('TRIP_CREATION_STARTED_'+request.attempt)))throw Error('new_trip_legacy_attempt_unverified');
 const snapshot=NewTripAuthority_.context(),fields=['code','name','nameZh','start','end','status','websiteState','spreadsheet','filename','key','flag','timezone','month','recordType'];
 const canonical=record=>fields.map(field=>record[field]),existing=snapshot.records,matching=existing.filter(record=>record.key===request.spec.slug);
 if(matching.length>1||existing.some(record=>record.code===request.spec.code&&record.key!==request.spec.slug)||matching.length&&(!receipt||matching[0].spreadsheet!==receipt.workbook||matching[0].recordType!=='draft'))throw Error('new_trip_registry_conflict');
 const proposed=NewTripWorkbook.canonicalRegistryRow(request.spec,receipt&&receipt.workbook||'pending-'+hash,Date.now());
 if(matching.length){const row=canonical(matching[0]);if(proposed.length!==row.length||proposed.some((value,index)=>![5,6].includes(index)&&String(value)!==row[index]))throw Error('new_trip_registry_conflict');}
 else NewTripWorkbook.validateCanonicalRegistry([NewTripWorkbook.canonicalRegistryHeaders,...existing.map(canonical),proposed]);
 const completedRetry=!!(receipt&&matching.length===1),shared={Users:snapshot.shared.Users.map(row=>row.slice()),'Profile media':snapshot.shared['Profile media'].map(row=>row.slice())};
 for(const user of request.newUsers){const matches=shared.Users.slice(1).filter(row=>row[0]===user.id);if(completedRetry){if(matches.length!==1)throw Error('new_trip_user_conflict');}else if(matches.length){if(!receipt||matches.length!==1||matches[0][1]!==user.name||matches[0][2]!==user.nameZh||matches[0][3]!=='')throw Error('new_trip_user_conflict');}else shared.Users.push([user.id,user.name,user.nameZh,'']);}
 const prepared=NewTripWorkbook.prepare(request.spec,shared),rows=newTripRows_(prepared.sheets);
 if(prepared.provisioningTag!=='blank-compact-trip-v1'||prepared.state!=='draft'||prepared.renderable!==false)throw Error('new_trip_template_invalid');
 newTripD1Binding_(binding);
 if(!marker){props.setProperty(markerKey,JSON.stringify(expectedMarker));if(props.getProperty(markerKey)!==JSON.stringify(expectedMarker))throw Error('new_trip_attempt_conflict');}
 else if(props.getProperty(markerKey)!==storedMarker)throw Error('new_trip_attempt_conflict');
  if(!receipt){receipt={v:1,attempt:request.attempt,digest:hash,slug:request.spec.slug,state:'creating',workbook:'',tabs:[]};props.setProperty(slugKey,request.attempt);props.setProperty(key,JSON.stringify(receipt));}
  if(!receipt.workbook){
   if(receipt.state!=='creating')throw Error('new_trip_creation_uncertain');
   // A durable creating intent from a PRIOR execution has an unknown outcome.
   // Never repeat SpreadsheetApp.create after an unconfirmed response.
   if(props.getProperty(slugKey)!==request.attempt||props.getProperty(key)!==JSON.stringify(receipt))throw Error('new_trip_attempt_conflict');
   const marker='TRIP_CREATION_STARTED_'+request.attempt;if(props.getProperty(marker))throw Error('new_trip_creation_uncertain');props.setProperty(marker,'true');
   const created=SpreadsheetApp.create(request.spec.name);receipt.workbook=created.getId();receipt.state='created';props.setProperty(key,JSON.stringify(receipt));
  }
  if(!/^[A-Za-z0-9_-]{20,100}$/.test(receipt.workbook)||snapshot.records.some(record=>record.spreadsheet===receipt.workbook&&record.key!==request.spec.slug))throw Error('new_trip_registry_conflict');
  const book=SpreadsheetApp.openById(receipt.workbook);
  if(receipt.tabs.length&&!newTripWorkbookExact_(book,receipt.tabs,rows)){const current=book.getSheets();if(receipt.state!=='workbook_pending'||current.length!==1||current[0].getSheetId()!==receipt.tabs[0].id||current[0].getLastRow()!==0||current[0].getLastColumn()!==0)throw Error('new_trip_workbook_changed');receipt.tabs=[];}
  if(!receipt.tabs.length){
   const current=book.getSheets();if(current.length!==1||current[0].getLastRow()!==0||current[0].getLastColumn()!==0)throw Error('new_trip_workbook_changed');
   const firstId=current[0].getSheetId();receipt.tabs=Object.keys(rows).map((name,index)=>({name,id:firstId+index}));receipt.state='workbook_pending';props.setProperty(key,JSON.stringify(receipt));
   const firstRows=rows[receipt.tabs[0].name],requests=[{updateSheetProperties:{properties:{sheetId:firstId,title:receipt.tabs[0].name,gridProperties:{rowCount:Math.max(1000,firstRows.length),columnCount:Math.max(26,...firstRows.map(row=>row.length))}},fields:'title,gridProperties.rowCount,gridProperties.columnCount'}}];
   for(const item of receipt.tabs){if(item.id!==firstId)requests.push({addSheet:{properties:{sheetId:item.id,title:item.name,gridProperties:{rowCount:Math.max(1000,rows[item.name].length),columnCount:Math.max(26,...rows[item.name].map(row=>row.length))}}}});requests.push({updateCells:{start:{sheetId:item.id,rowIndex:0,columnIndex:0},rows:rows[item.name].map(row=>({values:row.map(value=>({userEnteredValue:{stringValue:value}}))})),fields:'userEnteredValue'}});}
   Sheets.Spreadsheets.batchUpdate({requests},receipt.workbook);SpreadsheetApp.flush();
   if(!newTripWorkbookExact_(book,receipt.tabs,rows))throw Error('new_trip_workbook_unverified');receipt.state='verified';props.setProperty(key,JSON.stringify(receipt));
  }
  // The server owns immutable operation receipts. Always ask it to commit or
  // replay this exact intent; a local draft or imported record is never proof.
  const intent={attempt:request.attempt,requestDigest:hash,binding,spec:request.spec,newUsers:request.newUsers,workbook:receipt.workbook,templateDigest:ImmediateSchedule.digest(rows)};
  NewTripAuthority_.context(snapshot.revision);newTripD1Binding_(binding);
  receipt.state='registry_pending';props.setProperty(key,JSON.stringify(receipt));
  const committed=NewTripAuthority_.draft(intent,snapshot.revision),after=NewTripAuthority_.context(committed.revision);
  const records=after.records.filter(record=>record.key===request.spec.slug),expected=NewTripWorkbook.canonicalRegistryRow(request.spec,receipt.workbook,Date.now());
  if(records.length!==1||expected.some((value,index)=>![5,6].includes(index)&&canonical(records[0])[index]!==String(value))||request.newUsers.some(user=>after.shared.Users.slice(1).filter(row=>row[0]===user.id&&(completedRetry||row[1]===user.name&&row[2]===user.nameZh&&row[3]==='')).length!==1))throw Error('new_trip_registry_unverified');
  NewTripWorkbook.validate(request.spec,after.shared);
  if(!newTripWorkbookExact_(book,receipt.tabs,rows))throw Error('new_trip_workbook_unverified');
  newTripD1Binding_(binding);
  receipt.state='draft';props.setProperty(key,JSON.stringify(receipt));const formatting=newTripFormat_(book,prepared);newTripD1Binding_(binding);return {v:1,attempt:request.attempt,trip:request.spec.slug,status:'draft',workbook:receipt.workbook,url:'https://docs.google.com/spreadsheets/d/'+receipt.workbook+'/edit',formatting,...(formatting==='pending'&&newTripFormattingDiagnostic_?{formattingDiagnostic:newTripFormattingDiagnostic_}:{}),sourceVerified:true,sheetCount:receipt.tabs.length,sectionCount:prepared.sections.length,servicesEnabled:false};
}

function createTrip(request){
 const auth=newTripAdmin_(),props=auth.props,binding=auth.binding;newTripExact_(request,['v','attempt','spec','newUsers']);
 if(request.v!==1||typeof request.attempt!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(request.attempt)||!Array.isArray(request.newUsers)||request.newUsers.length>4)throw Error('new_trip_invalid_request');
 newTripExact_(request.spec,['slug','code','name','nameZh','start','end','timezone','flag','participants']);
 if(!Array.isArray(request.spec.participants)||request.spec.participants.length<1||request.spec.participants.length>12||!(/^[a-z][a-z0-9-]{0,79}$/).test(request.spec.slug))throw Error('new_trip_invalid_request');
 const newIds=new Set();for(const user of request.newUsers){newTripExact_(user,['id','name','nameZh']);if(typeof user.id!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(user.id)||newIds.has(user.id)||!request.spec.participants.includes(user.id)||[user.name,user.nameZh].some(value=>typeof value!=='string'||!value.trim()||value.length>200))throw Error('new_trip_invalid_user');newIds.add(user.id);}
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('new_trip_busy');
 try{
  const repeated=newTripAdmin_();if(JSON.stringify(repeated.binding)!==JSON.stringify(binding))throw Error('new_trip_binding_changed');
  const hash=ImmediateSchedule.digest({spec:request.spec,newUsers:request.newUsers,binding}),key='TRIP_CREATION_ATTEMPT_'+request.attempt,slugKey='TRIP_CREATION_SLUG_'+request.spec.slug;
  let receipt=JSON.parse(props.getProperty(key)||'null');
  if(receipt){newTripExact_(receipt,['v','attempt','digest','slug','state','workbook','tabs']);if(receipt.v!==1||receipt.attempt!==request.attempt||receipt.digest!==hash||receipt.slug!==request.spec.slug||!['creating','created','workbook_pending','verified','registry_pending','draft'].includes(receipt.state)||!Array.isArray(receipt.tabs))throw Error('new_trip_attempt_conflict');}
  const reservation=props.getProperty(slugKey);if(receipt&&reservation!==request.attempt)throw Error('new_trip_reservation_uncertain');if(reservation&&reservation!==request.attempt)throw Error('new_trip_slug_reserved');
  if(typeof NewTripAuthority_==='object'){if(NewTripAuthority_.enabled())return newTripD1_(request,auth,hash,key,slugKey,receipt);}
  else{const authority=props.getProperty('TABLE_REGISTRY_AUTHORITY');if(authority!==null&&authority!==undefined&&authority!=='sheets')throw Error('new_trip_authority_config');}
  const snapshot=newTripRegistry_(binding.registry),existing=snapshot.tables.Trips.slice(1).filter(row=>row.some(Boolean));
  const matching=existing.filter(row=>row[9]===request.spec.slug);
  if(matching.length>1||existing.some(row=>row[0]===request.spec.code&&row[9]!==request.spec.slug)||matching.length&&(!receipt||matching[0][7]!==receipt.workbook||matching[0][13]!=='draft'))throw Error('new_trip_registry_conflict');
  // Validate proposed metadata before creating anything. A placeholder reserves
  // no workbook; it only runs the normal full Registry identity/date rules.
  const proposed=NewTripWorkbook.registryRow(request.spec,receipt&&receipt.workbook||'pending-'+hash,Date.now());
  if(matching.length){if(proposed.length!==matching[0].length||proposed.some((value,index)=>![5,6].includes(index)&&String(value)!==matching[0][index]))throw Error('new_trip_registry_conflict');}
  else NewTripWorkbook.validateRegistry(snapshot.tables.Trips.concat([proposed]));
  const completedRetry=!!(receipt&&receipt.state==='draft'&&matching.length===1);
  const shared={'Users':snapshot.tables.Users.map(row=>row.slice()),'Profile media':snapshot.tables['Profile media'].map(row=>row.slice())};
  for(const user of request.newUsers){const matches=shared.Users.slice(1).filter(row=>row[0]===user.id);if(completedRetry){if(matches.length!==1)throw Error('new_trip_user_conflict');}else if(matches.length){if(!receipt||matches.length!==1||matches[0][1]!==user.name||matches[0][2]!==user.nameZh||matches[0][3]!=='')throw Error('new_trip_user_conflict');}else shared.Users.push([user.id,user.name,user.nameZh,'']);}
   const prepared=NewTripWorkbook.prepare(request.spec,shared),rows=newTripRows_(prepared.sheets);
  if(prepared.provisioningTag!=='blank-compact-trip-v1'||prepared.state!=='draft'||prepared.renderable!==false)throw Error('new_trip_template_invalid');
  if(!receipt){receipt={v:1,attempt:request.attempt,digest:hash,slug:request.spec.slug,state:'creating',workbook:'',tabs:[]};props.setProperty(slugKey,request.attempt);props.setProperty(key,JSON.stringify(receipt));}
  if(!receipt.workbook){
   if(receipt.state!=='creating')throw Error('new_trip_creation_uncertain');
   // A durable creating intent from a PRIOR execution has an unknown outcome.
   // Never repeat SpreadsheetApp.create after an unconfirmed response.
   if(props.getProperty(slugKey)!==request.attempt||props.getProperty(key)!==JSON.stringify(receipt))throw Error('new_trip_attempt_conflict');
   const marker='TRIP_CREATION_STARTED_'+request.attempt;if(props.getProperty(marker))throw Error('new_trip_creation_uncertain');props.setProperty(marker,'true');
   const created=SpreadsheetApp.create(request.spec.name);receipt.workbook=created.getId();receipt.state='created';props.setProperty(key,JSON.stringify(receipt));
  }
  if(!/^[A-Za-z0-9_-]{20,100}$/.test(receipt.workbook)||existing.some(row=>row[7]===receipt.workbook&&row[9]!==request.spec.slug))throw Error('new_trip_registry_conflict');
  const book=SpreadsheetApp.openById(receipt.workbook);
  if(receipt.tabs.length&&!newTripWorkbookExact_(book,receipt.tabs,rows)){const current=book.getSheets();if(receipt.state!=='workbook_pending'||current.length!==1||current[0].getSheetId()!==receipt.tabs[0].id||current[0].getLastRow()!==0||current[0].getLastColumn()!==0)throw Error('new_trip_workbook_changed');receipt.tabs=[];}
  if(!receipt.tabs.length){
   const current=book.getSheets();if(current.length!==1||current[0].getLastRow()!==0||current[0].getLastColumn()!==0)throw Error('new_trip_workbook_changed');
   const firstId=current[0].getSheetId();receipt.tabs=Object.keys(rows).map((name,index)=>({name,id:firstId+index}));receipt.state='workbook_pending';props.setProperty(key,JSON.stringify(receipt));
   const firstRows=rows[receipt.tabs[0].name],requests=[{updateSheetProperties:{properties:{sheetId:firstId,title:receipt.tabs[0].name,gridProperties:{rowCount:Math.max(1000,firstRows.length),columnCount:Math.max(26,...firstRows.map(row=>row.length))}},fields:'title,gridProperties.rowCount,gridProperties.columnCount'}}];
   for(const item of receipt.tabs){if(item.id!==firstId)requests.push({addSheet:{properties:{sheetId:item.id,title:item.name,gridProperties:{rowCount:Math.max(1000,rows[item.name].length),columnCount:Math.max(26,...rows[item.name].map(row=>row.length))}}}});requests.push({updateCells:{start:{sheetId:item.id,rowIndex:0,columnIndex:0},rows:rows[item.name].map(row=>({values:row.map(value=>({userEnteredValue:{stringValue:value}}))})),fields:'userEnteredValue'}});}
   Sheets.Spreadsheets.batchUpdate({requests},receipt.workbook);SpreadsheetApp.flush();
   if(!newTripWorkbookExact_(book,receipt.tabs,rows))throw Error('new_trip_workbook_unverified');receipt.state='verified';props.setProperty(key,JSON.stringify(receipt));
  }
  const fresh=newTripRegistry_(binding.registry);if(fresh.revision!==snapshot.revision)throw Error('new_trip_registry_changed');
  if(!matching.length){
   const users=request.newUsers.filter(user=>!snapshot.tables.Users.slice(1).some(row=>row[0]===user.id)),rowNumber=snapshot.sheets.Trips.getLastRow()+1,tripRow=NewTripWorkbook.registryRow(request.spec,receipt.workbook,Date.now()),formulas=NewTripWorkbook.registryFormulas(rowNumber);
   if(!Array.isArray(tripRow)||tripRow.length!==16||tripRow[9]!==request.spec.slug||tripRow[7]!==receipt.workbook||tripRow[13]!=='draft'||typeof formulas.status!=='string'||typeof formulas.website!=='string')throw Error('new_trip_template_invalid');
   const literal=row=>({values:row.map(value=>({userEnteredValue:{stringValue:value===null?'':String(value)}}))}),tripCells=literal(tripRow);tripCells.values[5]={userEnteredValue:{formulaValue:formulas.status}};tripCells.values[6]={userEnteredValue:{formulaValue:formulas.website}};
   const requests=[];if(users.length)requests.push({updateCells:{start:{sheetId:snapshot.sheets.Users.getSheetId(),rowIndex:snapshot.sheets.Users.getLastRow(),columnIndex:0},rows:users.map(user=>literal([user.id,user.name,user.nameZh,''])),fields:'userEnteredValue'}});requests.push({updateCells:{start:{sheetId:snapshot.sheets.Trips.getSheetId(),rowIndex:rowNumber-1,columnIndex:0},rows:[tripCells],fields:'userEnteredValue'}});
   receipt.state='registry_pending';props.setProperty(key,JSON.stringify(receipt));Sheets.Spreadsheets.batchUpdate({requests},binding.registry);SpreadsheetApp.flush();
  }
  const after=newTripRegistry_(binding.registry),records=after.tables.Trips.slice(1).filter(row=>row[9]===request.spec.slug),expected=NewTripWorkbook.registryRow(request.spec,receipt.workbook,Date.now());if(records.length!==1||expected.some((value,index)=>![5,6].includes(index)&&records[0][index]!==String(value))||request.newUsers.some(user=>after.tables.Users.slice(1).filter(row=>row[0]===user.id&&(completedRetry||row[1]===user.name&&row[2]===user.nameZh&&row[3]==='')).length!==1))throw Error('new_trip_registry_unverified');
  NewTripWorkbook.validate(request.spec,{Users:after.tables.Users,'Profile media':after.tables['Profile media']});
  if(!newTripWorkbookExact_(book,receipt.tabs,rows))throw Error('new_trip_workbook_unverified');
  receipt.state='draft';props.setProperty(key,JSON.stringify(receipt));const formatting=newTripFormat_(book,prepared);return {v:1,attempt:request.attempt,trip:request.spec.slug,status:'draft',workbook:receipt.workbook,url:'https://docs.google.com/spreadsheets/d/'+receipt.workbook+'/edit',formatting,...(formatting==='pending'&&newTripFormattingDiagnostic_?{formattingDiagnostic:newTripFormattingDiagnostic_}:{}),sourceVerified:true,sheetCount:receipt.tabs.length,sectionCount:prepared.sections.length,servicesEnabled:false};
 }finally{lock.releaseLock();}
}
