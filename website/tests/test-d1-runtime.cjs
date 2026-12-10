const assert=require('node:assert/strict'),fs=require('node:fs');
const copy=value=>JSON.parse(JSON.stringify(value));
async function main(){
 const {createMockD1}=await import('./helpers/mock-d1.mjs'),{createD1Store,hashJSON}=await import('../worker/d1-store.mjs'),{handleRuntime,createRuntime}=await import('../worker/index.mjs');
 const {createCatalogProvider,catalogDigest}=await import('../worker/catalog.mjs'),{resultFingerprint}=await import('../worker/results.mjs');
 const engine=require('../src/shared-expenses.js')(),trip='example',people=[{id:'alex',name:['Alex','Alex']},{id:'bea',name:['Bea','Bea']}];
 const data={sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:{sections:{overview:{participants:people,quiz:{id:'mixed',title:['Mixed','Mixed'],icon:'?',questions:Array.from({length:10},(_,i)=>({id:'q-'+i,answer:i%4,question:['Q','问'],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']]}))}},quiz:{},route:{}}}}};
 let checks=0;
 async function test(name,run){try{await run();checks++;}catch(error){error.message=name+': '+error.message;throw error;}}
 function harness(){const db=createMockD1();db.sqlite.exec(fs.readFileSync(new URL('../worker/migrations/0002_sync_services.sql','file://'+__filename),'utf8'));const h={db,public:copy(data),runtime:handleRuntime,env:{TRAVEL_DB:db,ASSETS:{fetch:async req=>new URL(req.url).pathname==='/trips.json'?Response.json(h.public):new Response('static asset')}},get:path=>h.runtime(new Request('https://travel.invalid'+path),h.env)};h.register=async(scope,mode='active',seed=true)=>{const state=scope==='expenses'?{ledger:engine.initial(trip,people),migration:null}:{v:1,rows:[]},hash=await hashJSON(state);if(seed)await createD1Store(db).commit(scope,trip,null,state);db.sqlite.prepare('INSERT INTO app_sync_services VALUES (?,?,?,?,?,?,?,?)').run(trip,scope,mode,hash,'a'.repeat(64),'[]',new Date().toISOString(),mode==='active'?new Date().toISOString():null);};return h;}
 await test('selected full runtime GET bypasses static and Google and rejects arbitrary selectors',async()=>{
  let reads=0;const runtime=createRuntime({tripRuntimeFactory:()=>({capability:key=>({mode:key===trip?'active':'inactive'}),load:async key=>{reads++;return {v:1,trip:key,mode:'active',authority:'d1',runtime:{synthetic:true}};}})}),env={ASSETS:{fetch:()=>{throw Error('Static forbidden');}}};
  const response=await runtime(new Request('https://travel.invalid/api/trips/'+trip+'/runtime'),env);assert.equal(response.status,200);assert.equal((await response.json()).authority,'d1');assert.equal(reads,1);
  for(const [path,method,status]of [['/api/trips/another/runtime','GET',404],['/api/trips/'+trip+'/runtime?sql=private','GET',400],['/api/trips/'+trip+'/runtime','POST',400]])assert.equal((await runtime(new Request('https://travel.invalid'+path,{method}),env)).status,status);assert.equal(reads,1);
 });
 await test('full runtime failures fail closed without serving bootstrap fallback',async()=>{
  const runtime=createRuntime({tripRuntimeFactory:()=>({capability:()=>({mode:'active'}),load:async()=>{throw Error('private mismatch details');}})}),response=await runtime(new Request('https://travel.invalid/api/trips/'+trip+'/runtime'),{ASSETS:{fetch:()=>{throw Error('Forbidden');}}});assert.equal(response.status,503);assert.deepEqual(await response.json(),{v:1,ok:false,error:'service_unavailable'});
 });
 await test('actual Worker caches by stable D1 binding across fresh sessions and keeps metadata fences',async()=>{
  const db=createMockD1();try{
   for(const file of ['0003_managed_catalog.sql','0011_trip_source.sql'])db.sqlite.exec(fs.readFileSync(new URL('../worker/migrations/'+file,'file://'+__filename),'utf8'));
   const {createManagedCatalogStore}=await import('../worker/managed-catalog.mjs'),{verifyManagedRuntime}=await import('../worker/managed-validation.mjs');
   const raw=require('../scripts/import-website-data.cjs').importTrip(require('./fixtures/site.cjs').tripRows(0),trip),model=copy(require('../scripts/export-policy.cjs').projectExport({trips:{[trip]:raw}}).trips[trip]);
   const payload=require('../scripts/managed-catalog-source.cjs').prepareManagedPayload(model,{trip,includePublicFlightDetails:true}),store=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),head=await store.commit(trip,null,payload),wanted=h=>({revision:h.revision,sourceRevision:h.source.revision,managedRevision:h.managed.revision}),active=await store.setMode(trip,wanted(head),'active'),sourceVersion=crypto.randomUUID(),hex='a'.repeat(64);
   db.sqlite.prepare('INSERT INTO trip_source_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(trip,sourceVersion,0,'synthetic-cache-operation',hex,'null',hex,hex,hex,hex,1,1);db.sqlite.prepare('INSERT INTO trip_source_heads VALUES(?,?,?,?)').run(trip,0,sourceVersion,hex);
   const {createTripRuntimeBinding}=await import('../worker/trip-runtime-binding.mjs'),binding=createTripRuntimeBinding(db),proof={feedRevision:hex,checkedAt:'2026-12-10T14:00:00.000Z',changedAt:'2026-12-10T14:00:00.000Z'};await db.batch(binding.plan({trip,revision:0,version:sourceVersion,digest:hex,payload:{digests:{public:hex}}},active,proof));
   let sessions=0;const actualBinding={prepare:db.prepare,batch:db.batch,withSession:()=>{sessions++;return{prepare:db.prepare,batch:db.batch};}},env={TRAVEL_DB:actualBinding,TRIP_RUNTIME_D1:JSON.stringify({v:1,trips:{[trip]:'active'}}),ASSETS:{fetch:()=>assert.fail('No bootstrap/Google fallback')}},handler=createRuntime(),get=()=>handler(new Request('https://travel.invalid/api/trips/'+trip+'/runtime'),env);
   let before=db.queries.length;assert.equal((await get()).status,200);assert.ok(db.queries.length-before>2);
   before=db.queries.length;const res=await get();assert.equal(res.status,200);assert.deepEqual((await res.json()).runtime,model);assert.equal(db.queries.length-before,2);assert.equal(sessions,2);
   env.TRAVEL_DB={...actualBinding};before=db.queries.length;assert.equal((await get()).status,200);assert.ok(db.queries.length-before>2,'A different binding identity must not share cached validation');
   env.TRIP_RUNTIME_D1=JSON.stringify({v:1,trips:{[trip]:'inactive'}});before=db.queries.length;assert.equal((await get()).status,404);assert.equal(db.queries.length,before);
   env.TRIP_RUNTIME_D1=JSON.stringify({v:1,trips:{[trip]:'active'}});db.sqlite.prepare("UPDATE managed_catalog_heads SET mode='paused' WHERE trip=?").run(trip);assert.equal((await get()).status,503);
  }finally{db.close();}
 });
 await test('static asset delegation and unknown API paths do not expose results',async()=>{const h=harness();try{assert.equal(await(await h.get('/china/')).text(),'static asset');assert.equal((await h.get('/api/admin/import')).status,404);assert.equal((await h.get('/api/trips/unknown/quiz?v=2&trip=unknown')).status,404);}finally{h.db.close();}});
 await test('unconfigured and prepared services advertise false, never empty D1 authority',async()=>{const h=harness();try{const config=await(await h.get('/api/sync/config?trip='+trip)).json();assert.deepEqual(config,{v:1,ok:true,trip,services:{expenses:false,quiz:false,lunch:false,dinner:false}});await h.register('quiz','prepared');assert.equal((await h.get('/api/trips/'+trip+'/quiz?v=2&trip='+trip)).status,404);assert.equal((await(await h.get('/api/sync/config?trip='+trip)).json()).services.quiz,false);}finally{h.db.close();}});
 await test('active scopes require imported state and paused scopes fail closed',async()=>{const h=harness();try{await h.register('quiz','active',false);assert.equal((await(await h.get('/api/trips/'+trip+'/quiz?v=2&trip='+trip)).json()).error,'migration_incomplete');h.db.sqlite.prepare("UPDATE app_sync_services SET mode='paused'").run();assert.equal((await(await h.get('/api/sync/config?trip='+trip)).json()).services.quiz,true);await h.register('expenses');const flags=(await(await h.get('/api/sync/config?trip='+trip)).json()).services;assert.equal(flags.expenses,true);assert.equal(flags.lunch,false);assert.equal((await h.get('/api/trips/'+trip+'/quiz?v=2&trip='+trip)).status,503);}finally{h.db.close();}});
 await test('expense D1 route loads prepared trip currency and never writes trip content',async()=>{const h=harness();try{await h.register('expenses');const before=copy(data),response=await h.get('/api/trips/'+trip+'/expenses?v=1&trip='+trip),body=await response.json();assert.equal(body.ok,true);assert.equal(body.currency,'JPY');assert.deepEqual(body.currencies,['SGD','JPY']);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual(data,before);assert.equal((await(await h.get('/api/sync/config?trip='+trip)).json()).services.expenses,true);}finally{h.db.close();}});
 await test('quiz route validates and scores against the server-owned published catalog',async()=>{const h=harness();try{await h.register('quiz');const url='/api/trips/'+trip+'/quiz',read=await(await h.get(url+'?v=2&trip='+trip)).json(),body={v:2,trip,player:'alex',quiz:'mixed',fingerprint:read.catalog[0].fingerprint,attempt:crypto.randomUUID(),revision:1,answers:Array.from({length:10},(_,i)=>i%4),submitted:10},saved=await(await handleRuntime(new Request('https://travel.invalid'+url,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'text/plain','Origin':'https://travel.invalid'}}),h.env)).json();assert.equal(saved.rows[0].best,10);assert.equal(saved.ack.attempt,body.attempt);}finally{h.db.close();}});
 await test('cross-site writes and arbitrary request selectors are rejected',async()=>{const h=harness();try{await h.register('expenses');const response=await handleRuntime(new Request('https://travel.invalid/api/trips/'+trip+'/expenses',{method:'POST',headers:{Origin:'https://other.invalid'},body:'{}'}),h.env);assert.equal(response.status,403);assert.equal((await h.get('/api/sync/config?trip='+trip+'&trip='+trip)).status,400);assert.equal((await h.get('/api/sync/config?trip='+trip+'&table=private')).status,400);}finally{h.db.close();}});
 await test('binding or catalog failure is unavailable, never a false inactive configuration',async()=>{const h=harness();try{h.env.TRAVEL_DB.prepare=()=>{throw Error('private database failure');};const response=await h.get('/api/sync/config?trip='+trip);assert.equal(response.status,503);assert.deepEqual(await response.json(),{v:1,ok:false,error:'service_unavailable'});h.env.ASSETS.fetch=async()=>new Response('bad catalog');assert.equal((await h.get('/api/sync/config?trip='+trip)).status,503);}finally{h.db.close();}});
 await test('missing binding or service table fails closed for fresh clients',async()=>{const h=harness();try{delete h.env.TRAVEL_DB;assert.equal((await h.get('/api/sync/config?trip='+trip)).status,503);h.env.TRAVEL_DB=h.db;h.db.sqlite.exec('DROP TABLE app_sync_services');assert.equal((await h.get('/api/sync/config?trip='+trip)).status,503);}finally{h.db.close();}});
 await test('live Sheet quiz and both meal edits work without asset deployment and retain raw history',async()=>{
  const h=harness();try{
   const pin='https://script.google.com/macros/s/synthetic_live_trip_catalog_000000/exec',date='2026-12-07',published=h.public.trips[trip];
   Object.assign(published,{days:[{date,stops:[]}],images:{},schedules:{}});published.sections.arrival={};published.sections.overview.dataFeed={endpoint:pin};
   published.sections.overview.quiz.questions.forEach(q=>{q.prompt=q.question;delete q.question;});
   for(const meal of ['lunch','dinner'])published.sections.route[date]??={};
   for(const meal of ['lunch','dinner'])published.sections.route[date][meal]={meal,groups:[[['Food','食物'],[{id:'old-choice',name:['Old','旧'],source:'https://example.invalid/old'}]]]};
   const publishedBefore=copy(published);let live=copy(published),now=Date.now(),fetches=0;
   const provider=createCatalogProvider({now:()=>now,fetchImpl:async()=>{fetches++;const checkedAt=new Date(now).toISOString();return Response.json({v:1,ok:true,contract:1,trip,checkedAt,changedAt:checkedAt,revision:await catalogDigest(live),data:live});}});
   h.runtime=createRuntime({catalogProvider:provider});for(const scope of ['quiz','votes-lunch','votes-dinner'])await h.register(scope);
   const post=async(path,body)=>(await h.runtime(new Request('https://travel.invalid'+path,{method:'POST',headers:{Origin:'https://travel.invalid'},body:JSON.stringify(body)}),h.env)).json();
   const quizPath='/api/trips/'+trip+'/quiz',initial=await(await h.get(quizPath+'?v=2&trip='+trip)).json();
   const oldBody={v:2,trip,player:'alex',quiz:'mixed',fingerprint:initial.catalog[0].fingerprint,attempt:crypto.randomUUID(),revision:1,answers:Array.from({length:10},(_,i)=>i%4),submitted:10};
   assert.equal((await post(quizPath,oldBody)).rows[0].best,10);
   for(const meal of ['lunch','dinner']){const path='/api/trips/'+trip+'/votes/'+meal,read=await(await h.get(path+'?v=2&trip='+trip+'&meal='+meal)).json();assert.equal((await post(path,{v:2,trip,meal,date,player:'alex',fingerprint:read.catalog[0].fingerprint,choice:['old-choice'],before:0,request:crypto.randomUUID()})).ok,true);}
   const original=copy((await createD1Store(h.db).load('quiz',trip)).state.rows[0]);
   live.sections.overview.quiz.questions[0].answer=1;
   const next={...oldBody,fingerprint:resultFingerprint(live.sections.overview.quiz),attempt:crypto.randomUUID()};
   const changed=await post(quizPath,next);assert.equal(changed.ok,true);assert.equal(changed.rows[0].best,9);assert.equal(fetches,2,'New fingerprint forces one pinned-feed refresh even before TTL');
   assert.equal((await post(quizPath,{...oldBody,attempt:crypto.randomUUID()})).error,'source_changed');
   for(const meal of ['lunch','dinner']){
    live.sections.route[date][meal].groups[0][1][0].id='new-choice';
    const fingerprint=resultFingerprint(meal==='lunch'?['lunch',['new-choice']]:['new-choice']);
    const saved=await post('/api/trips/'+trip+'/votes/'+meal,{v:2,trip,meal,date,player:'alex',fingerprint,choice:['new-choice'],before:0,request:crypto.randomUUID()});assert.equal(saved.ok,true);
    const rows=(await createD1Store(h.db).load('votes-'+meal,trip)).state.rows;assert.equal(rows.length,2);assert.ok(rows.some(row=>row[4].includes('old-choice')));
   }
   const rows=(await createD1Store(h.db).load('quiz',trip)).state.rows;assert.equal(rows.length,2);assert.deepEqual(rows[0],original);assert.deepEqual(h.public.trips[trip],publishedBefore);
   now+=61000;live.sections.overview.participants.push({id:'cam',name:['Cam','Cam']});
   const refreshed=await(await h.get(quizPath+'?v=2&trip='+trip)).json();assert.equal(refreshed.ok,true);assert.equal(refreshed.catalog[0].fingerprint,next.fingerprint);const cam=await post(quizPath,{...next,player:'cam',attempt:crypto.randomUUID()});assert.equal(cam.ok,true);assert.ok(cam.rows.some(row=>row.player==='cam'));
  }finally{h.db.close();}
 });
 await test('epoch reset forces fresh catalogs for GET and POST and rejects old attempts',async()=>{
  const h=harness();try{
   await h.register('quiz');const published=h.public.trips[trip],old=copy(published),fresh=copy(published);fresh.sections.overview.quiz.resultsEpoch=1;
   published.sections.overview.dataFeed={endpoint:'https://script.google.com/macros/s/synthetic_epoch_catalog_000000/exec'};let forced=0;
   h.runtime=createRuntime({catalogProvider:{load:async(_data,{force}={})=>{if(force)forced++;return copy(force?fresh:old);}}});
   const store=createD1Store(h.db),prior=await store.load('quiz',trip);await store.commit('quiz',trip,prior.revision,{v:1,rows:[],resultsEpoch:1});
   const url='/api/trips/'+trip+'/quiz',read=await(await h.get(url+'?v=2&trip='+trip)).json();assert.equal(read.ok,true);assert.equal(forced,1);assert.equal(read.catalog[0].fingerprint,resultFingerprint(fresh.sections.overview.quiz));
   const body={v:2,trip,player:'alex',quiz:'mixed',fingerprint:resultFingerprint(old.sections.overview.quiz),attempt:crypto.randomUUID(),revision:1,answers:Array.from({length:10},(_,i)=>i%4),submitted:10};
   const post=async body=>(await h.runtime(new Request('https://travel.invalid'+url,{method:'POST',headers:{Origin:'https://travel.invalid'},body:JSON.stringify(body)}),h.env)).json();
   assert.equal((await post(body)).error,'source_changed');assert.equal(forced,2);assert.deepEqual((await store.load('quiz',trip)).state,{v:1,rows:[],resultsEpoch:1});
   const saved=await post({...body,fingerprint:read.catalog[0].fingerprint});assert.equal(saved.ok,true);assert.equal(saved.rows[0].best,10);assert.equal(forced,3);assert.equal((await store.load('quiz',trip)).state.resultsEpoch,1);
  }finally{h.db.close();}
 });
 await test('upstream source failure isolates result reads from discovery and expense storage',async()=>{const h=harness();try{h.runtime=createRuntime({catalogProvider:{load:async()=>{throw Error('upstream unavailable');}}});await h.register('quiz');await h.register('expenses');assert.equal((await h.get('/api/sync/config?trip='+trip)).status,200);assert.equal((await h.get('/api/trips/'+trip+'/quiz?v=2&trip='+trip)).status,503);assert.equal((await(await h.get('/api/trips/'+trip+'/expenses?v=1&trip='+trip)).json()).ok,true);}finally{h.db.close();}});
 console.log('D1 runtime: '+checks+' route/catalog/activation/origin checks passed. No cloud writes.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
