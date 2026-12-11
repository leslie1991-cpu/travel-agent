// Base itinerary entities and the separate prepared clocks. Rich route/card
// overlays retain their own identities and are not flattened into base stops.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {importTrip}=require('./import-website-data.cjs');
const {digest}=require('./itinerary-diff.cjs');
const dayFields={0:'Date',1:'Day number',2:'City label',3:'Summary',4:'Lodging',18:'标题',19:'概览',22:'Recommendation',23:'建议'};
const stopFields={5:'Order',6:'Time',7:'Name',8:'Type',9:'Note',10:'Declared source ID',20:'名称',21:'备注',28:'时间',29:'类型'};
const timeFields={14:'Date',15:'Stop order',16:'Start',17:'Minutes'};
const headers={Days:['Day ID',...Object.values(dayFields)],Plan:['Event ID','Day ID',...Object.values(stopFields)],'Event Times':['Timing ID',...Object.values(timeFields)]};
const nonempty=v=>v!==''&&v!==undefined&&v!==null;
function prepare(rows,trip,{storedAssetPaths}={}){
 inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});const source=importTrip(rows,trip,{storedAssetPaths}),tables=Object.fromEntries(Object.entries(headers).map(([name,h])=>[name,[h.slice()]]));
 const bindings={days:{},stops:{},times:{},cells:[]},days=new Map(),stopsByDate=new Map(source.days.map(d=>[d.date,d.stops]));
 const link=(r,c,table,id,field,value)=>{bindings.cells.push({row:r,column:c,table,id,field,type:typeof value});};
 for(const [r,row]of rows.entries())if(r){
  if(/^\d{4}-\d\d-\d\d$/.test(String(row[0]))){
   const date=row[0],did='day-'+date;let day=days.get(date);
   if(!day){day={'Day ID':did};days.set(date,day);bindings.days[did]=true;}
   for(const [column,field]of Object.entries(dayFields))if(nonempty(row[column])){
    assert.ok(!Object.hasOwn(day,field)||String(day[field])===String(row[column]),'Distinct repeated day values require a reviewed mapping: '+field);
    day[field]=row[column];link(r,Number(column),'Days',did,field,row[column]);
   }
   // A validated day-only source row contributes Days, never a fake Plan row.
   if(Object.keys(stopFields).some(column=>nonempty(row[column]))){
   const order=Number(row[5]),stop=stopsByDate.get(date).find(s=>s.id===(row[10]||'stop-'+date+'-'+String(order).padStart(2,'0')));
   assert.ok(stop,'Unresolved stable base-stop identity');const id=stop.id;assert.ok(!Object.hasOwn(bindings.stops,id),'Duplicate base-stop identity');bindings.stops[id]={day:did,row:r};
   tables.Plan.push([id,did,...Object.keys(stopFields).map(c=>row[c]??'')]);
   for(const [column,field]of Object.entries(stopFields))if(nonempty(row[column]))link(r,Number(column),'Plan',id,field,row[column]);
   }
  }
  if(nonempty(row[14])){
   const id='timing-'+(tables['Event Times'].length);bindings.times[id]=true;
   tables['Event Times'].push([id,...Object.keys(timeFields).map(c=>row[c]??'')]);
   for(const [column,field]of Object.entries(timeFields))if(nonempty(row[column]))link(r,Number(column),'Event Times',id,field,row[column]);
  }
 }
 for(const day of days.values())tables.Days.push(headers.Days.map(field=>day[field]??''));
 return {version:1,scope:'base-plan-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since plan staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline){
 const trip=baseline.trip;
 assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected base-plan envelope');
 assert.equal(stage.version,1);assert.equal(stage.scope,'base-plan-table-staging');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since base-plan staging');
assert.deepEqual(stage.bindings,baseline.bindings,'Base-plan bindings changed');assert.deepEqual(Object.keys(stage.tables).sort(),Object.keys(headers).sort(),'Unexpected base-plan tables');
 const indexed={};
 for(const [name,header]of Object.entries(headers)){
  const table=stage.tables[name];assert.ok(Array.isArray(table)&&table.length<=10000,'Invalid base-plan table');assert.deepEqual(table[0],header,'Unexpected base-plan columns');
  const expected=stage.bindings[{Days:'days',Plan:'stops','Event Times':'times'}[name]],map=new Map();
  for(const row of table.slice(1)){
   assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid base-plan cells');
   assert.ok(!map.has(row[0]),'Duplicate base-plan identity');map.set(row[0],Object.fromEntries(header.map((field,c)=>[field,row[c]??''])));
  }
  assert.deepEqual([...map.keys()].sort(),Object.keys(expected).sort(),'Missing/unexpected base-plan identity');indexed[name]=map;
 }
 // Cross-day moves need the coordinated schedule adapter. This converter does
 // not pretend a raw date edit also updates journeys, meals, lodging and cards.
 for(const [id,binding]of Object.entries(stage.bindings.stops))assert.equal(indexed.Plan.get(id)['Day ID'],binding.day,'Cross-day moves require the reviewed coordinated scheduling adapter');
 for(const original of baseline.tables.Days.slice(1))assert.equal(indexed.Days.get(original[0]).Date,original[1],'Trip calendar edits require coordinated bindings');
 for(const original of baseline.tables.Plan.slice(1))assert.equal(String(indexed.Plan.get(original[0]).Order),String(original[2]),'Reordering requires the coordinated scheduling adapter');
 for(const original of baseline.tables.Plan.slice(1))assert.equal(indexed.Plan.get(original[0])['Declared source ID'],original[headers.Plan.indexOf('Declared source ID')],'Declared source identity requires coordinated reference remapping');
 const patches=[],used=new Set();
 for(const cell of stage.bindings.cells){
  let value=indexed[cell.table].get(cell.id)[cell.field];
  if(cell.type==='number'){
   if(typeof value==='string'&&/^(?:0|[1-9]\d*)$/.test(value))value=Number(value);
   assert.ok(Number.isFinite(value),'Invalid numeric base-plan cell');
  }else assert.equal(typeof value,'string','Expected text base-plan cell');
  patches.push({row:cell.row,column:cell.column,value});used.add(JSON.stringify([cell.table,cell.id,cell.field]));
 }
 for(const [name,map]of Object.entries(indexed))for(const [id,row]of map)for(const [field,value]of Object.entries(row)){
  if([headers[name][0],...(name==='Plan'?['Day ID']:[])].includes(field))continue;
  assert.ok(used.has(JSON.stringify([name,id,field]))||value==='','New values in originally absent grid fields require explicit bindings');
 }
 return patches;
}
function structure(stage){return require('./workbook-table-assembly.cjs').structure(stage,{"Days": ["Day ID", "Date"], "Plan": ["Event ID", "Order", "Declared source ID"]});}

module.exports={prepare,compile,decodeTables,structure,headers};
