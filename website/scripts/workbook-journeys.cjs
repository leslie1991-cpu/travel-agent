// Explicit journey entities; retain day/card anchors, bilingual connections,
// meals and map links without treating source prose as verified constraints.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const groupScalars={id:'Journey key',placement:'Placement',sourceOrder:'Source order',parallelGroup:'Parallel group',suggestedStart:'Start',suggestedArrival:'Arrival'};
const groupPairs={title:'Title',note:'Note'};
const legPairs={from:'From',to:'To',mode:'Mode',duration:'Duration',note:'Note'};
const mealScalars={id:'Meal key',kind:'Kind',placement:'Placement'};
const mealPairs={title:'Title',note:'Note'};
const pairColumns=map=>Object.values(map).flatMap(col=>[col,col+' (中文)']);
const headers={Journeys:['Journey row ID','Date','Section','Order',...Object.values(groupScalars),...pairColumns(groupPairs)],
 'Journey Legs':['Leg row ID','Journey row ID','Order',...pairColumns(legPairs),'Map URL'],
 'Journey Meals':['Meal row ID','Journey row ID','Order',...Object.values(mealScalars),...pairColumns(mealPairs),'Start','Minutes'],
 'Journey Sources':['Source row ID','Journey row ID','Order','URL']};
const types=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,v===null?'null':typeof v]));
const pairCells=(obj,map)=>Object.keys(map).flatMap(k=>obj[k]??['','']);
const scalarCells=(obj,map)=>Object.keys(map).map(k=>obj[k]??'');
const integer=v=>{if(typeof v==='string'&&/^(?:0|[1-9]\d*)$/.test(v))v=Number(v);assert.ok(Number.isSafeInteger(v)&&v>=0,'Expected canonical nonnegative journey integer');return v;};
const ordered=list=>{const sorted=list.slice().sort((a,b)=>a.Order-b.Order);sorted.forEach((r,i)=>assert.equal(r.Order,i+1,'Missing/duplicate journey entity order'));return sorted;};
function coverage(){for(const section of ['arrival','route']){
 const root=section+'.journey[]';
 for(const [path,fields]of [[root,[...Object.keys(groupScalars),...Object.keys(groupPairs),'legs','meals','sources']],[root+'.legs[]',[...Object.keys(legPairs),'map']],[root+'.meals[]',[...Object.keys(mealScalars),...Object.keys(mealPairs),'timing']],[root+'.meals[].timing',['start','minutes']]])assert.deepEqual(shapes[path].split(' ').sort(),fields.sort(),'Review journey mapping after schema change');
}}
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const tables=Object.fromEntries(Object.entries(headers).map(([n,h])=>[n,[h.slice()]])),bindings={groups:{},legs:{},meals:{},sources:{}};
 for(const [r,row]of rows.entries())if(r&&/^(arrival|route) \d{4}-\d\d-\d\d$/.test(String(row[11]))){
  const config=JSON.parse(row[12]),[section,date]=row[11].split(' ');
  for(const [i,group]of (config.journey??[]).entries()){
   const id='journey-'+digest([row[11],i]).slice(0,16);bindings.groups[id]={row:r,index:i,fields:types(group)};
   tables.Journeys.push([id,date,section,i+1,...scalarCells(group,groupScalars),...pairCells(group,groupPairs)]);
   for(const [n,leg]of (group.legs??[]).entries()){
    const lid=id+'-leg-'+(n+1);bindings.legs[lid]={parent:id,fields:types(leg)};tables['Journey Legs'].push([lid,id,n+1,...pairCells(leg,legPairs),leg.map??'']);
   }
   for(const [n,meal]of (group.meals??[]).entries()){
    const mid=id+'-meal-'+(n+1);bindings.meals[mid]={parent:id,fields:types(meal),timing:types(meal.timing??{})};tables['Journey Meals'].push([mid,id,n+1,...scalarCells(meal,mealScalars),...pairCells(meal,mealPairs),meal.timing?.start??'',meal.timing?.minutes??'']);
   }
   for(const [n,url]of (group.sources??[]).entries()){
    assert.equal(typeof url,'string','Journey source must be a URL string');const sid=id+'-source-'+(n+1);bindings.sources[sid]={parent:id};tables['Journey Sources'].push([sid,id,n+1,url]);
   }
  }
 }
 assert.ok(tables.Journeys.length>1,'No prepared journeys');return {version:1,scope:'journey-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function setScalars(target,row,map,fields){for(const [key,col]of Object.entries(map))if(row[col]!==''||Object.hasOwn(fields,key))target[key]=row[col]===''&&fields[key]==='null'?null:fields[key]==='number'?integer(row[col]):row[col];}
function setPairs(target,row,map,fields){for(const [key,col]of Object.entries(map)){const pair=[row[col],row[col+' (中文)']];assert.ok(pair.every(v=>typeof v==='string'),'Expected bilingual journey text cells');if(pair.some(v=>v!=='')||Object.hasOwn(fields,key))target[key]=pair.every(v=>v==='')&&fields[key]==='null'?null:pair;}}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since journeys staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline){
 const trip=baseline.trip;
 assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected journey envelope');assert.equal(stage.version,1);assert.equal(stage.scope,'journey-table-staging');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since journey staging');
