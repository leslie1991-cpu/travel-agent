// Isolated table-format feed. Publishes public data only; never writes Sheets.
function tableFeedFile_(trip){
 const props=PropertiesService.getScriptProperties(),files=JSON.parse(props.getProperty('TABLE_FEED_FILES')||'{}');
 if(!files[trip])throw Error('not_ready');
 const file=DriveApp.getFileById(files[trip]);if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
 return file;
}
function doGet(event){
 if(typeof emilieDeploymentProbe_==='function'&&event&&event.parameter&&event.parameter.deployment!==undefined)return emilieDeploymentProbe_(event);
 let reply;
 try{
  const p=event?.parameter;
  if(p&&p.catalog!==undefined){
   const all=event.parameters;
   if(p.v!=='1'||p.catalog!=='1'||Object.keys(p).sort().join()!=='catalog,v'||all&&(Object.keys(all).sort().join()!=='catalog,v'||Object.keys(all).some(key=>!Array.isArray(all[key])||all[key].length!==1||all[key][0]!==p[key])))throw Error('invalid_request');
   return ContentService.createTextOutput(JSON.stringify(tableSiteCatalog_())).setMimeType(ContentService.MimeType.JSON);
  }
  if(p?.trip&&typeof tablePublicDrafts_==='function'&&tablePublicDrafts_().includes(p.trip))return tablePublicDraft_(event);
  if(!p||Object.keys(p).some(k=>!['v','trip','revision','capabilities'].includes(k))||p.v!=='1'||p.revision!==undefined&&!/^[a-f0-9]{64}$/.test(p.revision)||!tableConfig_(p.trip)||p.capabilities!==undefined&&(p.capabilities!=='1'||p.revision!==undefined))throw Error('invalid_request');
  if(p.capabilities==='1'){
   reply={v:1,ok:true,trip:p.trip,capabilities:{sheetServices:typeof tableServiceCapability_==='function'?tableServiceCapability_():false}};
   if(typeof tableInstalledMigration_==='function'&&tableInstalledMigration_(p.trip))reply.capabilities.reviewedSourceMigration='reviewed-source-migration-v1';
   if(typeof tablePrivateReview_==='function')reply.capabilities.privateSourceReviews='private-source-reviews-v1';
   if(typeof tableScheduleRefresh_==='function'&&typeof TableFeed.scheduleAccept==='function')reply.capabilities.structuralScheduling='compact-structural-v2';
   return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
  }
  const lock=LockService.getScriptLock();if(!lock.tryLock(1000))throw Error('busy');
  try{
   const file=tableFeedFile_(p.trip),old=JSON.parse(file.getBlob().getDataAsString());
   TableFeed.response(old,p.trip);
   TableFeed.validateSourceState(old);
   const scheduled=typeof tableScheduleRefresh_==='function'?tableScheduleRefresh_(p.trip,file,old):null;
   if(scheduled)return ContentService.createTextOutput(JSON.stringify(TableFeed.response(scheduled,p.trip,p.revision))).setMimeType(ContentService.MimeType.JSON);
   const migrated=typeof tableReviewedMigration_==='function'?tableReviewedMigration_(p.trip,file,old):null;
   if(migrated)return ContentService.createTextOutput(JSON.stringify(TableFeed.response(migrated,p.trip,p.revision))).setMimeType(ContentService.MimeType.JSON);
   const age=Date.now()-Date.parse(old.checkedAt);
   if(Number.isFinite(age)&&age>=0&&age<60000&&old.publicFlightDetails===tablePolicy_())return ContentService.createTextOutput(JSON.stringify(TableFeed.response(old,p.trip,p.revision))).setMimeType(ContentService.MimeType.JSON);
   const first=tableRead_(p.trip,old.source),second=tableRead_(p.trip,old.source);
   const candidate=TableFeed.prepare(first,second,old,{publicFlightDetails:tablePolicy_()});
   const next=TableFeed.state(candidate,old);reply=TableFeed.response(next,p.trip,p.revision);
   file.setContent(JSON.stringify(next));
   if(file.getBlob().getDataAsString()!==JSON.stringify(next))throw Error('state_write_not_verified');
  }finally{lock.releaseLock();}
 }catch(error){const safe=['invalid_request','not_ready','state_not_private','source_changed','busy','state_write_not_verified'];reply={v:1,ok:false,error:safe.includes(error.message)?error.message:'validation_blocked'};}
 return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}
// Operator-only bootstrap. The file must be a separately reviewed table baseline.
function setupTableFeed_(trip,baselineFileId,folderId){
 if(!tableConfig_(trip))throw Error('not_configured');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{
  const props=PropertiesService.getScriptProperties(),files=JSON.parse(props.getProperty('TABLE_FEED_FILES')||'{}');if(files[trip])throw Error('Already initialized; never reset history');
  const baseline=DriveApp.getFileById(baselineFileId),folder=DriveApp.getFolderById(folderId);
  if(baseline.getSharingAccess()!==DriveApp.Access.PRIVATE||folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
  const next=TableFeed.state(TableFeed.prepare(tableRead_(trip),tableRead_(trip),JSON.parse(baseline.getBlob().getDataAsString()),{publicFlightDetails:tablePolicy_()}));
  TableFeed.response(next,trip);
  const file=folder.createFile('table-feed-'+trip+'.json',JSON.stringify(next),MimeType.PLAIN_TEXT);
  if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
  files[trip]=file.getId();props.setProperty('TABLE_FEED_FILES',JSON.stringify(files));
  if(!props.getProperty('TABLE_FEED_FOLDER'))props.setProperty('TABLE_FEED_FOLDER',folderId);
 }finally{lock.releaseLock();}
}
