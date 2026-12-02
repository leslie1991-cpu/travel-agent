// Source/runtime smoke checks, not browser layout verification.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {build,fixture,records}=require('./build.cjs');
for(const layout of ['grouped','compact']){
 const html=build(layout),script=html.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\nreviewInit\(\);\s*$/,'');
 const nodes=new Map(),node=()=>({hidden:false,innerHTML:'',addEventListener(){},setAttribute(){},getAttribute(){},querySelectorAll(){return[];},classList:{add(){}}});
 const document={documentElement:{lang:'en',dataset:{}},getElementById:id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);},querySelectorAll:()=>[],querySelector:()=>node()};
 const context=vm.createContext({document,window:{matchMedia:()=>({matches:false})},URL,URLSearchParams,Intl,Date,setTimeout,clearTimeout,AbortSignal,console,fixture});
 vm.runInContext(script,context);
 vm.runInContext("tripData=fixture.trips.review;trip=tripData.days;activeTrip=fixture.registry[0];localDate='2026-12-02';",context);
 const before=JSON.stringify(fixture);
 for(const language of ['en','zh-Hans'])for(const theme of ['light','dark']){
  document.documentElement.lang=language;document.documentElement.dataset.theme=theme;
  vm.runInContext('reviewAttentionOnly=false',context);
  const all=vm.runInContext('reviewContent()',context);
  assert.doesNotMatch(all,/undefined|NaN/,'Prepared demo fields must render cleanly');
  assert.equal((all.match(/data-review-record=/g)||[]).length,11);
  for(const record of records)assert.ok(all.includes('id="booking-'+record.id+'"'));
  assert.equal((all.match(/class="review-missing-card"/g)||[]).length,6,'3 unbooked + 3 waiting; distinct text states');
  assert.equal((all.match(/class="flight-card|travel-doc flight-card/g)||[]).length,2);
  assert.match(all,/flight-missing/);assert.match(all,/disabled/);
  assert.ok(all.indexOf('section-flights')<all.indexOf('section-accommodation'));
  assert.ok(all.indexOf('section-transport')<all.indexOf('section-activities'));
  assert.ok(all.indexOf('review-secondary')>all.lastIndexOf('data-review-record'));
  assert.match(all,language==='en'?/Not on sale yet/:/尚未开售/);
  assert.match(all,language==='en'?/Not booked/:/尚未预订/);
  vm.runInContext('reviewAttentionOnly=true',context);
  const attention=vm.runInContext('reviewContent()',context);
  assert.equal((attention.match(/data-review-record=/g)||[]).length,3);
  for(const record of records)assert.equal(attention.includes('id="booking-'+record.id+'"'),record.action);
  assert.equal(JSON.stringify(fixture),before,'Rendering and filtering never mutate records');
 }
 assert.doesNotMatch(html,/\ninit\(\);\s*<\/script>/,'No production init/network/data refresh in review bootstrap');
 assert.ok(html.includes('Design review · sample data'));
 assert.ok(html.includes('border:1.5px dotted'));
}
console.log('Both mockups pass runtime/source checks in EN/ZH and light/dark: 11 unique records, category ordering, missing vs waiting states, approved flight slots, attention filter, unchanged fixtures. No browser geometry claim.');
