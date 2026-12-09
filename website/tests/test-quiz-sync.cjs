const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const schema=require('../scripts/website-schema.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{checkPrivacy}=require('../scripts/privacy-check.cjs');
const endpoint='https://script.google.com/macros/s/syntheticDeploymentId1234567890/exec';
const pair=(en,zh)=>[en,zh],question=(v,i)=>({id:`bank-${v}-${i}`,prompt:pair(`Example ${v} question ${i}?`,`示例${v}第${i}题？`),options:Array.from({length:4},(_,n)=>pair('Option '+n,'选项'+n)),answer:i%4,explanation:pair('Synthetic reading.','示例文章。'),source:{section:'overview',path:'/places',label:pair('Reading','文章')}});
const primary={id:'example-quiz',title:pair('Example quiz','示例测验'),questions:Array.from({length:10},(_,i)=>question(0,i)),versionIds:[],themes:[],sync:{endpoint}};
const extra={};
for(let v=0;v<5;v++){
 const id=v?'bank-'+v:primary.id,quiz=v?{id,title:pair('Bank '+v,'题库'+v),questions:Array.from({length:10},(_,i)=>question(v,i))}:primary;
 if(v){primary.versionIds.push(id);extra[id]=quiz;}
 primary.themes.push({id:'theme-'+v,title:pair('Topic '+v,'主题'+v),icon:'quiz',questionIds:quiz.questions.map(q=>q.id)});
}
const source={days:[],sections:{overview:{places:pair('Synthetic reading','示例文章'),participants:[{id:'alpha',name:pair('Player Alpha','玩家甲')},{id:'beta',name:pair('Player Beta','玩家乙')}],quiz:primary},quiz:extra}};
schema.sectionKeys(source.sections,'example');
for(const mutate of [d=>d.sections.overview.quiz.sync.unexpected=true,d=>d.sections.overview.quiz.sync.endpoint='http://script.google.com/macros/s/syntheticDeploymentId1234567890/exec',d=>d.sections.overview.quiz.sync.endpoint=endpoint+'?token=secret',d=>d.sections.overview.quiz.sync.endpoint=endpoint.replace('script.google.com','example.com'),d=>d.sections.overview.quiz.sync=null,d=>delete d.sections.overview.participants,d=>d.sections.overview.participants[0].id='a'.repeat(81),d=>d.sections.overview.participants[0].id='device']){
 const invalid=structuredClone(source);mutate(invalid);assert.throws(()=>schema.sectionKeys(invalid.sections,'example'));
}
const exported=projectExport({registry:[],trips:{example:source}});checkPrivacy(exported);assert.equal(exported.trips.example.sections.overview.quiz.sync.endpoint,endpoint);
const HEADER=['Trip ID','Player ID','Quiz ID','Fingerprint','Attempt ID','Revision','Answered','Complete','Score','Updated at','Payload hash'];
const writes=[],reads=[];
class Tab{
 constructor(name,rows){this.name=name;this.rows=rows;}
 getLastRow(){return this.rows.length;}
 getLastColumn(){return Math.max(0,...this.rows.map(row=>row.length));}
 getRange(r,c,n=1,m=1){const tab=this;return {
  getValues(){reads.push([tab.name,r,c,n,m]);return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>tab.rows[r+i-1]?.[c+j-1]??''));},
  getValue(){return this.getValues()[0][0];},
  setNumberFormat(format){assert.equal(tab.name,'Quiz Results');assert.ok(r>=2&&c===10&&m===2);assert.equal(format,'@');return this;},
  setValues(values){assert.equal(tab.name,'Quiz Results','Backend must never write travel data');writes.push([tab.name,r,c,n,m]);for(let i=0;i<n;i++){tab.rows[r+i-1]??=[];for(let j=0;j<m;j++)tab.rows[r+i-1][c+j-1]=values[i][j];}return this;}
 };}
}
const config=(key,value)=>[...Array(11).fill(''),key,JSON.stringify(value)];
const sourceRows=[config('overview',source.sections.overview),...Object.entries(extra).map(([id,quiz])=>config('quiz '+id,quiz)),config('bookings',{private:'PRIVATE_SENTINEL_DO_NOT_READ'})];
const tabs=new Map([['Website Data',new Tab('Website Data',sourceRows)],['Quiz Results',new Tab('Quiz Results',[HEADER.slice()])]]);
const book={getSheetByName:name=>tabs.get(name),insertSheet:name=>{assert.equal(name,'Quiz Results');const tab=new Tab(name,[]);tabs.set(name,tab);return tab;}};
let aliasProperties=null;const setupProperties={};
function quizProperty(name){return name==='QUIZ_TRIPS'?tripProperties:name==='QUIZ_TRIP_ALIASES'?aliasProperties:setupProperties[name]??null;}
function setQuizProperty(name,value){if(name==='QUIZ_TRIPS')tripProperties=value;else if(name==='QUIZ_TRIP_ALIASES')aliasProperties=value;else if(value===null)delete setupProperties[name];else setupProperties[name]=value;}

