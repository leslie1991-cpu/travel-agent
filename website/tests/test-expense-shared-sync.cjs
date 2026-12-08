// Mock transport and ledger checks. These do not certify live Apps Script CORS,
// deployment permissions, or browser network behavior.
const assert=require('node:assert/strict'),createSync=require('../src/shared-expenses-sync.js'),api=require('../src/shared-expenses.js')();
const endpoint='https://script.google.com/macros/s/test-deployment/exec',tripId='synthetic-trip',people=[{id:'alex',name:['Alex','Alex']},{id:'blair',name:['Blair','Blair']}];
const clone=value=>JSON.parse(JSON.stringify(value)),hash=value=>require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex');let passed=0;
async function test(name,run){try{await run();passed++;}catch(error){error.message=name+': '+error.message;throw error;}}
function initial(){return api.initial(tripId,people);}
function request(id='save-one',revision=0){return {id,revision,type:'expense',payload:{id:'cost-'+id,description:'Shared dinner',note:'',currency:'SGD',total:2000,date:'2026-12-07',payers:[{personId:'alex',amount:2000}],split:{mode:'equal',basis:'person',entries:[{personId:'alex',value:1},{personId:'blair',value:1}]}}};}
function response(value){return {ok:true,text:async()=>JSON.stringify(value)};}
function backend(){
 let saved=initial();const calls=[],imports=new Map();
 const fetchImpl=async(url,options)=>{
  calls.push({url,options});if(options.method==='GET')return response({v:1,ok:true,state:saved,currency:'SGD',currencies:['SGD','JPY']});
  const body=JSON.parse(options.body);try{if(body.action==='import'){
   const migration=body.migration,snapshot=JSON.stringify(migration.state),prior=imports.get(migration.id);if(prior){if(prior!==snapshot)throw Error('conflict');}
   else{if(saved.expenses.length||saved.payments.length||saved.revision)throw Error('ledger_not_empty');saved=api.validate(clone(migration.state));imports.set(migration.id,snapshot);}
  }else saved=api.apply(saved,body.request);return response({v:1,ok:true,state:saved,...(body.action==='import'?{migration:{id:body.migration.id,hash:hash(body.migration.state)}}:{})});}catch(error){return response({v:1,ok:false,error:error.message});}
 };
 return {calls,fetchImpl,get state(){return clone(saved);}};
}
function adapter(options={}){return createSync({endpoint,tripId,api,...options});}
(async()=>{
await test('same-origin route requires the exact current trip without credentials, query or hash',async()=>{
 const origin='https://synthetic.invalid',route=origin+'/api/trips/'+tripId+'/expenses',server=backend();
 const client=adapter({origin,endpoint:'/api/trips/'+tripId+'/expenses',fetchImpl:server.fetchImpl});assert.equal(client.source,'app');await client.load();await client.save(request('same-origin'));assert.equal(server.calls.at(-1).url,route);
 for(const bad of ['https://foreign.invalid/api/trips/'+tripId+'/expenses',origin+'/api/trips/another/expenses',route+'?token=secret',route+'#fragment','https://user:password@synthetic.invalid/api/trips/'+tripId+'/expenses',origin+'/api/trips/'+tripId+'/expenses/'])assert.throws(()=>adapter({origin,endpoint:bad}),/endpoint/);
});
await test('request-time activation preserves the controller and never returns to legacy',async()=>{
 const origin='https://synthetic.invalid',route=origin+'/api/trips/'+tripId+'/expenses',server=backend();let authority=endpoint;
 const client=adapter({origin,resolveEndpoint:async()=>authority,fetchImpl:server.fetchImpl});await client.load();assert.equal(client.source,'sheet');authority=route;await client.save(request('after-activation'));assert.equal(server.calls.at(-1).url,route);assert.equal(client.source,'app');authority=endpoint;await client.load();assert.ok(server.calls.at(-1).url.startsWith(route+'?'));assert.equal(client.source,'app');
});
await test('failed or invalid authority discovery cannot send a stale legacy request',async()=>{
 const server=backend();let fail=false;const client=adapter({resolveEndpoint:async()=>{if(fail)throw Error('sync_unavailable');return endpoint;},fetchImpl:server.fetchImpl});await client.load();fail=true;await assert.rejects(client.save(request()),/save_unknown/);assert.equal(server.calls.length,1);await assert.rejects(client.load(),/ledger/);assert.equal(server.calls.length,1);
 for(const bad of ['',null,'https://evil.invalid/exec']){const candidate=adapter({resolveEndpoint:async()=>bad,fetchImpl:server.fetchImpl});await assert.rejects(candidate.save(request()),/save_unknown/);}assert.equal(server.calls.length,1);
});
await test('canonical Googleexec endpoint is required without credentials, query or token',()=>{
 for(const bad of ['https://evil.invalid/exec','http://script.google.com/macros/s/id/exec','https://script.google.com.evil.invalid/macros/s/id/exec','https://script.google.com/macros/s/id/dev',endpoint+'?token=secret',endpoint+'#secret','https://user:password@script.google.com/macros/s/id/exec'])assert.throws(()=>adapter({endpoint:bad}),/endpoint/);
 for(const bad of ['',undefined,'../trip','trip?token=secret'])assert.throws(()=>adapter({tripId:bad}),/trip/);
});
await test('GET returns a validated shared state and isolated currency context without credentials',async()=>{
 const server=backend(),client=adapter({fetchImpl:server.fetchImpl}),value=await client.load(),sent=server.calls[0],url=new URL(sent.url);assert.deepEqual(value,initial());assert.equal(url.origin,'https://script.google.com');assert.equal(url.searchParams.get('v'),'1');assert.equal(url.searchParams.get('trip'),tripId);assert.equal(url.searchParams.has('profile'),false);assert.equal(sent.options.method,'GET');assert.equal(sent.options.credentials,'omit');assert.equal(sent.options.cache,'no-store');assert.equal(sent.options.referrerPolicy,'no-referrer');assert.ok(sent.options.signal);assert.deepEqual(client.context,{currency:'SGD',currencies:['SGD','JPY']});const context=client.context;context.currencies.push('CNY');value.people[0].name[0]='Mutated';assert.deepEqual(client.context,{currency:'SGD',currencies:['SGD','JPY']});assert.equal((await client.load()).people[0].name[0],'Alex');
});
await test('POST uses plain JSON and the exact caller request with optional roster profile',async()=>{
 const server=backend(),client=adapter({profile:()=> 'blair',fetchImpl:server.fetchImpl}),original=request();await client.load();const before=clone(original),saved=await client.save(original),sent=server.calls.at(-1);assert.equal(sent.url,endpoint);assert.equal(sent.options.method,'POST');assert.equal(sent.options.headers['Content-Type'],'text/plain;charset=UTF-8');assert.equal(sent.options.credentials,'omit');assert.deepEqual(JSON.parse(sent.options.body),{v:1,trip:tripId,profile:'blair',request:before});assert.deepEqual(original,before);assert.equal(saved.expenses.length,1);saved.expenses[0].description='Mutated reply';assert.equal(server.state.expenses[0].description,'Shared dinner');
});
await test('unrecognized profile ids are omitted and cannot become a different trip identity',async()=>{
 const server=backend(),client=adapter({profile:()=> 'not-in-roster',fetchImpl:server.fetchImpl});await client.load();await client.save(request());assert.equal(Object.hasOwn(JSON.parse(server.calls.at(-1).options.body),'profile'),false);
});
await test('delayed sends preserve their captured profile including an explicit guest',async()=>{
 const server=backend(),client=adapter({profile:()=> 'blair',fetchImpl:server.fetchImpl});await client.load();
 await client.save(request('captured',0),{profile:'alex'});assert.equal(JSON.parse(server.calls.at(-1).options.body).profile,'alex');
 await client.save(request('guest',1),{profile:undefined});assert.equal(Object.hasOwn(JSON.parse(server.calls.at(-1).options.body),'profile'),false);
 await client.save(request('current',2));assert.equal(JSON.parse(server.calls.at(-1).options.body).profile,'blair');
});
await test('two clients see the same backend, stale writes fail and reload permits an intentional new request',async()=>{
 const server=backend(),first=adapter({fetchImpl:server.fetchImpl}),second=adapter({fetchImpl:server.fetchImpl});assert.deepEqual(await first.load(),await second.load());await first.save(request('first',0));await assert.rejects(second.save(request('second',0)),/^Error: stale$/);assert.equal(server.state.expenses.length,1);const reloaded=await second.load();assert.equal(reloaded.revision,1);await second.save(request('second-after-reload',reloaded.revision));const final=await first.load();assert.equal(final.expenses.length,2);assert.equal(final.revision,2);
});
await test('ambiguous committed POST retries keep the id and snapshot without duplicate entries',async()=>{
 const server=backend();let lose=true;const client=adapter({fetchImpl:async(url,options)=>{const result=await server.fetchImpl(url,options);if(options.method==='POST'&&lose){lose=false;throw Error('Lost response after commit');}return result;}});await client.load();const original=request(),snapshot=clone(original);await assert.rejects(client.save(original),/^Error: save_unknown$/);assert.equal(server.state.expenses.length,1);const retried=await client.save(original);assert.equal(retried.expenses.length,1);assert.equal(retried.revision,1);const posts=server.calls.filter(call=>call.options.method==='POST');assert.equal(posts.length,2);assert.equal(posts[0].options.body,posts[1].options.body);assert.deepEqual(original,snapshot);
});
await test('malformed, wrong-trip and invalid-date replies cannot become shared ledger state',async()=>{
 const wrong=initial();wrong.tripId='different';const badDate=api.apply(initial(),request());badDate.expenses[0].date='2026-02-30';
 for(const state of [null,wrong,badDate,{...initial(),extra:'untrusted'}]){const client=adapter({fetchImpl:async()=>response({v:1,ok:true,state,currency:'SGD',currencies:['SGD','JPY']})});await assert.rejects(client.load(),/^Error: ledger$/);}
});
await test('reply envelopes, context metadata and oversized bodies are bounded and validated',async()=>{
 const valid={v:1,ok:true,state:initial(),currency:'SGD',currencies:['SGD','JPY']};
 for(const reply of [{...valid,v:2},{...valid,ok:'true'},{...valid,token:'secret'},{...valid,currency:'USD'},{...valid,currencies:['SGD','SGD']},{v:1,ok:false,error:'<script>'},{v:1,ok:false,error:'stale',state:initial()}])await assert.rejects(adapter({fetchImpl:async()=>response(reply)}).load(),/^Error: ledger$/);
 await assert.rejects(adapter({fetchImpl:async()=>({ok:true,text:async()=>'{not JSON'})}).load(),/^Error: ledger$/);
 await assert.rejects(adapter({fetchImpl:async()=>({ok:true,text:async()=>' '.repeat(3*1024*1024+1)})}).load(),/^Error: ledger$/);
 await assert.rejects(adapter({fetchImpl:async()=>({ok:true,text:async()=>'中'.repeat(1024*1024+1)})}).load(),/^Error: ledger$/);
 let read=false;await assert.rejects(adapter({fetchImpl:async()=>({ok:true,headers:{get:()=>String(3*1024*1024+1)},text:async()=>{read=true;return '';}})}).load(),/^Error: ledger$/);assert.equal(read,false);
});
await test('failed saves never report success or write a device ledger fallback',async()=>{
 const originalDescriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let touched=0;Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){touched++;throw Error('No local fallback permitted');}});
 try{for(const fetchImpl of [async()=>{throw Error('Offline');},async()=>({ok:false}),async()=>({ok:true,text:async()=>'{broken'}),async()=>response({v:1,ok:true,state:initial()}),async()=>response({v:1,ok:true,state:{...initial(),tripId:'wrong'}})])await assert.rejects(adapter({fetchImpl}).save(request()),/^Error: save_unknown$/);assert.equal(touched,0);}finally{if(originalDescriptor)Object.defineProperty(globalThis,'localStorage',originalDescriptor);else delete globalThis.localStorage;}
});
await test('explicit backend refusals preserve stale, conflict and busy errors for the existing UI',async()=>{
 for(const error of ['stale','conflict','busy','save_unknown'])await assert.rejects(adapter({fetchImpl:async()=>response({v:1,ok:false,error})}).save(request()),new RegExp('^Error: '+error+'$'));
});
await test('save rejects malformed request metadata and an oversized request before transport',async()=>{
 let calls=0;const client=adapter({fetchImpl:async()=>{calls++;throw Error('Must not send');}});for(const value of [{...request(),id:''},{...request(),revision:-1},{...request(),revision:1.5},{...request(),type:'wipe'},{...request(),extra:true},{...request(),payload:null},{...request(),payload:{note:'x'.repeat(3*1024*1024)}}])await assert.rejects(client.save(value),/^Error: invalid$/);assert.equal(calls,0);
});
await test('explicit migration validates the device snapshot and keeps the supplied id on retry',async()=>{
 const server=backend(),client=adapter({fetchImpl:server.fetchImpl}),local=api.apply(initial(),request('device-cost'));await client.load();assert.equal(server.calls.length,1,'Load never imports automatically');const before=clone(local),imported=await client.importDevice(local,'migration-one');assert.deepEqual(imported,before);assert.deepEqual(local,before);assert.deepEqual(JSON.parse(server.calls.at(-1).options.body),{v:1,trip:tripId,action:'import',migration:{id:'migration-one',revision:0,state:before}});await client.importDevice(local,'migration-one');assert.equal(server.state.expenses.length,1);assert.equal(server.state.revision,1);await assert.rejects(client.importDevice(local,'migration-two'),/^Error: ledger_not_empty$/);const changed=clone(local);changed.expenses[0].description='Different snapshot';await assert.rejects(client.importDevice(changed,'migration-one'),/^Error: conflict$/);
});
await test('migration response loss can retry idempotently and bad snapshots never post',async()=>{
 const server=backend();let lose=true;const client=adapter({fetchImpl:async(url,options)=>{const reply=await server.fetchImpl(url,options);if(options.method==='POST'&&lose){lose=false;throw Error('Lost import response');}return reply;}}),local=api.apply(initial(),request('device-cost'));await client.load();await assert.rejects(client.importDevice(local,'migration-one'),/^Error: save_unknown$/);assert.equal((await client.importDevice(local,'migration-one')).expenses.length,1);const before=server.calls.length;await assert.rejects(client.importDevice({...local,tripId:'wrong'},'other'),/^Error: invalid$/);await assert.rejects(client.importDevice(local,''),/^Error: invalid$/);assert.equal(server.calls.length,before);
});
await test('read and save transport use separate8s/20s abort deadlines and surface ambiguous saves',async()=>{
 const previous=globalThis.AbortSignal,durations=[];globalThis.AbortSignal={timeout(ms){durations.push(ms);return {aborted:true};}};
 try{const client=adapter({fetchImpl:async(url,options)=>{assert.equal(options.signal.aborted,true);throw Error('AbortError');}});await assert.rejects(client.load(),/^Error: ledger$/);await assert.rejects(client.save(request()),/^Error: save_unknown$/);assert.deepEqual(durations,[8000,20000]);}finally{globalThis.AbortSignal=previous;}
});
await test('a delayed older GET cannot replace a newer acknowledged save or adapter state',async()=>{
 const server=backend();let release,hold=false;const client=adapter({fetchImpl:async(url,options)=>{const reply=await server.fetchImpl(url,options);if(options.method==='GET'&&hold){const snapshot=await reply.text();return new Promise(resolve=>{release=()=>resolve({ok:true,text:async()=>snapshot});});}return reply;}});await client.load();hold=true;const older=client.load();while(!release)await new Promise(resolve=>setImmediate(resolve));const saved=await client.save(request());assert.equal(saved.revision,1);release();const resolved=await older;assert.equal(resolved.revision,1);assert.equal(resolved.expenses.length,1);hold=false;assert.equal((await client.load()).revision,1);
});
await test('migration requires a matching exact id/hash receipt and a state at least as new as the snapshot',async()=>{
 const local=api.apply(initial(),request('local')),receipt={id:'migration-proof',hash:hash(local)};
 for(const altered of [undefined,null,{...receipt,id:'wrong'},{...receipt,hash:'0'.repeat(64)},{...receipt,hash:receipt.hash.toUpperCase()},{...receipt,extra:'untrusted'}]){const client=adapter({fetchImpl:async()=>response({v:1,ok:true,state:local,...(altered===undefined?{}:{migration:altered})})});await assert.rejects(client.importDevice(local,'migration-proof'),/^Error: save_unknown$/);}
 await assert.rejects(adapter({fetchImpl:async()=>response({v:1,ok:true,state:initial(),migration:receipt})}).importDevice(local,'migration-proof'),/^Error: save_unknown$/);
 let calls=0;await assert.rejects(adapter({fetchImpl:async()=>{calls++;}}).importDevice(initial(),'empty-migration'),/^Error: invalid$/);assert.equal(calls,0);
});
await test('migration receipt validates the original snapshot while retry may return later shared edits',async()=>{
 const server=backend(),local=api.apply(initial(),request('local'));let hashed;
 const client=adapter({hashState:async serialized=>{hashed=serialized;return require('node:crypto').createHash('sha256').update(serialized).digest('hex');},fetchImpl:server.fetchImpl});await client.load();await client.importDevice(local,'migration-proof');assert.equal(hashed,JSON.stringify(local));await client.save(request('later-edit',1));const replay=await client.importDevice(local,'migration-proof');assert.equal(replay.revision,2);assert.equal(replay.expenses.length,2);assert.notEqual(hash(replay),hash(local),'Proof remains for the imported snapshot, not the latest state');
});
console.log('Shared expense sync: '+passed+' mock adapter checks passed; no live Google/CORS claim.');
})().catch(error=>{console.error(error);process.exitCode=1;});
