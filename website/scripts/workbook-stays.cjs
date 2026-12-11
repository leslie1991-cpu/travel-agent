// Entity-column stay mapping. Staging only: no source activation or Google writes.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const scalar={nameZh:'名称',lodgingZh:'Lodging (中文)',bookingHotel:'Booking hotel key',checkIn:'Check-in time',checkOut:'Check-out time'};
const costs={currency:'Currency',totalMinor:'Total minor units',travellers:'Travellers',nights:'Nights'};
const amenities={breakfast:'Breakfast',dryer:'Dryer',gym:'Gym',laundry:'Laundry',elevator:'Elevator'};
const headers={Stays:['Stay ID','Order','Hotel name',...Object.values(scalar),'Display name','显示名称',...Object.values(costs),...Object.values(amenities)],
 'Stay Addresses':['Stay ID','Order','Address']};
function coverage(){
 assert.deepEqual([...Object.keys(scalar),'address','displayName','amenities','cost'].sort(),shapes['stays.*'].split(' ').sort(),'Review stay columns after schema change');
 for(const [path,map]of [['stays.*.cost',costs],['stays.*.amenities',amenities]])assert.deepEqual(Object.keys(map).sort(),shapes[path].split(' ').sort(),'Review nested stay columns after schema change');
}
const presence=value=>Object.fromEntries(Object.entries(value).map(([k,v])=>[k,v===null?'null':Array.isArray(v)?'array':typeof v]));
const exact=(value,keys,label)=>assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k)),'Unexpected '+label);
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const r=rows.findIndex((row,i)=>i&&row[11]==='stays');assert.ok(r>0,'Missing stay source');
 const stays=JSON.parse(rows[r][12]),tables=Object.fromEntries(Object.entries(headers).map(([name,h])=>[name,[h.slice()]])),bindings={};
 for(const [i,[name,stay]]of Object.entries(stays).entries()){
  assert.ok(stay.displayName==null||Array.isArray(stay.displayName)&&stay.displayName.length===2&&stay.displayName.every(v=>typeof v==='string'),'Expected two display-name cells');
  const id='stay-'+(i+1);bindings[id]={fields:presence(stay),amenities:presence(stay.amenities??{}),cost:presence(stay.cost??{})};
  tables.Stays.push([id,i+1,name,...Object.keys(scalar).map(k=>typeof stay[k]==='boolean'?(stay[k]?'yes':'no'):stay[k]??''),...(stay.displayName??['','']),
   ...Object.keys(costs).map(k=>stay.cost?.[k]??''),...Object.keys(amenities).map(k=>stay.amenities?.[k]===true?'yes':stay.amenities?.[k]===false?'no':'')]);
  (stay.address??[]).forEach((address,n)=>tables['Stay Addresses'].push([id,n+1,address]));
 }
 return {version:1,scope:'stay-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function integer(value){
 if(typeof value==='string'&&/^(?:0|[1-9]\d*)$/.test(value))value=Number(value);
 assert.ok(Number.isSafeInteger(value)&&value>=0,'Expected a canonical safe integer');return value;
}
function ordered(rows){const sorted=rows.slice().sort((a,b)=>a.Order-b.Order);sorted.forEach((r,i)=>assert.equal(r.Order,i+1,'Missing/duplicate stay or address order'));return sorted;}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since stays staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline){
 const trip=baseline.trip;
 exact(stage,['version','scope','trip','sourceRevision','bindings','tables'],'stay staging envelope');
 assert.equal(stage.version,1);assert.equal(stage.scope,'stay-table-staging');assert.equal(stage.trip,trip,'Wrong trip');
 assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since stay-table staging');
assert.deepEqual(stage.bindings,baseline.bindings,'Stay bindings changed');exact(stage.tables,Object.keys(headers),'stay tables');
 const data={};
 for(const [name,header]of Object.entries(headers)){
  const table=stage.tables[name];assert.ok(Array.isArray(table)&&table.length<=10000,'Invalid stay table');assert.deepEqual(table[0],header,'Unexpected stay columns');
  data[name]=table.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid stay cells');const value=Object.fromEntries(header.map((k,i)=>[k,row[i]??'']));value.Order=integer(value.Order);return value;});
 }
 const ids=new Set();for(const row of data.Stays){assert.ok(!ids.has(row['Stay ID']),'Duplicate stay identity');ids.add(row['Stay ID']);}
 assert.deepEqual([...ids].sort(),Object.keys(stage.bindings).sort(),'Missing/unexpected stay identity');
 const addresses=new Map();
 for(const row of data['Stay Addresses']){const id=row['Stay ID'];assert.ok(ids.has(id),'Orphan stay address');assert.equal(typeof row.Address,'string');const list=addresses.get(id)??[];list.push(row);addresses.set(id,list);}
 const result={};
 const originalNames=new Map(baseline.tables.Stays.slice(1).map(row=>[row[0],row[2]]));
 for(const row of ordered(data.Stays)){
  const id=row['Stay ID'],binding=stage.bindings[id],name=row['Hotel name'],stay={};
  assert.ok(typeof name==='string'&&name.trim()&&!Object.hasOwn(result,name)&&!['__proto__','constructor','prototype'].includes(name),'Invalid/duplicate hotel identity');
  assert.equal(name,originalNames.get(id),'Hotel identity changes require coordinated reference remapping');
  for(const [field,col]of Object.entries(scalar))if(row[col]!==''||Object.hasOwn(binding.fields,field)){assert.equal(typeof row[col],'string');if(binding.fields[field]==='boolean'){assert.equal(field,'bookingHotel','Unexpected boolean stay field');assert.ok(['yes','no'].includes(row[col]),'Booking hotel flag must be yes/no');stay[field]=row[col]==='yes';}else stay[field]=row[col]===''&&binding.fields[field]==='null'?null:row[col];}
  const display=[row['Display name'],row['显示名称']];
  if(display.some(v=>v!=='')||Object.hasOwn(binding.fields,'displayName')){assert.ok(display.every(v=>typeof v==='string'),'Invalid display names');stay.displayName=display.every(v=>v==='')&&binding.fields.displayName==='null'?null:display;}
  if(addresses.has(id)||Object.hasOwn(binding.fields,'address'))stay.address=!addresses.has(id)&&binding.fields.address==='null'?null:ordered(addresses.get(id)??[]).map(r=>r.Address);
  const costFields=Object.entries(costs);
  if(costFields.some(([,col])=>row[col]!=='')||Object.hasOwn(binding.fields,'cost')){
   if(costFields.every(([,col])=>row[col]==='')&&binding.fields.cost==='null')stay.cost=null;
   else{assert.ok(costFields.every(([,col])=>row[col]!==''),'Incomplete stay cost');
    stay.cost=Object.fromEntries(costFields.map(([field,col])=>[field,field==='currency'?row[col]:integer(row[col])]));}
  }
  if(Object.values(amenities).some(col=>row[col]!=='')||Object.hasOwn(binding.fields,'amenities')){
   if(Object.values(amenities).every(col=>row[col]==='')&&binding.fields.amenities==='null')stay.amenities=null;
   else{stay.amenities={};for(const [field,col]of Object.entries(amenities)){
    const value=row[col];if(value===''&&!Object.hasOwn(binding.amenities,field))continue;
    // Clearing an existing amenity means unknown, including a former yes/no.
    // An absent field was handled above and remains absent.
    if(value==='')stay.amenities[field]=null;
    else{assert.ok(['yes','no'].includes(value),'Amenity must be yes/no; only originally unknown amenities may stay blank');stay.amenities[field]=value==='yes';}
   }}
  }
  result[name]=stay;
 }
 return [{section:'stays',path:[],value:result}];
}
function structure(stage){return require('./workbook-table-assembly.cjs').structure(stage,{"Stays": ["Stay ID", "Hotel name"]});}

module.exports={prepare,compile,decodeTables,structure,headers,coverage};
