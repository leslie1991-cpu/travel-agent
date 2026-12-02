const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..'), directory = path.join(__dirname, 'generated');
fs.mkdirSync(directory, {recursive:true});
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
const modules = ['import-website-data','website-schema','source-metadata','attraction-photos','itinerary-diff','privacy-check','export-policy','itinerary-edit'];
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
const urlEntry = urlModule(require.resolve('core-js-pure/actual/url'));
const urlBundle = '// core-js-pure 3.47.0 (MIT); see URL-LICENSE.txt\nvar EditorURL=(function(){const cache={};const modules={'+
  [...urlModules.values()].map(item=>item.id+':function(module,exports,require){\n'+item.source+'\n}').join(',\n')+
  '};function require(id){if(!cache[id]){const module={exports:{}};cache[id]=module;modules[id](module,module.exports,require);}return cache[id].exports;}return require('+urlEntry+');})();\n';
const runtime = fs.readFileSync(path.join(__dirname,'runtime.cjs'),'utf8');
const wrappers = modules.map(name => JSON.stringify('./'+name+'.cjs')+': function(module,exports,require,__dirname){\n'+
  fs.readFileSync(path.join(root,'scripts',name+'.cjs'),'utf8')+'\n}').join(',\n');
const output = '// Generated from reviewed repository validators; do not edit.\n'+urlBundle+'\n'+
  'var ItineraryEditor = (function(){\nconst EDITOR_ASSETS='+JSON.stringify(assets)+';\n'+
  'const globalThis = {URL:EditorURL}; const URL=EditorURL;\n'+
  'const structuredClone = value => JSON.parse(JSON.stringify(value));\n'+
  'const adapter={exports:{}}; (function(module){'+runtime+'\n})(adapter);\n'+
  'const modules={'+wrappers+'}; const cache={};\n'+
  'function require(name){\nconst builtins={"node:assert/strict":"assert","node:path":"path","node:fs":"fs","node:crypto":"crypto"};\n'+
  'if(builtins[name])return adapter.exports[builtins[name]];\n'+
  'if(!modules[name])throw new Error("Unsupported editor module");\n'+
  'if(!cache[name]){const module={exports:{}};cache[name]=module;modules[name](module,module.exports,require,"/website/scripts");}return cache[name].exports;}\n'+
  'return require("./itinerary-edit.cjs");\n})();\n';
fs.writeFileSync(path.join(directory,'Validators.gs'),output);
fs.copyFileSync(require.resolve('core-js-pure/LICENSE'),path.join(directory,'URL-LICENSE.txt'));
for(const file of ['Code.gs','Editor.html','appsscript.json']) fs.copyFileSync(path.join(__dirname,file),path.join(directory,file));
console.log('Built owner editor with unchanged schema, importer, export and preservation modules.');
