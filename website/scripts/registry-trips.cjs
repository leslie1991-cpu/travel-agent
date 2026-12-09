// Single-table Registry contract and lossless staging; not a production cutover.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {readRegistry,readArchive}=require('./registry-legacy-rows.cjs');
const registryHeaders=['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'];
const archiveHeaders=['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename'];
const headers=['Trip code','Name (EN)','Name (中文)','Start date','End date','Status','Website state','Spreadsheet ID','Planner filename','Slug','Flag','Time zone','Month','Record type'];
const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
function status(record,now=Date.now()){
 assert.ok(Number.isFinite(new Date(now).getTime()),'Invalid Registry classification clock');
 if(record.recordType==='archive'&&!record.start&&!record.end)return 'Past';
 if(!record.start&&!record.end)return 'Unknown';
 assert.ok(date(record.start)&&date(record.end)&&record.end>=record.start,'Invalid trip date range');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:record.timezone}).format(new Date(now));
 return today<record.start?'Upcoming':today>record.end?'Past':'Current';
}
// Known derived UTC helpers are informational, never extra editable content.
function canonicalRows(rows){
 assert.ok(Array.isArray(rows)&&Array.isArray(rows[0]),'Invalid combined Registry rows');
 const extension=rows[0].slice(headers.length);assert.ok(extension.length===0||extension.length===2&&extension[0]==='Start UTC'&&extension[1]==='End UTC exclusive','Unknown Registry extension');
 assert.ok(rows.every(row=>Array.isArray(row)&&row.length<=headers.length+extension.length),'Unexpected Registry cells outside declared columns');
 return rows.map(row=>row.slice(0,headers.length));
}
function read(rows,{now=Date.now()}={}){
 assert.ok(Array.isArray(rows)&&rows.length<=5001,'Invalid combined Trip Registry');assert.deepEqual(rows[0],headers,'Unexpected combined Trip Registry columns');
 const records=rows.slice(1).filter(row=>row.some(value=>value!==''&&value!=null)).map(row=>{
  assert.ok(row.length<=headers.length&&row.every(value=>value==null||typeof value==='string'),'Invalid combined Registry row');
  const [code,name,nameZh,start,end,storedStatus,websiteState,spreadsheet,filename,key,flag,timezone,month,recordType]=headers.map((_,i)=>row[i]??'');
  assert.ok(['trip','archive','draft'].includes(recordType),'Unknown Registry record type');
  assert.ok(['Past','Current','Upcoming','Unknown'].includes(storedStatus),'Invalid derived Registry status');
  assert.equal(websiteState,spreadsheet?'Sheet linked':filename?'Planner only':'Not added','Conflicting website availability summary');
  assert.ok(Boolean(start)===Boolean(end),'Incomplete trip date range');
  if(recordType==='archive')assert.ok(!spreadsheet&&!timezone&&!start&&!end,'Legacy archive needs reviewed source/date preparation before conversion');
  const record={code,name,nameZh,start,end,spreadsheet,filename,key,flag,timezone,month,recordType};
  record.status=status(record,now);record.websiteState=websiteState;return record;
 });
 // Reuse the existing strict identity/duplicate rules. Runtime lists are views
 // of one source table, never two separately editable data owners.
 // Drafts reserve the same identity/workbook namespace as active trips. Only
 // their public projection is withheld; they cannot bypass normal validation.
 const identities=legacyRows(records.map(record=>record.recordType==='draft'?{...record,recordType:'trip'}:record));
 const entries=readRegistryAllowEmpty(identities.registry);readArchive(identities.pastTrips,entries);
 return records;
}
function readRegistryAllowEmpty(rows){return rows.length===1?[]:readRegistry(rows);}
function legacyRows(records){
 return {registry:[registryHeaders,...records.filter(r=>r.recordType==='trip').map(r=>[r.key,r.code,r.name,r.nameZh,r.flag,r.timezone,r.spreadsheet])],pastTrips:[archiveHeaders,...records.filter(r=>r.recordType==='archive').map(r=>[r.key,r.code,r.name,r.nameZh,r.flag,r.month,r.filename])]};
}
function stage(registry,pastTrips,{tripDates={},now=Date.now()}={}){
 assert.deepEqual(registry?.[0],registryHeaders,'Unexpected legacy Trip Registry columns');
 assert.deepEqual(pastTrips?.[0],archiveHeaders,'Unexpected legacy Past Trips columns');
 const entries=readRegistryAllowEmpty(registry),archives=readArchive(pastTrips,entries);
 assert.ok(Object.keys(tripDates).every(key=>entries.some(e=>e.key===key)),'Dates reference an unregistered trip');
 const records=[...entries.map(e=>({...e,start:tripDates[e.key]?.start??'',end:tripDates[e.key]?.end??'',month:'',filename:'',recordType:'trip'})),...archives.map(e=>({...e,start:'',end:'',timezone:'',spreadsheet:'',recordType:'archive'}))];
 const rows=[headers,...records.map(r=>[r.code,r.name,r.nameZh,r.start,r.end,status(r,now),r.spreadsheet?'Sheet linked':r.filename?'Planner only':'Not added',r.spreadsheet,r.filename,r.key,r.flag,r.timezone,r.month,r.recordType])];
 const parsed=read(rows,{now}),projected=legacyRows(parsed);
 assert.ok(isDeepStrictEqual(projected.registry,registry)&&isDeepStrictEqual(projected.pastTrips,pastTrips),'Combined Registry staging lost legacy values');
 return {rows,status:'staged-only',sheetWritten:false,records:parsed.length,unresolvedDateRanges:parsed.filter(r=>r.status==='Unknown').map(r=>r.key)};
}
module.exports={headers,read,status,stage,legacyRows,canonicalRows};
