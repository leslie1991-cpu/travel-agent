// Compact entity source -> existing verified same-day scheduling engine -> typed
// clock patches. No legacy Sheet reads, row moves, content rewrites or layout reset.
const assert=require('node:assert/strict');
const feed=require('./entity-table-feed.cjs'),reader=require('./workbook-normalized-reader.cjs'),compact=require('./workbook-compact.cjs');
const source=require('./schedule-source.cjs'),tx=require('./schedule-transactions.cjs');
const {digest}=require('./itinerary-diff.cjs');
const clone=v=>JSON.parse(JSON.stringify(v));
const tag='entity-time-context-v1';
const editable={Plan:['Time','时间'],'Event Times':['Start','Minutes'],Cards:['Time','Time (中文)'],'Card Timing':['Start','Minutes'],Journeys:['Start','Arrival'],'Journey Meals':['Start','Minutes'],'Food Meals':['Suggested start'],'Food Timing':['Start','Minutes']};
function encode(envelope){
 const context=clone(envelope);delete context.retrievedAt;delete context.tabs;
 const rows=[[tag,JSON.stringify(context)]];
 for(const name of Object.keys(envelope.tabs).sort())for(const [r,row]of envelope.tabs[name].entries())rows.push([name,r,...clone(row)]);
 return rows;
}
function decode(rows){
 assert.ok(Array.isArray(rows)&&rows[0]?.length===2&&rows[0][0]===tag,'Compact scheduling source unavailable');
 const envelope=JSON.parse(rows[0][1]);assert.ok(!Object.hasOwn(envelope,'tabs')&&!Object.hasOwn(envelope,'retrievedAt'),'Unexpected compact scheduling context');envelope.tabs={};
 for(const row of rows.slice(1)){
  assert.ok(Array.isArray(row)&&typeof row[0]==='string'&&Number.isSafeInteger(row[1])&&row[1]>=0,'Invalid compact scheduling row');
  const table=envelope.tabs[row[0]]??(envelope.tabs[row[0]]=[]);assert.equal(row[1],table.length,'Missing or duplicate compact scheduling row');table.push(row.slice(2));
 }
 envelope.retrievedAt=new Date().toISOString();return envelope;
}
function load(rows,policy){
 const envelope=decode(rows),result=feed.read(envelope,{publicFlightDetails:policy}),manifest=reader.readManifest(envelope.manifestTable);
 assert.ok(manifest.physical,'Compact scheduling requires explicit physical groups');
 const compiled=reader.compile(manifest,envelope.tabs,{sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance});
 return {envelope,result,manifest,canonical:compiled.rows};
}
function permitted(rows,row,column){
 if(row<1||column<3||column>=32)return false;
 const [table,index]=rows[row];if(index===0)return false;
 const header=rows.find(r=>r[0]===table&&r[1]===0)?.slice(2);
 return editable[table]?.includes(header?.[column-2])===true;
}
function factory(now=Date.now(),{publicFlightDetails=false}={}){
 const model=rows=>{const value=load(rows,publicFlightDetails);value.adapter=source.factory(value.envelope.trip,publicFlightDetails,now);return value;};
 function validate(before,after){
  assert.equal(before.length,after.length,'Compact schedule cannot add or remove entities');assert.deepEqual(before[0],after[0],'Scheduling dependencies changed');
  for(let r=1;r<before.length;r++){
   assert.equal(before[r].length,after[r].length,'Scheduling row shape changed');
   for(let c=0;c<before[r].length;c++)if(digest(before[r][c])!==digest(after[r][c]))assert.ok(permitted(before,r,c),'Immutable entity field changed');
  }
  const a=model(before),b=model(after);a.adapter.validate(a.canonical,b.canonical);
  for(const name of ['bookings','finances'])assert.deepEqual(a.result.source.tripSource.trips[a.envelope.trip].sections[name],b.result.source.tripSource.trips[b.envelope.trip].sections[name],'Protected booking/finance data changed');
  return b;
 }
 return {
  describe(rows){const v=model(rows),result=v.adapter.describe(v.canonical);return {...result,sourceRevision:digest(rows),sourceFormat:feed.format};},
  prepare(rows,operations){
   const v=model(rows),result=v.adapter.prepare(v.canonical,operations),canonical=tx.patch(v.canonical,result.writes),families=reader.defaultFamilies(),prepared={};
   for(const name of ['plan','cards','journeys'])Object.assign(prepared,families[name].prepare(canonical,v.envelope.trip).tables);
   const next=clone(rows),generated=new Map();
   for(const [name,table]of Object.entries(prepared))generated.set(name,new Map(table.slice(1).map(row=>[row[0],row])));
   const writes=[];
   for(let r=1;r<rows.length;r++){
    const [name,index,...cells]=rows[r];if(index===0||!editable[name])continue;
    const header=v.envelope.tabs[name][0],replacement=generated.get(name)?.get(cells[0]);assert.ok(replacement,'Scheduling entity identity changed');
    assert.equal(prepared[name].length,v.envelope.tabs[name].length,'Scheduling entity count changed');
    for(const field of editable[name]){
     const c=header.indexOf(field);assert.ok(c>=0,'Missing scheduling clock column');const value=replacement[c]??'',previous=cells[c]??'';
     // Google display values and the pure preparer may represent equal numbers
     // with different types; never turn that into unrelated source writes.
     if(String(value)===String(previous))continue;
     const typed=typeof previous==='string'?String(value):value;assert.ok(permitted(rows,r,c+2),'Invalid entity clock target');
     next[r][c+2]=typed;writes.push({row:r,column:c+2,before:previous,value:typed});
    }
   }
   assert.ok(writes.length,'No scheduling changes');
   const after=validate(rows,next),expected=require('./import-website-data.cjs').importTrip(canonical,v.envelope.trip);
   assert.deepEqual(after.result.source.tripSource.trips[v.envelope.trip],expected,'Compact clock projection lost a coordinated source change');
   return {writes};
  },validate,validateUndo:validate,
 };
}
function labels(rows,writes){
 return writes.map(write=>{
  assert.ok(permitted(rows,write.row,write.column),'Immutable entity history target');
  const [name,index,id]=rows[write.row],header=rows.find(row=>row[0]===name&&row[1]===0);
  return name+' · '+id+' · '+header[write.column];
 });
}
// Translate virtual journal cells against fresh physical sections. Blank inserted
// rows are skipped exactly as in the compact reader; offsets are never cached.
function locate(rows,physical,writes){
 const envelope=decode(rows),manifest=reader.readManifest(envelope.manifestTable),tables=compact.split(manifest,physical);
 const normalized=v=>Object.fromEntries(Object.entries(v).map(([k,t])=>[k,t.map(r=>r.map(c=>String(c??'')))]));
 assert.deepEqual(normalized(tables),normalized(envelope.tabs),'Physical sections changed during scheduling');
 const positions=new Map();
 for(const [sheet,grid]of Object.entries(physical)){
  let section=null,index=0;
  for(let r=2;r<grid.length;r++){
   const cells=grid[r];if(cells.every(c=>c===''||c===null||c===undefined))continue;
   if(cells[0]==='Section'){section=cells[1];index=0;}
   else if(cells[0]==='End section')section=null;
   else if(section){positions.set(JSON.stringify([section,index++]),{sheet,row:r});}
  }
 }
 return writes.map(write=>{
  assert.ok(permitted(rows,write.row,write.column),'Immutable entity write target');const [name,index]=rows[write.row],position=positions.get(JSON.stringify([name,index]));assert.ok(position,'Entity target missing');
  assert.equal(digest(rows[write.row][write.column]??''),digest(write.before),'Entity source cell changed');
  return {...write,...position,column:write.column-2};
 });
}
module.exports={encode,decode,factory,labels,locate,source:feed};
