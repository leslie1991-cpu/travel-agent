// Actual generated editor/compact reader with synthetic Google API I/O.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {fixture,book:bookId}=require('./fixtures/entity-schedule.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs');
const clone=v=>JSON.parse(JSON.stringify(v)),f=fixture(),registryId='synthetic-registry-workbook-12345',manifest=reader.readManifest(f.e.manifestTable),historyName='Schedule History';
const tables={...clone(f.physical),'Source layout':clone(f.e.manifestTable),[historyName]:[['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)']]};
const registry={Trips:clone(f.e.registryTrips),...clone(f.e.sharedProfiles)};
const ids=new Map(Object.keys(tables).map((name,i)=>[name,i+1])),config={sourceFormat:f.e.sourceFormat,workbook:bookId,registry:registryId,manifestDigest:f.e.manifestDigest,manifestSheet:'Source layout',tablePrefix:'',finance:{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}};
const props={TABLE_TRIPS:JSON.stringify({example:config}),EDITOR_EDITORS:JSON.stringify(['first@example.invalid','second@example.invalid']),EDITOR_TRIPS:'["example"]',EDITOR_IMMEDIATE_ENABLED:'true',EDITOR_GRID_POLICY:'coordinator-only',EDITOR_PUBLIC_FLIGHT_DETAILS:'true'};
let identity='first@example.invalid',formula=false,protectedSource=true;const batches=[],formulaRanges=[],reads=[];
const protection={getDescription:()=> 'Emilie Travel coordinated scheduling',isWarningOnly:()=>false,canDomainEdit:()=>false,getUnprotectedRanges:()=>[],getEditors:()=>[{getEmail:()=> 'first@example.invalid'},{getEmail:()=> 'second@example.invalid'}]};
const tab=name=>tables[name]?{getSheetId:()=>ids.get(name),getLastRow:()=>tables[name].length,getProtections:()=>protectedSource?[protection]:[]}:null;
const book={getId:()=>bookId,getSheetByName:tab};
const context=vm.createContext({console,Intl,Date,URL,JSON,Map,Set,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null})},Session:{getActiveUser:()=>({getEmail:()=>identity}),getEffectiveUser:()=>({getEmail:()=>identity})},SpreadsheetApp:{openById:id=>{assert.equal(id,bookId);return book;},ProtectionType:{SHEET:'SHEET'}},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]},Sheets:{Spreadsheets:{Values:{
 get:(id,range)=>{assert.equal(id,bookId);assert.equal(range,"'Schedule History'!A:F");return {values:clone(tables[historyName])};},
 append:body=>tables[historyName].push(...clone(body.values)),
 batchGet:(id,{ranges,valueRenderOption})=>({valueRanges:ranges.map(range=>{
  reads.push(range);if(valueRenderOption==='FORMULA'){formulaRanges.push(range);return {values:[[formula?'=SYNTHETIC_FORMULA()':'literal']]};}
  const name=range.match(/^'((?:[^']|'')+)'/)?.[1].replace(/''/g,"'");
  if(id===registryId){assert.ok(registry[name]);return {values:clone(registry[name])};}
  assert.equal(id,bookId);
  if(range.includes('!')&&name===manifest.finance.sourceTab){assert.equal(range,"'"+name+"'!"+manifest.finance.sourceCell);return {values:[[JSON.stringify(f.e.linkedFinance)]]};}
  assert.ok(tables[name],name);return {values:clone(tables[name])};
 })})},
 batchUpdate:({requests})=>{
  const candidate=clone(tables);
  for(const {updateCells:request}of requests){const name=[...ids].find(([,id])=>id===request.range.sheetId)?.[0];assert.ok(name);for(const [i,row]of request.rows.entries())for(const [j,cell]of row.values.entries()){const r=request.range.startRowIndex+i,c=request.range.startColumnIndex+j;candidate[name][r]??=[];candidate[name][r][c]=Object.values(cell.userEnteredValue)[0];}}
  batches.push(clone(requests));Object.assign(tables,candidate);
 }
}}});
execFileSync(process.execPath,[path.resolve(__dirname,'../itinerary-editor/build.cjs')],{stdio:'pipe'});
for(const name of ['Schedule.gs','EntityTimeSchedule.gs','EntitySources.gs','Code.gs'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../itinerary-editor/generated',name),'utf8'),context);
const first=context.getImmediateEditor('example'),date=first.plan[0].date,protectedBefore=clone(tables),request={v:1,trip:'example',attempt:'synthetic-compact-editor-12345',before:first.sourceRevision,action:{kind:'apply',operations:[{id:'stop-0-0',kind:'time',date,start:'09:30',minutes:60},{id:'stop-0-2',kind:'time',date,start:'19:00',minutes:90}]}};
props.TABLE_BOOKING_AUTHORITY='d1';assert.throws(()=>context.saveImmediateEditor(clone(request)),/dependency and Undo support/);assert.equal(batches.length,0);assert.deepEqual(tables,protectedBefore,'Opted-in booking authority refuses before source or history preparation');delete props.TABLE_BOOKING_AUTHORITY;
assert.equal(context.saveImmediateEditor(clone(request)).status,'committed');assert.equal(batches.length,1);assert.ok(new Set(batches[0].map(r=>r.updateCells.range.sheetId)).size>=3,'All physical source changes and history share one atomic Sheets batch');
const logical=compact.split(manifest,Object.fromEntries(Object.keys(manifest.physical.groups).map(name=>[name,tables[name]])));
assert.equal(logical.Journeys.find(r=>r[4].startsWith('return-'))[logical.Journeys[0].indexOf('Arrival')],'20:40');
for(const name of ['Flights','Passengers','Stays','Quiz','Bookings','Media','Planning','Source layout'])if(tables[name])assert.deepEqual(tables[name],protectedBefore[name],'Unrelated source fields are preserved: '+name);
assert.equal(context.saveImmediateEditor(clone(request)).status,'committed');assert.equal(batches.length,1,'Uncertain save retry never duplicates source writes');
assert.ok(formulaRanges.some(range=>range.startsWith("'Journeys'!"))&&formulaRanges.some(range=>range.startsWith("'Plan'!")),'Formula guards target fresh physical coordinates');
identity='denied@example.invalid';assert.throws(()=>context.getImmediateEditor('example'),/authorized editor/);identity='second@example.invalid';
const current=context.getImmediateEditor('example');formula=true;const undo={v:1,trip:'example',attempt:'synthetic-compact-undo-12345',before:current.sourceRevision,action:{kind:'undo',transaction:request.attempt}};const beforeBlockedUndo=clone(tables);props.TABLE_BOOKING_AUTHORITY='d1';assert.throws(()=>context.saveImmediateEditor(clone(undo)),/dependency and Undo support/);assert.deepEqual(tables,beforeBlockedUndo,'Opted-in booking Undo refuses without journal mutation');assert.equal(batches.length,1);delete props.TABLE_BOOKING_AUTHORITY;assert.throws(()=>context.saveImmediateEditor(clone(undo)),/formula/);assert.equal(batches.length,1);formula=false;
assert.equal(context.saveImmediateEditor(clone(undo)).status,'committed');assert.equal(batches.length,2);for(const [name,rows]of Object.entries(protectedBefore))if(name!==historyName)assert.deepEqual(tables[name],rows,'Second editor Undo restores clocks without changing content');
protectedSource=false;assert.throws(()=>context.getImmediateEditor('example'),/coordinator protection/);protectedSource=true;
assert.throws(()=>context.getEditor('example'),/separately activated/,'No fallback to legacy queue/content storage');
assert.ok(!reads.some(range=>range==="'Website Data'"),'No legacy itinerary read; original finance cell remains independently evaluated');
console.log('Generated compact Google editor passed: real bundled reader/adapter, authenticated two-editor RPCs, physical multi-tab atomic source/history writes, formula guard, preserved content/layout, idempotent retry and Undo. Real Google account/deployment/browser activation remain unverified.');
