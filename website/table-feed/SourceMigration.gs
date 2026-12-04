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
