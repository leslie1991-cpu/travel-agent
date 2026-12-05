// Shared public services must not read an unrelated trip's scheduling journal.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../table-feed/ScheduleTransitions.gs'),'utf8');
function fixture(scope,familyScope){
 const props={TABLE_SCHEDULING_EDITORS:'["owner@example.invalid"]',...(scope===undefined?{}:{TABLE_SCHEDULING_TRIPS:scope}),...(familyScope===undefined?{}:{FAMILY_EDITOR_HISTORY_TRIPS:familyScope})},reads=[],protections=[];
 const context=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null})},TableFeed:{digest:require('../scripts/itinerary-diff.cjs').digest,schedulePin:pin=>pin,describe:()=>({manifest:{physical:{groups:{Planning:[]}}}})}});
 vm.runInContext(source,context);
 context.tableScheduleHistory_=workbook=>{reads.push(workbook);return [];};context.tableBatch_=()=>({'Source layout':[]});context.tableScheduleGuard_=(_book,_names,editors)=>{protections.push([...editors]);};
 return {context,reads,props,protections};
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
const authority=require('../scripts/entity-schedule-authority.cjs'),owners=['owner@example.invalid'],family=fixture('["china"]','["china"]');
const shared=family.context.tableScheduleContext_('china',config);
assert.deepEqual([...shared.actors],authority.actors('china',owners,['china']),'Google reader derives the same distinct family actor as source import');
assert.deepEqual(family.protections,[owners],'A shared-link actor never changes native protection email authority');
family.props.FAMILY_EDITOR_ENABLED='false';
assert.deepEqual([...family.context.tableScheduleContext_('china',config).actors],[...shared.actors],'Disabling new writes retains historical family journal authority');
assert.deepEqual([...fixture('["china"]','["japan"]').context.tableScheduleContext_('china',config).actors],authority.actors('china',owners),'Historical authority is scoped to its named trip');
for(const value of ['null','{}','["china","china"]','["China"]','not-json','']){
 const invalid=fixture('["china"]',value);assert.throws(()=>invalid.context.tableScheduleContext_('china',config),/schedule_family_authority_invalid/);assert.deepEqual(invalid.reads,[]);
 assert.equal(invalid.context.tableScheduleContext_('japan',config),null,'Excluded trips do not consult family history configuration');
}
const renamed=source.replace(/\btable([A-Z][A-Za-z0-9]*_)\b/g,'entityTable$1').replace(/\bTableFeed\b/g,'EntityStructural.source');
const generated=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:key=>family.props[key]??null})},EntityStructural:{source:{digest:require('../scripts/itinerary-diff.cjs').digest}}});vm.runInContext(renamed,generated);
assert.deepEqual([...generated.entityTableScheduleActors_('china',owners)],authority.actors('china',owners,['china']),'Generated editor consumer retains the shared actor contract');
console.log('Reader trip scope passed: CN4-only journal/protection reads, unrelated trips untouched, strict scope validation, retained legacy and explicit coordinator authority.');
