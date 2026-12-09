// Synthetic DOM/controller journeys with the reviewed sync client. These checks
// do not certify browser geometry, real-device persistence or live deployment.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{test}=require('node:test');
const {JSDOM}=require(require.resolve('jsdom',{paths:[path.resolve(__dirname,'../itinerary-editor')]}));
const sources=['expense-rates.js','shared-expenses.js','shared-expenses-sync.js','preference-sync.js','shared-expenses-ui.js'].map(name=>fs.readFileSync(path.resolve(__dirname,'../src',name),'utf8'));
const copy=v=>JSON.parse(JSON.stringify(v)),defaults=(fee='3.25')=>({v:1,currency:'SGD',payer:'profile',basis:'person',network:'mastercard',rateMode:'card',fee,fixedRates:{}});
const cacheKey=profile=>'emilie-expense-defaults:v1:example:'+profile,metadataKey=profile=>'emilie-expense-defaults-sync:v1:example:'+profile;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function until(check){for(let i=0;i<200;i++){if(check())return;await new Promise(resolve=>setTimeout(resolve,5));}assert.fail('Expected async preference state');}
function backend(){
 const heads=new Map(),receipts=new Map(),calls=[];
 const server={heads,calls,offline:false,lose:false,holdGet:null,holdPost:null,releaseGet:null,releasePost:null,
  async fetch(url,options){
   const write=options.method==='POST',b=write?JSON.parse(options.body):null,profile=write?b.profile:new URL(url).searchParams.get('profile');
   calls.push({url,method:options.method,body:options.body,profile});if(server.offline)throw Error('offline');
   const current=heads.get(profile)||{revision:null,preferences:null},reply=(value,status=200)=>new Response(JSON.stringify(value),{status});
   let response;
   if(!write)response=reply({v:1,ok:true,trip:'example',profile,...copy(current)});
   else{
    const key=profile+'|'+b.id,prior=receipts.get(key);
    if(prior&&prior.body!==options.body)response=reply({v:1,ok:false,error:'request_conflict'},409);
    else if(!prior&&b.revision!==current.revision)response=reply({v:1,ok:false,error:'preferences_stale'},409);
    else{if(!prior){const next={revision:current.revision===null?0:current.revision+1,preferences:copy(b.preferences)};heads.set(profile,next);receipts.set(key,{body:options.body,revision:next.revision});}
     if(server.lose){server.lose=false;throw Error('lost acknowledgement');}
     response=reply({v:1,ok:true,trip:'example',profile,...copy(heads.get(profile)),receipt:{id:b.id,acceptedRevision:receipts.get(key).revision,replayed:Boolean(prior),changed:true}});
    }
   }
   if(write)server.afterPost?.();
   const hold=write?'holdPost':'holdGet',release=write?'releasePost':'releaseGet';if(server[hold]!==null&&server[hold]===profile){server[hold]=null;return new Promise(resolve=>server[release]=()=>resolve(response));}return response;
  }};return server;
}
async function fixture({server=backend(),profile='alex',endpoint='/api/trips/example/preferences',cached={},metadata={},locks=true,storageFailure=false,inject=true,ledger,holdDiscard=false}={}){
 const dom=new JSDOM('<!doctype html><html lang="en"><body><div id="root"></div></body></html>',{url:'https://travel.test/',runScripts:'outside-only'}),w=dom.window,root=w.document.getElementById('root');
 w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;Object.defineProperty(w.crypto,'subtle',{value:require('node:crypto').webcrypto.subtle});w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 for(const [p,value]of Object.entries(cached))w.localStorage.setItem(cacheKey(p),JSON.stringify(value));for(const [p,value]of Object.entries(metadata))w.localStorage.setItem(metadataKey(p),typeof value==='string'?value:JSON.stringify(value));
 const queues=new Map(),webLocks={request(name,callback){const operation=(queues.get(name)||Promise.resolve()).catch(()=>{}).then(callback);queues.set(name,operation);return operation;}};
 Object.defineProperty(w.navigator,'locks',{value:locks?webLocks:undefined});w.fetch=server.fetch.bind(server);for(const source of sources)w.eval(source);
 if(ledger)w.localStorage.setItem('emilie-expenses:v1:example',JSON.stringify(ledger));
 if(storageFailure)Object.defineProperty(w,'localStorage',{get(){throw Error('storage unavailable');}});
 let selected=profile,language='en',sequence=0,controller;const clients=[],controls={releaseDiscard:null};
 const options={root,tripId:'example',people:['alex','bea'].map(id=>({id,name:[id,id+'中']})),currency:'SGD',currencies:['SGD','JPY','CNY','MYR'],profile:()=>selected,local:(en,zh)=>language==='en'?en:zh,preferenceEndpoint:endpoint,referenceRates:async()=>({status:'unavailable'}),localFirst:false};
 if(inject)options.createPreferenceSync=opts=>{const client=w.createPreferenceSync({...opts,createId:()=> 'synthetic-'+(++sequence)});if(holdDiscard){const discard=client.discardPending;client.discardPending=async id=>{await new Promise(resolve=>controls.releaseDiscard=resolve);return discard(id);};}clients.push(client);return client;};
 function mount(){controller=w.createExpenseUI(options);}mount();await until(()=>root.querySelector('[data-expense-action="new"]'));await tick();await tick();
 const result={w,root,server,clients,options,controls,form:()=>root.querySelector('[data-expense-settings]'),field:name=>root.querySelector('[data-expense-settings] [name="'+name+'"]'),status:()=>root.querySelector('[data-settings-status]')?.textContent||'',error:()=>root.querySelector('[data-settings-error]')?.textContent||'',client:p=>clients.findLast(c=>c.snapshot().profile===(p||selected)),
  async click(action,suffix=''){const node=root.querySelector('[data-expense-action="'+action+'"]'+suffix);assert(node,'Missing '+action+suffix);node.click();await tick();await tick();return node;},
  async settings(){await result.click('tab','[data-tab="settings"]');await tick();},
  set(name,value){const node=result.field(name);assert(node,'Missing '+name);node.value=value;node.dispatchEvent(new w.Event('input',{bubbles:true}));},
  async select(p,refresh=true){selected=p;if(refresh)controller.refresh();await tick();await tick();},
  async locale(lang){language=lang;w.document.documentElement.lang=lang;controller.refresh();await tick();},
  async remount(){controller.destroy();mount();await tick();await tick();},
  async refresh(){controller.refresh();await tick();},
  destroy(){controller.destroy();w.close();}};return result;
}
const posts=s=>s.calls.filter(c=>c.method==='POST');

