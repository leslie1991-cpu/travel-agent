const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),script=html.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n');
const pair=(en,zh)=>[en,zh],date='2099-01-01';
const fixture={images:{portrait:{path:'/images/example/profile.webp'}},days:[{date}],sections:{overview:{participants:['alpha','beta','gamma','delta'].map((id,i)=>({id,name:pair(i===0?'Alex <A>':'Person '+i,'旅伴'+i),...(i===0?{image:'portrait'}:{})})),quiz:{id:'example-quiz',title:pair('Quiz','测验'),questions:Array.from({length:10},(_,i)=>({id:'q'+i,prompt:pair('Question '+i,'问题'+i),options:[0,1,2,3].map(n=>pair('Option '+n,'选项'+n)),answer:0,explanation:pair('Context','背景'),source:{section:'overview',path:'/places'}}))}},route:{[date]:{dinner:{groups:[[pair('Food','美食'),[{name:'Restaurant A',source:'https://example.org/a'}]]]}}}}};
function node(){return {innerHTML:'',open:false,isConnected:true,dataset:{},attributes:{},listeners:{},contains(target){return target===this;},addEventListener(type,fn){const previous=this.listeners[type];this.listeners[type]=previous?event=>{previous(event);fn(event);}:fn;},setAttribute(k,v){this.attributes[k]=v;},focus(){this.focused=true;},querySelector:()=>null,querySelectorAll:()=>[],classList:{add(){},toggle(){}}};}
function runtime(store=new Map(),blocked=false,sourceFixture=fixture){
 const nodes=new Map(),element=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);},summary=node(),popup=node(),profile=element('user-profile');
 profile.querySelector=selector=>selector==='summary'?summary:selector==='.popup'?popup:null;profile.contains=target=>target===profile||target===summary;
 const menu=element('trip-menu'),menuSummary=node();menu.querySelector=selector=>selector==='summary'?menuSummary:null;menu.contains=target=>target===menu||target===menuSummary;
 const document={documentElement:{lang:'en',dataset:{}},listeners:{},getElementById:id=>id==='traveller-profile-dialog'?nodes.get(id):element(id),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(type,fn){const previous=this.listeners[type];this.listeners[type]=previous?event=>{previous(event);fn(event);}:fn;},body:{append(dialog){nodes.set(dialog.id,dialog);}},createElement(tag){assert.equal(tag,'dialog');const dialog=node(),close=node();dialog.querySelector=()=>close;dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;dialog.listeners.close?.();};dialog.remove=()=>{nodes.delete(dialog.id);dialog.isConnected=false;};dialog.getBoundingClientRect=()=>({left:10,right:400,top:10,bottom:500});return dialog;}};
 const ctx=vm.createContext({document,location:{origin:'https://synthetic.invalid'},URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,window:{matchMedia:()=>({matches:false})},localStorage:{getItem:k=>{if(blocked)throw Error('Denied');return store.get(k)??null;},setItem:(k,v)=>{if(blocked)throw Error('Denied');store.set(k,v);},removeItem:k=>store.delete(k)}});
 vm.runInContext(script,ctx);vm.runInContext("for(const key of ['example','other','china','penang7'])Object.assign(appSyncState(key),{legacy404:true,checked:Date.now()});",ctx);ctx.fixture=structuredClone(sourceFixture);vm.runInContext("registryView={registryAuthority:'legacy'};tripData=fixture;trip=fixture.days;activeTrip={key:'example'};",ctx);ctx.initUserProfile();
 return {ctx,store,document,summary,popup,profile,panel:element('itinerary'),menu,menuSummary};
}
const store=new Map([['emilie-quiz-player:example','beta'],['travel-dinner-player:example','gamma']]),a=runtime(store),before=JSON.stringify(a.ctx.fixture),dinner=a.ctx.fixture.sections.route[date].dinner;
assert.equal(a.ctx.userProfile(),'','Independent legacy identities cannot choose a shared person silently');assert.equal(a.ctx.quizPlayer(),'device');assert.equal(a.ctx.dinnerVoteContext(dinner,date).player,'');
assert.match(a.summary.innerHTML,/profile-guest/);assert.match(a.ctx.profileAvatar(null),/<svg[^]*?<circle cx="12" cy="8" r="4"/,'Guest has a decorative head-and-shoulders silhouette');assert.match(a.summary.innerHTML,/Guest/);assert.equal((a.popup.innerHTML.match(/data-user-profile=/g)||[]).length,5,'Four prepared people plus Guest');
assert.match(a.popup.innerHTML,/Alex &lt;A&gt;/);assert.match(a.popup.innerHTML,/\/images\/example\/profile.webp/);assert.match(a.popup.innerHTML,/trip-avatar is-empty/);
const guest=a.ctx.quizState();a.ctx.quizAction('answer',{index:0,answer:1});assert.equal(guest.index,1);
a.profile.listeners.click({target:{closest:()=>({dataset:{userProfile:'alpha'}})}});
assert.equal(a.ctx.userProfile(),'alpha');assert.equal(a.ctx.quizPlayer(),'alpha');assert.equal(a.ctx.dinnerVoteContext(dinner,date).player,'alpha');assert.equal(store.get('emilie-profile:v1'),'alpha');assert.equal(a.profile.open,false);assert.equal(a.summary.focused,true);assert.doesNotMatch(a.summary.innerHTML,/Guest/);assert.match(a.summary.attributes['aria-label'],/Alex <A>/);
const alpha=a.ctx.quizState();assert.equal(alpha.index,0);a.ctx.quizAction('answer',{index:0,answer:0});
(async()=>{
 const choice=a.ctx.dinnerVoteContext(dinner,date).choices[0];await a.ctx.castDinnerVote(dinner,date,choice);
 a.ctx.setUserProfile('beta');assert.equal(a.ctx.quizState().index,0);assert.equal(a.ctx.dinnerVoteContext(dinner,date).state.records.beta,undefined);assert.equal(a.ctx.dinnerVoteContext(dinner,date).state.records.alpha.choice[0],choice);
 a.ctx.setUserProfile('alpha');assert.strictEqual(a.ctx.quizState(),alpha);assert.equal(alpha.index,1);assert.equal(guest.answers[0],1,'Guest answers never transfer to a named person');
 const reload=runtime(store);assert.equal(reload.ctx.userProfile(),'alpha');assert.equal(reload.ctx.quizState().index,1);assert.equal(reload.ctx.quizState().answers[0],0);
 vm.runInContext("activeTrip={key:'other'}",reload.ctx);assert.equal(reload.ctx.userProfile(),'alpha');assert.equal(reload.ctx.quizState().index,0,'Cross-trip identity shares no attempt state');
 reload.ctx.fixture.sections.overview.participants=[];assert.equal(reload.ctx.userProfile(),'');assert.equal(reload.ctx.quizPlayer(),'device');
 a.ctx.setUserProfile('unknown');assert.equal(a.ctx.userProfile(),'alpha');a.ctx.setUserProfile('');assert.equal(a.ctx.quizPlayer(),'device');assert.strictEqual(a.ctx.quizState(),guest);assert.equal(a.ctx.dinnerVoteContext(dinner,date).player,'');
 const prior=JSON.stringify(a.ctx.dinnerVoteContext(dinner,date).state.records);await a.ctx.castDinnerVote(dinner,date,choice);assert.equal(JSON.stringify(a.ctx.dinnerVoteContext(dinner,date).state.records),prior,'Guest cannot cast votes');
 a.ctx.setUserProfile('alpha');const ballot=a.ctx.dinnerVoteContext(dinner,date);ballot.state.pending={player:'alpha',choice:[choice],request:'synthetic-pending'};a.ctx.setUserProfile('beta');assert.equal(ballot.state.pending.player,'alpha','Profile switch never reattributes a pending vote');
 const memory=runtime(new Map(),true);memory.ctx.setUserProfile('delta');assert.equal(memory.ctx.quizPlayer(),'delta');assert.equal(memory.ctx.dinnerVoteContext(memory.ctx.fixture.sections.route[date].dinner,date).player,'delta');assert.equal(runtime(new Map(),true).ctx.userProfile(),'','Blocked storage retains selection only for this visit');
 for(const lang of ['en','zh-Hans']){a.document.documentElement.lang=lang;a.ctx.setUserProfile('');a.ctx.renderUserProfile();assert.match(a.summary.innerHTML,lang==='en'?/Guest/:/访客/);a.ctx.theme('light');assert.match(a.ctx.appearanceControls(),lang==='en'?/>System<.*>Dark<.*>Light</:/>跟随系统<.*>深色<.*>浅色</);a.ctx.theme('dark');assert.equal(a.document.documentElement.dataset.theme,'dark');}
 assert.match(html,/<details id="user-profile" name="masthead-menu">/);assert.match(html,/<details id="trip-menu" name="masthead-menu">/);
 for(const view of ['overview','day','bookings','about']){
  a.ctx.selectView(view);
  a.menu.open=true;a.summary.listeners.click();assert.equal(a.menu.open,false,'Peer closes synchronously before native activation: '+view);
  a.profile.open=true;a.menuSummary.listeners.click();assert.equal(a.profile.open,false,'Reverse activation closes profile immediately: '+view);
  a.menu.open=true;a.document.listeners.click({target:a.menuSummary});assert.equal(a.menu.open,true,'Inside clicks retain the menu');
  a.document.listeners.click({target:{}});assert.equal(a.menu.open,false,'Outside clicks close hamburger: '+view);
  a.menu.open=true;a.menuSummary.focused=false;a.document.listeners.keydown({key:'Escape'});assert.equal(a.menu.open,false);assert.equal(a.menuSummary.focused,true);
  a.profile.open=true;a.ctx.selectView(view);assert.equal(a.profile.open,false,'View changes dismiss profile: '+view);
  a.menu.open=true;a.ctx.selectView(view);assert.equal(a.menu.open,false,'View changes dismiss menu: '+view);
 }
 a.profile.open=true;a.menu.open=true;a.profile.listeners.toggle();assert.equal(a.menu.open,false);a.menu.open=true;a.menu.listeners.toggle();assert.equal(a.profile.open,false);
 a.profile.open=true;a.document.listeners.click({target:a.summary});assert.equal(a.profile.open,true);a.document.listeners.click({target:{}});assert.equal(a.profile.open,false);
 a.profile.open=true;a.summary.focused=false;a.document.listeners.keydown({key:'Escape'});assert.equal(a.profile.open,false);assert.equal(a.summary.focused,true);
 for(const lang of ['en','zh-Hans']){
  a.document.documentElement.lang=lang;
  const identity=a.ctx.travellerIdentity('alpha',['Alex <A>','旅伴0']);assert.match(identity,/traveller-identity/);assert.match(identity,/aria-hidden="true"/);assert.match(identity,/\/images\/example\/profile.webp/);assert.ok(identity.includes(lang==='en'?'Alex &lt;A&gt;':'旅伴0'));
  assert.match(a.ctx.travellerIdentity('beta',['Sam','小森']),/trip-avatar is-empty/);
  assert.equal(a.ctx.travellerIdentity('unlinked',['Alex <A>','旅伴0']),lang==='en'?'Alex &lt;A&gt;':'旅伴0','Never infer portrait identity from a matching name');
  const passenger={id:'alpha',en:'Passport Name',zh:'证件姓名',seat:'12A',cabin:'Business'};
  const row=a.ctx.flightPassenger(passenger);assert.match(row,/traveller-identity/);assert.ok(row.includes(lang==='en'?'Passport Name':'证件姓名'),'Keep the flight source name rather than replacing it with the profile name');assert.match(row,/12 A/);
  const seats=a.ctx.flightSeatContent({date,number:'ZZ123',route:'A to B',routeZh:'甲至乙',aircraftLayout:{seatGroups:[['A','B'],['C','D']]},travellers:[passenger]},0);assert.match(seats,/traveller-identity/);assert.match(seats,/profile.webp/);
  const explicit=a.ctx.flightPassenger({...passenger,id:'different-booking-id',portrait:'portrait'});assert.match(explicit,/profile.webp/,'An explicit prepared portrait does not depend on a profile ID match');
 }
 // Four prepared portraits must survive booking-specific IDs without name inference.
 const completeFixture=structuredClone(fixture);
 completeFixture.sections.overview.participants.forEach((person,index)=>{
  person.image='prepared-'+index;completeFixture.images[person.image]={path:'/images/example/person-'+index+'.webp'};
 });
 const passengers=completeFixture.sections.overview.participants.map((person,index)=>({
  id:index<2?person.id:'booking-person-'+index,en:'Passport person '+index,zh:'证件旅客 '+index,
  seat:'12'+String.fromCharCode(65+index),cabin:'Economy',...(index>=2?{portrait:person.image}:{})
 }));
 completeFixture.sections.bookings={flights:[{date,number:'ZZ456',route:'Example to Sample',routeZh:'示例至样本',time:'09:00',
  aircraftLayout:{seatGroups:[['A','B','C'],['D','E','F']]},travellers:passengers}]};
 const four=runtime(new Map(),false,completeFixture),fourBefore=JSON.stringify(four.ctx.fixture);
 const fourDinner=four.ctx.fixture.sections.route[date].dinner,fourChoice=four.ctx.dinnerVoteContext(fourDinner,date).choices[0];
 for(const person of four.ctx.fixture.sections.overview.participants){
  four.ctx.setUserProfile(person.id);while(!four.ctx.quizState().complete)four.ctx.quizAction('answer',{index:four.ctx.quizState().index,answer:0});
  await four.ctx.castDinnerVote(fourDinner,date,fourChoice);
 }
 const voters=node();voters.dataset={dinnerVoters:fourChoice};const status=node(),fourBallot=node();fourBallot.querySelector=()=>status;
 four.panel.querySelector=selector=>selector.startsWith('[data-dinner-ballot=')?fourBallot:null;
 four.panel.querySelectorAll=selector=>selector==='[data-dinner-voters]'?[voters]:[];
 for(const lang of ['en','zh-Hans']){
  four.document.documentElement.lang=lang;
  const flight=four.ctx.fixture.sections.bookings.flights[0],cards=four.ctx.flightCards(),seats=four.ctx.flightSeatContent(flight,0),board=four.ctx.quizLeaderboardMarkup();
  four.ctx.renderUserProfile();four.ctx.mountDinnerVotes(fourDinner,date);
  const menuStrip=four.ctx.participantStrip(four.ctx.profileParticipants(),four.ctx.fixture.images);
  for(const [index,person] of four.ctx.fixture.sections.overview.participants.entries()){
   const imagePath=four.ctx.fixture.images[person.image].path;
   for(const [view,markup] of Object.entries({cards,seats,board,chooser:four.popup.innerHTML,menuStrip,voters:voters.innerHTML})){
    assert.equal(markup.split(imagePath).length-1,1,'Prepared portrait appears once in '+view+' for source participant '+index);
   }
   assert.ok(cards.includes(lang==='en'?passengers[index].en:passengers[index].zh),'Flight cards preserve booking display names');
   assert.ok(seats.includes(lang==='en'?passengers[index].en:passengers[index].zh),'Seat popups preserve booking display names');
   four.ctx.setUserProfile(person.id);assert.match(four.summary.innerHTML,new RegExp('person-'+index+'\\.webp'));
   assert.ok(four.ctx.quizMarkup().includes(imagePath),'Results use the currently selected prepared identity');
  }
  const unlinked=four.ctx.flightPassenger({id:'not-linked',en:'Alex <A>',zh:'旅伴0',seat:'14A'});
  assert.doesNotMatch(unlinked,/traveller-portrait|person-0.webp/,'Matching booking names never invent a portrait link');
 }
 assert.equal(JSON.stringify(four.ctx.fixture),fourBefore,'Shared portrait rendering never changes source IDs, names, keys, bookings or quiz content');
 // Opening any prepared portrait inspects that person, never selects them.
 a.ctx.setUserProfile('alpha');a.ctx.renderUserProfile();
 assert.doesNotMatch(a.popup.innerHTML,/profile-summary|Completed in this browser/,'The header dropdown remains a chooser only');
 assert.equal((a.popup.innerHTML.match(/data-view-profile=/g)||[]).length,4,'Each chooser portrait is a separate information action');
 for(const lang of ['en','zh-Hans']){
  a.document.documentElement.lang=lang;
  const portrait=node();portrait.dataset={viewProfile:'beta'};
  const identityBefore=JSON.stringify([...a.store]);a.ctx.openTravellerProfile(portrait);
  let modal=a.document.getElementById('traveller-profile-dialog');assert.ok(modal.open);assert.match(modal.innerHTML,/profile-summary/);
  assert.doesNotMatch(modal.innerHTML,/data-user-profile=/,'The details dialog has no account-switch controls');
  assert.equal(a.ctx.userProfile(),'alpha');assert.equal(JSON.stringify([...a.store]),identityBefore,'Inspection does not alter identity, scores, votes or outboxes');
  assert.ok(modal.querySelector().focused,'Focus starts on the close action');modal.close();assert.ok(portrait.focused,'Closing returns to the originating portrait');
  a.profile.open=true;const contains=a.profile.contains;a.profile.contains=t=>t===portrait||contains(t);a.ctx.openTravellerProfile(portrait);
  modal=a.document.getElementById('traveller-profile-dialog');assert.equal(a.profile.open,false,'Chooser closes before opening the dialog');a.summary.focused=false;modal.close();assert.ok(a.summary.focused,'A closed chooser returns focus to its summary');a.profile.contains=contains;
  const guestData=node();guestData.dataset={viewProfile:'unlinked-booking',profileName:JSON.stringify(['Booking name','预订姓名']),profilePortrait:'portrait'};
  a.ctx.openTravellerProfile(guestData);modal=a.document.getElementById('traveller-profile-dialog');assert.match(modal.innerHTML,/profile.webp/);assert.doesNotMatch(modal.innerHTML,/Completed in this browser|此浏览器已完成/,'An explicit booking photo never invents a shared profile or score identity');modal.close();
 }
 a.ctx.setUserProfile('alpha');while(!a.ctx.quizState().complete)a.ctx.quizAction('answer',{index:a.ctx.quizState().index,answer:0});
 const board=a.ctx.quizLeaderboardMarkup(),results=a.ctx.quizMarkup();assert.match(board,/<th scope="row"><span class="traveller-identity">/);assert.match(board,/profile.webp/);assert.match(results,/quiz-caption[^]*?traveller-identity/);
 for(const lang of ['en','zh-Hans']){
  a.document.documentElement.lang=lang;
  const countBefore=a.store.size,panel=a.ctx.profileSummary(a.ctx.profileParticipants()[0]);
  assert.match(panel,/profile-summary/);assert.match(panel,/10\/10/);
  assert.ok(panel.includes(lang==='en'?'Completed in this browser: 1/1':'此浏览器已完成：1/1'));
  assert.doesNotMatch(panel,/cross-trip scores are not connected|跨行程成绩尚未连接/,'Omit implementation-status prose from the profile');
  assert.equal(a.store.size,countBefore,'Reading the profile never submits an attempt or writes counters');
  assert.equal(a.ctx.profileSummary(null),'','Guest has no invented personal statistics');
 }
 // Trip-menu portraits resolve through their explicit source trip, including
 // people absent from the current roster and distinct families sharing legacy IDs.
 const chinaFixture=structuredClone(fixture),penangFixture=structuredClone(fixture);
 chinaFixture.sections.overview.title=pair('Mainland trip','大陆行程');
 chinaFixture.sections.overview.participants=[{id:'alpha',name:pair('Shared traveller','共同旅伴')},{id:'didi',name:pair('Grandparent A','长辈甲'),image:'grandparent-photo'}];
 chinaFixture.images={'grandparent-photo':{path:'/images/example/grandparent.webp'}};
 penangFixture.sections.overview.title=pair('Island trip','海岛行程');
 penangFixture.sections.overview.participants=[{id:'alpha',name:pair('Shared traveller','共同旅伴')},{id:'dad',name:pair('Parent A','父母甲'),image:'parent-photo'}];
 penangFixture.images={'parent-photo':{path:'/images/example/parent.webp'}};
 const scopedDirectory={registry:[{key:'china',name:'Mainland trip',nameZh:'大陆行程'},{key:'penang7',name:'Island trip',nameZh:'海岛行程'}],trips:{china:chinaFixture,penang7:penangFixture}};
 for(const [current,target,id,imageName]of [['china','penang7','dad','parent'],['penang7','china','didi','grandparent']]){
  const scoped=runtime(new Map(),false,scopedDirectory.trips[current]);
  scoped.ctx.directory=structuredClone(scopedDirectory);scoped.ctx.currentEntry=scopedDirectory.registry.find(entry=>entry.key===current);
  vm.runInContext('profileTripDirectory=directory;activeTrip=currentEntry;',scoped.ctx);scoped.ctx.setUserProfile('alpha');
  const sourceBefore=JSON.stringify(scoped.ctx.directory),identityBefore=JSON.stringify([...scoped.store]);
  const person=scopedDirectory.trips[target].sections.overview.participants.find(person=>person.id===id);
  for(const lang of ['en','zh-Hans']){
   scoped.document.documentElement.lang=lang;
   const strip=scoped.ctx.participantStrip([person],scopedDirectory.trips[target].images,undefined,true,target);
   assert.ok(strip.includes('data-profile-trip="'+target+'"'),'Menu portrait carries its exact source trip');
   const portrait=node();portrait.dataset={viewProfile:id,profileTrip:target,profileName:JSON.stringify(person.name),profilePortrait:person.image};
   const originalContains=scoped.menu.contains;scoped.menu.contains=button=>button===portrait||originalContains(button);scoped.menu.open=true;
   scoped.ctx.openTravellerProfile(portrait);const modal=scoped.document.getElementById('traveller-profile-dialog');
   assert.ok(modal.open);assert.match(modal.innerHTML,new RegExp('/images/example/'+imageName+'\\.webp'));
   assert.ok(modal.innerHTML.includes(lang==='en'?'Trips attended: 1':'参加行程：1'));
   assert.ok(modal.innerHTML.includes(lang==='en'?'Trip · '+scopedDirectory.trips[target].sections.overview.title[0]:'行程 · '+scopedDirectory.trips[target].sections.overview.title[1]));
   assert.doesNotMatch(modal.innerHTML,/Current trip|当前行程|Completed in this browser|此浏览器已完成|data-user-profile/,'Foreign profile never borrows the current trip or quiz state');
   assert.equal(scoped.menu.open,false);assert.equal(scoped.ctx.userProfile(),'alpha');modal.close();assert.ok(scoped.menuSummary.focused);scoped.menu.contains=originalContains;
  }
  assert.equal(JSON.stringify(scoped.ctx.directory),sourceBefore);assert.equal(JSON.stringify([...scoped.store]),identityBefore);
  if(current==='china'){
   const legacy=node();legacy.dataset={viewProfile:'dad',profileName:JSON.stringify(pair('Legacy booking grandparent','旧预订长辈')),profilePortrait:'grandparent-photo'};
   scoped.ctx.openTravellerProfile(legacy);const modal=scoped.document.getElementById('traveller-profile-dialog');
   assert.match(modal.innerHTML,/grandparent\.webp/);assert.doesNotMatch(modal.innerHTML,/\/parent\.webp|profile-trips|Completed in this browser|此浏览器已完成/,'A legacy booking dad ID cannot join PNG7 dad without explicit trip context');modal.close();
   const unknown=node();unknown.dataset={viewProfile:'not-in-roster',profileTrip:'penang7',profileName:JSON.stringify(person.name)};
   scoped.ctx.openTravellerProfile(unknown);assert.equal(scoped.document.getElementById('traveller-profile-dialog'),undefined,'Explicit source context must resolve a prepared member');
  }
 }
 // Memberships include future trips, join exact IDs and never mutate source/state.
 const directory={registry:[
  {key:'example',name:'Current <trip>',nameZh:'当前行程'},
  {key:'future',name:'Future trip',nameZh:'未来行程'},
  {key:'past',name:'Past trip',nameZh:'以往行程'},
  {key:'future',name:'Duplicate',nameZh:'重复'},
  {key:'namesake',name:'Namesake',nameZh:'同名'},
  {key:'archive',name:'Archive',nameZh:'档案'}
 ],trips:{example:{sections:{overview:{participants:[]}}},
  future:{days:[{date:'2099-12-01'}],sections:{overview:{participants:[{id:'alpha'}]}}},
  past:{days:[{date:'2000-01-01'}],sections:{overview:{participants:[{id:'alpha'}]}}},
  namesake:{sections:{overview:{participants:[{id:'unrelated',name:fixture.sections.overview.participants[0].name}]}}},
  archive:{sections:{overview:{}}}}};
 a.ctx.directory=structuredClone(directory);vm.runInContext('profileTripDirectory=directory;',a.ctx);
 const directoryBefore=JSON.stringify(a.ctx.directory),storageBefore=JSON.stringify([...a.store]);
 for(const lang of ['en','zh-Hans']){
  a.document.documentElement.lang=lang;
  const person=a.ctx.profileParticipants()[0],summary=a.ctx.profileSummary(person);
  assert.equal(a.ctx.profileTrips(person).length,3,'Current fresh roster, prior and upcoming trips count once');
  assert.ok(summary.includes(lang==='en'?'Trips attended: 3 · Current &lt;trip&gt; · Future trip · Past trip':'参加行程：3 · 当前行程 · 未来行程 · 以往行程'));
  assert.doesNotMatch(summary,/Namesake|Archive|Duplicate|同名|档案|重复/);
  assert.doesNotMatch(a.ctx.profileSummary(person,false),/profile-trips/,'Unlinked booking identity cannot borrow membership');
 }
 assert.equal(JSON.stringify(a.ctx.directory),directoryBefore);
 assert.equal(JSON.stringify([...a.store]),storageBefore,'Trip stats do not modify scores, votes or identity');
 assert.match(html,/\.profile-dialog \.profile-summary header \.trip-avatar\{--avatar-size:112px\}/,'Larger portrait is scoped to the details dialog');
 assert.match(html,/dialog\.addEventListener\('error',participantImageFallback,true\)/,'Portrait fallbacks are wired inside modals too');
 assert.equal(JSON.stringify(a.ctx.fixture),before,'Selection never modifies source trip data');
 assert.doesNotMatch(html,/data-quiz-player|data-dinner-player/);assert.equal((html.match(/id="appearance"/g)||[]).length,0);assert.match(html,/<details id="user-profile" name="masthead-menu">[\s\S]*?<\/details><details id="trip-menu" name="masthead-menu">/);assert.match(html,/id="about-menu"[^>]*>About<\/button><\/div>/);assert.match(html,/appearanceControls\(\)\+travelAtlas\(\)/);assert.match(html,/\.profile-guest\{[^}]*border:1px dotted/);
 console.log('Shared user profile passed: Guest/four source travellers, four prepared portraits across exact-ID/explicit-key flight rows, seat popups, menus, quiz results/leaderboards and dinner voters; no name inference, source immutability, remembered identity, isolated quiz/vote ownership, legacy identity safety, pending votes, blocked storage, bilingual About appearance controls and dropdown keyboard/outside behavior. Browser geometry remains unverified.');
})().catch(error=>{console.error(error);process.exitCode=1;});
