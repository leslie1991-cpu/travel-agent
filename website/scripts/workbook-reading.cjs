// Complete city/region/topic article entities. Attraction guides remain a
// separate family; no flattening, generated prose or invented source citations.
const assert=require('node:assert/strict');
const {inventory}=require('./workbook-contract.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {shapes}=require('./website-schema.cjs');
const pairs={name:'Name',shortName:'Short name',overview:'Overview',history:'History',culture:'Culture',significance:'Significance'};
const headers={Reading:['Article row ID','Date','Kind','Order','Article key','Icon','Optional',...Object.values(pairs).flatMap(k=>[k,k+' (中文)'])],
 'Article Notes':['Article row ID','Section','Order','Text','正文'],
 'Article Sources':['Source row ID','Article row ID','Order','URL','Label','来源说明']};
const types=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,v===null?'null':typeof v]));
const integer=v=>{if(typeof v==='string'&&/^[1-9]\d*$/.test(v))v=Number(v);assert.ok(Number.isSafeInteger(v)&&v>0,'Expected positive article order');return v;};
const ordered=list=>{const out=list.slice().sort((a,b)=>a.Order-b.Order);out.forEach((r,i)=>assert.equal(r.Order,i+1,'Missing/duplicate article order'));return out;};
function coverage(){
 const expected=['id','icon','optional',...Object.keys(pairs),'knownFor','facts','sources'].sort();
 for(const section of ['arrival','route'])for(const kind of ['cityGuide','regionGuide','topicGuides[]']){
  const path=section+'.'+kind;assert.deepEqual(shapes[path].split(' ').sort(),expected,'Review article fields');
  assert.deepEqual(shapes[path+'.sources[]'].split(' ').sort(),['label','url'],'Review article source fields');
 }
}
function prepare(rows,trip,{storedAssetPaths}={}){
 coverage();inventory(rows,trip,{includePublicFlightDetails:true,storedAssetPaths});
 const tables=Object.fromEntries(Object.entries(headers).map(([name,h])=>[name,[h.slice()]])),bindings={articles:{},sources:{}};
 for(const [r,row]of rows.entries())if(r&&/^(arrival|route) \d{4}-\d\d-\d\d$/.test(String(row[11]))){
  const config=JSON.parse(row[12]),date=row[11].split(' ')[1];
  for(const kind of ['cityGuide','regionGuide','topicGuides']){
   const articles=kind==='topicGuides'?config[kind]??[]:config[kind]?[config[kind]]:[];
   articles.forEach((article,index)=>{
    const id='article-'+digest([row[11],kind,index]).slice(0,16);bindings.articles[id]={row:r,kind,index,fields:types(article)};
    for(const key of Object.keys(pairs))assert.ok(article[key]==null||Array.isArray(article[key])&&article[key].length===2&&article[key].every(v=>typeof v==='string'),'Unmapped article pair shape');
    tables.Reading.push([id,date,kind,index+1,article.id??'',article.icon??'',article.optional===true?'yes':article.optional===false?'no':'',...Object.keys(pairs).flatMap(k=>article[k]??['',''])]);
    for(const field of ['knownFor','facts'])for(const [n,pair]of (article[field]??[]).entries()){
     assert.ok(Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string'),'Expected bilingual article note');tables['Article Notes'].push([id,field,n+1,...pair]);
    }
    for(const [n,source]of (article.sources??[]).entries()){
     assert.ok(source&&typeof source==='object'&&!Array.isArray(source),'Expected structured article source');
     const sid=id+'-source-'+(n+1);bindings.sources[sid]={parent:id,fields:types(source)};tables['Article Sources'].push([sid,id,n+1,source.url??'',...(source.label??['',''])]);
    }
   });
  }
 }
 assert.ok(Object.keys(bindings.articles).length,'No prepared city/region/topic articles');
 return {version:1,scope:'reading-table-staging',trip,sourceRevision:digest(rows),bindings,tables};
}
function compile(stage,rows,trip){
 assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,digest(rows),'Source changed since reading staging');
 const baseline=prepare(rows,trip),patches=decodeTables(stage,baseline),next=require('./workbook-table-assembly.cjs').applyPatches(rows,patches);
 inventory(next,trip,{includePublicFlightDetails:true});return next;
}
function decodeTables(stage,baseline){
 const trip=baseline.trip;
 assert.deepEqual(Object.keys(stage).sort(),['version','scope','trip','sourceRevision','bindings','tables'].sort(),'Unexpected reading envelope');
 assert.equal(stage.version,1);assert.equal(stage.scope,'reading-table-staging');assert.equal(stage.trip,trip,'Wrong trip');assert.equal(stage.sourceRevision,baseline.sourceRevision,'Source changed since reading staging');
assert.deepEqual(stage.bindings,baseline.bindings,'Article bindings changed');assert.deepEqual(Object.keys(stage.tables).sort(),Object.keys(headers).sort(),'Unexpected article tables');
 const data={};for(const [name,header]of Object.entries(headers)){
  const table=stage.tables[name];assert.ok(Array.isArray(table)&&table.length<=20000,'Invalid article table');assert.deepEqual(table[0],header,'Unexpected article columns');
  data[name]=table.slice(1).map(row=>{assert.ok(Array.isArray(row)&&row.length<=header.length&&row.every(v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)),'Invalid article cells');const out=Object.fromEntries(header.map((k,c)=>[k,row[c]??'']));out.Order=integer(out.Order);return out;});
 }
 const articles=new Map();for(const row of data.Reading){const id=row['Article row ID'];assert.ok(!articles.has(id),'Duplicate article identity');articles.set(id,row);}
 assert.deepEqual([...articles.keys()].sort(),Object.keys(stage.bindings.articles).sort(),'Missing/unexpected article identity');
 const notes=new Map(),sources=new Map();
 for(const row of data['Article Notes']){const id=row['Article row ID'];assert.ok(articles.has(id)&&['knownFor','facts'].includes(row.Section),'Orphan/unknown article note');const key=id+'\0'+row.Section,list=notes.get(key)??[];list.push(row);notes.set(key,list);}
 const sourceIds=new Set();for(const row of data['Article Sources']){const sid=row['Source row ID'],id=row['Article row ID'];assert.ok(!sourceIds.has(sid),'Duplicate article source identity');sourceIds.add(sid);assert.ok(articles.has(id)&&stage.bindings.sources[sid]?.parent===id,'Orphan/reassigned article source');const list=sources.get(id)??[];list.push(row);sources.set(id,list);}
 assert.deepEqual([...sourceIds].sort(),Object.keys(stage.bindings.sources).sort(),'Missing/unexpected article source identity');
 const patches=[],locations=new Set();
 for(const [id,row]of articles){
  const b=stage.bindings.articles[id],original=baseline.tables.Reading.find(r=>r[0]===id);
  assert.deepEqual([row.Date,row.Kind,row.Order],[original[1],original[2],original[3]],'Article reassignment requires coordinated topic/reading references');
  assert.equal(row['Article key'],original[4],'Article identity changes require coordinated references');
  const article={};
  for(const [field,col]of [['id','Article key'],['icon','Icon']])if(row[col]!==''||Object.hasOwn(b.fields,field))article[field]=row[col]===''&&b.fields[field]==='null'?null:row[col];
  if(row.Optional!==''||Object.hasOwn(b.fields,'optional')){if(row.Optional===''&&b.fields.optional==='null')article.optional=null;else{assert.ok(['yes','no'].includes(row.Optional),'Optional article flag must be yes/no');article.optional=row.Optional==='yes';}}
  for(const [field,col]of Object.entries(pairs)){
   const pair=[row[col],row[col+' (中文)']];
   if(pair.some(v=>v!=='')||Object.hasOwn(b.fields,field))article[field]=pair.every(v=>v==='')&&b.fields[field]==='null'?null:pair;
  }
  for(const field of ['knownFor','facts']){
   const list=notes.get(id+'\0'+field)??[];
   if(list.length||Object.hasOwn(b.fields,field))article[field]=!list.length&&b.fields[field]==='null'?null:ordered(list).map(r=>[r.Text,r['正文']]);
  }
  const refs=sources.get(id)??[];
  if(refs.length||Object.hasOwn(b.fields,'sources'))article.sources=!refs.length&&b.fields.sources==='null'?null:ordered(refs).map(r=>{
   const types=stage.bindings.sources[r['Source row ID']].fields,source={};
   if(r.URL!==''||Object.hasOwn(types,'url'))source.url=r.URL===''&&types.url==='null'?null:r.URL;
   const pair=[r.Label,r['来源说明']];if(pair.some(v=>v!=='')||Object.hasOwn(types,'label'))source.label=pair.every(v=>v==='')&&types.label==='null'?null:pair;return source;
  });
  const location=b.row+'\0'+b.kind+'\0'+b.index;assert.ok(!locations.has(location),'Duplicate article location');locations.add(location);
  patches.push({row:b.row,path:b.kind==='topicGuides'?[b.kind,b.index]:[b.kind],value:article});
 }
 return patches;
}
function structure(stage){return require('./workbook-table-assembly.cjs').structure(stage,{"Reading": ["Article row ID", "Date", "Kind", "Order", "Article key"]});}

module.exports={prepare,compile,decodeTables,structure,headers,coverage};
