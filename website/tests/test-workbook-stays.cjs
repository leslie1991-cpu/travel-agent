const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile}=require('../scripts/workbook-stays.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {projectExport}=require('../scripts/export-policy.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const rows=tripRows(0),r=rows.findIndex(row=>row[11]==='stays'),stays=JSON.parse(rows[r][12]);
stays['Example Hotel'].address=['8 Example Road','示例路8号'];
stays['Example Hotel'].displayName=['Example','示例'];
stays['Second Hotel']={nameZh:'第二酒店',address:[],amenities:{elevator:null},cost:{currency:'JPY',totalMinor:115868,travellers:4,nights:4}};
stays['Unpriced Hotel']={nameZh:'未计价酒店'};rows[r][12]=JSON.stringify(stays);
const before=structuredClone(rows),stage=prepare(rows,'example'),next=compile(stage,rows,'example');
for(const flag of [true,false]){const flagged=structuredClone(rows),value=JSON.parse(flagged[r][12]);value['Example Hotel'].bookingHotel=flag;flagged[r][12]=JSON.stringify(value);const staged=prepare(flagged,'example');assert.equal(staged.tables.Stays[1][staged.tables.Stays[0].indexOf('Booking hotel key')],flag?'yes':'no');assert.equal(digest(importTrip(compile(staged,flagged,'example'),'example')),digest(importTrip(flagged,'example')),'Accepted boolean booking-hotel references survive literal cells');}
assert.equal(digest(importTrip(next,'example')),digest(importTrip(rows,'example')));
assert.deepEqual(rows,before);assert.equal(stage.tables.Stays.length,4);
assert.equal(stage.tables['Stay Addresses'].length,3);
const formatted=structuredClone(stage);for(const table of Object.values(formatted.tables))for(const row of table.slice(1))for(let c=0;c<row.length;c++)row[c]=String(row[c]);
assert.equal(digest(importTrip(compile(formatted,rows,'example'),'example')),digest(importTrip(rows,'example')));
const edited=structuredClone(stage),h=edited.tables.Stays[0];edited.tables.Stays[2][h.indexOf('Total minor units')]='123456';
const changed=compile(edited,rows,'example');assert.equal(JSON.parse(changed[r][12])['Second Hotel'].cost.totalMinor,123456);
for(let n=0;n<rows.length;n++)if(n!==r)assert.deepEqual(changed[n],rows[n],'No finance or unrelated source change');
assert.ok(!JSON.parse(changed[r][12])['Unpriced Hotel'].cost,'Missing costs stay absent');
const sorted=structuredClone(stage);for(const table of Object.values(sorted.tables))table.splice(1,table.length-1,...table.slice(1).reverse());
assert.equal(digest(projectExport({trips:{example:importTrip(compile(sorted,rows,'example'),'example')}})),digest(projectExport({trips:{example:importTrip(rows,'example')}})));
for(const mutate of [
 s=>s.tables.Stays.pop(),s=>s.tables.Stays.push(structuredClone(s.tables.Stays[1])),
 s=>s.tables.Stays[0].push('Unexpected'),s=>s.tables.Stays[2][h.indexOf('Total minor units')]='1e2',
 s=>s.tables.Stays[2][h.indexOf('Travellers')]='0',s=>s.tables.Stays[2][h.indexOf('Currency')]='XYZ',
 s=>s.tables.Stays[2][h.indexOf('Nights')]='',s=>s.tables.Stays[1][h.indexOf('Breakfast')]='maybe',
 s=>s.tables.Stays[1][h.indexOf('Hotel name')]='A renamed hotel with dangling lodging references',
 s=>s.tables['Stay Addresses'][1][0]='orphan',s=>s.tables['Stay Addresses'][2][1]=1,
 s=>s.bindings['stay-1'].unexpected=true,
]){const invalid=structuredClone(stage);mutate(invalid);assert.throws(()=>compile(invalid,rows,'example'));}
const stale=structuredClone(rows);stale[1][9]+=' new';assert.throws(()=>compile(stage,stale,'example'),/Source changed/);
assert.throws(()=>compile(stage,rows,'other'),/Wrong trip/);
const nullable=structuredClone(rows),nullStays=JSON.parse(nullable[r][12]);nullStays['Null Hotel']={nameZh:null,address:null,displayName:null,amenities:null};nullable[r][12]=JSON.stringify(nullStays);
const nullStage=prepare(nullable,'example');assert.equal(digest(importTrip(compile(nullStage,nullable,'example'),'example')),digest(importTrip(nullable,'example')),'Accepted parent and scalar nulls stay null, never empty strings/arrays/objects');
console.log('Stay columns passed: exact optional/null/address/cost preservation, SGD/JPY integers, real unknown clocks retained, edits, original finance untouched, strict identities/fields/ordering, stale source rejection. Staging only.');
