const assert=require('node:assert/strict');
const client=require('../scripts/registry-source-client.cjs'),importer=require('../scripts/import-website-data.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),entity=require('../scripts/entity-sheet-source.cjs'),profiles=require('../scripts/registry-users.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const rows=require('./fixtures/site.cjs').tripRows(0),families=reader.defaultFamilies();
const overviewRow=rows.find(row=>row[11]==='overview');overviewRow[12]=JSON.stringify({...JSON.parse(overviewRow[12]),participants:[{id:'owner',name:['Old name','旧名']},{id:'guest',name:['Old guest','旧访客']}]});
const prepared=reader.prepare(rows,'example',Object.fromEntries(['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'].map(name=>[name,families[name].prepare(rows,'example')])));
prepared.manifest.finance.sourceTab='Finance export';prepared.manifest.finance.sourceCell='B2';
const registryId='10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M',workbook='synthetic-trip-workbook-123456',secret='a'.repeat(64),revision=7;
const record={code:'EX',name:'Example',nameZh:'示例',start:'2099-01-01',end:'2099-01-03',spreadsheet:workbook,filename:'',key:'example',flag:'',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'};
const archive={...record,code:'OLD',name:'Old trip',nameZh:'往年行程',start:'',end:'',spreadsheet:'',filename:'old.html',key:'old',timezone:'',month:'2020-01',recordType:'archive',status:'Past',websiteState:'Planner only'};
const omitBook=({spreadsheet,...rest})=>rest;
const catalog={v:1,ok:true,mode:'active',revision,trips:[omitBook(record),omitBook(archive)]};
const packet={v:1,ok:true,mode:'active',revision,trip:'example',record,route:{sourceFormat:entity.format,workbook,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(prepared.manifest),finance:{sheet:'Finance export',cell:'B2'}},participants:[profiles.headers.Participants,['owner',1,'planned'],['guest',2,'unconfirmed']],sharedProfiles:{Users:[profiles.headers.Users,['owner','Owner','主人',''],['guest','Guest','访客','']],'Profile media':[profiles.headers['Profile media']]}};
const snapshot={v:1,authority:'d1',registryId,revision,catalog,packets:{example:packet}};
let calls=[],race=false,failed=false;
async function fetchImpl(raw,request){
 const url=new URL(raw);calls.push(url.href);assert.equal(request.method??'GET','GET');
 if(url.origin==='https://go.emilie-travel.workers.dev'){
  assert.equal(request.redirect,'error');
  assert.equal(request.headers.Authorization,'Bearer '+secret);assert.ok(!url.search);assert.equal(request.credentials,'omit');
  if(failed)return new Response('private token body must not be surfaced',{status:503});
  let value=structuredClone(url.pathname.endsWith('/catalog')?catalog:packet);
  if(race&&calls.filter(call=>call.endsWith('/catalog')).length>1)value.revision++;
  return Response.json(value);
 }
 assert.equal(url.origin,'https://sheets.googleapis.com');assert.equal(request.headers.Authorization,'Bearer google-synthetic');assert.ok(!url.href.includes(registryId),'Active D1 consumers never read Registry Sheets');
 const value=range=>{
  const name=range.match(/^'([^']+)'(?:!|$)/)[1];assert.ok(!['Trips','Users','Profile media','Service routes','Website Data'].includes(name),'No retired authority fallback');
  if(name==='Source layout')return reader.manifestTable(prepared.manifest);if(name==='Finance export')return [[JSON.stringify({currency:'SGD',byCategory:{}})]];
  assert.ok(prepared.tables[name]);return prepared.tables[name];
 };
 const ranges=url.searchParams.getAll('ranges');return {ok:true,json:async()=>ranges.length?{valueRanges:ranges.map(range=>({values:value(range)}))}:{values:value(decodeURIComponent(url.pathname.split('/values/')[1]))}};
}
async function main(){
 const projection=client.project(snapshot);assert.equal(projection.registry[1][0],'example');assert.equal(projection.pastTrips[1][0],'old');assert.equal(packet.participants[2][2],'unconfirmed');
 assert.throws(()=>client.createRegistrySourceClient({token:'bad'}));
 for(const mutate of [s=>s.packets.example.revision++,s=>s.catalog.trips.push(s.catalog.trips[0]),s=>s.packets.example.record.name='Different',s=>s.packets.example.route.workbook='different',s=>s.packets.example.participants.push(['owner',3,'attended']),s=>s.packets.example.sharedProfiles.Users[1][1]='',s=>delete s.packets.example]){
  const bad=structuredClone(snapshot);mutate(bad);assert.throws(()=>client.project(bad));
 }
 const options={sourceMode:'d1',token:'google-synthetic',registrySourceToken:secret,fetchImpl};
 const live=await importer.loadSheets(options);assert.deepEqual(live.example.tables.Participants,prepared.tables.Participants);assert.deepEqual(live.example.registryAuthority,packet);assert.deepEqual(live.example.sharedProfiles,packet.sharedProfiles);assert.deepEqual(live.registry,projection.registry);assert.deepEqual(live.pastTrips,projection.pastTrips);
 const ordinary=reader.compile(live.example.manifest,live.example.tables,{sharedProfiles:live.example.sharedProfiles,linkedFinance:live.example.linkedFinance});assert.deepEqual(entity.compile(live.example).public,ordinary.public,'Initial same-roster authority cutover preserves the public projection');
 for(const [members,users]of [
  [[['owner',1,'planned'],['guest',2,'unconfirmed'],['new-member',3,'unconfirmed']],[['owner','Renamed','新名',''],['guest','Guest','访客',''],['new-member','New member','新成员','']]],
  [[['guest',1,'unconfirmed']],[['guest','Guest','访客','']]],
  [[['guest',1,'unconfirmed'],['owner',2,'attended']],[['guest','Guest','访客',''],['owner','Renamed','新名','']]]
 ]){
  const candidate=structuredClone(live.example),archive=structuredClone(candidate.tables),manifest=structuredClone(candidate.manifest);candidate.registryAuthority.participants=[profiles.headers.Participants,...members];candidate.registryAuthority.sharedProfiles.Users=[profiles.headers.Users,...users];candidate.sharedProfiles=structuredClone(candidate.registryAuthority.sharedProfiles);
  const output=entity.compile(candidate);assert.deepEqual(output.public.trips.example.sections.overview.participants.map(p=>[p.id,p.name]),users.map(u=>[u[0],u.slice(1,3)]));assert.deepEqual(candidate.tables,archive,'Physical Participants/media/source tables remain unchanged');assert.deepEqual(candidate.manifest,manifest,'Membership projection never edits the reviewed source layout');
 }
 for(const mutate of [p=>p.tables.Participants[1][0]='unreviewed',p=>p.tables.Participants[1][1]=0,p=>p.tables.Participants[1][2]='inferred',p=>p.tables.Participants.push(structuredClone(p.tables.Participants[1]))]){const bad=structuredClone(live.example);mutate(bad);assert.throws(()=>entity.compile(bad),'D1 projection cannot waive the physical archive checks');}
 assert.equal(importer.sourceDigest(live),importer.sourceDigest(structuredClone(live)));assert.ok(!JSON.stringify(live).includes(secret));
 const oldRoster=structuredClone(live);oldRoster.example.tables.Participants[1][2]='attended';assert.notEqual(importer.sourceDigest(oldRoster),importer.sourceDigest(live),'Physical audit rows remain digest-bound independently');
 const staleAuthority=structuredClone(live);staleAuthority.example.registryAuthority.revision--;assert.throws(()=>importer.sourceDigest(staleAuthority),/differs from D1/);
 const oldProfile=structuredClone(live);oldProfile.example.sharedProfiles.Users[1][1]='Stale';assert.throws(()=>importer.sourceDigest(oldProfile),/differ from D1/);
 const wrongRegistry=structuredClone(live);wrongRegistry.sourceRouting.registryId='different-registry-synthetic';assert.throws(()=>importer.sourceDigest(wrongRegistry),/Registry identity/);
 calls=[];race=true;await assert.rejects(importer.loadSheets(options),/D1 Registry changed/);race=false;
 calls=[];failed=true;await assert.rejects(importer.loadSheets(options),error=>error.message==='D1 Registry source unavailable');assert.equal(calls.length,1,'Failure never reads archived authority');
 console.log('D1 Registry source: validated private transport, exact roster/archive preservation, live Sheet itinerary, coherent revisions, separate credentials and no Sheet fallback passed. No activation.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
