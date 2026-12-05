// Shared public services must not read an unrelated trip's scheduling journal.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../table-feed/ScheduleTransitions.gs'),'utf8');
function fixture(scope){
 const props={TABLE_SCHEDULING_EDITORS:'["owner@example.invalid"]',...(scope===undefined?{}:{TABLE_SCHEDULING_TRIPS:scope})},reads=[];
 const context=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},TableFeed:{digest:()=> 'actor',schedulePin:pin=>pin,describe:()=>({manifest:{physical:{groups:{Planning:[]}}}})}});
 vm.runInContext(source,context);
 context.tableScheduleHistory_=workbook=>{reads.push(workbook);return [];};context.tableBatch_=()=>({'Source layout':[]});context.tableScheduleGuard_=()=>{};
 return {context,reads};
}
const config={workbook:'source-workbook',manifestDigest:'a'.repeat(64),manifestSheet:'Source layout',tablePrefix:''};
const scoped=fixture('["china"]');
assert.equal(scoped.context.tableScheduleContext_('japan',config),null);
assert.equal(scoped.context.tableScheduleContext_('penang7',config),null);
assert.deepEqual(scoped.reads,[],'Excluded trips require no journal or new protections');
assert.ok(scoped.context.tableScheduleContext_('china',config));assert.deepEqual(scoped.reads,['source-workbook']);
assert.ok(fixture().context.tableScheduleContext_('legacy-trip',config),'An existing unscoped deployment retains its behavior');
assert.equal(fixture('[]').context.tableScheduleContext_('china',config),null);
for(const value of ['null','{}','["china","china"]','["China"]','not-json']){
 const invalid=fixture(value);assert.throws(()=>invalid.context.tableScheduleContext_('china',config),/schedule_scope_invalid/);assert.deepEqual(invalid.reads,[]);
}
const coordinator=fixture('[]');assert.ok(coordinator.context.tableScheduleContext_('china',config,['owner@example.invalid']),'The separately gated authenticated coordinator supplies explicit reviewed authority');
console.log('Reader trip scope passed: CN4-only journal/protection reads, unrelated trips untouched, strict scope validation, retained legacy and explicit coordinator authority.');
