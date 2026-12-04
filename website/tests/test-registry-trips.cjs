const assert=require('node:assert/strict');
const {headers,read,status,stage,legacyRows}=require('../scripts/registry-trips.cjs');
const registry=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],['example','EX','Example trip','示例行程','','Asia/Singapore','synthetic-workbook']];
const archive=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename'],['older','OLD','Older trip','过去行程','','2098-06','older-trip.pdf']];
const options={now:'2099-01-01T00:00:00Z',tripDates:{example:{start:'2099-01-02',end:'2099-01-03'}}};
const result=stage(registry,archive,options);
assert.equal(result.records,2);assert.equal(result.sheetWritten,false);assert.equal(result.status,'staged-only');
assert.deepEqual(legacyRows(read(result.rows,options)),{registry,pastTrips:archive});
assert.deepEqual(read(result.rows,options).map(r=>r.status),['Upcoming','Past']);
assert.equal(result.rows[2][3],'','Do not invent a day from a historical month');
assert.equal(result.rows[2][6],'Planner only','Publication availability is separate from travel status');
const record={recordType:'trip',start:'2026-12-25',end:'2027-01-01',timezone:'Asia/Singapore'};
assert.equal(status(record,'2026-12-24T15:59:59Z'),'Upcoming');
assert.equal(status(record,'2026-12-24T16:00:00Z'),'Current');
assert.equal(status(record,'2027-01-01T15:59:59Z'),'Current');
assert.equal(status(record,'2027-01-01T16:00:00Z'),'Past','Classify as past at midnight on 2 January in the trip timezone');
const stale=structuredClone(result.rows);stale[1][5]='Past';assert.equal(read(stale,options)[0].status,'Upcoming','Recalculate generated cached statuses; never use them as an editable source');
assert.deepEqual(stage(registry,archive).unresolvedDateRanges,['example']);
for(const edit of [r=>r.push(r[1]),r=>r[1][5]='soon',r=>r[1][6]='Past',r=>r[1][4]='2099-01-01',r=>r[1][11]='Invalid/timezone',r=>r[2][9]=r[1][9],r=>r[2][0]=r[1][0],r=>r[0].push('Unreviewed')]){
 const invalid=structuredClone(result.rows);edit(invalid);assert.throws(()=>read(invalid,options));
}
assert.equal(read([headers],options).length,0);
const sheet=require('../scripts/registry-sheet.cjs');
const evaluated=[sheet.headers,...result.rows.slice(1).map((r,i)=>[...r,...(i===0?['2099-01-01T16:00:00Z','2099-01-03T16:00:00Z']:['',''])])];
assert.deepEqual(sheet.validate(evaluated,options),read(result.rows,options));
for(const edit of [r=>r[1][14]='2099-01-02T00:00:00Z',r=>r[1][15]='2099-01-03T00:00:00Z',r=>r[2][14]='2099-01-01T00:00:00Z',r=>r[1].push('unknown')]){
 const invalid=structuredClone(evaluated);edit(invalid);assert.throws(()=>sheet.validate(invalid,options));
}
assert.ok(sheet.formulas(2).status.includes('NOW()'));
assert.ok(sheet.formulas(3).status.includes('N3="archive"'));
assert.throws(()=>sheet.formulas(1));
assert.ok(sheet.compatibility['Trip Registry'].includes('10,1,2,3,11,12,8'));
assert.ok(sheet.compatibility['Past Trips'].includes('10,1,2,3,11,13,9'));
console.log('Combined Registry: exact old-record preservation, one source table, distinct website availability, timezone boundaries, missing-date honesty, derived status refresh and strict identities passed. No live Sheet migration is claimed.');
