// Authenticated read-only slot checks for isolated demo or coordinated compact sources.
function getImmediateChoices(request){
 editorScheduleAccess_(request&&request.trip);
 editorHttpExact_(request,['v','trip','before','id','minutes']);
 if(request.v!==1||typeof request.trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(request.trip)||typeof request.before!=='string'||!/^[a-f0-9]{64}$/.test(request.before)||typeof request.id!=='string'||request.id.length<1||request.id.length>160||!Number.isSafeInteger(request.minutes)||request.minutes<1||request.minutes>1439)throw Error('invalid_choices_request');
 const lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw Error('choices_busy');
 try{
  editorScheduleAccess_(request&&request.trip);const book=editorBook_(request.trip);
  if(!book.structural&&(!book.table||book.entity||book.trip!=='demo'))throw Error('choices_adapter_unavailable');
  if(book.structural&&(typeof EntityStructural==='undefined'||typeof EntityStructural.planner.choices!=='function'))throw Error('choices_adapter_unavailable');
  editorImmediateGuard_(book);
  const rows=editorRows_(book),model=editorAdapter_(book).describe(rows);
  if(model.sourceRevision!==request.before)throw Error('choices_source_changed');
  const stop=model.stops.find(value=>value.id===request.id);
  if(!stop||!stop.canEdit||model.fixed.includes(request.id))throw Error('choices_stop_read_only');
  const result=book.structural?EntityStructural.planner.choices(rows,request.id,request.minutes,{now:Date.now(),publicFlightDetails:book.policy}):TableSchedule.choices(rows,request.id,request.minutes,Date.now());
  if(!result||result.v!==1||result.trip!==request.trip||result.id!==request.id||result.minutes!==request.minutes||result.sourceRevision!==request.before||!Array.isArray(result.dates))throw Error('choices_source_changed');
  editorScheduleAccess_(request&&request.trip);editorImmediateGuard_(book);
  const next=editorRows_(book),revision=book.structural?EntityStructural.source.read(next,{publicFlightDetails:book.policy}).sourceRevision:ImmediateSchedule.digest(next);
  if(revision!==request.before)throw Error('choices_source_changed');
  return result;
 }finally{lock.releaseLock();}
}