test('optional endpoint and guest profiles stay device-only without preference traffic',async()=>{
 for(const setup of [{endpoint:''},{profile:''},{profile:'unregistered'}]){const f=await fixture(setup);try{await f.settings();f.set('defaultFee','0');await f.click('settings-save');assert.equal(f.server.calls.length,0);assert.match(f.status(),/saved on this device/);assert.equal(JSON.parse(f.w.localStorage.getItem(cacheKey(setup.profile===undefined?'alex':setup.profile||'unselected'))).fee,'0');assert.equal(f.w.localStorage.getItem('emilie-expenses:v1:example'),null);}finally{f.destroy();}}
});
test('registered profile GET loads all eight fields and zero fee for new expenses without importing',async()=>{
 const s=backend(),d={...defaults('0'),currency:'JPY',payer:'bea',basis:'account',network:'visa',rateMode:'fixed',fixedRates:{JPY:'0.009',CNY:'0.19',MYR:'0.3'}};s.heads.set('alex',{revision:4,preferences:d});const f=await fixture({server:s,cached:{alex:defaults('5')}});try{await f.settings();assert.equal(f.field('defaultCurrency').value,'JPY');assert.equal(f.field('defaultPayer').value,'bea');assert.equal(f.field('defaultBasis').value,'account');assert.equal(f.field('defaultNetwork').value,'visa');assert.equal(f.field('rateMode').value,'fixed');assert.equal(f.field('defaultFee').value,'0');assert.equal(f.field('fixedRate_CNY').value,'0.19');assert.deepEqual(copy(f.client().snapshot().preferences),d);assert.equal(posts(s).length,0);await f.click('new');const dialog=f.w.document.querySelector('dialog');assert.equal(dialog.querySelector('[name="payer"]').value,'bea');assert.equal(dialog.querySelector('[name="fxFee"]').value,'0');assert.equal(dialog.querySelector('[name="currency"]').value,'JPY');assert.equal(f.w.localStorage.getItem('emilie-expenses:v1:example'),null);}finally{f.destroy();}
});
test('absent shared record keeps useful cache; only explicit Save creates it',async()=>{
 const f=await fixture({cached:{alex:defaults('0')}});try{await f.settings();assert.equal(f.field('defaultFee').value,'0');assert.equal(posts(f.server).length,0);assert.match(f.status(),/Device defaults/);await f.click('settings-save');await until(()=>f.client().snapshot().phase==='saved');assert.equal(JSON.parse(posts(f.server)[0].body).revision,null);assert.equal(f.server.heads.get('alex').preferences.fee,'0');assert.match(f.status(),/saved in app/);}finally{f.destroy();}
});
test('pending acknowledgement never claims saved and preserves newer form edits',async()=>{
 const s=backend(),f=await fixture({server:s});try{await f.settings();s.holdPost='alex';f.set('defaultFee','0');await f.click('settings-save');await until(()=>s.releasePost);assert.match(f.status(),/Saving/);assert.doesNotMatch(f.status(),/saved in app/);f.set('defaultFee','2');s.releasePost();await until(()=>f.client().snapshot().phase==='saved');assert.equal(f.field('defaultFee').value,'2');assert.equal(f.client().snapshot().preferences.fee,'0');assert.equal(s.heads.get('alex').preferences.fee,'0');}finally{f.destroy();}
});
test('offline frozen request survives profile switch and remount; retry ignores invalid newer draft',async()=>{
 const s=backend(),f=await fixture({server:s});try{await f.settings();s.offline=true;f.set('defaultFee','0');await f.click('settings-save');await until(()=>f.client().snapshot().pending?.status==='unknown');const frozen=f.client().snapshot().pending.body;assert.match(f.status(),/unconfirmed/);assert.doesNotMatch(f.status(),/saved in app/);await f.locale('zh-Hans');assert.match(f.status(),/尚未确认/);assert.equal(f.root.querySelector('[data-expense-action="settings-save"]').textContent,'原样重试');await f.locale('en');await f.select('bea');await f.select('alex');assert.equal(f.client().snapshot().pending.body,frozen);await f.remount();await f.settings();assert.equal(f.client().snapshot().pending.body,frozen);f.set('defaultFee','');s.offline=false;await f.click('settings-save');await until(()=>f.client().snapshot().phase==='saved');assert.equal(posts(s).at(-1).body,frozen);assert.equal(f.field('defaultFee').value,'');assert.equal(s.heads.get('alex').preferences.fee,'0');}finally{f.destroy();}
});
test('lost ACK replay uses exact ID/body and does not overwrite a newer shared head',async()=>{
 const s=backend(),f=await fixture({server:s});try{await f.settings();s.lose=true;f.set('defaultFee','0');await f.click('settings-save');await until(()=>f.client().snapshot().pending?.status==='unknown');const frozen=posts(s)[0].body;s.heads.set('alex',{revision:3,preferences:defaults('3')});await f.click('settings-reload');assert.equal(f.client().snapshot().pending.body,frozen);await f.click('settings-save');await until(()=>f.client().snapshot().phase==='saved');assert.equal(posts(s).at(-1).body,frozen);assert.equal(f.client().snapshot().head.revision,3);assert.equal(f.client().snapshot().preferences.fee,'3');}finally{f.destroy();}
});
test('stale intent survives Reload; deliberate Use shared defaults keeps edited draft for new Save',async()=>{
 const s=backend(),f=await fixture({server:s});try{await f.settings();s.heads.set('alex',{revision:0,preferences:defaults('1')});f.set('defaultFee','2');await f.click('settings-save');await until(()=>f.client().snapshot().pending?.status==='review');const frozen=f.client().snapshot().pending.body;assert(f.root.querySelector('[data-expense-action="settings-save"]').disabled);assert(!f.root.querySelector('[data-expense-action="settings-reset"]'));await f.locale('zh-Hans');assert.match(f.status(),/需检查/);assert.equal(f.root.querySelector('[data-expense-action="settings-use-shared"]').textContent,'使用共享设置');await f.locale('en');f.set('defaultFee','4');await f.click('settings-reload');assert.equal(f.client().snapshot().pending.body,frozen);assert.equal(posts(s).length,1);await f.click('settings-use-shared');assert.equal(f.client().snapshot().pending,null);assert.equal(f.client().snapshot().preferences.fee,'1');assert.equal(f.field('defaultFee').value,'4');assert.match(f.status(),/edits are kept/);await f.click('settings-save');await until(()=>f.client().snapshot().phase==='saved');const latest=JSON.parse(posts(s).at(-1).body);assert.notEqual(posts(s).at(-1).body,frozen);assert.equal(latest.revision,0);assert.equal(latest.preferences.fee,'4');assert.equal(s.heads.get('alex').revision,1);}finally{f.destroy();}
});
test('GET and POST callbacks cannot paint another profile; stale form cannot send to new profile',async()=>{
 const s=backend();s.holdGet='alex';s.heads.set('alex',{revision:0,preferences:defaults('1')});s.heads.set('bea',{revision:0,preferences:defaults('2')});const f=await fixture({server:s});try{await f.settings();await until(()=>s.releaseGet);await f.select('bea');assert.equal(f.field('defaultFee').value,'2');s.releaseGet();await tick();assert.equal(f.field('defaultFee').value,'2');s.holdPost='bea';f.set('defaultFee','3');await f.click('settings-save');await until(()=>s.releasePost);await f.select('alex');assert.equal(f.field('defaultFee').value,'1');s.releasePost();await tick();assert.equal(f.field('defaultFee').value,'1');assert.equal(posts(s).at(-1).profile,'bea');f.set('defaultFee','7');await f.select('bea',false);const count=posts(s).length;await f.click('settings-save');assert.equal(posts(s).length,count);assert.equal(f.field('defaultFee').value,'3');}finally{f.destroy();}
});
test('late GET retains dirty settings and requires explicit review before writing newer head',async()=>{
 const s=backend();s.holdGet='alex';s.heads.set('alex',{revision:0,preferences:defaults('1')});const f=await fixture({server:s});try{await f.settings();f.set('defaultFee','4');s.releaseGet();await until(()=>f.client().snapshot().phase==='checked');assert.equal(f.field('defaultFee').value,'4');assert.match(f.error(),/changed elsewhere/);assert(f.root.querySelector('[data-expense-action="settings-save"]').disabled);await f.click('settings-reload');assert.equal(f.field('defaultFee').value,'4');assert(!f.root.querySelector('[data-expense-action="settings-save"]').disabled);assert.equal(posts(s).length,0);}finally{f.destroy();}
});
test('an open expense retains cached defaults across a late shared GET',async()=>{
 const s=backend();s.holdGet='alex';s.heads.set('alex',{revision:0,preferences:defaults('5')});const f=await fixture({server:s,cached:{alex:{...defaults('0'),currency:'JPY'}}});try{await f.click('new');const input=f.w.document.querySelector('dialog [name="fxFee"]');assert.equal(input.value,'0');s.releaseGet();await tick();await until(()=>f.client().snapshot().phase==='checked');assert.equal(input.value,'0');assert.equal(f.client().snapshot().preferences.fee,'5');}finally{f.destroy();}
});
test('missing locks and corrupt metadata show blocked status without any POST or false saved',async()=>{
 for(const setup of [{locks:false},{metadata:{alex:'{bad json'}}]){const s=backend();s.heads.set('alex',{revision:0,preferences:defaults('0')});const f=await fixture({server:s,...setup});try{await f.settings();assert.equal(f.client().snapshot().phase,'blocked');assert.doesNotMatch(f.status(),/saved in app/);assert(f.root.querySelector('[data-expense-action="settings-save"]').disabled);assert.equal(posts(s).length,0);if(setup.metadata)assert.equal(f.w.localStorage.getItem(metadataKey('alex')),'{bad json');else assert.equal(f.field('defaultFee').value,'0');}finally{f.destroy();}}
});
test('storage write failure keeps edited fields and uncertain intent without a shared success claim',async()=>{
 const f=await fixture();try{await f.settings();const proto=Object.getPrototypeOf(f.w.localStorage),original=proto.setItem;proto.setItem=function(){throw Error('quota');};f.set('defaultFee','0');await f.click('settings-save');await until(()=>f.client().snapshot().phase==='blocked');assert.equal(f.field('defaultFee').value,'0');assert(f.client().snapshot().pending);assert.equal(posts(f.server).length,0);assert.doesNotMatch(f.status(),/saved in app/);proto.setItem=original;}finally{f.destroy();}
});
test('other-tab storage change requires one explicit Reload and preserves local draft',async()=>{
 const s=backend(),f=await fixture({server:s});try{await f.settings();f.set('defaultFee','4');s.heads.set('alex',{revision:0,preferences:defaults('2')});const other=f.w.createPreferenceSync({...f.options,profile:'alex',endpoint:f.options.preferenceEndpoint,validateDefaults:v=>copy(v)});await other.load();f.w.dispatchEvent(new f.w.StorageEvent('storage',{key:metadataKey('alex'),newValue:f.w.localStorage.getItem(metadataKey('alex'))}));assert(f.root.querySelector('[data-expense-action="settings-save"]').disabled);await f.click('settings-reload');assert.equal(f.field('defaultFee').value,'4');assert(!f.root.querySelector('[data-expense-action="settings-save"]').disabled);assert.equal(posts(s).length,0);}finally{f.destroy();}
});
test('bilingual controls and theme changes keep the compact existing settings form and ordinary reset',async()=>{
 const s=backend();s.heads.set('alex',{revision:0,preferences:defaults('0')});const f=await fixture({server:s,inject:false});try{await f.settings();assert.equal(f.root.querySelectorAll('[data-expense-settings]').length,1);assert.equal(f.root.querySelectorAll('[data-settings-actions] button').length,3);f.w.document.documentElement.dataset.theme='dark';await f.locale('zh-Hans');assert.match(f.status(),/已检查共享/);assert.equal(f.root.querySelector('[data-expense-action="settings-save"]').textContent,'保存默认设置');assert.equal(f.root.querySelector('[data-expense-action="settings-reset"]').textContent,'重置默认设置');f.set('defaultFee','7');await f.click('settings-reset');await until(()=>s.heads.get('alex').revision===1);assert.equal(f.field('defaultFee').value,'3.25');assert.equal(s.heads.get('alex').preferences.fee,'3.25');assert.equal(f.w.localStorage.getItem('emilie-expenses:v1:example'),null);assert.equal(f.root.querySelectorAll('dialog').length,0);}finally{f.destroy();}
});


