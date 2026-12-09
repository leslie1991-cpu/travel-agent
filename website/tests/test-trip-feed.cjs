const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs');
const {prepare,response}=require('../scripts/trip-feed.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const rows=copy(snapshot().example),endpoint='https://script.google.com/macros/s/syntheticTripFeedDeployment12345678/exec';
const overview=rows.find(row=>row[11]==='overview'),config=JSON.parse(overview[12]);config.dataFeed={endpoint};overview[12]=JSON.stringify(config);
const baseline={trips:{example:importTrip(rows,'example')}};
const frozen=JSON.stringify(rows),candidate=prepare(rows,'example',baseline,true);
assert.equal(JSON.stringify(rows),frozen);assert.equal(candidate.source.trips.example.sections.bookings.hotel.roomCount,2);
assert.equal(candidate.data.sections.bookings.hotel.roomCount,undefined);assert.equal(candidate.data.sections.bookings.hotel.voucher,undefined);
assert.equal(candidate.data.sections.bookings.paymentReceipts,undefined);
assert.ok(candidate.data.sections.bookings.flights[0].travellers[0].seat);
assert.doesNotMatch(JSON.stringify(candidate.data),/private-metadata|PRIVATE-RECEIPT|private-voucher|confirmationEmail/);
assert.throws(()=>prepare(rows,'example',baseline,false),'Public flight details need explicit source-service authorization');
assert.throws(()=>prepare(rows,'example',null,true));
const updated=copy(rows);updated.find(row=>/^2099-/.test(row[0]))[9]+=' Added unique operational detail.';
const changed=prepare(updated,'example',baseline,true);assert.notEqual(changed.revision,candidate.revision);
const stateTime=new Date().toISOString();
const state={v:1,trip:'example',source:candidate.source,data:candidate.data,revision:candidate.revision,checkedAt:stateTime,changedAt:stateTime,publicFlightDetails:true};
assert.throws(()=>response({...state,changedAt:new Date(Date.parse(stateTime)+1).toISOString()},'example'),/timestamp order/,'A later change timestamp still fails strict production validation');
assert.deepEqual(response(state,'example',state.revision).unchanged,true);
assert.equal(response(state,'example',state.revision).data,undefined);
const publicReply=response(state,'example');assert.ok(publicReply.data);assert.equal(publicReply.source,undefined);
const unknown=copy(rows),booking=unknown.find(row=>row[11]==='bookings'),bookings=JSON.parse(booking[12]);bookings.unknown='PRIVATE_ERROR_SENTINEL';booking[12]=JSON.stringify(bookings);
assert.throws(()=>prepare(unknown,'example',baseline,true));
const lost=copy(rows);lost.find(row=>row[11]==='route 2099-01-02')[12]=JSON.stringify({stops:[]});assert.throws(()=>prepare(lost,'example',baseline,true));
for(const cost of [{},null,{currency:'SGD',totalMinor:-1,travellers:4,nights:1}]){
 const bad=copy(rows),r=bad.find(row=>row[11]==='stays'),stays=JSON.parse(r[12]);stays['Example Hotel'].cost=cost;r[12]=JSON.stringify(stays);assert.throws(()=>prepare(bad,'example',baseline,true));
}
for(const feed of [{endpoint,token:'private'},{endpoint:'https://example.org/'},{}]){
 const bad=copy(rows),r=bad.find(row=>row[11]==='overview'),o=JSON.parse(r[12]);o.dataFeed=feed;r[12]=JSON.stringify(o);assert.throws(()=>prepare(bad,'example',baseline,true));
}

// Exercise the real generated validator without Node APIs, then the deployed
// handler boundary with fake Google storage. No real source or writes involved.
execFileSync(process.execPath,[path.resolve(__dirname,'../trip-feed/build.cjs')],{stdio:'pipe'});
const context=vm.createContext({Intl,Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,value)=>[...crypto.createHash('sha256').update(value).digest()]}});
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../trip-feed/generated/Validators.gs'),'utf8'),context);
assert.deepEqual(copy(context.TripFeed.prepare(copy(rows),'example',copy(baseline),true)),copy(candidate));
let liveRows=copy(rows),stored=copy(state),writes=0,locked=false;
const props={FEED_TRIPS:JSON.stringify({example:'synthetic-workbook-id-123456'}),FEED_FILES:JSON.stringify({example:'private-state-file'}),FEED_PUBLIC_FLIGHT_DETAILS:'true'};
context.PropertiesService={getScriptProperties:()=>({getProperty:key=>props[key]})};
context.Sheets={Spreadsheets:{Values:{get:(id,range)=>{
 if(range==="'Trip Registry'!A:G")return{values:[snapshot().registry[0],['example','TEST','Example','示例','','UTC','synthetic-workbook-id-123456']]};
 assert.equal(id,'synthetic-workbook-id-123456');assert.equal(range,"'Website Data'!A:AF");return{values:copy(liveRows)};
}}}};
context.DriveApp={Access:{PRIVATE:'private'},getFileById:id=>{assert.equal(id,'private-state-file');return{getSharingAccess:()=> 'private',getBlob:()=>({getDataAsString:()=>JSON.stringify(stored)}),setContent:value=>{stored=JSON.parse(value);writes++;}};}};
context.LockService={getScriptLock:()=>({tryLock:()=>!locked,releaseLock(){}})};
context.ContentService={MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})};
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../trip-feed/Code.gs'),'utf8'),context);
const get=extra=>JSON.parse(context.doGet({parameter:{v:'1',trip:'example',...extra}}).text);
assert.equal(get().ok,true);assert.equal(writes,0,'Fresh durable state is reused without writing source');
stored.checkedAt='2000-01-01T00:00:00Z';liveRows=updated;
assert.equal(get().data.days[0].stops[0].note.endsWith('Added unique operational detail.'),true);assert.equal(writes,1);
stored.checkedAt='2000-01-01T00:00:00Z';liveRows=unknown;const beforeFailure=JSON.stringify(stored);
assert.deepEqual(get(),{v:1,ok:false,error:'validation_blocked'});assert.equal(JSON.stringify(stored),beforeFailure,'Invalid source retains the full-source and public last good state');
assert.doesNotMatch(JSON.stringify(get()),/PRIVATE_ERROR_SENTINEL|unknown|Workbook/);
assert.equal(get({workbook:'arbitrary'}).error,'invalid_request');assert.equal(get({trip:'unknown'}).error,'not_configured');
locked=true;assert.equal(get().error,'busy');locked=false;