assert.deepEqual(stage.bindings,baseline.bindings,'Journey bindings changed');assert.deepEqual(Object.keys(stage.tables).sort(),Object.keys(headers).sort(),'Unexpected journey tables');
 const data={},keys={Journeys:'groups','Journey Legs':'legs','Journey Meals':'meals','Journey Sources':'sources'};
 for(const [name,header]of Object.entries(headers)){
  const table=stage.tables[name];assert.ok(Array.isArray(table)&&table.length<=20000,'Invalid journey table');assert.deepEqual(table[0],header,'Unexpected journey columns');
  const ids=new Set();data[name]=table.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid journey cells');assert.ok(!ids.has(row[0]),'Duplicate journey entity identity');ids.add(row[0]);const out=Object.fromEntries(header.map((k,c)=>[k,row[c]??'']));out.Order=integer(out.Order);assert.ok(out.Order>0,'Journey order must be positive');return out;});assert.deepEqual([...ids].sort(),Object.keys(stage.bindings[keys[name]]).sort(),'Missing/unexpected journey entity identity');
 }
 const children={};for(const name of Object.keys(headers).slice(1)){
  const originals=new Map(baseline.tables[name].slice(1).map(row=>[row[0],row]));
  const byParent=new Map();for(const row of data[name]){const b=stage.bindings[keys[name]][row[headers[name][0]]],id=row['Journey row ID'];assert.ok(id===b.parent&&Object.hasOwn(stage.bindings.groups,id),'Orphan/reassigned journey child');const original=originals.get(row[headers[name][0]]);assert.equal(row.Order,original[2],'Journey child reordering requires coordinated scheduling');if(name==='Journey Meals')for(const col of ['Meal key','Kind','Placement'])assert.equal(row[col],original[headers[name].indexOf(col)],'Meal anchor changes require coordinated scheduling');const list=byParent.get(id)??[];list.push(row);byParent.set(id,list);}children[name]=byParent;
 }
 const patches=[];
 for(const row of data.Journeys){
  const id=row['Journey row ID'],b=stage.bindings.groups[id],original=baseline.tables.Journeys.find(r=>r[0]===id);
  assert.deepEqual([row.Date,row.Section,row.Order],[original[1],original[2],original[3]],'Journey reassignment requires coordinated scheduling');
  for(const key of ['id','placement','sourceOrder','parallelGroup'])assert.equal(String(row[groupScalars[key]]),String(original[headers.Journeys.indexOf(groupScalars[key])]),'Journey anchor changes require coordinated scheduling');
  const group={};setScalars(group,row,groupScalars,b.fields);setPairs(group,row,groupPairs,b.fields);
  for(const [field,table]of [['legs','Journey Legs'],['meals','Journey Meals'],['sources','Journey Sources']]){
   const list=ordered(children[table].get(id)??[]);if(!list.length&&!Object.hasOwn(b.fields,field))continue;
   if(!list.length&&b.fields[field]==='null'){group[field]=null;continue;}
   group[field]=list.map(item=>{
    if(field==='sources')return item.URL;
    const binding=stage.bindings[keys[table]][item[headers[table][0]]],obj={};
    setPairs(obj,item,field==='legs'?legPairs:mealPairs,binding.fields);
    if(field==='legs')setScalars(obj,item,{map:'Map URL'},binding.fields);
    else{setScalars(obj,item,mealScalars,binding.fields);const prior=baseline.tables[table].find(r=>r[0]===item[headers[table][0]]);assert.equal(item['Meal key'],prior[headers[table].indexOf('Meal key')],'Meal identity changes require coordinated references');if(item.Start!==''||item.Minutes!==''||Object.hasOwn(binding.fields,'timing')){if(item.Start===''&&item.Minutes===''&&binding.fields.timing==='null')obj.timing=null;else{obj.timing={};setScalars(obj.timing,item,{start:'Start',minutes:'Minutes'},binding.timing);if(item.Minutes!==''&&binding.timing.minutes===undefined)obj.timing.minutes=integer(item.Minutes);}}}
    return obj;
   });
  }
  patches.push({row:b.row,path:['journey',b.index],value:group});
 }
 return patches;
}
function structure(stage){return require('./workbook-table-assembly.cjs').structure(stage,{"Journeys": ["Journey row ID", "Date", "Section", "Order", "Journey key", "Placement", "Source order", "Parallel group"], "Journey Legs": ["Leg row ID", "Journey row ID", "Order"], "Journey Meals": ["Meal row ID", "Journey row ID", "Order", "Meal key", "Kind", "Placement"], "Journey Sources": ["Source row ID", "Journey row ID", "Order"]});}

module.exports={prepare,compile,decodeTables,structure,headers,coverage};
