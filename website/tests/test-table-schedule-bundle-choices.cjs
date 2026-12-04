// Exercise the emitted Google V8 bundle, including its actual assert/crypto
// adapters. A Node-only scheduling test cannot catch runtime assertion drift.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm');
const {bundle}=require('../scripts/apps-script-bundle.cjs'),nodeSchedule=require('../scripts/table-schedule.cjs'),{fixture}=require('./test-demo-snapshot.cjs');
const now=Date.now(),envelope=fixture(now),rows=nodeSchedule.encode(envelope),before=JSON.stringify(rows);
const context=vm.createContext({Intl,Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(algorithm,value)=>{assert.equal(algorithm,'sha256');return [...crypto.createHash('sha256').update(value).digest()];},getUuid:()=>crypto.randomUUID()}});
vm.runInContext(bundle('table-schedule','TableSchedule'),context);
for(const [id,minutes]of [['event-1-4-all',1],['event-1-5-all',60]]){
 const actual=context.TableSchedule.choices(rows,id,minutes,now),expected=nodeSchedule.choices(rows,id,minutes,now);
 assert.deepEqual(JSON.parse(JSON.stringify(actual)),expected,'Google bundle slot choices must equal Node for '+id+' '+minutes+'min');
 assert.ok(actual.dates.some(day=>day.times.length),'At least one actual slot remains available');
 if(minutes===1)assert.equal(actual.dates.length,1,'A one-minute lunch stays on its original day');
 else assert.ok(actual.dates.some(day=>day.blocked==='city'),'Unavailable city days remain explicitly rejected');
}
assert.equal(JSON.stringify(rows),before,'Choices never mutate input');
// Inject an unexpected runtime failure only when validatePlan examines a
// candidate 09:01 clock. The source/model contains no 09:01 clocks, so this
// occurs inside the per-slot try/catch, after rejected 09:00 has been skipped.
vm.runInContext("const originalSlice=String.prototype.slice;String.prototype.slice=function(...args){if(String(this)==='09:01')throw Error('synthetic non-assert clock failure');return originalSlice.apply(this,args);};",context);
assert.throws(()=>context.TableSchedule.choices(rows,'event-1-5-all',60,now),error=>error.message==='synthetic non-assert clock failure'&&error.code===undefined,'Unexpected runtime faults must escape slot rejection');
// Inspect the unchanged public runtime interface directly as well: only assert
// failures receive ERR_ASSERTION; crypto misuse and supplied Errors retain type.
const runtimeContext=vm.createContext({module:{exports:{}},EDITOR_ASSETS:[],Utilities:{}});vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'../itinerary-editor/runtime.cjs'),'utf8'),runtimeContext);
for(const check of [()=>runtimeContext.module.exports.assert.ok(false),()=>runtimeContext.module.exports.assert.equal(1,2),()=>runtimeContext.module.exports.assert.deepEqual({a:1},{a:2}),()=>runtimeContext.module.exports.assert.match('bad',/^good$/)])assert.throws(check,error=>error.code==='ERR_ASSERTION');
assert.throws(()=>runtimeContext.module.exports.crypto.createHash('bad'),error=>error.code===undefined,'Runtime argument failures must not be classified as slot assertions');
vm.runInContext("var supplied=Error('supplied runtime error');",runtimeContext);assert.throws(()=>runtimeContext.module.exports.assert.ok(false,runtimeContext.supplied),error=>error===runtimeContext.supplied&&error.code===undefined);
console.log('Google bundled choices passed: Node parity for lunch1minute and attraction slots, unavailable slots rejected, no source mutations, assertion error codes, and unexpected runtime faults propagated.');
