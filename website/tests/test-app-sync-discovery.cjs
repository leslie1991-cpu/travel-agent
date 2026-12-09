// VM transport checks; no live Worker, browser or Google writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),script=html.slice(html.indexOf('const appSyncStates='),html.indexOf('const tripFeedStates='));
const origin='https://synthetic.invalid',trip='example',legacy='https://script.google.com/macros/s/synthetic-service/exec',clone=value=>JSON.parse(JSON.stringify(value));
let passed=0;
async function test(name,run){try{await run();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
function fixture(store=new Map(),blocked=false){
 let calls=0,reply={status:404},release;const context=vm.createContext({activeTrip:null,location:{origin},URL,AbortSignal,Map,Set,Date,localStorage:{getItem(key){if(blocked)throw Error('blocked');return store.get(key)??null;},setItem(key,value){if(blocked)throw Error('blocked');store.set(key,value);}},fetch:async(url,options)=>{calls++;assert.equal(new URL(url).pathname,'/api/sync/config');assert.equal(new URL(url).searchParams.get('trip'),trip);assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');if(reply==='offline')throw Error('offline');if(reply==='hold')return new Promise(resolve=>{release=resolve;});return reply.status===404&&!reply.text?{...reply,text:async()=>''}:reply;}});
 vm.runInContext(script,context);
 return {context,store,get calls(){return calls;},set reply(value){reply=value;},release(value){release(value);},config(services={}){reply=response({v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false,...services}});}};
}
function response(data){return {ok:true,status:200,text:async()=>JSON.stringify(data)};}
const route=service=>origin+'/api/trips/'+trip+(service==='expenses'?'/expenses':service==='quiz'?'/quiz':'/votes/'+service);
(async()=>{
 await test('unknown discovery cannot choose legacy; initial404 permits it',async()=>{
  const f=fixture(),c=f.context;for(const service of ['expenses','quiz','lunch','dinner'])assert.equal(c.appSyncEndpoint(trip,service,legacy),route(service));
  await c.discoverAppSync(trip);for(const service of ['expenses','quiz','lunch','dinner'])assert.equal(await c.resolveAppSyncEndpoint(trip,service,legacy),legacy);assert.equal(f.calls,1);
 });
 await test('exact config activates services independently and persists only active names',async()=>{
  const f=fixture(),c=f.context;f.config({expenses:true,lunch:true});await c.discoverAppSync(trip);
  for(const service of ['expenses','lunch'])assert.equal(await c.resolveAppSyncEndpoint(trip,service,legacy),route(service));
  for(const service of ['quiz','dinner'])assert.equal(await c.resolveAppSyncEndpoint(trip,service,legacy),legacy);
  assert.deepEqual(JSON.parse(f.store.get('emilie-app-sync:v1:'+trip)),['expenses','lunch']);
 });
 await test('known D1 never downgrades after false,404,offline or failed service replies',async()=>{
  const f=fixture(),c=f.context;f.config({expenses:true,quiz:true,lunch:true,dinner:true});await c.discoverAppSync(trip);
  for(const reply of [response({v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false}}),{ok:false,status:404},'offline',{ok:false,status:503}]){
   f.reply=reply;await c.discoverAppSync(trip,{force:true});for(const service of ['expenses','quiz','lunch','dinner'])assert.equal(await c.resolveAppSyncEndpoint(trip,service,legacy),route(service));
  }
 });
 await test('durable activation survives a fresh page and is scoped by service and trip',async()=>{
  const first=fixture();first.config({quiz:true});await first.context.discoverAppSync(trip);const second=fixture(first.store);assert.equal(second.context.appSyncEndpoint(trip,'quiz',legacy),route('quiz'));await second.context.discoverAppSync(trip);assert.equal(await second.context.resolveAppSyncEndpoint(trip,'quiz',legacy),route('quiz'));assert.equal(await second.context.resolveAppSyncEndpoint(trip,'expenses',legacy),legacy);assert.equal(second.context.appSyncState('another').active.size,0);
 });
 await test('a marker written by another tab is merged without losing in-memory latches',async()=>{
  const f=fixture(),c=f.context;f.config({expenses:true});await c.discoverAppSync(trip);f.store.set('emilie-app-sync:v1:'+trip,JSON.stringify(['quiz']));assert.equal(c.appSyncEndpoint(trip,'quiz',legacy),route('quiz'));assert.equal(c.appSyncEndpoint(trip,'expenses',legacy),route('expenses'));const reloaded=fixture(f.store);assert.equal(reloaded.context.appSyncEndpoint(trip,'expenses',legacy),route('expenses'));f.store.set('emilie-app-sync:v1:'+trip,'malformed');const corrupted=fixture(f.store);assert.equal(corrupted.context.appSyncEndpoint(trip,'expenses',legacy),route('expenses'),'A damaged aggregate marker cannot erase the independent activation');
 });
 await test('initial non404 failures and malformed configs fail closed',async()=>{
  const valid={v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false}};
  for(const reply of ['offline',{ok:false,status:500},response({...valid,trip:'another'}),response({...valid,services:{...valid.services,expenses:1}}),response({...valid,extra:true}),response({...valid,services:{expenses:false,quiz:false,lunch:false}}),{ok:true,status:200,text:async()=>'<html>not json</html>'},{ok:true,status:200,text:async()=>' '.repeat(4097)}]){
   const f=fixture();f.reply=reply;await f.context.discoverAppSync(trip);await assert.rejects(f.context.resolveAppSyncEndpoint(trip,'expenses',legacy),/sync_unavailable/);assert.equal(f.context.appSyncEndpoint(trip,'expenses',legacy),route('expenses'));
  }
 });
 await test('discovery coalesces concurrent writes and resolves their final authority',async()=>{
  const f=fixture(),c=f.context;f.reply='hold';const first=c.resolveAppSyncEndpoint(trip,'expenses',legacy),second=c.resolveAppSyncEndpoint(trip,'quiz',legacy);assert.equal(f.calls,1);f.release(response({v:1,ok:true,trip,services:{expenses:true,quiz:true,lunch:false,dinner:false}}));assert.deepEqual(await Promise.all([first,second]),[route('expenses'),route('quiz')]);assert.equal(f.calls,1);await c.discoverAppSync(trip);assert.equal(f.calls,1);f.config();await c.discoverAppSync(trip,{force:true});assert.equal(f.calls,2);assert.equal(await c.resolveAppSyncEndpoint(trip,'expenses',legacy),route('expenses'));
 });
 await test('expired discovery refreshes and a marker arriving during discovery overrides false',async()=>{
  const f=fixture(),c=f.context;await c.discoverAppSync(trip);c.appSyncState(trip).checked=Date.now()-30001;f.config({expenses:true});assert.equal(await c.resolveAppSyncEndpoint(trip,'expenses',legacy),route('expenses'));assert.equal(f.calls,2);
  const second=fixture();second.reply='hold';const pending=second.context.resolveAppSyncEndpoint(trip,'quiz',legacy);second.store.set('emilie-app-sync:v1:'+trip,'["quiz"]');second.release(response({v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false}}));assert.equal(await pending,route('quiz'));
 });
 await test('blocked storage retains the session latch through false and failed discovery',async()=>{
  const f=fixture(new Map(),true),c=f.context;f.config({expenses:true});await c.discoverAppSync(trip);f.config();await c.discoverAppSync(trip,{force:true});f.reply='offline';await c.discoverAppSync(trip,{force:true});assert.equal(await c.resolveAppSyncEndpoint(trip,'expenses',legacy),route('expenses'));assert.equal(f.store.size,0);
 });
 await test('invalid durable marker never invents activation',async()=>{
  for(const value of ['not-json','{}','["expenses","unknown"]']){const f=fixture(new Map([['emilie-app-sync:v1:'+trip,value]]));await f.context.discoverAppSync(trip);assert.deepEqual(clone([...f.context.appSyncState(trip).active]),[]);assert.equal(await f.context.resolveAppSyncEndpoint(trip,'expenses',legacy),legacy);}
 });
 await test('managed capabilities latch independently without altering legacy result ownership',async()=>{
  const f=fixture(),c=f.context,capabilities={registry:true,content:true,preferences:true,rates:false,weather:false};
  f.reply=response({v:1,ok:true,trip,services:{expenses:true,quiz:false,lunch:false,dinner:false},capabilities});await c.discoverAppSync(trip);
  assert.equal(c.appManagedEndpoint(trip,'preferences'),origin+'/api/trips/example/preferences');assert.equal(c.appManagedEndpoint(trip,'registry'),origin+'/api/registry');assert.equal(c.appManagedEndpoint(trip,'rates'),'');assert.equal(await c.resolveAppSyncEndpoint(trip,'quiz',legacy),legacy);
  for(const reply of [response({v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false},capabilities:{registry:false,content:false,preferences:false,rates:false,weather:false}}),{status:404},'offline']){f.reply=reply;await c.discoverAppSync(trip,{force:true});assert.equal(c.appManagedEndpoint(trip,'preferences'),origin+'/api/trips/example/preferences');}
  const reloaded=fixture(f.store);assert.equal(reloaded.context.appManagedEndpoint(trip,'preferences'),origin+'/api/trips/example/preferences');assert.equal(reloaded.context.appManagedEndpoint('another','preferences'),'');
 });
 await test('malformed capabilities never activate preferences or erase known result ownership',async()=>{
  for(const capabilities of [{preferences:true},{registry:false,content:false,preferences:'yes',rates:false,weather:false},{registry:false,content:false,preferences:true,rates:false,weather:false,secret:true}]){
   const f=fixture();f.config({expenses:true});await f.context.discoverAppSync(trip);f.reply=response({v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false},capabilities});await f.context.discoverAppSync(trip,{force:true});assert.equal(f.context.appManagedEndpoint(trip,'preferences'),'');assert.equal(await f.context.resolveAppSyncEndpoint(trip,'expenses',legacy),route('expenses'));
  }
 });
 console.log('App sync discovery: '+passed+' VM checks passed; no live deployment claim.');
})().catch(error=>{console.error(error);process.exitCode=1;});
