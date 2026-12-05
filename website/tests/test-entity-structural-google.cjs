// Execute the actual generated authenticated RPCs and atomic physical batch
// requests against a fictional Google transport. Not a real Google save.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs'),feed=require('../scripts/entity-table-feed.cjs'),{digest}=require('../scripts/itinerary-diff.cjs'),{fixture,book:bookId}=require('./fixtures/entity-schedule.cjs'),clone=v=>JSON.parse(JSON.stringify(v));
const separateDinner=process.argv.includes('--separate-dinner');
const fixedParallel=process.argv.includes('--fixed-parallel'),fixedSplit=process.argv.includes('--fixed-split'),journeyMeals=process.argv.includes('--journey-meals');
const base=fixture(),rows=journeyMeals?require('./fixtures/scoped-arrival-schedule.cjs').fixture(()=>require('./fixtures/journey-meal-schedule.cjs').fixture({withPool:true})):require(fixedSplit?'./fixtures/fixed-split-schedule.cjs':fixedParallel?'./fixtures/fixed-parallel-schedule.cjs':separateDinner?'./test-schedule-flex-dinner.cjs':'./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies(),stages=Object.fromEntries([...Object.keys(reader.readManifest(base.e.manifestTable).families),...(journeyMeals?['foodPool']:[])].map(name=>[name,families[name].prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const registryId='synthetic-registry-workbook-12345',historyName='Schedule History',initial={...clone(packed.sheets),'Source layout':reader.manifestTable(manifest),[historyName]:[['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)']]},shared={Trips:base.e.registryTrips,...base.e.sharedProfiles};
initial.Plan.splice(initial.Plan.findIndex(row=>row[0]==='End section'&&row[1]==='Plan'),0,[],[],[]);
execFileSync(process.execPath,[path.resolve(__dirname,'../itinerary-editor/build.cjs')],{stdio:'pipe'});
function harness(){
 const tables=clone(initial),ids=new Map(Object.keys(tables).map((name,i)=>[name,i+1])),editors=['first@example.invalid','second@example.invalid'];
 const config={sourceFormat:feed.format,workbook:bookId,registry:registryId,manifestDigest:digest(manifest),manifestSheet:'Source layout',tablePrefix:'',finance:{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}},props={TABLE_TRIPS:JSON.stringify({example:config}),EDITOR_EDITORS:JSON.stringify(editors),EDITOR_TRIPS:'["example"]',EDITOR_IMMEDIATE_ENABLED:'true',EDITOR_GRID_POLICY:'coordinator-only',EDITOR_PUBLIC_FLIGHT_DETAILS:'true',EDITOR_COMPACT_MODE:'structural',EDITOR_STRUCTURAL_READER_READY:'true'};
 const state={identity:editors[0],protected:true,formula:false,timeout:'',commits:[],tables,props};
 const protection={getDescription:()=> 'Emilie Travel coordinated scheduling',isWarningOnly:()=>false,canDomainEdit:()=>false,getUnprotectedRanges:()=>[],getEditors:()=>editors.map(email=>({getEmail:()=>email}))};
 const book={getSheetByName:name=>tables[name]?{getSheetId:()=>ids.get(name),getMaxRows:()=>Math.max(1000,tables[name].length+10),getMaxColumns:()=>64,getLastRow:()=>tables[name].length,getProtections:()=>state.protected?[protection]:[]}:null};
 const metadata=()=>({sheets:Object.keys(tables).map(name=>({properties:{title:name,sheetId:ids.get(name)},protectedRanges:state.protected?[{description:'Emilie Travel coordinated scheduling',range:{sheetId:ids.get(name)},editors:{users:editors}}]:[]}))});
 const context=vm.createContext({console,Intl,Date,URL,JSON,Map,Set,PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},Session:{getActiveUser:()=>({getEmail:()=>state.identity}),getEffectiveUser:()=>({getEmail:()=>state.identity})},SpreadsheetApp:{openById:id=>{assert.equal(id,bookId);return book;},ProtectionType:{SHEET:'SHEET'}},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]},Sheets:{Spreadsheets:{get:metadata,Values:{
  get:(id,range)=>{assert.equal(id,bookId);assert.equal(range,"'Schedule History'!A:F");return {values:clone(tables[historyName])};},append:body=>tables[historyName].push(...clone(body.values)),
  batchGet:(id,{ranges,valueRenderOption})=>({valueRanges:ranges.map(range=>{
   const name=range.match(/^'((?:[^']|'')+)'/)?.[1].replace(/''/g,"'");
   if(id===registryId){assert.ok(shared[name]);return {values:clone(shared[name])};}
   assert.equal(id,bookId);if(range.includes('!')&&name===manifest.finance.sourceTab)return {values:[[JSON.stringify(base.e.linkedFinance)]]};
   assert.ok(tables[name],name);const values=clone(tables[name]);if(valueRenderOption==='FORMULA'){if(state.formula&&name==='Journeys'){const r=values.findIndex(row=>row[0]===prepared.tables.Journeys[1][0]);values[r][2]='=SYNTHETIC_FORMULA()';}return {values};}
   return {values:values.map(row=>row.map(String))};
  })})},batchUpdate:({requests})=>{
   if(state.timeout==='before')throw Error('Synthetic timeout before atomic commit');const copy=clone(tables);
   for(const request of requests){
    if(request.insertDimension||request.deleteDimension){const range=(request.insertDimension||request.deleteDimension).range,name=[...ids].find(([,id])=>id===range.sheetId)[0];if(request.insertDimension)copy[name].splice(range.startIndex,0,...Array.from({length:range.endIndex-range.startIndex},()=>[]));else copy[name].splice(range.startIndex,range.endIndex-range.startIndex);}
    else if(request.appendDimension){const r=request.appendDimension,name=[...ids].find(([,id])=>id===r.sheetId)[0];copy[name].push(...Array.from({length:r.length},()=>[]));}
    else{const r=request.updateCells,name=[...ids].find(([,id])=>id===r.range.sheetId)[0];r.rows.forEach((row,i)=>row.values.forEach((cell,j)=>{const index=r.range.startRowIndex+i;copy[name][index]??=[];copy[name][index][r.range.startColumnIndex+j]=Object.values(cell.userEnteredValue)[0];}));}
   }
   Object.assign(tables,copy);state.commits.push(clone(requests));if(state.timeout==='after')throw Error('Synthetic timeout after atomic commit');
  }}}});
 for(const name of ['Schedule.gs','EntityTimeSchedule.gs','EntityStructural.gs','EntitySources.gs','EntityTransitions.gs','Code.gs','EditorChoices.gs'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../itinerary-editor/generated',name),'utf8'),context);
 return {context,state};
}
let count=0;
function command(h,operations){return {v:1,trip:'example',attempt:'synthetic-structural-rpc-'+String(++count).padStart(6,'0'),before:h.context.getImmediateEditor('example').sourceRevision,action:{kind:'apply',operations}};}
const h=harness(),first=h.context.getImmediateEditor('example'),id=fixedParallel||fixedSplit?'stop-1-0':first.plan[0].id,originDate=first.plan.find(stop=>stop.id===id).date,target=fixedParallel||fixedSplit?first.plan[0].date:first.plan.find(stop=>stop.date!==first.plan[0].date).date,move={id,kind:'time',date:target,start:journeyMeals?'15:30':'15:00',minutes:60};
if(journeyMeals){const raw=reader.compile(manifest,prepared.tables,{sharedProfiles:base.e.sharedProfiles,linkedFinance:base.e.linkedFinance}).rows;assert.equal(h.context.ImmediateSchedule.factory('example',true).describe(clone(raw)).plan.length,8,'Explicit Schedule.gs bundle includes scope and food-pool source validators');}
// Run the real generated choices handler on the native compact envelope. Keep
// minute enumeration to the default fixture; all other modes exercise commits.
const defaultFixture=!separateDinner&&!fixedParallel&&!fixedSplit&&!journeyMeals;
if(defaultFixture){
 const before=clone(h.state.tables),slots=h.context.getImmediateChoices({v:1,trip:'example',before:first.sourceRevision,id,minutes:move.minutes});
 assert.equal(slots.sourceRevision,first.sourceRevision);assert.ok(slots.dates.find(day=>day.date===target).times.includes(move.start),'Real structural choices include the independently expected move slot');
 assert.equal(h.state.commits.length,0,'Availability checks never commit');assert.deepEqual(h.state.tables,before,'Availability checks leave every source and journal cell intact');
}
const trustedBefore=clone(h.context.editorRows_(h.context.editorBook_('example'))),trustedState=feed.state(feed.read(trustedBefore,{publicFlightDetails:true}));
assert.equal(first.mode,'flexible');const request=command(h,[move,...(separateDinner?[{id:'stop-0-2',kind:'time',date:first.plan[0].date,start:'19:00',minutes:1}]:[])]),ack=h.context.saveImmediateEditor(clone(request));assert.equal(ack.status,'committed');assert.equal(h.state.commits.length,1);
const batch=h.state.commits[0];assert.ok(batch.some(r=>r.insertDimension)&&batch.some(r=>r.deleteDimension),'Actual generated RPC resizes both affected sections');assert.equal(batch.at(-1).updateCells.range.sheetId,[...Object.keys(initial)].indexOf(historyName)+1,'Journal marker shares the physical source/layout batch');
assert.equal(h.context.getImmediateEditor('example').plan.find(p=>p.id===id).date,target);assert.equal(h.context.saveImmediateEditor(clone(request)).status,'committed');assert.equal(h.state.commits.length,1);
h.state.props.TABLE_SCHEDULING_EDITORS=h.state.props.EDITOR_EDITORS;
vm.runInContext("var TableFeed=EntityStructural.source;function tableConfig_(trip){return entityTableConfig_(trip);}function tableBatch_(id,names){return entityTableBatch_(id,names);}function tableReadConfig_(trip,config){return entityTableReadConfig_(trip,config);}function tablePolicy_(){return true;}",h.context);
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../table-feed/ScheduleTransitions.gs'),'utf8'),h.context);
let stored=JSON.stringify(trustedState);const file={getBlob:()=>({getDataAsString:()=>stored}),setContent:text=>{stored=text;}};
const refreshed=h.context.tableScheduleRefresh_('example',file,clone(trustedState));assert.equal(refreshed.sourceRevision,ack.revision,'Real generated downstream refresh independently accepts the atomic schedule');
assert.equal(JSON.parse(stored).source.manifestDigest,h.context.editorRows_(h.context.editorBook_('example')).manifestDigest);assert.ok(JSON.parse(stored).source.manifestTable,'Keep the actual trusted layout for the next replay');
h.state.identity='denied@example.invalid';assert.throws(()=>h.context.saveImmediateEditor(clone(request)),/authorized editor/);h.state.identity='second@example.invalid';
const current=h.context.getImmediateEditor('example'),undo={v:1,trip:'example',attempt:'synthetic-structural-rpc-undo',before:current.sourceRevision,action:{kind:'undo',transaction:request.attempt}};assert.equal(h.context.saveImmediateEditor(clone(undo)).status,'committed');assert.equal(h.context.getImmediateEditor('example').plan.find(p=>p.id===id).date,originDate);
for(const name of ['Flights','Passengers','Stays','Quiz','Bookings','Media','Planning'])if(initial[name])assert.deepEqual(h.state.tables[name],initial[name],'Preserve protected real source family: '+name);
assert.equal(JSON.parse(h.state.props.TABLE_TRIPS).example.manifestDigest,digest(manifest),'Root reviewed pin is retained; acceptance derives from the protected journal');
for(const timeout of ['before','after']){
 const retry=harness(),r=command(retry,[move]);retry.state.timeout=timeout;assert.throws(()=>retry.context.saveImmediateEditor(clone(r)),/outcome unknown/);retry.state.timeout='';assert.equal(retry.context.saveImmediateEditor(clone(r)).status,'committed');assert.equal(retry.state.commits.length,1,'Actual generated RPC retries at most once');
}
const blocked=harness(),skip=command(blocked,[{id,kind:'skip'}]);blocked.state.formula=true;assert.throws(()=>blocked.context.saveImmediateEditor(clone(skip)),/outcome unknown/);assert.equal(blocked.state.commits.length,0);assert.equal(blocked.context.cancelImmediateEditor(clone(skip)).status,'aborted');
blocked.state.formula=false;blocked.state.protected=false;assert.throws(()=>blocked.context.getImmediateEditor('example'),/protection/);blocked.state.protected=true;delete blocked.state.props.EDITOR_STRUCTURAL_READER_READY;assert.throws(()=>blocked.context.getImmediateEditor('example'),/not reviewed/);
if(defaultFixture){
 const restored=harness(),source=()=>feed.read(clone(restored.context.editorRows_(restored.context.editorBook_('example'))),{publicFlightDetails:true}).source.tripSource.trips.example;
 const original=clone(source()),content=trip=>Object.values(trip.sections.route).flatMap(route=>route.stops).find(stop=>stop.sourceId===id),retained=stop=>{const value=clone(stop);delete value.timing;delete value.scheduleState;delete value.sourceOrder;return value;};
 const skipped=command(restored,[{id,kind:'skip'}]);assert.equal(restored.context.saveImmediateEditor(clone(skipped)).status,'committed');
 const skippedPlan=clone(restored.context.getImmediateEditor('example').plan.find(stop=>stop.id===id));assert.equal(skippedPlan.skipped,true);
 const afterSkip=clone(restored.state.tables),skipModel=restored.context.getImmediateEditor('example'),slots=restored.context.getImmediateChoices({v:1,trip:'example',before:skipModel.sourceRevision,id,minutes:move.minutes});
 assert.ok(slots.dates.find(day=>day.date===target).times.includes(move.start),'Skipped record can be restored into the checked other-day slot');assert.equal(restored.state.commits.length,1);assert.deepEqual(restored.state.tables,afterSkip);
 const restore=command(restored,[{...move,kind:'restore'}]);restored.state.timeout='after';assert.throws(()=>restored.context.saveImmediateEditor(clone(restore)),/outcome unknown/);assert.equal(restored.state.commits.length,2,'Restore target and retained identity commit together once');
 restored.state.timeout='';assert.equal(restored.context.saveImmediateEditor(clone(restore)).status,'committed');assert.equal(restored.context.saveImmediateEditor(clone(restore)).status,'committed');assert.equal(restored.state.commits.length,2,'Retry never duplicates the restored record');
 const active=restored.context.getImmediateEditor('example').plan.find(stop=>stop.id===id);assert.equal(active.skipped,false);assert.equal(active.date,target);assert.equal(active.start,move.start);assert.equal(active.minutes,move.minutes);
 assert.deepEqual(retained(content(source())),retained(content(original)),'Restore keeps all original guide, notes, photo and other stop metadata');assert.equal(Object.values(source().sections.route).flatMap(route=>route.stops).filter(stop=>stop.sourceId===id).length,1,'Restore reuses the existing source ID exactly once');
 for(const section of ['bookings','finances','stays','bookingChecklist','quiz','overview'])assert.deepEqual(source().sections[section],original.sections[section],'Restore preserves unrelated source content: '+section);
 const undoRestore={v:1,trip:'example',attempt:'synthetic-targeted-restore-undo',before:restored.context.getImmediateEditor('example').sourceRevision,action:{kind:'undo',transaction:restore.attempt}};
 assert.equal(restored.context.saveImmediateEditor(clone(undoRestore)).status,'committed');assert.equal(restored.state.commits.length,3);
 assert.deepEqual(clone(restored.context.getImmediateEditor('example').plan.find(stop=>stop.id===id)),skippedPlan,'Undo restores the exact skipped date, start and duration');assert.deepEqual(retained(content(source())),retained(content(original)),'Undo retains all original stop content');
 console.log('Generated compact Add to day passed: read-only real choices, checked other-day target, single retained identity, atomic unknown-outcome retry, preserved trip content and Undo to skipped state. Synthetic Google only.');
}
console.log('Generated compact structural Google RPCs passed: both authenticated editors, physical section resize/source/layout/journal atomic batch, retained root pin, history-derived current read, exact timeout retry, server Undo, formula/protection guards and disabled unreviewed cutover. Real Google deployment remains separate.');
if(defaultFixture&&!process.argv.includes('--single')){execFileSync(process.execPath,[__filename,'--separate-dinner'],{stdio:'inherit'});execFileSync(process.execPath,[__filename,'--fixed-parallel'],{stdio:'inherit'});execFileSync(process.execPath,[__filename,'--fixed-split'],{stdio:'inherit'});execFileSync(process.execPath,[__filename,'--journey-meals'],{stdio:'inherit'});}
