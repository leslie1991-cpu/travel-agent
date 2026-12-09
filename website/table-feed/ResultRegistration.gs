// Shared Registry discovery for quiz and meal-scoped food result services.
// No public registration route. A reviewed Registry pin is not inferred from
// the trip workbook; protected source/release approvals remain independent.
function resultKind_(){return typeof qTrips==='function'?'quiz':dMeal();}
function resultPropertyKeys_(kind){return kind==='quiz'?['QUIZ_TRIPS','QUIZ_TRIP_ALIASES']:[kind==='lunch'?'LUNCH_TRIPS':'DINNER_TRIPS',kind==='lunch'?'LUNCH_TRIP_ALIASES':'DINNER_TRIP_ALIASES'];}
function resultObject_(text){const value=JSON.parse(text||'{}');if(!value||typeof value!=='object'||Array.isArray(value))throw Error('not_configured');return value;}
function resultRegistryState_(kind){
 if(PropertiesService.getScriptProperties().getProperty('TABLE_REGISTRY_AUTHORITY')==='d1'&&typeof tableRegistryEnabled_!=='function')throw Error('table_registry_config');
 const props=PropertiesService.getScriptProperties(),d1=typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_(),authority=d1?tableRegistryAuthorityMetadata_():null,registryId=authority?authority.source.registryId:props.getProperty('RESULT_REGISTRY_ID');
 if(!registryId)return undefined;
 if(!/^[A-Za-z0-9_-]{20,100}$/.test(registryId))throw Error('not_configured');
 const book=authority?null:SpreadsheetApp.openById(registryId),snapshot=()=>{if(authority){const value=tableRegistryAuthorityMetadata_(authority.revision);return {trips:tableRegistryAuthorityMetadataTripsRows_(value),routes:tableRegistryAuthorityMetadataRoutesRows_(value)};}return {trips:entityCatalogCells_(book,'Trips',5001,16),routes:entityCatalogCells_(book,'Service routes',5001,12)};};
 const first=snapshot(),second=snapshot();if(JSON.stringify(first)!==JSON.stringify(second))throw Error('source_changed');
 const value=TableFeed.resultConnections(second.routes,second.trips,{registryId,kind});
 const [tripKey,aliasKey]=resultPropertyKeys_(kind),old=resultObject_(props.getProperty(tripKey)),aliases=resultObject_(props.getProperty(aliasKey)),mapping={...value.trips};
 const id=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
 for(const [alias,target]of Object.entries(aliases)){
  if(!id(alias)||!id(target)||alias===target||Object.prototype.hasOwnProperty.call(mapping,alias)||Object.prototype.hasOwnProperty.call(aliases,target)||!Object.prototype.hasOwnProperty.call(value.trips,target)||old[alias]!==value.trips[target])throw Error('not_configured');
  mapping[alias]=value.trips[target];
 }
 // Do not silently retire any existing workbook mapping during activation.
 for(const [trip,workbook]of Object.entries(old))if(!id(trip)||mapping[trip]!==workbook)throw Error('not_configured');
 return {...value,mapping,registryId};
}
function resultRegistryTrips_(kind){return resultRegistryState_(kind)?.mapping;}
function resultRegistryConfig_(trip){
 const state=resultRegistryState_(resultKind_());if(state===undefined)return undefined;
 if(!Object.prototype.hasOwnProperty.call(state.routes,trip))throw Error('not_configured');
 return state.routes[trip]; // Never fall back to old content for a paused/missing pin.
}
function resultCatalog_(trip,kind){return kind==='quiz'?qCatalog(trip):dCatalog(trip);}
function resultTab_(book,kind){return kind==='quiz'?qTab(book):dTab(book);}
function resultTableProfile_(kind){return kind==='quiz'?{name:QUIZ_RESULTS_TAB,headers:QUIZ_HEADERS}:{name:dVoteTable(),headers:dHeaders()};}
function connectRegistryResults_(registryId,verifiedAliases){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{return connectRegistryResultsLocked_(registryId,verifiedAliases);}finally{lock.releaseLock();}
}
function connectRegistryResultsLocked_(registryId,verifiedAliases){
  if(typeof registryId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(registryId)||!verifiedAliases||typeof verifiedAliases!=='object'||Array.isArray(verifiedAliases))throw Error('not_configured');
  const props=PropertiesService.getScriptProperties(),kind=resultKind_(),[,aliasKey]=resultPropertyKeys_(kind),names=['RESULT_REGISTRY_ID',aliasKey],before=Object.fromEntries(names.map(name=>[name,props.getProperty(name)]));
  if(before.RESULT_REGISTRY_ID&&before.RESULT_REGISTRY_ID!==registryId)throw Error('registry_mapping_conflict');
  const aliases=resultObject_(before[aliasKey]);
  for(const [alias,target]of Object.entries(verifiedAliases)){if(Object.prototype.hasOwnProperty.call(aliases,alias)&&aliases[alias]!==target)throw Error('registry_mapping_conflict');aliases[alias]=target;}
  try{
   props.setProperties({RESULT_REGISTRY_ID:registryId,[aliasKey]:JSON.stringify(aliases)});
   if(props.getProperty('RESULT_REGISTRY_ID')!==registryId||props.getProperty(aliasKey)!==JSON.stringify(aliases))throw Error('configuration_not_verified');
   const state=resultRegistryState_(kind);if(!Object.keys(state.routes).length)throw Error('reviewed_routes_required');
   for(const trip of Object.keys(state.routes)){
    const catalog=resultCatalog_(trip,kind),profile=resultTableProfile_(kind);
    if(catalog.book.getSheetByName(profile.name))resultTab_(catalog.book,kind);
   }
  }catch(error){for(const name of names)if(before[name]===null)props.deleteProperty(name);else props.setProperty(name,before[name]);throw error;}
  console.log('Shared result Registry verified. Source content, existing results and other properties retained.');
}
function connectFoodRegistryResults_(registryId,aliases){
 if(typeof FOOD_COMBINED_SERVICE==='undefined'||!FOOD_COMBINED_SERVICE||!aliases||Object.keys(aliases).sort().join(',')!=='dinner,lunch')throw Error('not_configured');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 const props=PropertiesService.getScriptProperties(),names=['RESULT_REGISTRY_ID','LUNCH_TRIP_ALIASES','DINNER_TRIP_ALIASES'];
 try{
  const before=Object.fromEntries(names.map(name=>[name,props.getProperty(name)]));
  try{for(const meal of ['lunch','dinner'])dWithMeal_(meal,()=>connectRegistryResultsLocked_(registryId,aliases[meal]));}
  catch(error){
   for(const name of names)if(before[name]===null)props.deleteProperty(name);else props.setProperty(name,before[name]);
   if(names.some(name=>props.getProperty(name)!==before[name]))throw Error('configuration_rollback_failed');
   throw error;
  }
 }finally{lock.releaseLock();}
}
function registerPreparedResultKind_(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{
  const kind=resultKind_(),state=resultRegistryState_(kind);if(!state)throw Error('not_configured');
  const report=state.pending.map(trip=>({trip,status:'awaiting_reviewed_route'}));
  for(const trip of state.paused)report.push({trip,status:'paused'});
  for(const [trip,route]of Object.entries(state.routes)){
   try{
    const catalog=resultCatalog_(trip,kind),profile=resultTableProfile_(kind),current=resultRegistryConfig_(trip);
    if(JSON.stringify(current)!==JSON.stringify(route))throw Error('source_changed');
    let tab=catalog.book.getSheetByName(profile.name),created=false;
    if(!tab){tab=catalog.book.insertSheet(profile.name);tab.getRange(1,1,1,profile.headers.length).setValues([profile.headers]);SpreadsheetApp.flush();created=true;}
    resultTab_(catalog.book,kind);report.push({trip,status:created?'results_prepared':'already_prepared'});
   }catch(error){report.push({trip,status:'blocked',reason:['source_changed','results_not_ready','votes_not_ready','results_full','votes_full'].includes(error.message)?error.message:'validation_blocked'});}
  }
  console.log(JSON.stringify(report));return report;
 }finally{lock.releaseLock();}
}
function resultKinds_(){return typeof FOOD_COMBINED_SERVICE!=='undefined'&&FOOD_COMBINED_SERVICE?['lunch','dinner']:[resultKind_()];}
function registerPreparedResultTrips(){
 return resultKinds_().flatMap(kind=>kind==='quiz'?registerPreparedResultKind_():dWithMeal_(kind,()=>registerPreparedResultKind_().map(row=>({...row,meal:kind}))));
}
function installResultRegistration(){
 for(const kind of resultKinds_())if(!resultRegistryState_(kind))throw Error('not_configured');
 const found=ScriptApp.getProjectTriggers().filter(trigger=>trigger.getHandlerFunction()==='registerPreparedResultTrips');
 if(found.length>1)throw Error('duplicate_registration_triggers_require_review');
 if(!found.length)ScriptApp.newTrigger('registerPreparedResultTrips').timeBased().everyMinutes(15).create();
 return registerPreparedResultTrips();
}
