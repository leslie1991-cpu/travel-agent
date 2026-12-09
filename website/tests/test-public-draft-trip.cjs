const assert=require('node:assert/strict');
const draft=require('../scripts/public-draft-trip.cjs');
const privateDraft=require('../scripts/draft-trip-preview.cjs');
const workbook=require('../scripts/new-trip-workbook.cjs');
const registry=require('../scripts/registry-sheet.cjs');
const profiles=require('../scripts/registry-users.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const sharedProfiles={Users:[profiles.headers.Users,['avery','Avery','艾维','portrait-avery'],['blair','Blair','布莱尔','']],
 'Profile media':[profiles.headers['Profile media'],['portrait-avery','https://example.org/avery.png','Avery','艾维','Synthetic fixture','https://example.org/avery.png']]};
const spec={slug:'synthetic-draft',code:'SYN1',name:'Synthetic destination',nameZh:'虚构目的地',start:'2028-01-02',end:'2028-01-04',timezone:'Asia/Singapore',flag:'',participants:['avery','blair']};
const retrievedAt='2027-12-01T00:00:00.000Z',changedAt='2027-11-30T12:00:00.000Z';
const input={trip:spec.slug,registry:[registry.headers,workbook.registryRow(spec,'synthetic-workbook-private-id',retrievedAt)],sharedProfiles,sheets:workbook.prepare(spec,sharedProfiles).sheets,retrievedAt};
const endpoint='https://script.google.com/macros/s/abcdefghijklmnopqrstuvwxyz/exec';
const options={endpoint,allowed:[spec.slug],changedAt};
const before=JSON.stringify(input),compiled=draft.compile(input,options),reply=draft.response(compiled);
assert.equal(JSON.stringify(input),before,'Compilation must not mutate source');
assert.deepEqual(Object.keys(compiled.data).sort(),['days','images','schedules','sections']);
assert.equal(reply.v,1);assert.equal(reply.contract,1);assert.equal(reply.ok,true);assert.equal(reply.trip,spec.slug);
assert.equal(reply.changedAt,changedAt);assert.equal(reply.checkedAt,retrievedAt);assert.equal(reply.revision,digest(reply.data));
assert.deepEqual(reply.data.days.map(day=>day.date),['2028-01-02','2028-01-03','2028-01-04']);
assert.equal(reply.data.days[0].label,'Sun 2 Jan');
assert.ok(reply.data.days.every(day=>day.stops.length===0));
assert.deepEqual(reply.data.sections.bookings,{flights:[]});
assert.deepEqual(reply.data.sections.overview.participants,[{id:'avery',name:['Avery','艾维'],image:'portrait-avery'},{id:'blair',name:['Blair','布莱尔']}]);
assert.equal(reply.data.images['portrait-avery'].path,'https://example.org/avery.png');
assert.equal(reply.data.sections.overview.flightPortraits,'required');assert.equal(reply.data.sections.overview.dataFeed.endpoint,endpoint);
assert.doesNotMatch(JSON.stringify(reply),/synthetic-workbook-private-id|sharedProfiles|Profile media|Source layout|scheduleEditor|lunchVoting|dinnerVoting/);
assert.deepEqual(draft.catalog(input.registry,{allowed:[spec.slug],now:retrievedAt}),[compiled.entry]);
assert.deepEqual(draft.catalogEntries(input.registry,[spec.slug],{now:retrievedAt}),[compiled.entry]);
assert.deepEqual(draft.catalog(input.registry),[]);
assert.deepEqual(draft.response(compiled,compiled.revision),{v:1,ok:true,contract:1,trip:spec.slug,revision:compiled.revision,checkedAt:retrievedAt,changedAt,unchanged:true});
assert.ok(!Object.hasOwn(draft.response(compiled,compiled.revision),'data'));
const changed=structuredClone(input);changed.retrievedAt='2027-12-02T00:00:00.000Z';
changed.registry.push(workbook.registryRow({...spec,slug:'other-draft',code:'OTH1',name:'Unrelated',participants:['blair']},'other-private-workbook',retrievedAt));
changed.sharedProfiles.Users.push(['casey','Casey','凯西','']);
assert.equal(draft.compile(changed,options).revision,compiled.revision,'Unrelated Registry changes and read times do not change content identity');
assert.equal(privateDraft.compile(input).report.privatePreviewOnly,true,'Private preview defaults remain unchanged');
assert.ok(!privateDraft.compile(input).data.trips[spec.slug].sections.overview.dataFeed);
const bad=mutate=>{const copy=structuredClone(input);mutate(copy);return copy;};
for(const allowed of [null,{},['demo'],['bad/path'],[spec.slug,spec.slug],Array(5001).fill('draft')])assert.throws(()=>draft.allowlist(allowed));
assert.throws(()=>draft.compile(input,{endpoint}),/not explicitly enabled/);
assert.throws(()=>draft.compile(input,{...options,allowed:['unknown']}),/dated registered draft/);
assert.throws(()=>draft.compile(bad(c=>c.registry[1][13]='trip'),options),/dated registered draft/);
assert.throws(()=>draft.compile(bad(c=>{const rows=c.sheets.Flights,end=rows.findIndex(row=>row[0]==='End section'&&row[1]==='Flights');rows.splice(end,0,['would-be-lost-booking']);}),options),/full reader: Flights/);
assert.throws(()=>draft.compile(bad(c=>delete c.sheets.Media),options),/worksheets/);
assert.throws(()=>draft.compile(bad(c=>c.sharedProfiles.Users[1].push('private')),options),/Invalid Users row/);
assert.throws(()=>draft.compile(input,{...options,changedAt:'2028-01-01T00:00:00.000Z'}),/after its read/);
assert.throws(()=>draft.compile(input,{...options,changedAt:'invalid'}),/timestamp/);
const authenticatedEndpoint=new URL(endpoint);authenticatedEndpoint.username='example';
for(const url of ['https://example.org/exec',endpoint+'?secret=private',endpoint+'#private',endpoint.replace('https:','http:'),authenticatedEndpoint.href])assert.throws(()=>draft.compile(input,{...options,endpoint:url}));
assert.throws(()=>draft.response(compiled,'not-a-revision'),/revision/);
assert.throws(()=>draft.response({...compiled,revision:'0'.repeat(64)}),/digest mismatch/);
assert.throws(()=>draft.response({...compiled,extra:'private'}),/compiled public draft/);
console.log('Public blank draft: explicit opt-in, complete blank-source validation, exact Registry/profile projection, standard release gates, stable digest and conditional read-only response passed.');
// Optional D1 authority leaves the physical draft and its creator roster intact.
const packetFor=(source=input)=>{
 const row=source.registry[1],keys=['code','name','nameZh','start','end','status','websiteState','spreadsheet','filename','key','flag','timezone','month','recordType'];
 return {v:1,ok:true,mode:'active',revision:3,trip:source.trip,record:Object.fromEntries(keys.map((key,i)=>[key,row[i]])),participants:[profiles.headers.Participants,['avery',1,'planned'],['blair',2,'planned']],sharedProfiles:structuredClone(source.sharedProfiles)};
};
const canonical=p=>({ ...input,registry:[input.registry[0].slice(0,14),[p.record.code,p.record.name,p.record.nameZh,p.record.start,p.record.end,p.record.status,p.record.websiteState,p.record.spreadsheet,p.record.filename,p.record.key,p.record.flag,p.record.timezone,p.record.month,p.record.recordType]],sharedProfiles:p.sharedProfiles});
const initialPacket=packetFor(),initialInput=canonical(initialPacket),archive=JSON.stringify(input.sheets);
assert.deepEqual(draft.compile(initialInput,{...options,registryAuthority:initialPacket}),compiled,'Initial D1 blank draft projection is identical');
for(const [members,users]of [
 [[['avery',2,'attended'],['blair',7,'unconfirmed']],[sharedProfiles.Users[1],sharedProfiles.Users[2]]],
 [[['blair',1,'planned']],[sharedProfiles.Users[2]]],
 [[['casey',2,'planned'],['avery',7,'unconfirmed']],[['casey','Casey','凯西',''],['avery','Renamed Avery','新名字','portrait-avery']]]
]){
 const p=packetFor();p.participants=[profiles.headers.Participants,...members];p.sharedProfiles.Users=[profiles.headers.Users,...users];
 if(!users.some(u=>u[3]))p.sharedProfiles['Profile media']=[profiles.headers['Profile media']];
 const source=canonical(p),before=JSON.stringify(source),out=draft.compile(source,{...options,registryAuthority:p});
 assert.deepEqual(out.data.sections.overview.participants.map(person=>person.id),members.map(m=>m[0]));assert.deepEqual(out.data.sections.overview.participants.map(person=>person.name),users.map(u=>u.slice(1,3)));
 assert.equal(JSON.stringify(source),before);assert.equal(JSON.stringify(input.sheets),archive);
 assert.doesNotMatch(JSON.stringify(draft.response(out)),/synthetic-workbook-private-id|sharedProfiles|registryAuthority|Participation/);
}
for(const mutate of [p=>p.record.recordType='trip',p=>p.route={},p=>p.mode='paused',p=>p.revision=-1,p=>p.participants[1][2]='guessed',p=>p.participants.reverse(),p=>p.sharedProfiles.Users.push(['outsider','Other','其他','']),p=>p.sharedProfiles.Users[1].push('private')]){
 const p=packetFor();mutate(p);assert.throws(()=>draft.compile(canonical(p),{...options,registryAuthority:p}));
}
for(const mutate of [s=>s.sheets.Start[3][1]='blair',s=>{const rows=s.sheets.Trip,start=rows.findIndex(r=>r[0]==='Section'&&r[1]==='Participants');rows[start+2][0]='outsider';},s=>s.sharedProfiles={Users:[profiles.headers.Users], 'Profile media':[profiles.headers['Profile media']]}]){
 const p=packetFor(),source=structuredClone(canonical(p));mutate(source);assert.throws(()=>draft.compile(source,{...options,registryAuthority:p}));
}
console.log('D1 blank draft: strict separate authority, same initial projection, membership/name/order changes, physical creator archive and privacy preserved.');
