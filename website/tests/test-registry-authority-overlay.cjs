const assert=require('node:assert/strict');
const reader=require('../scripts/workbook-normalized-reader.cjs'),entity=require('../scripts/entity-sheet-source.cjs'),feed=require('../scripts/entity-table-feed.cjs'),registry=require('../scripts/registry-trips.cjs'),profiles=require('../scripts/registry-users.cjs'),transitions=require('../scripts/entity-schedule-transitions.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const read=value=>feed.read(value,{publicFlightDetails:true});
const clone=structuredClone,rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const row=rows.find(row=>row[11]==='overview');row[12]=JSON.stringify({...JSON.parse(row[12]),participants:[{id:'owner',name:['Archived owner','原主人']},{id:'guest',name:['Archived guest','原访客']}]});
const prepared=reader.prepare(rows,'example',Object.fromEntries(Object.keys(reader.readManifest(require('./fixtures/entity-schedule.cjs').fixture().e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')])));
prepared.manifest.physical=require('../scripts/workbook-compact.cjs').pack(prepared.tables).physical;
const workbook='synthetic-trip-workbook-123456',registryId='synthetic-registry-workbook-123456',pin=digest(prepared.manifest),now=Date.parse('2026-12-08T01:00:00Z');
const record={code:'EX',name:'Example',nameZh:'示例',start:'2099-01-01',end:'2099-01-03',spreadsheet:workbook,filename:'',key:'example',flag:'',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'};
const registryTrips=[registry.headers,[record.code,record.name,record.nameZh,record.start,record.end,record.status,record.websiteState,workbook,record.filename,record.key,record.flag,record.timezone,record.month,record.recordType]];
const route={sourceFormat:entity.format,workbook,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:pin,finance:{sheet:prepared.manifest.finance.sourceTab,cell:prepared.manifest.finance.sourceCell}};
const authority={v:1,ok:true,mode:'active',revision:9,trip:'example',record,route,participants:[profiles.headers.Participants,['guest',1,'unconfirmed'],['owner',2,'attended']],sharedProfiles:{Users:[profiles.headers.Users,['owner','Current owner','新主人',''],['guest','Current guest','新访客','']],'Profile media':[profiles.headers['Profile media']]}};
const finance=JSON.parse(rows.find(row=>row[11]==='finances')[12]);
const packet={sourceFormat:entity.format,manifest:prepared.manifest,tables:clone(prepared.tables),sharedProfiles:authority.sharedProfiles,linkedFinance:finance,registryAuthority:authority};
packet.tables.Participants=[profiles.headers.Participants,['owner',1,'planned'],['guest',2,'planned']];
const physical=clone(packet.tables),before=JSON.stringify(packet);
const compiled=entity.compile(packet);assert.equal(JSON.stringify(packet),before,'Compile never mutates physical tables or private authority');
assert.deepEqual(compiled.public.trips.example.sections.overview.participants.map(person=>[person.id,person.name]),[['guest',['Current guest','新访客']],['owner',['Current owner','新主人']]],'D1 names and order replace archived physical display values');
assert.deepEqual(packet.tables,physical);assert.notDeepEqual(packet.tables.Participants,authority.participants);
let cases=1;
for(const mutate of [p=>p.registryAuthority.trip='wrong',p=>p.registryAuthority.route.workbook='other-workbook-1234567890',p=>p.registryAuthority.route.manifestDigest='0'.repeat(64),p=>p.registryAuthority.record.name='',p=>p.registryAuthority.route.finance.cell=['B2'],p=>p.registryAuthority.participants[1][2]='invented',p=>p.registryAuthority.participants[1][0]='unknown-user',p=>p.registryAuthority.participants[2][0]='guest',p=>p.registryAuthority.participants[2][1]=1,p=>p.sharedProfiles=clone(p.sharedProfiles),p=>p.tables.Participants.pop(),p=>p.tables.Participants[2][0]='owner',p=>p.tables.Participants[1][1]=0,p=>p.tables.Participants[1][2]='invented',p=>p.tables.Participants.push([])]){
 const value=clone(packet);mutate(value);if(JSON.stringify(value)===before)value.sharedProfiles.Users[1][1]='Stale local profile';assert.throws(()=>entity.compile(value));cases++;
}
const envelope={v:2,sourceFormat:entity.format,trip:'example',workbook,retrievedAt:new Date(now).toISOString(),manifestDigest:pin,manifestTable:reader.manifestTable(prepared.manifest),tabs:packet.tables,registryTrips,sharedProfiles:authority.sharedProfiles,linkedFinance:finance,registryAuthority:authority,registryRoute:route};
const output=read(envelope);assert.deepEqual(output.source.tables,physical);assert.deepEqual(output.source.registryAuthority,authority);assert.deepEqual(output.source.registryRoute,route);assert.deepEqual(output.data,compiled.public.trips.example);assert.equal(JSON.stringify(packet),before);
const serialized=JSON.stringify(feed.response(feed.state(output), 'example'));for(const key of ['registryAuthority','registryRoute','sharedProfiles','Participants','revision":9'])assert.ok(!serialized.includes(key),'Private authority excluded from public response');
const changed=clone(envelope);changed.tabs.Participants[1][2]='attended';const audit=read(changed);assert.deepEqual(audit.data,output.data);assert.notEqual(audit.sourceRevision,output.sourceRevision,'Physical audit changes independently bind source digest');
const revised=clone(envelope);revised.registryAuthority.revision++;assert.notEqual(read(revised).sourceRevision,output.sourceRevision,'Authority revision binds source digest');
// Current D1 membership may change without rewriting the physical source archive.
// Keep only the remaining member's scoped profile in this authority response.
const removed=clone(envelope);removed.registryAuthority.revision++;
removed.registryAuthority.participants=removed.registryAuthority.participants.filter((row,i)=>i===0||row[0]==='guest');
removed.registryAuthority.sharedProfiles.Users=removed.registryAuthority.sharedProfiles.Users.filter((row,i)=>i===0||row[0]==='guest');
removed.sharedProfiles=removed.registryAuthority.sharedProfiles;
const removalBefore=clone(removed),removal=read(removed);
assert.deepEqual(removal.data.sections.overview.participants,[{id:'guest',name:['Current guest','新访客']}],'Current D1 roster removal changes the public participant projection');
assert.deepEqual(removal.source.tables,physical,'D1 removal preserves every physical source table, including the former member');
assert.deepEqual(removal.source.manifestTable,envelope.manifestTable,'D1 removal preserves the full reviewed physical manifest');
assert.equal(removal.source.manifestDigest,pin);assert.deepEqual(reader.readManifest(removal.source.manifestTable),prepared.manifest);
assert.deepEqual(removal.source.registryAuthority,removed.registryAuthority);assert.deepEqual(removed,removalBefore,'Removal projection never mutates its source envelope');
assert.notEqual(removal.sourceRevision,output.sourceRevision,'Changed D1 membership and revision bind the source digest');
assert.throws(()=>feed.prepare({...removed,retrievedAt:new Date(now-1).toISOString()},removed,feed.state(output),{now,publicFlightDetails:true}),/preserv|loss|remov|approval|migration/i,'A valid current roster projection does not bypass historical source-removal approval');

for(const mutate of [e=>delete e.registryRoute,e=>delete e.registryAuthority,e=>e.registryRoute.tablePrefix='Other ',e=>e.registryRoute.registry='other-registry-workbook-123456',e=>e.registryRoute.manifestSheet='Other layout',e=>e.registryRoute.manifestDigest='1'.repeat(64),e=>e.registryRoute.finance.cell='Z99',e=>e.registryTrips[1][1]='Different',e=>e.registryAuthority.record.status='Past',e=>e.workbook='other-workbook-1234567890']){
 const value=clone(envelope);value.registryRoute=clone(value.registryRoute);mutate(value);assert.throws(()=>read(value));cases++;
}
const scheduling={rootManifest:pin,records:[],actors:['a'.repeat(64)]},scheduled={...clone(envelope),scheduling};const scheduledOutput=read(scheduled),state=feed.state(scheduledOutput);assert.deepEqual(transitions.envelope(state,now),scheduled,'Trusted source reconstruction carries complete private authority and scheduling evidence');
const wrongSchedule=clone(scheduled);wrongSchedule.scheduling.rootManifest='2'.repeat(64);assert.throws(()=>read(wrongSchedule));
const tx=require('../scripts/entity-structural-transactions.cjs'),planner=require('../scripts/entity-structural-schedule.cjs'),options={now,publicFlightDetails:true},actor='a'.repeat(64),initial=feed.state(output);
const stop=planner.describe(envelope,options).plan[0];
const request={v:1,trip:'example',attempt:'synthetic-overlay-skip-001',before:output.sourceRevision,action:{kind:'apply',operations:[{id:stop.id,kind:'skip'}]}},change=tx.prepare(envelope,request,actor,[],options);
assert.notEqual(change.candidate.manifestDigest,pin);assert.deepEqual(change.candidate.registryRoute,route);assert.deepEqual(change.candidate.registryAuthority,authority);
const first={...change.candidate,retrievedAt:new Date(now-1000).toISOString()},second={...change.candidate,retrievedAt:new Date(now).toISOString()};
assert.throws(()=>feed.prepare(first,second,initial,options),/layout change requires reviewed migration/,'Routine refresh cannot self-authorize a changed current manifest');
assert.equal(transitions.accept(first,second,initial,[{...change.record,state:'committed'}],[actor],options).sourceRevision,read(second).sourceRevision,'Independently replayed structural journal accepts current pin with immutable Registry root metadata');
// The ordinary feed may evaluate a proposed layout, while direct physical
// intake still requires the original Registry root or accepted history.
const proposedPacket={sourceFormat:entity.format,manifest:reader.readManifest(change.candidate.manifestTable),tables:change.candidate.tabs,sharedProfiles:change.candidate.sharedProfiles,linkedFinance:change.candidate.linkedFinance,registryAuthority:change.candidate.registryAuthority};
assert.throws(()=>entity.compile(proposedPacket),/D1 Registry reviewed source root differs/,'Proposed feed reads never weaken the physical intake root pin');
{
 const state={source:clone(envelope),history:[],commits:0,guards:0};
 const storage={guard(){state.guards++;},read:()=>clone(state.source),history:()=>clone(state.history),prepare(record){state.history.push(clone(record));},abort(record){state.history.find(r=>r.id===record.id).state='aborted';},commit(record,candidate,planning){assert.deepEqual(planner.verify(state.source,planning,candidate,options).transition,record.transition);state.source=clone(candidate);state.history.find(r=>r.id===record.id).state='committed';state.commits++;}};
 const ack=tx.run(storage,request,actor,options);assert.equal(ack.status,'committed');assert.equal(state.commits,1);assert.deepEqual(tx.run(storage,request,actor,options),ack);assert.equal(state.commits,1,'Exact Registry-overlay retry does not commit twice');
 assert.equal(planner.describe(state.source,options).plan.find(item=>item.id===stop.id).skipped,true);
 assert.deepEqual(state.source.registryAuthority,authority);assert.deepEqual(state.source.registryRoute,route);
 const undo={v:1,trip:'example',attempt:'synthetic-overlay-undo-001',before:read(state.source).sourceRevision,action:{kind:'undo',transaction:request.attempt}};
 assert.equal(tx.run(storage,undo,actor,options).status,'committed');assert.equal(state.commits,2);assert.deepEqual(planner.describe(state.source,options).plan.find(item=>item.id===stop.id),stop,'Registry-overlay Undo restores the exact scheduled stop');
 assert.deepEqual(state.source.registryAuthority,authority);assert.deepEqual(state.source.registryRoute,route);for(const table of ['Participants','Media'])assert.deepEqual(state.source.tabs[table],envelope.tabs[table],'Undo preserves protected physical '+table);
 const a={...state.source,retrievedAt:new Date(now-1000).toISOString()},b={...state.source,retrievedAt:new Date(now).toISOString()};
 assert.equal(transitions.accept(a,b,initial,state.history,[actor],options).sourceRevision,read(b).sourceRevision,'Independent history replay accepts complete Registry-overlay commit and Undo');
 assert(state.guards>=4,'Prepare/commit and retry retain coordinator guards');
}
const legacy=clone(envelope);delete legacy.registryAuthority;delete legacy.registryRoute;assert.doesNotThrow(()=>read(legacy),'Existing v2 physical Registry path remains supported');
console.log(`Registry authority overlay passed: physical audit retention through D1 member removal, authoritative display, full route and root binding, strict malformed/stale evidence rejection, source digest and trusted reconstruction, private/public isolation and old v2 compatibility. No writes or activation.`);
