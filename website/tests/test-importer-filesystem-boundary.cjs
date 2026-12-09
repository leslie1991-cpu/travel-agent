// Synthetic source rows only. Worker data validation must not initialize CLI paths.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const importerPath=path.resolve(__dirname,'../scripts/import-website-data.cjs');
const requireImporter=createRequire(importerPath),importer=require(importerPath);
const source=requireImporter('./managed-registry-source.cjs'),updates=requireImporter('./registry-owner-updates.cjs');
const fixture=require('./test-registry-owner-updates.cjs');
const base=source.prepareRegistrySnapshot(fixture.fixture()),intent=fixture.makeIntent(base);
// Warm CJS loading: production Workers bundle these modules into one file.
updates.appendNewTripDraft(base,intent,{verifiedAt:fixture.verifiedAt});
const text=fs.readFileSync(importerPath,'utf8');
const context=vm.createContext({require:requireImporter,module:{exports:{}},process,console,URL,Intl});
const methods=['readFileSync','writeFileSync','appendFileSync','existsSync','statSync','lstatSync','readdirSync','mkdirSync','openSync','readSync','writeSync','realpathSync','accessSync'];
const originals=new Map(methods.map(name=>[name,fs[name]]));let calls=0;
for(const name of methods)fs[name]=()=>{calls++;throw Error('filesystem_forbidden');};
function photoRows(){
 const h=Array(32).fill('');h.splice(0,10,'Date','Day','City','Overview','Stay','Order','Time','Stop','Type','Details');h[10]='Stop ID';h[11]='Website field';h[12]='Configuration (JSON)';h.splice(18,6,'Day title (中文)','Overview (中文)','Stop (中文)','Details (中文)','Agent recommendation (EN)','Agent recommendation (中文)');h.splice(24,4,'Image key','Site image path','Alt (EN)','Alt (中文)');
 const r=Array(32).fill('');r.splice(24,4,'synthetic-photo','/images/synthetic-test.png','Synthetic','测试');return [h,r];
}
(async()=>{try{
 vm.runInContext(text+'\nmodule.exports.testRead=read;module.exports.testMain=main;',context,{filename:importerPath});
 const worker=context.module.exports;
 assert.equal(worker.readRegistry,importer.readRegistry);
 assert.equal(source.verifyRegistrySnapshot(base),true);
 const appended=updates.appendNewTripDraft(base,intent,{verifiedAt:fixture.verifiedAt});
 assert.equal(source.verifyRegistrySnapshot(appended.snapshot),true);
 assert.equal(worker.inlineExpenseScripts('plain template'),'plain template');
 const rows=vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(photoRows()))+')',context);
 assert.throws(()=>worker.importTrip(rows,'example'),/local_filesystem_unavailable/);
 assert.throws(()=>worker.writeGeneratedFiles(new Map(),{}),/local_filesystem_unavailable/);
 assert.throws(()=>worker.renderPages({registry:[]},''),/local_filesystem_unavailable/);
 assert.throws(()=>worker.inlineExpenseScripts('/*EXPENSE_BUNDLE*/'),/local_filesystem_unavailable/);
 assert.throws(()=>worker.testRead('/synthetic.json'),/local_filesystem_unavailable/);
 await assert.rejects(worker.testMain(),/local_filesystem_unavailable/);
 assert.equal(calls,0,'Initial import, initial Registry validation, blank draft/replay and missing-root failures must perform no filesystem IO');
}finally{for(const [name,value]of originals)fs[name]=value;}
// The ordinary Node importer must still check exactly its original dist path.
const expected=path.resolve(__dirname,'../dist/images/synthetic-test.png');let checked=[];
try{fs.existsSync=file=>{checked.push(file);return false;};assert.throws(()=>importer.importTrip(photoRows(),'example'),/Missing stored image \/images\/synthetic-test.png/);assert.deepEqual(checked,[expected]);
 checked=[];fs.existsSync=file=>{checked.push(file);return true;};assert.throws(()=>importer.importTrip(photoRows(),'example'),/Empty itinerary for example/);assert.deepEqual(checked,[expected]);
}finally{fs.existsSync=originals.get('existsSync');}
// Existing Apps Script has an explicit verified-asset catalog and a join-only
// path adapter. It supplies a fixed root, without Node's path.isAbsolute API.
const catalogPaths=[];
const adaptedRequire=name=>name==='node:path'?{join:path.posix.join,sep:'/'}:name==='node:fs'?{existsSync:file=>{catalogPaths.push(file);return false;}}:requireImporter(name);
const adapted=vm.createContext({require:adaptedRequire,module:{exports:{}},process,console,URL,Intl,__dirname:'/website/scripts'});
vm.runInContext(text,adapted,{filename:importerPath});
const adaptedRows=vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(photoRows()))+')',adapted);
assert.throws(()=>adapted.module.exports.importTrip(adaptedRows,'example'),/Missing stored image/);
assert.deepEqual(catalogPaths,['/website/dist/images/synthetic-test.png']);
console.log('Importer filesystem boundary: no eager CLI paths/IO, initial Registry and blank draft/replay stay data-only, missing roots fail closed, Node stored-image checks retain exact paths and refusal.');
})().catch(error=>{console.error(error);process.exitCode=1;});
