'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {optimizeBrowserPage:optimize}=require('../scripts/optimize-browser-page.cjs');
const {write}=require('../scripts/build-cloudflare.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
const {JSDOM,VirtualConsole}=require('../itinerary-editor/node_modules/jsdom');
const synthetic='<style> p { color: red; } </style><script src="/kept.js"></script><script id="trip-data" type="application/json">{"label":"中文\\u003c/script>"}</script><script>/*! License retained */\nconst across = 4;\nfunction answer(){ return across + 2; }\nglobalThis.testAnswer = answer;</script><script>globalThis.testValue = testAnswer();</script>';
const optimized=optimize(synthetic);
assert.equal(optimized,optimize(synthetic));assert.ok(optimized.includes('/*! License retained */'));
assert.equal(optimized.match(/<style>[\s\S]*?<\/style>/)[0],synthetic.match(/<style>[\s\S]*?<\/style>/)[0]);
assert.equal(optimized.match(/<script id="trip-data"[\s\S]*?<\/script>/)[0],synthetic.match(/<script id="trip-data"[\s\S]*?<\/script>/)[0]);
assert.ok(optimized.includes('<script src="/kept.js"></script>'));
const context=vm.createContext({});for(const [,source]of optimized.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(source,context);assert.equal(context.testValue,6,'Separate classic scripts retain order and lexical globals');
const closing=optimize('<script>globalThis.label = "<" + "/script>中文";</script>');assert.equal((closing.match(/<\/script>/gi)||[]).length,1,'String escaping cannot terminate an executable element');
assert.throws(()=>optimize('<script>const = broken;</script>'));

async function main(){
 const trip=projectExport({trips:{example:importTrip(require('./fixtures/schedule.cjs').fixture(),'example')}}).trips.example;
 delete trip.sections.overview.dataFeed;delete trip.sections.overview.scheduleEditor;
 const data={updated:new Date().toISOString(),sourceVerified:true,sourceVerifiedAt:new Date().toISOString(),sourceDigest:'a'.repeat(64),registry:[{key:'example',code:'EX',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Singapore',href:'/'}],pastTrips:[],trips:{example:trip}};
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-optimized-')),out=path.join(temp,'site');let dom;
 try{
  const source=path.join(temp,'image');fs.writeFileSync(source,'Synthetic image');
  const assets=Object.values(trip.images).filter(image=>image.path.startsWith('/')).map(image=>({source,relative:image.path.slice(1)}));
  write({data,reads:[]},out,{assets,commit:'1'.repeat(40)});
  const html=fs.readFileSync(path.join(out,'index.html'),'utf8');
  assert.deepEqual(JSON.parse(html.match(/<script id="trip-data" type="application\/json">([\s\S]*?)<\/script>/)[1]),JSON.parse(JSON.stringify(data)),'Full cross-trip data stays intact');
  for(const [,body]of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(body);
  const errors=[],console=new VirtualConsole();console.on('jsdomError',error=>errors.push(error.message));
  dom=new JSDOM(html,{url:'https://synthetic.invalid/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:console,beforeParse(w){
   w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Uint8Array=Uint8Array;w.AbortController=AbortController;w.AbortSignal=AbortSignal;Object.defineProperty(w.crypto,'subtle',{value:crypto.webcrypto.subtle});
   w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.setInterval=()=>1;w.scrollTo=()=>{};
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
   w.fetch=async(url,options={})=>{assert.equal(options.method??'GET','GET','Startup creates no synthetic personal writes');return new Response('',{status:404});};
  }});
  const w=dom.window;await w.eval('managedContentBootJob');await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(w.eval('typeof refreshSharedData'),'function');assert.equal(w.eval('typeof quizFingerprint'),'function');
  for(const name of ['EmilieManagedContent','createRegistryClient','createTripRuntimeClient'])assert.ok(w[name],name+' survives optimization');
  assert.equal(w.eval('Object.isFrozen(managedContentEmbedded.trips.example)'),true);
  assert.deepEqual(errors,[]);
  w.eval('show(0)');
  assert.ok(w.document.getElementById('itinerary').children.length,'Actual optimized artifact initializes itinerary');
  w.document.getElementById('language').click();assert.equal(w.document.documentElement.lang,'zh-Hans');assert.deepEqual(errors,[]);
  const prior=fs.readFileSync(path.join(out,'index.html'));
  assert.throws(()=>write({data,reads:[]},out,{assets,commit:'2'.repeat(40),template:fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8').replace('function refreshSharedData(', 'function = broken(')}));
  assert.ok(fs.readFileSync(path.join(out,'index.html')).equals(prior),'Failed optimization retains previous build');
 }finally{if(dom){try{dom.window.eval('expenseController?.destroy();');}catch{}dom.window.close();}fs.rmSync(temp,{recursive:true,force:true});}
 console.log('Optimized actual static artifact: data/order/globals/initialization/language/strict failure preservation passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
