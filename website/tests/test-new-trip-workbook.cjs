const assert=require('node:assert/strict');
const creator=require('../scripts/new-trip-workbook.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs');
const compact=require('../scripts/workbook-compact.cjs');
const profiles=require('../scripts/registry-users.cjs');
const registry=require('../scripts/registry-sheet.cjs');
function fixture(){return {spec:{slug:'synthetic-trip',code:'TEST9',name:'Synthetic journey',nameZh:'测试行程',start:'2096-02-28',end:'2096-03-01',timezone:'Pacific/Auckland',flag:'',participants:['traveller-a','traveller-b']},shared:{Users:[profiles.headers.Users.slice(),['traveller-a','Avery','甲',''],['traveller-b','Blair','乙','']],'Profile media':[profiles.headers['Profile media'].slice()]}};}
const {spec,shared}=fixture(),original=JSON.stringify({spec,shared}),draft=creator.prepare(spec,shared);
assert.equal(JSON.stringify({spec,shared}),original,'Creating a template cannot mutate Registry inputs');
assert.equal(draft.state,'draft');assert.equal(draft.renderable,false);assert.equal(draft.provisioningTag,'blank-compact-trip-v1');assert.equal(draft.summary.dayCount,3);assert.equal(draft.summary.participantCount,2);
assert.equal(Object.keys(draft.physical.groups).length,14);assert.equal(Object.keys(draft.sheets).length,15);assert.deepEqual(draft.readOnlySheets,['Start']);
assert.ok(!Object.hasOwn(draft.sheets,'Source layout'));assert.ok(!Object.hasOwn(draft,'manifest'));assert.ok(!Object.hasOwn(draft.sheets,'People'));
assert.deepEqual(draft.tables.Participants,[profiles.headers.Participants,['traveller-a',1,'planned'],['traveller-b',2,'planned']]);
assert.deepEqual(draft.tables.Days.slice(1).map(row=>row.slice(0,3)),[['day-2096-02-28','2096-02-28',1],['day-2096-02-29','2096-02-29',2],['day-2096-03-01','2096-03-01',3]]);
assert.ok(draft.tables.Days.slice(1).every(row=>row.slice(3).every(value=>value==='')),'No invented city, lodging or itinerary prose');
const allHeaders={Media:reader.mediaHeaders,Participants:profiles.headers.Participants},families={};
for(const [name,family]of Object.entries(reader.defaultFamilies())){families[name]={tables:{}};for(const [table,header]of Object.entries(family.headers)){if(family.optionalTables?.includes(table))continue;allHeaders[table]=header;families[name].tables[table]=[header.slice()];}}
assert.deepEqual(Object.keys(draft.tables).sort(),Object.keys(allHeaders).sort());
assert.equal(draft.summary.logicalTableCount,110,'Optional expense settings do not expand the blank template');
assert.equal(Object.hasOwn(draft.tables,'Expense settings'),false);
for(const [name,table]of Object.entries(draft.tables)){assert.deepEqual(table[0],allHeaders[name]);if(!['Days','Participants'].includes(name))assert.equal(table.length,1,'Unprepared '+name+' must stay header-only');}
const split=compact.split({families,physical:draft.physical},Object.fromEntries(Object.entries(draft.sheets).filter(([name])=>name!=='Start')));
assert.deepEqual(split,draft.tables,'Blank production sections use the existing compact parser exactly');
assert.ok(draft.tables['Food restaurants']&&draft.tables['Food access'],'Current supported reusable food schema is available without fabricated choices');
assert.ok(draft.sheets.Start.some(row=>String(row[1]).includes('Draft, not renderable')));
assert.ok(draft.formatOperations.filter(op=>op.type==='freeze').every(op=>op.frozen_row_count===1&&op.frozen_column_count===0));
assert.ok(draft.formatOperations.some(op=>op.background_color==='#365D50'&&op.bold===true),'Existing typography/header palette is reused');
for(const group of draft.columnGroups){assert.equal(group.collapsed,true);for(const column of Array.from({length:group.end_index-group.start_index},(_,i)=>i+group.start_index)){const rows=draft.sheets[group.sheet_title],heads=require('../scripts/workbook-format-plan.cjs').headers(rows,group.sheet_title).map(i=>rows[i][column]).filter(Boolean);assert.ok(heads.length&&heads.every(require('../scripts/workbook-format-plan.cjs').isMandarin),'Never collapse a mixed English/Chinese column');}}
for(const bad of [s=>s.slug='../escape',s=>s.slug='assets',s=>s.slug='constructor',s=>s.start='2096-02-30',s=>s.start='2100-02-29',s=>s.end='2096-02-27',s=>s.start='2096-2-28',s=>s.timezone='No/Such_Zone',s=>s.participants=['traveller-a','traveller-a'],s=>s.participants=['unknown-person'],s=>s.participants=[],s=>s.city='Invented city']){const f=fixture();bad(f.spec);assert.throws(()=>creator.prepare(f.spec,f.shared));}
const duplicate=fixture();duplicate.shared.Users.push(duplicate.shared.Users[1].slice());assert.throws(()=>creator.prepare(duplicate.spec,duplicate.shared));
const dst={...spec,start:'2030-03-09',end:'2030-03-11',timezone:'America/New_York'};
const row=creator.registryRow(dst,'synthetic-workbook-0001','2030-03-09T05:00:00Z');
assert.equal(row.length,16);assert.deepEqual(row.slice(0,5),[dst.code,dst.name,dst.nameZh,dst.start,dst.end]);assert.deepEqual(row.slice(14),['2030-03-09T05:00:00Z','2030-03-12T04:00:00Z']);assert.equal(row[13],'draft');assert.equal(row[5],'Current');assert.equal(row[6],'Sheet linked');assert.equal(row[7],'synthetic-workbook-0001');assert.equal(row[9],dst.slug);
assert.equal(creator.registryRow(dst,'synthetic-workbook-0001','2030-03-09T04:59:59Z')[5],'Upcoming');assert.equal(creator.registryRow(dst,'synthetic-workbook-0001','2030-03-12T03:59:59Z')[5],'Current');assert.equal(creator.registryRow(dst,'synthetic-workbook-0001','2030-03-12T04:00:00Z')[5],'Past');
const fall=creator.registryRow({...dst,start:'2030-11-03',end:'2030-11-03'},'synthetic-workbook-0002','2030-11-03T04:00:00Z');assert.deepEqual(fall.slice(14),['2030-11-03T04:00:00Z','2030-11-04T05:00:00Z']);
assert.throws(()=>creator.midnightUTC('2018-11-04','America/Sao_Paulo'),/midnight/);assert.throws(()=>creator.midnightUTC('2020-11-01','America/Havana'),/midnight/);
assert.deepEqual(creator.registryHeaders,registry.headers);assert.deepEqual(creator.registryFormulas(7),registry.formulas(7));assert.throws(()=>creator.registryFormulas(1));assert.throws(()=>creator.registryRow(spec,'bad/id'));assert.ok(row.every(value=>typeof value==='string'&&!value.startsWith('=')),'Registry row is literal; formulas remain explicit separate descriptors');
assert.equal(creator.validateRegistry([creator.registryHeaders,row],{now:'2030-03-09T05:00:00Z'})[0].recordType,'draft');assert.throws(()=>creator.validateRegistry([creator.registryHeaders,row,row]));
// The administrative creator runs the emitted Google bundle, not Node itself.
const vm=require('node:vm'),crypto=require('node:crypto'),context=vm.createContext({Intl,Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_algorithm,value)=>[...crypto.createHash('sha256').update(value).digest()],getUuid:()=>crypto.randomUUID()}});
vm.runInContext(require('../scripts/apps-script-bundle.cjs').bundle('new-trip-workbook','NewTripWorkbook',{discover:true}),context);
assert.deepEqual(JSON.parse(JSON.stringify(context.NewTripWorkbook.prepare(spec,shared))),draft,'Emitted Google template must match Node');assert.deepEqual(JSON.parse(JSON.stringify(context.NewTripWorkbook.registryRow(dst,'synthetic-workbook-0001','2030-03-09T05:00:00Z'))),row,'Google runtime keeps Registry boundaries');
console.log('Blank trip template passed: exact production headers/14 domains, leap calendar, Registry-only users, no invented travel content/source layout, compact parser parity, safe formatting/collapsed Chinese columns, strict inputs, DST-safe draft Registry boundaries and separate canonical formulas. No Google writes or renderability claimed.');
