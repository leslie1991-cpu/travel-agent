const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {check}=require('../scripts/apps-script-syntax.cjs');
for(const source of ['const age=60_000;','const source={};source.value??=[];','const count=10n;','const source={};source.value||=[];'])assert.throws(()=>check(source),/unsupported Apps Script syntax/);
assert.equal(check('const age=60000; const source={};const value=source.value??(source.value=[]);const count=BigInt(10);').includes('60000'),true);
// Check the actual generated bundles, not only a syntax regex or tiny fixture.
const {bundle}=require('../scripts/apps-script-bundle.cjs');
for(const [entry,name,options]of [['entity-table-feed','TableFeed',{discover:true}],['table-feed','TableFeed',{}],['schedule-service','OwnerSchedule',{}]])check(bundle(entry,name,options),name);
// Handwritten handlers are parsed by Google alongside their generated bundle.
for(const directory of ['table-feed','quiz-sync','dinner-voting','itinerary-editor'])for(const file of fs.readdirSync(path.resolve(__dirname,'../',directory)).filter(n=>n.endsWith('.gs')))check(fs.readFileSync(path.resolve(__dirname,'../',directory,file),'utf8'),file);
console.log('Apps Script compatibility passed: real generated bundles/handlers parse under ES2020, with numeric separators, logical assignments and BigInt literals rejected. Actual Google execution remains separate.');