test('server key order does not create false dirty drafts or block a clean refresh',async()=>{
 const s=backend(),first={fixedRates:{MYR:'0.3',JPY:'0.01'},fee:'0',rateMode:'card',network:'visa',basis:'person',payer:'profile',currency:'SGD',v:1};s.heads.set('alex',{revision:0,preferences:first});const f=await fixture({server:s});try{await f.settings();s.heads.set('alex',{revision:1,preferences:{...defaults('2'),fixedRates:{JPY:'0.02',MYR:'0.4'}}});await f.click('tab','[data-tab="expenses"]');await f.settings();assert.equal(f.field('defaultFee').value,'2');assert.equal(f.error(),'');assert(!f.root.querySelector('[data-expense-action="settings-save"]').disabled);assert.equal(posts(s).length,0);}finally{f.destroy();}
});


test('late endpoint discovery upgrades an existing device context with GET only',async()=>{
 let endpoint='';const s=backend(),f=await fixture({server:s,endpoint:()=>endpoint,cached:{alex:defaults('0')}});try{await f.settings();assert.equal(s.calls.length,0);f.set('defaultFee','4');endpoint='/api/trips/example/preferences';s.heads.set('alex',{revision:0,preferences:defaults('2')});await f.refresh();await until(()=>f.client()?.snapshot().phase==='checked');assert.equal(f.field('defaultFee').value,'4');assert.match(f.error(),/changed elsewhere/);assert.equal(posts(s).length,0);await f.click('settings-reload');await f.click('settings-save');await until(()=>f.client().snapshot().phase==='saved');assert.equal(s.heads.get('alex').preferences.fee,'4');}finally{f.destroy();}
});


