// Synthetic VM parity checks; these do not claim rendered browser acceptance.
const assert=require('node:assert/strict'),{test}=require('node:test'),crypto=require('node:crypto'),vm=require('node:vm'),fs=require('node:fs');
const {buildManagedBrowserBundle,sha256}=require('../scripts/managed-browser-bundle.cjs');
const managed=require('../scripts/managed-content.cjs'),copy=value=>JSON.parse(JSON.stringify(value));
const options={trip:'example'},day='2099-01-01',next='2099-01-02';
function fixture(){return {days:[{date:day,title:'Museum day',titleZh:'博物馆日',summary:'Explore history',summaryZh:'探索历史',stops:[{id:'museum',title:'Museum',titleZh:'博物馆',time:'09:00'},{id:'garden',title:'Garden',titleZh:'花园',time:'11:00'}]},{date:next,title:'Next day',stops:[]}],images:{},schedules:{},sections:{
 overview:{title:['Trip 🎒','旅行'],participants:[{id:'alex',name:['Alex','小亚']}],quiz:{id:'museum-quiz',title:['Quiz','问答'],questions:[{id:'one',prompt:['Why?','为什么？'],options:[['A','甲'],['B','乙']],answer:0,explanation:['A historical fact','历史事实'],source:{section:'route '+day,path:'/stops/0/guide/about',label:['Museum guide','博物馆指南']}}],resultsEpoch:2,sync:{endpoint:'https://synthetic.invalid/legacy'}},readingBindings:[{section:'route '+day,path:'/stops/0/guide/about',sourceId:'museum',relativePath:'/guide/about'}]},
 points:{museum:[35,139,'Museum','博物馆'],garden:[35.1,139.1,'Garden','花园']},estimatedSteps:{byDate:{[day]:1000}},
 route:{[day]:{title:['Museum day','博物馆日'],cityGuide:{id:'city',overview:['History','历史']},walkingPlan:{totalSteps:1000},stops:[{sourceId:'museum',sourceOrder:1,guide:{about:['Specific museum fact','具体博物馆知识'],photos:[]},estimatedSteps:1000},{sourceId:'garden',sourceOrder:2,guide:null}],lunch:{id:'meal-one',timing:{start:'12:00',minutes:90},groups:[[['Nearby','附近'],[{id:'cafe',name:['Cafe','咖啡馆'],source:'https://synthetic.invalid/cafe'}]]]},map:{walk:['museum','garden']},actions:[{from:'museum',to:'garden',mode:'walk'}]},[next]:{stops:[]}},arrival:{},bookings:{retain:'synthetic'},finances:{retain:42}}};}
