// Synthetic planning choices and privacy boundaries. No network or Google writes.
const assert=require('node:assert/strict');
const engine=require('../src/schedule-options.js');
const {digest}=require('../scripts/itinerary-diff.cjs');
const {load}=require('../scripts/build-cloudflare.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const dates=['2099-01-01','2099-01-02','2099-01-03'];
let checks=0;
function test(label,run){run();checks++;}
function makeTrip(){
 const days=dates.map((date,index)=>({date,title:index===1?'Destination city':'Example city',stops:[]}));
 const route=Object.fromEntries(dates.map(date=>[date,{stops:[],journey:[]}]))
 const data={days,sections:{route,arrival:{}}};
 const add=(day,id,title,type,start,minutes,extra={})=>{const canonical={id,title,type};days[day].stops.push(canonical);const overlay={sourceId:id,sourceOrder:days[day].stops.length,timing:{start,minutes},...extra};route[dates[day]].stops.push(overlay);return overlay;};
 add(0,'day1-breakfast','Breakfast','Food','08:00',45,{meal:'breakfast'});
 add(0,'day1-garden','Garden','Visit','09:30',45);
 add(0,'day1-lunch','Lunch','Food','12:00',60,{meal:'lunch'});
 add(1,'breakfast','Breakfast and check-out','Food','08:00',45,{meal:'breakfast'});
 add(1,'hill','Hill before the train','Attraction','09:30',45);
 add(1,'station-transfer','Station transfer','Transit','10:15',150);
 add(1,'new-city-temple','Temple in destination city','Attraction','15:00',45);
 add(1,'dinner','Dinner','Food','18:00',90,{meal:'dinner'});
 add(2,'day3-breakfast','Breakfast','Food','08:00',45,{meal:'breakfast'});
 add(2,'day3-museum','Museum','Attraction','10:00',60);
 add(2,'day3-dinner','Dinner','Food','18:00',90,{meal:'dinner'});
 route[dates[1]].journey.push({id:'hotel-to-hill',placement:'before',sourceOrder:2,suggestedStart:'08:45'});
 return data;
}
function makeModel(data){
 const fixed=['breakfast','station-transfer','day1-breakfast','day3-breakfast'];
 const model={v:1,publicRevision:digest(data),sourceRevision:'b'.repeat(64),actorKey:'private-actor',history:[{actor:'private@example.invalid'}],evidenceMode:'planning',fixed,
  rules:{privateSource:'private-rule-graph'},stops:engine.records(data).map(record=>({id:record.id,title:record.title,canEdit:!fixed.includes(record.id),kind:fixed.includes(record.id)?(record.id==='station-transfer'?'transfer':'fixed'):record.meal??'flexible',minimumMinutes:1,
   windows:[{date:record.date,start:'00:00',end:record.id==='hill'?'12:45':'23:59'}]}))};
 return model;
}
function metadata(data,model=makeModel(data)){return engine.project(model,data,'example',digest(data),digest(engine.identity(data)));}
function stop(data,id){return engine.records(data).find(record=>record.id===id);}
function overlay(data,id){for(const route of Object.values(data.sections.route)){const result=route.stops.find(record=>record.sourceId===id);if(result)return result;}throw Error('Missing synthetic stop');}

test('Per-stop windows override misleading overnight day titles',()=>{
 const data=makeTrip(),options=metadata(data),result=engine.choices(data,options,'hill',45);
 assert.equal(result.status,'ready');assert.deepEqual(result.dates.map(day=>day.date),[dates[1]],'No earlier day or later city is invented');
 assert.deepEqual(result.dates[0].times,['09:30'],'Breakfast, 45-minute inbound travel and train transfer leave only the existing slot');
 assert.equal(result.dates[0].valid('09:15'),false,'Do not discard the existing pickup/travel allowance');
 assert.equal(result.dates[0].valid('10:00'),false,'The visit cannot overlap the onward transfer');
 assert.equal(result.dates[0].valid('13:00'),false,'The Fuzhou presence window ends before destination-city sightseeing');
});
test('An earlier morning anchor creates an earlier slot without changing the train',()=>{
 const base=makeTrip(),data=copy(base);overlay(data,'breakfast').timing.start='07:30';
 const result=engine.choices(data,metadata(base),'hill',45,base);
 assert.ok(result.dates[0].times.includes('09:00'),'Earlier breakfast preserves the same 45-minute travel allowance');
 assert.equal(result.dates[0].valid('08:45'),false);assert.equal(result.dates[0].valid('10:00'),false);
 assert.deepEqual(overlay(data,'station-transfer').timing,overlay(base,'station-transfer').timing);
});
test('Local skips create gaps and restoring the stop occupies them again',()=>{
 const base=makeTrip(),data=copy(base),model=makeModel(base),rule=model.stops.find(record=>record.id==='new-city-temple');
 rule.windows=[{date:dates[2],start:'08:45',end:'18:00'}];const options=metadata(base,model);
 assert.equal(engine.choices(data,options,'new-city-temple',45,base).dates[0].times.includes('10:00'),false);
 overlay(data,'day3-museum').scheduleState={skipped:true};
 assert.equal(engine.choices(data,options,'new-city-temple',45,base).dates[0].times.includes('10:00'),true);
 overlay(data,'day3-museum').scheduleState={skipped:false};
 assert.equal(engine.choices(data,options,'new-city-temple',45,base).dates[0].times.includes('10:00'),false);
});
test('An insertion does not borrow a different directed travel interval',()=>{
 const data=makeTrip(),model=makeModel(data);model.stops.find(record=>record.id==='new-city-temple').windows=[{date:dates[2],start:'08:45',end:'18:00'}];
 data.sections.route[dates[2]].journey.push({id:'hotel-to-museum',placement:'before',sourceOrder:2,suggestedStart:'09:00'});model.publicRevision=digest(data);
 const result=engine.choices(data,metadata(data,model),'new-city-temple',45);
 assert.equal(result.dates[0].times.includes('09:00'),true,'The new temple→museum leg cannot inherit the different breakfast→museum allowance');
 const breakfast=model.stops.find(record=>record.id==='day3-breakfast');breakfast.canEdit=true;breakfast.kind='flexible';model.fixed=model.fixed.filter(id=>id!==breakfast.id);
 const retained=engine.choices(data,metadata(data,model),breakfast.id,45);
 assert.equal(retained.dates[0].valid('09:00'),false,'Moving the original breakfast predecessor still retains its prepared60m museum approach');
 assert.equal(retained.dates[0].valid('08:00'),true);
});
test('A shorter morning visit is discoverable without skipping the hill or moving departure',()=>{
 const data=makeTrip(),before=JSON.stringify(data),model=makeModel(data),rule=model.stops.find(record=>record.id==='day1-garden');
 rule.windows.push({date:dates[1],start:'08:45',end:'10:15'});const options=metadata(data,model);
 const full=engine.choices(data,options,rule.id,60).dates.find(day=>day.date===dates[1]);
 const shorter=engine.choices(data,options,rule.id,45).dates.find(day=>day.date===dates[1]);
 assert.deepEqual(full.times,[],'A full60m visit cannot overlap the retained09:30hill');
 assert.ok(shorter.times.includes('08:45'),'The separate unknown visit→hill leg does not borrow hotel→hill45m');
 assert.equal(shorter.valid('09:00'),false,'Shortening cannot erase the hill occupancy');
 assert.equal(shorter.valid('10:15'),false,'Departure remains a fixed barrier');
 assert.equal(JSON.stringify(data),before,'Discovering a shorter option never skips or moves another stop');
});
test('Manual time entry preserves the prepared inbound interval for the first stop',()=>{
 const data=makeTrip();data.days[0].stops=data.days[0].stops.filter(record=>record.id!=='day1-breakfast');data.sections.route[dates[0]].stops=data.sections.route[dates[0]].stops.filter(record=>record.sourceId!=='day1-breakfast');data.sections.route[dates[0]].stops.forEach((record,index)=>record.sourceOrder=index+1);
 data.sections.route[dates[0]].journey.push({id:'hotel-to-first-visit',placement:'before',sourceOrder:1,suggestedStart:'09:00'});
 const result=engine.choices(data,metadata(data),'day1-garden',45);
 assert.equal(result.dates[0].valid('09:15'),false,'A manual time cannot shorten the first retained 30-minute inbound trip');
 assert.equal(result.dates[0].valid('09:30'),true);
});
test('Only same-city prepared dates appear, in itinerary order',()=>{
 const data=makeTrip(),model=makeModel(data),rule=model.stops.find(record=>record.id==='new-city-temple');
 rule.windows=[{date:dates[2],start:'08:45',end:'18:00'},{date:dates[1],start:'12:45',end:'23:59'}];
 const result=engine.choices(data,metadata(data,model),'new-city-temple',45);
 assert.deepEqual(result.dates.map(day=>day.date),[dates[1],dates[2]]);assert.ok(result.dates.every(day=>day.times.length));assert.ok(!result.dates.some(day=>day.date===dates[0]));
});
test('An earlier prepared city day is offered when a real gap fits',()=>{
 const data=makeTrip(),before=JSON.stringify(data),model=makeModel(data),rule=model.stops.find(record=>record.id==='hill');
 rule.windows.unshift({date:dates[0],start:'08:45',end:'17:00'});
 const result=engine.choices(data,metadata(data,model),'hill',45);
 assert.deepEqual(result.dates.map(day=>day.date),[dates[0],dates[1]],'Earlier Day1 is allowed only after its city window is explicitly prepared');
 assert.ok(result.dates[0].times.includes('11:00'),'A 45-minute gap exists between the existing garden and lunch');
 assert.equal(result.dates[0].valid('10:15'),false,'An earlier-city-day insertion retains the selected visit’s prepared45m inbound allowance');
 assert.equal(result.dates[0].valid('12:00'),false,'Earlier-day options still protect lunch');
 assert.deepEqual(result.dates[1].times,['09:30']);assert.equal(JSON.stringify(data),before,'Computing options never moves the stop or its neighbors');
});
test('Meals remain on their own day and fixed transport is unavailable',()=>{
 const data=makeTrip(),model=makeModel(data),dinner=model.stops.find(record=>record.id==='dinner');
 dinner.windows.push({date:dates[2],start:'16:00',end:'22:00'});
 const options=metadata(data,model);
 assert.deepEqual(engine.choices(data,options,'dinner',60).dates.map(day=>day.date),[dates[1]]);
 assert.deepEqual(engine.choices(data,options,'station-transfer',30),{status:'fixed',dates:[]});model.stops.find(record=>record.id==='station-transfer').canEdit=true;assert.equal(metadata(data,model).stops.find(record=>record.id==='station-transfer').canEdit,false,'The fixed source list overrides a conflicting editable flag');
 model.stops.find(record=>record.id==='hill').canEdit=false;
 assert.equal(engine.choices(data,metadata(data,model),'hill',45).status,'fixed');
});
test('Duration and missing rule states never invent a usable choice',()=>{
 const data=makeTrip(),model=makeModel(data);model.stops.find(record=>record.id==='hill').minimumMinutes=20;const options=metadata(data,model);
 for(const duration of [0,19,1440,1.5,NaN])assert.equal(engine.choices(data,options,'hill',duration).status,'duration');
 assert.deepEqual(engine.choices(data,options,'unknown',30),{status:'unavailable',dates:[]});
 assert.deepEqual(engine.choices(data,{...options,stops:[]},'hill',30),{status:'unavailable',dates:[]});
 assert.deepEqual(engine.choices(data,options,'hill',120).dates[0].times,[],'No 120-minute gap exists before station transfer');
});
test('Projection publishes a strict allowlist and leaves source model immutable',()=>{
 const data=makeTrip(),model=makeModel(data),before=JSON.stringify(model);
 model.stops[0].windows[0].privateEvidence='private@example.invalid';
 model.stops.push({id:'private-source-only',canEdit:true,kind:'flexible',minimumMinutes:1,windows:[{date:dates[0],start:'00:00',end:'23:59'}],actor:'private@example.invalid'});
 const source=JSON.stringify(model),options=metadata(data,model),json=JSON.stringify(options);
 assert.deepEqual(Object.keys(options).sort(),['evidenceMode','identityDigest','publicRevision','stops','trip','v']);
 for(const item of options.stops)assert.deepEqual(Object.keys(item).sort(),['canEdit','id','kind','minimumMinutes','windows']);
 assert.doesNotMatch(json,/private@example|private-actor|private-source-only|sourceRevision|history|actor|rules|privateEvidence/);
 assert.equal(JSON.stringify(model),source,'Projection must not mutate private source data');assert.notEqual(source,before,'Synthetic input deliberately includes source-only fields');
 assert.equal(engine.validate(options,data,'example'),true);assert.throws(()=>engine.project(model,data,'example','0'.repeat(64),digest(engine.identity(data))),/match public itinerary/);
});
test('Unexpected fields and invalid rule records are rejected',()=>{
 const data=makeTrip(),valid=metadata(data);
 for(const mutate of [v=>v.actor='private@example.invalid',v=>v.stops[0].history=[],v=>v.stops[0].windows[0].source='private',v=>v.stops[0].windows[0].date=dates[2]+'T00:00Z',v=>v.stops[0].minimumMinutes=0,v=>v.stops.push(copy(v.stops[0])),v=>v.stops[0].id='unknown',v=>v.identityDigest='bad']){
  const invalid=copy(valid);mutate(invalid);assert.equal(engine.validate(invalid,data,'example'),false);
 }
 assert.equal(engine.validate(valid,data,'another-trip'),false);
});
test('Identity binding survives time edits and day moves but detects record/scope changes',()=>{
 const data=makeTrip(),identity=digest(engine.identity(data)),timed=copy(data);overlay(timed,'hill').timing.start='09:15';overlay(timed,'hill').scheduleState={skipped:true};assert.equal(digest(engine.identity(timed)),identity);
 const moved=copy(data),from=moved.days[1],to=moved.days[2],canonical=from.stops.find(record=>record.id==='new-city-temple'),card=overlay(moved,'new-city-temple');
 from.stops=from.stops.filter(record=>record.id!==canonical.id);moved.sections.route[from.date].stops=moved.sections.route[from.date].stops.filter(record=>record.sourceId!==canonical.id);to.stops.push(canonical);moved.sections.route[to.date].stops.push(card);
 assert.equal(digest(engine.identity(moved)),identity,'A supported day move does not require a code deployment');
 for(const mutate of [d=>d.days[1].stops.find(record=>record.id==='hill').type='Transit',d=>overlay(d,'hill').sourceId='changed-id',d=>d.days.pop()]){const changed=copy(data);mutate(changed);assert.notEqual(digest(engine.identity(changed)),identity);}
});

async function testBuilder(){
 const {snapshot}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs');
 const feedEndpoint='https://script.google.com/macros/s/synthetic_schedule_options_feed_0001/exec',editorEndpoint='https://script.google.com/macros/s/synthetic_schedule_options_editor_0001/exec';
 const data=projectExport({trips:{example:importTrip(snapshot().example,'example')}}).trips.example;
 data.sections.overview.dataFeed={endpoint:feedEndpoint};data.sections.overview.scheduleEditor={endpoint:editorEndpoint};
 const model=makeModel(data),now=()=>new Date().toISOString(),seen=[];
 const catalog={v:1,ok:true,checkedAt:now(),registry:[{key:'example',code:'TEST1',name:'Example',nameZh:'示例',flag:'',timezone:'Asia/Tokyo',href:'/'}],pastTrips:[]};
 async function run(changedModel){return load(feedEndpoint,{fetchImpl:async(url,options={})=>{
  const parsed=new URL(url);let reply;
  if(options.method==='POST'){
   assert.equal(parsed.origin+parsed.pathname,editorEndpoint);assert.deepEqual(JSON.parse(options.body),{v:1,action:'getEditor',trip:'example'});seen.push('read-only-options');reply={v:1,ok:true,result:changedModel??model};
  }else if(parsed.searchParams.has('catalog')){seen.push('catalog');reply=catalog;}else{seen.push('trip');const checkedAt=now();reply={v:1,ok:true,contract:1,trip:'example',checkedAt,changedAt:checkedAt,revision:digest(data),data};}
  return {ok:true,headers:{get:()=>null},text:async()=>JSON.stringify(reply)};
 }});}
 const result=await run();assert.deepEqual(seen,['catalog','trip','read-only-options','catalog']);assert.equal(result.scheduleOptions.trips.example.publicRevision,digest(data));assert.doesNotMatch(JSON.stringify(result.scheduleOptions),/sourceRevision|actorKey|history|private@example/);
 const stale=copy(model);stale.publicRevision='0'.repeat(64);await assert.rejects(run(stale),/match public itinerary/);checks++;
}
(async()=>{await testBuilder();console.log('Public schedule options passed: '+checks+' synthetic journeys covering city/departure windows, existing travel allowance, local gaps, fixed/meals, duration, immutable allowlist, identity refresh and read-only build binding.');})().catch(error=>{console.error(error);process.exitCode=1});
