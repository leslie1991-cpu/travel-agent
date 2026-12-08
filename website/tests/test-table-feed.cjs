const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const copy=value=>JSON.parse(JSON.stringify(value));
const {dummy}=require('../scripts/trip-workbook-dummy.cjs'),users=require('../scripts/registry-users.cjs'),contract=require('../scripts/trip-template-contract.cjs'),feed=require('../scripts/table-feed.cjs');
const staged=users.stage(dummy().tabs),tabs=staged.tabs,shared=staged.shared;
require('../scripts/trip-workbook-backups.cjs').addBackups(tabs);
tabs['Flight services']=[contract.extensions['Flight services'],['flight-out','https://example.org/check-in']];
tabs['Lunch Choices']=[contract.extensions['Lunch Choices'],['','Local','本地菜','Noodles','面食','event-2-3-all','example-cafe','choice-cafe'],['','Grill','烧烤','Grilled dishes','烧烤菜品','event-2-3-all','example-grill','choice-grill']];
tabs['Trip setup'].find(row=>row[0]==='Source format')[1]=contract.version;
tabs['Place coordinates']=[contract.extensions['Place coordinates'],
 ['example-hotel','1.30','103.80','synthetic','https://example.org/fictional-coordinates'],
 ['garden-hotel','1.29','103.83','synthetic','https://example.org/fictional-coordinates'],
 ['example-museum','1.32','103.82','synthetic','https://example.org/fictional-coordinates'],
 ['example-park','1.34','103.84','synthetic','https://example.org/fictional-coordinates']];
tabs['Plan origins']=[contract.extensions['Plan origins'],...tabs.Plan.slice(1).map(row=>[row[12],row[0]])];
const options={publicFlightDetails:true,now:Date.parse('2026-12-03T10:00:02Z')};
const envelope=(t=tabs,s=shared,time='2026-12-03T10:00:00Z')=>({v:1,trip:'demo',tabs:t,sharedProfiles:s,retrievedAt:time});
const first=envelope(),second=envelope(tabs,shared,'2026-12-03T10:00:01Z'),frozen=JSON.stringify(first),baseline=feed.read(first,options);
const result=feed.prepare(first,second,baseline,options);
assert.equal(result.data.sections.bookings.flights[0].checkInUrl,'https://example.org/check-in','Prepared flight services reach the validated public projection');
assert.equal(JSON.stringify(first),frozen);assert.equal(result.report.events,37);
assert.equal(result.data.sections.overview.participants.length,4);
const lunch=result.data.sections.route['2099-04-02'].lunch;assert.equal(lunch.meal,'lunch');assert.deepEqual(lunch.timing,{start:'12:15',minutes:90});assert.equal(result.data.sections.route['2099-04-02'].stops.filter(s=>s.sourceId===lunch.id).length,1);
assert.equal(result.report.lunchChoices,2);
for(const mutate of [
 s=>s.lunch.meal='dinner',s=>s.lunch.id='missing',s=>s.lunch.timing.minutes=30,
 s=>s.lunch.groups[0][1][0].extra=true,s=>s.stops=s.stops.filter(stop=>stop.meal!=='lunch'),
]){const sections=copy(result.data.sections);mutate(sections.route['2099-04-02']);assert.throws(()=>require('../scripts/website-schema.cjs').sectionKeys(sections,'demo'));}

