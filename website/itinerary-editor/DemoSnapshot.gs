// Read-only authenticated synthetic-demo snapshot. No configuration or writes.
function getDemoSnapshot(request){
 editorOwner_();
 editorHttpExact_(request,['v','trip']);
 if(request.v!==1||request.trip!=='demo')throw Error('invalid_request');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('snapshot_busy');
 try{
  editorOwner_();const book=editorBook_('demo');
  if(!book.table||book.entity||book.structural||book.trip!=='demo')throw Error('demo_snapshot_not_ready');
  editorImmediateGuard_(book);
  const rows=editorRows_(book),result=TableSchedule.publicSnapshot(rows,{now:Date.now(),publicFlightDetails:book.policy});
  editorOwner_();editorImmediateGuard_(book);
  if(TableSchedule.digest(editorRows_(book))!==result.sourceRevision)throw Error('snapshot_source_changed');
  return result;
 }finally{lock.releaseLock();}
}
