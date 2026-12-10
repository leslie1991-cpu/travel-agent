const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('../itinerary-editor/node_modules/jsdom');
const html=fs.readFileSync(__dirname+'/../src/index.html','utf8');
const fn=name=>html.match(new RegExp('^(?:async )?function '+name+'\\([^]*?^\\}','m'))[0];
(async()=>{
 for(const lang of ['en','zh-Hans']){
  const dom=new JSDOM('<main id="panel"><button data-schedule-stop="stable-1" data-schedule-intent="time" aria-label="Edit lunch">Edit</button></main>',{url:'https://example.org/china/',runScripts:'outside-only'}),w=dom.window;
  w.document.documentElement.lang=lang;w.activeTrip={key:'china'};w.appManagedEndpoint=()=>null; // This fixture explicitly exercises the legacy Google editor.
 w.tripData={sections:{overview:{scheduleEditor:{endpoint:'https://script.google.com/macros/s/synthetic-family-editor-0001/exec'}}}};
  let refreshes=0;w.panel=w.document.getElementById('panel');w.local=(en,zh)=>lang==='en'?en:zh;w.lineIcon=()=>'<svg></svg>';w.refreshTripFeed=async force=>{assert.equal(force,true);refreshes++;assert.equal(w.document.querySelector('dialog'),null);assert.equal(w.panel.contains(w.document.activeElement),false,'Feed application must not be deferred by restored pencil focus');};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;w.panel.querySelector('button').focus();this.dispatchEvent(new w.Event('close'));};
  w.open=()=>{throw Error('Must not open another tab/window');};
  w.eval(fn('scheduleEditorUrl')+'\n'+fn('scheduleEditRecord')+'\n'+fn('openScheduleEditor'));
  const control=w.panel.querySelector('button');control.focus();w.openScheduleEditor(control);
  const popup=w.document.querySelector('dialog'),frame=popup.querySelector('iframe'),url=new URL(frame.src);
  assert.equal(popup.open,true);assert.equal(url.origin,'https://script.google.com');assert.equal(url.searchParams.get('embed'),'1');assert.equal(url.searchParams.get('stop'),'stable-1');assert.equal(url.searchParams.get('intent'),'time');assert.equal(url.searchParams.get('lang'),lang==='en'?'en':'zh');assert.equal(frame.title,'Edit lunch');assert.equal(refreshes,0,'Opening does not save or refresh');
  w.openScheduleEditor(control);assert.equal(w.document.querySelectorAll('dialog').length,1,'Repeated activation retains one popup');
  popup.querySelector('button').click();await new Promise(resolve=>setImmediate(resolve));assert.equal(refreshes,1);assert.equal(w.document.activeElement,control);
  w.openScheduleEditor(control);w.document.querySelector('dialog').close();await new Promise(resolve=>setImmediate(resolve));assert.equal(refreshes,2,'Dialog close cleanup uses the same feed refresh');
  control.dataset.scheduleStop='bad&id';w.openScheduleEditor(control);assert.equal(w.document.querySelector('dialog'),null);
  control.dataset.scheduleStop='stable-1';w.tripData.sections.overview.scheduleEditor.endpoint='https://evil.invalid/editor';w.openScheduleEditor(control);assert.equal(w.document.querySelector('dialog'),null,'Source endpoint validation is retained');
  assert.equal(w.location.href,'https://example.org/china/');dom.window.close();
 }
 const dom=new JSDOM('',{runScripts:'outside-only'}),w=dom.window;let release,fetches=0,prepared=0,applied=0;
 const state={busy:true,finished:new Promise(resolve=>{release=resolve;}),next:Infinity},context={trip:'china',endpoint:'https://example.org/feed',state};
 w.tripFeedContext=()=>context;w.updateFeedStatus=()=>{};w.decodeTripFeed=async reply=>reply;w.applyTripFeed=()=>{applied++;};w.AbortSignal=AbortSignal;
 // This isolated refresh journey uses already-prepared feed data; full managed composition has its own mount journeys.
 w.prepareManagedTripFeed=async(c,reply,{force})=>{assert.equal(c,context);assert.equal(force,true);prepared++;return reply;};
 w.fetch=async()=>{fetches++;return {ok:true,type:'cors',json:async()=>({checkedAt:new Date().toISOString()})};};w.eval(fn('refreshTripFeed'));
 const forced=w.refreshTripFeed(true);assert.equal(fetches,0,'Closing waits for the existing feed request');state.busy=false;release();await forced;assert.equal(fetches,1);assert.equal(applied,1);assert.equal(prepared,1);assert.equal(state.status,'ready');assert.equal(state.busy,false);dom.window.close();
 console.log('In-page schedule popup passed: bilingual framing, one modal, no navigation, validated identity/endpoint, close cleanup, focus return and refresh after an in-flight feed. DOM only; browser keyboard/layout unverified.');
})().catch(error=>{console.error(error);process.exitCode=1;});
