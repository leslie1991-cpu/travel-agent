const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function bundle(entry,globalName,{discover=false}={}){
const assets = [];
function walk(dir) {
  for (const item of fs.readdirSync(dir, {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    const file = path.join(dir,item.name);
    if (item.isDirectory()) walk(file);
    else if (/\.(avif|gif|jpe?g|png|svg|webp)$/i.test(item.name)) assets.push('/'+path.relative(path.join(root,'dist'),file).split(path.sep).join('/'));
  }
}
walk(path.join(root,'dist'));
// Emit module wrappers directly: Apps Script needs no Node runtime or eval.
const modules = [...new Set(['import-website-data','registry-legacy-rows','source-workbook','website-schema','train-bookings','reading-bindings','source-metadata','attraction-photos','itinerary-diff','privacy-check','export-policy','schedule-constraints','schedule-routes','schedule-scope','workbook-food-pool',...(entry==='schedule-service'?['schedule-source','schedule-flex','schedule-transactions']:[]),...(entry==='table-schedule'?['food-shortlist','workbook-prototype','trip-workbook-demo','registry-users','trip-template-contract','compile-trip-workbook','trip-feed','table-feed','schedule-transactions']:[]),...(entry==='table-feed'?['food-shortlist','workbook-prototype','trip-workbook-demo','registry-users','trip-template-contract','compile-trip-workbook','trip-feed']:[]),entry])];
// Optional static dependency discovery for entity families; the existing v1
// module list and emitted behavior remain unchanged unless explicitly selected.
const discovered=new Map();
function discoverModule(name){
 if(discovered.has(name))return;
 const file=path.join(root,'scripts',name);const source=fs.readFileSync(file,'utf8');discovered.set(name,source);
 if(name.endsWith('.json'))return;
 for(const match of source.matchAll(/require\((['"])(\.[^'"]+)\1\)/g)){
  const dependency=path.posix.normalize(path.posix.join(path.posix.dirname(name),match[2]));
  if(dependency.startsWith('../')||!/[.](cjs|json)$/.test(dependency))throw Error('Unsupported static dependency');
  discoverModule(dependency);
 }
}
if(discover)for(const name of modules)discoverModule(name+'.cjs');
// core-js uses static CommonJS imports. Bundle without native build tools or
// runtime eval so the output also runs in Google's V8 environment.
const urlModules = new Map();
function urlModule(file) {
  if (urlModules.has(file)) return urlModules.get(file).id;
  const item = {id:urlModules.size,source:''}; urlModules.set(file,item);
  item.source = fs.readFileSync(file,'utf8').replace(/require\((['"])([^'"]+)\1\)/g, (_match,_quote,name) => {
    if (!name.startsWith('.')) throw new Error('Unexpected URL library dependency: '+name);
    return 'require('+urlModule(require.resolve(path.resolve(path.dirname(file),name)))+')';
  });
  return item.id;
}
const urlEntry = urlModule(require.resolve('core-js-pure/actual/url',{paths:[path.join(root,'itinerary-editor')]}));
const urlBundle = '// core-js-pure 3.47.0 (MIT); see URL-LICENSE.txt\nvar EditorURL=(function(){const cache={};const modules={'+
  [...urlModules.values()].map(item=>item.id+':function(module,exports,require){\n'+item.source+'\n}').join(',\n')+
  '};function require(id){if(!cache[id]){const module={exports:{}};cache[id]=module;modules[id](module,module.exports,require);}return cache[id].exports;}return require('+urlEntry+');})();\n';
const runtime = fs.readFileSync(path.join(root,'itinerary-editor/runtime.cjs'),'utf8');
const wrappers = discover?[...discovered].map(([name,source])=>JSON.stringify('./'+name)+': function(module,exports,require,__dirname){\n'+(name.endsWith('.json')?'module.exports='+source+';':source)+'\n}').join(',\n'):modules.map(name => JSON.stringify('./'+name+'.cjs')+': function(module,exports,require,__dirname){\n'+
  fs.readFileSync(path.join(root,'scripts',name+'.cjs'),'utf8')+'\n}').join(',\n');
const output = '// Generated from reviewed repository validators; do not edit.\n'+urlBundle+'\n'+
  'var '+globalName+' = (function(){\nconst EDITOR_ASSETS='+JSON.stringify(assets)+';\n'+
  'const globalThis = {URL:EditorURL}; const URL=EditorURL;\n'+
  'const structuredClone = value => JSON.parse(JSON.stringify(value));\n'+
  'const adapter={exports:{}}; (function(module){'+runtime+'\n})(adapter);\n'+
  'const modules={'+wrappers+'}; const cache={};\n'+
  'function require(name){\nconst builtins={"node:assert/strict":"assert","node:path":"path","node:fs":"fs","node:crypto":"crypto","node:util":"util"};\n'+
  'if(builtins[name])return adapter.exports[builtins[name]];\n'+
  'if(!modules[name])throw new Error("Unsupported editor module");\n'+
  'if(!cache[name]){const module={exports:{}};cache[name]=module;modules[name](module,module.exports,require,"/website/scripts");}return cache[name].exports;}\n'+
  'return require("./'+entry+'.cjs");\n})();\n';

return require('./apps-script-syntax.cjs').check(output,globalName);
}
module.exports={bundle};