assert.equal(Object.values(result.data.sections.route).filter(r=>r.dinner).length,2);
assert.deepEqual(result.data.sections.route['2099-04-02'].dinner.groups.flatMap(([,p])=>p.map(p=>p.id)),['choice-cafe','choice-grill','choice-dumplings']);
assert.equal(Object.values(result.data.sections.stays)[0].checkIn,'14:00');
const routeMap=result.data.sections.overview.routeMap;
assert.equal(routeMap.points.length,4);assert.equal(routeMap.points.find(p=>p.id==='example-hotel').nights,2);
assert.ok(routeMap.points.find(p=>p.id==='example-park').dates.every(d=>d!=='2099-04-02'),'Skipped visit is not an active map visit');
assert.ok(routeMap.links.every(link=>!link.verified),'Synthetic route evidence is never promoted');
assert.equal(result.data.sections.overview.backupOptions.length,4);
assert.deepEqual(result.data.sections.overview.backupOptions[3].dates,['2099-04-02','2099-04-03']);
assert.ok(result.data.days.flatMap(d=>d.stops).every(stop=>!String(stop.sourceId).startsWith('backup-')));
assert.ok(!routeMap.points.some(p=>p.id==='canal-walk'),'Backups are outside the active route');
const schema=require('../scripts/website-schema.cjs');
for(const mutate of [
 o=>o.extra='unknown',o=>o.minutes=-1,o=>o.minutes=45.5,o=>o.dates=['2099-04-08'],
 o=>o.dates.push(o.dates[0]),o=>o.name=['English only'],o=>o.note=['',''],
 o=>o.source=['https://example.org'],o=>o.source='https://user:password@example.org',o=>o.evidence='invented',
]){const sections=copy(result.data.sections);mutate(sections.overview.backupOptions[0]);assert.throws(()=>schema.sectionKeys(sections,'demo'));}
assert.equal(result.data.sections.route['2099-04-02'].stops.find(s=>s.sourceId==='event-2-4-all').scheduleState.originDate,'2099-04-02');
const html=fs.readFileSync(path.resolve(__dirname,'../src/index.html'),'utf8');
const node=()=>({hidden:false,innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}});
const ui=vm.createContext({location:{origin:'https://synthetic.invalid'},document:{documentElement:{lang:'en',dataset:{}},getElementById:node,querySelector:node,querySelectorAll:()=>[]},window:{matchMedia:()=>({matches:false})},Intl,Date,URL,URLSearchParams,Map,AbortSignal,setTimeout,clearTimeout});
vm.runInContext(html.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n'),ui);
ui.fixture=result.data;vm.runInContext("tripData=fixture;trip=fixture.days;activeTrip={key:'demo',timezone:'Asia/Singapore'};",ui);
for(const language of ['en','zh-Hans']){
 ui.document.documentElement.lang=language;
 const markup=ui.overviewRouteMap();assert.doesNotMatch(markup,/route-sketch-list|data-route-date/);assert.match(markup,/overview-route-map/);
 assert.ok(markup.includes(language==='en'?'Fictional locations.':'位置为虚构示例。'));
 assert.doesNotMatch(markup,/NaN|Infinity|undefined/);
 assert.doesNotMatch(markup,/route-sketch-plane|<svg viewBox="0 0 600 300"/);
 const backups=ui.backupOptionsPanel('2099-04-01');
 assert.match(backups,/<details class="backup-options"><summary>/);assert.doesNotMatch(backups,/<details[^>]*\bopen\b|<button|undefined/);
 assert.ok(backups.includes(language==='en'?'Lantern Workshop':'灯笼工坊'));
 assert.ok(!backups.includes(language==='en'?'Signal Terrace':'信号台露台'));
 assert.equal(ui.backupOptionsPanel('2099-04-04'),'');
}
const mixed=copy(result.data);mixed.sections.overview.backupOptions[1].evidence='unverified';ui.fixture=mixed;vm.runInContext('tripData=fixture;',ui);
assert.match(ui.backupOptionsPanel('2099-04-01'),/虚构/,'Mixed pools still label fictional options');
ui.fixture=result.data;vm.runInContext('tripData=fixture;',ui);

for(const language of ['en','zh-Hans']){
 ui.document.documentElement.lang=language;
 const day=result.data.days.find(d=>d.date==='2099-04-02'),route=result.data.sections.route[day.date],index=route.stops.findIndex(s=>s.sourceId===lunch.id);
 const stop=copy(route.stops[index]);stop.guide={about:['Unique meal context','独特用餐背景'],sources:[{url:'https://example.org/meal-context',label:['Meal context','用餐背景']}]};
 const markup=ui.routeStop(stop,index,day);assert.ok(markup.includes(language==='en'?'Unique meal context':'独特用餐背景'));
 assert.equal((markup.match(/data-dinner-disclosure=/g)||[]).length,1);assert.match(markup,/lunch:2099-04-02/);assert.match(markup,/12:15/);assert.match(markup,language==='en'?/1h 30m/:/1小时30分钟/);
}
// Exercise the map adapter with synthetic Leaflet I/O, not a browser capture.
const mapCalls={markers:[],lines:[],tiles:{},clicked:null},mapTarget=node(),mapStatus=node();
ui.document.getElementById=id=>id==='overview-route-map'?mapTarget:mapStatus;
const leaflet={
 map:(target,options)=>{assert.equal(target,mapTarget);assert.equal(options.scrollWheelZoom,false);assert.equal(options.zoomControl,true);return {fitBounds:(points,options)=>{mapCalls.bounds=points;mapCalls.fit=options;},remove(){}};},
 tileLayer:(url,options)=>{mapCalls.url=url;mapCalls.attribution=options.attribution;const layer={on:(event,fn)=>{mapCalls.tiles[event]=fn;return layer;},addTo:()=>layer};return layer;},
 polyline:(points,options)=>{const item={points,options};mapCalls.lines.push(item);return {addTo(){return this;},bindTooltip(label){item.tooltip=label;return this;}};},
 divIcon:options=>options,
 marker:(position,options)=>{const item={position,options},marker={addTo:()=>marker,bindTooltip:title=>{item.tooltip=title;return marker;},on:(_event,fn)=>{item.click=fn;return marker;}};mapCalls.markers.push(item);return marker;}
};
ui.L=leaflet;ui.window.L=leaflet;ui.show=index=>{mapCalls.clicked=index;};
vm.runInContext('trip=fixture.days;map=null;',ui);ui.mountOverviewRouteMap();
assert.equal(mapCalls.markers.length,4);assert.deepEqual(copy(mapCalls.bounds),routeMap.points.map(p=>[p.latitude,p.longitude]));
assert.match(mapCalls.url,/^https:\/\/tile\.openstreetmap\.org\//);assert.match(mapCalls.attribution,/OpenStreetMap/);
assert.ok(mapCalls.lines.every(line=>['5 5','2 6'].includes(line.options.dashArray)),'Unverified source geometry stays dashed for every transport mode');assert.equal(mapCalls.fit.maxZoom,13);
mapCalls.markers[0].click();assert.equal(mapCalls.clicked,0);mapCalls.tiles.load();assert.equal(mapStatus.hidden,true);
mapCalls.tiles.tileerror();assert.equal(mapStatus.hidden,false);assert.match(mapStatus.textContent,/day-by-day|每日行程/);
ui.window.L=null;ui.mountOverviewRouteMap(20);assert.match(mapStatus.textContent,/unavailable|无法载入/);
assert.ok(!JSON.stringify(result.source.tables.Plan).includes('formula'),'Derived display formulas do not become authoritative source');
assert.equal(result.source.tables.People,undefined);
const changed=copy(tabs);changed.Plan.find(row=>row[12]==='event-2-1-all')[1]='08:45';
const changedShared=copy(shared);changedShared.Users[1][1]='Shared display edit';
const candidate=feed.prepare(envelope(changed,changedShared),envelope(changed,changedShared,second.retrievedAt),baseline,options);
assert.notEqual(candidate.revision,result.revision);assert.equal(candidate.data.sections.overview.participants[0].name[0],'Shared display edit');
assert.equal(candidate.data.sections.route['2099-04-02'].stops.find(s=>s.sourceId==='event-2-1-all').timing.start,'08:45');
const configured=copy(tabs),endpoint='https://script.google.com/macros/s/synthetic-deployment-1234567890/exec';
for(const key of ['Data feed endpoint','Quiz results endpoint','Dinner votes endpoint','Schedule editor endpoint'])configured['Trip setup'].push([key,endpoint,'Synthetic protocol test only']);
const enabled=feed.read(envelope(configured),options).data.sections.overview;
assert.equal(enabled.dataFeed.endpoint,endpoint);assert.equal(enabled.quiz.sync.endpoint,endpoint);assert.equal(enabled.dinnerVoting.endpoint,endpoint);assert.equal(enabled.scheduleEditor.endpoint,endpoint);
const badEditor=copy(configured);badEditor['Trip setup'].find(r=>r[0]==='Schedule editor endpoint')[1]='https://example.invalid/untrusted';assert.throws(()=>feed.read(envelope(badEditor),options));
const renamed=copy(tabs);renamed.Places.find(row=>row[8]==='example-cafe')[0]='Edited restaurant';
const dinner=feed.read(envelope(renamed),options).data.sections.route['2099-04-02'].dinner;
assert.equal(dinner.groups[0][1][0].id,'choice-cafe','Display-name changes retain explicit choice identity');
for(const mutate of [
 e=>e.tabs.Unknown=[['Unexpected']],e=>e.tabs.Plan[0].push('Extra'),e=>e.tabs.Plan.push(e.tabs.Plan[1]),
 e=>e.tabs.Participants[1][0]='unresolved-user',e=>e.tabs['Trip setup'].find(r=>r[0]==='Source format')[1]='future-format',
 e=>e.sharedProfiles.Users[0].push('Credentials'),e=>e.tabs.Stays[1][8]='-1',
 e=>e.tabs['Trip setup'].push(['Unreviewed setting','Ignored content','']),
 e=>e.tabs['Place coordinates'][1][1]='NaN',
 e=>e.tabs['Lunch Choices'][1][5]='event-2-5-all',
 e=>e.tabs['Lunch Choices'][1][6]='missing-restaurant',
 e=>e.tabs['Lunch Choices'][1][7]='=bad',
 e=>e.tabs['Lunch Choices'].push(e.tabs['Lunch Choices'][1]),
 e=>e.tabs['Backup options'][0].push('Unknown'),
 e=>e.tabs['Backup options'][1][4]='0',
 e=>e.tabs['Backup options'][1][4]='1.5',
 e=>{e.tabs['Backup options'][1][2]='day-3';e.tabs['Backup options'][1][3]='day-1';},
 e=>e.tabs['Backup options'][1][3]='missing-day',
 e=>e.tabs['Backup options'][1][2]='unknown',
 e=>e.tabs['Backup options'][1][1]='example-museum',
 e=>e.tabs['Backup options'][1][1]='example-park',
 e=>e.tabs['Backup options'][1][1]='missing-place',
 e=>e.tabs['Backup options'][1][6]='',
 e=>e.tabs['Backup options'][1][8]='invented',
 e=>e.tabs['Backup options'][1][9]='http://example.org',
 e=>e.tabs['Backup options'][2][1]=e.tabs['Backup options'][1][1],
 e=>e.tabs.Places.find(r=>r[8]==='lantern-workshop')[7]='other-city',
 e=>e.tabs['Backup options'].push(e.tabs['Backup options'][1]),
]){const bad=copy(first);mutate(bad);assert.throws(()=>feed.read(bad,options));}
for(const mutate of [e=>e.tabs['Backup options'].pop(),e=>e.tabs['Backup options'][1][6]='',e=>delete e.tabs['Backup options']]){
 const bad=copy(first);mutate(bad);assert.throws(()=>feed.prepare(bad,{...copy(bad),retrievedAt:second.retrievedAt},baseline,options),'Backup loss must fail preservation/schema');
}
assert.throws(()=>feed.read(first),'Flight disclosure requires an explicit service policy');
assert.throws(()=>feed.prepare(first,second,null,options));
assert.throws(()=>feed.prepare(first,first,baseline,options));
assert.throws(()=>feed.prepare(first,second,baseline,{...options,now:options.now+3600000}));
assert.throws(()=>feed.prepare(first,envelope(changed,shared,second.retrievedAt),baseline,options));
const lost=copy(tabs);lost.Plan=lost.Plan.filter(row=>row[12]!=='event-1-5-all');lost['Plan origins']=lost['Plan origins'].filter(row=>row[0]!=='event-1-5-all');
assert.throws(()=>feed.prepare(envelope(lost),envelope(lost,shared,second.retrievedAt),baseline,options),/record removed/);
const privateLoss=copy(result.source);privateLoss.tables.Documents.pop();assert.throws(()=>feed.preserve(result.source,privateLoss));
const stateTime=new Date().toISOString(),value=feed.state(result,undefined,stateTime);
const response=feed.response(value,'demo');assert.equal(response.source,undefined);assert.equal(response.data.sections.finances,undefined);
assert.equal(feed.response(value,'demo',value.revision).unchanged,true);
assert.equal(feed.state(result,value,new Date().toISOString()).changedAt,value.changedAt);
const tampered=copy(value);tampered.data.days[0].title='Tampered';assert.throws(()=>feed.response(tampered,'demo'));

// Run the actual Google-target bundle and narrow result handlers with fake I/O.
// These are protocol regressions, not a deployment or real browser pass.
execFileSync(process.execPath,[path.resolve(__dirname,'../table-feed/build.cjs')],{stdio:'pipe'});
const generated=path.resolve(__dirname,'../table-feed/generated');
const utilities={DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]};
const writes=[];
class Tab{
 constructor(name,rows){this.name=name;this.rows=copy(rows);}
 getLastRow(){return this.rows.length;}getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length));}
 getRange(r,c,n=1,m=1){const tab=this;return {
  getValues(){return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>tab.rows[r+i-1]?.[c+j-1]??''));},
  getDisplayValues(){return this.getValues().map(row=>row.map(v=>typeof v==='number'?String(v):v));},
  getValue(){return this.getValues()[0][0];},
  setNumberFormat(){return this;},
  setValues(values){assert.ok(['Quiz Results','Dinner Votes','Lunch Votes'].includes(tab.name),'Never write itinerary/profile/finance tables');writes.push(tab.name);for(let i=0;i<n;i++){tab.rows[r+i-1]??=[];for(let j=0;j<m;j++)tab.rows[r+i-1][c+j-1]=values[i][j];}return this;}
 };}
}
const bookId='synthetic-trip-workbook-id-12345',registryId='synthetic-registry-workbook-id-12345';
const tripTabs=new Map(Object.entries(tabs).map(([k,v])=>[k,new Tab(k,v)])),registryTabs=new Map(Object.entries(shared).map(([k,v])=>[k,new Tab(k,v)]));
const book={getId:()=>bookId,getSheetByName:n=>tripTabs.get(n),getSheets:()=>[...tripTabs.keys()].map(n=>({getName:()=>n}))},registry={getId:()=>registryId,getSheetByName:n=>registryTabs.get(n)};
const props={TABLE_TRIPS:JSON.stringify({demo:{workbook:bookId,registry:registryId}}),TABLE_PUBLIC_FLIGHT_DETAILS:'true',QUIZ_TRIPS:JSON.stringify({demo:bookId}),DINNER_TRIPS:JSON.stringify({demo:bookId})};
let ticks=0;class Clock extends Date{static now(){return Date.now()+ticks++;}constructor(...args){super(...(args.length?args:[Clock.now()]));}}
const context=vm.createContext({Intl,Date:Clock,Utilities:utilities,SpreadsheetApp:{openById:id=>{assert.ok([bookId,registryId].includes(id));return id===bookId?book:registry;},flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})}});
let batchReads=0;context.Sheets={Spreadsheets:{Values:{batchGet:(id,{ranges})=>{batchReads++;assert.ok([bookId,registryId].includes(id));return {valueRanges:ranges.map(range=>{const name=range.match(/^'([^']+)'!A1:AF5001$/)?.[1],tab=(id===bookId?tripTabs:registryTabs).get(name);assert.ok(tab,'Read only fixed contract ranges');return{values:copy(tab.rows).map(row=>row.map(v=>typeof v==='number'?String(v):v))};})};}}}};
vm.runInContext(fs.readFileSync(path.join(generated,'Validators.gs'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(generated,'TableSources.gs'),'utf8'),context);
const compiled=copy(context.tableCatalog_('demo',book));assert.equal(compiled.days.flatMap(d=>d.stops).length,37);
assert.equal(compiled.sections.overview.backupOptions.length,4);
assert.equal(batchReads,4,'Two complete reads use four value batches, not one RPC per tab');
assert.equal(compiled.sections.overview.participants.length,4);
assert.equal(context.tableConfig_('unregistered'),null);
props.TABLE_TRIPS=JSON.stringify({china:{workbook:bookId,registry:registryId}});assert.throws(()=>context.tableConfig_('china'),'Preview contracts cannot enable real trips');props.TABLE_TRIPS=JSON.stringify({demo:{workbook:bookId,registry:registryId}});
// Quiz: write, exact ACK, retry, source-bound result; no edits to other tabs.
vm.runInContext(fs.readFileSync(path.join(generated,'quiz/Code.gs'),'utf8'),context);
const quizHeaders=['Trip ID','Player ID','Quiz ID','Fingerprint','Attempt ID','Revision','Answered','Complete','Score','Updated at','Payload hash'];
tripTabs.set('Quiz Results',new Tab('Quiz Results',[quizHeaders]));
const decode=r=>JSON.parse(r.text),getQuiz=()=>decode(context.doGet({parameter:{v:'2',trip:'demo'}}));
const catalog=getQuiz();assert.equal(catalog.ok,true);assert.equal(catalog.catalog.length,6);
const q=catalog.catalog[0],body={v:2,trip:'demo',player:'person-a',quiz:q.id,fingerprint:q.fingerprint,attempt:'synthetic-attempt-123456',revision:1,answers:[0,...Array(9).fill(null)],submitted:1};
const saved=decode(context.doPost({postData:{contents:JSON.stringify(body)}}));assert.equal(saved.ok,true);assert.equal(saved.ack.attempt,body.attempt);assert.equal(writes.length,1);
assert.equal(decode(context.doPost({postData:{contents:JSON.stringify(body)}})).ok,true);assert.equal(writes.length,1);
// Dinner: separate handler, stable choices, multiple preferences, exact read-back.
vm.runInContext(fs.readFileSync(path.join(generated,'dinner/Code.gs'),'utf8'),context);
const dinnerHeaders=['Trip ID','Dinner date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'];tripTabs.set('Dinner Votes',new Tab('Dinner Votes',[dinnerHeaders]));
const dinnerCatalog=decode(context.doGet({parameter:{v:'2',trip:'demo'}}));assert.equal(dinnerCatalog.ok,true);assert.equal(dinnerCatalog.catalog.length,2);
const ballot=dinnerCatalog.catalog[0];assert.ok(ballot.options.includes('choice-cafe'));
const vote={v:2,trip:'demo',date:ballot.date,fingerprint:ballot.fingerprint,player:'person-b',choice:ballot.options.slice(0,2),before:0,request:'synthetic-vote-request-123456'};
const voted=decode(context.doPost({postData:{contents:JSON.stringify(vote)}}));assert.equal(voted.ok,true);assert.equal(voted.votes[0].choice.length,2);assert.deepEqual(writes,['Quiz Results','Dinner Votes']);
assert.equal(decode(context.doPost({postData:{contents:JSON.stringify(vote)}})).ok,true);assert.equal(writes.length,2);
assert.deepEqual(copy(contract.ownership()).services,{'Quiz Results':'quiz-only','Dinner Votes':'preferences-only','Lunch Votes':'lunch-preferences-only','Schedule History':'authenticated-coordinator-only'});
// Feed cache and failure paths run the actual handler. A rejected source must
// leave the previous private state byte-for-byte intact, never write Sheets,
// and never return raw source or an apparently successful fresh result.
vm.runInContext(fs.readFileSync(path.join(generated,'Code.gs'),'utf8'),context);
let stored=JSON.stringify(feed.state(result,undefined,new Date(Date.now()-120000).toISOString())),stateWrites=0;
props.TABLE_FEED_FILES=JSON.stringify({demo:'private-state-file'});
context.DriveApp={Access:{PRIVATE:'private'},getFileById:id=>{assert.equal(id,'private-state-file');return {
 getSharingAccess:()=> 'private',getBlob:()=>({getDataAsString:()=>stored}),
 setContent:s=>{stateWrites++;stored=s;}
};}};
const getFeed=()=>decode(context.doGet({parameter:{v:'1',trip:'demo'}}));
assert.equal(getFeed().ok,true);assert.equal(stateWrites,1);
const good=stored,readsBeforeCache=batchReads;
assert.equal(getFeed().ok,true);assert.equal(batchReads,readsBeforeCache);assert.equal(stored,good,'Cached timestamp is never restamped');
// Expire only checkedAt to exercise the source refresh path.
const expire=()=>{const s=JSON.parse(stored);s.checkedAt=new Date(Date.now()-120000).toISOString();s.changedAt=s.checkedAt;stored=JSON.stringify(s);};
expire();const lastGood=stored,plan=tripTabs.get('Plan'),kept=copy(plan.rows);
plan.rows=plan.rows.filter(row=>row[12]!=='event-1-5-all');
const failed=getFeed();assert.equal(failed.ok,false);assert.equal(failed.error,'validation_blocked');
assert.equal(stored,lastGood);assert.equal(stateWrites,1);assert.ok(!JSON.stringify(failed).includes('tables'));
plan.rows=kept;assert.equal(getFeed().ok,true);assert.equal(stateWrites,2,'Recovery accepts a repaired valid source');
expire();const corrupt=JSON.parse(stored);corrupt.source.tables.Documents.pop();stored=JSON.stringify(corrupt);const corruptBytes=stored;
assert.equal(getFeed().ok,false);assert.equal(stored,corruptBytes);assert.equal(stateWrites,2,'Tampered private source history fails closed');
assert.deepEqual(writes,['Quiz Results','Dinner Votes'],'Feed never writes a Sheet');

props.MEAL_KIND='lunch';props.LUNCH_TRIPS=JSON.stringify({demo:bookId});
tripTabs.set('Lunch Votes',new Tab('Lunch Votes',[dinnerHeaders.map(h=>h==='Dinner date'?'Lunch date':h)]));
const lunchContext=vm.createContext({Intl,Date:Clock,Utilities:utilities,SpreadsheetApp:context.SpreadsheetApp,Sheets:context.Sheets,PropertiesService:context.PropertiesService,LockService:context.LockService,ContentService:context.ContentService});
for(const file of ['Validators.gs','TableSources.gs','lunch/Code.gs'])vm.runInContext(fs.readFileSync(path.join(generated,file),'utf8'),lunchContext);
const lunchCatalog=decode(lunchContext.doGet({parameter:{v:'2',trip:'demo'}}));assert.equal(lunchCatalog.ok,true);assert.equal(lunchCatalog.catalog.length,1);
const lunchBallot=lunchCatalog.catalog[0];assert.notEqual(lunchBallot.fingerprint,ballot.fingerprint);
const lunchVote={...vote,fingerprint:lunchBallot.fingerprint,choice:lunchBallot.options.slice(0,2),request:'synthetic-lunch-request-123456'};
assert.equal(decode(lunchContext.doPost({postData:{contents:JSON.stringify(lunchVote)}})).ok,true);
assert.equal(decode(lunchContext.doPost({postData:{contents:JSON.stringify(lunchVote)}})).ok,true);
assert.deepEqual(writes,['Quiz Results','Dinner Votes','Lunch Votes']);
console.log('Table connector: strict ownership/version, Registry join, paired freshness, public projection, retained source records, stable restaurant IDs, unchanged state, generated Google runtime and separate idempotent quiz/dinner writes passed. Google deployment/browser activation remain unverified.');

{
 const serviceSource=structuredClone(tabs);
 const model=require('../scripts/trip-template-contract.cjs').inspect(serviceSource,{sharedProfiles:shared});
 assert.equal(model.flightServices['flight-out'],'https://example.org/check-in');
 for(const bad of [['missing-flight','https://example.org/'],['flight-out','http://example.org/'],['flight-out','https://user:secret@example.org/']]){
  const changed=structuredClone(serviceSource);changed['Flight services'][1]=bad;
  assert.throws(()=>require('../scripts/trip-template-contract.cjs').inspect(changed,{sharedProfiles:shared}));
 }
}

// The deployed table-reader contract must discover the shared shortlist too;
// testing only the Node compiler could leave the website and vote server apart.
const foodHeaders=require('../scripts/food-shortlist.cjs').headers;
tripTabs.set('Food shortlist',new Tab('Food shortlist',[foodHeaders['Food shortlist'],['choice-cafe','example-cafe','Local','本地菜','Noodles','面食','yes','yes','',''],['choice-grill','example-grill','Grill','烧烤','Grilled dishes','烧烤菜品','yes','yes','','']]));
tripTabs.set('Food meals',new Tab('Food meals',[foodHeaders['Food meals'],['event-1-4-all','yes','Choose from the shared shortlist.','从共享备选中挑选。','example-cafe',30],['event-1-6-all','yes','Choose from the shared shortlist.','从共享备选中挑选。','example-cafe',30]]));
for(const day of ['day-1'])tripTabs.get('Travel links').rows.push(['example-cafe','example-grill',day,15,'taxi','verified','https://example.org/synthetic-test-evidence']);
const shortlistCatalog=decode(lunchContext.doGet({parameter:{v:'2',trip:'demo',meal:'lunch'}}));
assert.equal(shortlistCatalog.ok,true);assert.equal(shortlistCatalog.catalog.length,2);assert.equal(shortlistCatalog.catalog[0].date,'2099-04-01');
const shortlistBallot=shortlistCatalog.catalog[0],sharedVote={...lunchVote,date:shortlistBallot.date,fingerprint:shortlistBallot.fingerprint,choice:['choice-cafe'],request:'synthetic-shared-food-request-123456',meal:'lunch'};
const mealBefore=copy(tripTabs.get('Plan').rows),sharedSaved=decode(lunchContext.doPost({postData:{contents:JSON.stringify(sharedVote)}}));
assert.equal(sharedSaved.ok,true);assert.equal(sharedSaved.meal,'lunch');assert.equal(sharedSaved.ack.revision,1);
const dinnerShared=decode(lunchContext.doGet({parameter:{v:'2',trip:'demo',meal:'dinner'}}));
assert.equal(dinnerShared.ok,true);assert.equal(dinnerShared.catalog.length,3);assert.equal(dinnerShared.catalog[0].date,'2099-04-01');
assert.ok(!dinnerShared.votes.some(row=>row.date===sharedVote.date&&row.player===sharedVote.player),'Reusing a restaurant never copies another meal vote');
assert.deepEqual(copy(tripTabs.get('Plan').rows),mealBefore,'A preference does not select or reschedule dinner');
assert.equal(decode(lunchContext.doPost({postData:{contents:JSON.stringify(sharedVote)}})).ack.revision,1);
console.log('Shared shortlist Google-target reader passed: optional table discovery, compiler/service catalog parity, reusable restaurant at lunch and dinner, exact scoped ACK/retry and unchanged Plan. Actual Google deployment remains separate.');
