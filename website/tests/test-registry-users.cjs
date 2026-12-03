const assert=require('node:assert/strict');
const {dummy}=require('../scripts/trip-workbook-dummy.cjs');
const {stage,join,directory}=require('../scripts/registry-users.cjs');
const {compile}=require('../scripts/preview-trip-workbook.cjs');
const tabs=dummy().tabs,original=JSON.stringify(tabs),staged=stage(tabs),time={retrievedAt:'2026-12-03T00:00:00Z'};
assert.equal(JSON.stringify(tabs),original,'Staging cannot modify source');
assert.equal(staged.registryWritten,false);assert.equal(staged.status,'staged-only');
assert.ok(!staged.tabs.People);assert.equal(staged.tabs.Participants.length,5);
assert.deepEqual(staged.tabs.Participants[0],['User ID','Order','Participation']);
assert.equal(staged.shared.Users.length,5);assert.equal(staged.shared['Profile media'].length,5);
assert.ok(!staged.tabs.Media.slice(1).some(row=>row[0].startsWith('portrait-')),'Trip must not retain editable shared portrait metadata');
assert.deepEqual(compile(staged.tabs,{...time,sharedProfiles:staged.shared}).data,compile(tabs,time).data,'Moving profiles must preserve complete public output');
assert.equal(join(staged.tabs,staged.shared).members[0].participation,'planned','Old trip dates do not invent attendance');
const first=structuredClone(staged.tabs),second=structuredClone(staged.tabs),shared=structuredClone(staged.shared);
second['Trip setup'].find(row=>row[0]==='Trip code')[1]='SECOND';
shared.Users[1][1]='Shared display update';shared.Users[1][2]='共享名称更新';
for(const trip of [first,second]){
 const result=compile(trip,{...time,sharedProfiles:shared});
 assert.equal(result.data.trips.demo.sections.overview.participants[0].name[0],'Shared display update');
 assert.equal(result.report.profileSource,'registry');
 assert.equal(result.report.productionReady,false);
}
shared.Users.push(['person-other','Unrelated user','其他用户','portrait-other']);
shared['Profile media'].push(['portrait-other','https://example.org/unrelated.svg','Other portrait','其他头像','Synthetic','https://example.org/credits']);
const rendered=compile(first,{...time,sharedProfiles:shared}).data;
assert.ok(!JSON.stringify(rendered).includes('Unrelated user'),'Do not export the whole app directory with each trip');
assert.ok(!rendered.trips.demo.images['portrait-other']);
for(const mutate of [
 s=>s.Users.push(s.Users[1]),
 s=>s.Users[1][2]='',
 s=>s.Users[1][3]='unknown-image',
 s=>s.Users[0].push('Email'),
 s=>s['Profile media'][1][1]='https://user:password@example.org/photo.svg',
 s=>s['Profile media'].push(s['Profile media'][1])
]){const invalid=structuredClone(staged.shared);mutate(invalid);assert.throws(()=>directory(invalid));}
for(const mutate of [
 t=>t.People=tabs.People,
 t=>t.Participants.push(t.Participants[1]),
 t=>t.Participants[1][0]='unknown-user',
 t=>t.Participants[1][1]=t.Participants[2][1],
 t=>t.Participants[1][2]='automatically-attended',
 t=>t.Media.push(staged.shared['Profile media'][1])
]){const invalid=structuredClone(staged.tabs);mutate(invalid);assert.throws(()=>join(invalid,staged.shared));}
const fallback=structuredClone(tabs);assert.throws(()=>compile(fallback,{...time,sharedProfiles:shared}),/conflicts/,'Never silently prefer duplicated profile sources');
console.log('Registry users: reference-only trip membership, shared names/portraits, cross-trip propagation, exact public-output preservation, directory privacy, strict references and duplicate-authority rejection passed. No Sheet migration is claimed.');
