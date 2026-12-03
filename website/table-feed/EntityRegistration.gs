// Owner-editor/trigger entry points only. No public registration HTTP route.
// Reviewed baselines are supplied separately; current source never approves itself.
function registrationObject_(props,key){
 const value=JSON.parse(props.getProperty(key)||'{}');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('registration_configuration_invalid');
 return value;
}
function registrationContext_(){
 const props=PropertiesService.getScriptProperties(),configs=registrationObject_(props,'TABLE_TRIPS'),files=registrationObject_(props,'TABLE_FEED_FILES');
 const registries=[...new Set(Object.values(configs).map(config=>config.registry))];
 const registry=props.getProperty('TABLE_REGISTRY_ID')||(registries.length===1?registries[0]:null);
 if(!registry||!/^[A-Za-z0-9_-]{20,100}$/.test(registry)||registries.some(id=>id!==registry))throw Error('shared_registry_needs_setup');
 let folderId=props.getProperty('TABLE_FEED_FOLDER');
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
 return {props,configs,files,registry,folder,folderId};
}
function registrationBaselines_(folder,trip){
 const found=folder.getFilesByName(trip+'-baseline.json'),files=[];
 while(found.hasNext())files.push(found.next());
 if(files.length===0)return null;if(files.length!==1)throw Error('ambiguous_reviewed_baseline');
 const file=files[0];if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
 const baseline=JSON.parse(file.getBlob().getDataAsString());TableFeed.validateSourceState(baseline);return baseline;
}
function registerPreparedTrips(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{
  const context=registrationContext_(),{props,configs,files,registry,folder,folderId}=context;
  const rows=tableBatch_(registry,['Trips']).Trips,records=TableFeed.registrationTrips(rows),report=[];
  // Compute changes under the same lock used by the feed. No state resets.
  for(const record of records){
   const trip=record.key;
   try{
    if(files[trip]){
     if(!configs[trip]||configs[trip].workbook!==record.spreadsheet||configs[trip].registry!==registry)throw Error('existing_connection_conflict');
     const file=DriveApp.getFileById(files[trip]);if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
     const old=JSON.parse(file.getBlob().getDataAsString());TableFeed.validateSourceState(old);TableFeed.response(old,trip);
     if(old.source?.workbook!==record.spreadsheet||old.source?.manifestDigest!==configs[trip].manifestDigest)throw Error('existing_connection_conflict');
     report.push({trip,status:'already_connected'});continue;
    }
    const baseline=registrationBaselines_(folder,trip);if(!baseline){report.push({trip,status:'awaiting_reviewed_baseline'});continue;}
    const manifestTable=tableBatch_(record.spreadsheet,['Source layout'])['Source layout'];
    const config=TableFeed.registrationPlan({rows,trip,baseline,manifestTable,registryId:registry,existing:configs[trip]});
    const first=tableReadConfig_(trip,config),second=tableReadConfig_(trip,config),candidate=TableFeed.prepare(first,second,baseline,{publicFlightDetails:tablePolicy_()});
    // Recheck Registry membership/mapping immediately before registration.
    const currentRows=tableBatch_(registry,['Trips']).Trips;
    TableFeed.registrationPlan({rows:currentRows,trip,baseline,manifestTable,registryId:registry,existing:config});
    const next=TableFeed.state(candidate),text=JSON.stringify(next);TableFeed.response(next,trip);
    const file=folder.createFile('table-feed-'+trip+'.json',text,MimeType.PLAIN_TEXT);
    if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
    if(file.getBlob().getDataAsString()!==text)throw Error('state_write_not_verified');
    const nextConfigs={...configs,[trip]:config},nextFiles={...files,[trip]:file.getId()};
    // Do not mutate this scan's mappings before the properties write succeeds.
    // A failed write may leave an unreferenced private file; never reset history.
    props.setProperties({TABLE_TRIPS:JSON.stringify(nextConfigs),TABLE_FEED_FILES:JSON.stringify(nextFiles),TABLE_REGISTRY_ID:registry,TABLE_FEED_FOLDER:folderId});
    configs[trip]=config;files[trip]=file.getId();
    report.push({trip,status:'connected'});
   }catch(error){
    const safe=['existing_connection_conflict','ambiguous_reviewed_baseline','state_not_private','state_write_not_verified'];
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
