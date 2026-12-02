// Lossless staged workbook format. Large configuration JSON becomes typed rows.
// compile() feeds the SAME strict importer; no independent renderer/data model.
const assert=require('node:assert/strict');
const column=n=>{let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
const tabs=['Trip Settings','Days','Stops','Journeys','Bookings','Guides','Media','Quizzes','Planning','Schedules','Finance Source'];
const header=['Source cells','Record','Field','Type','Value / English','中文'];
const copy=v=>JSON.parse(JSON.stringify(v));
const pointer=s=>String(s).replaceAll('~','~0').replaceAll('/','~1');
const part=s=>s.replaceAll('~1','/').replaceAll('~0','~');
const exact=(obj,keys)=>assert.ok(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)),'Unexpected workbook envelope');
function address(a){assert.match(a,/^[A-Z]{1,2}[1-9]\d*$/,'Invalid source cell');const m=a.match(/^([A-Z]+)(\d+)$/);let c=0;for(const s of m[1])c=c*26+s.charCodeAt(0)-64;return [Number(m[2])-1,c-1];}
function configTab(name){const section=name.split(' ')[0];return {bookings:'Bookings',stays:'Bookings',bookingChecklist:'Bookings',quiz:'Quizzes',route:'Journeys',arrival:'Journeys',planning:'Planning',finances:'Finance Source',points:'Guides',weather:'Trip Settings',weatherHistory:'Trip Settings',estimatedSteps:'Schedules'}[section]??'Trip Settings';}
function nestedTab(fallback,path){return /\/(?:guide|cityGuide|regionGuide|topicGuides)(?:\/|$)/.test(path)?'Guides':fallback;}
function prepare(rows,formulaRows=rows){
 assert.ok(Array.isArray(rows)&&rows.length>1&&rows.length<=5000,'Expected bounded source rows');
 const tables=Object.fromEntries(tabs.map(tab=>[tab,[header.slice()]]));
 tables['Source Layout']=[['Row','Width'],...rows.map((row,i)=>[i+1,row.length])];
 const aliases=new Map(),linkedValues={};
 function emit(cells,record,path,value,tab){
  let type,en='',zh='';
  if(value===null)type='null';
  else if(Array.isArray(value)&&value.length===2&&value.every(x=>typeof x==='string')){type='text-pair';[en,zh]=value;}
  else if(Array.isArray(value))type='array';
  else if(typeof value==='object')type='object';
  else{type=typeof value;en=value;assert.ok(['string','number','boolean'].includes(type),'Unsupported source value');}
  tables[nestedTab(tab,path)].push([cells,record,path,type,en,zh]);
  if(type==='object')for(const [key,child]of Object.entries(value))emit(cells,record,path+'/'+pointer(key),child,tab);
  if(type==='array')value.forEach((child,i)=>emit(cells,record,path+'/'+i,child,tab));
 }
 for(const [r,row]of rows.entries())for(const [c,value]of row.entries())if(value!==undefined&&value!==null&&value!==''){
  const cell=column(c)+(r+1),date=/^\d{4}-\d\d-\d\d$/.test(String(row[0]))?row[0]:null;
  let tab='Trip Settings',record=r===0?'Column headings':'row-'+(r+1),field='';
  if(r&&c===12&&row[11]){
   record=row[11];tab=configTab(record);
   if(record==='finances'||typeof formulaRows[r]?.[c]==='string'&&formulaRows[r][c].startsWith('=')){
    tables['Finance Source'].push([cell,record,'','linked',cell,'']);linkedValues[cell]=value;continue;
   }
   emit(cell,record,'',JSON.parse(value),tab);continue;
  }
  if(r&&date){
   if([0,1,2,3,4,18,19,22,23].includes(c)){tab='Days';record=date;field=rows[0][c]||column(c);}
   if([5,6,7,8,9,10,20,21,28,29].includes(c)){tab='Stops';record=row[10]||date+'-'+row[5];field=rows[0][c]||column(c);}
  }
  if(r&&c>=14&&c<=17){tab='Schedules';field=column(c);}
  if(r&&c>=24&&c<=27||r&&c>=30){tab='Media';record=row[24]||record;field=rows[0][c]||column(c);}
  // Identical repeated day metadata has ONE editable value and multiple aliases.
  const alias=tab==='Days'&&![22,23].includes(c)?JSON.stringify([record,field,value]):null;
  if(alias&&aliases.has(alias)){aliases.get(alias)[0]+=','+cell;continue;}
  emit(cell,record,field,value,tab);if(alias)aliases.set(alias,tables[tab].at(-1));
 }
 return {schema:2,tables,linkedValues};
}
function compile(workbook){
 exact(workbook,['schema','tables','linkedValues']);assert.equal(workbook.schema,2,'Unknown workbook schema');
 exact(workbook.tables,[...tabs,'Source Layout']);assert.ok(workbook.linkedValues&&typeof workbook.linkedValues==='object'&&!Array.isArray(workbook.linkedValues),'Expected evaluated linked finance source');
 const layout=workbook.tables['Source Layout'];assert.deepEqual(layout[0],['Row','Width']);assert.ok(layout.length>1&&layout.length<=5001,'Invalid source layout');
 const rows=layout.slice(1).map(([row,width],i)=>{assert.ok(row===i+1&&Number.isSafeInteger(width)&&width>=0&&width<=32,'Invalid source row layout');return Array(width).fill('');});
 const groups=new Map(),used=new Set(),links=new Set();let total=0;
 for(const tab of tabs){const table=workbook.tables[tab];assert.ok(Array.isArray(table),'Missing source table');assert.deepEqual(table[0],header,'Unexpected table columns: '+tab);
  for(const row of table.slice(1)){assert.ok(++total<=50000&&row.length>=4&&row.length<=6,'Invalid/big typed source row');const [cells,record,path,type,en='',zh='']=row;
   assert.ok(typeof cells==='string'&&typeof record==='string'&&record.length>0&&typeof path==='string','Invalid typed source identity');
   const positions=cells.split(',').map(address);assert.ok(positions.length>0,'Missing source cells');
   for(const [r,c]of positions)assert.ok(rows[r]&&c<rows[r].length,'Source cell outside preserved layout');
   const key=cells+'\u0000'+record;let group=groups.get(key);if(!group){group={cells,positions,record,nodes:new Map()};groups.set(key,group);}assert.ok(!group.nodes.has(path),'Duplicate typed field');
   let value;
   if(type==='linked'){assert.ok(tab==='Finance Source'&&path===''&&positions.length===1&&cells===en&&Object.hasOwn(workbook.linkedValues,en),'Invalid/missing finance source link');links.add(en);value=copy(workbook.linkedValues[en]);}
   else if(type==='object')value=Object.create(null);
   else if(type==='array')value=[];
   else if(type==='null')value=null;
   else if(type==='text-pair'){assert.ok(typeof en==='string'&&typeof zh==='string','Invalid text pair');value=[en,zh];}
   else{assert.ok(['string','number','boolean'].includes(type)&&typeof en===type&&(type!=='number'||Number.isFinite(en)),'Invalid typed source scalar');value=en;}
   group.nodes.set(path,{type,value});
  }
 }
 assert.deepEqual(Object.keys(workbook.linkedValues).sort(),[...links].sort(),'Unexpected linked source data');
 for(const group of groups.values()){
  const entries=[...group.nodes].sort(([a],[b])=>a.split('/').length-b.split('/').length);
  // Plain cells have one descriptive field; configuration trees have root ''.
  const root=group.nodes.get('')??(entries.length===1?entries[0][1]:null);assert.ok(root,'Missing configuration root');
  for(const [path,node]of entries){if(node===root)continue;assert.ok(path.startsWith('/'),'Expected JSON pointer');const parts=path.slice(1).split('/').map(part);assert.ok(parts.every(p=>!['__proto__','constructor','prototype'].includes(p)),'Unsafe source pointer');
   const parentPath='/'+path.slice(1).split('/').slice(0,-1).join('/'),parent=group.nodes.get(parts.length===1?'':parentPath);assert.ok(parent&&['array','object'].includes(parent.type),'Missing typed parent');const key=parts.at(-1);
   if(parent.type==='array')assert.match(key,/^(?:0|[1-9]\d*)$/,'Invalid array position');
   parent.value[key]=node.value;
  }
  for(const node of group.nodes.values())if(node.type==='array')assert.ok(node.value.length===Object.keys(node.value).length,'Sparse typed array');
  const value=['object','array','text-pair','null'].includes(root.type)?JSON.stringify(root.value):root.value;
  for(const [r,c]of group.positions){const identity=r+':'+c;assert.ok(!used.has(identity),'Multiple owners for one source cell');used.add(identity);rows[r][c]=value;}
 }
 return rows;
}
module.exports={prepare,compile,tabs,header};
