// Synthetic DOM and OS preference journeys; no browser geometry or live writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require(require.resolve('jsdom',{paths:[path.resolve(__dirname,'../itinerary-editor')]}));
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8');
const script=html.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n');
const fixture={images:{},days:[{date:'2099-01-01'}],sections:{overview:{participants:[],quiz:{id:'synthetic-appearance',title:['Quiz','测验'],questions:Array.from({length:10},(_,i)=>({id:'q'+i,prompt:['Question','问题'],options:[['One','一'],['Two','二'],['Three','三'],['Four','四']],answer:0,explanation:['Context','背景'],source:{section:'overview',path:'/places'}}))}}}};
let passed=0;const pendingTeardowns=[];
function runtime({store=new Map(),dark=false,blocked=false,legacy=false}={}){
 const dom=new JSDOM(html,{url:'https://synthetic.invalid/china/',runScripts:'outside-only'}),w=dom.window,callbacks=new Set(),history=[];
 const media={matches:dark,dispatch(value){media.matches=value;for(const callback of [...callbacks])callback({matches:value});},get listeners(){return callbacks.size;}};
 const add=callback=>{callbacks.add(callback);history.push(callback);},remove=callback=>callbacks.delete(callback);
 if(legacy){media.addListener=add;media.removeListener=remove;}else{media.addEventListener=(type,callback)=>{assert.equal(type,'change');add(callback);};media.removeEventListener=(type,callback)=>{assert.equal(type,'change');remove(callback);};}
 w.matchMedia=query=>{assert.equal(query,'(prefers-color-scheme: dark)');return media;};w.scrollTo=()=>{};w.fetch=async()=>({ok:false,status:404});
 Object.defineProperty(w,'localStorage',{value:{getItem(key){if(blocked)throw Error('Denied');return store.get(key)??null;},setItem(key,value){if(blocked)throw Error('Denied');store.set(key,value);}}});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 const ctx=dom.getInternalVMContext();vm.runInContext(script,ctx);w.syntheticFixture=structuredClone(fixture);vm.runInContext("tripData=syntheticFixture;trip=tripData.days;activeTrip={key:'synthetic',timezone:'Asia/Singapore'};pastTrips=[];snapshotDate='2026-12-08T00:00:00Z';Object.assign(appSyncState(activeTrip.key),{legacy404:true,checked:Date.now()});registryView={registryAuthority:'legacy'};managedContentViewBase(tripData);managedContentDisplay={raw:tripData,data:tripData,entry:managedContentState(activeTrip.key).views.get(tripData)};theme();about();",ctx);
 const buttons=()=>[...w.document.querySelectorAll('.about-page [data-appearance-choice]')];
 return {w,dom,store,media,history,buttons,selected:()=>buttons().filter(button=>button.getAttribute('aria-pressed')==='true').map(button=>button.dataset.appearanceChoice),choose:value=>buttons().find(button=>button.dataset.appearanceChoice===value).click(),close:()=>{pendingTeardowns.push((async()=>{await vm.runInContext("quizCatalogStates.get(activeTrip.key)?.refreshJob",ctx);w.close();})());}};
}
function test(name,run){try{run();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
for(const dark of [false,true])for(const stored of [undefined,'invalid','system','dark','light'])test('initial saved '+stored+' with OS '+(dark?'dark':'light'),()=>{
 const store=new Map(stored===undefined?[]:[['travel-theme',stored]]),f=runtime({store,dark});try{
  const expected=['system','dark','light'].includes(stored)?stored:'system';assert.deepEqual(f.selected(),[expected]);assert.equal(f.w.document.documentElement.dataset.theme,expected==='system'?(dark?'dark':'light'):expected);assert.equal(f.media.listeners,expected==='system'?1:0);assert.equal(store.get('travel-theme'),stored,'Initialization does not rewrite existing storage');
  const group=f.w.document.querySelector('.about-page .appearance-settings');assert.equal(group.getAttribute('role'),'group');assert.equal(f.w.document.getElementById(group.getAttribute('aria-labelledby')).textContent,'Appearance');assert.deepEqual(f.buttons().map(b=>b.textContent),['System','Dark','Light']);assert.ok(f.buttons().every(b=>b.type==='button'));
  assert.equal(f.w.document.querySelector('#trip-menu [data-appearance-choice],#trip-menu #appearance'),null);assert.ok(f.w.document.querySelector('#trip-menu #about-menu'));assert.ok(f.w.document.querySelector('.travel-atlas'));assert.ok(f.w.document.querySelector('#photo-credits'));assert.ok(f.w.document.querySelector('#snapshot-date'));
 }finally{f.close();}
});
test('System follows OS in place; explicit choices detach and ignore queued OS callbacks',()=>{
 const f=runtime();try{const buttons=f.buttons(),oldCallback=f.history[0];f.media.dispatch(true);assert.equal(f.w.document.documentElement.dataset.theme,'dark');assert.deepEqual(f.selected(),['system']);assert.strictEqual(f.buttons()[0],buttons[0],'An OS update does not rebuild About');
  f.choose('light');assert.equal(f.media.listeners,0);assert.equal(f.store.get('travel-theme'),'light');f.media.dispatch(true);oldCallback({matches:true});assert.equal(f.w.document.documentElement.dataset.theme,'light');assert.deepEqual(f.selected(),['light']);
  f.choose('dark');assert.equal(f.media.listeners,0);assert.equal(f.w.document.documentElement.dataset.theme,'dark');f.choose('system');assert.equal(f.media.listeners,1);assert.equal(f.store.get('travel-theme'),'system');f.media.dispatch(false);assert.equal(f.w.document.documentElement.dataset.theme,'light');assert.deepEqual(f.selected(),['system']);f.w.theme();f.w.theme();assert.equal(f.media.listeners,1,'Repeated rendering does not attach duplicate listeners');
 }finally{f.close();}
});
test('explicit choices survive reload and bilingual About/view rerenders',()=>{
 const f=runtime({dark:true});try{f.choose('light');f.w.changeLanguage();assert.equal(f.w.document.documentElement.lang,'zh-Hans');assert.deepEqual(f.buttons().map(b=>b.textContent),['跟随系统','深色','浅色']);assert.equal(f.w.document.querySelector('#appearance-label').textContent,'外观');assert.deepEqual(f.selected(),['light']);assert.equal(f.w.document.documentElement.dataset.theme,'light');
  f.w.selectView('day');f.w.about();assert.deepEqual(f.selected(),['light']);f.w.changeLanguage();assert.deepEqual(f.buttons().map(b=>b.textContent),['System','Dark','Light']);assert.deepEqual(f.selected(),['light']);
  const reload=runtime({store:f.store,dark:true});try{assert.deepEqual(reload.selected(),['light']);assert.equal(reload.media.listeners,0);assert.equal(reload.w.document.documentElement.dataset.theme,'light');}finally{reload.close();}
 }finally{f.close();}
});
test('blocked storage preserves explicit choice in memory across language and OS changes',()=>{
 const f=runtime({blocked:true});try{f.choose('dark');f.w.changeLanguage();f.media.dispatch(false);f.w.theme();f.w.selectView('bookings');f.w.about();assert.deepEqual(f.selected(),['dark']);assert.equal(f.w.document.documentElement.dataset.theme,'dark');assert.equal(f.media.listeners,0);f.choose('system');assert.equal(f.media.listeners,1);f.media.dispatch(true);assert.deepEqual(f.selected(),['system']);assert.equal(f.w.document.documentElement.dataset.theme,'dark');}finally{f.close();}
});
test('quiz theme toggle shares persistence, OS subscription and visible About selection',()=>{
 const f=runtime();try{f.w.openTripQuiz();const dialog=f.w.document.querySelector('#trip-quiz-dialog'),toggle=dialog.querySelector('[data-quiz-action=theme]');assert.ok(toggle.querySelector('svg'));toggle.click();assert.equal(f.w.document.documentElement.dataset.theme,'dark');assert.equal(f.store.get('travel-theme'),'dark');assert.deepEqual(f.selected(),['dark']);assert.equal(f.media.listeners,0);toggle.click();assert.deepEqual(f.selected(),['light']);assert.equal(f.store.get('travel-theme'),'light');dialog.close();f.w.about();assert.deepEqual(f.selected(),['light']);}finally{f.close();}
});
test('legacy OS listeners are attached only for System and detached for explicit choices',()=>{
 const f=runtime({legacy:true});try{assert.equal(f.media.listeners,1);f.media.dispatch(true);assert.equal(f.w.document.documentElement.dataset.theme,'dark');f.choose('light');assert.equal(f.media.listeners,0);f.choose('system');assert.equal(f.media.listeners,1);}finally{f.close();}
});
Promise.all(pendingTeardowns).then(()=>console.log('About appearance: '+passed+' synthetic DOM/OS/storage/bilingual/quiz journeys passed; browser geometry unverified.')).catch(error=>{console.error(error);process.exitCode=1;});
