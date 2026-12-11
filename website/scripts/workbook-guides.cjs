// Explicit attraction-guide entities. These columns preserve complete editorial
// content; they do not establish opening-hour, image-rights or route verification.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const d=(label,type='s')=>({label,type});
const maps={
 Guides:{label:d('Label','p'),about:d('About','p'),aboutExtended:d('More detail','p'),verification:d('Verification','p'),researchStatus:d('Research status','p'),source:d('Source URL')},
 'Guide Sources':{url:d('URL'),label:d('Label','p')},
 'Guide Gallery':{image:d('Image key'),label:d('Caption','p'),source:d('Source URL'),kind:d('Kind')},
 'Guide Highlights':{image:d('Image key'),imageSearch:d('Image search'),imageStatus:d('Image status'),label:d('Label','p'),source:d('Source URL'),description:d('Description','p'),why:d('Why','p'),availability:d('Availability')},
 'Highlight Assets':{filePage:d('File page'),fileName:d('File name'),author:d('Author'),license:d('License'),status:d('Status'),caption:d('Caption','p')},
 'Guide Visits':{checked:d('Checked'),notes:d('Notes','p'),referenceAdultAdmissionCNY:d('Adult admission CNY','n'),source:d('Source URL'),status:d('Status','t'),referenceAdultAdmissionJPY:d('Adult admission JPY','n'),referenceTotalJPY:d('Total JPY','n'),hours:d('Hours','t'),payment:d('Payment','p'),admission:d('Admission','p'),closureStart:d('Closure starts'),closureEnd:d('Closure ends'),affected:d('Affected','p')},
 'Guide Booking':{bookingChannel:d('Booking channel','p'),bookingCheckDate:d('Booking checked'),bookingWindowDays:d('Window days','n'),checked:d('Checked'),currency:d('Currency'),notes:d('Notes','p'),referenceAdultReturnFare:d('Adult return fare','n'),referenceTotal:d('Total','n'),status:d('Status','t'),travellers:d('Travellers','n')},
 'Guide Restaurants':{name:d('Name','p'),address:d('Address','t'),hours:d('Hours','t'),priceNote:d('Price note','t'),website:d('Website'),source:d('Source URL'),maps:d('Map URL'),phone:d('Phone'),notes:d('Notes','p'),dinnerBudgetJPY:d('Dinner budget JPY','r'),budgetBasis:d('Budget basis','t'),tabelogUrl:d('Tabelog URL'),reservationPolicy:d('Reservation policy','p'),checked:d('Checked'),tabelogRating:d('Tabelog rating','n'),tabelogReviewCount:d('Review count','n'),reservationUrl:d('Reservation URL')},
 'Guide Shops':{name:d('Name','p'),description:d('Description','p'),source:d('Source URL')},
 'Guide Alternatives':{name:d('Name','p'),reason:d('Reason','p'),referenceAdmissionCNY:d('Admission CNY','n'),source:d('Source URL')}
};
const colNames=map=>Object.values(map).flatMap(({label,type})=>type==='r'?[label+' min',label+' max']:['p','t'].includes(type)?[label,label+' (中文)']:[label]);
const children={'Guide Sources':'sources','Guide Gallery':'gallery','Guide Highlights':'highlights','Guide Visits':'visitorInfo','Guide Booking':'bookingInfo','Guide Restaurants':'restaurants','Guide Shops':'shops','Guide Alternatives':'alternative'};
const lists=new Set(['Guide Sources','Guide Gallery','Guide Highlights','Guide Restaurants','Guide Shops']);
const notes=['facts','photoSpots','closureWarnings','tips'];
const headers=Object.fromEntries(Object.entries(maps).map(([table,map])=>[table,[...(table==='Guides'?['Guide row ID','Date','Card order']:table==='Highlight Assets'?['Highlight row ID']:lists.has(table)?['Record row ID','Guide row ID','Order']:['Guide row ID']),...colNames(map)]]));
headers['Guide Notes']=['Note row ID','Guide row ID','Section','Order','Text','正文'];
const kind=v=>v===null?'null':Array.isArray(v)?v.length===2&&v.every(v=>typeof v==='string')?'pair':'list':typeof v;
const types=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,kind(v)]));
const rowKey=(table,row)=>table==='Guide Notes'?row['Note row ID']:table==='Guides'?row['Guide row ID']:table==='Highlight Assets'?row['Highlight row ID']:row[lists.has(table)?'Record row ID':'Guide row ID'];
function coverage(){
 const root='route.stops[].guide';
 assert.deepEqual(shapes[root].split(' ').sort(),[...Object.keys(maps.Guides),...Object.values(children),...notes].sort(),'Review attraction guide ownership after schema change');
 const paths={'Guide Sources':'.sources[]','Guide Gallery':'.gallery[]','Guide Highlights':'.highlights[]','Highlight Assets':'.highlights[].imageAsset','Guide Visits':'.visitorInfo','Guide Booking':'.bookingInfo','Guide Restaurants':'.restaurants[]','Guide Shops':'.shops[]','Guide Alternatives':'.alternative'};
 for(const [table,suffix]of Object.entries(paths))assert.deepEqual(shapes[root+suffix].split(' ').sort(),[...Object.keys(maps[table]),...(table==='Guide Highlights'?['imageAsset']:[])].sort(),'Review '+table+' columns after schema change');
}
function encode(obj,map){return Object.entries(map).flatMap(([key,{type}])=>{
 const v=obj[key];if(v==null)return Array(['p','t','r'].includes(type)?2:1).fill('');
 if(['p','t'].includes(type)){assert.ok(typeof v==='string'&&type==='t'||Array.isArray(v)&&v.length===2&&v.every(s=>typeof s==='string'),'Unmapped bilingual guide field');return Array.isArray(v)?v:[v,''];}
 if(type==='r'){assert.ok(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite),'Unmapped guide range');return v;}
 assert.ok(type==='n'?Number.isFinite(v):typeof v==='string','Unmapped scalar guide field');return [v];
});}
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const tables=Object.fromEntries(Object.entries(headers).map(([n,h])=>[n,[h.slice()]])),bindings=Object.fromEntries(Object.keys(headers).map(n=>[n,{}]));
 for(const [r,row]of rows.entries())if(r&&/^route \d{4}-\d\d-\d\d$/.test(String(row[11]))){
  const config=JSON.parse(row[12]);for(const [index,stop]of (config.stops??[]).entries())if(stop.guide){
   const guide=stop.guide,id='guide-'+digest([row[11],index]).slice(0,16);bindings.Guides[id]={row:r,index,fields:types(guide)};tables.Guides.push([id,row[11].split(' ')[1],index+1,...encode(guide,maps.Guides)]);
   for(const field of notes){const value=guide[field];if(value==null)continue;const list=field==='tips'&&kind(value)==='pair'?[value]:value;assert.ok(Array.isArray(list),'Unmapped guide note list');for(const [n,pair]of list.entries()){assert.ok(kind(pair)==='pair','Expected bilingual guide note');const nid=id+'-'+field+'-'+(n+1);bindings['Guide Notes'][nid]={parent:id,field};tables['Guide Notes'].push([nid,id,field,n+1,...pair]);}}
   for(const [table,field]of Object.entries(children)){
    const value=guide[field];if(value==null)continue;const list=lists.has(table)?value:[value];assert.ok(Array.isArray(list),'Expected guide entity list');
    for(const [n,item]of list.entries()){
     const cid=lists.has(table)?id+'-'+field+'-'+(n+1):id,scalar=table==='Guide Sources'&&typeof item==='string',obj=scalar?{url:item}:item;assert.ok(obj&&typeof obj==='object'&&!Array.isArray(obj),'Unmapped guide child entity');
     bindings[table][cid]={parent:id,fields:types(obj),...(scalar?{scalar:true}:{})};tables[table].push([...(lists.has(table)?[cid,id,n+1]:[id]),...encode(obj,maps[table])]);
     if(table==='Guide Highlights'&&item.imageAsset){bindings['Highlight Assets'][cid]={parent:cid,fields:types(item.imageAsset)};tables['Highlight Assets'].push([cid,...encode(item.imageAsset,maps['Highlight Assets'])]);}
    }
   }
  }
 }
 assert.ok(tables.Guides.length>1,'No prepared attraction guides');return {version:1,scope:'attraction-guide-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function number(v){if(typeof v==='string'&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v))v=Number(v);assert.ok(typeof v==='number'&&Number.isFinite(v),'Expected finite guide number');return v;}
function decode(row,map,fields){const obj={};for(const [key,{label,type}]of Object.entries(map)){
 const cols=type==='r'?[label+' min',label+' max']:['p','t'].includes(type)?[label,label+' (中文)']:[label],cells=cols.map(c=>row[c]),blank=cells.every(v=>v==='');if(blank&&!Object.hasOwn(fields,key))continue;
 if(blank&&fields[key]==='null'){obj[key]=null;continue;}
 if(type==='r'){assert.ok(cells.every(v=>v!==''),'Incomplete guide numeric range');obj[key]=cells.map(number);}
 else if(['p','t'].includes(type)){assert.ok(cells.every(v=>typeof v==='string'),'Expected guide text cells');if(type==='t'&&fields[key]==='string'){assert.equal(cells[1],'','A scalar guide value needs an explicit bilingual type conversion');obj[key]=cells[0];}else obj[key]=cells;}
 else{assert.ok(type==='n'||typeof cells[0]==='string','Expected guide scalar text');obj[key]=type==='n'?number(cells[0]):cells[0];}
}return obj;}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since guides staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline){
 const trip=baseline.trip;
 assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected guide envelope');assert.equal(stage.version,1);assert.equal(stage.scope,'attraction-guide-table-staging');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since attraction-guide staging');
