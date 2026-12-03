// Execute the actual generated Google-target adapter + RPCs against synthetic I/O.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {dummy}=require('../scripts/trip-workbook-dummy.cjs'),users=require('../scripts/registry-users.cjs'),{prepare}=require('../scripts/table-schedule-demo.cjs');
const copy=v=>JSON.parse(JSON.stringify(v)),s=users.stage(dummy().tabs),e=prepare({v:1,trip:'demo',tabs:s.tabs,sharedProfiles:s.shared,retrievedAt:new Date().toISOString()});
e.tabs['Trip setup'].find(r=>r[0]==='Source format')[1]='trip-tables-preview-1';
execFileSync(process.execPath,[path.resolve(__dirname,'../itinerary-editor/build.cjs')],{stdio:'pipe'});
let identity='editor@example.invalid',enabled=true,protectedSource=true;const history=[['Transaction ID','Trip','Request hash','Created at','State','Record (JSON)']],writes=[];
const protection={getDescription:()=> 'Emilie Travel coordinated scheduling',isWarningOnly:()=>false,canDomainEdit:()=>false,getUnprotectedRanges:()=>[],getEditors:()=>[{getEmail:()=>identity}]};
const tab=name=>({getName:()=>name,getSheetId:()=>name==='Plan'?1:2,getLastRow:()=>history.length,getProtections:()=>protectedSource?[protection]:[]});
const book={getId:()=> 'synthetic-workbook-abcdefghijkl',getSheetByName:tab};
const props={EDITOR_EDITORS:'["editor@example.invalid"]',EDITOR_TRIPS:'["demo"]',EDITOR_IMMEDIATE_ENABLED:'true',EDITOR_GRID_POLICY:'coordinator-only',EDITOR_PUBLIC_FLIGHT_DETAILS:'true'};
const context=vm.createContext({console,Intl,Date,URL,JSON,Map,Set,PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='EDITOR_IMMEDIATE_ENABLED'?String(enabled):props[k]||null})},Session:{getActiveUser:()=>({getEmail:()=>identity}),getEffectiveUser:()=>({getEmail:()=>identity})},SpreadsheetApp:{openById:()=>book,ProtectionType:{SHEET:'SHEET'}},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},getUuid:()=>crypto.randomUUID(),computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]},
 tableConfig_:()=>({workbook:book.getId(),registry:'synthetic-registry-abcdefghijkl'}),tableRead_:()=>copy(e),
 Sheets:{Spreadsheets:{Values:{get:(id,range)=>({values:copy(history)}),append:(body)=>{history.push(...copy(body.values));},batchGet:(id,{ranges})=>({valueRanges:ranges.map(()=>({values:[['literal']]}))})},batchUpdate:({requests})=>{writes.push(copy(requests));const nextPlan=copy(e.tabs.Plan),nextHistory=copy(history);for(const {updateCells:r}of requests){const target=r.range.sheetId===1?nextPlan:nextHistory;for(const [i,row]of r.rows.entries())for(const [j,cell]of row.values.entries()){const value=cell.userEnteredValue;target[r.range.startRowIndex+i][r.range.startColumnIndex+j]=Object.values(value)[0];}}e.tabs.Plan=nextPlan;history.splice(0,history.length,...nextHistory);}}}});
const generated=path.resolve(__dirname,'../itinerary-editor/generated');
for(const file of ['Schedule.gs','TableSchedule.gs','Code.gs'])vm.runInContext(fs.readFileSync(path.join(generated,file),'utf8'),context);
const first=context.getImmediateEditor('demo');assert.equal(first.plan.length,37);assert.equal(first.evidence,'synthetic-demo');assert.equal(first.history.length,0);
const request={v:1,trip:'demo',attempt:'google-synthetic-attempt-0001',before:first.sourceRevision,action:{kind:'apply',operations:[{id:'event-1-6-all',kind:'time',date:'2099-04-01',start:'19:00',minutes:60}]}};
const ack=context.saveImmediateEditor(request);assert.equal(ack.status,'committed');assert.equal(writes.length,1);assert.ok(writes[0].some(r=>r.updateCells.range.sheetId===1));assert.ok(writes[0].some(r=>r.updateCells.range.sheetId===2),'Source and journal marker share one atomic batch');
assert.equal(e.tabs.Plan.find(r=>r[12]==='event-1-7-all')[1],'20:15');context.saveImmediateEditor(request);assert.equal(writes.length,1,'Retry never writes twice');
identity='denied@example.invalid';assert.throws(()=>context.saveImmediateEditor(request),/authorized editor/);identity='editor@example.invalid';
protectedSource=false;assert.throws(()=>context.getImmediateEditor('demo'),/coordinator protection/);protectedSource=true;
enabled=false;assert.throws(()=>context.getImmediateEditor('demo'),/not activated/);enabled=true;
const current=context.getImmediateEditor('demo');context.saveImmediateEditor({v:1,trip:'demo',attempt:'google-synthetic-undo-0001',before:current.sourceRevision,action:{kind:'undo',transaction:request.attempt}});assert.equal(e.tabs.Plan.find(r=>r[12]==='event-1-6-all')[1],'18:00');
assert.ok(writes.every(batch=>batch.every(r=>[1,2].includes(r.updateCells.range.sheetId))),'No bookings, profile, quiz, finance or content writers');
console.log('Google-target normalized RPCs: actual generated validators, per-call identity/activation/protection guards, Plan-only writes, atomic history, exact readback, idempotent retry and Undo passed with synthetic I/O. Deployment and real Google authentication remain unverified.');
