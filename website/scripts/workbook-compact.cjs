// Physical worksheet grouping only. Typed content still has one field owner.
// Section markers move with inserted rows; no cached content or fixed offsets.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const instructions='Edit values in the labelled sections. Insert rows above End section. Keep IDs, section labels and column headings intact.';
const blank=value=>value===undefined||value===null||value==='';
function headers(manifest){
 const out={Media:require('./workbook-normalized-reader.cjs').mediaHeaders,Participants:require('./registry-users.cjs').headers.Participants};
 for(const family of Object.values(manifest.families))for(const[name,table]of Object.entries(family.tables)){assert.ok(!Object.hasOwn(out,name),'Competing compact table owner');out[name]=table[0];}return out;
}
function validate(physical,names){
 assert.ok(physical&&Object.keys(physical).sort().join()==='groups,version'&&physical.version===1,'Invalid compact physical layout');
 assert.ok(physical.groups&&typeof physical.groups==='object'&&!Array.isArray(physical.groups),'Invalid compact groups');
 const entries=Object.entries(physical.groups),seen=new Set();assert.ok(entries.length>0&&entries.length<=30,'Invalid compact sheet count');
 for(const [sheet,tables]of entries){assert.ok(sheet.length>0&&sheet.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(sheet)&&!['__proto__','constructor','prototype','Website Data','Source layout','Finance export','Quiz Results','Dinner Votes','Lunch Votes'].includes(sheet),'Invalid compact sheet name');assert.ok(Array.isArray(tables)&&tables.length>0&&tables.length<=200,'Invalid compact section list');for(const table of tables){assert.ok(typeof table==='string'&&names.includes(table)&&!seen.has(table),'Unknown or duplicate compact section');seen.add(table);}}
 assert.ok(same([...seen].sort(),names.slice().sort()),'Missing compact section binding');return physical;
}
function groupsFor(physical,names){return Object.entries(physical.groups).filter(([,tables])=>tables.some(name=>names.includes(name))).map(([sheet])=>sheet);}
function pack(tables,definition=require('./compact-trip-groups.json')){
 const known=new Set(Object.values(definition).flat());assert.ok(Object.keys(tables).every(name=>known.has(name)),'Unmapped compact table');
 const groups=Object.fromEntries(Object.entries(definition).map(([sheet,names])=>[sheet,names.filter(name=>Object.hasOwn(tables,name))]).filter(([,names])=>names.length));
 const physical=validate({version:1,groups},Object.keys(tables)),sheets={},sections=[];
 for(const[sheet,names]of Object.entries(groups)){
  const rows=[['Workbook section',sheet],['Editing',instructions],[]];
  for(const name of names){const table=tables[name];assert.ok(Array.isArray(table)&&table.length>0,'Missing compact input');const start=rows.length;rows.push(['Section',name],...table.map(row=>row.slice()),['End section',name],[]);sections.push({sheet,table:name,startRow:start+1,headerRow:start+2,endRow:rows.length-1,columns:table[0].length,dataRows:table.length-1});}
  sheets[sheet]=rows;
 }
 return {physical,sheets,sections};
}
function split(manifest,sheets,wanted){
 const expected=headers(manifest),physical=validate(manifest.physical,Object.keys(expected)),names=wanted??Object.keys(expected);
 assert.ok(Array.isArray(names)&&new Set(names).size===names.length&&names.every(name=>Object.hasOwn(expected,name)),'Invalid compact table selection');
 const groupNames=groupsFor(physical,names);assert.ok(same(Object.keys(sheets).sort(),groupNames.slice().sort()),'Missing or unexpected compact worksheet');
 const out={};
 for(const sheet of groupNames){
  const rows=sheets[sheet];assert.ok(Array.isArray(rows)&&rows.length>=3&&rows.length<=20000&&rows.every(row=>Array.isArray(row)&&row.length<=64&&row.every(v=>blank(v)||['string','number','boolean'].includes(typeof v))),'Invalid compact worksheet cells');
  const signature=(row,a,b)=>row?.[0]===a&&row?.[1]===b&&row.slice(2).every(blank);
  assert.ok(signature(rows[0],'Workbook section',sheet)&&signature(rows[1],'Editing',instructions),'Invalid compact worksheet heading');
  const allowed=new Set(physical.groups[sheet]),seen=new Set();let current=null,table;
  for(let i=2;i<rows.length;i++){
   const row=rows[i];if(row.every(blank))continue;
   if(row[0]==='Section'){
    assert.equal(current,null,'Nested compact section');const name=row[1];assert.ok(signature(row,'Section',name)&&allowed.has(name)&&!seen.has(name),'Unknown or duplicate compact section');seen.add(name);current=name;table=[];
    const header=rows[++i];assert.ok(Array.isArray(header)&&same(header.slice(0,expected[name].length),expected[name])&&header.slice(expected[name].length).every(blank),'Unexpected compact section columns');table.push(expected[name].slice());
   }else if(row[0]==='End section'){
    assert.ok(current&&signature(row,'End section',current),'Mismatched compact section boundary');if(names.includes(current))out[current]=table;current=null;table=null;
   }else{
    assert.ok(current,'Unowned compact cells outside sections');const width=expected[current].length;assert.ok(row.slice(width).every(blank),'Unexpected compact data columns');table.push(Array.from({length:width},(_,c)=>row[c]??''));
   }
  }
  assert.equal(current,null,'Unterminated compact section');assert.ok(same([...seen].sort(),[...allowed].sort()),'Missing compact section');
 }
 assert.ok(same(Object.keys(out).sort(),names.slice().sort()),'Incomplete compact table selection');return out;
}
module.exports={instructions,headers,validate,groupsFor,pack,split};
