// First, explicitly incomplete, entity-table migration stage. No Google calls,
// source-version switch, invented data, or claim of full normalized compilation.
const assert=require('node:assert/strict');
const {importTrip}=require('./import-website-data.cjs');
const {digest}=require('./itinerary-diff.cjs');
const {layouts}=require('./trip-workbook-demo.cjs');
const {headers:profiles}=require('./registry-users.cjs');
const version='trip-core-stage-1';
function stage(rows,trip,shared){
  const original=digest(rows),source=importTrip(rows,trip);
  require('./privacy-check.cjs').checkPrivacy(require('./export-policy.cjs').projectExport({trips:{[trip]:source}}),{includePublicFlightDetails:true});
  const users=new Map(shared.Users.slice(1).map(r=>[r[0],r]));
  const sharedMedia=new Map(shared['Profile media'].slice(1).map(r=>[r[0],r]));
  assert.deepEqual(shared.Users[0],profiles.Users);assert.deepEqual(shared['Profile media'][0],profiles['Profile media']);
  assert.equal(users.size,shared.Users.length-1,'Duplicate Registry user');
  assert.equal(sharedMedia.size,shared['Profile media'].length-1,'Duplicate Registry portrait');
  const members=source.sections.overview?.participants??[],profileAssets=new Set();
  assert.ok(members.length,'Missing prepared participant roster');
  const participants=[profiles.Participants.slice()];
  for(const [i,p]of members.entries()){
    const u=users.get(p.id);assert.ok(u,'Unknown Registry participant');
    assert.deepEqual(p.name,u.slice(1,3),'Registry/source display name mismatch');
    assert.equal(p.image,u[3],'Registry/source portrait reference mismatch');
    const image=source.images[p.image],asset=sharedMedia.get(p.image);
    assert.ok(image&&asset,'Missing shared portrait');
    assert.deepEqual(image.alt,asset.slice(2,4),'Registry/source portrait alt text differs');
    // An immutable GitHub URL and a site-relative path need independent asset
    // identity evidence. Retain the old media row until that alias is proven.
    if(digest([image.path,...image.alt,image.credit??'',image.source??''])===digest(asset.slice(1,6)))profileAssets.add(p.image);
    // The source roster proves membership, not attendance. Do not infer attendance.
    participants.push([p.id,String(i+1),'unconfirmed']);
  }
  const days=[layouts.Days.fields.map(([label])=>label)],gaps=[['Trip','Source cell','Record','Missing mapping or field','Owner']];
  for(const day of source.days){
    const route=source.sections.route?.[day.date]??source.sections.arrival?.[day.date];
    days.push([day.date,day.title,day.titleZh,day.summary,day.summaryZh,'',route?.illustration??'','day-'+day.date]);
    const r=rows.findIndex(row=>row[0]===day.date);
    gaps.push([trip,'Website Data!C'+(r+1),day.date,'City label needs an explicit canonical Place ID; no city/POI identity guessed.','Codex mapping']);
  }
  const media=[layouts.Media.fields.map(([label])=>label)];
  for(const [id,image]of Object.entries(source.images))if(!profileAssets.has(id))media.push([id,image.path,...image.alt,image.credit??'',image.source??'']);
  const financeRow=rows.findIndex(r=>r[11]==='finances');
  gaps.push([trip,financeRow>=0?'Website Data!M'+(financeRow+1):'Website Data', 'finances','Retain the original query and evaluated finance binding; never copy actual expenditure into an editable total.','Codex mapping']);
  for(const [r,row]of rows.entries())if(r&&row[11]){
    const name=String(row[11]);
    if(/^(arrival|route) /.test(name))gaps.push([trip,'Website Data!M'+(r+1),name,'Preserve base/card/split bindings, full journeys, guides, artwork, maps and original display clocks. Structured timing and real scheduling evidence are not complete.','Codex mapping; prepared evidence from Normal Chat']);
    if(name==='bookings')gaps.push([trip,'Website Data!M'+(r+1),name,'Preserve every flight/passenger/private field. Structured from/to Place IDs and ISO instants are absent; retain display clocks without inventing offsets.','Codex mapping; prepared evidence from Normal Chat']);
    if(name==='stays')gaps.push([trip,'Website Data!M'+(r+1),name,'Preserve hotel identities, addresses, amenities and all cost objects. Structured check-in/out clocks are absent; keep them unknown.','Codex mapping; prepared evidence from Normal Chat']);
    if(name.startsWith('quiz ')||name==='overview')gaps.push([trip,'Website Data!M'+(r+1),name,'Preserve every quiz bank/question, theme, source and reading reference; shared profiles must join Registry rather than another editable roster.','Codex mapping']);
  }
  const tabs={'Migration Days':days,'Migration Media':media,'Migration Participants':participants,'Migration gaps':gaps};
  const status=[['Item','Value'],['Purpose','First real-trip entity-table stage; incomplete and not an active website source.'],['Trip',trip],['Source digest',original],['Source of truth','Website Data remains the active trip source.'],['Do not edit staged copies','These tabs are migration candidates, not a second independently maintained database.'],['Shared profiles','Registry Users and Profile media remain authoritative.'],['Participation','Unconfirmed is deliberate: no attendance inferred from a roster or date.'],['Missing mappings','See Migration gaps. Blank City IDs are not fabricated place identities.'],['Finance','Original Finance Summary query and formulas remain untouched.'],['Scheduling','No real scheduling activation or dummy constraints transferred.'],['Rendering','This partial stage is not accepted by the complete normalized compiler.'],['Next gate','Complete field mappings, full source/public parity and coordinated reader/writer cutover before activation.']];
  tabs['Migration status']=status;
  for(const table of Object.values(tabs))for(const row of table)assert.ok(row.every(v=>typeof v==='string'&&!v.startsWith('=')),'Unexpected value/formula in staged content');
  assert.equal(digest(rows),original,'Staging mutated original source');
  return {version,trip,sourceDigest:original,sharedDigest:digest(shared),tabs,
    counts:{days:days.length-1,tripMedia:media.length-1,registryProfiles:participants.length-1,retainedSourceStops:source.days.reduce((n,d)=>n+d.stops.length,0)},
    complete:false,cutoverReady:false};
}
function verify(packet,rows,trip,shared){assert.equal(digest(packet),digest(stage(rows,trip,shared)),'Source, shared profiles or migration stage changed');return packet;}
module.exports={version,stage,verify};
