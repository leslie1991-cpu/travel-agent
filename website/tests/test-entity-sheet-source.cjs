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
 console.log('Entity snapshot routing passed: short-name current tables, separately evaluated relocated finance, strict pinned layout, Sheet-only content changes, full-source hashing, and no retired-source fallback. No deployment.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
