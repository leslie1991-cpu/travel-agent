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
// Blank planned days are real calendar entities, not fabricated attractions.
const emptyDays=[rows[0],...Array.from({length:5},(_,index)=>{
 const row=Array(32).fill('');
 Object.assign(row,{0:'2027-01-'+(14+index),1:index+1,2:'Penang',3:'Unplanned',18:'槟城',19:'尚未安排'});
 return row;
})];
emptyDays[1][22]='Choose plans later';emptyDays[1][23]='稍后安排行程';
const emptyBefore=structuredClone(emptyDays),emptySource=importTrip(emptyDays,'penang');
assert.equal(emptySource.days.length,5);assert.ok(emptySource.days.every(day=>day.stops.length===0));
assert.deepEqual(emptySource.days[0].recommendation,['Choose plans later','稍后安排行程']);
const emptyStage=prepare(emptyDays,'penang');
assert.equal(emptyStage.tables.Days.length,6);assert.equal(emptyStage.tables.Plan.length,1);
assert.equal(emptyStage.tables['Event Times'].length,1);assert.deepEqual(emptyStage.bindings.stops,{});
assert.deepEqual(compile(emptyStage,emptyDays,'penang'),emptyBefore);assert.deepEqual(emptyDays,emptyBefore);
const blankSummaries=structuredClone(emptyDays);for(const row of blankSummaries.slice(1)){row[3]='';row[19]='';}
assert.ok(importTrip(blankSummaries,'penang').days.every(day=>!day.summary&&!day.summaryZh&&!day.stops.length));
assert.deepEqual(compile(prepare(blankSummaries,'penang'),blankSummaries,'penang'),blankSummaries);
const clockRow=Array(32).fill('');Object.assign(clockRow,{14:emptyDays[1][0],15:1,16:'09:00',17:60});
for(const column of [14,15,16,17]){
 const sameRow=structuredClone(emptyDays);sameRow[1][column]=clockRow[column];
 assert.throws(()=>importTrip(sameRow,'penang'),'A day-only marker cannot carry any schedule field');
}
const sameRowClock=structuredClone(emptyDays);Object.assign(sameRowClock[1],{14:clockRow[14],15:1,16:'09:00',17:60});
assert.throws(()=>importTrip(sameRowClock,'penang'),/Day-only itinerary rows cannot contain schedule/);
assert.throws(()=>prepare(sameRowClock,'penang'),/Day-only itinerary rows cannot contain schedule/);
const standaloneClock=[...structuredClone(emptyDays),clockRow];
assert.throws(()=>importTrip(standaloneClock,'penang'),/Schedule requires an itinerary event/);
assert.throws(()=>prepare(standaloneClock,'penang'),/Schedule requires an itinerary event/);
const routeRow=Array(11).fill('');routeRow.push('route '+emptyDays[1][0],JSON.stringify({stops:[]}));
assert.throws(()=>importTrip([...standaloneClock,routeRow],'penang'),/Schedule requires an itinerary event/);
// Existing independently authored route events can still own separate clocks.
routeRow[12]=JSON.stringify({stops:[{title:['Example event','示例活动'],time:['09:00','09:00'],note:['An actual planned event','真实计划的活动']} ]});
const overlayClock=[...standaloneClock,routeRow],overlaySource=importTrip(overlayClock,'penang');
assert.equal(overlaySource.days[0].stops.length,0);assert.equal(overlaySource.sections.route[emptyDays[1][0]].stops.length,1);
assert.deepEqual(overlaySource.schedules[emptyDays[1][0]],[['09:00',60]]);
assert.deepEqual(compile(prepare(overlayClock,'penang'),overlayClock,'penang'),overlayClock);
const emptyEdit=structuredClone(emptyStage);emptyEdit.tables.Days[2][emptyEdit.tables.Days[0].indexOf('Summary')]='Decide together';
const emptyChanged=compile(emptyEdit,emptyDays,'penang');assert.equal(emptyChanged[2][3],'Decide together');
for(const column of [5,6,7,8,9,10,20,21,28,29]){
 const malformed=structuredClone(emptyDays);malformed[1][column]=column===5?0:'Partial stop';
 assert.throws(()=>importTrip(malformed,'penang'),'Incomplete stop metadata must not become an empty day: '+column);
}
for(const mutate of [
 source=>source.splice(2,0,structuredClone(source[1])),
 source=>source[2][0]='2027-01-16',source=>source[2][1]=3,
 source=>source[1][18]='',source=>source[1][19]='',source=>source[1][23]='',
 source=>source[1][0]='2027-02-30',
]){const malformed=structuredClone(emptyDays);mutate(malformed);assert.throws(()=>importTrip(malformed,'penang'));}
const validStop=structuredClone(rows[1]);validStop[0]=emptyDays[1][0];validStop[1]=1;
for(const pair of [[emptyDays[1],validStop],[validStop,emptyDays[1]]]){
 const mixed=[emptyDays[0],...structuredClone(pair),...emptyDays.slice(2)];
 assert.throws(()=>importTrip(mixed,'penang'),/mixed day-only/);
}
console.log('Base plan columns passed: stable original stop/day identities, bilingual labels and notes, exact sparse clocks/types/aliases, physical sorting, safe edits, unchanged rich overlays/private data, missing/duplicate/unknown/stale rejection and no uncoordinated day moves. Staging only.');
console.log('Empty planned days passed: five bilingual calendar containers, zero invented stops/clocks, exact normalized round trip, bounded day edits and partial/duplicate/mixed/date/translation rejection.');
