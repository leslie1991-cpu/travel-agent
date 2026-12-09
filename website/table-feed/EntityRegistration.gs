// Owner-editor/trigger entry points only. No public registration HTTP route.
// Reviewed baselines are supplied separately; current source never approves itself.
function registrationObject_(props,key,raw=props.getProperty(key)){
 const value=JSON.parse(raw||'{}');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('registration_configuration_invalid');
 return value;
}
function registrationContext_(){
 const props=PropertiesService.getScriptProperties(),mode=props.getProperty('TABLE_REGISTRY_AUTHORITY');
 if(mode==='d1'&&typeof tableRegistryEnabled_!=='function')throw Error('table_registry_config');
 const authority=typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_()?tableRegistryAuthorityMetadata_():null;
 const filesProperty=props.getProperty('TABLE_FEED_FILES'),files=registrationObject_(props,'TABLE_FEED_FILES',filesProperty),routeKeys=['sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance'];
 const configs=authority?Object.fromEntries(authority.routes.map(route=>[route.trip,Object.fromEntries(routeKeys.map(key=>[key,route[key]]))])):registrationObject_(props,'TABLE_TRIPS');
 const registries=[...new Set(Object.values(configs).map(config=>config.registry))];
 const registry=authority?authority.source.registryId:props.getProperty('TABLE_REGISTRY_ID')||(registries.length===1?registries[0]:null);
 if(!registry||!/^[A-Za-z0-9_-]{20,100}$/.test(registry)||registries.some(id=>id!==registry))throw Error('shared_registry_needs_setup');
 const folderProperty=props.getProperty('TABLE_FEED_FOLDER');let folderId=folderProperty;
 if(!folderId){
  // Recover the folder from existing initialized state, without asking for IDs.
  let common=null;
  for(const id of Object.values(files)){
   const file=DriveApp.getFileById(id);if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
   const parents=file.getParents(),ids=[];while(parents.hasNext()){const folder=parents.next();if(folder.getSharingAccess()===DriveApp.Access.PRIVATE)ids.push(folder.getId());}
   common=common===null?ids:common.filter(value=>ids.includes(value));
  }
  if(!common||common.length!==1)throw Error('private_folder_needs_setup');folderId=common[0];
 }
 const folder=DriveApp.getFolderById(folderId);if(folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
 return {props,configs,files,registry,folder,folderId,authority,filesProperty,folderProperty};
}
function registrationBaselines_(folder,trip){
 const found=folder.getFilesByName(trip+'-baseline.json'),files=[];
 while(found.hasNext())files.push(found.next());
 if(files.length===0)return null;if(files.length!==1)throw Error('ambiguous_reviewed_baseline');
 const file=files[0];if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
 const baseline=JSON.parse(file.getBlob().getDataAsString());TableFeed.validateSourceState(baseline);return baseline;
}
// D1 metadata is source authority; files/folder are operational pointers only.
function registrationFence_(context){
 tableRegistryAuthorityMetadata_(context.authority.revision);
 if(context.props.getProperty('TABLE_FEED_FILES')!==context.filesProperty||context.props.getProperty('TABLE_FEED_FOLDER')!==context.folderProperty)throw Error('registration_configuration_changed');
}
function registrationExisting_(old,trip,record,config,registry,d1){
 if(old.source?.workbook!==record.spreadsheet||config.workbook!==record.spreadsheet||config.registry!==registry)throw Error('existing_connection_conflict');
 if(d1&&old.source.registryRoute&&TableFeed.digest(old.source.registryRoute)!==TableFeed.digest(config))throw Error('existing_connection_conflict');
 if(old.source.manifestDigest!==config.manifestDigest){
  if(!d1||typeof tableScheduleContext_!=='function')throw Error('existing_connection_conflict');
  const scheduling=tableScheduleContext_(trip,config);
  if(!scheduling||scheduling.config.manifestDigest!==old.source.manifestDigest||TableFeed.digest(Object.assign({},scheduling.config,{manifestDigest:config.manifestDigest}))!==TableFeed.digest(config))throw Error('existing_connection_conflict');
 }
}
function registerPreparedTrips(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{
  const context=registrationContext_(),{props,configs,files,registry,folder,folderId}=context;
  const rows=context.authority?tableRegistryAuthorityMetadataTripsRows_(context.authority):tableBatch_(registry,['Trips']).Trips,records=TableFeed.registrationTrips(rows),report=[];
  // Compute changes under the same lock used by the feed. No state resets.
  for(const record of records){
   const trip=record.key;
   try{
    if(context.authority){const route=context.authority.routes.find(route=>route.trip===trip);if(!route||route.reviewState!=='Reviewed'){report.push({trip,status:route?.reviewState==='Paused'?'paused':'awaiting_reviewed_route'});continue;}}
    if(files[trip]){
     if(!configs[trip]||configs[trip].workbook!==record.spreadsheet||configs[trip].registry!==registry)throw Error('existing_connection_conflict');
     const file=DriveApp.getFileById(files[trip]);if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
     const old=JSON.parse(file.getBlob().getDataAsString());TableFeed.validateSourceState(old);TableFeed.response(old,trip);
     registrationExisting_(old,trip,record,configs[trip],registry,Boolean(context.authority));
     report.push({trip,status:'already_connected'});continue;
    }
    const baseline=registrationBaselines_(folder,trip);if(!baseline){report.push({trip,status:'awaiting_reviewed_baseline'});continue;}
    const manifestSheet=context.authority?configs[trip].manifestSheet:'Source layout',manifestTable=tableBatch_(record.spreadsheet,[manifestSheet])[manifestSheet];
    const config=TableFeed.registrationPlan({rows,trip,baseline,manifestTable,registryId:registry,existing:configs[trip]});
    const first=tableReadConfig_(trip,config),second=tableReadConfig_(trip,config),candidate=TableFeed.prepare(first,second,baseline,{publicFlightDetails:tablePolicy_()});
    // Recheck Registry membership/mapping immediately before registration.
    const currentRows=context.authority?tableRegistryAuthorityMetadataTripsRows_(context.authority):tableBatch_(registry,['Trips']).Trips;
    TableFeed.registrationPlan({rows:currentRows,trip,baseline,manifestTable,registryId:registry,existing:config});
    const next=TableFeed.state(candidate),text=JSON.stringify(next);TableFeed.response(next,trip);
    if(context.authority)registrationFence_(context);
    const file=folder.createFile('table-feed-'+trip+'.json',text,MimeType.PLAIN_TEXT);
    if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
    if(file.getBlob().getDataAsString()!==text)throw Error('state_write_not_verified');
    const nextConfigs={...configs,[trip]:config},nextFiles={...files,[trip]:file.getId()};
    // Do not mutate this scan's mappings before the properties write succeeds.
    // A failed write may leave an unreferenced private file; never reset history.
    if(context.authority){
     registrationFence_(context);const patch={TABLE_FEED_FILES:JSON.stringify(nextFiles),TABLE_FEED_FOLDER:folderId};props.setProperties(patch);
     if(Object.keys(patch).some(key=>props.getProperty(key)!==patch[key]))throw Error('configuration_not_verified');
     context.filesProperty=patch.TABLE_FEED_FILES;context.folderProperty=patch.TABLE_FEED_FOLDER;
    }else props.setProperties({TABLE_TRIPS:JSON.stringify(nextConfigs),TABLE_FEED_FILES:JSON.stringify(nextFiles),TABLE_REGISTRY_ID:registry,TABLE_FEED_FOLDER:folderId});
    configs[trip]=config;files[trip]=file.getId();
    report.push({trip,status:'connected'});
   }catch(error){
    const safe=['existing_connection_conflict','ambiguous_reviewed_baseline','state_not_private','state_write_not_verified','registration_configuration_changed','configuration_not_verified'];
    report.push({trip,status:'blocked',reason:safe.includes(error.message)?error.message:'validation_blocked'});
   }
  }
  console.log(JSON.stringify(report));return report;
 }finally{lock.releaseLock();}
}
function installTripRegistration(){
 // One-time owner authorization; subsequent prepared trips need no pasted IDs.
 registrationContext_();
 const matches=ScriptApp.getProjectTriggers().filter(trigger=>trigger.getHandlerFunction()==='registerPreparedTrips');
 if(matches.length>1)throw Error('duplicate_registration_triggers_require_review');
 if(matches.length===0)ScriptApp.newTrigger('registerPreparedTrips').timeBased().everyMinutes(15).create();
 console.log('Prepared-trip discovery enabled every 15 minutes.');
 return registerPreparedTrips();
}