let locked=false,tripProperties=JSON.stringify({example:'syntheticWorkbookId1234567890'});
const server=vm.createContext({Map,Set,Math,Date,JSON,Number,Object,Array,Error,SpreadsheetApp:{openById:id=>{assert.equal(id,'syntheticWorkbookId1234567890');return book;},flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:quizProperty,setProperty:setQuizProperty,setProperties:values=>Object.entries(values).forEach(([k,v])=>setQuizProperty(k,v)),deleteProperty:name=>setQuizProperty(name,null)})},LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,text)=>[...crypto.createHash('sha256').update(text).digest()]},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../quiz-sync/Code.gs'),'utf8'),server);
const response=output=>JSON.parse(output.text),get=trip=>response(server.doGet({parameter:{v:'1',trip}})),post=body=>response(server.doPost({postData:{contents:JSON.stringify(body)}}));
const quiz=server.qCatalog('example').quizzes[0],fingerprint=server.qFingerprint(quiz);
function payload({player='alpha',attempt='attempt-synthetic-00000001',revision=1,submitted=3,correct=10}={}){
 return {v:1,trip:'example',player,quiz:'theme-0',fingerprint,attempt,revision,submitted,answers:quiz.questions.map((q,i)=>i<submitted?(i<correct?q.answer:(q.answer+1)%4):null)};
}
assert.deepEqual(get('example').rows,[]);
const startWrites=writes.length;assert.equal(post({...payload(),score:10}).error,'invalid_request');assert.equal(post({...payload(),player:'device'}).error,'unknown_player_or_quiz');assert.equal(post({...payload(),trip:'unknown'}).error,'unknown_trip');assert.equal(post({...payload(),fingerprint:'stale'}).error,'source_changed');assert.equal(post({...payload(),player:'=SUM(1)'}).error,'invalid_request');assert.equal(post({...payload(),answers:[0]}).error,'invalid_request');assert.equal(writes.length,startWrites);
assert.equal(post(payload()).rows[0].answered,3);assert.equal(post(payload()).rows[0].best,null);assert.equal(tabs.get('Quiz Results').rows.length,2,'Retry is idempotent');
assert.equal(post(payload({revision:2,correct:1})).ok,true);assert.equal(post(payload({revision:2,correct:2})).error,'revision_conflict');assert.equal(post(payload({revision:3,submitted:2})).error,'attempt_conflict');
assert.equal(post(payload()).ok,true,'Older revisions cannot overwrite newer progress');
let result=post(payload({revision:3,submitted:10,correct:8}));assert.equal(result.rows[0].best,8);assert.equal(result.rows[0].last,8);
assert.equal(post(payload({revision:4,submitted:10,correct:8})).ok,true,'Unchanged completed answers remain idempotent across revisions');assert.equal(post(payload({revision:5,submitted:10,correct:10})).error,'attempt_conflict');
result=post(payload({attempt:'attempt-synthetic-00000002',submitted:10,correct:2}));assert.equal(result.rows[0].best,8);assert.equal(result.rows[0].last,2);
result=post(payload({attempt:'attempt-synthetic-00000003',submitted:10,correct:10}));assert.equal(result.rows[0].best,10);
assert.equal(post(payload({revision:5,submitted:10,correct:8})).rows[0].last,10,'Retrying an older completed attempt does not make it the latest completion');
assert.doesNotMatch(JSON.stringify(result),/PRIVATE_SENTINEL|answers|booking|Workbook|Player Alpha/,'Public sync replies contain only allowed score summaries');
assert.ok(!reads.some(([name,r,c])=>name==='Website Data'&&c===13&&r===sourceRows.length),'Backend does not read bookings config');
locked=true;assert.equal(post(payload()).error,'busy');locked=false;
const beforeSetup=JSON.stringify([...tabs]);server.setupQuizResults();assert.equal(JSON.stringify([...tabs]),beforeSetup,'Setup never clears existing results');
tripProperties='{}';assert.equal(get('example').error,'not_configured');tripProperties=JSON.stringify({example:'syntheticWorkbookId1234567890'});
assert.equal(response(server.doPost({postData:{contents:'x'.repeat(8193)}})).error,'invalid_request');

