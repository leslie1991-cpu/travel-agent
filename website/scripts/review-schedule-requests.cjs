const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {proposal,prepare} = require('./itinerary-edit.cjs');
const headers = ['Request ID','Trip','Source revision','Payload hash','Created at','State','Changes (JSON)'];
function reviewRequests(rows, requests, trip, includePublicFlightDetails=false) {
  assert.deepEqual(requests[0],headers,'Unexpected Schedule Requests headers');
  return requests.slice(1).filter(row=>row[1]===trip && row[5]==='pending_review').map(row=>{
    assert.match(row[0],/^[a-zA-Z0-9-]{16,80}$/,'Invalid request identity');
    try {
      const saved = JSON.parse(row[6]);
      assert.ok(Array.isArray(saved) && saved.every(e=>e.status==='pending_review'),'Invalid pending request');
      const changes=saved.map(({date,id,before,value})=>({date,id,before,value}));
      const request=proposal(rows,{v:1,trip,attempt:row[0],changes},includePublicFlightDetails);
      const timings=request.entries.filter(e=>e.date===e.value.date).map(e=>({date:e.date,id:e.id,field:'timing',before:e.before,value:{start:e.value.start,minutes:e.value.minutes}}));
      const candidate=timings.length?prepare(rows,{v:1,trip,changes:timings},includePublicFlightDetails):null;
      return {id:row[0],trip,status:'review_required',conflicts:request.conflicts,
        crossDayMoves:request.entries.filter(e=>e.date!==e.value.date).map(e=>({id:e.id,fromDate:e.date,toDate:e.value.date})),
        requiredChecks:[...new Set(request.entries.flatMap(e=>e.checks))],
        candidateTimingCells:candidate?.writes.map(w=>'Website Data!'+w.cell)??[],
        // This report never authorizes a write or marks a request applied.
        schemaAndPreservation: candidate ? 'timing-candidate-passed' : 'source-only-validated',applied:false};
    } catch (_) {return {id:row[0],trip,status:'blocked',reason:'Source changed, request malformed, or schema/privacy/timing/preservation failed. Inspect privately.',applied:false};}
  });
}
if(require.main===module){
  try{
    const [trip,source,requests,output,...flags]=process.argv.slice(2);
    assert.ok(trip&&source&&requests&&output,'Usage: review-schedule-requests.cjs TRIP PRIVATE_SOURCE_ROWS PRIVATE_REQUEST_ROWS PRIVATE_REPORT [--include-public-flight-details]');
    assert.ok(flags.every(f=>f==='--include-public-flight-details'),'Unknown review option');
    const destination=path.resolve(output), repo=path.resolve(__dirname,'../..'), privateRoot=path.resolve(__dirname,'../.private');
    assert.ok(!destination.startsWith(repo+path.sep)||destination.startsWith(privateRoot+path.sep),'Keep review reports private');
    const reports=reviewRequests(JSON.parse(fs.readFileSync(source)),JSON.parse(fs.readFileSync(requests)),trip,flags.includes('--include-public-flight-details'));
    fs.mkdirSync(path.dirname(destination),{recursive:true,mode:0o700});
    fs.writeFileSync(destination,JSON.stringify(reports,null,2)+'\n',{mode:0o600});
    console.log(JSON.stringify({requests:reports.length,blocked:reports.filter(r=>r.status==='blocked').length,applied:0}));
  }catch{console.error('Schedule review blocked; verify private input files and source access.');process.exitCode=1;}
}
module.exports={reviewRequests};
