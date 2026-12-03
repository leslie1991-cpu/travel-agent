// Main editable Trips table, with generated UTC-clock summaries and legacy views.
const assert=require('node:assert/strict');
const trips=require('./registry-trips.cjs');
const headers=[...trips.headers,'Start UTC','End UTC exclusive'];
function formulas(row){
 assert.ok(Number.isSafeInteger(row)&&row>=2,'Invalid Sheet row');
 return {status:`=IF(N${row}="archive","Past",IF(OR(D${row}="",E${row}="",O${row}="",P${row}=""),"Unknown",IF(NOW()<DATEVALUE(LEFT(O${row},10))+TIMEVALUE(MID(O${row},12,8)),"Upcoming",IF(NOW()>=DATEVALUE(LEFT(P${row},10))+TIMEVALUE(MID(P${row},12,8)),"Past","Current"))))`,website:`=IF(H${row}<>"","Sheet linked",IF(I${row}<>"","Planner only","Not added"))`};
}
function validate(rows,options={}){
 assert.deepEqual(rows[0],headers,'Unexpected Trips Sheet columns');
 const records=trips.read([trips.headers,...rows.slice(1).map(row=>{assert.ok(row.length<=16,'Unexpected Trips fields');return row.slice(0,14);})],options);
 const body=rows.slice(1).filter(row=>row.some(v=>v!==''&&v!=null));
 records.forEach((r,i)=>{
  const [start,end]=[body[i][14]??'',body[i][15]??''];
  if(!r.start){assert.equal(start,'');assert.equal(end,'');return;}
  for(const v of [start,end])assert.ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)&&Number.isFinite(Date.parse(v)),'Invalid UTC boundary');
  assert.ok(Date.parse(start)<Date.parse(end),'Reversed UTC boundaries');
  assert.equal(trips.status(r,Date.parse(start)-1),'Upcoming');
  assert.equal(trips.status(r,start),'Current');
  assert.equal(trips.status(r,Date.parse(end)-1),'Current');
  assert.equal(trips.status(r,end),'Past');
 });
 return records;
}
const compatibility={
 'Trip Registry':'=IFERROR(CHOOSECOLS(FILTER(Trips!A2:P,Trips!N2:N="trip"),10,1,2,3,11,12,8),"")',
 'Past Trips':'=IFERROR(CHOOSECOLS(FILTER(Trips!A2:P,Trips!N2:N="archive"),10,1,2,3,11,13,9),"")'
};
module.exports={headers,formulas,validate,compatibility};
