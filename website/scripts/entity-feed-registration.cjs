// Registry discovery and digest-bound configuration only; never creates trust
// by taking the current workbook as its own preservation baseline.
const assert=require('node:assert/strict');
const registry=require('./registry-trips.cjs'),reader=require('./workbook-normalized-reader.cjs');
const {digest}=require('./itinerary-diff.cjs');
const format='normalized-entity-tables-v1';
function trips(rows,now=Date.now()){
 return registry.read(registry.canonicalRows(rows),{now}).filter(record=>record.recordType==='trip'&&record.spreadsheet);
}
function plan({rows,trip,baseline,manifestTable,registryId,existing}){
 assert.match(registryId??'',/^[A-Za-z0-9_-]{20,100}$/,'Invalid shared Registry');
 const record=trips(rows).find(value=>value.key===trip);assert.ok(record,'Trip is not registered');
 assert.equal(baseline?.trip,trip,'Wrong baseline trip');assert.equal(baseline.source?.version,format,'Reviewed entity baseline required');
 assert.equal(digest(baseline.source),baseline.sourceRevision,'Baseline source digest mismatch');
 assert.ok(baseline.source.tripSource?.trips?.[trip],'Missing baseline full-source trip');
 assert.equal(baseline.source.workbook,record.spreadsheet,'Registry workbook differs from reviewed baseline');
 const manifest=reader.readManifest(manifestTable);assert.equal(manifest.trip,trip,'Wrong source-layout trip');
 assert.equal(digest(manifest),baseline.source.manifestDigest,'Source layout differs from reviewed baseline');
 assert.ok(manifest.physical,'New registrations require the compact trip template');
 const config={sourceFormat:format,workbook:record.spreadsheet,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:baseline.source.manifestDigest,finance:manifest.finance?{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}:null};
 if(existing?.finance?.provider==='prism'&&config.finance)config.finance.provider='prism';
 if(existing)assert.deepEqual(existing,config,'Existing connection changes require reviewed migration');
 return config;
}
module.exports={trips,plan};
