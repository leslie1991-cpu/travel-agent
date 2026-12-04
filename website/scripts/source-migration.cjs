// Private staging/preflight only. No Google calls, cutover or source writes.
const assert=require('node:assert/strict');
const workbook=require('./source-workbook.cjs');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
function formulas(rows){return rows.flatMap((row,r)=>row.flatMap((value,c)=>typeof value==='string'&&value.startsWith('=')?[{row:r,column:c,formula:value}]:[]));}
function stage(rows,formulaRows,trip){
 const result={v:1,trip,sourceRevision:digest(rows),formulaRevision:digest(formulas(formulaRows)),workbook:workbook.prepare(rows,formulaRows)};
 return {...result,report:verify(result,rows,formulaRows,trip)};
}
function verify(packet,rows,formulaRows,trip){
 assert.equal(packet.v,1,'Unknown migration packet');assert.equal(packet.trip,trip,'Wrong migration trip');
 assert.equal(packet.sourceRevision,digest(rows),'Source changed since staging; rebuild the migration');
 assert.equal(packet.formulaRevision,digest(formulas(formulaRows)),'Finance/formula source changed since staging');
 for(const [r,row]of formulaRows.entries())for(const [c,value]of row.entries()){
  if(typeof value==='string'&&value.startsWith('='))assert.ok(rows[r]?.[c]!==undefined&&!(typeof rows[r][c]==='string'&&rows[r][c].startsWith('=')),'Evaluated formula result required');
  else assert.equal(digest(value??''),digest(rows[r]?.[c]??''),'Nonformula source differs between evaluated and formula reads');
 }
 const rebuilt=workbook.compile(packet.workbook);
 assert.equal(rebuilt.length,rows.length,'Source row lost in migration');
 for(const [r,row]of rows.entries()){
  assert.equal(rebuilt[r].length,row.length,'Source columns lost in migration');
  for(let c=0;c<row.length;c++){
   const normalize=value=>r>0&&c===12&&row[11]&&value!==''?JSON.parse(value):value??'';
   assert.equal(digest(normalize(row[c])),digest(normalize(rebuilt[r][c])),'Source cell changed during migration');
  }
 }
 const before={trips:{[trip]:importTrip(rows,trip)}},after={trips:{[trip]:importTrip(packet.workbook,trip)}};
 assert.equal(digest(before),digest(after),'Migration changes imported trip content');
 const publicBefore=projectExport(before),publicAfter=projectExport(after);
 checkPrivacy(publicBefore,{includePublicFlightDetails:true});checkPrivacy(publicAfter,{includePublicFlightDetails:true});
 assert.equal(digest(publicBefore),digest(publicAfter),'Migration changes public output');
 const preservation=enforcePreservation(compareItineraries(before,after));
 return {v:1,trip,sourceDigest:digest(before),publicDigest:digest(publicAfter),preservation:preservation.counts,
  tables:Object.fromEntries(Object.entries(packet.workbook.tables).map(([name,table])=>[name,table.length-1])),
  formulaLinks:Object.keys(packet.workbook.linkedValues).length,
  status:'staged-only',cutoverReady:false,
  remaining:['fresh-paired-evaluated-source','live-reader-and-writer-cutover','single-authority-switch','google-readback','rendered-browser-qa','release-gates']};
}
module.exports={stage,verify};
