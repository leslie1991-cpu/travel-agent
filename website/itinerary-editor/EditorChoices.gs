// Authenticated read-only slot checks for the existing isolated demo adapter.
function getImmediateChoices(request){
 editorOwner_();
 editorHttpExact_(request,['v','trip','before','id','minutes']);
 if(request.v!==1||request.trip!=='demo'||typeof request.before!=='string'||!/^[a-f0-9]{64}$/.test(request.before)||typeof request.id!=='string'||request.id.length<1||request.id.length>160||!Number.isSafeInteger(request.minutes)||request.minutes<1||request.minutes>1439)throw Error('invalid_choices_request');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('choices_busy');
 try{
  editorOwner_();const book=editorBook_(request.trip);
  if(!book.table||book.entity||book.structural||book.trip!=='demo')throw Error('choices_adapter_unavailable');
  editorImmediateGuard_(book);
  const rows=editorRows_(book),model=editorAdapter_(book).describe(rows);
  if(model.sourceRevision!==request.before)throw Error('choices_source_changed');
  const stop=model.stops.find(value=>value.id===request.id);
  if(!stop||!stop.canEdit||model.fixed.includes(request.id))throw Error('choices_stop_read_only');
  const result=TableSchedule.choices(rows,request.id,request.minutes,Date.now());
  editorOwner_();editorImmediateGuard_(book);
  if(ImmediateSchedule.digest(editorRows_(book))!==request.before)throw Error('choices_source_changed');
  return result;
 }finally{lock.releaseLock();}
}
