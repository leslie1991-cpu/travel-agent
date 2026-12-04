const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/../itinerary-editor/Code.gs','utf8'),context);
const values={EDITOR_IMMEDIATE_ENABLED:'true'},props={getProperty:key=>values[key]??null};
assert.equal(context.editorImmediateEnabled_(props,'example'),true,'Legacy reviewed global gate remains compatible');
values.EDITOR_IMMEDIATE_TRIPS=JSON.stringify({demo:true,japan:false,china:false});
assert.equal(context.editorImmediateEnabled_(props,'demo'),true);assert.equal(context.editorImmediateEnabled_(props,'japan'),false);assert.equal(context.editorImmediateEnabled_(props,'china'),false);assert.equal(context.editorImmediateEnabled_(props,'newtrip'),false);
for(const raw of ['bad','[]','null','{"demo":"true"}','{"demo":true,"bad/key":false}']){values.EDITOR_IMMEDIATE_TRIPS=raw;assert.equal(context.editorImmediateEnabled_(props,'demo'),false);}
values.EDITOR_IMMEDIATE_TRIPS='{"demo":true}';values.EDITOR_IMMEDIATE_ENABLED='false';assert.equal(context.editorImmediateEnabled_(props,'demo'),false);
console.log('Per-trip editor gate passed: strict map, master prerequisite, legacy compatibility and demo isolation.');
