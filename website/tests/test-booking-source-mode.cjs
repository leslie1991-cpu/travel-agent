'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {parseBookingSourceMode,resolveBookingSourceMode}=require('../scripts/booking-source-mode.cjs');
const root=path.resolve(__dirname,'..');
const feedText=fs.readFileSync(path.join(root,'table-feed/BookingAuthority.gs'),'utf8');
const editorText=fs.readFileSync(path.join(root,'itinerary-editor/Code.gs'),'utf8');
const properties={};let fetches=0,verifications=0;
const projection={trip:'japan',sourceBinding:{workbook:'synthetic-workbook'}};
const feed=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:key=>properties[key]??null})},UrlFetchApp:{fetch:(url,options)=>{fetches++;assert.equal(url,'https://go.emilie-travel.workers.dev/api/internal/bookings/trips/japan/source');assert.equal(options.followRedirects,false);assert.equal(options.headers.Authorization,'Bearer '+'1'.repeat(64));return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(projection),getBlob:()=>({getBytes:()=>Buffer.from(JSON.stringify(projection))})};}},TableFeed:{bookingVerify:()=>verifications++}});
vm.runInContext(feedText,feed);
const editor=vm.createContext({});vm.runInContext(editorText,editor);
editor.editorScheduleAccess_=()=>({getProperty:key=>properties[key]??null});
editor.editorImmediateEnabled_=()=>true;editor.editorProtectedTabs_=()=>[];
const normalize=value=>JSON.parse(JSON.stringify(value));
let passed=0;
function run(name,fn){fn();passed++;console.log('PASS '+name);}
const config=JSON.stringify({v:1,trips:{japan:'d1',china:'native',penang7:'d1'}});
const resolvers=[resolveBookingSourceMode,feed.tableBookingResolveMode_,editor.editorBookingResolveMode_];
const parsers=[parseBookingSourceMode,feed.tableBookingParseMode_,editor.editorBookingParseMode_];
run('Node, feed and standalone editor parser implementations remain identical',()=>{
 const body=(fn)=>fn.toString().replace(/(?:tableBooking|editorBooking)ParseMode_/g,'parseBookingSourceMode').replace(/(?:tableBooking|editorBooking)ResolveMode_/g,'resolveBookingSourceMode');
 for(const parser of parsers.slice(1))assert.equal(body(parser),body(parsers[0]));
 for(const resolve of resolvers.slice(1))assert.equal(body(resolve),body(resolvers[0]));
});
run('inactive existing configuration remains Sheets and legacy d1 preserves non-China synthetic routes',()=>{
 for(const resolve of resolvers){for(const raw of [undefined,null,'','sheets'])assert.equal(resolve(raw,'example'),'sheets');assert.equal(resolve('d1','example'),'d1');assert.equal(resolve('d1','japan'),'d1');assert.throws(()=>resolve('d1','china'),/config/);}
});
run('per-trip config selects canonical routes and defaults omitted known trips to Sheets',()=>{
 for(const resolve of resolvers){assert.equal(resolve(config,'japan'),'d1');assert.equal(resolve(config,'china'),'native');assert.equal(resolve(config,'penang7'),'d1');assert.equal(resolve('{"v":1,"trips":{"japan":"sheets"}}','china'),'sheets');assert.equal(resolve({v:1,trips:{china:'native'}},'china'),'native');assert.throws(()=>resolve(config,'penang'),/invalid/);assert.throws(()=>resolve(config,'example'),/invalid/);}
 for(const parse of parsers)assert.deepEqual(normalize(parse(config)),{v:1,trips:{japan:'d1',china:'native',penang7:'d1'},legacy:null});
});
run('whole configuration is strict even when corruption is on an unselected trip',()=>{
 const invalid=['unknown','{"v":1,"trips":{"china":"d1"}}','null','[]','{}','true','1','{"v":1,"trips":{},"extra":true}','{"v":2,"trips":{}}','{"v":1,"trips":[]}','{"v":1,"trips":null}','{"v":1,"trips":{"japan":"d1","china":"typo"}}','{"v":1,"trips":{"penang":"d1"}}','{"v":1,"trips":{"unknown":"native"}}','{"v":1,"trips":{"__proto__":"d1"}}'];
 for(const raw of invalid)for(const resolve of resolvers)assert.throws(()=>resolve(raw,'japan'),/config/);
 for(const trip of ['',null,'JAPAN','china/../japan'])for(const resolve of resolvers)assert.throws(()=>resolve(config,trip),/invalid/);
});
run('native and malformed feed selection fails before token, verification or transport access',()=>{
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"china":"d1"}}';
 assert.throws(()=>feed.tableBookingRead_('china','synthetic-workbook'),/config/);
 properties.TABLE_BOOKING_AUTHORITY=config;
 assert.throws(()=>feed.tableBookingRead_('china','synthetic-workbook'),/native/);
 properties.TABLE_BOOKING_AUTHORITY='d1';assert.throws(()=>feed.tableBookingRead_('china','synthetic-workbook'),/config/);
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"japan":"sheets","china":"bad"}}';assert.throws(()=>feed.tableBookingRead_('japan','synthetic-workbook'),/config/);
 assert.equal(fetches,0);assert.equal(verifications,0);
});
run('Sheets mode performs no request; selected d1 retains fixed-origin strict transport',()=>{
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"china":"native"}}';assert.equal(feed.tableBookingRead_('japan','synthetic-workbook'),null);assert.equal(fetches,0);
 properties.TABLE_BOOKING_AUTHORITY=config;assert.throws(()=>feed.tableBookingRead_('japan','synthetic-workbook'),/config/);
 properties.TABLE_BOOKING_SOURCE_READ_TOKEN='1'.repeat(64);
 assert.deepEqual(normalize(feed.tableBookingRead_('japan','synthetic-workbook')),projection);assert.equal(fetches,1);assert.equal(verifications,1);
 assert.throws(()=>feed.tableBookingRead_('japan','wrong-workbook'),/stale/);
});
run('editor fences only selected trip while malformed whole config and legacy China remain closed',()=>{
 properties.EDITOR_GRID_POLICY='coordinator-only';
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"china":"native"}}';
 editor.editorImmediateGuard_({trip:'japan'});editor.editorImmediateGuard_({trip:'penang7'});
 for(const phase of ['prepare','commit','undo'])assert.throws(()=>editor.editorImmediateGuard_({trip:'china'}),/dependency and Undo support/);
 properties.TABLE_BOOKING_AUTHORITY=config;assert.throws(()=>editor.editorImmediateGuard_({trip:'japan'}),/dependency and Undo support/);
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"china":"typo"}}';assert.throws(()=>editor.editorImmediateGuard_({trip:'japan'}),/config/);
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"china":"d1"}}';assert.throws(()=>editor.editorImmediateGuard_({trip:'japan'}),/config/);
 properties.TABLE_BOOKING_AUTHORITY='d1';assert.throws(()=>editor.editorImmediateGuard_({trip:'china'}),/config/);
 properties.TABLE_BOOKING_AUTHORITY='sheets';editor.editorImmediateGuard_({trip:'china'});
});
run('existing immediate and protection guards remain required on unselected trips',()=>{
 properties.TABLE_BOOKING_AUTHORITY='{"v":1,"trips":{"china":"native"}}';properties.EDITOR_GRID_POLICY='';assert.throws(()=>editor.editorImmediateGuard_({trip:'japan'}),/not activated/);
 properties.EDITOR_GRID_POLICY='coordinator-only';editor.editorProtectedTabs_=()=>['Plan'];
 assert.throws(()=>editor.editorImmediateGuard_({trip:'japan',book:{getSheetByName:()=>null}}),/coordinator protection/);
 assert.throws(()=>editor.editorImmediateGuard_({trip:'japan',structural:true}),/Structural protection guard/);
});
console.log(JSON.stringify({suite:'booking-source-mode',passed,networkCalls:0,sourceWrites:0}));
