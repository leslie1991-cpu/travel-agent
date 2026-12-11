// Anonymous family deployment only. Owner administration stays in its separate
// USER_ACCESSING deployment; this package exposes immediate scheduling only.
function familyScheduleCall_(call){
  try{editorScheduleAccess_();return call();}
  catch(_){throw Error('Schedule editing is unavailable. Retry the same save if its result was not confirmed.');}
}
function familyScheduleRequest_(action,request){
  const input=editorHttpRequest_({postData:{type:'application/json',contents:JSON.stringify({v:1,action:action,request:request})}});
  editorScheduleAccess_(input.request.trip);return input.request;
}
function getImmediateEditor(trip){return familyScheduleCall_(function(){
  if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw Error('invalid_request');
  editorScheduleAccess_(trip);return getImmediateEditor_(trip);
});}
function getImmediateChoices(request){return familyScheduleCall_(function(){return getImmediateChoices_(familyScheduleRequest_('timeChoices',request));});}
function saveImmediateEditor(request){return familyScheduleCall_(function(){return saveImmediateEditor_(familyScheduleRequest_(request&&request.action&&request.action.kind==='undo'?'undo':'apply',request));});}
function cancelImmediateEditor(request){return familyScheduleCall_(function(){return cancelImmediateEditor_(familyScheduleRequest_(request&&request.action&&request.action.kind==='undo'?'undo':'apply',request));});}
function doGet(e) {
  let embedded=false;
  try {
    editorScheduleAccess_();
    const p=e&&e.parameter||{},all=e&&e.parameters;
    if(Object.keys(p).some(key=>!['trip','stop','intent','lang','embed','bridge','parent'].includes(key))||p.embed!==undefined&&p.embed!=='1'||all&&Object.values(all).some(values=>!Array.isArray(values)||values.length!==1))throw Error('invalid_request');
    embedded=p.embed==='1';
    const bridge=p.bridge!==undefined||p.parent!==undefined;
    if(bridge&&(!embedded||!/^[-a-f0-9]{36}$/.test(p.bridge||'')||!['https://go.emilie-travel.workers.dev','https://go.liftnest.workers.dev','https://atlas.liftnest.workers.dev','http://127.0.0.1:8082'].includes(p.parent)||!['time','skip','restore','batch'].includes(p.intent)||p.intent!=='batch'&&(typeof p.stop!=='string'||!p.stop)||p.intent==='batch'&&p.stop!==undefined&&p.stop!==''))throw Error('invalid_request');
    const trip=p.trip;
    if(typeof trip!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(trip))throw Error('invalid_request');
    const properties=editorScheduleAccess_(trip),book=editorBook_(trip);
    if(!book.structural||!editorImmediateEnabled_(properties,trip))throw Error('family_unavailable');
    editorImmediateGuard_(book);
    const page=HtmlService.createTemplateFromFile('ImmediateEditor');page.trip=trip;
    page.initialStop=typeof p.stop==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(p.stop)?p.stop:'';
    page.initialIntent=['time','skip','restore','batch'].includes(p.intent)?p.intent:'time';
    page.initialLang=p.lang==='zh'?'zh':'en';
    page.embedded=embedded;
    page.bridgeToken=bridge?p.bridge:'';page.parentOrigin=bridge?p.parent:'';
    const output=page.evaluate().setTitle('Emilie Travel · Adjust schedule');
    return page.embedded?output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL):output;
  }catch(_){
    // Neither Google/source errors nor private configuration reach the browser.
    const output=HtmlService.createHtmlOutput('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emilie Travel</title><p>Schedule editing is unavailable. Please try again later.</p><p>暂时无法调整行程，请稍后再试。</p>');
    return embedded?output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL):output;
  }
}
function doPost(e) {
  try{editorScheduleAccess_();}catch(_){return editorHttpJson_({v:1,ok:false,error:'unavailable'});}
  let input;
  try{
    input=editorHttpRequest_(e);
    if(!['getEditor','choices','timeChoices','apply','undo'].includes(input.action))throw Error('invalid_request');
  }catch(_){return editorHttpJson_({v:1,ok:false,error:'invalid_request'});}
  try{
    const trip=input.trip||(input.request&&input.request.trip);editorScheduleAccess_(trip);
    let result;
    if(input.action==='getEditor')result=getImmediateEditor(trip);
    else if(input.action==='timeChoices')result=getImmediateChoices(input.request);
    else if(input.action==='choices'){
      const model=getImmediateEditor(trip);
      result={sourceRevision:model.sourceRevision,mode:model.mode,fixed:model.fixed,stops:model.stops,plan:model.plan,...(model.evidenceMode?{evidenceMode:model.evidenceMode}:{}),...(Array.isArray(model.warnings)?{warnings:model.warnings}:{})};
    }else result=saveImmediateEditor(input.request);
    return editorHttpJson_({v:1,ok:true,result});
  }catch(_){return editorHttpJson_({v:1,ok:false,error:'operation_failed',retrySameRequest:input.action==='apply'||input.action==='undo'});}
}