// Reviewed Registry slug aliases preserve old rows and keep retries exact.
tripProperties=JSON.stringify({example:'syntheticWorkbookId1234567890',legacy:'syntheticWorkbookId1234567890'});aliasProperties=JSON.stringify({legacy:'example'});
const legacyBefore=JSON.stringify(tabs.get('Quiz Results').rows),legacyWrites=writes.length;
assert.deepEqual(get('legacy').rows,get('example').rows);assert.equal(JSON.stringify(tabs.get('Quiz Results').rows),legacyBefore);assert.equal(writes.length,legacyWrites,'Alias reads never rewrite history');
const legacyRequest={...payload({revision:6,submitted:10,correct:8}),v:2,trip:'legacy'};
const legacyAck=post(legacyRequest);assert.equal(legacyAck.ack.trip,'legacy');assert.equal(tabs.get('Quiz Results').rows[1][0],'example','Canonical row retains its original Trip ID when updated through a legacy alias');
assert.equal(post(legacyRequest).ack.revision,6,'Alias retries keep exact ACK identity');
const newLegacy={...payload({attempt:'legacy-attempt-00000000001',submitted:10,correct:4}),trip:'legacy'};assert.equal(post(newLegacy).ok,true);assert.equal(tabs.get('Quiz Results').rows.at(-1)[0],'legacy');assert.deepEqual(get('legacy').rows,get('example').rows);
const aliasRows=tabs.get('Quiz Results').rows,duplicate=structuredClone(aliasRows[1]);duplicate[0]='legacy';aliasRows.push(duplicate);const duplicateWrites=writes.length;assert.equal(post(legacyRequest).error,'invalid_results');assert.equal(writes.length,duplicateWrites,'Cross-alias duplicate attempts cannot overwrite either row');aliasRows.pop();
const originalCatalog=server.qCatalog;let catalogCalls=0;server.qCatalog=trip=>{const result=originalCatalog(trip);if(++catalogCalls===2)aliasProperties='{}';return result;};const raceWrites=writes.length;assert.equal(post({...legacyRequest,revision:7}).error,'source_changed');assert.equal(writes.length,raceWrites);server.qCatalog=originalCatalog;aliasProperties=JSON.stringify({legacy:'example'});
let catalogIdentity;server.tableCatalog_=(trip,book,kind)=>{catalogIdentity=trip;return null;};server.qCatalog('legacy');assert.equal(catalogIdentity,'example','Prepared table catalogs resolve the canonical Registry slug');delete server.tableCatalog_;
for(const aliases of [{legacy:'missing'},{legacy:'legacy'},{legacy:'example',example:'legacy'},{other:'example'}]){aliasProperties=JSON.stringify(aliases);const count=writes.length;assert.equal(get('legacy').error,'not_configured');assert.equal(writes.length,count);}
tripProperties=JSON.stringify({example:'syntheticWorkbookId1234567890',legacy:'otherSyntheticWorkbook1234567'});aliasProperties=JSON.stringify({legacy:'example'});assert.equal(get('legacy').error,'not_configured','Same-profile aliases cannot join different trip workbooks');
tripProperties=JSON.stringify({example:'syntheticWorkbookId1234567890'});aliasProperties=null;

// Owner setup changes properties only and restores them on validation failure.
vm.runInContext(fs.readFileSync(path.join(__dirname,'../table-feed/QuizSetup.gs'),'utf8'),server);
server.tableConfig_=trip=>JSON.parse(setupProperties.TABLE_TRIPS||'{}')[trip];
const setupBefore=JSON.stringify(tabs.get('Quiz Results').rows),setupWrites=writes.length;
const preparedRoutes={current:{workbook:'syntheticWorkbookId1234567890'}};
server.configureTableQuiz_(preparedRoutes,{example:'current'});
assert.equal(server.qTripIdentity('example').canonical,'current');assert.deepEqual(get('example').rows,get('current').rows);
assert.equal(JSON.stringify(tabs.get('Quiz Results').rows),setupBefore);assert.equal(writes.length,setupWrites,'Owner configuration cannot write/reset results');
const savedProperties=JSON.stringify([tripProperties,aliasProperties,setupProperties]),savedCatalog=server.qCatalog;
server.qCatalog=()=>{throw Error('prepared-source-invalid');};assert.throws(()=>server.configureTableQuiz_({another:{workbook:'syntheticWorkbookId1234567890'}},{}),/prepared-source-invalid/);server.qCatalog=savedCatalog;
assert.equal(JSON.stringify([tripProperties,aliasProperties,setupProperties]),savedProperties,'Failed source validation restores prior properties exactly');
assert.throws(()=>server.configureTableQuiz_({other:{workbook:'unrelatedWorkbook1234567890'}},{}),/existing quiz workbook/);
assert.throws(()=>server.configureTableQuiz_(preparedRoutes,{unverified:'current'}),/alias was not verified/);
delete server.tableConfig_;tripProperties=JSON.stringify({example:'syntheticWorkbookId1234567890'});aliasProperties=null;delete setupProperties.TABLE_TRIPS;

