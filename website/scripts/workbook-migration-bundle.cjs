// Compose reviewed family converters against one unchanged source revision.
// Remaining families still come from Website Data: NOT a source cutover format.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const converters={cards:require('./workbook-cards.cjs'),context:require('./workbook-context.cjs'),bookingRecords:require('./workbook-booking-records.cjs'),guides:require('./workbook-guides.cjs'),journeys:require('./workbook-journeys.cjs'),reading:require('./workbook-reading.cjs'),plan:require('./workbook-plan.cjs'),flights:require('./workbook-flights.cjs'),stays:require('./workbook-stays.cjs'),quizzes:require('./workbook-quizzes.cjs')};
function names(rows){
 const configs=new Map(rows.slice(1).filter(r=>r[11]).map(r=>[r[11],JSON.parse(r[12])]));
 return ['plan','cards','context','bookingRecords',...([...configs].some(([k,v])=>/^route /.test(k)&&v.stops?.some(s=>s.guide))?['guides']:[]),...([...configs].some(([k,v])=>/^(arrival|route) /.test(k)&&v.journey?.length)?['journeys']:[]),...([...configs].some(([k,v])=>/^(arrival|route) /.test(k)&&(v.cityGuide||v.regionGuide||v.topicGuides?.length))?['reading']:[]),...(configs.get('bookings')?.flights?['flights']:[]),...(configs.has('stays')?['stays']:[]),...(configs.get('overview')?.quiz||[...configs.keys()].some(k=>k.startsWith('quiz '))?['quizzes']:[])];
}
function prepare(rows,trip){return {version:1,scope:'family-table-migration',trip,sourceRevision:digest(rows),stages:Object.fromEntries(names(rows).map(name=>[name,converters[name].prepare(rows,trip)]))};}
function mergeCandidates(rows,trip,candidates){
 const next=structuredClone(rows),owners=[],configs=new Map();
 const overlaps=(a,b)=>a.slice(0,Math.min(a.length,b.length)).every((part,i)=>part===b[i]);
 function own(path,name){assert.ok(!owners.some(o=>overlaps(o.path,path)),'Conflicting migration field ownership');owners.push({path,name});}
 function changes(before,after,path=[]){
  if(isDeepStrictEqual(before,after))return [];
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  if(object(before)&&object(after))return [...new Set([...Object.keys(before),...Object.keys(after)])].flatMap(key=>{
   assert.ok(!['__proto__','constructor','prototype'].includes(key),'Unsafe configuration key');
   if(!Object.hasOwn(after,key))return [{path:[...path,key],remove:true}];
   if(!Object.hasOwn(before,key))return [{path:[...path,key],value:after[key]}];
   return changes(before[key],after[key],[...path,key]);
  });
  if(Array.isArray(before)&&Array.isArray(after)&&before.length===after.length&&before.every(object)&&after.every(object)){
   // Positional merging is safe only while explicit element identities stay in
   // the same order. Otherwise one family's edit could land on another record.
   const identities=[['id'],['sourceId','sourcePart'],['sourceOrder','sourcePart','parallelGroup'],['date','number']];
   const keys=identities.find(keys=>{
    const all=[...before,...after];
    if(!all.every(v=>Object.hasOwn(v,keys[0])&&v[keys[0]]!==undefined))return false;
    const id=v=>JSON.stringify(keys.map(k=>v[k]??null));
    return new Set(before.map(id)).size===before.length&&new Set(after.map(id)).size===after.length;
   });
   if(keys&&before.every((v,i)=>keys.every(k=>isDeepStrictEqual(v[k],after[i][k]))))return before.flatMap((v,i)=>changes(v,after[i],[...path,String(i)]));
  }
  return [{path,value:after}];
 }
 for(const [name,candidate]of candidates){
  assert.equal(candidate.length,rows.length,'Unexpected source row addition');
  for(const [r,row]of candidate.entries()){
   assert.equal(row.length,rows[r].length,'Unexpected source row-width change');
   for(const [c,value]of row.entries())if(value!==rows[r][c]){
    if(r>0&&c===12&&rows[r][11]){
     const original=JSON.parse(rows[r][c]),changed=JSON.parse(value);
     for(const patch of changes(original,changed)){
      own(['config',r,...patch.path],name);let current=configs.get(r)??structuredClone(original);
      if(!patch.path.length)current=structuredClone(patch.value);
      else{let parent=current;for(const key of patch.path.slice(0,-1))parent=parent[key];if(patch.remove)delete parent[patch.path.at(-1)];else Object.defineProperty(parent,patch.path.at(-1),{value:structuredClone(patch.value),writable:true,configurable:true,enumerable:true});}
      configs.set(r,current);
     }
    }else{own(['grid',r,c],name);next[r][c]=value;}
   }
  }
 }
 for(const [r,value]of configs)next[r][12]=JSON.stringify(value);
 checkPrivacy(projectExport({trips:{[trip]:importTrip(next,trip)}}),{includePublicFlightDetails:true});return next;
}
function compile(bundle,rows,trip){
 assert.deepEqual(Object.keys(bundle).sort(),['version','scope','trip','sourceRevision','stages'].sort(),'Unexpected migration bundle');
 assert.equal(bundle.version,1);assert.equal(bundle.scope,'family-table-migration');assert.equal(bundle.trip,trip,'Wrong trip');assert.equal(bundle.sourceRevision,digest(rows),'Source changed since migration bundle');
 assert.deepEqual(Object.keys(bundle.stages).sort(),names(rows).sort(),'Unknown/missing migration family');
 return mergeCandidates(rows,trip,Object.entries(bundle.stages).map(([name,stage])=>[name,converters[name].compile(stage,rows,trip)]));
}
function verifyParity(bundle,rows,trip){
 const before={trips:{[trip]:importTrip(rows,trip)}},next=compile(bundle,rows,trip),after={trips:{[trip]:importTrip(next,trip)}};
 assert.equal(digest(before),digest(after),'Staged family tables change the full source');
 assert.equal(digest(projectExport(before)),digest(projectExport(after)),'Staged family tables change public output');
 const preservation=enforcePreservation(compareItineraries(before,after));
 return {sourceDigest:digest(before),publicDigest:digest(projectExport(after)),preservation:preservation.counts,
  families:Object.keys(bundle.stages),tables:Object.fromEntries(Object.values(bundle.stages).flatMap(s=>Object.entries(s.tables).map(([name,rows])=>[name,rows.length-1]))),
  complete:false,cutoverReady:false,remaining:['rich-card-entities','remaining-map-bindings','artwork-and-climate','checklist-and-private-source-metadata','original-finance-binding','Registry-profile-join','full-normalized-source-reader','coordinated-writer-and-refresh','browser-and-release-verification']};
}
function sheetTables(bundle){
 const tables={};for(const stage of Object.values(bundle.stages))for(const [name,table]of Object.entries(stage.tables)){
  const title='Migration '+name;assert.ok(!Object.hasOwn(tables,title),'Conflicting migration table name');
  tables[title]=table.map(row=>row.map(value=>String(value)));
 }
 return tables;
}
function literalOperations(bundle){
 return Object.entries(sheetTables(bundle)).map(([title,table])=>({type:'update_cells',sheet_title:title,start_row:0,start_col:0,
  rows:table.map(row=>row.map(value=>({value}))),fields:'userEnteredValue'}));
}
function readback(bundle,rows,trip,captures){
 // Rehydrate complete connector pages, never the prepared values masquerading
 // as Google evidence. This accepts reads only; it cannot activate or write.
 const {assemble}=require('./connector-sheet-pages.cjs'),expected=sheetTables(bundle),next=structuredClone(bundle);
 assert.deepEqual(Object.keys(captures).sort(),Object.keys(expected).sort(),'Missing/unexpected migration read-back tables');
 for(const [title,want]of Object.entries(expected)){
  const capture=assemble(captures[title]);assert.ok(isDeepStrictEqual(capture.chips??{},{}),'Unexpected smart chips in literal migration cells');
  const actual=Array.isArray(capture)?capture:capture.values;assert.equal(actual.length,want.length,'Migration read-back row count changed');
  const table=actual.map((row,r)=>{
   assert.ok(row.length<=want[r].length,'Unexpected migration read-back columns');
   const values=Array.from({length:want[r].length},(_,c)=>{const value=row[c]??'';assert.ok(typeof value==='string'||typeof value==='number'&&Number.isFinite(value),'Invalid migration read-back cell');return String(value);});
   assert.ok(isDeepStrictEqual(values,want[r]),'Migration read-back differs from prepared literal cells at '+title+' row '+(r+1));return values;
  });
  const name=title.replace(/^Migration /,'');const owner=Object.values(next.stages).find(stage=>Object.hasOwn(stage.tables,name));assert.ok(owner,'Unknown migration read-back owner');owner.tables[name]=table;
 }
 return {bundle:next,report:verifyParity(next,rows,trip)};
}
module.exports={prepare,compile,verifyParity,sheetTables,literalOperations,mergeCandidates,readback};