test('failed cache persistence after remote ACK keeps frozen intent until checked replay',async()=>{
 const s=backend(),f=await fixture({server:s});let proto,original;try{await f.settings();proto=Object.getPrototypeOf(f.w.localStorage);original=proto.setItem;s.afterPost=()=>{proto.setItem=function(){throw Error('quota after remote commit');};};f.set('defaultFee','0');await f.click('settings-save');await until(()=>f.client().snapshot().phase==='blocked');const body=f.client().snapshot().pending.body;assert.equal(s.heads.get('alex').preferences.fee,'0');assert.doesNotMatch(f.status(),/saved in app/);assert.equal(f.field('defaultFee').value,'0');proto.setItem=original;s.afterPost=null;await f.click('settings-reload');assert.equal(f.client().snapshot().pending.body,body);await f.click('settings-save');await until(()=>f.status().includes('saved in app'));assert.equal(posts(s).at(-1).body,body);assert.equal(posts(s).length,2);assert.equal(s.heads.get('alex').revision,0);}finally{if(proto)proto.setItem=original;f.destroy();}
});


test('invalid device cache stays intact and shared settings do not suggest a blocked save can repair it',async()=>{
 const f=await fixture({cached:{alex:{v:99}}});try{await f.settings();assert.equal(f.client().snapshot().phase,'blocked');assert.match(f.root.querySelector('[data-settings-warning]').textContent,/cannot be confirmed/);assert.doesNotMatch(f.root.querySelector('[data-settings-warning]').textContent,/save to repair/);assert.equal(f.w.localStorage.getItem(cacheKey('alex')),'{"v":99}');assert.equal(posts(f.server).length,0);}finally{f.destroy();}
});


