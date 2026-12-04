// Pure activation plan. It never writes Sheets, deploys or manufactures votes.
// Caller must independently bind fresh physical/source reads to the real trip,
// perform the guarded insert atomically, reread and verify the deployed feed.
const assert=require('node:assert/strict'),{isDeepStrictEqual:same}=require('node:util');
const reader=require('./workbook-normalized-reader.cjs'),compact=require('./workbook-compact.cjs'),{digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const normalize=table=>table.map(row=>row.map(cell=>String(cell??'')));
const blank=value=>value===undefined||value===null||value==='';
function prepare(envelope,physical,endpoint,{meals=['lunch','dinner']}={}){
 assert.match(endpoint??'',/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Invalid deployed Food endpoint');assert.ok(Array.isArray(meals)&&meals.length&&new Set(meals).size===meals.length&&meals.every(meal=>['lunch','dinner'].includes(meal)),'Invalid activation meal scope');
 const manifest=reader.readManifest(envelope.manifestTable);assert.equal(envelope.manifestDigest,digest(manifest),'Changed activation manifest');assert.equal(manifest.trip,envelope.trip,'Wrong activation trip');assert.ok(manifest.physical,'Food activation requires compact source');
 const groups=compact.groupsFor(manifest.physical,['Services']);assert.equal(groups.length,1,'Ambiguous physical Services owner');const sheet=groups[0];assert.ok(physical&&same(Object.keys(physical),[sheet]),'Unexpected activation physical worksheets');
 const services=compact.split(manifest,physical,['Services']).Services;assert.ok(same(normalize(services),normalize(envelope.tabs.Services)),'Physical Services source changed');
 const compiled=reader.compile(manifest,envelope.tabs,{sharedProfiles:envelope.sharedProfiles,linkedFinance:envelope.linkedFinance}),candidate=structuredClone(envelope),added=[];
 for(const meal of meals){const kind=meal+'Voting',existing=services.slice(1).find(row=>row[3]===kind);if(existing){assert.equal(existing[4],endpoint,'Existing Food endpoint conflicts; do not overwrite');continue;}const row=['service-'+meal+'-voting','overview','1',kind,endpoint];candidate.tabs.Services.push(row);added.push(row);}
 const after=reader.compile(manifest,candidate.tabs,{sharedProfiles:candidate.sharedProfiles,linkedFinance:candidate.linkedFinance});const expected=structuredClone(compiled.source);for(const meal of meals)expected.sections.overview[meal+'Voting']={endpoint};assert.equal(digest(after.source),digest(expected),'Food activation changed unrelated source');enforcePreservation(compareItineraries({trips:{[envelope.trip]:compiled.source}},{trips:{[envelope.trip]:after.source}}));
 const grid=physical[sheet],ends=grid.map((row,index)=>row[0]==='End section'&&row[1]==='Services'&&row.slice(2).every(blank)?index:-1).filter(index=>index>=0);assert.equal(ends.length,1,'Missing unique Services end marker');const index=ends[0],nextGrid=structuredClone(grid);nextGrid.splice(index,0,...structuredClone(added));
 assert.deepEqual(normalize(compact.split(manifest,{[sheet]:nextGrid},['Services']).Services),normalize(candidate.tabs.Services),'Proposed physical insert does not reconstruct exact Services');
 return {v:1,trip:envelope.trip,workbook:envelope.workbook,sheet,sourceRevisionBefore:digest(compiled.source),sourceRevisionAfter:digest(after.source),manifestDigest:envelope.manifestDigest,manifestChanged:false,readOnly:true,writesPerformed:false,insert:added.length?{beforeRow:index+1,count:added.length,range:sheet+'!A'+(index+1)+':E'+(index+added.length),values:added}:null,guard:{physicalDigest:digest(grid),servicesDigest:digest(services),endMarkerRow:index+1},candidate,candidatePhysical:{[sheet]:nextGrid},publicRevisionAfter:digest(after.public)};
}
module.exports={prepare};
