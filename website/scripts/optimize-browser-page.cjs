// Node-only static publication adapter. Portable renderers keep readable source.
'use strict';
const assert=require('node:assert/strict');
const {transformSync,version}=require('../itinerary-editor/node_modules/esbuild-wasm');
assert.equal(version,'0.28.2','Unexpected browser optimizer version');
const cache=new Map();
function optimizeBrowserPage(html){
 assert.equal(typeof html,'string');
 return html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,(tag,attributes,source)=>{
  // Preserve data, external dependencies and any future typed scripts exactly.
  if(!['','data-shared-expenses'].includes(attributes.trim()))return tag;
  if(!cache.has(source)){
   const result=transformSync(source,{loader:'js',target:'es2022',minify:true,treeShaking:false,legalComments:'inline',charset:'utf8'});
   assert.ok(result.code&&!/<\/script\b/i.test(result.code),'Unsafe optimized script');
   // Bound the build-local cache, including synthetic fixtures in long suites.
   if(cache.size>=8)cache.clear();
   cache.set(source,result.code);
  }
  return '<script'+attributes+'>'+cache.get(source)+'</script>';
 });
}
module.exports={optimizeBrowserPage};
