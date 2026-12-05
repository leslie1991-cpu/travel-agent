const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {fixture}=require('./test-schedule-source.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
const directory=path.resolve(__dirname,'../itinerary-editor');
execFileSync(process.execPath,[path.join(directory,'build.cjs')],{stdio:'pipe'});
function harness(flexible=false,input){
 const state={source:input??(flexible?require('./test-schedule-flex.cjs').fixture():fixture()),history:[['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)']],active:'first@example.invalid',effective:'first@example.invalid',locked:false,batches:[],failure:'',formula:false};
 const props={EDITOR_EDITORS:'["first@example.invalid","second@example.invalid"]',EDITOR_TRIPS:'["example"]',EDITOR_PUBLIC_FLIGHT_DETAILS:'true',EDITOR_IMMEDIATE_ENABLED:'true',EDITOR_GRID_POLICY:'coordinator-only'};
 const protection={getDescription:()=> 'Emilie Travel coordinated scheduling',isWarningOnly:()=>false,canDomainEdit:()=>false,getUnprotectedRanges:()=>[],getEditors:()=>JSON.parse(props.EDITOR_EDITORS).map(email=>({getEmail:()=>email}))};
 const tab=name=>({getSheetId:()=>name==='Website Data'?1:2,getLastRow:()=>name==='Website Data'?state.source.length:state.history.length,getProtections:()=>[protection]});
 const registry=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],['example','TEST','Example','示例','','UTC','synthetic-workbook-id-12345']];
 const context=vm.createContext({Intl,Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,value)=>Array.from(crypto.createHash('sha256').update(value).digest()),getUuid:()=>crypto.randomUUID()},
  PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},
  Session:{getActiveUser:()=>({getEmail:()=>state.active}),getEffectiveUser:()=>({getEmail:()=>state.effective})},
  SpreadsheetApp:{ProtectionType:{SHEET:'SHEET'},openById:()=>({getSheetByName:tab})},
  LockService:{getScriptLock:()=>({tryLock:()=>{if(state.locked)return false;state.locked=true;return true;},releaseLock:()=>{state.locked=false;}})}
 });
 context.Sheets={Spreadsheets:{Values:{
  get:(id,range)=>({values:clone(range.includes('Trip Registry')?registry:range.includes('Website Data')?state.source:state.history)}),
  append:({values},id,range,options)=>{assert.equal(range,"'Schedule History'!A:F");assert.equal(options.valueInputOption,'RAW');state.history.push(...clone(values));if(state.failure==='prepare-after'){state.failure='';throw new Error('Timeout after preparation');}return {};},
  batchGet:(id,options)=>{assert.equal(options.valueRenderOption,'FORMULA');return {valueRanges:options.ranges.map(()=>({values:[[state.formula?'=PROTECTED()':'literal']]}))};}
 },batchUpdate:({requests})=>{
  assert.equal(state.locked,true,'All journal/source commits use the writer lock');
  const source=clone(state.source),history=clone(state.history);
  for(const request of requests){assert.deepEqual(Object.keys(request),['updateCells']);const update=request.updateCells;assert.equal(update.fields,'userEnteredValue');
   const rows=update.range.sheetId===1?source:history,row=update.range.startRowIndex,column=update.range.startColumnIndex;
   for(const [offset,cell] of update.rows[0].values.entries()){const value=cell.userEnteredValue;assert.ok(!Object.hasOwn(value,'formulaValue'));while(rows[row].length<=column+offset)rows[row].push('');rows[row][column+offset]=value.stringValue??value.numberValue??value.boolValue;}
  }
  if(requests.some(request=>request.updateCells.range.sheetId===1))assert.ok(requests.some(request=>request.updateCells.range.sheetId===2),'Source and committed history must share one atomic batch');
  if(state.failure==='commit-before'){state.failure='';throw new Error('Timeout before batch');}
  state.source=source;state.history=history;state.batches.push(clone(requests));
  if(state.failure==='commit-after'){state.failure='';throw new Error('Timeout after batch');}
  return {};
 }}};
 vm.runInContext(fs.readFileSync(path.join(directory,'generated/Schedule.gs'),'utf8'),context);
 vm.runInContext(fs.readFileSync(path.join(directory,'Code.gs'),'utf8'),context);
 return {state,props,protection,context};
}
function request(h,id='synthetic-service-attempt-001') {return {v:1,trip:'example',attempt:id,before:digest(h.state.source),action:{kind:'apply',operations:[{id:'stop-0-0',kind:'time',date:h.state.source.find(row=>row[10]==='stop-0-0')[0],start:'09:30',minutes:60}]}};}
{
 const h=harness(),before=clone(h.state.source),req=request(h),model=h.context.getImmediateEditor('example');assert.equal(model.mode,'same_day_time');
 const ack=h.context.saveImmediateEditor(clone(req));assert.equal(ack.status,'committed');assert.equal(h.state.batches.length,1);assert.equal(h.context.saveImmediateEditor(clone(req)).transaction,req.attempt);assert.equal(h.state.batches.length,1);
 assert.equal(h.context.getImmediateEditor('example').history.length,1);
 h.state.active='second@example.invalid';h.state.effective=h.state.active;
 const undo={v:1,trip:'example',attempt:'synthetic-service-undo-001',before:digest(h.state.source),action:{kind:'undo',transaction:req.attempt}};
 assert.equal(h.context.saveImmediateEditor(undo).status,'committed');assert.deepEqual(h.state.source,before);assert.equal(h.state.locked,false);
 assert.ok(!JSON.stringify(h.context.getImmediateEditor('example')).includes('@'),'Client history never exposes authenticated emails');
 assert.ok(!JSON.stringify(h.state.history).includes('first@example.invalid'),'Journal actor uses a trip-bound hash');
}
for(const failure of ['prepare-after','commit-before','commit-after']){
 const h=harness(),req=request(h);h.state.failure=failure;assert.throws(()=>h.context.saveImmediateEditor(clone(req)),/unknown/);assert.equal(h.state.locked,false);
 assert.equal(h.context.saveImmediateEditor(clone(req)).status,'committed');assert.equal(h.state.batches.length,1);assert.equal(h.state.history.length,2);
}
{
 const h=harness(),req=request(h);h.state.formula=true;assert.throws(()=>h.context.saveImmediateEditor(clone(req)),/formula/);assert.equal(h.state.batches.length,0);h.state.formula=false;assert.equal(h.context.saveImmediateEditor(clone(req)).status,'committed');
}
{
 const h=harness();for(const email of ['','outsider@example.invalid']){h.state.active=email;h.state.effective=email;assert.throws(()=>h.context.getImmediateEditor('example'),/sign-in/);assert.throws(()=>h.context.saveImmediateEditor(request(h)),/sign-in/);}
 h.state.active='first@example.invalid';h.state.effective='second@example.invalid';assert.throws(()=>h.context.getImmediateEditor('example'),/sign-in/);
}
for(const mutate of [h=>h.props.EDITOR_IMMEDIATE_ENABLED='false',h=>h.props.EDITOR_GRID_POLICY='',h=>h.protection.isWarningOnly=()=>true,h=>h.protection.getUnprotectedRanges=()=>[{}],h=>h.protection.canDomainEdit=()=>true,h=>h.protection.getEditors=()=>[{getEmail:()=> 'outsider@example.invalid'}]]){
 const h=harness();mutate(h);assert.throws(()=>h.context.saveImmediateEditor(request(h)));assert.equal(h.state.batches.length,0);assert.equal(h.state.history.length,1);
}
{
 const h=harness(),req=request(h);h.state.failure='commit-before';assert.throws(()=>h.context.saveImmediateEditor(clone(req)));assert.equal(h.context.cancelImmediateEditor(clone(req)).status,'aborted');assert.equal(h.state.source.find(row=>row[10]==='stop-0-0')[6],'09:00');assert.equal(h.state.locked,false);
}
console.log('Actual Apps Script immediate-save service passed synthetic atomic batches, authenticated two-editor access, activation/protection gates, formula refusal, source/journal read-back, timeout recovery and narrow Undo. Google deployment remains unverified.');

