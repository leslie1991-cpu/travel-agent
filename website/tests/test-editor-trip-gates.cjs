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

// Run the real metadata validator through the structural guard twice. The
// second call must observe changed protection metadata rather than a cache.
vm.runInContext(fs.readFileSync(__dirname+'/../table-feed/ScheduleTransitions.gs','utf8'),context);
context.entityTableScheduleGuard_=context.tableScheduleGuard_;
values.EDITOR_IMMEDIATE_ENABLED='true';values.EDITOR_GRID_POLICY='coordinator-only';values.EDITOR_EDITORS='["editor@example.invalid"]';
context.editorOwner_=()=>props;let metadataReads=0,nativeReads=0,unexpectedEditor=false;
const titles=['Plan','Trip','Source layout','Schedule History'];
context.Sheets={Spreadsheets:{get:(workbook)=>{assert.equal(workbook,'synthetic-workbook');metadataReads++;return {sheets:titles.map((title,index)=>({properties:{title,sheetId:index+1},protectedRanges:[{description:'Emilie Travel coordinated scheduling',range:{sheetId:index+1},editors:{users:[unexpectedEditor?'other@example.invalid':'editor@example.invalid']}}]}))};}}};
const structural={trip:'china',id:'synthetic-workbook',structural:true,entity:true,domains:['Plan','Trip'],config:{tablePrefix:'',manifestSheet:'Source layout'},book:{getSheetByName(){nativeReads++;throw Error('Structural guard must batch metadata');}}};
context.editorImmediateGuard_(structural);assert.equal(metadataReads,1);assert.equal(nativeReads,0);
unexpectedEditor=true;assert.throws(()=>context.editorImmediateGuard_(structural),/protection/);assert.equal(metadataReads,2,'Every guard boundary rereads current protection metadata');assert.equal(nativeReads,0);
unexpectedEditor=false;values.EDITOR_STRUCTURAL_IMMEDIATE_TRIPS='{"china":false}';assert.throws(()=>context.editorImmediateGuard_(structural),/not activated/);assert.equal(metadataReads,2,'Activation gates run before metadata');
console.log('Structural protection batching passed: one metadata read per guard, current unauthorized editors rejected, no native per-tab reads, activation gates retained.');
