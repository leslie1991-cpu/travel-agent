const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const schema=require('../scripts/website-schema.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{checkPrivacy}=require('../scripts/privacy-check.cjs');
const copy=value=>JSON.parse(JSON.stringify(value)),pair=(en,zh)=>[en,zh],date='2099-01-02',endpoint='https://script.google.com/macros/s/syntheticDinnerDeployment123456789/exec';
const dinner={city:'Example City',from:'hotel',directionLabel:pair('Directions','路线'),intro:pair('Choose a restaurant','选择餐厅'),suggestedStart:'18:00',groups:[[pair('Local food','本地菜'),['alpha','beta'].map(name=>({name:'Restaurant '+name,source:'https://example.org/'+name,dish:pair('Example dish','示例菜'),queue:pair('Booking not confirmed','尚未确认预订')}))]]};
dinner.groups.push([pair('Japanese','日式'),dinner.groups[0][1].splice(1)]);
const trip={days:[],images:{},sections:{overview:{participants:[{id:'alpha',name:pair('Alex','艾力')},{id:'beta',name:pair('Sam','小森')}],dinnerVoting:{endpoint}},route:{[date]:{dinner}},points:{hotel:['Example hotel','示例酒店',[1,1]]}}};
schema.sectionKeys(trip.sections,'example');
const combinedPolicy=copy(trip);combinedPolicy.sections.overview.lunchVoting={endpoint};
schema.sectionKeys(combinedPolicy.sections,'example');
const combinedExport=projectExport({trips:{example:combinedPolicy}});checkPrivacy(combinedExport);
assert.equal(combinedExport.trips.example.sections.overview.lunchVoting.endpoint,combinedExport.trips.example.sections.overview.dinnerVoting.endpoint,'Strict source and export validation must permit the shared Food Votes endpoint');
for(const mutate of [t=>{t.sections.overview.dinnerVoting.extra=true;},t=>{t.sections.overview.dinnerVoting.endpoint=endpoint+'?token=secret';},t=>{t.sections.overview.dinnerVoting.endpoint='https://example.org/exec';},t=>{delete t.sections.overview.participants;},t=>{t.sections.overview.participants[0].id='device';},t=>{t.sections.overview.dinnerVoting=null;}]){const bad=copy(trip);mutate(bad);assert.throws(()=>schema.sectionKeys(bad.sections,'example'));}
const exported=projectExport({registry:[],trips:{example:trip}});checkPrivacy(exported);assert.equal(exported.trips.example.sections.overview.dinnerVoting.endpoint,endpoint);
const headers=['Trip ID','Dinner date','Fingerprint','Player ID','Choice ID','Revision','Request ID','Payload hash','Updated at'],writes=[],reads=[];
class Tab{
 constructor(name,rows){this.name=name;this.rows=rows;}
 getLastRow(){return this.rows.length;}getLastColumn(){return Math.max(0,...this.rows.map(row=>row.length));}
 getRange(r,c,n=1,m=1){const tab=this;return {
  getValues(){reads.push([tab.name,r,c]);return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>tab.rows[r+i-1]?.[c+j-1]??''));},getValue(){return this.getValues()[0][0];},
  setNumberFormat(format){assert.equal(format,'@');assert.ok(['Dinner Votes','Lunch Votes'].includes(tab.name));return this;},
  setValues(values){assert.ok(['Dinner Votes','Lunch Votes'].includes(tab.name),'Never write trip/quiz/booking/finance tabs');assert.equal(c,1);assert.equal(m,9);writes.push([r,copy(values)]);for(let i=0;i<n;i++)tab.rows[r+i-1]=copy(values[i]);return this;}
 };}
}
const config=(key,value)=>[...Array(11).fill(''),key,JSON.stringify(value)];
const sourceRows=[config('overview',trip.sections.overview),config('route '+date,{dinner}),config('bookings',{private:'PRIVATE_SENTINEL'})];
const tabs=new Map([['Website Data',new Tab('Website Data',copy(sourceRows))],['Dinner Votes',new Tab('Dinner Votes',[headers.slice()])]]),book={getSheetByName:name=>tabs.get(name),insertSheet:name=>{assert.equal(name,'Dinner Votes');const tab=new Tab(name,[]);tabs.set(name,tab);return tab;}};
let locked=false,serviceMeal=null;
const server=vm.createContext({SpreadsheetApp:{openById:id=>{assert.equal(id,'syntheticWorkbookId123456789');return book;},flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:key=>{if(key==='MEAL_KIND')return serviceMeal;if(['DINNER_TRIP_ALIASES','LUNCH_TRIP_ALIASES'].includes(key))return null;assert.ok(['DINNER_TRIPS','LUNCH_TRIPS'].includes(key));return JSON.stringify({example:'syntheticWorkbookId123456789'});}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]},LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock(){}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({text,setMimeType(){return this;}})}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dinner-voting/Code.gs'),'utf8'),server);
const decode=output=>JSON.parse(output.text),get=()=>decode(server.doGet({parameter:{v:'2',trip:'example'}})),post=body=>decode(server.doPost({postData:{contents:JSON.stringify(body)}}));
const ballot=get().catalog[0],choice=ballot.options[0],other=ballot.options[1];
function payload(values={}){return {v:1,trip:'example',date,fingerprint:ballot.fingerprint,player:'alpha',choice,before:0,request:crypto.randomUUID(),...values};}
const first=payload();assert.deepEqual(post(first).votes[0].choice,[choice]);assert.equal(post(first).ack.revision,1);assert.equal(writes.length,1,'Retries do not double count');
assert.equal(post(Object.fromEntries(Object.entries(first).reverse())).ok,true,'Property order does not break idempotency');
assert.equal(post({...first,choice:other}).error,'request_conflict');assert.equal(post(payload()).error,'revision_conflict');
assert.deepEqual(post(payload({before:1,choice:other})).votes[0].choice,[other]);assert.equal(tabs.get('Dinner Votes').rows.length,2,'Changing a vote updates its one row');
assert.deepEqual(post(payload({before:2,choice:null})).votes[0].choice,[],'Withdraw without deleting the record');
for(const bad of [{...payload(),player:'device'},{...payload(),choice:'option-unknown'},{...payload(),fingerprint:'stale'},{...payload(),workbook:'arbitrary'},{...payload(),player:'=FORMULA()'},{...payload(),before:-1}])assert.equal(post(bad).ok,false);
const multi=payload({v:2,before:3,choice:[choice,other]});assert.deepEqual(post(multi).votes[0].choice,[choice,other].sort());
assert.equal(post(multi).ack.revision,4,'Retrying a multi-vote is idempotent');
assert.deepEqual(post(payload({v:2,before:4,choice:[other]})).votes[0].choice,[other],'Withdraw only one selected restaurant');
for(const selection of [[choice,choice],['option-unknown'],null,choice,{},Array(101).fill(choice)])assert.equal(post(payload({v:2,before:5,choice:selection})).ok,false,'Reject invalid or duplicate selections');
assert.equal(decode(server.doGet({parameter:{v:'1',trip:'example'}})).ok,false,'Legacy clients cannot load and overwrite multi-votes');
locked=true;assert.equal(post(payload()).error,'busy');locked=false;
const originalCatalog=server.dCatalog;let catalogReads=0;server.dCatalog=(...args)=>{const current=originalCatalog(...args);if(++catalogReads===2)current.players=current.players.filter(player=>player!=='beta');return current;};
const beforeRace=writes.length;assert.equal(post(payload({player:'beta'})).error,'source_changed');assert.equal(writes.length,beforeRace,'A participant removed during validation cannot receive a new vote');server.dCatalog=originalCatalog;
const preserved=copy(tabs.get('Website Data').rows);assert.ok(!reads.some(([name,r,c])=>name==='Website Data'&&r===3&&c===13),'Never read booking values');assert.doesNotMatch(JSON.stringify(get()),/Restaurant|PRIVATE_SENTINEL|Workbook|Alex/);
const beforeSetup=JSON.stringify(tabs.get('Dinner Votes').rows);server.setupDinnerVotes();assert.equal(JSON.stringify(tabs.get('Dinner Votes').rows),beforeSetup,'Setup preserves votes');
// Client tests execute the shipped script using two independent stores.
tabs.get('Dinner Votes').rows=[headers.slice()];writes.length=0;
const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),script=template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n');
let offline=false,loseReply=false,invalidReply=false,holdPost=null;
function browser(store=new Map(),input=trip,appServices=null){
 const calls=[],nodes=new Map(),element=id=>{if(!nodes.has(id))nodes.set(id,{listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},querySelector:()=>null,querySelectorAll:()=>[],classList:{add(){},toggle(){}}});return nodes.get(id);};
 const document={documentElement:{lang:'en'},getElementById:element,querySelector:()=>null,querySelectorAll:()=>[]};
 const ctx=vm.createContext({document,location:{origin:'https://synthetic.invalid'},URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,crypto:{randomUUID:()=>crypto.randomUUID()},window:{matchMedia:()=>({matches:false})},localStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)},fetch:async(url,options)=>{
  if(new URL(url).pathname==='/api/sync/config')return appServices?{ok:true,status:200,text:async()=>JSON.stringify({v:1,ok:true,trip:'example',services:{expenses:false,quiz:false,lunch:false,dinner:false,...appServices}})}:{ok:false,status:404,text:async()=>''};
  calls.push({url,options});assert.equal(options.credentials,'omit');assert.equal(options.mode,'cors');if(offline)throw Error('Offline');
  if(options.method==='POST'&&holdPost){const gate=holdPost;holdPost=null;gate.started();await gate.wait;}
  const result=options.method==='POST'?post(JSON.parse(options.body)):decode(server.doGet({parameter:Object.fromEntries(new URL(url).searchParams)}));if(options.method==='POST'&&loseReply){loseReply=false;throw Error('Reply lost after save');}
  return {ok:true,type:'cors',json:async()=>invalidReply?{v:1,ok:true,trip:'wrong',catalog:[],votes:[]}:result};
 }});
 vm.runInContext(script,ctx);if(!appServices)vm.runInContext("Object.assign(appSyncState('example'),{legacy404:true,checked:Date.now()});",ctx);ctx.fixture=copy(input);vm.runInContext("registryView={registryAuthority:'legacy'};tripData=fixture;trip=fixture.days;activeTrip={key:'example'};",ctx);ctx.dinner=ctx.fixture.sections.route[date].dinner;ctx.store=store;ctx.calls=calls;return ctx;
}
async function main(){
 // Late responses reconcile their original durable ballot, but cannot repaint
 // a newer menu, removed meal or another trip's same-date card.
 for(const meal of ['lunch','dinner'])for(const language of ['en','zh-Hans'])for(const scenario of ['replacement-get','replacement-ack','trip-get','removed-ack','replacement-start']){
  const model=copy(trip);model.sections.overview[meal+'Voting']={endpoint};model.sections.route[date][meal]={...copy(dinner),meal};
  const client=browser(new Map(),model);client.store.set('emilie-profile:v1','alpha');client.document.documentElement.lang=language;
  const original=client.fixture.sections.route[date][meal],context=client.dinnerVoteContext(original,date),saving=scenario.endsWith('ack'),lateStart=scenario.endsWith('start');context.state.resetEpoch=900;
  let release,entered,posts=0;const started=new Promise(resolve=>entered=resolve);
  const reply=body=>({v:2,ok:true,trip:'example',meal,resetEpoch:900,catalog:[{date,fingerprint:context.fingerprint,options:copy(context.choices)}],votes:body?[{date,fingerprint:context.fingerprint,player:body.player,choice:body.choice,revision:body.before+1}]:[],...(body?{ack:{request:body.request,date,player:body.player,fingerprint:context.fingerprint,revision:body.before+1}}:{})});
  client.fetch=async(url,options)=>{
   const body=options.method==='POST'?JSON.parse(options.body):null;if(body)posts++;
   if(Boolean(body)===saving){entered();await new Promise(resolve=>release=resolve);}
   return {ok:true,type:'cors',json:async()=>reply(body)};
  };
  if(saving){context.state.loaded=true;context.state.records={};}
  let job;if(!lateStart){job=saving?client.castDinnerVote(original,date,context.choices[0]):client.syncDinnerVotes(original,date);await started;}
  const savedRequest=context.state.pending?.request;if(saving)assert(savedRequest,'request is durable before transport acknowledgement');
  const replacement={...copy(original),groups:[[pair('New menu','新菜单'),[{id:'replacement-place',name:pair('New restaurant','新餐厅'),source:'https://example.org/replacement'}]]]};
  client.replacement=replacement;
  vm.runInContext('tripData.sections.route["'+date+'"]["'+meal+'"]=replacement;',client);
  if(scenario.startsWith('trip'))vm.runInContext('activeTrip={key:"other"};Object.assign(appSyncState("other"),{legacy404:true,checked:Date.now()});',client);
  const current=client.dinnerVoteContext(replacement,date);current.state.loaded=true;current.state.records.alpha={choice:['replacement-place'],revision:1};
  const status={textContent:''},button={dataset:{dinnerChoice:'replacement-place'},setAttribute(key,value){this[key]=value;}};
  const panel=vm.runInContext('panel',client);panel.querySelector=selector=>selector.startsWith('[data-dinner-ballot')?{querySelector:()=>status}:null;panel.querySelectorAll=selector=>selector.includes('data-dinner-choice')?[button]:[];
  client.mountDinnerVotes(replacement,date);
  const display=()=>JSON.stringify({status:status.textContent,pressed:button['aria-pressed'],label:button['aria-label'],html:button.innerHTML});
  const before=display();assert.equal(button['aria-pressed'],'true');
  if(lateStart){job=client.syncDinnerVotes(original,date);assert.equal(display(),before,meal+'/'+language+': queued old ballot cannot repaint at request start');await started;}
  if(scenario.startsWith('removed'))vm.runInContext('delete tripData.sections.route["'+date+'"]["'+meal+'"]',client);
  release();await job;
  assert.equal(display(),before,meal+'/'+language+'/'+scenario+': stale completion cannot repaint the current card');
  assert.equal(current.state.records.alpha.revision,1);assert.equal(context.state.busy,false);assert.equal(context.state.resetEpoch,900);
  if(saving){
   assert.equal(posts,1);assert.equal(context.state.pending,null,'matching old ACK still clears its durable request');
   assert.deepEqual(copy(context.state.records.alpha.choice),[context.choices[0]]);
   const persisted=JSON.parse(client.store.get('emilie-dinner:v1:'+context.key));assert.equal(persisted.pending,null);assert.equal(persisted.resetEpoch,900);assert.deepEqual(persisted.intents.alpha,{});
  }else{assert.equal(posts,0);assert.equal(context.state.loaded,true,'old GET still reconciles its original state');}
 }
 const a=browser(),b=browser();a.store.set('emilie-profile:v1','alpha');b.store.set('emilie-profile:v1','beta');
 assert.equal(a.dinnerVoteContext(a.dinner,date).state.loaded,false);
 await a.syncDinnerVotes(a.dinner,date);await b.syncDinnerVotes(b.dinner,date);
 assert.deepEqual(copy(a.dinnerVoteContext(a.dinner,date).choices),ballot.options,'Server/client identity parity');
 await a.castDinnerVote(a.dinner,date,choice);await b.castDinnerVote(b.dinner,date,choice);await a.syncDinnerVotes(a.dinner,date);
 assert.equal(Object.values(a.dinnerVoteContext(a.dinner,date).state.records).filter(row=>row.choice.includes(choice)).length,2,'Two devices share acknowledged counts');
 await a.castDinnerVote(a.dinner,date,other);await b.syncDinnerVotes(b.dinner,date);assert.deepEqual(copy(b.dinnerVoteContext(b.dinner,date).state.records.alpha.choice),[choice,other].sort(),'Voting for a second cuisine retains the first vote');
 await a.castDinnerVote(a.dinner,date,other);assert.deepEqual(copy(a.dinnerVoteContext(a.dinner,date).state.records.alpha.choice),[choice]);
 offline=true;await a.castDinnerVote(a.dinner,date,choice);assert.ok(Object.keys(a.dinnerVoteContext(a.dinner,date).state.intents.alpha).length);assert.deepEqual(copy(a.dinnerVoteContext(a.dinner,date).state.records.alpha.choice),[choice],'Pending withdrawal does not alter acknowledged counts');offline=false;
 const reopened=browser(a.store);await reopened.syncDinnerVotes(reopened.dinner,date);assert.equal(reopened.dinnerVoteContext(reopened.dinner,date).state.pending,null);assert.deepEqual(copy(reopened.dinnerVoteContext(reopened.dinner,date).state.records.alpha.choice),[]);
 loseReply=true;await reopened.castDinnerVote(reopened.dinner,date,other);assert.ok(reopened.dinnerVoteContext(reopened.dinner,date).state.pending);
 const uncertain=browser(a.store),rows=tabs.get('Dinner Votes').rows.length;await uncertain.syncDinnerVotes(uncertain.dinner,date);assert.equal(tabs.get('Dinner Votes').rows.length,rows);assert.equal(uncertain.dinnerVoteContext(uncertain.dinner,date).state.pending,null,'Unknown save outcome recovers idempotently after reload');
 const stale=browser();stale.store.set('emilie-profile:v1','alpha');await stale.syncDinnerVotes(stale.dinner,date);
 await uncertain.castDinnerVote(uncertain.dinner,date,other);await stale.castDinnerVote(stale.dinner,date,choice);assert.equal(stale.dinnerVoteContext(stale.dinner,date).state.error,'','Explicit choice intent can rebase without replacing a newer ballot');
 invalidReply=true;await b.syncDinnerVotes(b.dinner,date);assert.equal(b.dinnerVoteContext(b.dinner,date).state.error,'invalid_reply');invalidReply=false;
 // Multiple rapid choices remain interactive during a POST and survive reload.
 const rapid=browser();rapid.store.set('emilie-profile:v1','beta');await rapid.syncDinnerVotes(rapid.dinner,date);
 let releasePost,startedPost;const enteredPost=new Promise(resolve=>{startedPost=resolve;});
 holdPost={started:startedPost,wait:new Promise(resolve=>{releasePost=resolve;})};
 const firstTap=rapid.castDinnerVote(rapid.dinner,date,other);await enteredPost;
 await rapid.castDinnerVote(rapid.dinner,date,choice);
 assert.equal(rapid.dinnerCanVote(rapid.dinnerVoteContext(rapid.dinner,date)),true);
 const desired=copy(rapid.dinnerDesired(rapid.dinnerVoteContext(rapid.dinner,date)));
 releasePost();await firstTap;
 assert.deepEqual(copy(rapid.dinnerVoteContext(rapid.dinner,date).state.records.beta.choice),desired);
 // A competing phone can change an unrelated choice after our GET. Rebase only
 // our explicit toggle and retain that remote selection.
 const raceA=browser(),raceB=browser();raceA.store.set('emilie-profile:v1','alpha');raceB.store.set('emilie-profile:v1','alpha');
 await raceA.syncDinnerVotes(raceA.dinner,date);await raceB.syncDinnerVotes(raceB.dinner,date);
 // Establish a clear base for the two-choice concurrency scenario.
 for(const id of [choice,other])if(raceA.dinnerDesired(raceA.dinnerVoteContext(raceA.dinner,date)).includes(id))await raceA.castDinnerVote(raceA.dinner,date,id);
 await raceB.syncDinnerVotes(raceB.dinner,date);
 let releaseRace,startRace;const raceEntered=new Promise(resolve=>{startRace=resolve;});
 holdPost={started:startRace,wait:new Promise(resolve=>{releaseRace=resolve;})};
 const inFlight=raceA.castDinnerVote(raceA.dinner,date,choice);await raceEntered;
 await raceB.castDinnerVote(raceB.dinner,date,other);releaseRace();await inFlight;
 assert.deepEqual(copy(raceA.dinnerVoteContext(raceA.dinner,date).state.records.alpha.choice),[choice,other].sort(),'Concurrent unrelated choice survives rebase');
 offline=true;await raceA.castDinnerVote(raceA.dinner,date,choice);await raceA.castDinnerVote(raceA.dinner,date,other);offline=false;
 const reloadRapid=browser(raceA.store);await reloadRapid.syncDinnerVotes(reloadRapid.dinner,date);
 assert.deepEqual(copy(reloadRapid.dinnerVoteContext(reloadRapid.dinner,date).state.records.alpha.choice),[],'Multiple offline withdrawals survive reload');
 const original=get(),reply=copy(original);reply.votes.push(copy(reply.votes[0]));assert.throws(()=>a.dinnerReply(reply,a.dinnerVoteContext(a.dinner,date)),/invalid_reply/);
 const reordered=copy(a.dinner);reordered.groups[0][1].reverse();assert.equal(a.dinnerVoteContext(reordered,date).fingerprint,ballot.fingerprint,'Reordering choices preserves identity');
 const duplicate=copy(a.dinner);duplicate.groups.push([pair('Other group','其他'),[copy(duplicate.groups[0][1][0])]]);assert.equal(a.dinnerVoteContext(duplicate,date).fingerprint,ballot.fingerprint,'Repeated display of a restaurant cannot create extra votes');
 const localTrip=copy(trip);delete localTrip.sections.overview.dinnerVoting;localTrip.sections.overview.participants[0].image='alex';localTrip.images.alex={path:'/images/example/alex.webp'};const local=browser(new Map(),localTrip);local.store.set('emilie-profile:v1','alpha');await local.castDinnerVote(local.dinner,date,choice);const localReload=browser(local.store,localTrip);assert.deepEqual(copy(localReload.dinnerVoteContext(localReload.dinner,date).state.records.alpha.choice),[choice]);
 const panel=vm.runInContext('panel',local),status={textContent:''},button={dataset:{dinnerChoice:choice},setAttribute(key,value){this[key]=value;}},voters={dataset:{dinnerVoters:choice},innerHTML:''};
 panel.querySelector=()=>({querySelector:()=>status});panel.querySelectorAll=selector=>selector.includes('data-dinner-choice')?[button]:[voters];
 local.mountDinnerVotes(local.dinner,date);assert.equal(button['aria-pressed'],'true');assert.match(voters.innerHTML,/class="trip-avatar/);assert.match(voters.innerHTML,/src="\/images\/example\/alex.webp"/);assert.match(voters.innerHTML,/aria-label="Voted: Alex"/);assert.doesNotMatch(voters.innerHTML,/>Alex</,'Voter name is accessible, not a repeated visible text line');assert.match(status.textContent,/Saved in this browser/);assert.doesNotMatch(status.textContent,/Shared/);
 // Voters reuse participant portraits/blank circles, localize names and exclude unacknowledged votes.
 const avatarState=local.dinnerVoteContext(local.dinner,date).state;
 avatarState.records.beta={choice:[choice],revision:1};
 local.mountDinnerVotes(local.dinner,date);
 assert.equal((voters.innerHTML.match(/class="trip-avatar/g)||[]).length,2);
 assert.equal((voters.innerHTML.match(/is-empty/g)||[]).length,1,'Missing portrait retains a blank circle');
 assert.match(voters.innerHTML,/Voted: Alex, Sam/);
 local.document.documentElement.lang='zh-Hans';local.mountDinnerVotes(local.dinner,date);assert.match(voters.innerHTML,/已投票：艾力、小森/);
 local.document.documentElement.lang='en';delete avatarState.records.beta;
 avatarState.pending={player:'beta',choice:[choice]};local.mountDinnerVotes(local.dinner,date);assert.equal((voters.innerHTML.match(/class="trip-avatar/g)||[]).length,1,'Pending shared selections do not add a voter portrait');avatarState.pending=null;
 avatarState.loaded=false;local.mountDinnerVotes(local.dinner,date);assert.equal(voters.innerHTML,'','Unloaded shared votes have no portraits');avatarState.loaded=true;
 const failedAvatar={tagName:'IMG',closest:selector=>selector==='.trip-avatar'?{}:null,parentElement:{classList:{add(value){this.value=value;}}},remove(){this.removed=true;}};
 panel.listeners.error({target:failedAvatar});assert.equal(failedAvatar.parentElement.classList.value,'is-empty');assert.equal(failedAvatar.removed,true,'Broken portrait retains the blank circle');
 panel.listeners.click({target:{closest:selector=>selector==='[data-dinner-choice]'?{dataset:{dinnerDate:date,dinnerChoice:other}}:null}});assert.deepEqual(copy(local.dinnerVoteContext(local.dinner,date).state.records.alpha.choice),[choice,other].sort(),'Shipped delegated click adds a vote without replacing the first');
 await local.castDinnerVote(local.dinner,date,choice);assert.deepEqual(copy(local.dinnerVoteContext(local.dinner,date).state.records.alpha.choice),[other],'Withdrawing first cuisine retains second');
 const multiReload=browser(local.store,localTrip);assert.deepEqual(copy(multiReload.dinnerVoteContext(multiReload.dinner,date).state.records.alpha.choice),[other]);
 const legacyStore=new Map(),legacyClient=browser(legacyStore,localTrip),legacyContext=legacyClient.dinnerVoteContext(legacyClient.dinner,date);
 legacyStore.set('emilie-dinner:v1:'+legacyContext.key,JSON.stringify({records:{alpha:{choice,revision:3}},pending:null}));
 const migrated=browser(legacyStore,localTrip);assert.deepEqual(copy(migrated.dinnerVoteContext(migrated.dinner,date).state.records.alpha.choice),[choice],'Retain legacy local single-choice votes');
 vm.runInContext('trip=[{date:"'+date+'"}];',local);local.setUserProfile('beta');assert.equal(local.dinnerVoteContext(local.dinner,date).player,'beta','Native profile selection uses prepared participant IDs');
 const blocked=browser(new Map(),localTrip);blocked.localStorage.setItem=()=>{throw Error('Storage full');};blocked.store.set('emilie-profile:v1','alpha');await blocked.castDinnerVote(blocked.dinner,date,choice);assert.equal(blocked.dinnerVoteContext(blocked.dinner,date).state.storage,false,'Blocked storage retains memory without claiming durable saving');
 local.store.set('emilie-profile:v1','alpha');
 for(const lang of ['en','zh-Hans']){local.document.documentElement.lang=lang;const markup=local.dinnerOptions(local.dinner,date);assert.doesNotMatch(markup,/data-dinner-player/);assert.equal((markup.match(/data-dinner-choice=/g)||[]).length,2);assert.match(markup,/<a href=/);assert.ok(markup.includes('Restaurant alpha')&&markup.includes('Restaurant beta'));}

 // A saved v1 request with an unknown outcome retains its request/hash and replays safely.
 const legacyPending=payload({player:'beta',choice,before:get().votes.find(row=>row.player==='beta').revision});
 const legacySaved=post(legacyPending);assert.equal(legacySaved.ok,true);
 const legacyPendingStore=new Map([['emilie-profile:v1','beta']]);
 const legacyPendingClient=browser(legacyPendingStore),legacyPendingContext=legacyPendingClient.dinnerVoteContext(legacyPendingClient.dinner,date);
 legacyPendingStore.set('emilie-dinner:v1:'+legacyPendingContext.key,JSON.stringify({records:{},pending:legacyPending}));
 const retryLegacy=browser(legacyPendingStore),beforeLegacyRetry=writes.length;
 await retryLegacy.syncDinnerVotes(retryLegacy.dinner,date);
 assert.equal(writes.length,beforeLegacyRetry,'Legacy unknown-save retry does not duplicate or overwrite the saved ballot');
 assert.equal(retryLegacy.dinnerVoteContext(retryLegacy.dinner,date).state.pending,null);
 assert.deepEqual(copy(retryLegacy.dinnerVoteContext(retryLegacy.dinner,date).state.records.beta.choice),[choice]);
 // Reject malformed selection arrays from a server without counting them.
 for(const selections of [[choice,choice],['option-unknown'],null,choice]){
  const badReply=copy(get());badReply.votes[0].choice=selections;
  assert.throws(()=>a.dinnerReply(badReply,a.dinnerVoteContext(a.dinner,date)),/invalid_reply/);
 }
 // A single dinner disclosure contains flat restaurant rows, never cuisine disclosures.
 const alphaChoice=local.dinnerChoice(local.dinner.groups[0][1][0]),betaChoice=local.dinnerChoice(local.dinner.groups[1][1][0]),localContext=local.dinnerVoteContext(local.dinner,date);
 localContext.state.records={alpha:{choice:[alphaChoice,betaChoice],revision:10},beta:{choice:[betaChoice],revision:1}};
 assert.equal(local.dinnerRankedOptions(local.dinner,date)[0].choice,betaChoice,'Most votes ranks first');
 const rankedMarkup=local.dinnerOptions(local.dinner,date);
 assert.ok(rankedMarkup.indexOf('data-dinner-row="'+betaChoice+'"')<rankedMarkup.indexOf('data-dinner-row="'+alphaChoice+'"'));
 assert.equal((rankedMarkup.match(/data-dinner-disclosure=/g)??[]).length,1);
 assert.equal((rankedMarkup.match(/data-dinner-restaurant=/g)??[]).length,2);
 assert.doesNotMatch(rankedMarkup,/data-dinner-group=|meal-choice-group/,'Cuisine is a label, not an extra disclosure');
 assert.equal((rankedMarkup.match(/class="dinner-cuisine"/g)??[]).length,2);
 assert.doesNotMatch(rankedMarkup,/dinner-cuisine-full|<strong>Restaurant /,'Expanded content does not repeat the visible restaurant name or cuisine heading');
 for(const name of ['Restaurant alpha','Restaurant beta'])assert.equal((rankedMarkup.match(/<span class="dinner-option-name">([^<]+)<\/span>/g)||[]).filter(label=>label.includes(name)).length,1,'Each restaurant has one visible name');
 for(const summary of rankedMarkup.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/g))assert.doesNotMatch(summary[1],/<button|<a /,'Voting must not also expand a restaurant');
 assert.match(rankedMarkup,/<\/details><div class="dinner-vote-actions">/,'Vote action is outside the restaurant disclosure');
 assert.equal(local.dinnerVoteLabel(localContext,betaChoice),'2','Button shows only the upvote count');
 const duplicateRows=copy(local.dinner);duplicateRows.groups.push([pair('Another cuisine','其他菜系'),[{...duplicateRows.groups[0][1][0],queue:pair('Unique extra condition','额外条件') }]]);
 assert.equal(local.dinnerRankedOptions(duplicateRows,date).length,2,'Same restaurant has one row');
 assert.ok(local.dinnerOptions(duplicateRows,date).includes('Unique extra condition')||local.dinnerOptions(duplicateRows,date).includes('额外条件'),'Merging a row preserves all source variants');
 const rowNodes=[alphaChoice,betaChoice].map(choice=>({choice,open:true}));
 const liveList={children:rowNodes,querySelector(selector){return this.children.find(row=>selector.includes(row.choice));},insertBefore(row,before){this.children.splice(this.children.indexOf(row),1);this.children.splice(before?this.children.indexOf(before):this.children.length,0,row);}};
 let focusReturned=0;local.document.activeElement={isConnected:true,closest:()=>liveList,focus(){focusReturned++;}};
 panel.querySelector=selector=>selector.includes('data-dinner-list')?liveList:{querySelector:()=>status};
 local.mountDinnerVotes(local.dinner,date);assert.equal(liveList.children[0].choice,betaChoice,'Acknowledged votes reorder existing rows');
 assert.ok(liveList.children.every(row=>row.open),'Ranking does not recreate or collapse restaurant details');assert.equal(focusReturned,1);
 localContext.state.records={};localContext.state.pending={choice:betaChoice,player:'alpha'};
 assert.equal(local.dinnerRankedOptions(local.dinner,date)[0].choice,alphaChoice,'Unconfirmed votes do not change ranking; ties retain prepared order');
 localContext.state.pending=null;
 const noPeople=copy(localTrip);delete noPeople.sections.overview.participants;const legacy=browser(new Map(),noPeople);assert.doesNotMatch(legacy.dinnerOptions(legacy.dinner,date),/class="dinner-vote-actions"/,'No empty voting rows on legacy sources');
 const changed=copy(dinner);changed.groups[0][1].pop();tabs.get('Website Data').rows[1]=config('route '+date,{dinner:changed});assert.equal(post(payload()).error,'source_changed');await b.syncDinnerVotes(b.dinner,date);assert.equal(b.dinnerVoteContext(b.dinner,date).state.error,'source_changed');
 assert.deepEqual(tabs.get('Website Data').rows[0],preserved[0]);assert.deepEqual(tabs.get('Website Data').rows[2],preserved[2]);

 // Same source restaurants/day/player must stay isolated between meals.
 const lunch={...copy(dinner),meal:'lunch',id:'lunch-event',suggestedStart:'12:15',timing:{start:'12:15',minutes:90}};
 tabs.get('Website Data').rows[1]=config('route '+date,{dinner,lunch});
 const dinnerRows=JSON.stringify(tabs.get('Dinner Votes').rows);
 tabs.set('Lunch Votes',new Tab('Lunch Votes',[headers.map(h=>h==='Dinner date'?'Lunch date':h)]));
 serviceMeal='lunch';server.setupLunchVotes();assert.throws(()=>server.setupDinnerVotes());
 const lunchCatalog=get();assert.equal(lunchCatalog.ok,true);assert.notEqual(lunchCatalog.catalog[0].fingerprint,ballot.fingerprint);
 const lunchTrip=copy(trip);lunchTrip.sections.route[date].lunch=lunch;lunchTrip.sections.overview.lunchVoting={endpoint:endpoint.replace('Dinner','Lunch')};
 const l1=browser(new Map(),lunchTrip),l2=browser(new Map(),lunchTrip);l1.store.set('emilie-profile:v1','alpha');l2.store.set('emilie-profile:v1','beta');
 const lc1=l1.fixture.sections.route[date].lunch,lc2=l2.fixture.sections.route[date].lunch;
 await l1.syncDinnerVotes(lc1,date);await l2.syncDinnerVotes(lc2,date);
 await l1.castDinnerVote(lc1,date,choice);await l1.castDinnerVote(lc1,date,other);await l2.castDinnerVote(lc2,date,choice);await l1.syncDinnerVotes(lc1,date);
 assert.deepEqual(copy(l1.dinnerVoteContext(lc1,date).state.records.alpha.choice),[choice,other].sort());
 await l1.castDinnerVote(lc1,date,choice);assert.deepEqual(copy(l1.dinnerVoteContext(lc1,date).state.records.alpha.choice),[other]);
 const lunchReload=browser(l1.store,lunchTrip);await lunchReload.syncDinnerVotes(lunchReload.fixture.sections.route[date].lunch,date);assert.deepEqual(copy(lunchReload.dinnerVoteContext(lunchReload.fixture.sections.route[date].lunch,date).state.records.alpha.choice),[other]);
 assert.equal(JSON.stringify(tabs.get('Dinner Votes').rows),dinnerRows,'Lunch service never writes dinner history');
 assert.throws(()=>l1.dinnerReply(get(),l1.dinnerVoteContext(l1.dinner,date)),/invalid_reply|source_changed/,'A lunch endpoint cannot acknowledge dinner');
 serviceMeal=null;assert.throws(()=>l1.dinnerReply(get(),l1.dinnerVoteContext(lc1,date)),/invalid_reply|source_changed/,'A dinner endpoint cannot acknowledge lunch');
 const localMeals=copy(lunchTrip);delete localMeals.sections.overview.lunchVoting;delete localMeals.sections.overview.dinnerVoting;
 const both=browser(new Map(),localMeals);both.store.set('emilie-profile:v1','alpha');const localLunch=both.fixture.sections.route[date].lunch;
 await both.castDinnerVote(localLunch,date,choice);assert.deepEqual(copy(both.dinnerVoteContext(both.dinner,date).state.records),{});
 await both.castDinnerVote(both.dinner,date,other);assert.deepEqual(copy(both.dinnerVoteContext(localLunch,date).state.records.alpha.choice),[choice]);
 assert.notEqual(both.dinnerVoteContext(localLunch,date).key,both.dinnerVoteContext(both.dinner,date).key);
 const sameReload=browser(both.store,localMeals);assert.deepEqual(copy(sameReload.dinnerVoteContext(sameReload.fixture.sections.route[date].lunch,date).state.records.alpha.choice),[choice]);
 for(const lang of ['en','zh-Hans']){both.document.documentElement.lang=lang;const markup=both.dinnerOptions(localLunch,date);assert.match(markup,/data-dinner-disclosure="lunch:/);assert.match(markup,/data-dinner-date="lunch:/);assert.ok(markup.includes(lang==='en'?'Suggested lunch':'建议午餐时间'));assert.match(markup,lang==='en'?/1h 30m/:/1小时30分钟/);}

 for(const meal of ['lunch','dinner']){
  const stable={...copy(meal==='lunch'?localLunch:both.dinner),groups:[[pair('Local','本地'),[{id:'choice-prepared',name:pair('Prepared restaurant','已备餐厅'),source:'https://example.org/prepared',dish:pair('Meal','餐点'),queue:pair('Walk in','现场候位')}]]]};
  const c=both.dinnerVoteContext(stable,date),reply={v:2,ok:true,trip:'example',catalog:[{date,options:c.choices,fingerprint:c.fingerprint}],votes:[]};
  assert.deepEqual(copy(both.dinnerReply(reply,c)),{},'Prepared stable IDs work for '+meal);
 }

 // One physical endpoint serves both meals, with execution-local routing only.
 serviceMeal=null;
 const sharedTrip=copy(lunchTrip);sharedTrip.sections.overview.lunchVoting={endpoint};
 tabs.get('Dinner Votes').rows=[headers.slice()];tabs.get('Lunch Votes').rows=[headers.map(h=>h==='Dinner date'?'Lunch date':h)];
 const combined=browser(new Map(),sharedTrip),second=browser(new Map(),sharedTrip);combined.store.set('emilie-profile:v1','alpha');second.store.set('emilie-profile:v1','alpha');
 const sharedLunch=combined.fixture.sections.route[date].lunch,secondLunch=second.fixture.sections.route[date].lunch;
 await Promise.all([combined.syncDinnerVotes(sharedLunch,date),combined.syncDinnerVotes(combined.dinner,date)]);
 assert.notEqual(combined.dinnerVoteContext(sharedLunch,date).key,combined.dinnerVoteContext(combined.dinner,date).key);
 await Promise.all([combined.castDinnerVote(sharedLunch,date,choice),combined.castDinnerVote(combined.dinner,date,other)]);
 await Promise.all([second.syncDinnerVotes(secondLunch,date),second.syncDinnerVotes(second.dinner,date)]);
 assert.deepEqual(copy(second.dinnerVoteContext(secondLunch,date).state.records.alpha.choice),[choice]);
 assert.deepEqual(copy(second.dinnerVoteContext(second.dinner,date).state.records.alpha.choice),[other]);
 const storedDinner=JSON.stringify(tabs.get('Dinner Votes').rows);
 offline=true;await combined.castDinnerVote(sharedLunch,date,choice);offline=false;
 const combinedReload=browser(combined.store,sharedTrip);await combinedReload.syncDinnerVotes(combinedReload.fixture.sections.route[date].lunch,date);
 assert.deepEqual(copy(combinedReload.dinnerVoteContext(combinedReload.fixture.sections.route[date].lunch,date).state.records.alpha.choice),[]);
 assert.equal(JSON.stringify(tabs.get('Dinner Votes').rows),storedDinner,'Offline lunch withdrawal never changes dinner');
 const sameRequest=crypto.randomUUID(),base={v:2,trip:'example',date,player:'beta',choice:[choice],before:0,request:sameRequest};
 const dinnerRequest={...base,fingerprint:ballot.fingerprint},lunchRequest={...base,fingerprint:lunchCatalog.catalog[0].fingerprint,meal:'lunch'};
 assert.equal(post(dinnerRequest).ok,true,'Legacy dinner request remains valid');
 const writeCount=writes.length;assert.equal(post({...dinnerRequest,meal:'dinner'}).ack.revision,1);assert.equal(writes.length,writeCount,'Adding explicit routing retains legacy payload hashes');
 const lunchReply=post(lunchRequest);assert.equal(lunchReply.meal,'lunch');assert.equal(lunchReply.ack.revision,1,'Same request ID is independent across meals');
 assert.equal(post(lunchRequest).ack.revision,1);
 const priorWrites=writes.length;
 for(const meal of ['breakfast','',null,{},['lunch']]){
  assert.equal(post({...dinnerRequest,meal}).error,'invalid_request');
  assert.equal(decode(server.doGet({parameter:{v:'2',trip:'example',meal}})).error,'invalid_request');
 }
 assert.equal(writes.length,priorWrites);assert.equal(server.dMeal(),'dinner','Invalid requests cannot leak a meal context');
 assert.equal(post({...dinnerRequest,meal:'lunch'}).error,'source_changed','Cross-meal fingerprint cannot write');
 const wrongMeal=decode(server.doGet({parameter:{v:'2',trip:'example',meal:'dinner'}}));wrongMeal.meal='lunch';
 assert.throws(()=>combined.dinnerReply(wrongMeal,combined.dinnerVoteContext(combined.dinner,date)),/invalid_reply/);
 assert.throws(()=>server.dWithMeal_('lunch',()=>{throw Error('synthetic failure');}),/synthetic failure/);assert.equal(server.dMeal(),'dinner');
 serviceMeal='lunch';assert.equal(get().catalog[0].fingerprint,lunchCatalog.catalog[0].fingerprint,'Legacy lunch profile still handles omitted meal');serviceMeal=null;
 serviceMeal='breakfast';assert.equal(get().error,'not_configured');serviceMeal=null;
 const app=browser(new Map(),sharedTrip,{lunch:true,dinner:true});await app.discoverAppSync('example');app.store.set('emilie-profile:v1','alpha');const appLunch=app.fixture.sections.route[date].lunch;await app.syncDinnerVotes(appLunch,date);await app.syncDinnerVotes(app.dinner,date);await app.castDinnerVote(appLunch,date,choice);await app.castDinnerVote(app.dinner,date,choice);
 assert.ok(app.calls.some(c=>c.options.method==='POST'));assert.ok(app.calls.every(c=>new URL(c.url).origin==='https://synthetic.invalid'&&['/api/trips/example/votes/lunch','/api/trips/example/votes/dinner'].includes(new URL(c.url).pathname)),'Both meals use their own same-origin authority');
 const services={lunch:false},transition=browser(new Map(),sharedTrip,services);await transition.discoverAppSync('example');transition.store.set('emilie-profile:v1','alpha');const transitionalLunch=transition.fixture.sections.route[date].lunch;await transition.syncDinnerVotes(transitionalLunch,date);loseReply=true;await transition.castDinnerVote(transitionalLunch,date,choice);const pending=transition.dinnerVoteContext(transitionalLunch,date).state.pending;assert.ok(pending);
 transition.localStorage.getItem=()=>{throw Error('Storage blocked');};transition.localStorage.setItem=()=>{throw Error('Storage blocked');};services.lunch=true;await transition.discoverAppSync('example',{force:true});const switched=transition.dinnerVoteContext(transitionalLunch,date);assert.equal(switched.state.pending.request,pending.request,'Activation keeps the same pending request even without persistent storage');await transition.syncDinnerVotes(transitionalLunch,date);assert.equal(transition.calls.at(-1).options.method,'POST');assert.equal(new URL(transition.calls.at(-1).url).pathname,'/api/trips/example/votes/lunch');assert.equal(JSON.parse(transition.calls.at(-1).options.body).request,pending.request);
 const resetting=browser(),rc=resetting.dinnerVoteContext(resetting.dinner,date),empty=copy(get());empty.votes=[];empty.resetEpoch=900;rc.state.pending=copy(pending);rc.state.intents={alpha:{[choice]:true}};rc.state.pendingIntents={[choice]:true};const callsBefore=resetting.calls.length;
 assert.deepEqual(copy(resetting.dinnerReply(empty,rc)),{});assert.equal(rc.state.resetEpoch,900);assert.equal(rc.state.pending,null);assert.deepEqual(copy(rc.state.intents),{});assert.equal(resetting.calls.length,callsBefore,'Observing reset never replays the old offline vote');assert.equal(JSON.parse(resetting.store.get('emilie-dinner:v1:'+rc.key)).resetEpoch,900);
 const older=copy(empty);older.resetEpoch=899;assert.throws(()=>resetting.dinnerReply(older,rc),/invalid_reply/,'A delayed pre-reset response cannot restore an old generation');
 const reloadReset=browser(resetting.store),rr=reloadReset.dinnerVoteContext(reloadReset.dinner,date);assert.equal(rr.state.resetEpoch,900);assert.equal(rr.state.pending,null);
 console.log('Lunch and dinner voting passed: strict schema/export, separate fixed-tab writes, multi-cuisine selections/independent withdrawal, source identities, two-device totals, offline/reload/unknown-save retries, conflict rejection, safe replies, local fallback, D1 routes/pending transition, bilingual existing dinner content and privacy boundaries. Google/browser activation remains unverified.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