// Two independent browser stores communicate through the actual server functions.
tabs.get('Quiz Results').rows=[HEADER.slice()];writes.length=0;
const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),script=template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n');
let offline=false,invalidResponse=false,replyOverride=null,holdNext=null,requests=[];
function browser(store=new Map(),input=source,appServices=null){
 const element=()=>({open:false,addEventListener(){},querySelectorAll:()=>[],classList:{add(){},toggle(){}}});
 const document={documentElement:{lang:'en'},getElementById:element,querySelectorAll:()=>[],querySelector:element};
 const localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
 let timer=0,clock=0;const timers=new Map();
 const context=vm.createContext({document,location:{origin:'https://synthetic.invalid'},localStorage,URL,URLSearchParams,Intl,Date,AbortController,AbortSignal,Map,crypto:{randomUUID:()=>crypto.randomUUID(),subtle:crypto.webcrypto.subtle},TextEncoder,Uint8Array,setTimeout:(fn,ms)=>{timers.set(++timer,{fn,ms,at:clock+ms});return timer;},clearTimeout:id=>timers.delete(id),window:{matchMedia:()=>({matches:false})},fetch:async(url,options)=>{
  if(new URL(url).pathname==='/api/sync/config')return appServices?{ok:true,status:200,text:async()=>JSON.stringify({v:1,ok:true,trip:'example',services:{expenses:false,quiz:false,lunch:false,dinner:false,...appServices}})}:{ok:false,status:404,text:async()=>''};
  if(offline)throw Error('Offline');assert.equal(options.mode,'cors');assert.equal(options.credentials,'omit');assert.notEqual(options.mode,'no-cors');requests.push({url,options});
  const output=replyOverride ? replyOverride(options) : options.method==='POST'?response(server.doPost({postData:{contents:options.body}})):response(server.doGet({parameter:Object.fromEntries(new URL(url).searchParams)}));
  if(holdNext){const gate=holdNext;holdNext=null;gate.started();await gate.wait;}
  return {ok:true,type:'cors',json:async()=>invalidResponse?{v:1,ok:true,trip:'example',rows:[{player:'unknown',quiz:'theme-0',best:999}]}:output};
 }});
 vm.runInContext(script,context);if(!appServices)vm.runInContext("Object.assign(appSyncState('example'),{legacy404:true,checked:Date.now()});",context);context.sourceTrip=input;vm.runInContext("registryView={registryAuthority:'legacy'};tripData=sourceTrip;trip=sourceTrip.days;activeTrip={key:'example'};",context);
 context.store=store;context.timers=timers;context.advanceTime=ms=>{
  const end=clock+ms;
  while(true){const next=[...timers].filter(([,item])=>item.at<=end).sort(([,a],[,b])=>a.at-b.at)[0];if(!next)break;const[id,item]=next;clock=item.at;timers.delete(id);item.fn();}
  clock=end;
 };return context;
}
function choose(context,player='alpha'){context.quizAction('player',player);context.quizAction('version','theme-0');}
function answer(context){const index=context.quizState().index;context.quizAction('answer',{index,answer:context.currentQuiz().questions[index].answer});}
function delayedTransport(context){
 let started,release,request;
 const entered=new Promise(resolve=>{started=resolve;});
 context.fetch=async(url,options)=>{
  assert.equal(options.mode,'cors');assert.equal(options.credentials,'omit');
  request={url,options};
  // The server may finish a write before a timed-out browser receives its ACK.
  const output=options.method==='POST'?post(JSON.parse(options.body)):response(server.doGet({parameter:Object.fromEntries(new URL(url).searchParams)}));
  const held=new Promise((resolve,reject)=>{
   const abort=()=>{const error=Error('Synthetic request timeout');error.name='AbortError';reject(error);};
   options.signal.addEventListener('abort',abort,{once:true});
   release=()=>{options.signal.removeEventListener('abort',abort);resolve({ok:true,type:'cors',json:async()=>output});};
  });
  started();return held;
 };
 return {entered,release:()=>release(),request:()=>request};
}
async function main(){
 // Status describes the actual lifecycle without a permanent action/status row.
 for(const lang of ['en','zh-Hans']){
  const statusClient=browser();choose(statusClient);statusClient.document.documentElement.lang=lang;
  assert.match(statusClient.quizStorageNote(),lang==='en'?/Loading scores…/:/载入成绩…/);assert.doesNotMatch(statusClient.quizStorageNote(),/data-quiz-action=/);
  answer(statusClient);assert.match(statusClient.quizStorageNote(),lang==='en'?/Saving answers…/:/正在保存答案…/);assert.doesNotMatch(statusClient.quizStorageNote(),/data-quiz-action=/);
  vm.runInContext("quizSyncBox(quizSyncContext()).status='offline'",statusClient);assert.match(statusClient.quizStorageNote(),/data-quiz-action="sync"/);assert.match(statusClient.quizStorageNote(),lang==='en'?/>Retry</:/>重试</);
  vm.runInContext("quizSyncBox(quizSyncContext()).status='source_changed'",statusClient);const outbox=[...statusClient.store].filter(([key])=>key.startsWith('emilie-quiz-outbox:'));
  assert.match(statusClient.quizStorageNote(),/data-quiz-action="reload"/);assert.doesNotMatch(statusClient.quizStorageNote(),/data-quiz-action="sync"/);assert.match(statusClient.quizStorageNote(),lang==='en'?/Quiz changed/:/测验已更新/);
  answer(statusClient);assert.match(statusClient.quizStorageNote(),lang==='en'?/Quiz changed/:/测验已更新/,'Further local answers do not hide a known source mismatch');assert.equal([...statusClient.store].filter(([key])=>key.startsWith('emilie-quiz-outbox:')).length,outbox.length,'Status rendering retains pending attempts');
 }
 const phone=browser(),otherPhone=browser();choose(phone);assert.equal(phone.quizFingerprint(phone.currentQuiz()),fingerprint,'Server and renderer share exact source fingerprints');
 for(let i=0;i<3;i++)answer(phone);
 assert.equal(phone.quizLeaderboard().filter(row=>row.completed).length,0,'Unacknowledged local results are not presented as shared');
 await phone.quizSyncFlush();assert.equal(get('example').rows[0].answered,3);
 await otherPhone.quizSyncRefresh();choose(otherPhone);otherPhone.quizAction('choose');assert.match(otherPhone.quizDialogMarkup(),/In progress · 3\/10/,'Another browser reads shared partial progress');
 for(let i=3;i<10;i++)answer(phone);await phone.quizSyncFlush();await otherPhone.quizSyncRefresh();
 assert.match(otherPhone.quizDialogMarkup(),/Done · 10\/10/,'Another browser knows who completed the theme');
 assert.equal(otherPhone.quizLeaderboard().find(row=>row.id==='alpha').completed,1);assert.equal(otherPhone.quizLeaderboard().find(row=>row.id==='beta').completed,0,'Prepared players without results remain visible');
 assert.equal(otherPhone.quizStorageNote(),'','Acknowledged routine success adds no persistent banner or Refresh button');assert.match(otherPhone.quizLeaderboardMarkup(),/shared|Shared/);assert.match(otherPhone.quizLeaderboardMarkup(),/data-quiz-leaderboard-player="beta"/);
 assert.ok(requests.filter(request=>request.options.method==='POST').every(request=>request.options.headers['Content-Type'].startsWith('text/plain')),'Posts avoid preflight-only JSON content type');
 const anonymous=browser();choose(anonymous,'device');answer(anonymous);const requestCount=requests.length;await anonymous.quizSyncFlush();assert.equal(requests.length,requestCount,'This device never posts a named shared record');
 await anonymous.quizSyncRefresh();assert.doesNotMatch(anonymous.quizStorageNote(),/Shared results up to date/,'A successful shared read must not imply device-only scores were uploaded');
 assert.match(anonymous.quizStorageNote(),/This score stays on this device/);
 for(let i=1;i<10;i++)answer(anonymous);
 assert.match(anonymous.quizMarkup(),/Your score · Guest/,'Results identify the profile whose local answers were scored');
 assert.ok(!anonymous.quizLeaderboard(anonymous.currentQuiz()).some(row=>row.id==='device'),'Device-only results do not enter the shared leaderboard');
 anonymous.document.documentElement.lang='zh-Hans';assert.match(anonymous.quizStorageNote(),/本次成绩仅保存在此设备/);assert.match(anonymous.quizMarkup(),/你的得分 · 访客/);
 assert.match(phone.quizMarkup().replace(/<[^>]*>/g,''),/Your score · Player Alpha/,'Named results show their selected player');
 const queuedStore=new Map(),queued=browser(queuedStore);choose(queued,'beta');answer(queued);offline=true;await queued.quizSyncFlush();assert.match(queued.quizStorageNote(),/Sync unavailable/);assert.ok([...queuedStore.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')));
 const reopened=browser(queuedStore);await reopened.quizSyncRefresh();assert.match(reopened.quizStorageNote(),/Sync unavailable/,'Failed refresh plus empty flush never claims success');
 offline=false;await reopened.quizSyncRefresh();assert.equal(get('example').rows.find(row=>row.player==='beta').answered,1);assert.ok(![...queuedStore.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')),'Acknowledged queue is removed after verified reply');
 invalidResponse=true;await reopened.quizSyncRefresh();assert.match(reopened.quizStorageNote(),/Sync unavailable/,'Malformed replies cannot claim a successful sync');invalidResponse=false;
 const invalid=structuredClone(source);invalid.sections.overview.quiz.sync.endpoint='https://example.com/';const disabled=browser(new Map(),invalid);choose(disabled);answer(disabled);assert.equal(disabled.quizSyncContext(),null,'Runtime fails closed for nonapproved endpoints');
 const local=structuredClone(source);delete local.sections.overview.quiz.sync;const localOnly=browser(new Map(),local);choose(localOnly);answer(localOnly);assert.equal(localOnly.quizSyncContext(),null);assert.equal(JSON.parse(localOnly.store.get(localOnly.quizStorageKey(localOnly.currentQuiz()))).submitted,1);
 const stale=structuredClone(source);stale.sections.overview.quiz.questions[0].prompt=pair('Changed source?','来源已更改？');const staleClient=browser(new Map(),stale);await staleClient.quizSyncRefresh();assert.match(staleClient.quizStorageNote(),/Quiz changed/,'Even an empty response detects a changed question catalog');choose(staleClient);answer(staleClient);await staleClient.quizSyncFlush();assert.match(staleClient.quizStorageNote(),/Quiz changed/,'Stale builds retain the queue and report exact source conflict');
 const racing=browser();choose(racing,'beta');answer(racing);
 let release,started;const entered=new Promise(resolve=>{started=resolve;});holdNext={started,wait:new Promise(resolve=>{release=resolve;})};
 const firstUpload=racing.quizSyncFlush();await entered;answer(racing);release();await firstUpload;
 assert.ok([...racing.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')),'An older acknowledgement cannot delete a newer queued answer');
 await racing.quizSyncFlush();assert.ok(![...racing.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')),'The newer revision is eventually acknowledged');
 // A catalog is not a write receipt, even when it is perfectly valid.
 const unacknowledged=browser();choose(unacknowledged,'beta');answer(unacknowledged);
 replyOverride=()=>({...get('example'),v:2,rows:[]});
 await unacknowledged.quizSyncFlush();
 assert.match(unacknowledged.quizStorageNote(),/Sync unavailable/);
 assert.ok([...unacknowledged.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')));
 replyOverride=options=>{
  const reply=post(JSON.parse(options.body));return {...reply,ack:{...reply.ack,revision:999}};
 };
 await unacknowledged.quizSyncFlush();assert.match(unacknowledged.quizStorageNote(),/Sync unavailable/);
 assert.ok([...unacknowledged.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')));
 replyOverride=null;await unacknowledged.quizSyncFlush();
 assert.ok(![...unacknowledged.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')));
 // A read cannot acknowledge a write, nor can a v1 deployment claim v2 success.
 replyOverride=()=>get('example');await unacknowledged.quizSyncRefresh();assert.match(unacknowledged.quizStorageNote(),/Sync unavailable/);replyOverride=null;
 const v2=payload({v:2,attempt:'attempt-ack-0000000000001'});v2.v=2;
 const ack=post(v2).ack;assert.equal(ack.attempt,v2.attempt);assert.equal(ack.revision,v2.revision);
 assert.equal(post({...v2,revision:2}).ack.revision,2);
 assert.equal(post(v2).error,'revision_conflict');
 // Archived quizzes remain in the service catalog and retain exact fingerprints.
 const beforeArchiveRows=structuredClone(tabs.get('Quiz Results').rows);
 const sixSource=structuredClone(source),sixPrimary=sixSource.sections.overview.quiz;
 sixPrimary.archivedThemes=[sixPrimary.themes.shift()];
 for(const v of [5,6]){
  const id='bank-'+v,newQuiz={id,title:pair('Bank '+v,'题库'+v),questions:Array.from({length:10},(_,i)=>question(v,i))};
  sixSource.sections.quiz[id]=newQuiz;sixPrimary.versionIds.push(id);
  sixPrimary.themes.push({id:'theme-'+v,title:pair('Topic '+v,'主题'+v),icon:'quiz',questionIds:newQuiz.questions.map(q=>q.id)});
 }
 schema.sectionKeys(sixSource.sections,'example');
 const savedRows=sourceRows.slice();sourceRows.splice(0,sourceRows.length,config('overview',sixSource.sections.overview),...Object.entries(sixSource.sections.quiz).map(([id,q])=>config('quiz '+id,q)),savedRows.at(-1));
 assert.equal(get('example').catalog.length,7);
 assert.equal(get('example').catalog.find(q=>q.id==='theme-0').fingerprint,fingerprint);
 const archivedClient=browser(new Map(),sixSource);choose(archivedClient);await archivedClient.quizSyncRefresh();
 assert.notEqual(archivedClient.currentQuiz().id,'theme-0','Archived choices fall back to an active theme while remaining in the sync catalog');
 assert.equal(archivedClient.quizStorageNote(),'');
 for(let i=0;i<10;i++)answer(archivedClient);await archivedClient.quizSyncFlush();
 assert.ok(![...archivedClient.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')),'Active attempts retain exact persisted ACKs with an archived catalog');
 assert.equal(archivedClient.quizLeaderboard(archivedClient.currentQuiz()).find(p=>p.id==='alpha').score,10);
 sourceRows.splice(0,sourceRows.length,...savedRows);
 tabs.get('Quiz Results').rows=beforeArchiveRows;
 // Historical fingerprints retain their recorded scores without being relabelled
 // as today's questions, replayed as answers or added to current standings.
 const resultsTab=tabs.get('Quiz Results'),savedResults=structuredClone(resultsTab.rows),historyWrites=writes.length;
 const oldFingerprint=server.qFingerprint({...quiz,title:pair('Previous source','以前的来源')}),historyRow=(attempt,score,date,id='theme-0')=>['example','alpha',id,oldFingerprint,attempt,1,10,true,score,date,'a'.repeat(64)];
 resultsTab.rows.push(historyRow('old-source-attempt-000001',8,'2026-12-01T01:00:00Z'),historyRow('old-source-attempt-000002',5,'2026-12-02T01:00:00Z'),historyRow('retired-source-attempt-0001',4,'2026-12-01T02:00:00Z','retired-theme'));
 const recorded=JSON.stringify(resultsTab.rows),v2History=response(server.doGet({parameter:{v:'2',trip:'example'}}));
 assert.equal(get('example').history,undefined,'Earlier v1 replies retain their original contract');
 assert.equal(v2History.history.length,2);assert.equal(v2History.history.find(row=>row.quiz==='theme-0').best,8);assert.equal(v2History.history.find(row=>row.quiz==='theme-0').last,5);
 assert.ok(v2History.rows.every(row=>row.fingerprint!==oldFingerprint));
 await otherPhone.quizSyncRefresh();assert.equal(otherPhone.quizLeaderboard().find(p=>p.id==='alpha').score,10,'Historical scores do not inflate current standings');
 const historyMarkup=otherPhone.quizHistoryMarkup();assert.match(historyMarkup,/Previous versions/);assert.match(historyMarkup,/8\/10/);assert.match(historyMarkup,/Previous quiz/);assert.match(historyMarkup,/separate from current standings/);assert.match(historyMarkup,/traveller-identity|participant-avatar/,'Shared identity styling accompanies historical scores');
 otherPhone.document.documentElement.lang='zh-Hans';assert.match(otherPhone.quizHistoryMarkup(),/以前版本的成绩/);otherPhone.document.documentElement.lang='en';
 assert.match(otherPhone.quizChooserMarkup(),/quiz-history/);assert.equal(JSON.stringify(resultsTab.rows),recorded);assert.equal(writes.length,historyWrites,'History reads never rewrite or rescore saved rows');
 const decodeContext=otherPhone.quizSyncContext();
 for(const corrupt of [
  data=>data.history.push(structuredClone(data.history[0])),data=>data.history[0].fingerprint=fingerprint,
  data=>data.history[0].player='unknown',data=>data.history[0].best=11,data=>data.history[0].updatedAt='2026-99-99T00:00:00Z',
  data=>data.history[0].receipt='private',data=>data.history=Array(2001).fill(data.history[0])
 ]){const invalid=structuredClone(v2History);corrupt(invalid);assert.throws(()=>otherPhone.quizSyncDecode(invalid,decodeContext),/sync_unavailable/);}
 const olderV2={...v2History};delete olderV2.history;assert.equal(otherPhone.quizSyncDecode(olderV2,decodeContext).history,null,'Missing history capability never fabricates an empty historical record');
 assert.equal(post({...payload(),v:2,fingerprint:oldFingerprint}).error,'source_changed','Old scores are not writable with the new source');
 resultsTab.rows.push(structuredClone(resultsTab.rows.at(-1)));assert.equal(response(server.doGet({parameter:{v:'2',trip:'example'}})).error,'invalid_results','Duplicate historical attempts fail instead of double counting');resultsTab.rows.pop();
 resultsTab.rows=savedResults;
 // A reviewed reset uses a source-owned epoch and an authorized result clear.
 // Old device answers/outboxes cannot recreate the removed shared scores.
 const resetSource=structuredClone(source);resetSource.sections.overview.quiz.resultsEpoch=1;schema.sectionKeys(resetSource.sections,'example');
 const sourceBeforeReset=sourceRows.slice(),resultBeforeReset=structuredClone(resultsTab.rows);
 sourceRows.splice(0,sourceRows.length,config('overview',resetSource.sections.overview),...Object.entries(resetSource.sections.quiz).map(([id,q])=>config('quiz '+id,q)),sourceBeforeReset.at(-1));resultsTab.rows=[HEADER.slice()];
 const resetStore=new Map(phone.store),staleOutbox={...payload({attempt:'reset-stale-attempt-000001',submitted:10}),v:2};resetStore.set(phone.quizSyncPendingKey(staleOutbox),JSON.stringify(staleOutbox));
 const resetClient=browser(resetStore,resetSource);choose(resetClient);assert.notEqual(resetClient.quizFingerprint(resetClient.currentQuiz()),fingerprint);assert.equal(resetClient.quizState().best,null);assert.equal(resetClient.quizState().checked.filter(Boolean).length,0,'Reset ignores old local completion and answers');
 const resetRequestCount=requests.filter(r=>r.options.method==='POST').length;await resetClient.quizSyncRefresh();assert.equal(requests.filter(r=>r.options.method==='POST').length,resetRequestCount,'Stale queued answers are never replayed after a reset');assert.equal(resetClient.quizLeaderboard().find(p=>p.id==='alpha').completed,0);assert.equal(resetClient.quizHistoryMarkup(),'');
 assert.equal(post(staleOutbox).error,'source_changed');assert.equal(resultsTab.rows.length,1,'Old clients cannot recreate cleared scores');
 answer(resetClient);await resetClient.quizSyncFlush();assert.equal(resultsTab.rows.length,2);assert.equal(resultsTab.rows[1][6],1);assert.equal(resetClient.quizFingerprint(resetClient.currentQuiz()),server.qFingerprint(server.qCatalog('example').quizzes[0]),'New client and server agree on reset fingerprints');
 for(const epoch of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1]){const invalid=structuredClone(resetSource);invalid.sections.overview.quiz.resultsEpoch=epoch;assert.throws(()=>schema.sectionKeys(invalid.sections,'example'));}
 sourceRows.splice(0,sourceRows.length,...sourceBeforeReset);resultsTab.rows=resultBeforeReset;
 // Real Apps Script reads exceeded the former 12-second browser deadline.
 // Advance a fake clock, preserving the actual transport/decoder/ACK path.
 const slowRead=browser(),readGate=delayedTransport(slowRead),beforeSlowRead=writes.length;
 const pendingRead=slowRead.quizSyncRequest(slowRead.quizSyncContext());await readGate.entered;
 assert.ok([...slowRead.timers.values()].some(timer=>timer.ms===60000),'Actual GET transport has a bounded 60-second deadline');
 slowRead.advanceTime(16000);assert.equal(readGate.request().options.signal.aborted,false,'A valid response after 12 seconds must still be accepted');
 readGate.release();await pendingRead;assert.equal(slowRead.timers.size,0,'Successful reads clear their deadline timer');assert.equal(writes.length,beforeSlowRead,'Delayed GET never writes results');
 const slowPost=browser();choose(slowPost,'beta');answer(slowPost);slowPost.timers.clear();
 const postGate=delayedTransport(slowPost),pendingPost=slowPost.quizSyncFlush();await postGate.entered;
 assert.match(slowPost.quizStorageNote(),/Saving answers…/);assert.doesNotMatch(slowPost.quizStorageNote(),/data-quiz-action=/,'An in-flight save has no competing manual refresh');
 assert.ok([...slowPost.timers.values()].some(timer=>timer.ms===60000),'POST uses the same bounded Apps Script budget');
 slowPost.advanceTime(16000);assert.equal(postGate.request().options.signal.aborted,false);postGate.release();await pendingPost;
 assert.equal(slowPost.quizStorageNote(),'','A delayed exact write ACK removes the saving status');
 assert.ok(![...slowPost.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')));
 const timedOut=browser();choose(timedOut,'beta');answer(timedOut);timedOut.timers.clear();
 const timeoutGate=delayedTransport(timedOut),beforeTimeoutRows=resultsTab.rows.length,pendingTimeout=timedOut.quizSyncFlush();await timeoutGate.entered;
 assert.equal(resultsTab.rows.length,beforeTimeoutRows+1,'Synthetic server persisted before the browser received its reply');
 timedOut.advanceTime(59999);assert.equal(timeoutGate.request().options.signal.aborted,false);timedOut.advanceTime(1);await pendingTimeout;
 assert.equal(timeoutGate.request().options.signal.aborted,true,'The new request deadline still aborts stalled responses');
 assert.match(timedOut.quizStorageNote(),/Sync unavailable/);
 assert.ok([...timedOut.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')),'A timeout retains the exact durable attempted write for retry');
 const timedOutBody=timeoutGate.request().options.body,persistedCount=resultsTab.rows.length;
 timedOut.fetch=async(url,options)=>{
  assert.equal(options.method,'POST');assert.equal(options.body,timedOutBody,'Retry keeps the same attempt, revision and answers');
  return {ok:true,type:'cors',json:async()=>post(JSON.parse(options.body))};
 };
 await timedOut.quizSyncFlush();assert.equal(resultsTab.rows.length,persistedCount,'An ACK lost to timeout must not create a second result row on retry');
 assert.equal(timedOut.quizStorageNote(),'','Only the exact retry ACK clears the failure status');
 assert.ok(![...timedOut.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')),'Only the exact persisted duplicate ACK clears retry state');
 // Refresh uploads first and uses the acknowledged response as its shared read.
 const fast=browser();choose(fast,'beta');for(let i=0;i<10;i++)answer(fast);
 assert.match(fast.quizChooserMarkup(),/Awaiting sync/,'Local completion is explicitly pending before acknowledgement');
 const beforeFast=requests.length;await fast.quizSyncRefresh();
 assert.deepEqual(requests.slice(beforeFast).map(request=>request.options.method),['POST'],'Refresh avoids GET before or after its exact acknowledged save');
 assert.doesNotMatch(fast.quizChooserMarkup(),/Awaiting sync/,'An exact ACK removes the pending completion label');
 const guestComplete=browser();choose(guestComplete,'device');for(let i=0;i<10;i++)answer(guestComplete);
 assert.doesNotMatch(guestComplete.quizChooserMarkup(),/Awaiting sync/,'Guest completion is local and never awaits upload');
 vm.runInContext("document.documentElement.lang='zh'",guestComplete);
 assert.doesNotMatch(guestComplete.quizChooserMarkup(),/等待同步/,'Chinese Guest completion also stays explicitly local');
 // Simultaneous opens/Refresh clicks share one in-flight read, not a GET queue.
 const coalesced=browser();choose(coalesced);let releaseRead,enteredRead;
 const readEntered=new Promise(resolve=>{enteredRead=resolve;});
 holdNext={started:enteredRead,wait:new Promise(resolve=>{releaseRead=resolve;})};
 const beforeCoalesced=requests.length,refreshA=coalesced.quizSyncRefresh();await readEntered;
 assert.match(coalesced.quizStorageNote(),/Loading scores…/);assert.doesNotMatch(coalesced.quizStorageNote(),/data-quiz-action=/);
 const refreshB=coalesced.quizSyncRefresh(),refreshC=coalesced.quizSyncRefresh();
 assert.equal(refreshA,refreshB);assert.equal(refreshA,refreshC);
 releaseRead();await Promise.all([refreshA,refreshB,refreshC]);
 assert.equal(coalesced.quizStorageNote(),'','A successful first score read leaves no routine banner');
 assert.deepEqual(requests.slice(beforeCoalesced).map(request=>request.options.method),['GET'],'Duplicate refreshes make only one request');
 const afterCoalesced=requests.length;await coalesced.quizSyncRefresh();
 assert.equal(requests.length,afterCoalesced+1,'A later intentional Refresh still gets fresh results');
 // A refresh without an exact save receipt retains the outbox and does not mask failure with GET.
 const failedFast=browser();choose(failedFast,'beta');answer(failedFast);
 replyOverride=()=>({...get('example'),v:2,rows:[]});
 const beforeFailedFast=requests.length;await failedFast.quizSyncRefresh();
 assert.deepEqual(requests.slice(beforeFailedFast).map(request=>request.options.method),['POST']);
 assert.match(failedFast.quizStorageNote(),/Sync unavailable/);
 assert.ok([...failedFast.store.keys()].some(key=>key.startsWith('emilie-quiz-outbox:')));
 replyOverride=null;
 const app=browser(new Map(),source,{quiz:true});await app.discoverAppSync('example');const appBefore=requests.length;choose(app,'beta');answer(app);await app.quizSyncRefresh();
 assert.ok(requests.slice(appBefore).some(r=>r.options.method==='POST'),'D1 routing retains the existing quiz save protocol');assert.ok(requests.slice(appBefore).every(r=>new URL(r.url).origin==='https://synthetic.invalid'&&new URL(r.url).pathname==='/api/trips/example/quiz'));
 app.fetch=async(url)=>{assert.equal(new URL(url).pathname,'/api/sync/config');return {ok:false,status:404,text:async()=>''};};await app.discoverAppSync('example',{force:true});assert.equal(app.quizSyncContext().endpoint,'https://synthetic.invalid/api/trips/example/quiz','Known app quiz never returns to legacy after404');
 const frozen=JSON.stringify(source);await otherPhone.quizSyncRefresh();assert.equal(JSON.stringify(source),frozen,'No itinerary/config data is modified by sync');
 assert.ok(writes.every(([name,r,c,n,m])=>name==='Quiz Results'&&r>=2&&c===1&&n===1&&m===11));
 console.log('Quiz sync passed: strict endpoint/schema and payloads, server scoring, fixed-tab writes, idempotency/locks, shared progress/completion/rankings, bounded delayed-response transport, persisted-before-timeout exact ACK replay, durable offline retry, stale-source guard and local-only fallback. Actual Google deployment/CORS/browser validation remains required.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
