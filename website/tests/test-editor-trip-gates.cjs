const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/../itinerary-editor/Code.gs','utf8'),context);
const values={EDITOR_IMMEDIATE_ENABLED:'true'},props={getProperty:key=>values[key]??null};
assert.equal(context.editorImmediateEnabled_(props,'example'),true,'Legacy reviewed global gate remains compatible');
values.EDITOR_IMMEDIATE_TRIPS=JSON.stringify({demo:true,japan:false,china:false});
assert.equal(context.editorImmediateEnabled_(props,'demo'),true);assert.equal(context.editorImmediateEnabled_(props,'japan'),false);assert.equal(context.editorImmediateEnabled_(props,'china'),false);assert.equal(context.editorImmediateEnabled_(props,'newtrip'),false);
for(const raw of ['bad','[]','null','{"demo":"true"}','{"demo":true,"bad/key":false}']){values.EDITOR_IMMEDIATE_TRIPS=raw;assert.equal(context.editorImmediateEnabled_(props,'demo'),false);}
values.EDITOR_IMMEDIATE_TRIPS='{"demo":true}';values.EDITOR_IMMEDIATE_ENABLED='false';assert.equal(context.editorImmediateEnabled_(props,'demo'),false);
console.log('Per-trip editor gate passed: strict map, master prerequisite, legacy compatibility and demo isolation.');

assert.equal(context.editorPublicFlightDetails_(props,'china'),false);
values.EDITOR_PUBLIC_FLIGHT_DETAILS_TRIPS='{"china":true}';
assert.equal(context.editorPublicFlightDetails_(props,'china'),true);
assert.equal(context.editorPublicFlightDetails_(props,'demo'),false);
assert.equal(context.editorPublicFlightDetails_(props,'japan'),false);
values.EDITOR_PUBLIC_FLIGHT_DETAILS='true';values.EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS='false';
assert.equal(context.editorPublicFlightDetails_(props,'demo',true),false);
assert.equal(context.editorPublicFlightDetails_(props,'demo'),true);
assert.equal(context.editorPublicFlightDetails_(props,'japan'),true);
values.EDITOR_PUBLIC_FLIGHT_DETAILS_TRIPS='{"china":false}';
assert.equal(context.editorPublicFlightDetails_(props,'china'),false);
for(const raw of ['bad','[]','null','{"china":"true"}','{"bad/key":false}']){
  values.EDITOR_PUBLIC_FLIGHT_DETAILS_TRIPS=raw;
  assert.throws(()=>context.editorPublicFlightDetails_(props,'china'),/flight policy/);
}
console.log('Scoped flight-detail policy passed: China override, exact legacy demo and other-trip fallback, malformed maps fail closed.');

delete values.EDITOR_PUBLIC_FLIGHT_DETAILS_TRIPS;
values.EDITOR_IMMEDIATE_ENABLED='true';values.EDITOR_TRIPS='["demo"]';values.EDITOR_IMMEDIATE_TRIPS='{"demo":true}';
const legacyTrips=values.EDITOR_TRIPS,legacyEnabled=values.EDITOR_IMMEDIATE_TRIPS;
values.EDITOR_STRUCTURAL_TRIPS='["china"]';values.EDITOR_STRUCTURAL_IMMEDIATE_TRIPS='{"china":true}';
assert.equal(context.editorImmediateEnabled_(props,'china'),true);
assert.equal(context.editorImmediateEnabled_(props,'demo'),true);
assert.equal(context.editorImmediateEnabled_(props,'japan'),false);
assert.equal(values.EDITOR_TRIPS,legacyTrips);assert.equal(values.EDITOR_IMMEDIATE_TRIPS,legacyEnabled);
values.EDITOR_STRUCTURAL_IMMEDIATE_TRIPS='{"china":false}';assert.equal(context.editorImmediateEnabled_(props,'china'),false);
for(const [trips,enabled] of [['bad','{}'],['null','{}'],['{}','{}'],['["china","china"]','{}'],['["demo"]','{"demo":true}'],['["bad/key"]','{}'],['["china"]','null'],['["china"]','[]'],['["china"]','{"china":"true"}'],['["china"]','{"japan":true}'],[null,'{"china":true}'],['["china"]',null]]){
 values.EDITOR_STRUCTURAL_TRIPS=trips;values.EDITOR_STRUCTURAL_IMMEDIATE_TRIPS=enabled;
 assert.throws(()=>context.editorStructuralScope_(props),/Structural editor scope/);
 assert.equal(context.editorImmediateEnabled_(props,'china'),false);
}
values.EDITOR_STRUCTURAL_TRIPS='["china"]';values.EDITOR_STRUCTURAL_IMMEDIATE_TRIPS='{"china":true}';values.EDITOR_IMMEDIATE_ENABLED='false';
assert.equal(context.editorImmediateEnabled_(props,'china'),false);
console.log('Separate structural gates passed: scoped real-trip activation preserves legacy raw demo bindings, malformed maps fail closed, master gate required.');
