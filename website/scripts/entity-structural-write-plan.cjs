// Atomic Google batch preparation only. Authentication, coordinator locking,
// fresh repeated reads, pin adoption and transport/read-back remain mandatory.
const assert=require('node:assert/strict'),planner=require('./entity-structural-schedule.cjs'),reader=require('./workbook-normalized-reader.cjs'),compact=require('./workbook-compact.cjs');
const {digest}=require('./itinerary-diff.cjs');
const normalize=tables=>Object.fromEntries(Object.entries(tables).map(([name,table])=>[name,table.map(row=>row.map(value=>String(value??'')))]));
const literal=value=>({userEnteredValue:typeof value==='number'?{numberValue:value}:typeof value==='boolean'?{boolValue:value}:{stringValue:String(value??'')}});
function update(sheetId,start,table,width){return {updateCells:{range:{sheetId,startRowIndex:start,endRowIndex:start+table.length,startColumnIndex:0,endColumnIndex:width},rows:table.map(row=>({values:Array.from({length:width},(_,c)=>literal(row[c]??''))})),fields:'userEnteredValue'}};}
function plan(before,request,candidate,context,options){
 const checked=planner.verify(before,request,candidate,options),old=reader.readManifest(before.manifestTable),next=reader.readManifest(candidate.manifestTable);
 assert.deepEqual(next.physical,old.physical,'New domains require a separate source migration');
 const {physical,layout,formulas,metadata,history,manifestSheet='Source layout',prefix=''}=context;
 assert.ok(typeof prefix==='string'&&!/[\[\]*?:/\\\x00-\x1f]/.test(prefix),'Invalid table prefix');
 assert.deepEqual(reader.readManifest(layout),old,'Source layout changed before batch planning');
 assert.deepEqual(normalize(compact.split(old,physical)),normalize(before.tabs),'Physical source changed before batch planning');
 const names=Object.keys(old.physical.groups),ids=new Set(),meta=name=>{
  const value=metadata[name];assert.ok(value&&Number.isSafeInteger(value.id)&&value.id>=0&&Number.isSafeInteger(value.rows)&&value.rows>0&&Number.isSafeInteger(value.columns)&&value.columns>0,'Missing physical sheet metadata');return value;
 };
 for(const name of [...names.map(name=>prefix+name),manifestSheet]){const value=meta(name);assert.ok(!ids.has(value.id),'Sheet identities overlap');ids.add(value.id);}
 const touched=new Set([manifestSheet]),requests=[],sections=[],rowCounts=new Map([...names.map(name=>prefix+name),manifestSheet].map(name=>[name,meta(name).rows]));
 for(const name of names){
  const grid=physical[name],sheet=prefix+name;assert.ok(meta(sheet).rows>=grid.length,'Source grid dimensions changed');
  for(let r=2;r<grid.length;r++)if(grid[r][0]==='Section'){
   const table=grid[r][1],start=r+2;let end=start;while(end<grid.length&&grid[end][0]!=='End section')end++;
   assert.ok(end<grid.length,'Missing section boundary');
   if(digest(normalize({table:before.tabs[table]}))!==digest(normalize({table:candidate.tabs[table]})))sections.push({sheet,table,start,end});
   r=end;
  }
 }
 const formulaFree=(name,start,end)=>{
  assert.ok(Array.isArray(formulas[name]),'Complete formula read is required');
  const original=name===manifestSheet?layout:physical[name.slice(prefix.length)];
  for(let r=start;r<end;r++){
   const actual=formulas[name][r]??[],expected=original[r]??[];
   assert.ok(!actual.some(value=>typeof value==='string'&&value.startsWith('=')),'Structural scheduling cannot overwrite or delete a formula');
   for(let c=0;c<Math.max(actual.length,expected.length);c++)assert.equal(String(actual[c]??''),String(expected[c]??''),'Source changed between value/formula reads');
  }
 };
 // Descending physical positions keep later sections stable while a changed
 // section grows/shrinks. Section labels, headers and unrelated blanks stay put.
 sections.sort((a,b)=>a.sheet.localeCompare(b.sheet)||b.start-a.start);
 for(const section of sections){
  const {sheet,table,start,end}=section,m=meta(sheet),rows=candidate.tabs[table].slice(1),width=candidate.tabs[table][0].length;
  assert.ok(m.columns>=width,'Source column dimensions changed');formulaFree(sheet,start,end);touched.add(sheet);
  const delta=rows.length-(end-start);
  if(delta>0){
   if(end+delta>rowCounts.get(sheet)){const length=end+delta-rowCounts.get(sheet);requests.push({appendDimension:{sheetId:m.id,dimension:'ROWS',length}});rowCounts.set(sheet,rowCounts.get(sheet)+length);}
   requests.push({insertDimension:{range:{sheetId:m.id,dimension:'ROWS',startIndex:end,endIndex:end+delta},inheritFromBefore:true}});
  }
  if(delta<0)requests.push({deleteDimension:{range:{sheetId:m.id,dimension:'ROWS',startIndex:start+rows.length,endIndex:end}}});
  rowCounts.set(sheet,rowCounts.get(sheet)+delta);
  if(rows.length)requests.push(update(m.id,start,rows,width));
 }
 const layoutMeta=meta(manifestSheet),length=Math.max(layout.length,candidate.manifestTable.length);
 assert.ok(layoutMeta.rows>=layout.length&&layoutMeta.columns>=2,'Layout grid dimensions changed');formulaFree(manifestSheet,0,layout.length);
 if(length>layoutMeta.rows)requests.push({appendDimension:{sheetId:layoutMeta.id,dimension:'ROWS',length:length-layoutMeta.rows}});
 requests.push(update(layoutMeta.id,0,Array.from({length},(_,i)=>candidate.manifestTable[i]??['','']),2));
 assert.deepEqual(Object.keys(formulas).sort(),[...touched].sort(),'Formula reads must cover exactly the touched sheets');
 // Require a previously stored, exact prepared journal record. The coordinator
 // authenticates its actor and authorizes this request; this helper cannot do so.
 assert.ok(history&&Number.isSafeInteger(history.sheetId)&&history.sheetId>=0&&!ids.has(history.sheetId)&&Number.isSafeInteger(history.row)&&history.row>=1,'A distinct prepared history row is required');
 const record=history.record;assert.ok(record?.v===2&&record.kind==='structural-schedule'&&record.state==='prepared'&&record.trip===before.trip,'Invalid structural history record');
 assert.equal(Object.keys(record).sort().join(),'actor,createdAt,id,kind,proof,requestHash,state,transition,trip,v','Unexpected structural history fields');assert.ok(typeof record.createdAt==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(record.createdAt)&&Number.isFinite(Date.parse(record.createdAt)),'Invalid history timestamp');
 assert.match(record.id??'',/^[A-Za-z0-9-]{16,80}$/);assert.match(record.actor??'',/^[a-f0-9]{64}$/);assert.equal(record.requestHash,digest({request,actor:record.actor}));assert.deepEqual(record.transition,checked.transition,'History is bound to a different source change');
 const body={...record};delete body.proof;delete body.state;assert.equal(record.proof,digest(body),'History proof changed');
 const expected=[record.id,record.trip,record.requestHash,record.createdAt,'prepared',JSON.stringify(record)];assert.deepEqual(history.current,expected,'Prepared history changed before batch planning');
 const committed={...record,state:'committed'},text=JSON.stringify(committed);assert.ok(text.length<=42000,'Structural history needs a bounded archival format');
 requests.push({updateCells:{range:{sheetId:history.sheetId,startRowIndex:history.row,endRowIndex:history.row+1,startColumnIndex:4,endColumnIndex:6},rows:[{values:[literal('committed'),literal(text)]}],fields:'userEnteredValue'}});
 assert.ok(requests.length<=1000,'Structural batch is too large');
 return {v:1,trip:before.trip,requests,committed,sourceRevision:checked.transition.afterSourceRevision,touchedSheets:[...touched],writesEnabled:false};
}
module.exports={plan};