// Client transport/contract tests run the real shipped functions. Applying a
// render is separated so these tests do not pretend to certify browser layout.
const template=fs.readFileSync(path.resolve(__dirname,'../src/index.html'),'utf8');
const script=template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n');
// Explicit Refresh goes through the draft coordinator, which decides whether
// to sync a batch or read the current feed. It must never discard local edits.
const reloadBinding=template.slice(template.indexOf("  const reload=document.getElementById('reload-page');"),template.indexOf("  document.getElementById('language').addEventListener('click',changeLanguage);"));
for(const configured of [false,true]){
 let click,reloads=0,syncs=0,financeRefreshes=0;
 const control={addEventListener:(type,handler)=>{assert.equal(type,'click');click=handler;}};
 vm.runInNewContext(reloadBinding,{document:{getElementById:id=>{assert.equal(id,'reload-page');return control;}},lineIcon:()=>'',location:{reload:()=>reloads++},view:'day',managedContentReady:()=>true,expenseController:null,tripFeedContext:()=>configured?{}:null,syncScheduleDrafts:()=>syncs++,refreshFinance:force=>{assert.equal(force,true);financeRefreshes++;},updateScheduleDraftStatus(){}});
 assert.equal(typeof click,'function');click();assert.equal(syncs,1,'Refresh uses the draft coordinator for either source mode');assert.equal(financeRefreshes,1,'Refresh requests current PRISM totals alongside source coordination');assert.equal(reloads,0,'Refresh must not discard local edits by reloading');
}

const element=()=>({addEventListener(){},querySelectorAll:()=>[],classList:{add(){},toggle(){}}});
const browser=vm.createContext({document:{documentElement:{lang:'en'},getElementById:element,querySelectorAll:()=>[],querySelector:()=>null},window:{matchMedia:()=>({matches:false})},localStorage:{getItem:()=>null},URL,URLSearchParams,Intl,Date,AbortSignal,TextEncoder,Uint8Array,crypto:crypto.webcrypto,setTimeout,clearTimeout});
vm.runInContext(script,browser);browser.fixture=candidate.data;vm.runInContext("tripData=fixture;trip=fixture.days;activeTrip={key:'example'};",browser);
const c=browser.tripFeedContext();
async function main(){
 assert.equal(await browser.tripFeedDigest(copy(candidate.data)),digest(candidate.data));
 await browser.decodeTripFeed(publicReply,c);
 for(const mutate of [r=>{r.contract=2;},r=>{r.trip='wrong';},r=>{r.revision='0'.repeat(64);},r=>{r.raw=baseline;},r=>{r.data.days=[];}]){const bad=copy(publicReply);mutate(bad);await assert.rejects(()=>browser.decodeTripFeed(bad,c));}
 await assert.rejects(()=>browser.decodeTripFeed({...publicReply,data:undefined,unchanged:true},c));
 c.state.revision=candidate.revision;await browser.decodeTripFeed(response(state,'example',state.revision),c);
 const apply=browser.applyTripFeed,priorTrip=browser.fixture;
 browser.document.querySelector=()=>({open:true});
 apply(c,publicReply);assert.equal(c.state.pending,publicReply,'An open dialog defers data replacement');
 assert.equal(vm.runInContext('tripData',browser),priorTrip);
 browser.document.querySelector=()=>null;c.state.pending=null;
 const livePanel=vm.runInContext('panel',browser);livePanel.contains=()=>true;
 browser.document.activeElement={matches:()=>true};apply(c,publicReply);
 assert.equal(c.state.pending,publicReply,'Do not replace a focused keyboard interaction');
 browser.document.activeElement=null;livePanel.contains=()=>false;c.state.pending=null;
 let calls=0,release;const gate=new Promise(resolve=>{release=resolve;});
 // This transport fixture has already validated the reply; managed authority
 // composition is covered by the actual-template mount journeys.
 browser.prepareManagedTripFeed=async(context,reply,{force})=>{assert.equal(context.trip,'example');assert.equal(force,true);return reply;};
 browser.fetch=async()=>{calls++;await gate;return{ok:true,type:'cors',json:async()=>response(state,'example',state.revision)};};
 browser.applyTripFeed=()=>{};
 const request=browser.refreshTripFeed(true),forced=browser.refreshTripFeed(true);assert.equal(calls,1,'No overlapping feed requests');release();await Promise.all([request,forced]);assert.equal(calls,2,'Explicit Refresh waits for the active read, then gets a fresh response');
 browser.fetch=async()=>({ok:true,type:'cors',json:async()=>({v:1,ok:false,error:'validation_blocked'})});
 await browser.refreshTripFeed(true);assert.equal(c.state.status,'blocked');assert.equal(c.state.revision,candidate.revision);
 console.log('Trip feed passed: shared validator bundle, strict source/export/privacy, full-source preservation, durable last-good retention, safe errors, source-only metadata exclusions, protocol/digest validation and client concurrency. Google deployment and rendered browser activation remain unverified.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
