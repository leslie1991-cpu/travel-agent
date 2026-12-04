const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const {prepare,compile}=require('../scripts/workbook-plan.cjs');
const {importTrip}=require('../scripts/import-website-data.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const rows=tripRows(0);rows[1][14]=rows[1][0];rows[1][15]=1;rows[1][16]='09:00';rows[1][17]=60;
const before=structuredClone(rows),p=prepare(rows,'example'),next=compile(p,rows,'example');
assert.deepEqual(rows,before);assert.deepEqual(next,rows,'Every plain grid value retains exact type and aliases');
assert.equal(p.tables.Days.length,3);assert.equal(p.tables.Plan.length,3);assert.equal(p.tables['Event Times'].length,2);
const formatted=structuredClone(p);for(const table of Object.values(formatted.tables))for(const row of table.slice(1))for(let c=0;c<row.length;c++)row[c]=String(row[c]);
assert.equal(digest(importTrip(compile(formatted,rows,'example'),'example')),digest(importTrip(rows,'example')));
const sorted=structuredClone(p);for(const table of Object.values(sorted.tables))table.splice(1,table.length-1,...table.slice(1).reverse());assert.deepEqual(compile(sorted,rows,'example'),rows);
const edited=structuredClone(p),header=p.tables.Plan[0];edited.tables.Plan[1][header.indexOf('Note')]='A source-owned edited note';
const changed=compile(edited,rows,'example');assert.equal(changed[1][9],'A source-owned edited note');
for(let r=0;r<rows.length;r++)for(let c=0;c<rows[r].length;c++)if(r!==1||c!==9)assert.equal(changed[r][c],rows[r][c],'No config, booking, guide, media or finance value changed');
for(const mutate of [
 s=>s.tables.Plan.pop(),s=>s.tables.Plan.push(structuredClone(s.tables.Plan[1])),s=>s.tables.Plan[0].push('Unexpected'),
 s=>s.tables.Plan[1][1]=s.tables.Plan[2][1],s=>s.tables.Plan[1][2]=2,s=>s.tables.Days[1][1]='2099-02-01',
 s=>s.tables['Event Times'][1][3]='invalid-clock',s=>s.bindings.cells[0].column=12,
 s=>s.tables.Plan[1][header.indexOf('Declared source ID')]='a-different-stable-identity',
]){const invalid=structuredClone(p);mutate(invalid);assert.throws(()=>compile(invalid,rows,'example'));}
const stale=structuredClone(rows);stale[1][9]+=' new';assert.throws(()=>compile(p,stale,'example'),/Source changed/);
assert.throws(()=>compile(p,rows,'other'),/Wrong trip/);
console.log('Base plan columns passed: stable original stop/day identities, bilingual labels and notes, exact sparse clocks/types/aliases, physical sorting, safe edits, unchanged rich overlays/private data, missing/duplicate/unknown/stale rejection and no uncoordinated day moves. Staging only.');