test('a device-added ledger person is not promoted to a registered shared profile',async()=>{
 const api=require('../src/shared-expenses.js')(),people=['alex','bea','outsider'].map(id=>({id,name:[id,id]})),f=await fixture({profile:'outsider',ledger:api.initial('example',people)});try{await f.settings();assert.equal(f.server.calls.length,0);f.set('defaultFee','0');await f.click('settings-save');assert.match(f.status(),/saved on this device/);assert.equal(posts(f.server).length,0);}finally{f.destroy();}
});


test('Use shared defaults retains newest typing while GET and discard are awaited',async()=>{
 for(const held of ['get','discard']){const s=backend(),f=await fixture({server:s,holdDiscard:held==='discard'});try{await f.settings();s.heads.set('alex',{revision:0,preferences:defaults('1')});f.set('defaultFee','2');await f.click('settings-save');await until(()=>f.client().snapshot().pending?.status==='review');f.set('defaultFee','4');if(held==='get')s.holdGet='alex';await f.click('settings-use-shared');await until(()=>held==='get'?s.releaseGet:f.controls.releaseDiscard);f.set('defaultFee','7');if(held==='get')s.releaseGet();else f.controls.releaseDiscard();await until(()=>f.client().snapshot().pending===null);assert.equal(f.field('defaultFee').value,'7');assert.equal(f.client().snapshot().preferences.fee,'1');await f.click('settings-save');await until(()=>f.client().snapshot().phase==='saved');assert.equal(s.heads.get('alex').preferences.fee,'7');}finally{f.destroy();}}
});
test('profile switch during Use shared defaults GET keeps old reviewed intent and new profile draft',async()=>{
 const s=backend(),f=await fixture({server:s});try{await f.settings();s.heads.set('alex',{revision:0,preferences:defaults('1')});f.set('defaultFee','2');await f.click('settings-save');await until(()=>f.client().snapshot().pending?.status==='review');const frozen=f.client().snapshot().pending.body;s.holdGet='alex';await f.click('settings-use-shared');await until(()=>s.releaseGet);await f.select('bea');f.set('defaultFee','8');s.releaseGet();await tick();await tick();assert.equal(f.field('defaultFee').value,'8');assert.equal(f.client('alex').snapshot().pending.body,frozen);assert.equal(posts(s).length,1);await f.select('alex');assert.equal(f.client().snapshot().pending.body,frozen);assert.equal(f.field('defaultFee').value,'2');}finally{f.destroy();}
});
