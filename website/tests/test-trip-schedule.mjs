// Typed public family scheduling synthetic integration proof only. The callbacks below stand in for trusted
// external authorization/review; no digest in this test is real user approval.
// Default routing is exercised locally; no production writes or activation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createD1Store} from '../worker/d1-store.mjs';
import {handleQuiz,handleVotes} from '../worker/results.mjs';
import {handleExpenses} from '../worker/expenses.mjs';
import createLedger from '../src/shared-expenses.js';
import {createTripScheduleWriter,createTripSourceOwner} from '../worker/trip-source-owner.mjs';
import {handleTripSchedule} from '../worker/trip-schedule.mjs';
import {createRuntime} from '../worker/index.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {createRegistryOwner,registryDigest} from '../worker/registry.mjs';
import {createTripRuntimeBinding,tripRuntimeBindingSchema} from '../worker/trip-runtime-binding.mjs';
const require=createRequire(import.meta.url);
const adapter=require('../scripts/trip-source-schedule.cjs'),sourceTools=require('../scripts/trip-source-store.cjs');
const reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs');
const entity=require('../scripts/entity-sheet-source.cjs'),registry=require('../scripts/registry-trips.cjs'),profiles=require('../scripts/registry-users.cjs');
const booking=require('../scripts/booking-source.cjs'),bookingAuthority=require('../scripts/booking-source-authority.cjs');
const managed=require('../scripts/managed-catalog-source.cjs'),authority=require('../scripts/entity-schedule-authority.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs');
const trip='example',actor=authority.familyActor('example'),evidenceDigest=digest('SYNTHETIC external evidence fixture'),reviewDigest=digest('SYNTHETIC external independent review fixture');
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const overviewRow=rows.find(row=>row[11]==='overview'),overview=JSON.parse(overviewRow[12]);
overview.participants=[{id:'owner',name:['Archived owner','归档主人']}];
overview.places=['Synthetic reading','示例文章'];overview.quiz={id:'example-quiz',title:['Original quiz','原始问答'],resultsEpoch:2,questions:Array.from({length:10},(_,i)=>({id:'quiz-q-'+i,prompt:['Question '+i,'问题'+i],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']],answer:i%4,explanation:['Useful explanation','有用的解释'],source:{section:'overview',path:'/places',label:['Reading','文章']}}))};overviewRow[12]=JSON.stringify(overview);
const bookingRow=rows.find(row=>row[11]==='bookings'),oldBooking=JSON.parse(bookingRow[12]);
oldBooking.hotel.paymentMethod='SYNTHETIC private payment evidence';bookingRow[12]=JSON.stringify(oldBooking);
const timingRulesRow=rows.find(row=>row[11]==='itineraryRules'),timingRules=JSON.parse(timingRulesRow[12]);
const shortMealRule=timingRules.scheduling.stops.find(stop=>stop.id==='stop-0-1');shortMealRule.minimumMinutes=60;shortMealRule.mealException=['SYNTHETIC private meal reason','私密依据'];timingRulesRow[12]=JSON.stringify(timingRules);
const stages=Object.fromEntries(Object.keys(families).filter(name=>name!=='reading').map(name=>[name,families[name].prepare(rows,trip)]));
const prepared=reader.prepare(rows,trip,stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const initial={sourceFormat:base.e.sourceFormat,manifest,tables:prepared.tables,sharedProfiles:{Users:[profiles.headers.Users,['owner','Current owner','现主人','']],'Profile media':[profiles.headers['Profile media']]},linkedFinance:base.e.linkedFinance};
const registryId='synthetic-shared-registry-123456',record=registry.read(base.e.registryTrips,{now})[0];
initial.registryAuthority={v:1,ok:true,mode:'active',revision:1,trip,record,route:{sourceFormat:initial.sourceFormat,workbook:base.e.workbook,registry:registryId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(manifest),finance:{sheet:manifest.finance.sourceTab,cell:manifest.finance.sourceCell}},participants:structuredClone(initial.tables.Participants),sharedProfiles:structuredClone(initial.sharedProfiles)};
const bookingPacket=booking.prepare(initial,{registry:{trip,revision:1,digest:digest('synthetic Registry snapshot')},source:{workbook:base.e.workbook,manifestDigest:digest(manifest),capturedAt:new Date(now).toISOString()},expectedHead:null,provenance:{evidenceDigest,reviewDigest},managed:{current:null},includePublicFlightDetails:true});
initial.bookingAuthority=bookingAuthority.prepare({trip,mode:'active',revision:3,version:'11111111-1111-4111-8111-111111111111',sourceBinding:{workbook:base.e.workbook,manifestDigest:digest(manifest)},bookingDigest:bookingPacket.bookingDigest,publicDigest:bookingPacket.public.projectionDigest,sections:bookingPacket.private.sections,families:bookingPacket.private.families});
initial.bookingWorkbook=base.e.workbook;
const bookingSentinel=initial.bookingAuthority;delete initial.bookingAuthority;delete initial.bookingWorkbook;
const context={workbook:base.e.workbook,registryTrips:base.e.registryTrips,now,actor,allowedActors:[actor],publicFlightDetails:true};
const firstId=rows.find(row=>/^\d{4}-/.test(String(row[0])))[10],root=digest(initial.manifest),original=entity.compile(initial);
const expectedCatalog=h=>h?{revision:h.revision,version:h.version,checksum:h.checksum,runtimeChecksum:h.runtimeChecksum,sourceRevision:h.source.revision,managedRevision:h.managed.revision,mode:h.mode}:null;
const db=createMockD1();
for(const file of ['0003_managed_catalog.sql','0007_registry.sql','0009_catalog_provenance.sql','0010_bookings.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
db.sqlite.exec(sourceTools.schema);db.sqlite.exec(tripRuntimeBindingSchema);
const source=sourceTools.createTripSourceStore(db),catalog=createManagedCatalogStore(db,{validateRuntime:(runtime,meta)=>managed.verifyManagedRuntime(runtime,meta,{includePublicFlightDetails:true})}),binding=createTripRuntimeBinding(db);
// Install a genuine synthetic Registry snapshot with its unchanged owner API.
const projection={trips:[record],users:[{id:'owner',name:'Current owner',nameZh:'现主人',portrait:''}],media:[],routes:[{...initial.registryAuthority.route,trip,quiz:'Enabled',lunch:'Enabled',dinner:'Enabled',reviewState:'Reviewed'}],memberships:[{trip,user:'owner',order:1,participation:'unconfirmed'}]};
const archive={projection:structuredClone(projection)},snapshot={v:1,source:{registryId,digest:await registryDigest(archive)},archive,projection};
const registryOwner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:async()=>true});
await registryOwner.prepare(snapshot,{expectedRevision:null});await registryOwner.transition({from:'prepared',to:'active',expectedRevision:0});
// Production native China has no embedded Registry overlay; derive current
// trusted routing through the native Registry, preserving packet absence.
delete initial.registryAuthority;
// The separate typed-booking head remains a retention sentinel only; it does
// not establish typed-booking reader correctness.
db.sqlite.prepare('INSERT INTO booking_heads VALUES (?,?,?,?,?,?)').run(trip,'active',3,bookingSentinel.version,bookingSentinel.bookingDigest,bookingSentinel.publicDigest);
// Generate real nonempty synthetic result documents through existing service
// validators and D1 chunk storage. Store revision is not a results/reset epoch.
const resultStore=createD1Store(db),resultDate='2099-01-01',questions=Array.from({length:10},(_,i)=>({id:'question-'+i,answer:i%4,question:['Synthetic question '+i,'示例问题'+i],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']]}));
const meal=kind=>({...kind==='lunch'?{meal:'lunch'}:{},groups:[[['Synthetic choices','示例选择'],[{id:'synthetic-option',name:'Synthetic option',source:'https://example.invalid/option'}]]]});
const resultConfig={sections:{overview:{participants:[{id:'owner'}],quiz:{id:'synthetic-quiz',title:['Synthetic quiz','示例问答'],resultsEpoch:2,questions}},route:{[resultDate]:{lunch:meal('lunch'),dinner:meal('dinner')}}}};
const serviceRequest=(name,body)=>new Request('https://synthetic.invalid/api/trips/'+trip+'/'+name,body===undefined?undefined:{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(body)});
await resultStore.commit('quiz',trip,null,{v:1,rows:[],resultsEpoch:2});
const quizContext={trip,config:resultConfig,store:resultStore},quizCatalog=await(await handleQuiz(serviceRequest('quiz?v=2&trip='+trip),quizContext)).json();assert.equal(quizCatalog.ok,true);
const quizSaved=await(await handleQuiz(serviceRequest('quiz',{v:2,trip,player:'owner',quiz:'synthetic-quiz',fingerprint:quizCatalog.catalog[0].fingerprint,attempt:crypto.randomUUID(),revision:1,answers:questions.map(q=>q.answer),submitted:10}),quizContext)).json();assert.equal(quizSaved.ok,true);assert.equal(quizSaved.rows[0].best,10);
for(const kind of ['lunch','dinner']){const context={trip,meal:kind,config:resultConfig,store:resultStore},catalog=await(await handleVotes(serviceRequest('votes/'+kind+'?v=2&trip='+trip+'&meal='+kind),context)).json();assert.equal(catalog.ok,true);const saved=await(await handleVotes(serviceRequest('votes/'+kind,{v:2,trip,meal:kind,date:resultDate,player:'owner',fingerprint:catalog.catalog[0].fingerprint,choice:['synthetic-option'],before:0,request:crypto.randomUUID()}),context)).json();assert.equal(saved.ok,true);assert.deepEqual(saved.votes[0].choice,['synthetic-option']);}
const ledgerApi=createLedger(),people=[{id:'owner',name:['Synthetic owner','示例主人']}],ledger={...ledgerApi.initial(trip,people),resetEpoch:2};ledgerApi.validate(ledger);await resultStore.commit('expenses',trip,null,{ledger,migration:null});
const expenseContext={trip,config:{people,currency:'SGD',currencies:['SGD']},store:resultStore},expenseSaved=await(await handleExpenses(serviceRequest('expenses',{v:1,trip,request:{id:'synthetic-expense-request',revision:0,resetEpoch:2,type:'expense',payload:{id:'synthetic-expense',description:'Synthetic meal',note:'Fixture only',currency:'SGD',total:100,date:resultDate,payers:[{personId:'owner',amount:100}],split:{mode:'equal',basis:'person',entries:[{personId:'owner',value:1}]}}}}),expenseContext)).json();assert.equal(expenseSaved.ok,true);assert.equal(expenseSaved.state.expenses.length,1);
const resultScopes=['quiz','expenses','votes-lunch','votes-dinner'],retainedResults=Object.fromEntries(await Promise.all(resultScopes.map(async scope=>[scope,await resultStore.load(scope,trip)])));
assert.equal(retainedResults.quiz.state.resultsEpoch,2);assert.equal(retainedResults.quiz.state.rows.length,1);assert.equal(retainedResults.quiz.revision,1,'Independent storage revision differs from quiz epoch2');assert.equal(retainedResults.expenses.state.ledger.resetEpoch,2);assert.equal(retainedResults.expenses.state.ledger.expenses.length,1);assert.ok(retainedResults.expenses.state.ledger.audit.length>0);
for(const scope of ['votes-lunch','votes-dinner']){assert.equal(retainedResults[scope].state.rows.length,1);assert.equal(Object.hasOwn(retainedResults[scope].state,'resultsEpoch'),false,'Vote schema has no quiz epoch');}
assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM app_state_chunks').get().n,4,'Every result scope has real nonempty immutable chunks');
const retainedTables=['registry_head','registry_snapshots','registry_archive_chunks','registry_records','registry_record_index','registry_memberships','booking_heads','booking_versions','booking_chunks','booking_guards','app_state_heads','app_state_chunks','app_state_guards'];
const tableSnapshot=names=>Object.fromEntries(names.map(name=>[name,db.sqlite.prepare('SELECT * FROM '+name+' ORDER BY rowid').all().map(row=>({...row}))]));
const retained=tableSnapshot(retainedTables),syntheticProofs=new Set(),authPhases=[];
const owner=createTripSourceOwner(db,{authorizeOwner:async(context)=>context==='SYNTHETIC owner',validateEvidence:async(proof,meta)=>{authPhases.push(meta.phase);assert.ok(Object.isFrozen(meta.request));return syntheticProofs.has(digest(meta.request))&&proof.evidenceDigest===evidenceDigest&&proof.reviewDigest===reviewDigest;}});
async function request(packet,id){const s=await source.load(trip),c=await catalog.load(trip);const result={v:1,trip,operationId:id,expected:{source:s?{revision:s.revision,digest:s.digest}:null,catalog:expectedCatalog(c)},packet,sourceProvenance:{v:1,trip,capturedAt:new Date(now).toISOString(),sourceBinding:{workbook:base.e.workbook,manifestDigest:digest(packet.manifest)},evidenceDigest,reviewDigest},publicProvenance:{feedRevision:digest(packet),checkedAt:new Date(now).toISOString(),changedAt:new Date(now).toISOString()},evidence:{evidenceDigest,reviewDigest,privateReceipt:'SYNTHETIC fixture only'},managed:{},includePublicFlightDetails:true,catalogProvenance:{registryRevision:1}};syntheticProofs.add(digest(result));return result;}
const commit=r=>owner.commit(r,{context:'SYNTHETIC owner'});

let passed=0;
const network=globalThis.fetch;globalThis.fetch=()=>{throw Error('Network forbidden in typed schedule proof');};
try{
 // A genuine existing manual managed value precedes native source intake.
 const publicBase=JSON.parse(JSON.stringify(entity.compile(initial).public.trips[trip]));
 publicBase.sections.overview.quiz.title=['Preserved manual quiz','保留手动问答'];
 const managedSeed=managed.prepareManagedPayload(publicBase,{trip,includePublicFlightDetails:true});
 let seeded=await catalog.commit(trip,null,managedSeed);
 await catalog.setMode(trip,{revision:seeded.revision,sourceRevision:seeded.source.revision,managedRevision:seeded.managed.revision},'active');
 const bootstrap=await request(initial,'synthetic-native-bootstrap');delete bootstrap.catalogProvenance;syntheticProofs.add(digest(bootstrap));await commit(bootstrap);
 const service=createTripScheduleWriter(db,{enabledTrips:[trip],historicalTrips:[trip],allowedIds:[firstId],now:()=>now});
 async function command(kind='skip',attempt=crypto.randomUUID()){
  const s=await source.load(trip);return{v:1,trip,attempt,base:{revision:s.revision,version:s.version,publicDigest:s.payload.digests.public},operation:{id:firstId,kind}};
 }
 async function checkRetained(){
  assert.deepEqual(tableSnapshot(retainedTables),retained);
  for(const scope of resultScopes)assert.deepEqual(await resultStore.load(scope,trip),retainedResults[scope]);
  const c=await catalog.load(trip);assert.deepEqual(c.payload.runtime.sections.overview.quiz.title,publicBase.sections.overview.quiz.title);assert.equal(c.payload.runtime.sections.overview.quiz.resultsEpoch,2);
  const b=await binding.readBindingSnapshot(trip),s=await source.load(trip);assert.equal(b.source.version,s.version);assert.equal(b.catalog.version,c.version);
  return s;
 }
 let saved;
 // Changed typed saves use the prepared managed payload, never a discarded
 // owner projection. Both source preparation and store prepareCommit must still
 // run their real validators for every skip and restore.
 const project=sourceTools.projectPublic,prepare=sourceTools.prepare,createStore=sourceTools.createTripSourceStore;
 let preparations=0,commitPreparations=0;
 sourceTools.projectPublic=()=>assert.fail('Typed scheduling must not invoke unused owner projection');
 sourceTools.prepare=(...args)=>{preparations++;return prepare(...args);};
 sourceTools.createTripSourceStore=(...args)=>{const store=createStore(...args),prepareCommit=store.prepareCommit;return {...store,prepareCommit(...values){commitPreparations++;return prepareCommit(...values);}};};
 try{
 for(const kind of ['skip','restore','skip','restore']){
  const r=await command(kind),n=db.batches.length,a=await service.apply(r);assert.equal(a.ok,true);assert.equal(a.status,'saved');assert.equal(a.replayed,false);assert.equal(db.batches.length,n+1);assert.deepEqual(a.operation,r.operation);
  saved=await checkRetained();assert.deepEqual(a.source,{revision:saved.revision,version:saved.version,publicDigest:saved.payload.digests.public});
  const proof=saved.payload.provenance;assert.equal(proof.schedule.actor,actor);assert.deepEqual(proof.schedule.command,r);assert.equal(Object.hasOwn(proof,'evidenceDigest'),false);assert.equal(Object.hasOwn(proof,'reviewDigest'),false);assert.equal(Object.hasOwn(proof,'ownerIntake'),false);
  const retry=await service.apply(r);assert.equal(retry.replayed,true);assert.equal(db.batches.length,n+1);
  const changed=structuredClone(r);changed.operation.kind=kind==='skip'?'restore':'skip';await assert.rejects(service.apply(changed),/schedule_conflict/);
 }
 assert.equal(preparations,4);assert.equal(commitPreparations,4);
 }finally{sourceTools.projectPublic=project;sourceTools.prepare=prepare;sourceTools.createTripSourceStore=createStore;}
 assert.equal(saved.payload.packet.scheduling.records.length,4);passed++;
 const noop=await command('restore'),n=db.batches.length,unchanged=await service.apply(noop);assert.equal(unchanged.status,'unchanged');assert.equal(db.batches.length,n);await checkRetained();passed++;
 const lost=await command('skip'),before=db.batches.length;db.afterBatch=()=>{db.afterBatch=null;throw Error('Synthetic lost native ACK');};await assert.rejects(service.apply(lost),/schedule_recovery/);const recovered=await service.apply(lost);assert.equal(recovered.replayed,true);assert.equal(db.batches.length,before+1);await checkRetained();passed++;
 const stale=await command('restore');stale.base.publicDigest='0'.repeat(64);await assert.rejects(service.apply(stale),/schedule_conflict/);
 for(const extra of ['packet','actor','inverse','evidence']){const r=await command('restore');r[extra]={};await assert.rejects(service.apply(r),/schedule_invalid/);}
 const unsupported=await command('restore');unsupported.operation.kind='time';await assert.rejects(service.apply(unsupported),/schedule_invalid/);
 const timed=await command('restore');timed.operation.start='09:00';await assert.rejects(service.apply(timed),/schedule_invalid/);
 const unlisted=await command();unlisted.operation.id='unlisted';await assert.rejects(service.apply(unlisted),/schedule_unavailable/);passed++;
 const disabled=createTripScheduleWriter(db,{enabledTrips:[],historicalTrips:[trip],allowedIds:[firstId],now:()=>now});await assert.rejects(disabled.apply(await command()),/schedule_unavailable/);assert.ok((await source.load(trip)).payload.packet.scheduling.actors.includes(actor));passed++;
 const body=await command('restore'),context={trip,db,enabledTrips:[trip],historicalTrips:[trip],allowedIds:[firstId],now:()=>now};
 const http=(value,headers={})=>new Request('https://synthetic.invalid/api/trips/'+trip+'/schedule',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(value)});
 const denied=await handleTripSchedule(http(body,{Origin:'https://cross.invalid'}),context);assert.equal(denied.status,400);
 const huge=await handleTripSchedule(http({...body,huge:'x'.repeat(5000)}),context);assert.equal(huge.status,400);
 const fs=require('node:fs'),exists=fs.existsSync;let probes=0;fs.existsSync=()=>{probes++;throw Error('Filesystem forbidden in Worker');};let response;try{response=await handleTripSchedule(http(body,{Origin:'https://synthetic.invalid'}),context);}finally{fs.existsSync=exists;}assert.equal(probes,0);assert.equal(response.status,200);assert.equal((await response.json()).status,'saved');await checkRetained();passed++;
 // A paused Registry must block even an already committed exact retry ACK.
 const pausedBatches=db.batches.length;db.sqlite.exec("UPDATE registry_head SET mode='paused'");
 try{await assert.rejects(service.apply(body),/schedule_conflict|schedule_unavailable/);}finally{db.sqlite.exec("UPDATE registry_head SET mode='active'");}
 assert.equal(db.batches.length,pausedBatches);passed++;
 // Mutate only this local fixture immediately before the final combined read;
 // no-op must not ACK a route that ceased being active during preparation.
 const finalNoop=await command('restore');let combined=0;db.beforeRead=sql=>{if(sql.includes('FROM trip_runtime_bindings b')&&sql.includes('CROSS JOIN registry_head r')&&++combined===3)db.sqlite.exec("UPDATE registry_head SET mode='paused'");};
 try{await assert.rejects(service.apply(finalNoop),/schedule_conflict/);}finally{db.beforeRead=null;db.sqlite.exec("UPDATE registry_head SET mode='active'");}
 assert.equal(combined,3);assert.equal(db.batches.length,pausedBatches);await checkRetained();passed++;
 // Old attempt cannot claim its source is current after a later accepted save.
 await assert.rejects(service.apply(lost),/schedule_conflict/);passed++;
 const last=await source.load(trip),proof=structuredClone(last.payload.provenance);proof.schedule.command.operation.kind='skip';assert.throws(()=>sourceTools.prepare(last.payload.packet,{trip,provenance:proof,includePublicFlightDetails:true}),/trip_source_invalid/);
 const human=structuredClone(last.payload.provenance);human.evidenceDigest='1'.repeat(64);human.reviewDigest='2'.repeat(64);assert.throws(()=>sourceTools.prepare(last.payload.packet,{trip,provenance:human,includePublicFlightDetails:true}),/trip_source_invalid/);passed++;

 // Exercise the real root dispatch and default module loader, without injecting
 // a schedule handler or filesystem capability. Freeze only the fixture clock.
 const clock=Date.now;Date.now=()=>now;
 try{
  const runtime=createRuntime(),env={TRAVEL_DB:db,TRIP_RUNTIME_D1:JSON.stringify({v:1,trips:{[trip]:'active'}}),TRIP_SCHEDULE_D1:JSON.stringify({v:1,trips:{[trip]:{mode:'active',ids:[firstId]}},historicalTrips:[trip]}),ASSETS:{fetch:()=>assert.fail('Static/Google fallback forbidden')}};
  const routed=await command('skip'),count=db.batches.length;
  const response=await runtime(http(routed,{Origin:'https://synthetic.invalid'}),env);
  assert.equal(response.status,200);const ack=await response.json();assert.equal(ack.status,'saved');assert.equal(ack.attempt,routed.attempt);assert.deepEqual(ack.operation,routed.operation);assert.equal(db.batches.length,count+1);await checkRetained();
  const retry=await runtime(http(routed,{Origin:'https://synthetic.invalid'}),env);assert.equal(retry.status,200);assert.equal((await retry.json()).replayed,true);assert.equal(db.batches.length,count+1);
  assert.equal((await runtime(http(await command('restore')),env)).status,403);assert.equal(db.batches.length,count+1);
 }finally{Date.now=clock;}
 passed++;
 { // Timing transport is explicitly scoped and never activated by legacy policy.
 await service.apply(await command('restore'));
 const timeIds=[firstId,'stop-0-1'],timingPolicy={v:1,trips:{[trip]:{mode:'active',ids:timeIds}},historicalTrips:[trip]};
 const timed=createTripScheduleWriter(db,{enabledTrips:[trip],historicalTrips:[trip],allowedIds:[firstId],timingPolicy,now:()=>now});
 const baseIdentity=async()=>{const s=await source.load(trip);return{revision:s.revision,version:s.version,publicDigest:s.payload.digests.public};};
 const timings={};let started;
 const timeOp={id:firstId,kind:'time',date:'2099-01-01',start:'15:00',minutes:60};
 const timeCommand=async(action,read=false)=>({v:2,trip,...(read?{}:{attempt:crypto.randomUUID()}),base:await baseIdentity(),action});
 const readChoice=await timeCommand({kind:'choices',id:firstId,date:timeOp.date,minutes:60,draftOperations:[]},true);
 let count=db.batches.length;const beforeRead=tableSnapshot(['trip_source_heads','trip_source_versions','managed_catalog_heads','managed_catalog_versions','trip_runtime_bindings']);
 await assert.rejects(service.apply(readChoice),/schedule_unavailable/);
 started=performance.now();const choices=await timed.apply(readChoice);timings.choicesMs=Math.round(performance.now()-started);assert.equal(choices.status,'choices');assert.equal(choices.requestDigest,digest(readChoice));assert.deepEqual(choices.source,readChoice.base);assert.ok(choices.times.includes('15:00'));
 assert.ok(choices.warnings.every(w=>Object.keys(w).sort().join()==='code,date,ids,minutes'));
 assert.equal(Object.hasOwn(choices,'dates'),false);assert.equal(Object.hasOwn(choices,'sourceRevision'),false);
 const previewCommand=await timeCommand({kind:'preview',operations:[timeOp]},true);started=performance.now();const preview=await timed.apply(previewCommand);timings.previewMs=Math.round(performance.now()-started);
 assert.equal(preview.status,'preview');assert.equal(preview.requestDigest,digest(previewCommand));assert.deepEqual(preview.result,[{id:firstId,date:timeOp.date,start:'15:00',minutes:60,skipped:false,unscheduled:false}]);assert.ok(preview.changes.some(c=>c.id===firstId&&c.after.start==='15:00'));
 assert.ok(preview.changes.every(c=>Object.keys(c.before).sort().join()==='arrival,minutes,start'));assert.ok(preview.changes.some(c=>c.kind==='journey'&&Object.values(c.before).every(v=>v===null)));assert.ok(preview.changes.some(c=>c.kind==='journey'&&Object.values(c.after).every(v=>v===null)));
 assert.ok(!JSON.stringify(preview).includes('SYNTHETIC private'));assert.equal(db.batches.length,count);assert.deepEqual(tableSnapshot(Object.keys(beforeRead)),beforeRead);await checkRetained();passed++;
 // Pending operations are privately re-planned before availability is computed.
 started=performance.now();const pending=await timed.apply(await timeCommand({kind:'choices',id:'stop-0-1',date:timeOp.date,minutes:90,draftOperations:[timeOp]},true));timings.draftChoicesMs=Math.round(performance.now()-started);assert.ok(pending.times.includes('12:30'));assert.equal(db.batches.length,count);passed++;
 const shortMeal=await timed.apply(await timeCommand({kind:'preview',operations:[{id:'stop-0-1',kind:'time',date:timeOp.date,start:'12:30',minutes:60}]},true));assert.ok(shortMeal.warnings.some(w=>w.code==='short_lunch'));assert.ok(!JSON.stringify(shortMeal).includes('private meal reason'));assert.ok(!JSON.stringify(shortMeal).includes('私密依据'));assert.equal(db.batches.length,count);passed++;
 for(const invalid of [null,[],2])await assert.rejects(timed.apply(invalid),/schedule_invalid/);
 for(const change of [r=>({...r,attempt:crypto.randomUUID()}),r=>({...r,packet:{}}),r=>({...r,action:{...r.action,inverse:[]}}),r=>({...r,action:{kind:'preview',operations:Array.from({length:17},(_,i)=>({...timeOp,id:'stop-'+i}))}}),r=>({...r,action:{kind:'preview',operations:[timeOp,timeOp]}}),r=>({...r,action:{kind:'preview',operations:[{...timeOp,date:'2099-02-31'}]}})])await assert.rejects(timed.apply(change(previewCommand)),/schedule_invalid/);
 await assert.rejects(timed.apply(await timeCommand({kind:'preview',operations:[{...timeOp,id:'stop-1-0',date:'2099-01-02'}]},true)),/schedule_unavailable/);
 await assert.rejects(timed.apply(await timeCommand({kind:'preview',operations:[{...timeOp,id:'stop-0-1',start:'12:00',minutes:1}]},true)),/schedule_conflict/);
 assert.equal(db.batches.length,count);passed++;
 const applyTime=await timeCommand({kind:'time-batch',operations:[timeOp]});db.afterBatch=()=>{throw Error('Synthetic lost v2 ACK');};try{await assert.rejects(timed.apply(applyTime),/schedule_recovery/);}finally{db.afterBatch=null;}const timeSaved=await timed.apply(applyTime);assert.equal(timeSaved.replayed,true);assert.equal(timeSaved.v,2);assert.equal(timeSaved.transaction,applyTime.attempt);assert.equal(timeSaved.undoOf,'');assert.equal(timeSaved.commandDigest,digest(applyTime));assert.deepEqual(timeSaved.result,preview.result);assert.equal(db.batches.length,count+1);await checkRetained();
 assert.equal((await timed.apply(applyTime)).replayed,true);assert.equal((await service.apply(applyTime)).replayed,true,'Disabled timing still reconciles an exact committed retry');assert.equal(db.batches.length,count+1);
 await assert.rejects(service.apply(await timeCommand({kind:'time-batch',operations:[{...timeOp,start:'15:30'}]})),/schedule_unavailable/);
 await assert.rejects(timed.apply(previewCommand),/schedule_conflict/);passed++;
 const undoPreviewRequest=await timeCommand({kind:'preview-undo',transaction:timeSaved.transaction},true),undoPreview=await timed.apply(undoPreviewRequest);assert.equal(undoPreview.result[0].start,'09:00');assert.equal(db.batches.length,count+1);
 const undoRequest=await timeCommand({kind:'undo',transaction:timeSaved.transaction}),undone=await timed.apply(undoRequest);assert.equal(undone.undoOf,timeSaved.transaction);assert.equal(undone.transaction,undoRequest.attempt);assert.deepEqual(undone.result,undoPreview.result);assert.equal((await service.apply(undoRequest)).replayed,true);assert.equal(db.batches.length,count+2);await checkRetained();
 await assert.rejects(timed.apply(await timeCommand({kind:'preview-undo',transaction:undone.transaction},true)),/schedule_conflict/);await assert.rejects(timed.apply(applyTime),/schedule_conflict/);passed++;
 // Source, catalog and Registry changes during a read cannot return a preview.
 const race=await timeCommand({kind:'preview',operations:[timeOp]},true);let fenceReads=0;db.beforeRead=sql=>{if(sql.includes('FROM trip_runtime_bindings b')&&sql.includes('CROSS JOIN registry_head r')&&++fenceReads===3)db.sqlite.exec("UPDATE registry_head SET mode='paused'");};
 try{await assert.rejects(timed.apply(race),/schedule_conflict/);}finally{db.beforeRead=null;db.sqlite.exec("UPDATE registry_head SET mode='active'");}assert.equal(db.batches.length,count+2);await checkRetained();passed++;
 for(const table of ['trip_source_heads','managed_catalog_heads']){
  const originalRevision=db.sqlite.prepare('SELECT revision FROM '+table+' WHERE trip=?').get(trip).revision;let reads=0;
  db.beforeRead=sql=>{if(sql.includes('FROM trip_runtime_bindings b')&&sql.includes('CROSS JOIN registry_head r')&&++reads===3)db.sqlite.prepare('UPDATE '+table+' SET revision=revision+1 WHERE trip=?').run(trip);};
  try{await assert.rejects(timed.apply(await timeCommand({kind:'preview',operations:[timeOp]},true)),/schedule_conflict/);}finally{db.beforeRead=null;db.sqlite.prepare('UPDATE '+table+' SET revision=? WHERE trip=?').run(originalRevision,trip);}assert.equal(db.batches.length,count+2);await checkRetained();
 }passed++;
 console.log(JSON.stringify({timingTransportSyntheticMs:timings,realSourcePerformance:'unmeasured',activation:false}));
 }
 console.log(JSON.stringify({suite:'trip-schedule',passed,network:false,remoteWrites:false,syntheticSQLite:true}));
}finally{globalThis.fetch=network;db.close();}
