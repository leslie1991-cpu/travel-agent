// An owner-installed review contains digests and scoped approvals, never trip
// content. There is no migration HTTP action or unreviewed baseline reset.
// Called only while doGet holds the existing script lock.
function tableReviewedMigration_(trip,file,old){
 if(typeof tableInstalledMigration_!=='function')return null;
 const review=tableInstalledMigration_(trip);if(!review)return null;
 if(old.source.manifestDigest===review.afterManifest)return null;
 const props=PropertiesService.getScriptProperties(),originalConfig=props.getProperty('TABLE_TRIPS'),configs=JSON.parse(originalConfig||'{}'),config=tableConfig_(trip);
 if(!config||config.manifestDigest!==review.beforeManifest||old.source.manifestDigest!==review.beforeManifest)throw Error('migration_baseline_changed');
 const layout=tableBatch_(config.workbook,[config.manifestSheet])[config.manifestSheet],layoutDigest=TableFeed.manifestDigest(layout);
 if(layoutDigest===review.beforeManifest)return null; // Prepared, not yet applied.
 if(layoutDigest!==review.afterManifest)throw Error('migration_source_changed');
 const nextConfig=Object.assign({},config,{manifestDigest:review.afterManifest});
 const first=tableReadConfig_(trip,nextConfig),second=tableReadConfig_(trip,nextConfig);
 const candidate=TableFeed.reviewedMigration(first,second,old,review,{publicFlightDetails:tablePolicy_()}),next=TableFeed.state(candidate,old);
 const original=file.getBlob().getDataAsString(),parents=file.getParents();
 if(!parents.hasNext())throw Error('migration_archive_unavailable');
 const folder=parents.next();if(folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('state_not_private');
 const archive=folder.createFile('table-feed-'+trip+'-before-'+review.afterManifest.slice(0,12)+'.json',original,MimeType.PLAIN_TEXT);
 if(archive.getSharingAccess()!==DriveApp.Access.PRIVATE||archive.getBlob().getDataAsString()!==original)throw Error('migration_archive_unverified');
 configs[trip]=nextConfig;const configText=JSON.stringify(configs),stateText=JSON.stringify(next);
 try{
  props.setProperty('TABLE_TRIPS',configText);if(props.getProperty('TABLE_TRIPS')!==configText)throw Error('migration_write_unverified');
  file.setContent(stateText);if(file.getBlob().getDataAsString()!==stateText)throw Error('migration_write_unverified');
 }catch(error){
  props.setProperty('TABLE_TRIPS',originalConfig);file.setContent(original);
  if(props.getProperty('TABLE_TRIPS')!==originalConfig||file.getBlob().getDataAsString()!==original)throw Error('migration_rollback_incomplete');
  throw error;
 }
 return next;
}
