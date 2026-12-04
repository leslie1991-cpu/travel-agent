// Shared normalized-source primitives. A structure retains schema/identity
// anchors only; mutable trip values always come from live entity tables.
const assert=require('node:assert/strict');
function structure(stage,anchors={}){
 const next=structuredClone(stage);
 for(const [name,table]of Object.entries(next.tables)){
  const keep=new Set(anchors[name]??[]),header=table[0];
  next.tables[name]=[header.slice(),...table.slice(1).map(row=>header.map((field,c)=>keep.has(field)?row[c]??'':''))];
 }
 return next;
}
function applyPatches(rows,patches){
 assert.ok(Array.isArray(rows)&&Array.isArray(patches),'Invalid source assembly');
 const next=structuredClone(rows),configs=new Map(),owners=[];
 const own=path=>{assert.ok(!owners.some(o=>o.slice(0,Math.min(o.length,path.length)).every((k,i)=>k===path[i])),'Conflicting source patch owner');owners.push(path);};
 for(const patch of patches){
  assert.ok(patch&&typeof patch==='object'&&!Array.isArray(patch),'Invalid source patch');
  const row=patch.row??next.findIndex((r,i)=>i&&r[11]===patch.section);
  assert.ok(Number.isSafeInteger(row)&&row>0&&row<next.length,'Unresolved source patch row');
  if(Object.hasOwn(patch,'section'))assert.equal(next[row][11],patch.section,'Source patch section mismatch');
  if(Object.hasOwn(patch,'column')){
   assert.deepEqual(Object.keys(patch).sort(),['row','column','value'].sort(),'Unexpected grid patch fields');
   assert.ok(Number.isSafeInteger(patch.column)&&patch.column>=0&&patch.column<32,'Invalid source patch column');
   own(patch.column===12?['row',row,'config']:['row',row,'grid',patch.column]);next[row][patch.column]=structuredClone(patch.value);continue;
  }
  assert.ok(Object.keys(patch).every(k=>['row','section','path','value'].includes(k))&&Object.hasOwn(patch,'value'),'Unexpected configuration patch fields');
  assert.ok(Array.isArray(patch.path)&&patch.path.every(k=>typeof k==='string'||Number.isSafeInteger(k)&&k>=0),'Invalid configuration patch path');
  assert.ok(patch.path.every(k=>!['__proto__','constructor','prototype'].includes(k)),'Unsafe source path');
  own(['row',row,'config',...patch.path.map(String)]);
  let root=configs.get(row);if(root===undefined){root=JSON.parse(next[row][12]);configs.set(row,root);}
  if(!patch.path.length)configs.set(row,structuredClone(patch.value));
  else{let target=root;for(const key of patch.path.slice(0,-1)){assert.ok(target&&typeof target==='object'&&Object.hasOwn(target,key),'Missing configuration patch parent');target=target[key];}assert.ok(target&&typeof target==='object','Invalid configuration patch parent');Object.defineProperty(target,patch.path.at(-1),{value:structuredClone(patch.value),enumerable:true,writable:true,configurable:true});}
 }
 for(const [row,value]of configs)next[row][12]=JSON.stringify(value);
 return next;
}
module.exports={structure,applyPatches};