assert.deepEqual(stage.bindings,baseline.bindings,'Guide bindings changed');assert.deepEqual(Object.keys(stage.tables).sort(),Object.keys(headers).sort(),'Unexpected guide tables');
 const data={},indexed={};for(const [table,header]of Object.entries(headers)){
  const rows=stage.tables[table];assert.ok(Array.isArray(rows)&&rows.length<=20000,'Invalid guide table');assert.deepEqual(rows[0],header,'Unexpected guide columns');const ids=new Set();indexed[table]=new Map();
  data[table]=rows.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid guide cells');const out=Object.fromEntries(header.map((k,c)=>[k,row[c]??''])),id=rowKey(table,out)??out['Note row ID'];assert.ok(!ids.has(id),'Duplicate guide identity');ids.add(id);indexed[table].set(id,out);return out;});assert.deepEqual([...ids].sort(),Object.keys(stage.bindings[table]).sort(),'Missing/unexpected guide entity identity');
 }
 const originalByTable=Object.fromEntries(Object.entries(baseline.tables).map(([t,rs])=>[t,new Map(rs.slice(1).map(row=>[row[0],Object.fromEntries(headers[t].map((k,c)=>[k,row[c]??'']))]))]));
 for(const [table,rs]of Object.entries(data))for(const row of rs){const id=rowKey(table,row)??row['Note row ID'],original=originalByTable[table].get(id);for(const col of ['Guide row ID','Date','Card order','Section','Order'])if(Object.hasOwn(row,col))assert.equal(String(row[col]),String(original[col]),'Guide entity reassignment requires coordinated references');}
 const patches=[];for(const row of data.Guides){
  const id=row['Guide row ID'],b=stage.bindings.Guides[id],guide=decode(row,maps.Guides,b.fields);
  for(const field of notes){const list=data['Guide Notes'].filter(r=>r['Guide row ID']===id&&r.Section===field).sort((a,b)=>Number(a.Order)-Number(b.Order));if(list.length)guide[field]=field==='tips'&&b.fields.tips==='pair'?(assert.equal(list.length,1),[list[0].Text,list[0]['正文']]):list.map(r=>[r.Text,r['正文']]);else if(Object.hasOwn(b.fields,field))guide[field]=b.fields[field]==='null'?null:[];}
  for(const [table,field]of Object.entries(children)){
   const rs=data[table].filter(r=>r['Guide row ID']===id).sort((a,b)=>Number(a.Order??1)-Number(b.Order??1));
   if(!rs.length){if(Object.hasOwn(b.fields,field))guide[field]=b.fields[field]==='null'?null:[];continue;}
   const objects=rs.map(r=>{const cid=rowKey(table,r),binding=stage.bindings[table][cid],obj=decode(r,maps[table],binding.fields);
    if(table==='Guide Highlights'){const asset=indexed['Highlight Assets'].get(cid);if(asset)obj.imageAsset=decode(asset,maps['Highlight Assets'],stage.bindings['Highlight Assets'][cid].fields);else if(Object.hasOwn(binding.fields,'imageAsset'))obj.imageAsset=binding.fields.imageAsset==='null'?null:{};}
    if(binding.scalar){assert.ok(!Object.hasOwn(obj,'label'),'String source needs an explicit structured-source conversion');return obj.url;}return obj;});
   guide[field]=lists.has(table)?objects:objects[0];
  }
  patches.push({row:b.row,path:['stops',b.index,'guide'],value:guide});
 }
 return patches;
}
function structure(stage){const anchors=Object.fromEntries(Object.entries(headers).map(([t,h])=>[t,h.filter(k=>['Guide row ID','Date','Card order','Section','Order','Record row ID','Highlight row ID','Note row ID'].includes(k))]));return require('./workbook-table-assembly.cjs').structure(stage,anchors);}

module.exports={prepare,compile,decodeTables,structure,headers,coverage};
