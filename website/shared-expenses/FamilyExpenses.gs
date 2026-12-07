// Separate family-link deployment. Trip-to-workbook mappings are server-owned.
function expenseFamilyExact_(value,required,optional){
  optional=optional||[];
  if(!value||typeof value!=='object'||Array.isArray(value)||required.some(function(key){return !Object.prototype.hasOwnProperty.call(value,key);})||Object.keys(value).some(function(key){return required.indexOf(key)<0&&optional.indexOf(key)<0;}))throw new Error('invalid');
}
function expenseFamilyAccess_(trip){
  if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw new Error('access');
  var trips;
  if(typeof EXPENSE_FAMILY_TRIPS!=='undefined')trips=EXPENSE_FAMILY_TRIPS;
  else{
    var raw=PropertiesService.getScriptProperties().getProperty('EXPENSE_FAMILY_TRIPS');
    if(!raw||raw.length>200000)throw new Error('access');
    try{trips=JSON.parse(raw);}catch(_){throw new Error('access');}
  }
  if(!trips||typeof trips!=='object'||Array.isArray(trips)||!Object.prototype.hasOwnProperty.call(trips,trip))throw new Error('access');
  var config=trips[trip];expenseFamilyExact_(config,['sheetId','currency','currencies','people']);
  if(typeof config.sheetId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(config.sheetId))throw new Error('access');
  ExpenseLedger.digits(config.currency);
  if(!Array.isArray(config.currencies)||!config.currencies.length||config.currencies.length>12||config.currencies.indexOf('SGD')<0||config.currencies.indexOf(config.currency)<0)throw new Error('access');
  var used=Object.create(null);config.currencies.forEach(function(currency){ExpenseLedger.digits(currency);if(used[currency])throw new Error('access');used[currency]=true;});
  if(!Array.isArray(config.people)||!config.people.length||config.people.length>200)throw new Error('access');
  config.people.forEach(function(person){expenseFamilyExact_(person,['id','name']);});
  var initial=ExpenseLedger.initial(trip,config.people);
  return {tripId:trip,sheetId:config.sheetId,currency:config.currency,currencies:config.currencies.slice(),people:initial.people.map(function(person){return {id:person.id,name:person.name.slice()};}),storageSheet:'Shared Expenses',family:true,actor:'family-link',role:'organizer'};
}
function expenseFamilyFile_(access){
  // Sheets-only deployment: no Drive scope or spreadsheet selector from clients.
  var current=expenseFamilyAccess_(access.tripId);
  if(current.sheetId!==access.sheetId||access.storageSheet!=='Shared Expenses'||access.family!==true)throw new Error('access');
  var book=SpreadsheetApp.openById(current.sheetId);if(book.getId()!==current.sheetId)throw new Error('access');return book;
}
function expenseFamilyLoad_(access){
  var book=expenseFamilyFile_(access),sheet=book.getSheetByName('Shared Expenses');
  if(!sheet)sheet=book.insertSheet('Shared Expenses');
  if(sheet.getLastRow()===0&&sheet.getLastColumn()===0){
    var initial=ExpenseLedger.initial(access.tripId,access.people);
    // A lock is held by both entrypoints. Refuse any data appearing before init.
    if(sheet.getLastRow()!==0||sheet.getLastColumn()!==0)throw new Error('stale');
    expenseSheetWrite_(access,{rows:0},initial,null);
  }
  return expenseSheetRead_(sheet,access.tripId);
}
function expenseFamilyActor_(profile,state){
  if(profile===undefined)return 'family-link';
  if(typeof profile!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(profile)||!state.people.some(function(person){return person.id===profile;}))throw new Error('invalid');
  return 'self-reported:'+profile;
}
function expenseFamilyCurrent_(access,loaded){
  var current=expenseFamilyAccess_(access.tripId);if(JSON.stringify(current)!==JSON.stringify(access))throw new Error('stale');
  expenseFamilyFile_(current);var fresh=expenseSheetRead_(expenseSheet_(current),current.tripId);
  if(fresh.raw!==loaded.raw||fresh.snapshot!==loaded.snapshot)throw new Error('stale');return current;
}
function expenseFamilyRoster_(state,access){
  var expected=access.people.map(function(person){return person.id;}).sort(),actual=state.people.map(function(person){return person.id;}).sort();
  if(JSON.stringify(expected)!==JSON.stringify(actual))throw new Error('participants');
}
function expenseFamilyImport_(access,loaded,request,actor){
  expenseFamilyExact_(request,['id','revision','state']);
  if(typeof request.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(request.id)||request.revision!==0)throw new Error('invalid');
  var state=ExpenseLedger.validate(request.state);if(state.tripId!==access.tripId)throw new Error('invalid');expenseFamilyRoster_(state,access);
  var hash=expenseSHA_(JSON.stringify(state));
  if(loaded.migration){if(loaded.migration.id===request.id&&loaded.migration.hash===hash)return {state:loaded.state,migration:{id:loaded.migration.id,hash:loaded.migration.hash}};throw new Error('conflict');}
  if(loaded.state.revision!==0||loaded.state.expenses.length||loaded.state.payments.length||loaded.state.audit.length||loaded.state.requests.length)throw new Error('conflict');
  var migration={id:request.id,hash:hash,actor:actor,at:new Date().toISOString()};
  expenseStoredEncode_(state,migration);expenseFamilyCurrent_(access,loaded);
  var saved=expenseSheetWrite_(access,loaded,state,migration);
  return {state:saved,migration:{id:migration.id,hash:migration.hash}};
}
function expenseFamilyError_(error){
  var value=error&&error.message;
  return ['access','ledger','busy','save_unknown','invalid','amount','currency','description','participants','percent','exact','shares','split','group','name','date','refund','payment','stale','conflict','group_locked','group_history','limit','rate_quote','fx'].indexOf(value)>=0?value:'ledger';
}
function expenseFamilyJSON_(value){
  var raw=JSON.stringify(value);expenseTextSize_(raw);return ContentService.createTextOutput(raw).setMimeType(ContentService.MimeType.JSON);
}
function expenseFamilyGet_(event){
  try{
    var query=event&&event.parameter;expenseFamilyExact_(query,['v','trip']);
    if(query.v!=='1'||typeof query.trip!=='string')throw new Error('invalid');
    if(event.parameters!==undefined){expenseFamilyExact_(event.parameters,['v','trip']);['v','trip'].forEach(function(key){if(!Array.isArray(event.parameters[key])||event.parameters[key].length!==1||event.parameters[key][0]!==query[key])throw new Error('invalid');});}
    var access=expenseFamilyAccess_(query.trip),lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('busy');
    try{
      if(JSON.stringify(expenseFamilyAccess_(query.trip))!==JSON.stringify(access))throw new Error('stale');
      var loaded=expenseFamilyLoad_(access);
      return expenseFamilyJSON_({v:1,ok:true,state:loaded.state,currency:access.currency,currencies:access.currencies});
    }finally{lock.releaseLock();}
  }catch(error){return expenseFamilyJSON_({v:1,ok:false,error:expenseFamilyError_(error)});}
}
function expenseFamilyPost_(event){
  try{
    if(event&&event.parameter&&Object.keys(event.parameter).length||event&&event.parameters&&Object.keys(event.parameters).length)throw new Error('invalid');
    var data=event&&event.postData;
    if(!data||typeof data.contents!=='string'||typeof data.type!=='string'||!/^text\/plain(?:;\s*charset=utf-8)?$/i.test(data.type))throw new Error('invalid');
    expenseTextSize_(data.contents);var body;try{body=JSON.parse(data.contents);}catch(_){throw new Error('invalid');}
    var importing=body&&body.action==='import';
    expenseFamilyExact_(body,importing?['v','trip','action','migration']:['v','trip','request'],['profile']);
    if(body.v!==1||typeof body.trip!=='string')throw new Error('invalid');
    if(body.profile!==undefined&&(typeof body.profile!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(body.profile)))throw new Error('invalid');
    if(importing){
      expenseFamilyExact_(body.migration,['id','revision','state']);
      if(typeof body.migration.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(body.migration.id)||body.migration.revision!==0)throw new Error('invalid');
      ExpenseLedger.validate(body.migration.state);if(body.migration.state.tripId!==body.trip)throw new Error('invalid');
    }else{
      expenseFamilyExact_(body.request,['id','revision','type','payload']);
      if(typeof body.request.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(body.request.id)||!Number.isSafeInteger(body.request.revision)||body.request.revision<0||['person','group','expense','void','refund','partial_void','payment','reverse','resolve_rate'].indexOf(body.request.type)<0||!body.request.payload||typeof body.request.payload!=='object'||Array.isArray(body.request.payload))throw new Error('invalid');
    }
    var access=expenseFamilyAccess_(body.trip);if(importing)expenseFamilyRoster_(body.migration.state,access);
    var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('busy');
    try{
      if(JSON.stringify(expenseFamilyAccess_(body.trip))!==JSON.stringify(access))throw new Error('stale');
      var loaded=expenseFamilyLoad_(access),actor=expenseFamilyActor_(body.profile,loaded.state),next;
      var receipt;
      if(importing){var imported=expenseFamilyImport_(access,loaded,body.migration,actor);next=imported.state;receipt=imported.migration;}
      else{
        next=ExpenseLedger.apply(loaded.state,body.request,actor,new Date().toISOString());
        if(next.revision!==loaded.state.revision){expenseStoredEncode_(next,loaded.migration);expenseFamilyCurrent_(access,loaded);next=expenseSheetWrite_(access,loaded,next,loaded.migration);}
      }
      var reply={v:1,ok:true,state:next};if(importing)reply.migration=receipt;
      return expenseFamilyJSON_(reply);
    }finally{lock.releaseLock();}
  }catch(error){return expenseFamilyJSON_({v:1,ok:false,error:expenseFamilyError_(error)});}
}
