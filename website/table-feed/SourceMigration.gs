// Owner-controlled, digest-bound approvals are data, not reader code. There is
// no migration HTTP action. Called only under the feed's existing script lock.
function tableReviewAuthority_(resource,owner){
 if(resource.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
 const actual=resource.getOwner(),email=actual&&actual.getEmail();
 if(!email||owner&&email!==owner||resource.getEditors().some(user=>user.getEmail()!==email))throw Error('migration_review_authority_invalid');
 return email;
}
function tableReviewFolder_(file){
 const parents=file.getParents(),folders=[];while(parents.hasNext())folders.push(parents.next());
 if(folders.length!==1)throw Error('migration_archive_unavailable');
 const folder=folders[0];if(folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');return folder;
}
function tablePrivateReview_(trip,stateFile,props){
 const folder=tableReviewFolder_(stateFile),name='table-feed-'+trip+'-migration-review.json',found=folder.getFilesByName(name),files=[];
 while(found.hasNext())files.push(found.next());
 if(!files.length)return null;if(files.length!==1)throw Error('ambiguous_migration_review');
 const file=files[0],owner=tableReviewAuthority_(stateFile);tableReviewAuthority_(folder,owner);tableReviewAuthority_(file,owner);
 const text=file.getBlob().getDataAsString();if(text.length>1000000)throw Error('migration_review_too_large');
 const review=TableFeed.validateMigrationReview(JSON.parse(text));if(review.trip!==trip)throw Error('migration_review_wrong_trip');
 const fingerprint=TableFeed.reviewDigest(review),key='TABLE_REVIEW_APPLIED_'+trip;
 return {review,folder,file,text,fingerprint,key,consumed:props.getProperty(key)===fingerprint,owner};
}
function tableReviewUnchanged_(trip,stateFile,props,pending){
 if(!pending)return;
 const fresh=tablePrivateReview_(trip,stateFile,props);
 if(!fresh||fresh.file.getId()!==pending.file.getId()||fresh.text!==pending.text||fresh.owner!==pending.owner)throw Error('migration_review_changed');
}
function tableReviewedMigration_(trip,file,old){
 // Anonymous refresh never consumes a D1 owner credential or pending review.
 if(typeof tableRegistryEnabled_==='function'&&tableRegistryEnabled_())return null;
 const props=PropertiesService.getScriptProperties(),pending=tablePrivateReview_(trip,file,props);
 if(pending&&pending.consumed)return null;
 const review=pending?pending.review:typeof tableInstalledMigration_==='function'?tableInstalledMigration_(trip):null;
 if(!review)return null;TableFeed.validateMigrationReview(review);
 // Retain compatibility with the already deployed, embedded one-off review.
 if(!pending&&old.source.manifestDigest===review.afterManifest&&review.beforeManifest!==review.afterManifest)return null;
 const key='TABLE_REVIEW_APPLIED_'+trip,fingerprint=TableFeed.reviewDigest(review);
 if(props.getProperty(key)===fingerprint)return null;
 const originalConfig=props.getProperty('TABLE_TRIPS'),configs=JSON.parse(originalConfig||'{}'),config=tableConfig_(trip),originalMarker=props.getProperty(key);
 if(!config||config.manifestDigest!==review.beforeManifest||old.source.manifestDigest!==review.beforeManifest||TableFeed.tripSourceDigest(old)!==review.beforeDigest)throw Error('migration_baseline_changed');
 const original=file.getBlob().getDataAsString();
 if(JSON.stringify(JSON.parse(original))!==JSON.stringify(old))throw Error('migration_baseline_changed');
 const layout=tableBatch_(config.workbook,[config.manifestSheet])[config.manifestSheet],layoutDigest=TableFeed.manifestDigest(layout);
 if(review.beforeManifest!==review.afterManifest&&layoutDigest===review.beforeManifest)return null; // Prepared, not yet applied.
 if(layoutDigest!==review.afterManifest)throw Error('migration_source_changed');
 const nextConfig=Object.assign({},config,{manifestDigest:review.afterManifest});
 const first=tableReadConfig_(trip,nextConfig),second=tableReadConfig_(trip,nextConfig);
 // Content-only reviewed changes can retain the same manifest. Do not confuse
 // an unchanged layout with an already-applied approval.
 if(review.beforeManifest===review.afterManifest){
  const a=TableFeed.read(first,{publicFlightDetails:tablePolicy_()}),b=TableFeed.read(second,{publicFlightDetails:tablePolicy_()});
  if(a.sourceRevision===b.sourceRevision&&TableFeed.tripSourceDigest(a)===review.beforeDigest)return null;
 }
 const candidate=TableFeed.reviewedMigration(first,second,old,review,{publicFlightDetails:tablePolicy_()}),next=TableFeed.state(candidate,old);
 tableReviewUnchanged_(trip,file,props,pending);
 if(file.getBlob().getDataAsString()!==original||props.getProperty('TABLE_TRIPS')!==originalConfig||props.getProperty(key)!==originalMarker)throw Error('migration_baseline_changed');
 const folder=pending?pending.folder:tableReviewFolder_(file);
 // Both approval provenance and the full original state survive replacement of
 // the pending review. Names include content/review digests, not just layout.
 const records=[['before-'+review.afterDigest.slice(0,12),original],['review-'+fingerprint.slice(0,12),JSON.stringify(review)]];
 for(const record of records){
  const archive=folder.createFile('table-feed-'+trip+'-'+record[0]+'.json',record[1],MimeType.PLAIN_TEXT);
  if(archive.getSharingAccess()!==DriveApp.Access.PRIVATE||archive.getBlob().getDataAsString()!==record[1])throw Error('migration_archive_unverified');
 }
 tableReviewUnchanged_(trip,file,props,pending);
 if(file.getBlob().getDataAsString()!==original||props.getProperty('TABLE_TRIPS')!==originalConfig||props.getProperty(key)!==originalMarker)throw Error('migration_baseline_changed');
 configs[trip]=nextConfig;const configText=JSON.stringify(configs),stateText=JSON.stringify(next);
 try{
  props.setProperty('TABLE_TRIPS',configText);if(props.getProperty('TABLE_TRIPS')!==configText)throw Error('migration_write_unverified');
  file.setContent(stateText);if(file.getBlob().getDataAsString()!==stateText)throw Error('migration_write_unverified');
  props.setProperty(key,fingerprint);if(props.getProperty(key)!==fingerprint)throw Error('migration_write_unverified');
 }catch(error){
  props.setProperty('TABLE_TRIPS',originalConfig);file.setContent(original);
  if(originalMarker===null)props.deleteProperty(key);else props.setProperty(key,originalMarker);
  if(props.getProperty('TABLE_TRIPS')!==originalConfig||file.getBlob().getDataAsString()!==original||props.getProperty(key)!==originalMarker)throw Error('migration_rollback_incomplete');
  throw error;
 }
 return next;
}

// Private manual operation. A closure-held permit authorizes only the exact
// reviewed physical read; real D1 packets and read timestamps remain unchanged.
var TableReviewedRoute_=(function(){
 let permit=null;
 const check=(ok,code='migration_baseline_changed')=>{if(!ok)throw Error(code);};
 const same=(a,b)=>TableFeed.digest(a)===TableFeed.digest(b);
 const keys=['sourceFormat','workbook','registry','manifestSheet','tablePrefix','manifestDigest','finance'];
 const config=route=>Object.fromEntries(keys.map(key=>[key,route[key]]));
 const text=file=>file.getBlob().getDataAsString();
 const exact=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===names.slice().sort().join();
 function privateFile(file,owner){tableReviewAuthority_(file,owner);return file;}
 function named(folder,name,owner){const found=folder.getFilesByName(name),files=[];while(found.hasNext()){files.push(found.next());check(files.length<=1,'ambiguous_migration_stage');}return files.length?privateFile(files[0],owner):null;}
 function archive(folder,name,raw,owner){const existing=named(folder,name,owner);if(existing){check(text(existing)===raw,'migration_archive_changed');return existing;}const file=folder.createFile(name,raw,MimeType.PLAIN_TEXT);privateFile(file,owner);check(text(file)===raw,'migration_archive_unverified');return file;}
 function metadata(trip,revision){const value=tableRegistryAuthorityMetadata_(revision),route=value.routes.find(route=>route.trip===trip),record=value.trips.find(record=>record.key===trip);check(route&&record&&record.recordType==='trip'&&record.spreadsheet===route.workbook,'migration_route_missing');return {value,route,record};}
 function scheduling(trip,root,reviewedPin){
  const props=PropertiesService.getScriptProperties(),scope=props.getProperty('TABLE_SCHEDULING_TRIPS'),inactive={history:[],actors:[],authority:{enabled:false,editors:[],actors:[],physicalNames:[]}};
  if(scope!==null){let trips;try{trips=JSON.parse(scope);}catch{throw Error('schedule_scope_invalid');}check(Array.isArray(trips)&&trips.length<=100&&new Set(trips).size===trips.length&&trips.every(v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(v)),'schedule_scope_invalid');if(!trips.includes(trip))return inactive;}
  const editors=typeof tableScheduleEditors_==='function'?tableScheduleEditors_():null;if(!editors)return inactive;
  const history=tableScheduleHistory_(root.workbook),actors=tableScheduleActors_(trip,editors);TableFeed.schedulePin(root.manifestDigest,history,trip,actors);
  let physicalNames=[];if(reviewedPin!==undefined){
   const layout=tableBatch_(root.workbook,[root.manifestSheet])[root.manifestSheet],description=TableFeed.describe(layout,reviewedPin);
   check(description.manifest.physical,'schedule_layout_invalid');
   physicalNames=[...Object.keys(description.manifest.physical.groups).map(name=>root.tablePrefix+name),root.manifestSheet,'Schedule History'];tableScheduleGuard_(root.workbook,physicalNames,editors);
  }
  return {history,actors:history.length?actors:[],authority:{enabled:true,editors,actors,physicalNames}};
 }
 function assertPending(trip,file,props,pending,binding){const current=RegistryRouteAuthority_.owner(file);if(binding)check(same(current.binding,binding),'migration_authority_changed');tableReviewUnchanged_(trip,file,props,pending);}
 function allowed(trip,next,authority,context){
  check(context===permit&&permit&&trip===permit.trip,'migration_read_denied');
  assertPending(trip,permit.file,permit.props,permit.pending,permit.binding);
  check(text(permit.file)===permit.original&&permit.props.getProperty(permit.pending.key)===permit.marker&&tablePolicy_()===permit.policy);
  check(authority.revision===permit.revision&&same(authority.route,permit.root)&&same(next,permit.next)&&same({...next,manifestDigest:permit.root.manifestDigest},permit.root),'migration_read_denied');
  check(same(scheduling(trip,permit.root,permit.next.manifestDigest),permit.scheduling),'schedule_history_changed');return true;
 }
 function run(trip){
  check(typeof trip==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(trip),'invalid_request');
  const file=tableFeedFile_(trip),auth=RegistryRouteAuthority_.owner(file),props=auth.props,pending=tablePrivateReview_(trip,file,props);
  check(pending,'migration_review_missing');check(pending.owner===auth.binding.administrator,'migration_administrator_required');
  const folder=pending.folder,prefix='table-feed-'+trip+'-route-'+pending.fingerprint,stageName=prefix+'-stage.json';
  let stageFile=named(folder,stageName,pending.owner),stage,newlyStaged=false;
  if(!stageFile){
   if(pending.consumed)return null;
   const original=text(file),old=JSON.parse(original);TableFeed.validateSourceState(old);TableFeed.response(old,trip);
   const current=metadata(trip),root=config(current.route),review=pending.review;let journal=scheduling(trip,root);
   check(root.registry===auth.binding.registry&&old.trip===trip&&old.source.workbook===root.workbook&&old.source.manifestDigest===review.beforeManifest&&TableFeed.tripSourceDigest(old)===review.beforeDigest);
   const effective=journal.history.length?TableFeed.schedulePin(root.manifestDigest,journal.history,trip,journal.actors):root.manifestDigest;check(effective===review.beforeManifest);
   // A previously visited root can reactivate a retained suffix. Prove the
   // normal reader will stay at this reviewed pin without resetting history.
   if(journal.history.length)check(TableFeed.schedulePin(review.afterManifest,journal.history,trip,journal.actors)===review.afterManifest,'migration_journal_root_conflict');
   const layout=tableBatch_(root.workbook,[root.manifestSheet])[root.manifestSheet],layoutDigest=TableFeed.manifestDigest(layout);
   if(review.beforeManifest!==review.afterManifest&&layoutDigest===review.beforeManifest)return null;
   check(layoutDigest===review.afterManifest,'migration_source_changed');journal=scheduling(trip,root,review.afterManifest);
   const next={...root,manifestDigest:review.afterManifest},marker=props.getProperty(pending.key),policy=tablePolicy_(),mapping=props.getProperty('TABLE_FEED_FILES');
   permit={trip,file,props,pending,binding:auth.binding,original,root,next,revision:current.value.revision,marker,policy,scheduling:journal};
   let first,second,candidate;
   try{first=tableReadConfig_(trip,next,null,permit);second=tableReadConfig_(trip,next,null,permit);candidate=TableFeed.reviewedMigration(first,second,old,review,{publicFlightDetails:policy});allowed(trip,next,{revision:current.value.revision,route:root},permit);}finally{permit=null;}
   const before=archive(folder,prefix+'-before.json',original,pending.owner),reviewArchive=archive(folder,prefix+'-review.json',pending.text,pending.owner),candidateName=prefix+'-candidate.json',priorCandidate=named(folder,candidateName,pending.owner);
   let candidateState=TableFeed.state(candidate,old);
   if(priorCandidate){const saved=JSON.parse(text(priorCandidate));TableFeed.validateSourceState(saved);check(same({...saved,checkedAt:candidateState.checkedAt,changedAt:candidateState.changedAt},candidateState),'migration_archive_changed');candidateState=saved;}
   const after=archive(folder,candidateName,JSON.stringify(candidateState),pending.owner);
   const intent={attempt:Utilities.getUuid(),binding:auth.binding,trip,workbook:root.workbook,beforeRoute:current.route,afterRoute:{...current.route,manifestDigest:review.afterManifest},review,history:journal.history,actors:journal.actors,evidence:{beforeStateDigest:TableFeed.digest(old),afterStateDigest:TableFeed.digest(candidateState),firstReadDigest:TableFeed.digest(first),secondReadDigest:TableFeed.digest(second),reviewDigest:pending.fingerprint,reviewOwner:pending.owner,reviewFile:pending.file.getId(),stagedBeforeFile:before.getId(),stagedAfterFile:after.getId()}};
   intent.requestDigest=TableFeed.digest(Object.fromEntries(Object.entries(intent).filter(([key])=>key!=='attempt')));
   stage={v:1,trip,stateFile:file.getId(),reviewFile:pending.file.getId(),reviewArchive:reviewArchive.getId(),fingerprint:pending.fingerprint,beforeFile:before.getId(),candidateFile:after.getId(),intent,expectedRevision:current.value.revision,originalMarker:marker,policy,mapping,scheduling:journal.authority};
   assertPending(trip,file,props,pending,auth.binding);check(text(file)===original&&props.getProperty(pending.key)===marker&&tableFeedFile_(trip).getId()===file.getId()&&tablePolicy_()===policy);metadata(trip,current.value.revision);
   stageFile=archive(folder,stageName,JSON.stringify(stage),pending.owner);newlyStaged=true;
  }
  const stageText=text(stageFile);stage=JSON.parse(stageText);
  check(exact(stage,['v','trip','stateFile','reviewFile','reviewArchive','fingerprint','beforeFile','candidateFile','intent','expectedRevision','originalMarker','policy','mapping','scheduling'])&&stage.v===1&&stage.trip===trip&&stage.stateFile===file.getId()&&stage.reviewFile===pending.file.getId()&&stage.fingerprint===pending.fingerprint&&same(stage.intent.review,pending.review)&&same(stage.intent.binding,auth.binding),'migration_stage_changed');
  const beforeFile=privateFile(DriveApp.getFileById(stage.beforeFile),pending.owner),candidateFile=privateFile(DriveApp.getFileById(stage.candidateFile),pending.owner),beforeText=text(beforeFile),candidateText=text(candidateFile),old=JSON.parse(beforeText),candidate=JSON.parse(candidateText);
  privateFile(DriveApp.getFileById(stage.reviewArchive),pending.owner);check(text(DriveApp.getFileById(stage.reviewArchive))===pending.text,'migration_archive_changed');
  TableFeed.validateSourceState(old);TableFeed.validateSourceState(candidate);
  const intent=stage.intent,{requestDigest,attempt,...digestBody}=intent;
  check(typeof attempt==='string'&&/^[A-Za-z0-9-]{16,80}$/.test(attempt)&&TableFeed.digest(digestBody)===requestDigest&&intent.evidence.beforeStateDigest===TableFeed.digest(old)&&intent.evidence.afterStateDigest===TableFeed.digest(candidate)&&intent.evidence.stagedBeforeFile===stage.beforeFile&&intent.evidence.stagedAfterFile===stage.candidateFile&&intent.evidence.reviewFile===stage.reviewFile&&intent.evidence.reviewDigest===pending.fingerprint,'migration_stage_changed');
  const finalKey='TABLE_ROUTE_FINAL_'+trip+'_'+requestDigest;
  function knownFinal(){const raw=props.getProperty(finalKey);if(raw===null)return null;let record;try{record=JSON.parse(raw);}catch{throw Error('migration_stage_changed');}check(exact(record,['file','digest','attempt'])&&record.attempt===attempt,'migration_stage_changed');const saved=privateFile(DriveApp.getFileById(record.file),pending.owner),rawText=text(saved);check(TableFeed.digest(JSON.parse(rawText))===record.digest,'migration_archive_changed');return {raw:rawText,state:JSON.parse(rawText)};}
  function stable(){
   assertPending(trip,file,props,pending,auth.binding);check(text(stageFile)===stageText&&text(beforeFile)===beforeText&&text(candidateFile)===candidateText&&tableFeedFile_(trip).getId()===stage.stateFile&&tablePolicy_()===stage.policy,'migration_stage_changed');
   check(same(scheduling(trip,config(intent.beforeRoute),intent.afterRoute.manifestDigest),{history:intent.history,actors:intent.actors,authority:stage.scheduling}),'schedule_history_changed');
   let final=knownFinal();const current=text(file);
   if(current!==beforeText&&(!final||current!==final.raw)){
    // A crash after advancing the final pointer must still recognize the prior
    // exact archived state of this operation, without adopting arbitrary edits.
    let revision;try{revision=JSON.parse(current).source.registryAuthority.revision;}catch{throw Error('migration_baseline_changed');}
    check(Number.isSafeInteger(revision)&&revision>=0,'migration_baseline_changed');const prior=named(folder,prefix+'-final-'+revision+'.json',pending.owner);
    check(prior&&text(prior)===current,'migration_baseline_changed');final={raw:current,state:JSON.parse(current)};
   }
   check(current===beforeText||final&&current===final.raw,'migration_baseline_changed');
   check(props.getProperty(pending.key)===stage.originalMarker||props.getProperty(pending.key)===pending.fingerprint,'migration_baseline_changed');return final;
  }
  stable();let expectedRevision=stage.expectedRevision;
  if(!newlyStaged){
   const current=metadata(trip);check(same(current.route,intent.beforeRoute)||same(current.route,intent.afterRoute),'migration_route_superseded');
   if(same(current.route,intent.beforeRoute)){
    // The first request may never have reached D1. Refresh proof before any
    // potentially new CAS, while retaining the immutable original intent.
    const root=config(current.route),next={...root,manifestDigest:pending.review.afterManifest},journal={history:intent.history,actors:intent.actors,authority:stage.scheduling};
    if(journal.history.length)check(TableFeed.schedulePin(next.manifestDigest,journal.history,trip,journal.actors)===next.manifestDigest,'migration_journal_root_conflict');
    permit={trip,file,props,pending,binding:auth.binding,original:text(file),root,next,revision:current.value.revision,marker:props.getProperty(pending.key),policy:stage.policy,scheduling:journal};
    let first,second,fresh;
    try{first=tableReadConfig_(trip,next,null,permit);second=tableReadConfig_(trip,next,null,permit);fresh=TableFeed.reviewedMigration(first,second,old,pending.review,{publicFlightDetails:stage.policy});allowed(trip,next,{revision:current.value.revision,route:root},permit);}finally{permit=null;}
    archive(folder,prefix+'-retry-'+current.value.revision+'-'+TableFeed.digest(first).slice(0,12)+'.json',JSON.stringify({v:1,attempt,expectedRevision:current.value.revision,firstReadDigest:TableFeed.digest(first),secondReadDigest:TableFeed.digest(second),firstRetrievedAt:first.retrievedAt,secondRetrievedAt:second.retrievedAt,candidate:TableFeed.state(fresh,old)}),pending.owner);
    stable();metadata(trip,current.value.revision);expectedRevision=current.value.revision;
   }
  }
  // Identical retry is safe even if a later Registry head exists. Never restore
  // D1 after a lost acknowledgement or any Drive/property failure.
  const ack=RegistryRouteAuthority_.commit(file,intent,expectedRevision);
  check(same(ack.route,intent.afterRoute),'migration_route_superseded');
  archive(folder,prefix+'-ack-'+ack.revision+'.json',JSON.stringify({revision:ack.revision,sourceDigest:ack.sourceDigest,receipt:ack.receipt,route:ack.route}),pending.owner);
  const head=metadata(trip,ack.revision);check(same(head.route,intent.afterRoute),'migration_route_superseded');
  stable();
  const root=config(head.route),first=tableReadConfig_(trip,root);stable();const second=tableReadConfig_(trip,root);stable();const accepted=TableFeed.reviewedMigration(first,second,old,pending.review,{publicFlightDetails:stage.policy});
  check(first.registryAuthority?.revision===ack.revision&&second.registryAuthority?.revision===ack.revision,'table_registry_stale');
  const previous=stable(),next=TableFeed.state(accepted,previous?previous.state:old),finalName=prefix+'-final-'+ack.revision+'.json',existing=named(folder,finalName,pending.owner);
  let finalText=JSON.stringify(next),finalFile;
  if(existing){const saved=JSON.parse(text(existing));TableFeed.validateSourceState(saved);check(saved.sourceRevision===next.sourceRevision&&saved.revision===next.revision&&saved.publicFlightDetails===next.publicFlightDetails,'migration_archive_changed');finalFile=existing;finalText=text(existing);}else finalFile=archive(folder,finalName,finalText,pending.owner);
  stable();metadata(trip,ack.revision);
  const finalPointer=JSON.stringify({file:finalFile.getId(),digest:TableFeed.digest(JSON.parse(finalText)),attempt});props.setProperty(finalKey,finalPointer);check(props.getProperty(finalKey)===finalPointer,'migration_write_unverified');
  // There is deliberately no catch/rollback: an accepted route or a successfully
  // written successor state must not be undone by a later acknowledgement error.
  function completionFence(marker){
   stable();check(text(file)===finalText&&props.getProperty(pending.key)===marker,'migration_write_unverified');
   metadata(trip,ack.revision);
   stable();check(text(file)===finalText&&props.getProperty(pending.key)===marker,'migration_write_unverified');
  }
  stable();const markerBeforeWrite=props.getProperty(pending.key);file.setContent(finalText);check(text(file)===finalText,'migration_write_unverified');
  // A successful Drive write may race an owner/review/property change. Fence
  // the complete authority again before consuming the review and on completion.
  completionFence(markerBeforeWrite);
  props.setProperty(pending.key,pending.fingerprint);check(props.getProperty(pending.key)===pending.fingerprint,'migration_write_unverified');
  completionFence(pending.fingerprint);
  return JSON.parse(finalText);
 }
 return {run,allowed};
})();
function tableReviewedReadAllowed_(trip,config,authority,context){return TableReviewedRoute_.allowed(trip,config,authority,context);}
// Run manually as the private feed owner; never dispatched by doGet/doPost.
function applyTableReviewedMigration_(trip){
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('busy');
 try{return TableReviewedRoute_.run(trip);}finally{lock.releaseLock();}
}
