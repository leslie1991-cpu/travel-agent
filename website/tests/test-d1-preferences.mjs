import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createPreferenceStore,handlePreferences,validateExpenseDefaults,MAX_PREFERENCE_RECEIPTS} from '../worker/preferences.mjs';
const copy=value=>JSON.parse(JSON.stringify(value));
const defaults=()=>({v:1,currency:'SGD',payer:'profile',basis:'person',network:'mastercard',rateMode:'card',fee:'3.25',fixedRates:{}});
const context=(trip='example',profile='alex')=>({authorized:true,trip,profile,people:[{id:'alex',accountId:'family'},{id:'bea',accountId:'family'}],accounts:[{id:'family',contactId:'alex'}],currencies:['SGD','JPY','CNY','MYR']});
function fixture(mode='active'){
 const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0004_preferences.sql',import.meta.url),'utf8'));
 db.sqlite.prepare('INSERT INTO app_preference_services(trip,mode) VALUES(?,?)').run('example',mode);
 const store=createPreferenceStore(db),h={db,store,calls:[],resolveContext:async(request,{trip,profile,write})=>{h.calls.push({trip,profile,write});return context(trip,profile);}};
 h.handle=request=>handlePreferences(request,{trip:'example',store,resolveContext:h.resolveContext});
 h.get=(query='profile=alex',headers={})=>h.handle(new Request('https://travel.test/api/trips/example/preferences?'+query,{headers}));
 h.body=(id='request-1',revision=null,preferences=defaults(),profile='alex')=>({v:1,trip:'example',profile,id,revision,preferences});
 h.post=(body=h.body(),options={})=>h.handle(new Request('https://travel.test/api/trips/example/preferences',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://travel.test',...(options.headers||{})},body:JSON.stringify(body)}));
 h.save=async(...args)=>(await h.post(h.body(...args))).json();return h;
}
function managed(name,run){test(name,async()=>{const h=fixture();try{await run(h);}finally{h.db.close();}});}

managed('missing GET is read-only, does not generate defaults or touch existing result scopes',async h=>{
 const response=await h.get();assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(await response.json(),{v:1,ok:true,trip:'example',profile:'alex',revision:null,preferences:null});
 await h.get();assert.equal(h.db.batches.length,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_expense_preferences').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_state_heads').get().n,0);
});
managed('eight existing defaults preserve exact types, zero fees, fixed rate precision and trusted account graph',async h=>{
 const source=context(),before=copy(source),preferences={...defaults(),currency:'JPY',payer:'bea',basis:'account',network:'visa',rateMode:'fixed',fee:'0',fixedRates:{JPY:'0.00812345',CNY:'0.19'}};
 assert.deepEqual(validateExpenseDefaults(preferences,source),{...preferences,fixedRates:{CNY:'0.19',JPY:'0.00812345'}});assert.deepEqual(source,before);
 const saved=await h.save('fixed-save',null,preferences);assert.equal(saved.ok,true);assert.equal(saved.revision,0);assert.equal(saved.preferences.fee,'0');assert.equal(saved.preferences.fixedRates.JPY,'0.00812345');assert.equal(saved.preferences.payer,'bea');assert.equal(saved.preferences.basis,'account');
 assert.deepEqual((await(await h.get()).json()).preferences,saved.preferences);
});
managed('guarded one-time create cannot replace newer shared defaults and GET never imports device state',async h=>{
 assert.equal((await h.save()).revision,0);const next={...defaults(),network:'visa'};assert.equal((await h.save('second-save',0,next)).revision,1);
 const batches=h.db.batches.length;assert.deepEqual(await h.save('stale-device-import',null,defaults()),{v:1,ok:false,error:'preferences_stale'});assert.equal(h.db.batches.length,batches);assert.equal((await(await h.get()).json()).preferences.network,'visa');assert.equal(h.db.batches.length,batches);
});
managed('same request retries perform zero writes; old accepted receipts return the latest head',async h=>{
 const first=await h.save(),batches=h.db.batches.length,replayed=await h.save();assert.equal(replayed.receipt.replayed,true);assert.equal(replayed.receipt.acceptedRevision,0);assert.equal(h.db.batches.length,batches);
 const latest=await h.save('next',0,{...defaults(),network:'visa'});const old=await h.save();assert.equal(old.revision,latest.revision);assert.deepEqual(old.preferences,latest.preferences);assert.equal(old.receipt.acceptedRevision,first.revision);assert.equal(old.receipt.replayed,true);
 assert.deepEqual(await h.save('request-1',null,{...defaults(),fee:'0'}),{v:1,ok:false,error:'request_conflict'});
});
managed('replay reads the current head after an interleaved accepted save',async h=>{
 await h.save();const before=h.db.batches.length;let advanced=false;
 h.db.beforeRead=sql=>{if(!advanced&&sql.includes('SELECT request_hash')){advanced=true;h.db.sqlite.exec('UPDATE app_expense_preferences SET revision=1');}};
 const replay=await h.save();assert.equal(replay.ok,true);assert.equal(replay.revision,1);assert.equal(replay.receipt.acceptedRevision,0);assert.equal(replay.receipt.replayed,true);assert.equal(h.db.batches.length,before);
});
managed('distinct profile/trip scopes remain isolated without changing groups/accounts/contacts',async h=>{
 await h.save();const other=await h.save('same-id',null,{...defaults(),fee:'0'},'bea');assert.equal(other.revision,0);assert.equal(other.profile,'bea');assert.equal((await(await h.get()).json()).preferences.fee,'3.25');
 h.db.sqlite.prepare('INSERT INTO app_preference_services(trip,mode) VALUES(?,?)').run('island','active');const value=await h.store.save('island','alex',{id:'request-1',revision:null,preferences:{...defaults(),network:'visa'}});assert.equal(value.revision,0);assert.equal((await h.store.load('example','alex')).preferences.network,'mastercard');
 assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_state_heads').get().n,0);
});
managed('registered profiles are checked against injected permission and trusted D1 identities',async h=>{
 for(const resolver of [undefined,async()=>({...context(),authorized:false}),async()=>({...context(),profile:'bea'}),async()=>({...context(),people:[{id:'bea',accountId:'family'}]}),async()=>({...context(),accounts:[{id:'family',contactId:'outsider'}]}),async()=>({...context(),people:[{id:'alex',accountId:'missing'}]})]){
  h.resolveContext=resolver;const response=await h.post();assert.equal(response.status,403);assert.equal((await response.json()).ok,false);
 }
 h.resolveContext=async(request,{trip,profile})=>context(trip,profile);assert.equal((await h.post(h.body('spoof',null,defaults(),'outsider'))).status,403);assert.equal(h.db.batches.length,0);assert.equal(h.db.queries.length,0);
});
managed('strict envelope and defaults reject drafts/navigation/actor injection, unsupported IDs and coercion',async h=>{
 const invalid=[v=>v.v='1',v=>v.currency='XXX',v=>v.currency='USD',v=>v.payer='family',v=>v.payer='stranger',v=>v.fee=0,v=>v.fee='-1',v=>v.fee='100.01',v=>v.fee='3.251',v=>v.network='amex',v=>v.basis='family',v=>v.rateMode='auto',v=>v.fixedRates={SGD:'1'},v=>v.fixedRates={JPY:'0'},v=>v.fixedRates={JPY:'0.123456789'},v=>v.fixedRates={JPY:'10000.00000001'},v=>v.fixedRates={JPY:0.01},v=>v.draft={},v=>v.currentDay='2099-01-01',v=>v.selectedProfile='bea'];
 for(const change of invalid){const value=defaults();change(value);assert.equal((await h.post(h.body('bad',null,value))).status,400);}
 const missing={...defaults(),currency:'JPY',rateMode:'fixed'};assert.equal((await h.post(h.body('bad',null,missing))).status,400);
 for(const change of [b=>b.profile='unselected',b=>b.actor='owner',b=>b.id='',b=>b.revision='0',b=>b.trip='other',b=>b.action='reset']){const body=h.body();change(body);assert.equal((await(await h.post(body)).json()).ok,false);}
 assert.equal(h.db.batches.length,0);
});
managed('origin/content/query/method/streamed byte limits are enforced again by the narrow handler',async h=>{
 assert.equal((await h.post(h.body(),{headers:{Origin:'https://other.test'}})).status,403);assert.equal((await h.post(h.body(),{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 assert.equal((await h.get('profile=alex',{Origin:'https://other.test'})).status,403);
 for(const query of ['profile=alex&profile=bea','profile=alex&trip=example','profile=alex&scope=expenses',''])assert.equal((await h.get(query)).status,400);
 assert.equal((await h.handle(new Request('https://travel.test/api/preferences',{method:'DELETE'}))).status,405);
 assert.equal((await h.post(h.body(),{headers:{'Content-Type':'text/plain'}})).status,400);
 assert.equal((await h.handle(new Request('https://travel.test/api/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:'not-json'}))).status,400);
 assert.equal((await h.handle(new Request('https://travel.test/api/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:'界'.repeat(3000)}))).status,413);
 assert.equal((await h.post(h.body('large',null,{...defaults(),fee:'0'.repeat(4100)}))).status,413);assert.equal(h.db.batches.length,0);
});
managed('prepared/paused/missing service never falls back, creates defaults or replays around mode gates',async h=>{
 await h.save();const before=h.db.batches.length;
 for(const mode of ['prepared','paused']){h.db.sqlite.prepare('UPDATE app_preference_services SET mode=?').run(mode);const expected=mode==='prepared'?'preferences_not_active':'migration_paused';assert.equal((await(await h.get()).json()).error,expected);assert.equal((await h.save()).error,expected);}
 await assert.rejects(h.store.load('missing','alex'),/preferences_not_active/);assert.equal(h.db.batches.length,before);
});
managed('concurrent distinct saves have one winner; exact concurrent retries coalesce by durable receipt',async h=>{
 const same=await Promise.all(Array.from({length:12},()=>h.save()));assert.ok(same.every(value=>value.ok&&value.revision===0));assert.equal((await h.store.load('example','alex')).revision,0);
 const replies=await Promise.all([h.save('a',0,{...defaults(),fee:'0'}),h.save('b',0,{...defaults(),network:'visa'})]);assert.equal(replies.filter(value=>value.ok).length,1);assert.equal(replies.find(value=>!value.ok).error,'preferences_stale');assert.equal((await h.store.load('example','alex')).revision,1);
});
managed('same-ID different payload races never overwrite the winner',async h=>{
 const replies=await Promise.all([h.save('race'),h.save('race',null,{...defaults(),fee:'0'})]);assert.equal(replies.filter(value=>value.ok).length,1);assert.equal(replies.find(value=>!value.ok).error,'request_conflict');assert.equal((await h.store.load('example','alex')).revision,0);
});
managed('lost batch response verifies the same request receipt without retrying the mutation',async h=>{
 let once=true;h.db.afterBatch=()=>{if(once){once=false;throw Error('lost response');}};
 const response=await h.save();assert.equal(response.ok,true);assert.equal(response.receipt.replayed,true);assert.equal(h.db.batches.length,1);assert.equal((await h.store.load('example','alex')).revision,0);
});
managed('failed batches roll back completely and unknown saves never automatically retry',async h=>{
 h.db.failAt=3;const failed=await h.save();assert.equal(failed.error,'save_unknown');assert.equal(h.db.batches.length,1);assert.deepEqual(await h.store.load('example','alex'),{revision:null,preferences:null});assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_preference_requests').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_preference_guards').get().n,0);
});
managed('a concurrent pause is rechecked inside CAS and rejects the whole batch',async h=>{
 let paused=false;h.db.beforeRead=sql=>{if(!paused&&sql.includes('SELECT request_hash')){paused=true;h.db.sqlite.exec("UPDATE app_preference_services SET mode='paused'");}};
 assert.equal((await h.save()).error,'migration_paused');assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_expense_preferences').get().n,0);
});
managed('bounded128 receipts keep all pruned outbox attempts stale, including unchanged explicit saves',async h=>{
 const requests=[];for(let index=0;index<MAX_PREFERENCE_RECEIPTS+4;index++){const request=h.body('request-'+index,index===0?null:index-1,defaults());requests.push(request);const saved=await(await h.post(request)).json();assert.equal(saved.revision,index);assert.equal(saved.receipt.changed,index===0);}
 assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_preference_requests').get().n,MAX_PREFERENCE_RECEIPTS);const before=h.db.batches.length,latest=await h.store.load('example','alex');
 for(const body of requests.slice(0,4)){assert.equal((await(await h.post(body)).json()).error,'preferences_stale');const altered=copy(body);altered.preferences.network='visa';assert.equal((await(await h.post(altered)).json()).error,'preferences_stale');}
 assert.equal(h.db.batches.length,before);assert.deepEqual(await h.store.load('example','alex'),latest);
 const retained=await(await h.post(requests[4])).json();assert.equal(retained.receipt.replayed,true);assert.equal(retained.revision,latest.revision);assert.deepEqual(retained.preferences,latest.preferences);assert.equal(h.db.batches.length,before);
});
managed('corrupt stored defaults/checksum and backend errors fail closed without disclosure or replacement',async h=>{
 await h.save();const before=h.db.batches.length;h.db.sqlite.prepare('UPDATE app_expense_preferences SET value_json=?').run(JSON.stringify({...defaults(),fee:'0'}));assert.equal((await(await h.get()).json()).error,'preferences_unavailable');
 h.db.sqlite.exec("UPDATE app_expense_preferences SET value_json='{}'");assert.equal((await(await h.get()).json()).error,'preferences_unavailable');assert.equal(h.db.batches.length,before);
 h.store.load=()=>{throw Error('private token or source URL');};const value=await(await h.get()).json();assert.deepEqual(value,{v:1,ok:false,error:'preferences_unavailable'});
});