function browser(){
 const context=vm.createContext({TextEncoder,TextDecoder,fetch(){throw Error('Unexpected network');}});new vm.Script(buildManagedBrowserBundle()).runInContext(context);
 return {context,call(method,args){context.input=JSON.stringify(args);return copy(vm.runInContext('EmilieManagedContent['+JSON.stringify(method)+'](...JSON.parse(input))',context));},run(source){return vm.runInContext(source,context);}};
}
function sameExtract(model,settings=options){const b=browser(),node=managed.extractManagedContent(model,settings),web=b.call('extractManagedContent',[model,settings]);assert.deepEqual(web,node);assert.deepEqual(b.call('overlayManagedContent',[web.source,web.bundle,settings]),managed.overlayManagedContent(node.source,node.bundle,settings));return {b,node};}
function resign(bundle){const {manifestDigest,...rest}=bundle;return {...rest,manifestDigest:crypto.createHash('sha256').update(JSON.stringify(canonical(rest))).digest('hex')};}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;}
test('generated bundle is deterministic, preserves source modules and exports only original functions',()=>{
 const output=buildManagedBrowserBundle();assert.equal(buildManagedBrowserBundle(),output);assert(!/\brequire\s*\(|module\.exports|\beval\s*\(|new Function/.test(output));assert(output.includes('// Pure preparation only: no database, network, Sheet writes or activation.'));assert(output.includes('// Keep source-authored quiz citations stable when retained reading cards move.'));
 const b=browser();assert.equal(b.run('Object.isFrozen(EmilieManagedContent)'),true);assert.deepEqual(copy(b.run('Object.keys(EmilieManagedContent).sort()')),['extractManagedContent','overlayManagedContent']);assert.equal(b.run('typeof require'), 'undefined');
});
test('SHA256 known vectors, all block boundaries and Unicode match Node UTF8',()=>{
 assert.equal(sha256(''),'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');assert.equal(sha256('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');assert.equal(sha256('a'.repeat(1000000)),'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
 const texts=['旅行 🧳🍜','e\u0301 é','\ud800','\udc00','\ud800x\udfff','a\0b','👩🏽‍💻 家庭 🇨🇳','𝄞'.repeat(40)];for(let i=0;i<132;i++)texts.push('x'.repeat(i));for(const value of texts)assert.equal(sha256(value),crypto.createHash('sha256').update(value,'utf8').digest('hex'),JSON.stringify(value));assert.throws(()=>sha256(new Uint8Array(3)),/Expected text/);
});
test('browser digest path matches Node for astral, unpaired and escaped Unicode in actual manifests',()=>{
 for(const value of ['旅行🎒','\ud800','\udc00','\ud800x\udfff','e\u0301','<script>quoted & text</script>']){const model=fixture();model.sections.overview.title=[value,'中文'];model.sections.route[day].stops[0].guide.about=[value,'知识'];sameExtract(model);}
});
test('synthetic importer projections and composed fixture extract/overlay byte-for-byte identically',()=>{
 sameExtract(fixture());const {tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');for(const index of [0,1])sameExtract(copy(importTrip(tripRows(index),'example')));
});
test('manual Chinese stays source-owned and generated bilingual translations obey original guards',()=>{
 const model=fixture(),settings={...options,generatedTranslations:['/days/0/titleZh','/days/0/summaryZh','/sections/overview/title'],manualTranslations:['/days/0/titleZh']},{b,node}=sameExtract(model,settings);assert.equal(node.source.days[0].titleZh,'博物馆日');assert(!Object.hasOwn(node.source.days[0],'summaryZh'));assert.deepEqual(node.source.sections.overview.title,['Trip 🎒']);
 const current=copy(node.source);current.sections.bookings.newValue='newer booking';current.days[0].stops[0].time='10:00';
 // Route time changes invalidate prepared walking evidence in both engines.
 assert.throws(()=>managed.overlayManagedContent(current,node.bundle,settings),/source changed/);assert.throws(()=>b.call('overlayManagedContent',[current,node.bundle,settings]),/source changed/);
 current.days[0].stops[0].time='09:00';const combined=b.call('overlayManagedContent',[current,node.bundle,settings]);assert.equal(combined.sections.bookings.newValue,'newer booking');assert.equal(combined.sections.overview.quiz.resultsEpoch,2);current.days[0].summary='New English source';assert.throws(()=>b.call('overlayManagedContent',[current,node.bundle,settings]),/source changed/);
});
test('stable reading guides follow current route ordering/date while preserving fresh Sheet content',()=>{
 const model=fixture();delete model.sections.estimatedSteps;delete model.sections.route[day].walkingPlan;delete model.sections.route[day].stops[0].estimatedSteps;const {b,node}=sameExtract(model),source=copy(node.source);source.sections.route[day].stops.reverse();source.sections.route[next].stops.push(source.sections.route[day].stops.pop());source.days[0].summary='Current Sheet summary';source.sections.bookings.latest='Latest prepared booking';
 const expected=managed.overlayManagedContent(source,node.bundle,options),actual=b.call('overlayManagedContent',[source,node.bundle,options]);assert.deepEqual(actual,expected);assert.equal(actual.sections.route[next].stops[0].guide.about[1],'具体博物馆知识');assert.equal(actual.days[0].summary,'Current Sheet summary');assert.equal(actual.sections.bookings.latest,'Latest prepared booking');
});
test('malformed bundles, duplicate/unsafe locators, wrong trip and changed guards reject with Node parity',()=>{
 const {b,node}=sameExtract(fixture()),cases=[];cases.push([{...node.source}, {...node.bundle,extra:true},options]);cases.push([node.source,node.bundle,{trip:'another'}]);
 const corrupt=copy(node.bundle);corrupt.records[0].value=['Changed'];cases.push([node.source,corrupt,options]);cases.push([node.source,resign(corrupt),options]);
 const duplicate=copy(node.bundle);duplicate.records.push(copy(duplicate.records[0]));cases.push([node.source,resign(duplicate),options]);
 const unsafe=copy(node.bundle);unsafe.records[0].target={kind:'path',path:['sections','__proto__'],field:'polluted'};cases.push([node.source,resign(unsafe),options]);
 const changed=copy(node.source);changed.sections.points.museum[0]=36;cases.push([changed,node.bundle,options]);const occupied=copy(node.source);occupied.sections.overview.quiz.title=['Existing','现有'];cases.push([occupied,node.bundle,options]);
 for(const args of cases){assert.throws(()=>managed.overlayManagedContent(...args));assert.throws(()=>b.call('overlayManagedContent',args));}assert.equal(b.run('({}).polluted'),undefined);
});
test('unsafe/nonplain/cyclic/accessor/sparse inputs fail in original browser JSON validation',()=>{
 const b=browser();for(const script of ["const value=JSON.parse('{\"sections\":{},\"__proto__\":{\"polluted\":true}}');",'const value={sections:{},bad:undefined};','const value={sections:{},bad:NaN};','const value={sections:{}};value.self=value;','const value={sections:{},bad:new Date()};','const value={sections:{},bad:Array(1)};','const value={sections:{}};Object.defineProperty(value,"secret",{enumerable:true,get(){throw Error("getter was executed")}});']){
  assert.throws(()=>b.run('(function(){'+script+'return EmilieManagedContent.extractManagedContent(value,{trip:"example"});})()'));
 }
 assert.equal(b.run('({}).polluted'),undefined);
});
test('reconstruction still validates reading bindings through the unchanged dependency',()=>{
 const {b,node}=sameExtract(fixture()),bundle=copy(node.bundle),guide=bundle.records.find(r=>r.family==='reading'&&r.target.kind==='card');guide.value.about=null;guide.valueDigest=crypto.createHash('sha256').update(JSON.stringify(canonical(guide.value))).digest('hex');const invalid=resign(bundle);assert.throws(()=>managed.overlayManagedContent(node.source,invalid,options),/public reading text/);assert.throws(()=>b.call('overlayManagedContent',[node.source,invalid,options]),/public reading text/);
});
test('unexpected dependency/export/assert adapter edges fail at build time instead of altering validators',()=>{
 const original=fs.readFileSync;
 for(const change of [text=>text.replace("require('node:crypto')","require('node:other')"),text=>text+"\nrequire('node:fs');",text=>text.replace('module.exports = {extractManagedContent, overlayManagedContent};','module.exports={changed:true};')]){
  fs.readFileSync=function(file,...args){const value=original.call(this,file,...args);return String(file).endsWith('/managed-content.cjs')?change(value):value;};try{assert.throws(()=>buildManagedBrowserBundle());}finally{fs.readFileSync=original;}
 }
 fs.readFileSync=function(file,...args){const value=original.call(this,file,...args);return String(file).endsWith('/itinerary-editor/runtime.cjs')?value.replace('\nconst path =','\nconst changedPath ='):value;};try{assert.throws(()=>buildManagedBrowserBundle(),/adapter boundary/);}finally{fs.readFileSync=original;}
});
