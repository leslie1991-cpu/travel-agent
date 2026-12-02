const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {snapshot}=require('./test-website.cjs');
const {model,prepare,proposal}=require('./itinerary-edit.cjs');
const {reviewRequests}=require('./review-schedule-requests.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
function fixture(){
 const rows=copy(snapshot().example),overview=rows.find(r=>r[11]==='overview');const config=JSON.parse(overview[12]);config.timelineTiming='planned';overview[12]=JSON.stringify(config);
 const result=[rows[0],...rows.slice(1).filter(r=>!r[0]&&!String(r[11]).startsWith('route '))];
 for(const [day,source]of rows.slice(1).filter(r=>r[0]).entries()){
  const date=source[0],route={stops:[],journey:[{id:'start-'+day,placement:'start',suggestedStart:'08:30',title:['Hotel to visit','酒店到景点'],legs:[{from:['Example Hotel','示例酒店'],to:['Example Garden','示例花园'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://example.org/map'}]},
   {id:'end-'+day,placement:'end',suggestedStart:'19:00',suggestedArrival:'19:30',title:['Return to hotel','返回酒店'],legs:[{from:['Example Dinner','示例晚餐'],to:['Example Hotel','示例酒店'],mode:['Walk','步行'],duration:['10 min','10分钟'],map:'https://example.org/map'}]}]};
  for(const [index,start]of ['09:00','12:00','18:00'].entries()){
   const row=copy(source);row[4]='Example Hotel';row[5]=index+1;row[6]=start;row[7]=['Example Garden','Example Lunch','Example Dinner'][index]+' '+day;row[8]=index?'Food':'Visit';row[9]='Synthetic fixed description '+index;row[10]='stop-'+day+'-'+index;row[20]=['示例花园','示例午餐','示例晚餐'][index]+day;row[21]='示例固定说明'+index;row[28]=start;row[29]=index?'用餐':'游览';result.push(row);
   route.stops.push({sourceOrder:index+1,timing:{start,minutes:60},...(index?{meal:index===1?'lunch':'dinner'}:{photo:'example-photo',guide:{about:['Fixed guide content','固定指南内容']}})});
  }
  result.push([...Array(11).fill(''),'route '+date,JSON.stringify(route)]);
 }
 return result;
}
function request(rows){const m=model(rows,'example',true),stop=m.stops[0];return{v:1,trip:'example',attempt:'synthetic-request-0001',changes:[{date:stop.date,id:stop.id,before:stop.tokens.timing,value:{date:stop.date,start:'09:30',minutes:60}}]};}
if(require.main===module){
const rows=fixture(),original=copy(rows),req=request(rows),result=proposal(rows,req,true);
assert.equal(result.entries.length,1);assert.equal(result.entries[0].status,'pending_review');assert.deepEqual(rows,original);
const first=model(rows,'example',true).stops[0];
const prepared=prepare(rows,{v:1,trip:'example',changes:[{date:first.date,id:first.id,field:'timing',before:first.tokens.timing,value:{start:'09:30',minutes:60}}]},true);
assert.equal(prepared.preservation.destructive,0);assert.deepEqual(rows,original);assert.ok(prepared.writes.length>=3);
assert.deepEqual(model(prepared.rows,'example',true).stops[0].title,first.title);assert.deepEqual(model(prepared.rows,'example',true).stops[0].note,first.note);
const move=copy(req);move.changes[0].value.date=model(rows,'example',true).dates[1];
assert.ok(proposal(rows,move,true).entries[0].checks.includes('hotel-endpoints'));
for(const mutate of [r=>{r.changes[0].value.start='25:00';},r=>{r.changes[0].value.minutes=0;},r=>{r.changes[0].value.date='2099-12-31';},r=>{r.changes[0].value.name='changed';},r=>{r.changes[0].field='note';},r=>{r.workbook='arbitrary';},r=>{r.changes.push(copy(r.changes[0]));},r=>{r.changes[0].value.start='12:30';}]){const bad=copy(req);mutate(bad);assert.throws(()=>proposal(rows,bad,true));}
const concurrent=copy(rows);const routeRow=concurrent.find(r=>r[11]==='route '+first.date);const route=JSON.parse(routeRow[12]);route.stops[0].timing.start='09:15';routeRow[12]=JSON.stringify(route);const base=concurrent.find(r=>r[10]===first.id);base[6]='09:15';base[28]='09:15';
assert.equal(proposal(concurrent,req,true).conflicts.length,1);
const unrelated=copy(rows),r=unrelated.find(r=>r[11]==='route '+first.date),c=JSON.parse(r[12]);c.stops[0].guide.about=['New fixed guide','更新的固定指南'];r[12]=JSON.stringify(c);
assert.equal(proposal(unrelated,req,true).entries.length,1,'Unrelated source edit rebases');
const renamed=copy(rows);renamed.find(r=>r[10]===first.id)[10]='a-new-source-id';assert.equal(proposal(renamed,req,true).conflicts[0].reason,'identity_changed');
const legacy=copy(rows);legacy.slice(1).filter(r=>r[0]).forEach(r=>{r[10]='';});const legacyReq=request(legacy);assert.match(legacyReq.changes[0].id,/^derived-/);assert.equal(proposal(legacy,legacyReq,true).entries.length,1);
const flight=copy(rows);flight.find(r=>r[10]===first.id)[8]='Flight';assert.equal(model(flight,'example',true).stops[0].timingLocked,true);assert.throws(()=>proposal(flight,request(flight),true),/Fixed flight/);
const unknown=copy(rows),booking=unknown.find(r=>r[11]==='bookings'),b=JSON.parse(booking[12]);b.unexpected='not allowed';booking[12]=JSON.stringify(b);assert.throws(()=>model(unknown,'example',true),/Unsupported/);
const headers=['Request ID','Trip','Source revision','Payload hash','Created at','State','Changes (JSON)'];
const queue=[headers,[req.attempt,'example',result.sourceRevision,result.payloadHash,'2099-01-01T00:00:00Z','pending_review',JSON.stringify(result.entries)]];
assert.equal(reviewRequests(rows,queue,'example',true)[0].applied,false);
assert.equal(reviewRequests(rows,queue,'example',true)[0].schemaAndPreservation,'timing-candidate-passed');
// Run the actual Apps Script bundle without Node URL, Buffer, require or fs.
const editor=path.resolve(__dirname,'../itinerary-editor');
execFileSync(process.execPath,[path.join(editor,'build.cjs')],{stdio:'pipe'});
const utilities={DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>Array.from(crypto.createHash('sha256').update(s).digest()),getUuid:()=>crypto.randomUUID()};
const context=vm.createContext({Intl,Utilities:utilities});
vm.runInContext(fs.readFileSync(path.join(editor,'generated/Validators.gs'),'utf8'),context);
assert.deepEqual(copy(context.ItineraryEditor.model(copy(rows),'example',true)),model(rows,'example',true));
assert.deepEqual(copy(context.ItineraryEditor.proposal(copy(rows),copy(move),true)),proposal(rows,move,true));
// The deployed bundle recognizes the exact source-only constraint contract and
// reports readiness without enabling a source write.
const constrained=copy(rows),baseModel=model(constrained,'example',true);
for(const row of constrained.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);for(const stop of route.stops)stop.sourceId=constrained.find(item=>item[0]===row[11].slice(6)&&Number(item[5])===stop.sourceOrder)[10];row[12]=JSON.stringify(route);}
const constraints={v:1,verifiedAt:'2020-01-01T00:00:00Z',validUntil:'2100-01-01T00:00:00Z',sources:['https://example.org/synthetic-constraints'],
 days:baseModel.dates.map(date=>({date,city:'example-city',start:'08:00',end:'22:00',startPoint:'hotel',endPoint:'hotel'})),
 stops:baseModel.stops.map(stop=>({id:stop.id,city:'example-city',kind:stop.id.endsWith('-1')?'lunch':stop.id.endsWith('-2')?'dinner':'flexible',minimumMinutes:60,mealException:stop.id.endsWith('-1')?['Synthetic short-meal constraint','测试短餐限制']:[],windows:[{date:stop.date,start:'08:00',end:'21:00'}]})),
 links:baseModel.dates.flatMap(date=>{const ids=['hotel',...baseModel.stops.filter(stop=>stop.date===date).map(stop=>stop.id)];return ids.flatMap(from=>ids.filter(to=>to!==from).map(to=>({date,from,to,minutes:10})));})};
constrained.push([...Array(11).fill(''),'itineraryRules',JSON.stringify({scheduling:constraints})]);
const readiness=model(constrained,'example',true).scheduling;assert.equal(readiness.constraintsPrepared,true);assert.equal(readiness.writesEnabled,false);
assert.deepEqual(copy(context.ItineraryEditor.model(copy(constrained),'example',true).scheduling),readiness);
const service=fs.readFileSync(path.join(editor,'Code.gs'),'utf8');
const state={active:'owner@example.invalid',effective:'owner@example.invalid',source:copy(rows),queue:[],writes:[],locked:false};
const props={EDITOR_OWNER:'owner@example.invalid',EDITOR_TRIPS:'["example"]',EDITOR_PUBLIC_FLIGHT_DETAILS:'true'};
const registry=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],['example','TEST','Example','示例','','UTC','synthetic-workbook-id-12345']];
const tab={getLastRow:()=>state.queue.length,getDataRange:()=>({getValues:()=>copy(state.queue)}),getRange:()=>({setValues:values=>{state.queue=copy(values);}})};
context.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]})};context.Session={getActiveUser:()=>({getEmail:()=>state.active}),getEffectiveUser:()=>({getEmail:()=>state.effective})};
context.SpreadsheetApp={openById:()=>({getSheetByName:name=>name==='Website Data'?{}:state.queue.length?tab:null,insertSheet:name=>{assert.equal(name,'Schedule Requests');return tab;}}),flush:()=>{}};
context.LockService={getScriptLock:()=>({tryLock:()=>{if(state.locked)return false;state.locked=true;return true;},releaseLock:()=>{state.locked=false;}})};
context.Sheets={Spreadsheets:{Values:{get:(id,range)=>({values:range.includes('Trip Registry')?copy(registry):range.includes('Website Data')?copy(state.source):[copy(state.queue.at(-1))]}),append:({values},id,range,options)=>{assert.equal(range,"'Schedule Requests'!A:G");assert.equal(options.valueInputOption,'RAW');state.writes.push(range);state.queue.push(copy(values[0]));return{updates:{updatedRange:"'Schedule Requests'!A2:G2"}};}}}};
vm.runInContext(service,context);
assert.equal(context.getEditor('example').stops.length,6);
const saved=context.saveEditor(copy(move));assert.equal(saved.status,'pending_review');assert.equal(state.writes.length,1);assert.deepEqual(state.source,rows);
assert.equal(context.saveEditor(copy(move)).status,'already_saved');assert.equal(state.writes.length,1,'Idempotent retry cannot duplicate request');
const reused=copy(move);reused.changes[0].value.start='10:00';assert.throws(()=>context.saveEditor(reused),/identity conflict/);
for(const identity of ['', 'other@example.invalid']){state.active=identity;assert.throws(()=>context.getEditor('example'),/Owner Google/);assert.throws(()=>context.saveEditor(copy(move)),/Owner Google/);}state.active=props.EDITOR_OWNER;state.effective='other@example.invalid';assert.throws(()=>context.getEditor('example'),/Owner Google/);state.effective=props.EDITOR_OWNER;
props.EDITOR_EDITORS=JSON.stringify(['owner@example.invalid','second@example.invalid']);
state.active='second@example.invalid';state.effective=state.active;
assert.equal(context.getEditor('example').stops.length,6,'Second independently authenticated allowlisted editor can use the service');
state.active='other@example.invalid';state.effective=state.active;assert.throws(()=>context.getEditor('example'),/Owner Google/);
for(const invalid of ['not-json','[]','["owner@example.invalid","owner@example.invalid"]','["Owner@example.invalid"]']){props.EDITOR_EDITORS=invalid;assert.throws(()=>context.getEditor('example'),/allowlist/);}
delete props.EDITOR_EDITORS;state.active=props.EDITOR_OWNER;state.effective=props.EDITOR_OWNER;
assert.throws(()=>context.getEditor('unknown'),/not enabled/);assert.equal(state.locked,false);
const normalGet=context.Sheets.Spreadsheets.Values.get;
context.Sheets.Spreadsheets.Values.get=(id,range)=>{const value=normalGet(id,range);if(range.includes('Website Data'))state.source[1][0]='concurrent-change';return value;};
const raced=copy(move);raced.attempt='synthetic-request-race';assert.throws(()=>context.saveEditor(raced),/changed during validation/);assert.equal(state.writes.length,1);state.source=copy(rows);context.Sheets.Spreadsheets.Values.get=normalGet;
const append=context.Sheets.Spreadsheets.Values.append;
context.Sheets.Spreadsheets.Values.append=(...args)=>{append(...args);throw new Error('Synthetic network failure after save');};
const uncertain=copy(move);uncertain.attempt='synthetic-request-uncertain';assert.throws(()=>context.saveEditor(uncertain),/outcome unknown/);context.Sheets.Spreadsheets.Values.append=append;
assert.equal(context.saveEditor(uncertain).status,'already_saved');assert.equal(state.writes.length,2,'Unknown-outcome recovery keeps one request');
const manifest=JSON.parse(fs.readFileSync(path.join(editor,'appsscript.json')));assert.equal(manifest.webapp.access,'ANYONE');assert.equal(manifest.webapp.executeAs,'USER_ACCESSING');
const html=fs.readFileSync(path.join(editor,'Editor.html'),'utf8');new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('<?!= JSON.stringify(trip) ?>','"example"'));
assert.ok(!html.includes('textarea'),'Names and information have no editing controls');assert.match(html,/Move to day/);assert.match(html,/awaiting constraint review/);
const launchRows=copy(rows),ov=launchRows.find(r=>r[11]==='overview'),o=JSON.parse(ov[12]);o.scheduleEditor={endpoint:'https://script.google.com/macros/s/synthetic-owner-editor-deployment/exec'};ov[12]=JSON.stringify(o);assert.equal(model(launchRows,'example',true).stops.length,6);
for(const mutate of [value=>{value.endpoint='https://example.org/editor';},value=>{value.token='private';},value=>{delete value.endpoint;}]){const bad=copy(o);mutate(bad.scheduleEditor);ov[12]=JSON.stringify(bad);assert.throws(()=>model(launchRows,'example',true));}
console.log('Owner schedule requests: immutable content, date/time intent, fixed flights, strict fields, chronology, source conflicts, privacy/preservation, URL-less Apps Script parity, owner identity, fixed queue-only writes, idempotency and read-back verified with synthetic data.');
}
module.exports={fixture};
