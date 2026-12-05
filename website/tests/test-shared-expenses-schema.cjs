const assert=require('node:assert/strict');
const schema=require('../scripts/website-schema.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {compile}=require('../scripts/compile-trip-workbook.cjs');
const {dummy}=require('../scripts/trip-workbook-dummy.cjs');
const context=require('../scripts/workbook-context.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs');
const compact=require('../scripts/workbook-compact.cjs');
const {tripRows}=require('./fixtures/site.cjs');
const {checkCatalog}=require('../scripts/workbook-contract.cjs');
const endpoint='https://script.google.com/macros/s/'+'e'.repeat(30)+'/exec';
const section=sharedExpenses=>({overview:{sharedExpenses}});
const valid=[{currency:'SGD'},{currency:'JPY',endpoint}];
for(const policy of valid){
 assert.doesNotThrow(()=>schema.sectionKeys(section(policy),'example'));
 const source={trips:{example:{sections:section(policy),days:[],images:{}}}};
 assert.deepEqual(projectExport(source).trips.example.sections.overview.sharedExpenses,policy);
}
for(const policy of [null,false,[],{},'SGD',{currency:'ZZZ'},{currency:'sgd'},{currency:1},{endpoint},
 {currency:'SGD',endpoint:'https://example.org/expenses'},
 {currency:'SGD',endpoint:'https://script.google.com/macros/s/'+'e'.repeat(30)+'/exec?token=secret'},
 {currency:'SGD',endpoint:'https://script.google.com/macros/s/'+'e'.repeat(30)+'/exec#fragment'},
 {currency:'SGD',endpoint:''},
 {currency:'SGD',expenses:[]},{currency:'SGD',payments:[]},{currency:'SGD',balance:0},
 {currency:'SGD',accounts:[]},{currency:'SGD',token:'private-secret'}]){
 assert.throws(()=>schema.sectionKeys(section(policy),'example'),'Invalid or private expense config rejected');
}
assert.doesNotThrow(()=>schema.sectionKeys({overview:{}},'example'));
assert.doesNotThrow(()=>checkCatalog(require('../scripts/workbook-field-catalog.json')));

const now='2026-12-05T12:00:00Z',original=dummy().tabs;
const baseline=compile(original,{retrievedAt:now});
assert.equal(baseline.data.trips.demo.sections.overview.sharedExpenses,undefined,'Unconfigured templates remain unchanged');
const configured=structuredClone(original);
configured['Trip setup'].push(['Shared expenses currency','JPY','Original ledger currency'],['Shared expenses endpoint',endpoint,'Google-authenticated ledger']);
const output=compile(configured,{retrievedAt:now});
assert.deepEqual(output.data.trips.demo.sections.overview.sharedExpenses,{currency:'JPY',endpoint});
assert.deepEqual(output.data.trips.demo.days,baseline.data.trips.demo.days,'Expenses settings cannot change itinerary');
assert.deepEqual(output.data.trips.demo.sections.bookings,baseline.data.trips.demo.sections.bookings,'Expenses settings cannot change bookings');
assert.equal(original['Trip setup'].some(row=>row[0]==='Shared expenses currency'),false,'Compiler leaves source intact');
const localOnly=structuredClone(original);localOnly['Trip setup'].push(['Shared expenses currency','SGD','']);
assert.deepEqual(compile(localOnly,{retrievedAt:now}).data.trips.demo.sections.overview.sharedExpenses,{currency:'SGD'});
const endpointOnly=structuredClone(original);endpointOnly['Trip setup'].push(['Shared expenses endpoint',endpoint,'']);
assert.throws(()=>compile(endpointOnly,{retrievedAt:now}),/requires a currency/);
const unsupported=structuredClone(original);unsupported['Trip setup'].push(['Shared expenses currency','ZZZ','']);
assert.throws(()=>compile(unsupported,{retrievedAt:now}),/supported shared expense currency/);

// The active compact source gets an optional typed section, never a JSON field
// or currency value hidden in the Services Endpoint column.
const rows=tripRows(0),before=structuredClone(rows),oldContext=context.prepare(rows,'example');
assert.equal(Object.hasOwn(oldContext.tables,'Expense settings'),false,'Existing manifests gain no empty mandatory section');
assert.deepEqual(context.compile(oldContext,rows,'example'),rows,'Historical context stages retain exact compatibility');
const enabledRows=structuredClone(rows),overviewRow=enabledRows.find(row=>row[11]==='overview');
overviewRow[12]=JSON.stringify({...JSON.parse(overviewRow[12]),sharedExpenses:{currency:'JPY',endpoint}});
const preparedContext=context.prepare(enabledRows,'example');
assert.deepEqual(preparedContext.tables['Expense settings'][0],['Row ID','Context','Order','Currency','Endpoint']);
assert.equal(preparedContext.tables['Expense settings'].length,2);
assert.deepEqual(preparedContext.tables['Expense settings'][1].slice(1),['overview',1,'JPY',endpoint]);
assert.deepEqual(context.compile(preparedContext,enabledRows,'example'),enabledRows,'Typed feature settings round-trip exactly');
assert.deepEqual(rows,before,'Preparing feature settings does not change source input');
const changed=structuredClone(preparedContext);changed.tables['Expense settings'][1][3]='SGD';
const patches=context.decode(changed);assert.ok(patches.some(p=>p.path[0]==='sharedExpenses'&&p.value.currency==='SGD'),'Currency remains a Sheet-owned scalar');
const hidden=structuredClone(preparedContext);hidden.tables['Expense settings'][0].push('Private ledger');
assert.throws(()=>context.decode(hidden),/columns/);
const removed=structuredClone(preparedContext);delete removed.tables['Expense settings'];
assert.throws(()=>context.decode(removed),/Missing context record identity/,'An enabled feature section cannot silently disappear');

const families=reader.defaultFamilies(),stages=Object.fromEntries(['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'].map(name=>[name,families[name].prepare(enabledRows,'example')]));
const prepared=reader.prepare(enabledRows,'example',stages),packed=compact.pack(prepared.tables);
assert.deepEqual(Object.keys(packed.sheets),Object.keys(compact.pack(Object.fromEntries(Object.entries(prepared.tables).filter(([name])=>name!=='Expense settings'))).sheets),'Optional settings reuse the existing Trip domain sheet');
assert.ok(packed.physical.groups.Trip.includes('Expense settings'));
const manifest={...prepared.manifest,physical:packed.physical},tables=compact.split(manifest,packed.sheets);
assert.deepEqual(tables['Expense settings'],prepared.tables['Expense settings']);
const sharedProfiles={Users:[require('../scripts/registry-users.cjs').headers.Users],'Profile media':[require('../scripts/registry-users.cjs').headers['Profile media']]};
const linkedFinance=JSON.parse(enabledRows.find(row=>row[11]==='finances')[12]);
const compiled=reader.compile(manifest,tables,{sharedProfiles,linkedFinance});
assert.deepEqual(compiled.public.trips.example.sections.overview.sharedExpenses,{currency:'JPY',endpoint});
assert.deepEqual(compiled.public.trips.example.sections.finances,linkedFinance,'Shared expense configuration preserves the existing finance query');
console.log('Shared expense schema passed: strict public configuration, original-currency validation, no ledger/token export, optional dummy settings, historical manifests unchanged, typed compact settings and exact finance/booking/itinerary preservation.');
