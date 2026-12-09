// Shared routing metadata only. Trip content stays in its own workbook; reviewed
// pins are prepared independently, never adopted from the current source itself.
const assert=require('node:assert/strict'),registry=require('./registry-trips.cjs');
const headers=['Trip slug','Source format','Manifest sheet','Table prefix','Manifest digest','Finance sheet','Finance cell','Quiz','Dinner','Lunch','Review state'];
const prismHeaders=[...headers,'Finance provider'];
const format='normalized-entity-tables-v1';
const sheetName=value=>typeof value==='string'&&value.length>0&&value.length<=100&&!/[\[\]*?:/\\\x00-\x1f]/.test(value);
function read(rows,tripRows,{registryId,kind,now=Date.now()}={}){
 assert.match(registryId??'',/^[A-Za-z0-9_-]{20,100}$/,'Invalid shared Registry');
 assert.ok(['website','quiz','dinner','lunch'].includes(kind),'Invalid source consumer');
 assert.ok(Array.isArray(rows)&&rows.length<=5001,'Invalid service routes');
 const columns=rows[0]?.length===prismHeaders.length?prismHeaders:headers;
 assert.deepEqual(rows[0],columns,'Unexpected service route columns');
 const records=registry.read(registry.canonicalRows(tripRows),{now}),trips={},routes={},pending=[],paused=[];
 for(const row of rows.slice(1).filter(row=>row.some(value=>value!==''&&value!=null))){
  assert.ok(Array.isArray(row)&&row.length<=columns.length&&row.every(value=>value==null||typeof value==='string'),'Invalid service route row');
  const [slug,sourceFormat,manifestSheet,tablePrefix,manifestDigest,financeSheet,financeCell,quiz,dinner,lunch,state]=headers.map((_,i)=>row[i]??'');
  const record=records.find(record=>record.key===slug&&record.recordType==='trip'&&record.spreadsheet);
  assert.ok(record&&!Object.hasOwn(trips,slug),'Unknown or duplicate service trip');
  assert.equal(sourceFormat,format,'Unsupported service source format');assert.ok(sheetName(manifestSheet),'Invalid manifest sheet');
  assert.ok(tablePrefix.length<=50&&!/[\[\]*?:/\\\x00-\x1f]/.test(tablePrefix),'Invalid table prefix');assert.match(manifestDigest,/^[a-f0-9]{64}$/,'Reviewed manifest pin required');
  assert.ok(!financeSheet&&!financeCell||sheetName(financeSheet)&&/^[A-Z]{1,3}[1-9]\d*$/.test(financeCell),'Incomplete finance binding');
  const provider=row[11]??'';assert.ok(provider===''||provider==='prism'&&financeSheet&&financeCell,'Invalid finance provider');
  assert.ok([quiz,dinner,lunch].every(value=>['Enabled','Disabled'].includes(value)),'Invalid service switch');assert.ok(['Prepared','Reviewed','Paused'].includes(state),'Invalid route review state');
  trips[slug]=record.spreadsheet;
  if(state==='Prepared')pending.push(slug);if(state==='Paused')paused.push(slug);
  if(state==='Reviewed'&&(kind==='website'||({quiz,dinner,lunch})[kind]==='Enabled'))routes[slug]={sourceFormat,workbook:record.spreadsheet,registry:registryId,manifestSheet,tablePrefix,manifestDigest,finance:financeSheet?{sheet:financeSheet,cell:financeCell,...(provider?{provider}:{})}:null};
 }
 return {trips,routes,pending,paused};
}
module.exports={headers,prismHeaders,read};
