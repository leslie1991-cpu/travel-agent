// Synthetic service cutover: preserve old trip IDs and ballots without merging
// unrelated trips, meal profiles or source versions.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const clone=v=>JSON.parse(JSON.stringify(v)),date='2099-01-02',bookId='synthetic-food-workbook-123456789';
const route={sourceFormat:'normalized-entity-tables-v1',workbook:bookId,registry:'synthetic-registry-123456789',manifestDigest:'a'.repeat(64),manifestSheet:'Source layout',tablePrefix:'',finance:null};
function runtime(meal='dinner'){
 const key=meal==='lunch'?'LUNCH_TRIPS':'DINNER_TRIPS',aliasKey=meal==='lunch'?'LUNCH_TRIP_ALIASES':'DINNER_TRIP_ALIASES';
 const props={MEAL_KIND:meal,[key]:JSON.stringify({legacy:bookId}),UNRELATED:'retained'},writes=[],catalogCalls=[];
 let failRead=false,failWrite=false,locked=false,hook=()=>{};
 const headers=['Trip ID',meal==='lunch'?'Lunch date':'Dinner date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'],rows=[headers];
 const tab={getLastRow:()=>rows.length,getLastColumn:()=>9,getRange:(r,c,n=1,m=1)=>({getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>rows[r+i-1]?.[c+j-1]??'')),setNumberFormat(){return this;},setValues(values){writes.push([r,c,clone(values)]);for(let i=0;i<n;i++){rows[r+i-1]??=[];for(let j=0;j<m;j++)rows[r+i-1][c+j-1]=values[i][j];}return this;}})};
 const book={getId:()=>bookId,getSheetByName:name=>{assert.equal(name,meal==='lunch'?'Lunch Votes':'Dinner Votes');return tab;}};
 const properties={getProperty:k=>props[k]??null,setProperty:(k,v)=>props[k]=v,deleteProperty:k=>delete props[k],setProperties:values=>{Object.assign(props,values);if(failWrite){failWrite=false;throw Error('partial property write');}}};
 const section={...(meal==='lunch'?{meal:'lunch'}:{}),groups:[[['Cuisine','菜系'],[{id:'alpha-option',name:['Example cafe','示例餐厅'],source:'https://example.org/cafe'},{id:'beta-option',name:['Second cafe','另一餐厅'],source:'https://example.org/second'}]]]};
 const context=vm.createContext({console:{log(){}},PropertiesService:{getScriptProperties:()=>properties},SpreadsheetApp:{openById:id=>{assert.equal(id,bookId);return book;},flush(){}},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]},LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock(){}})},tableConfig_:trip=>JSON.parse(props.TABLE_TRIPS||'{}')[trip]??null,tableCatalog_:(trip,b,kind)=>{assert.equal(kind,'food');assert.equal(b,book);catalogCalls.push(trip);hook(trip);if(failRead)throw Error('source_invalid');return {sections:{overview:{participants:[{id:'person',name:['Example','示例']} ]},route:{[date]:{[meal]:clone(section)}}}};}});
 for(const name of ['../dinner-voting/Code.gs','../table-feed/FoodSetup.gs'])vm.runInContext(fs.readFileSync(require.resolve(name),'utf8'),context);
 return {context,props,rows,writes,catalogCalls,key,aliasKey,setHook:fn=>hook=fn,setFailRead:v=>failRead=v,setFailWrite:v=>failWrite=v,setLocked:v=>locked=v};
}
for(const meal of ['lunch','dinner']){
 const r=runtime(meal),c=r.context;
 c.configureTableFood_({current:clone(route)},{legacy:'current'});assert.equal(r.props.UNRELATED,'retained');assert.equal(r.writes.length,0,'Routing setup never edits cells');
 const catalog=c.dCatalog('legacy');assert.equal(r.catalogCalls.at(-1),'current','Read canonical compact source even for an old client');
 const fingerprint=catalog.catalog[0].fingerprint;
 const body={v:2,trip:'legacy',date,fingerprint,player:'person',choice:['alpha-option'],before:0,request:'synthetic-food-request-12345'};
 assert.equal(c.dSave(clone(body)).ok,true);assert.equal(r.rows[1][0],'legacy');
 assert.equal(c.dResult('current',c.dCatalog('current'),r.rows.slice(1)).votes[0].choice[0],'alpha-option','New slug sees the old ballot');
 const update={...body,trip:'current',before:1,choice:['alpha-option','beta-option'],request:'synthetic-food-request-67890'};
 assert.equal(c.dSave(clone(update)).ack.revision,2);assert.equal(r.rows.length,2,'One logical ballot across aliases');assert.equal(r.rows[1][0],'legacy','Original stored Trip ID is retained');
 const writes=r.writes.length;assert.equal(c.dSave(clone(update)).ack.revision,2);assert.equal(r.writes.length,writes,'Exact retries remain idempotent');
 assert.throws(()=>c.dSave({...update,before:0,request:'synthetic-stale-request-12345'}),/revision_conflict/);
 const duplicate=clone(r.rows[1]);duplicate[0]='current';r.rows.push(duplicate);assert.throws(()=>c.dResult('current',c.dCatalog('current'),r.rows.slice(1)),/invalid_votes/);r.rows.pop();
 // Source/catalog identity change between preflight and commit cannot write.
 let calls=0;r.setHook(()=>{if(++calls===2){const aliases=JSON.parse(r.props[r.aliasKey]);delete aliases.legacy;r.props[r.aliasKey]=JSON.stringify(aliases);}});
 assert.throws(()=>c.dSave({...update,before:2,request:'synthetic-racing-request-12345'}),/source_changed/);assert.equal(r.writes.length,writes);
 r.setHook(()=>{});r.props[r.aliasKey]=JSON.stringify({legacy:'current'});
 const unrelated=meal==='lunch'?'DINNER_TRIP_ALIASES':'LUNCH_TRIP_ALIASES';assert.equal(r.props[unrelated],undefined,'Never configure the other meal service');
 for(const aliases of [{legacy:'legacy'},{legacy:'unknown'},{legacy:'current',current:'legacy'},[]]){const before=r.props[r.aliasKey];r.props[r.aliasKey]=JSON.stringify(aliases);assert.throws(()=>c.dTripIdentity('current'),/not_configured/);r.props[r.aliasKey]=before;}
 const snapshot=clone(r.props);r.setFailRead(true);assert.throws(()=>c.configureTableFood_({another:clone(route)},{}),/source_invalid/);assert.deepEqual(r.props,snapshot,'Invalid source restores every routing property');r.setFailRead(false);
 r.setFailWrite(true);assert.throws(()=>c.configureTableFood_({another:clone(route)},{}),/partial property write/);assert.deepEqual(r.props,snapshot,'Partial property writes restore exact previous values');
 assert.throws(()=>c.configureTableFood_({current:{...route,workbook:'other-synthetic-workbook-12345'}},{}),/mapping conflicts/);
 assert.throws(()=>c.configureTableFood_({another:clone(route)},{unverified:'another'}),/not verified/);
 r.setLocked(true);assert.throws(()=>c.configureTableFood_({another:clone(route)},{}),/busy/);
}
console.log('Food-service cutover passed: explicit meal-isolated aliases, canonical catalog reads, retained ballot/trip IDs, no duplicate votes, idempotency, duplicate/stale/racing identity rejection and exact routing rollback without source/result writes. Google activation remains separate.');
