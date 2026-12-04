const assert=require('node:assert/strict');
const {tripRows}=require('./fixtures/site.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs'),entity=require('../scripts/entity-sheet-source.cjs'),importer=require('../scripts/import-website-data.cjs'),{digest}=require('../scripts/itinerary-diff.cjs');
const rows=tripRows(0),families=reader.defaultFamilies(),stages=Object.fromEntries(['plan','flights','stays','reading','journeys','guides','cards','context','bookingRecords'].map(name=>[name,families[name].prepare(rows,'example')])),prepared=reader.prepare(rows,'example',stages);
prepared.manifest.finance.sourceTab='Finance export';prepared.manifest.finance.sourceCell='B2';
const workbook='synthetic-trip-workbook-123456',registry='10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M',finance=JSON.parse(rows.find(r=>r[11]==='finances')[12]),manifestTable=reader.manifestTable(prepared.manifest);
const sharedProfiles={Users:[require('../scripts/registry-users.cjs').headers.Users],'Profile media':[require('../scripts/registry-users.cjs').headers['Profile media']]};
const route={sourceFormat:entity.format,workbook,registry,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(prepared.manifest),finance:{sheet:'Finance export',cell:'B2'}};
const registryRows=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Time zone','Spreadsheet ID'],['example','EX','Example','示例','🇯🇵','Asia/Tokyo',workbook]],pastTrips=[['Slug','Trip code','Name (EN)','Name (中文)','Flag','Month','Planner filename']];
const sources={example:route};let requests=[],broken=false;
const values=range=>{
 requests.push(range);assert.ok(!range.includes('Website Data'),'Retired source must never be read, including on failure');
 const name=range.match(/^'([^']+)'(?:!|$)/)[1];if(name==='Trip Registry')return registryRows;if(name==='Past Trips')return pastTrips;if(name==='Source layout')return manifestTable;if(name==='Finance export')return [[JSON.stringify(finance)]];if(sharedProfiles[name])return sharedProfiles[name];if(broken&&name==='Plan')return [];
 assert.ok(prepared.tables[name],'Only declared short-name tables may be read');return prepared.tables[name];
};
async function fetchImpl(url,request){assert.equal(request.headers.Authorization,'Bearer synthetic-token');const ranges=url.searchParams.getAll('ranges');if(ranges.length){assert.equal(url.searchParams.get('valueRenderOption'),'FORMATTED_VALUE');return {ok:true,json:async()=>({valueRanges:ranges.map(range=>({values:values(range)}))})};}const range=decodeURIComponent(url.pathname.split('/values/')[1]);return {ok:true,json:async()=>({values:values(range)})};}
async function main(){
 assert.deepEqual(entity.config(route,workbook,registry),route);assert.throws(()=>entity.config({...route,workbook:'different'},workbook,registry),/Registry/);assert.throws(()=>entity.config({...route,unexpected:true},workbook,registry));
 const live=await importer.loadSheets({token:'synthetic-token',fetchImpl,sources});assert.equal(live.example.sourceFormat,entity.format);assert.equal(importer.sourceDigest(live),importer.sourceDigest(structuredClone(live)));assert.deepEqual(importer.importTrip(live.example,'example'),importer.importTrip(rows,'example'));assert.ok(requests.includes("'Journeys'!A:L")||requests.some(r=>r.startsWith("'Journeys'!")));
 assert.deepEqual(live.example.linkedFinance,finance);const edited=structuredClone(live);edited.example.tables.Days[1][4]='Updated only in the entity Sheet';assert.equal(importer.importTrip(edited.example,'example').days[0].summary,'Updated only in the entity Sheet');assert.notEqual(importer.sourceDigest(edited),importer.sourceDigest(live),'Live entity edits invalidate snapshot digests');
 broken=true;requests=[];await assert.rejects(importer.loadSheets({token:'synthetic-token',fetchImpl,sources}),/Missing entity source table/);assert.ok(!requests.some(r=>r.includes('Website Data')));
 const retiredRegistry=structuredClone(registryRows);retiredRegistry[1][0]='japan';retiredRegistry[1][6]=require('../scripts/sheet-source-routing.json').japan.workbook;assert.throws(()=>importer.sourceDigest({registry:retiredRegistry,pastTrips,japan:rows}),/retired trip source/,'Connector snapshots cannot silently restore a retired content route');
 broken=false;await assert.rejects(importer.loadSheets({token:'synthetic-token',fetchImpl,sources:{example:{...route,manifestDigest:'0'.repeat(64)}}}),/reviewed routing/);
 const combined=require('../scripts/registry-trips.cjs'),serviceRoutes=require('../scripts/registry-service-routes.cjs'),islandBook='synthetic-island-workbook-123456';
 const canonicalTrips=[combined.headers,...[['example',workbook],['island7',islandBook]].map(([slug,book])=>[slug.toUpperCase(),slug,'示例','2099-01-01','2099-01-03','Upcoming','Sheet linked',book,'',slug,'','Asia/Singapore','','trip'])];
 const islandStages=Object.fromEntries(Object.keys(stages).map(name=>[name,families[name].prepare(rows,'island7')])),island=reader.prepare(rows,'island7',islandStages);island.manifest.finance.sourceTab='Finance export';island.manifest.finance.sourceCell='B2';
 const routeRows=[serviceRoutes.headers,...[['example',prepared],['island7',island]].map(([slug,p])=>[slug,entity.format,'Source layout','',digest(p.manifest),'Finance export','B2','Enabled','Enabled','Enabled','Reviewed'])];
 let metadataReads=0,metadataRace=false;
 async function registryFetch(url,request){
  assert.equal(request.headers.Authorization,'Bearer synthetic-token');const book=url.pathname.split('/spreadsheets/')[1].split('/')[0],ranges=url.searchParams.getAll('ranges');
  const result=range=>{requests.push(range);assert.ok(!/Trip Registry|Past Trips|Website Data/.test(range),'Registry mode never reads retired trip/list tabs');const name=range.match(/^'([^']+)'(?:!|$)/)[1];if(name==='Trips')return canonicalTrips;if(name==='Service routes'){metadataReads++;const result=structuredClone(routeRows);if(metadataRace&&metadataReads>1)result[1][4]='b'.repeat(64);return result;}if(sharedProfiles[name])return sharedProfiles[name];const p=book===islandBook?island:prepared;if(name==='Source layout')return reader.manifestTable(p.manifest);if(name==='Finance export')return [[JSON.stringify(finance)]];assert.ok(p.tables[name]);return p.tables[name];};
  return {ok:true,json:async()=>ranges.length?{valueRanges:ranges.map(range=>({values:result(range)}))}:{values:result(decodeURIComponent(url.pathname.split('/values/')[1]))}};
 }
 requests=[];const registryLive=await importer.loadSheets({token:'synthetic-token',fetchImpl:registryFetch,sourceMode:'registry'});
 assert.ok(registryLive.example&&registryLive.island7,'New Registry trips render without any per-trip route code');assert.equal(registryLive.island7.manifest.trip,'island7');assert.ok(registryLive.sourceRouting);assert.equal(importer.sourceDigest(registryLive),importer.sourceDigest(structuredClone(registryLive)));
 const wrongPin=structuredClone(registryLive);wrongPin.sourceRouting.rows[1][4]='0'.repeat(64);assert.throws(()=>importer.sourceDigest(wrongPin),/reviewed routing/);
 const legacyFallback=structuredClone(registryLive);legacyFallback.island7=rows;assert.throws(()=>importer.sourceDigest(legacyFallback),/retired trip source/);
 const paused=structuredClone(registryLive);paused.sourceRouting.rows[2][10]='Paused';assert.throws(()=>importer.sourceDigest(paused),/reviewed source route/);
 const wrongRegistry=structuredClone(registryLive);wrongRegistry.sourceRouting.tripRows[1][1]='Changed projection';assert.throws(()=>importer.sourceDigest(wrongRegistry),/projection differs/);
 metadataReads=0;metadataRace=true;await assert.rejects(importer.loadSheets({token:'synthetic-token',fetchImpl:registryFetch,sourceMode:'registry'}),/Registry routing changed/);
 console.log('Entity snapshot routing passed: short-name current tables, separately evaluated relocated finance, strict pinned layout, Sheet-only content changes, full-source hashing, and no retired-source fallback. No deployment.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