for(const sourceFixture of [require('./test-schedule-meals.cjs').fixture,require('./test-schedule-meals.cjs').separateDinnerFixture,require('./test-schedule-meals.cjs').splitFixture,require('./test-schedule-meals.cjs').compositeFixture,require('./test-schedule-parallel.cjs').fixture]){
 const h=harness(false,sourceFixture()),before=clone(h.state.source),model=h.context.getImmediateEditor('example');
 const req=request(h,'synthetic-meal-service-0001');req.action.operations=[{id:'stop-0-2',kind:'time',date:model.plan[0].date,start:'20:00',minutes:60}];
 assert.equal(h.context.saveImmediateEditor(clone(req)).status,'committed');assert.equal(h.state.batches.length,1);
 assert.equal(h.context.getImmediateEditor('example').plan.find(p=>p.id==='stop-0-2').start,'20:00');
 assert.equal(h.context.saveImmediateEditor(clone(req)).status,'committed');assert.equal(h.state.batches.length,1);
 h.state.active='second@example.invalid';h.state.effective=h.state.active;
 assert.equal(h.context.saveImmediateEditor({v:1,trip:'example',attempt:'synthetic-meal-service-undo',before:digest(h.state.source),action:{kind:'undo',transaction:req.attempt}}).status,'committed');assert.deepEqual(h.state.source,before);
}

{
 const h=harness(true),model=h.context.getImmediateEditor('example');assert.equal(model.mode,'flexible');
 const req=request(h,'synthetic-flex-service-001');req.action.operations=[{id:'stop-0-0',kind:'skip'}];
 const ack=h.context.saveImmediateEditor(clone(req));assert.equal(ack.status,'committed');assert.equal(h.context.getImmediateEditor('example').plan.find(stop=>stop.id==='stop-0-0').skipped,true);
 assert.equal(h.context.saveImmediateEditor(clone(req)).transaction,req.attempt);assert.equal(h.state.batches.length,1);
 const undo={v:1,trip:'example',attempt:'synthetic-flex-service-undo-001',before:digest(h.state.source),action:{kind:'undo',transaction:req.attempt}};
 assert.equal(h.context.saveImmediateEditor(undo).status,'committed');assert.equal(h.context.getImmediateEditor('example').plan.find(stop=>stop.id==='stop-0-0').skipped,false);
 const move=request(h,'synthetic-flex-service-move-001');move.action.operations=[{id:'stop-0-0',kind:'time',date:model.plan[3].date,start:'15:00',minutes:60}];
 assert.equal(h.context.saveImmediateEditor(move).status,'committed');assert.equal(h.context.getImmediateEditor('example').plan.find(stop=>stop.id==='stop-0-0').date,model.plan[3].date);
 h.state.active='outsider@example.invalid';h.state.effective=h.state.active;assert.throws(()=>h.context.getImmediateEditor('example'),/sign-in/);
 console.log('Flexible Apps Script dispatch passed authenticated skip/move, exact retry and compensating Undo through real bundled validators.');
}
