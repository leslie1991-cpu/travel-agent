// Pure, narrow source preparation; never writes Sheets or invents travel evidence.
const assert=require('node:assert/strict');
const {importTrip}=require('./import-website-data.cjs');
const {projectExport}=require('./export-policy.cjs');
const {checkPrivacy}=require('./privacy-check.cjs');
const {digest,compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
function prepare(rows,trip,{quizEndpoint,stableIds=false,bindStops=false}={}){
 const before={trips:{[trip]:importTrip(rows,trip)}},next=structuredClone(rows);
 if(quizEndpoint!==undefined){
  assert.match(quizEndpoint,/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Expected verified Google quiz deployment');
  const configs=next.filter(row=>row[11]==='overview');assert.equal(configs.length,1,'Unique overview required');
  const overview=JSON.parse(configs[0][12]);assert.ok(overview.quiz,'Prepared quiz required');
  assert.ok(!overview.quiz.sync||overview.quiz.sync.endpoint===quizEndpoint,'Existing quiz endpoint conflicts; do not replace it');
  overview.quiz.sync={endpoint:quizEndpoint};configs[0][12]=JSON.stringify(overview);
 }
 if(stableIds){
  const ids=new Set(next.filter(row=>row[10]).map(row=>row[10]));
  for(const row of next.filter(row=>/^\d{4}-\d\d-\d\d$/.test(String(row[0]))))if(!row[10]){
   const id='stop-'+row[0]+'-'+String(row[5]).padStart(2,'0');assert.ok(!ids.has(id),'Generated stop identity collides');row[10]=id;ids.add(id);
  }
 }
 if(bindStops)for(const row of next)if(String(row[11]).startsWith('route ')){
  const date=row[11].slice(6),route=JSON.parse(row[12]),dated=next.filter(item=>item[0]===date);
  for(const stop of route.stops??[]){
   assert.ok(Number.isSafeInteger(stop.sourceOrder)&&stop.sourceOrder>0,'Exact stop source order required before binding');
   const source=dated.find(item=>Number(item[5])===stop.sourceOrder);
   assert.ok(source?.[10],'Stable source stop ID required before binding');
   assert.ok(!stop.sourceId||stop.sourceId===source[10],'Existing overlay binding conflicts; do not replace it');
   stop.sourceId=source[10];
  }
  row[12]=JSON.stringify(route);
 }
 const after={trips:{[trip]:importTrip(next,trip)}};
 checkPrivacy(projectExport(after),{includePublicFlightDetails:true});
 const report=enforcePreservation(compareItineraries(before,after));
 const writes=[];for(let r=0;r<rows.length;r++)for(let c=0;c<Math.max(rows[r].length,next[r].length);c++)if(digest(rows[r][c]??'')!==digest(next[r][c]??''))writes.push({row:r,column:c,before:rows[r][c]??'',value:next[r][c]??''});
 return {rows:next,writes,report};
}
module.exports={prepare};
