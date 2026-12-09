// Synthetic source captures only: no Google, D1 or personal records.
const assert=require('node:assert/strict');
const {prepareRegistrySnapshot,verifyRegistrySnapshot}=require('../scripts/managed-registry-source.cjs');
const registry=require('../scripts/registry-trips.cjs'),sheet=require('../scripts/registry-sheet.cjs'),profiles=require('../scripts/registry-users.cjs'),routes=require('../scripts/registry-service-routes.cjs');
const copy=value=>structuredClone(value),registryId='synthetic_registry_workbook_0001',pin='a'.repeat(64);
function fixture(){
 const staged=registry.stage([['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],['example','EX','Example','示例','','Asia/Singapore','synthetic-trip-workbook']],[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename'],['older','OLD','Older','过去','','2020-01','older.pdf']],{now:Date.parse('2026-01-01T00:00:00Z'),tripDates:{example:{start:'2026-12-25',end:'2026-12-26'}}});
 const tables={Trips:[sheet.headers,...staged.rows.slice(1).map((row,i)=>[...row,...(i===0?['2026-12-24T16:00:00Z','2026-12-26T16:00:00Z']:['',''])])],Users:[profiles.headers.Users,['alex','Alex','亚力',''],['departed','Departed','旧成员','']],'Profile media':[profiles.headers['Profile media']],'Service routes':[routes.headers,['example','normalized-entity-tables-v1','Source layout','',pin,'Finance','B2','Enabled','Enabled','Enabled','Reviewed']],'Trip Registry':registry.legacyRows(registry.read(staged.rows)).registry,'Past Trips':registry.legacyRows(registry.read(staged.rows)).pastTrips,'Website Schema':[['Field','Contract'],['Existing','保留']],Extra:[['Unknown existing metadata'],['keep exactly']]};
 const metadata={spreadsheetId:registryId,properties:{timeZone:'UTC'},sheets:Object.entries(tables).map(([title,rows],index)=>({properties:{sheetId:index+1,title,gridProperties:{rowCount:rows.length,columnCount:rows[0].length}},retained:{hidden:false}}))};
 const values={spreadsheetId:registryId,valueRanges:Object.entries(tables).map(([name,rows])=>({range:"'"+name+"'!A1:Z1000",majorDimension:'ROWS',values:rows}))},formulas=copy(values);formulas.valueRanges.find(v=>v.range.includes("'Trip Registry'")).values=[tables['Trip Registry'][0],[sheet.compatibility['Trip Registry']]];
 return {registry:{metadata,values,formulas},participants:{example:{trip:'example',rows:[profiles.headers.Participants,['alex','2','unconfirmed'],['departed','1','attended']],manifestDigest:pin,reviewedBasePin:pin,source:'compact authoritative section',preservedEvidence:{notes:'Do not infer attendance'}}}};
}
const input=fixture(),before=copy(input),snapshot=prepareRegistrySnapshot(input);assert.deepEqual(input,before);assert.deepEqual(snapshot.archive,input);assert.equal(verifyRegistrySnapshot(snapshot),true);
assert.equal(snapshot.projection.trips.length,2);assert.equal(snapshot.projection.users.length,2);assert.equal(snapshot.projection.trips[1].start,'');assert.deepEqual(snapshot.projection.memberships.map(m=>[m.user,m.order,m.participation]),[['departed',1,'attended'],['alex',2,'unconfirmed']]);
assert.equal(snapshot.archive.registry.formulas.valueRanges.find(v=>v.range.includes("'Trip Registry'")).values[1][0],sheet.compatibility['Trip Registry']);assert.ok(JSON.stringify(snapshot.archive).includes('Unknown existing metadata'));
// Snapshots own their bytes independently of the caller, including unknown
// retained metadata and participants source evidence.
input.participants.example.rows[1][2]='planned';assert.equal(snapshot.archive.participants.example.rows[1][2],'unconfirmed');
let checks=1;
for(const mutate of [
 a=>a.registry.values.valueRanges.pop(),
 a=>a.registry.formulas.valueRanges.pop(),
 a=>a.registry.values.valueRanges.push(copy(a.registry.values.valueRanges[0])),
 a=>a.registry.values.valueRanges[0].range="'Trips'!A1:A1",
 a=>a.registry.formulas.spreadsheetId='wrong',
 a=>a.registry.values.valueRanges.find(v=>v.range.includes("'Trip Registry'")).values[1][1]='DIFFERENT',
 a=>a.participants.example.manifestDigest='b'.repeat(64),
 a=>delete a.participants.example,
 a=>a.participants.other=copy(a.participants.example),
 a=>a.participants.example.rows[1][2]='automatically-attended',
 a=>a.participants.example.rows[1][0]='unknown',
 a=>a.participants.example.rows[1][1]=a.participants.example.rows[2][1],
 a=>{for(const capture of [a.registry.values,a.registry.formulas])capture.valueRanges.find(v=>v.range.includes("'Service routes'")).values.pop();},
 a=>a.registry.values.valueRanges.find(v=>v.range.includes("'Users'")).values.push(['alex','Duplicate','重复',''])
]){const invalid=fixture();mutate(invalid);assert.throws(()=>prepareRegistrySnapshot(invalid));checks++;}
for(const mutate of [s=>s.source.digest='b'.repeat(64),s=>s.projection.memberships[0].participation='planned',s=>s.archive.registry.metadata.sheets[0].retained.hidden=true,s=>s.projection.users.pop()]){const invalid=copy(snapshot);mutate(invalid);assert.throws(()=>verifyRegistrySnapshot(invalid));checks++;}
console.log('Managed Registry intake: '+checks+' lossless/preservation/conflict checks passed. No shared writes.');

// Owner updates preserve the original capture rather than impersonating new
// Sheet reads, while the full verifier binds the independently replayed delta.
const ownerUpdates=require('../scripts/registry-owner-updates.cjs'),ownerFixture=require('./test-registry-owner-updates.cjs');
const ownerIntent=ownerFixture.makeIntent(snapshot),extended=ownerUpdates.appendNewTripDraft(snapshot,ownerIntent,{verifiedAt:ownerFixture.verifiedAt}).snapshot;
assert.deepEqual(extended.archive.registry,snapshot.archive.registry);assert.deepEqual(extended.archive.participants,snapshot.archive.participants);assert.equal(verifyRegistrySnapshot(extended),true);assert.equal(extended.archive.ownerUpdates.baseDigest,require('../scripts/itinerary-diff.cjs').digest(snapshot.archive));
assert.deepEqual(prepareRegistrySnapshot(extended.archive),extended);assert.equal(extended.projection.trips.at(-1).recordType,'draft');assert.equal(Object.hasOwn(extended.archive.participants,'new-trip'),false,'A blank draft has no invented source manifest');
for(const mutate of [s=>s.archive.ownerUpdates.baseDigest='0'.repeat(64),s=>s.archive.ownerUpdates.entries[0].templateDigest='0'.repeat(64),s=>s.archive.ownerUpdates.entries[0].kind='profile-update',s=>s.projection.users.at(-1).name='Unproven new display name',s=>s.projection.memberships.at(-1).participation='attended']){const invalid=copy(extended);mutate(invalid);assert.throws(()=>verifyRegistrySnapshot(invalid));}
assert.deepEqual(snapshot.archive,before,'The original archived capture remains unchanged');
console.log('Managed Registry owner evidence: exact base capture, full replay, source binding, unrenderable draft and unproven projection refusal passed.');
