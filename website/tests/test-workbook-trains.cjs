const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile,decode,structure,headers}=require('../scripts/workbook-booking-records.cjs');
const trainTables=require('../scripts/workbook-trains.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const rows=tripRows(0),bookRow=rows.findIndex(r=>r[11]==='bookings');
const train={id:'example-rail',date:'2099-01-02',route:'Origin station → Destination station',routeZh:'起点站 → 终点站',journeyId:'outbound-0',number:'X101',time:'08:40–09:00',status:'issued',notes:['Use original identification.','使用身份证件。'],seatLayout:{seatGroups:[['A','C'],['D','F']]},travellers:[{en:'Synthetic One',zh:'测试一',carriage:'08',seat:'008A',cabin:'First',bookingCode:'EXAMPLE'},{en:'Synthetic Two',zh:'测试二',carriage:'09',seat:'008A',cabin:'First',ticket:'https://example.org/ticket'}]};
const bookings=JSON.parse(rows[bookRow][12]);bookings.trains=[train];rows[bookRow][12]=JSON.stringify(bookings);
const checklist={recordLinks:'required',items:[{id:'rail-example',category:'train',date:train.date,status:'confirmed',name:['Train','火车'],record:{kind:'train',date:train.date,id:train.id},documents:[{name:['Receipt','收据'],status:'missing'}]}]};
const config=Array(30).fill('');config[11]='bookingChecklist';config[12]=JSON.stringify(checklist);rows.push(config);
const before=structuredClone(rows),stage=prepare(rows,'example'),payload=decode(stage);
assert.deepEqual(rows,before);assert.deepEqual(payload.bookings.trains,[train]);assert.deepEqual(payload.bookingChecklist,checklist);
assert.deepEqual(compile(stage,rows,'example'),rows,'No-op retains original source bytes');
const manifest=structure(stage);assert.deepEqual(decode({...manifest,tables:stage.tables}),payload);
assert.deepEqual(stage.tables['Checklist Records'][0],headers['Checklist Records'],'Legacy columns remain exact');
assert.ok(!JSON.stringify(manifest).includes('Synthetic One'),'Manifest retains identities/presence only');
for(const table of Object.values(stage.tables))table.splice(1,table.length-1,...table.slice(1).reverse());
assert.deepEqual(compile(stage,rows,'example'),rows,'Physical row order does not change source passenger order');
const imported=importTrip(rows,'example');assert.deepEqual(imported.sections.bookings.trains,[train]);
assert.deepEqual(projectExport({trips:{example:imported}}).trips.example.sections.bookings.trains,[train]);
const reader=require('../scripts/workbook-normalized-reader.cjs'),families=reader.defaultFamilies();
const stages=Object.fromEntries(['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'].map(name=>[name,families[name].prepare(rows,'example')]));
const normalized=reader.prepare(rows,'example',stages),finance=JSON.parse(rows.find(r=>r[11]==='finances')[12]);
const literal=Object.fromEntries(Object.entries(normalized.tables).map(([name,table])=>[name,table.map((row,i)=>i?row.map(String):row)]));
const compiled=reader.compile(JSON.parse(JSON.stringify(normalized.manifest)),literal,{linkedFinance:finance});
assert.deepEqual(compiled.source,imported,'Persisted normalized train source retains every original field');
const cached=structuredClone(normalized.manifest);cached.families.bookingRecords.bindings.trains.records[train.id].cached='Unapproved content';assert.throws(()=>reader.compile(cached,literal,{linkedFinance:finance}),/structural metadata/,'Train structural metadata cannot carry mutable fallback content');
for(const mutate of [
 s=>delete s.tables['Train Seats'],s=>s.tables.Unknown=[['unknown']],s=>s.tables['Train Passengers'].pop(),
 s=>s.tables['Train Passengers'].push(s.tables['Train Passengers'][1]),
 s=>s.tables['Train Passengers'][1][1]='orphan',s=>s.tables['Train Passengers'][1][2]=99,
 s=>s.tables['Train Records'][1][2]='reassigned',s=>s.tables['Train Seats'][1][1]=8,
 s=>s.tables['Train Records'][1][trainTables.headers['Train Records'].indexOf('journeyId')]='reassigned',
 s=>s.tables['Train Checklist Links'][1][1]='reassigned',s=>s.tables['Train Seats'][0].push('Unexpected'),
 s=>s.bindings.trains.records[train.id].fields.push('passport'),
 s=>s.tables['Train Passengers'][1][trainTables.headers['Train Passengers'].indexOf('status')]='unexpected absent status'
]){const bad=structuredClone(stage);mutate(bad);assert.throws(()=>compile(bad,rows,'example'));}
for(const empty of [undefined,[]]){
 const legacy=tripRows(0),index=legacy.findIndex(r=>r[11]==='bookings'),b=JSON.parse(legacy[index][12]);
 if(empty)b.trains=empty;legacy[index][12]=JSON.stringify(b);
 const prepared=prepare(legacy,'example');assert.deepEqual(compile(prepared,legacy,'example'),legacy);
 assert.equal(Object.hasOwn(decode(prepared).bookings,'trains'),Boolean(empty));
 assert.equal(Boolean(prepared.bindings.trains),Boolean(empty));
 assert.deepEqual(Object.keys(prepared.tables).sort(),Object.keys({...headers,...(empty?trainTables.headers:{})}).sort());
}
console.log('Train source tables: exact legacy compatibility, typed passenger/layout/notes/checklist roundtrip, stable identities and malformed table rejection passed.');
