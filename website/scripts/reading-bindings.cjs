// Keep source-authored quiz citations stable when retained reading cards move.
// Bindings supplement the original references; questions and fingerprints stay
// unchanged. Only a reviewed preparation can establish an original card binding.
const assert=require('node:assert/strict');
const own=(value,key)=>value!==null&&typeof value==='object'&&Object.hasOwn(value,key);
const key=value=>JSON.stringify([value.section,value.path]);
const stableId=/^[a-z][a-z0-9-]{0,79}$/,partId=/^[a-z][a-z0-9-]{0,39}$/;
function tokens(path){
 assert.ok(typeof path==='string'&&path.length<=4000&&/^(?:\/(?:[^~\/]|~[01])+)+$/.test(path),'Expected reading JSON pointer');
 const parts=path.slice(1).split('/').map(token=>token.replace(/~1/g,'/').replace(/~0/g,'~'));
 assert.ok(parts.every(token=>!['__proto__','prototype','constructor'].includes(token)),'Unsafe reading pointer');return parts;
}
function section(sections,name){
 if(name==='overview')return sections.overview;
 const match=/^(arrival|route) (\d{4}-\d{2}-\d{2})$/.exec(name??'');assert.ok(match,'Expected prepared reading section');
 assert.equal(new Date(match[2]).toISOString().slice(0,10),match[2],'Invalid reading section date');return sections[match[1]]?.[match[2]];
}
function pointer(root,path){
 let value=root;for(const token of tokens(path)){assert.ok(own(value,token),'Reading field missing');value=value[token];}return value;
}
function reading(value){assert.ok(typeof value==='string'&&value.trim()||Array.isArray(value)&&value.length>0&&value.every(part=>typeof part==='string'&&part.trim()),'Reference must cite public reading text');return value;}
function references(sections){
 return [sections.overview?.quiz,...Object.values(sections.quiz??{})].filter(quiz=>quiz&&Array.isArray(quiz.questions)).flatMap(quiz=>quiz.questions.map(question=>question.source).filter(ref=>ref&&typeof ref==='object'));
}
function card(sections,binding){
 const matches=[];
 for(const kind of ['route','arrival'])for(const root of Object.values(sections[kind]??{}))for(const stop of Array.isArray(root?.stops)?root.stops:[])if(stop?.sourceId===binding.sourceId&&stop.sourcePart===binding.sourcePart)matches.push(stop);
 assert.equal(matches.length,1,'Reading binding must identify exactly one retained card');return matches[0];
}
function bindingShape(binding){
 assert.ok(binding&&typeof binding==='object'&&!Array.isArray(binding),'Expected reading binding');
 assert.deepEqual(Object.keys(binding).sort(),['section','path','sourceId','relativePath',...(Object.hasOwn(binding,'sourcePart')?['sourcePart']:[])].sort(),'Unexpected reading binding fields');
 assert.match(binding.sourceId??'',stableId,'Expected stable reading source ID');if(Object.hasOwn(binding,'sourcePart'))assert.match(binding.sourcePart??'',partId,'Expected stable reading source part');
 assert.ok(/^(arrival|route) \d{4}-\d{2}-\d{2}$/.test(binding.section??''),'Binding requires an original day reading section');section({},binding.section);
 const parts=tokens(binding.path),relative=tokens(binding.relativePath);
 assert.ok(parts[0]==='stops'&&/^(0|[1-9]\d*)$/.test(parts[1]??'')&&parts[2]==='guide'&&parts.length>3,'Binding requires an original card guide pointer');
 assert.ok(relative[0]==='guide'&&relative.length>1&&binding.path==='/stops/'+parts[1]+binding.relativePath,'Reading binding relative pointer disagrees with its original reference');
}
function validate(bindings,sections){
 if(bindings===undefined)return;
 assert.ok(Array.isArray(bindings)&&bindings.length<=1000,'Expected bounded reading bindings');
 const refs=new Set(references(sections).map(key)),seen=new Set();
 for(const binding of bindings){bindingShape(binding);const identity=key(binding);assert.ok(!seen.has(identity),'Duplicate original reading binding');seen.add(identity);assert.ok(refs.has(identity),'Reading binding has no original quiz reference');reading(pointer(card(sections,binding),binding.relativePath));}
}
function resolve(sections,reference){
 assert.ok(reference&&typeof reference==='object'&&!Array.isArray(reference),'Expected reading reference');tokens(reference.path);
 assert.ok(!(reference.section==='overview'&&reference.path.startsWith('/quiz')),'Quiz cannot cite itself');
 const bindings=sections.overview?.readingBindings;
 if(bindings!==undefined){assert.ok(Array.isArray(bindings),'Expected reading bindings array');const matches=bindings.filter(binding=>binding&&binding.section===reference.section&&binding.path===reference.path);assert.ok(matches.length<=1,'Duplicate original reading binding');if(matches.length){bindingShape(matches[0]);return reading(pointer(card(sections,matches[0]),matches[0].relativePath));}}
 const root=section(sections,reference.section);assert.ok(root,'Reading section missing');return reading(pointer(root,reference.path));
}
function prepare(sections){
 const existing=sections.overview?.readingBindings;validate(existing,sections);const result=existing===undefined?[]:structuredClone(existing),seen=new Set(result.map(key));
 for(const ref of references(sections)){
  if(seen.has(key(ref))||!(/^(arrival|route) \d{4}-\d{2}-\d{2}$/.test(ref.section??''))||!(/^\/stops\/(0|[1-9]\d*)\/guide\/.+/.test(ref.path??'')))continue;
  const parts=tokens(ref.path),root=section(sections,ref.section),stop=pointer(root,'/stops/'+parts[1]);reading(pointer(root,ref.path));
  const binding={section:ref.section,path:ref.path,sourceId:stop.sourceId,...(stop.sourcePart===undefined?{}:{sourcePart:stop.sourcePart}),relativePath:ref.path.slice(('/stops/'+parts[1]).length)};
  bindingShape(binding);assert.deepEqual(reading(pointer(card(sections,binding),binding.relativePath)),pointer(root,ref.path),'Original reading binding does not preserve the cited text');result.push(binding);seen.add(key(ref));
 }
 validate(result,sections);return result;
}
module.exports={prepare,validate,resolve};
