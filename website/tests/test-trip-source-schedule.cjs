'use strict';
const assert=require('node:assert/strict');
const adapter=require('../scripts/trip-source-schedule.cjs'),reader=require('../scripts/workbook-normalized-reader.cjs'),compact=require('../scripts/workbook-compact.cjs');
const planner=require('../scripts/entity-structural-schedule.cjs'),authority=require('../scripts/entity-schedule-authority.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs'),{fixture,now}=require('./fixtures/entity-schedule.cjs');
const base=fixture(),rows=require('./test-schedule-flex.cjs').fixture(),families=reader.defaultFamilies();
const stages=Object.fromEntries(Object.keys(reader.readManifest(base.e.manifestTable).families).map(name=>[name,families[name].prepare(rows,'example')]));
const prepared=reader.prepare(rows,'example',stages),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
const packet={sourceFormat:base.e.sourceFormat,manifest,tables:prepared.tables,sharedProfiles:base.e.sharedProfiles,linkedFinance:base.e.linkedFinance};
const actor='a'.repeat(64),context={workbook:base.e.workbook,registryTrips:base.e.registryTrips,now,actor,allowedActors:[actor],publicFlightDetails:true};
const envelope={...base.e,manifestDigest:digest(manifest),manifestTable:reader.manifestTable(manifest),tabs:packet.tables};
const model=planner.describe(envelope,{now,publicFlightDetails:true}),first=model.plan[0];
let count=0,sequence=0,typedPacket;
const request=(p,kind='skip',id=first.id)=>({v:1,trip:'example',attempt:'synthetic-native-skip-'+String(++sequence).padStart(6,'0'),before:digest(p),operation:{id,kind}});
function test(name,run){try{run();count++;}catch(error){error.message=name+': '+error.message;throw error;}}
test('no-op preserves exact packet and creates no history or proposal',()=>{
 const frozen=structuredClone(packet),result=adapter.prepare(packet,request(packet,'restore'),context);
 assert.equal(result.status,'unchanged');assert.equal(result.writesEnabled,false);assert.equal(result.record,null);assert.equal(result.before,result.after);assert.deepEqual(result.packet,packet);assert.deepEqual(packet,frozen);assert.ok(!result.packet.scheduling);
});
test('no-op reuses only owned physical compilation and still checks protected operations',()=>{
 const compile=reader.compile;let calls=0;
 reader.compile=(...args)=>{calls++;return compile(...args);};
 try{
  const frozen=structuredClone(packet),result=adapter.prepare(packet,request(packet,'restore'),{...context,compiled:{rows:[]},model:{plan:[]}});
  assert.equal(result.status,'unchanged');assert.deepEqual(result.packet,frozen);assert.deepEqual(packet,frozen);
  assert.equal(calls,2,'One full native validation plus one independently owned physical load');
  assert.throws(()=>adapter.prepare(packet,request(packet,'restore','stop-0-1'),context),/meal|Meal|read-only|Fixed/);
 }finally{reader.compile=compile;}
});
test('skip and same-slot Revert preserve root and append nonempty journal repeatedly',()=>{
 let current=packet;const root=digest(packet.manifest),records=[];
 for(const kind of ['skip','restore','skip','restore']){
  const frozen=structuredClone(current),result=adapter.prepare(current,request(current,kind),context);
  assert.equal(result.status,'proposed');assert.equal(result.writesEnabled,false);assert.equal(result.record.state,'committed');
  assert.deepEqual(current,frozen);assert.equal(result.packet.scheduling.rootManifest,root);assert.deepEqual(result.packet.scheduling.records.slice(0,-1),records);
  records.push(result.record);assert.deepEqual(result.packet.scheduling.records,records);authority.validate(result.packet.scheduling,result.packet.manifest);
  for(const key of ['Media','Participants'])assert.deepEqual(result.packet.tables[key],packet.tables[key]);
  current=result.packet;
 }
 assert.equal(current.scheduling.records.length,4);
 // The established engine retains revised-plan/held-route evidence after
 // Revert. Same-slot restoration preserves timing/content, not byte identity.
 const restored={...envelope,manifestDigest:digest(current.manifest),manifestTable:reader.manifestTable(current.manifest),tabs:current.tables};
 assert.deepEqual(planner.describe(restored,{now,publicFlightDetails:true}).plan,model.plan);
 const idle=adapter.prepare(current,request(current,'restore'),context);assert.equal(idle.status,'unchanged');assert.deepEqual(idle.packet,current);
});
test('reject all browser-supplied records, inverses, source and targeted times',()=>{
 for(const field of ['source','packet','inverse','records','actor','target'])assert.throws(()=>adapter.prepare(packet,{...request(packet),[field]:{}},context),/fields/);
 for(const field of ['date','start','minutes']){const r=request(packet);r.operation[field]=field==='minutes'?60:'2099-01-01';assert.throws(()=>adapter.prepare(packet,r,context),/fields/);}
 for(const kind of ['time','unschedule','undo'])assert.throws(()=>adapter.prepare(packet,{...request(packet),operation:{id:first.id,kind}},context),/Only skip/);
 let called=false;const r=request(packet);Object.defineProperty(r.operation,'kind',{enumerable:true,get(){called=true;return 'skip';}});assert.throws(()=>adapter.prepare(packet,r,context),/accessors/);assert.equal(called,false);
});
test('caller model hints cannot bypass preparation or alias returned native source',()=>{
 const hints={sourceRevision:'0'.repeat(64),plan:[]},frozen=structuredClone(packet),r=request(packet);
 const value=adapter.prepare(packet,r,{...context,model:hints,beforePlan:hints.plan,afterPlan:hints.plan});
 assert.equal(value.status,'proposed');assert.deepEqual(packet,frozen);
 value.packet.tables.Plan[1][0]='mutated private proposal';assert.deepEqual(packet,frozen);
 assert.throws(()=>adapter.prepare(packet,{...request(packet),before:'0'.repeat(64)},{...context,model:hints}),/source changed/);
});
test('stale packet, wrong identity, unknown target and untrusted actor fail',()=>{
 assert.throws(()=>adapter.prepare(packet,{...request(packet),before:'0'.repeat(64)},context),/source changed/);
 assert.throws(()=>adapter.prepare(packet,{...request(packet),trip:'wrong'},context),/Wrong native/);
 assert.throws(()=>adapter.prepare(packet,request(packet,'skip','missing-stop'),context),/Unknown/);
 assert.throws(()=>adapter.prepare(packet,request(packet),{...context,actor:'b'.repeat(64)}),/capability/);
});
test('protected meal and transport constraints remain enforced even for no-ops',()=>{
 assert.throws(()=>adapter.prepare(packet,request(packet,'skip','stop-0-1'),context));
 assert.throws(()=>adapter.prepare(packet,request(packet,'restore','stop-0-1'),context));
});
test('corrupt retained history and duplicate attempt require reconciliation',()=>{
 const r=request(packet),result=adapter.prepare(packet,r,context),current=result.packet;
 assert.throws(()=>adapter.prepare(current,{...request(current),attempt:r.attempt},context),/already exists/);
 const bad=structuredClone(current);bad.scheduling.records[0].inverse[0].kind='skip';assert.throws(()=>adapter.prepare(bad,request(bad,'restore'),context),/integrity/);
 const pending=structuredClone(current);pending.scheduling.records.push({...pending.scheduling.records[0],id:'synthetic-pending-other-1'});assert.throws(()=>adapter.prepare(pending,request(pending,'restore'),context));
});
test('combined D1 Registry roster and booking projection remain exact across retained history',()=>{
 const profiles=require('../scripts/registry-users.cjs'),registry=require('../scripts/registry-trips.cjs'),memberRows=structuredClone(rows),overviewRow=memberRows.find(row=>row[11]==='overview'),overview=JSON.parse(overviewRow[12]);
 overview.participants=[{id:'owner',name:['Archived owner','原主人']}];overviewRow[12]=JSON.stringify(overview);
 const memberStages=Object.fromEntries(Object.keys(stages).map(name=>[name,families[name].prepare(memberRows,'example')])),memberPrepared=reader.prepare(memberRows,'example',memberStages),memberPacked=compact.pack(memberPrepared.tables);
 const native={...structuredClone(packet),manifest:{...memberPrepared.manifest,physical:memberPacked.physical},tables:memberPrepared.tables};
 native.sharedProfiles={Users:[profiles.headers.Users,['owner','Current owner','新主人','']],'Profile media':[profiles.headers['Profile media']]};
 const record=registry.read(base.e.registryTrips,{now})[0];
 native.registryAuthority={v:1,ok:true,mode:'active',revision:7,trip:'example',record,route:{sourceFormat:native.sourceFormat,workbook:context.workbook,registry:'synthetic-shared-registry-123456',manifestSheet:'Source layout',tablePrefix:'',manifestDigest:digest(native.manifest),finance:{sheet:native.manifest.finance.sourceTab,cell:native.manifest.finance.sourceCell}},participants:structuredClone(native.tables.Participants),sharedProfiles:structuredClone(native.sharedProfiles)};
 const booking=require('../scripts/booking-source.cjs').prepare(native,{registry:{trip:'example',revision:7,digest:digest('synthetic Registry')},source:{workbook:context.workbook,manifestDigest:digest(native.manifest),capturedAt:new Date(now).toISOString()},expectedHead:null,provenance:{evidenceDigest:digest('synthetic booking evidence'),reviewDigest:digest('synthetic booking review')},managed:{current:null},includePublicFlightDetails:true});
 native.bookingAuthority=require('../scripts/booking-source-authority.cjs').prepare({trip:'example',mode:'active',revision:3,version:'11111111-1111-4111-8111-111111111111',sourceBinding:{workbook:context.workbook,manifestDigest:digest(native.manifest)},bookingDigest:booking.bookingDigest,publicDigest:booking.public.projectionDigest,sections:booking.private.sections,families:booking.private.families});
 native.bookingWorkbook=context.workbook;
 typedPacket=native;
 let current=native;
 for(const kind of ['skip','restore','skip','restore']){
  const result=adapter.prepare(current,request(current,kind),context);
  for(const key of ['registryAuthority','bookingAuthority','bookingWorkbook','sharedProfiles','linkedFinance'])assert.deepEqual(result.packet[key],native[key]);
  current=result.packet;
 }
 assert.equal(current.scheduling.records.length,4);assert.equal(current.scheduling.rootManifest,native.registryAuthority.route.manifestDigest);
});
test('immutable explicitly pinned asset capability allows no-op and repeated skip/Revert without filesystem',()=>{
 // Independently specified fixture asset inventory, never derived from a
 // request, packet Media table or a browser-provided path.
 const storedAssetPaths=Object.freeze(['/images/jp3/uji-osaka-banner.webp','/images/jp3/temple-1.webp','/images/jp3/kobe-1.webp','/images/jp3/kobe-2.webp']);
 const options={now,publicFlightDetails:true},legacyChoices=planner.choices(envelope,first.id,first.minutes,options),frozenEnvelope=structuredClone(envelope),frozenPaths=storedAssetPaths.slice();
 const fs=require('node:fs'),exists=fs.existsSync,portable={...context,storedAssetPaths};let touched=0;
 fs.existsSync=()=>{touched++;throw Error('Filesystem asset access forbidden');};
 try{
  for(const [name,family]of Object.entries(families)){
   const prepare=()=>family.prepare(rows,'example',{storedAssetPaths});
   if(name==='quizzes')assert.throws(prepare,/No prepared quiz banks/);
   else if(name==='reading')assert.throws(prepare,/No prepared city\/region\/topic articles/);
   else prepare();
  }
  assert.equal(adapter.prepare(packet,request(packet,'restore'),portable).status,'unchanged');
  const native=structuredClone(typedPacket);delete native.bookingAuthority;delete native.bookingWorkbook;
  let current=native;
  for(const kind of ['skip','restore','skip','restore'])current=adapter.prepare(current,request(current,kind),portable).packet;
  assert.equal(current.scheduling.records.length,4);assert.equal(current.scheduling.rootManifest,digest(native.manifest));
  assert.deepEqual(current.tables.Media,native.tables.Media);assert.deepEqual(current.registryAuthority,native.registryAuthority);
  assert.throws(()=>adapter.prepare(packet,request(packet),{...portable,storedAssetPaths:storedAssetPaths.slice()}),/Immutable stored asset/);
  assert.throws(()=>adapter.prepare(packet,request(packet),{...portable,storedAssetPaths:Object.freeze(storedAssetPaths.filter(path=>!path.endsWith('temple-1.webp')))}),/outside trusted asset/);
  assert.throws(()=>adapter.prepare(typedPacket,request(typedPacket),portable),/Portable booking authority composition requires separate reviewed support/);
  assert.deepEqual(planner.choices(envelope,first.id,first.minutes,{...options,storedAssetPaths}),legacyChoices,'Portable choices retain every available time, warning and whole-source revision');
  assert.throws(()=>planner.choices(envelope,first.id,first.minutes,{...options,storedAssetPaths:storedAssetPaths.slice()}),/Immutable stored asset/);
  assert.throws(()=>planner.choices(envelope,first.id,first.minutes,{...options,storedAssetPaths:Object.freeze(storedAssetPaths.filter(path=>!path.endsWith('temple-1.webp')))}),/outside trusted asset/);
  assert.throws(()=>planner.choices(envelope,first.id,first.minutes,{...options,storedAssetPaths:Object.freeze([...storedAssetPaths,'/images/../secret.webp'])}),/Invalid or duplicate stored asset/);
  assert.deepEqual(envelope,frozenEnvelope);assert.deepEqual(storedAssetPaths,frozenPaths);
  assert.equal(touched,0,'Capability paths never query filesystem');
  assert.throws(()=>adapter.prepare(packet,request(packet),context),/Filesystem asset access forbidden/,'Absent capability retains existing filesystem validation');
  assert.equal(touched,1);
 }finally{fs.existsSync=exists;}
});
test('portable v2 planning skip/Revert preserves slots across reordered references and inactive labels',()=>{
 const planningRows=structuredClone(rows),ruleRow=planningRows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(ruleRow[12]);
 rules.scheduling.v=2;rules.scheduling.mode='planning';rules.scheduling.preparedAt=rules.scheduling.verifiedAt;delete rules.scheduling.verifiedAt;
 rules.scheduling.links.forEach(link=>link.certainty='verified');rules.scheduling.stops.forEach(stop=>stop.availability='unknown');
 // Retain an honestly mapless planning route and an untimed optional backup.
 const routeTemplate=rules.schedulingRoutes[0];delete routeTemplate.journey.legs[0].map;ruleRow[12]=JSON.stringify(rules);
 for(const row of planningRows.filter(row=>String(row[11]).startsWith('route '))){const route=JSON.parse(row[12]);for(const group of route.journey??[])if(group.id===routeTemplate.journey.id)delete group.legs[0].map;row[12]=JSON.stringify(route);}
 const flex=require('../scripts/schedule-flex.cjs').factory('example',true,now),initial=flex.describe(planningRows),backup=initial.plan[0],target=initial.plan.find(stop=>stop.date!==backup.date);
 const inactive=require('../scripts/schedule-transactions.cjs').patch(planningRows,flex.prepare(planningRows,[{id:backup.id,kind:'unschedule'}]).writes);
 const backupRow=inactive.find(row=>row[10]===backup.id);backupRow[6]='Optional backup';backupRow[28]='可选备用';
 const routeRow=inactive.find(row=>row[11]==='route '+backup.date),route=JSON.parse(routeRow[12]);route.stops.find(stop=>stop.sourceId===backup.id).time=['Optional backup','可选备用'];routeRow[12]=JSON.stringify(route);
 const prepared=reader.prepare(inactive,'example',Object.fromEntries(Object.keys(stages).map(name=>[name,families[name].prepare(inactive,'example')]))),packed=compact.pack(prepared.tables),manifest={...prepared.manifest,physical:packed.physical};
 let current={...packet,manifest,tables:prepared.tables};const root=digest(manifest),fs=require('node:fs'),exists=fs.existsSync,portable={...context,storedAssetPaths:Object.freeze(['/images/jp3/uji-osaka-banner.webp','/images/jp3/temple-1.webp','/images/jp3/kobe-1.webp','/images/jp3/kobe-2.webp'])};
 const before=flex.describe(inactive).plan,sort=items=>items.slice().sort((a,b)=>a.id.localeCompare(b.id));let touched=0,changedOrder=false;
 fs.existsSync=()=>{touched++;throw Error('Filesystem asset access forbidden');};
 try{
  for(const kind of ['skip','restore','skip','restore']){
   current=adapter.prepare(current,request(current,kind,target.id),portable).packet;
   const actual=planner.describe({...envelope,manifestDigest:digest(current.manifest),manifestTable:reader.manifestTable(current.manifest),tabs:current.tables},{now,publicFlightDetails:true,storedAssetPaths:portable.storedAssetPaths}).plan;
   assert.deepEqual(sort(actual),sort(before.map(stop=>stop.id===target.id?{...stop,skipped:kind==='skip'}:stop)));
   changedOrder ||= actual.map(stop=>stop.id).join()!==before.map(stop=>stop.id).join();
   assert.equal(current.scheduling.rootManifest,root);
   const compiled=require('../scripts/entity-sheet-source.cjs').compile(current,{storedAssetPaths:portable.storedAssetPaths}),retained=compiled.rows.find(row=>row[10]===backup.id);
   assert.deepEqual([retained[6],retained[28]],['Optional backup','可选备用']);
  }
  assert.equal(changedOrder,true,'The regression exercises actual planning presentation reordering');
  assert.equal(current.scheduling.records.length,4);assert.equal(touched,0);
 }finally{fs.existsSync=exists;}
});
test('within-call public projections equal fresh baseline compilations without caller trust or aliasing',()=>{
 const entity=require('../scripts/entity-sheet-source.cjs'),wire=v=>JSON.parse(JSON.stringify(v)),r=request(packet),frozen=structuredClone(packet);
 const old=adapter.prepare(packet,r,context),result=adapter.prepareWithPublicProjection(packet,r,{...context,beforePublic:{fake:true},afterPublic:{fake:true},compiled:{fake:true}});
 assert.deepEqual(result.proposal,old,'Existing proposal output shape and bytes stay unchanged');
 const before=wire(entity.compile(packet).public.trips.example),after=wire(entity.compile(old.packet).public.trips.example);
 assert.deepEqual(result.beforePublic,before);assert.deepEqual(result.afterPublic,after);
 result.beforePublic.days[0].title='Caller mutation';result.afterPublic.days[0].stops[0].note='Caller mutation';result.proposal.packet.tables.Plan[1][0]='Caller mutation';
 assert.deepEqual(packet,frozen);const fresh=adapter.prepareWithPublicProjection(packet,r,context);assert.deepEqual(fresh.beforePublic,before);assert.deepEqual(fresh.afterPublic,after);assert.deepEqual(fresh.proposal,old);
 const idle=adapter.prepareWithPublicProjection(packet,request(packet,'restore'),context);assert.equal(idle.proposal.status,'unchanged');assert.deepEqual(idle.beforePublic,idle.afterPublic);assert.notEqual(idle.beforePublic,idle.afterPublic);idle.beforePublic.days[0].title='No-op mutation';assert.notEqual(idle.beforePublic.days[0].title,idle.afterPublic.days[0].title);
});
test('typed reconciliation reuses original before/after validations while preserving exact merge payload',()=>{
 const entity=require('../scripts/entity-sheet-source.cjs'),managed=require('../scripts/managed-catalog-source.cjs'),reconcile=require('../scripts/managed-catalog-reconcile.cjs'),wire=v=>JSON.parse(JSON.stringify(v)),r=request(packet);
 const runtime=wire(entity.compile(packet).public.trips.example),head={v:1,trip:'example',mode:'active',revision:3,payload:managed.prepareManagedPayload(runtime,{trip:'example',includePublicFlightDetails:true})};
 const compile=entity.compile;let calls=0;entity.compile=(...args)=>{calls++;return compile(...args);};let result;
 try{result=reconcile.prepareScheduledCatalog(packet,r,context,head);}finally{entity.compile=compile;}
 assert.equal(calls,2,'Both original native compilations retained; reconciliation adds none');
 const after=wire(entity.compile(result.proposal.packet).public.trips.example),review={...reconcile.describeManagedReconciliation(runtime,after,head,{trip:'example'}),evidenceDigest:'e'.repeat(64),reviewDigest:'f'.repeat(64)};
 const baseline=reconcile.reconcileManagedCatalog(runtime,after,head,{trip:'example',review});assert.deepEqual(result.payload,baseline.payload);assert.deepEqual(result.delta,baseline.delta);assert.deepEqual(result.expected,baseline.expected);
 calls=0;entity.compile=(...args)=>{calls++;return compile(...args);};try{const idle=reconcile.prepareScheduledCatalog(packet,request(packet,'restore'),context,head);assert.equal(idle.proposal.status,'unchanged');assert.deepEqual(idle.payload,head.payload);}finally{entity.compile=compile;}assert.equal(calls,1,'No-op keeps its original native validation without duplicate compilation');
 const bad={...r,before:'0'.repeat(64)};assert.throws(()=>reconcile.prepareScheduledCatalog(packet,bad,context,head),/source changed/);
});
const timeRequest=(p,operations=[{id:first.id,kind:'time',date:first.date,start:'15:00',minutes:first.minutes}])=>({v:2,trip:'example',attempt:'synthetic-native-time-'+String(++sequence).padStart(6,'0'),before:digest(p),action:{kind:'time-batch',operations}});
const undoRequest=(p,transaction)=>({...timeRequest(p),action:{kind:'undo',transaction}});
const nativeEnvelope=p=>({...envelope,manifestDigest:digest(p.manifest),manifestTable:reader.manifestTable(p.manifest),tabs:p.tables});
const sorted=items=>items.slice().sort((a,b)=>a.id.localeCompare(b.id));
test('typed same-day time batch returns exact pure public preview and owned planner warnings',()=>{
 const entity=require('../scripts/entity-sheet-source.cjs'),wire=v=>JSON.parse(JSON.stringify(v)),lunch=model.plan.find(stop=>stop.id==='stop-0-1');
 const operations=[{id:first.id,kind:'time',date:first.date,start:'15:00',minutes:60},{id:lunch.id,kind:'time',date:lunch.date,start:'12:30',minutes:90}],r=timeRequest(packet,operations),frozen=structuredClone(packet),frozenRequest=structuredClone(r);
 const result=adapter.prepareWithPublicProjection(packet,r,{...context,model:{plan:[]},inverse:[],warnings:[]}),proposal=result.proposal;
 assert.equal(proposal.v,2);assert.equal(proposal.status,'proposed');assert.equal(proposal.writesEnabled,false);assert.deepEqual(proposal.record.operations,operations);
 const after=planner.describe(nativeEnvelope(proposal.packet),{now,publicFlightDetails:true});
 assert.deepEqual(sorted(after.plan),sorted(model.plan.map(stop=>{const op=operations.find(op=>op.id===stop.id);return op?{...stop,start:op.start,minutes:op.minutes}:stop;})));
 assert.deepEqual(proposal.preview,{evidenceMode:after.evidenceMode,warnings:after.warnings});
 assert.deepEqual(result.beforePublic,wire(entity.compile(packet).public.trips.example));assert.deepEqual(result.afterPublic,wire(entity.compile(proposal.packet).public.trips.example));
 assert.deepEqual(packet,frozen);assert.deepEqual(r,frozenRequest);assert.equal(proposal.packet.scheduling.rootManifest,digest(packet.manifest));
 for(const key of ['Media','Participants'])assert.deepEqual(proposal.packet.tables[key],packet.tables[key]);
 proposal.preview.warnings.push({caller:true});result.afterPublic.days[0].title='Caller mutation';assert.deepEqual(packet,frozen);assert.deepEqual(r,frozenRequest);
});
test('typed time Undo uses only retained server history and roundtrips active slots',()=>{
 const forward=adapter.prepare(packet,timeRequest(packet),context),r=undoRequest(forward.packet,forward.record.id),frozen=structuredClone(forward.packet),undo=adapter.prepare(forward.packet,r,{...context,inverse:[{id:first.id,kind:'time',date:first.date,start:'01:00',minutes:1}]});
 assert.equal(undo.v,2);assert.equal(undo.record.undoOf,forward.record.id);assert.deepEqual(undo.record.operations,forward.record.inverse);
 assert.deepEqual(undo.record.inverse,forward.record.operations);assert.deepEqual(sorted(planner.describe(nativeEnvelope(undo.packet),{now,publicFlightDetails:true}).plan),sorted(model.plan));
 assert.deepEqual(undo.packet.scheduling.records.slice(0,-1),forward.packet.scheduling.records);assert.deepEqual(forward.packet,frozen);authority.validate(undo.packet.scheduling,undo.packet.manifest);
 assert.throws(()=>adapter.prepare(undo.packet,undoRequest(undo.packet,forward.record.id),context),/already undone/);
 assert.throws(()=>adapter.prepare(undo.packet,undoRequest(undo.packet,undo.record.id),context),/time-batch Undo unavailable/);
 const skipped=adapter.prepare(packet,request(packet),context);assert.throws(()=>adapter.prepare(skipped.packet,undoRequest(skipped.packet,skipped.record.id),context),/time-batch Undo supported/);
});
test('typed commands reject unknown versions, client inverses and malformed time batches before planning',()=>{
 const valid=timeRequest(packet),operation=valid.action.operations[0];
 for(const mutate of [
  r=>({...r,v:3}),r=>({...r,operation:{id:first.id,kind:'skip'}}),r=>({...r,inverse:[]}),r=>({...r,packet}),r=>({...r,action:{...r.action,inverse:[]}}),
  r=>({...r,action:{kind:'apply',operations:[operation]}}),r=>({...r,action:{kind:'time-batch',operations:[]}}),r=>({...r,action:{kind:'time-batch',operations:[operation,operation]}}),
  r=>({...r,action:{kind:'time-batch',operations:[{...operation,kind:'restore'}]}}),r=>({...r,action:{kind:'time-batch',operations:[{...operation,date:'2099-02-30'}]}}),
  r=>({...r,action:{kind:'time-batch',operations:[{...operation,start:'24:00'}]}}),r=>({...r,action:{kind:'time-batch',operations:[{...operation,minutes:1.5}]}}),
  r=>({...r,action:{kind:'time-batch',operations:[{...operation,source:{}}]}}),r=>({...r,action:{kind:'undo',transaction:'missing',inverse:[]}})
 ])assert.throws(()=>adapter.prepare(packet,mutate(valid),context));
 let touched=false;const getter=timeRequest(packet);Object.defineProperty(getter.action.operations[0],'start',{enumerable:true,get(){touched=true;return '15:00';}});assert.throws(()=>adapter.prepare(packet,getter,context),/accessors/);assert.equal(touched,false);
 const list=timeRequest(packet);Object.defineProperty(list.action.operations,'0',{enumerable:true,get(){touched=true;return operation;}});assert.throws(()=>adapter.prepare(packet,list,context),/accessors/);assert.equal(touched,false);
 assert.throws(()=>adapter.prepare(packet,{...valid,before:'0'.repeat(64)},context),/source changed/);
 assert.throws(()=>adapter.prepare(packet,valid,{...context,actor:'b'.repeat(64)}),/capability/);
});
test('typed same-day scope retains meal, fixed, date, active-slot and timing constraints',()=>{
 const operation=timeRequest(packet).action.operations[0],other=model.plan.find(stop=>stop.date!==first.date);
 assert.throws(()=>adapter.prepare(packet,timeRequest(packet,[operation,{id:other.id,kind:'time',date:other.date,start:'15:00',minutes:60}]),context),/one retained day/);
 assert.throws(()=>adapter.prepare(packet,timeRequest(packet,[{...operation,date:other.date}]),context),/retained dates/);
 assert.throws(()=>adapter.prepare(packet,timeRequest(packet,[{...operation,id:'stop-0-1',date:other.date}]),context),/retained dates/);
 assert.throws(()=>adapter.prepare(packet,timeRequest(packet,[{...operation,start:'12:15'}]),context),/overlap|Travel|travel|conflict/);
 assert.throws(()=>adapter.prepare(packet,timeRequest(packet,[{...operation,id:'stop-0-1',start:'12:00',minutes:1}]),context),/minimum|Minimum|short/);
 const skipped=adapter.prepare(packet,request(packet),context);assert.throws(()=>adapter.prepare(skipped.packet,timeRequest(skipped.packet),context),/active editable timed/);
 const fixedRows=structuredClone(rows),config=fixedRows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);rules.scheduling.stops.find(stop=>stop.id===first.id).kind='fixed';config[12]=JSON.stringify(rules);
 const prepared=reader.prepare(fixedRows,'example',Object.fromEntries(Object.keys(stages).map(name=>[name,families[name].prepare(fixedRows,'example')]))),packed=compact.pack(prepared.tables),fixed={...packet,manifest:{...prepared.manifest,physical:packed.physical},tables:prepared.tables};
 assert.throws(()=>adapter.prepare(fixed,timeRequest(fixed),context),/active editable timed/);
});
test('typed guarded Undo preserves unrelated newer dependencies and rejects changed affected tables',()=>{
 const forward=adapter.prepare(packet,timeRequest(packet),context),second=adapter.prepare(forward.packet,timeRequest(forward.packet,[{id:first.id,kind:'time',date:first.date,start:'15:30',minutes:60}]),context);
 assert.throws(()=>adapter.prepare(second.packet,undoRequest(second.packet,forward.record.id),context),/affected table/);
 const unrelated=structuredClone(forward.packet);unrelated.sharedProfiles.Users.push(['synthetic-other','Other owner','另一人','']);
 const undo=adapter.prepare(unrelated,undoRequest(unrelated,forward.record.id),context);assert.deepEqual(undo.packet.sharedProfiles,unrelated.sharedProfiles);
 const corrupt=structuredClone(forward.packet);corrupt.scheduling.records[0].inverse[0].start='01:00';assert.throws(()=>adapter.prepare(corrupt,undoRequest(corrupt,forward.record.id),context),/integrity/);
 const constrained=structuredClone(forward.packet),fields=constrained.tables['Schedule fields'],path=fields[0].indexOf('Field path'),value=fields[0].indexOf('Value'),window=fields.find(row=>row[path]==='/scheduling/stops/0/windows/0/start');
 assert.ok(window);window[value]='10:00';assert.throws(()=>adapter.prepare(constrained,undoRequest(constrained,forward.record.id),context),/outside verified availability/,'Undo revalidates current source constraints rather than trusting an old inverse');
 assert.throws(()=>adapter.prepare(packet,undoRequest(packet,'synthetic-unknown-transaction'),context),/Undo unavailable/);
});
test('typed preview retains planning uncertainty without claiming verified availability',()=>{
 const planningRows=structuredClone(rows),config=planningRows.find(row=>row[11]==='itineraryRules'),rules=JSON.parse(config[12]);
 rules.scheduling.v=2;rules.scheduling.mode='planning';rules.scheduling.preparedAt=rules.scheduling.verifiedAt;delete rules.scheduling.verifiedAt;
 rules.scheduling.stops.forEach(stop=>stop.availability='unknown');rules.scheduling.links.forEach(link=>link.certainty='verified');config[12]=JSON.stringify(rules);
 const prepared=reader.prepare(planningRows,'example',Object.fromEntries(Object.keys(stages).map(name=>[name,families[name].prepare(planningRows,'example')]))),packed=compact.pack(prepared.tables),planning={...packet,manifest:{...prepared.manifest,physical:packed.physical},tables:prepared.tables};
 const result=adapter.prepareWithPublicProjection(planning,timeRequest(planning),context),actual=planner.describe(nativeEnvelope(result.proposal.packet),{now,publicFlightDetails:true});
 assert.equal(result.proposal.preview.evidenceMode,'planning');assert.ok(actual.warnings.length>0);assert.deepEqual(result.proposal.preview.warnings,actual.warnings);
 const compiled=require('../scripts/entity-sheet-source.cjs').compile(result.proposal.packet);assert.equal(compiled.source.sections.itineraryRules.scheduling.stops[0].availability,'unknown');
});
test('typed candidate cannot smuggle a changed slot or unrelated full-source content through its preview',()=>{
 const tx=require('../scripts/entity-structural-transactions.cjs'),prepare=tx.prepare;
 try{
  tx.prepare=(...args)=>{const result=prepare(...args);result.candidate.tabs.Plan[1][result.candidate.tabs.Plan[0].indexOf('Note')]='Unrequested source prose';return result;};
  assert.throws(()=>adapter.prepare(packet,timeRequest(packet),context),/differs from/);
  tx.prepare=(...args)=>{const result=prepare(...args);result.candidate.tabs.Media[1][2]='Changed image alternative';return result;};
  assert.throws(()=>adapter.prepare(packet,timeRequest(packet),context),/differs from|media|image|Image/);
  tx.prepare=(...args)=>{const result=prepare(...args);result.afterPlan=structuredClone(result.afterPlan);result.afterPlan.find(stop=>stop.id!=='stop-0-0').start='01:00';return result;};
  assert.throws(()=>adapter.prepare(packet,timeRequest(packet),context),/another retained slot/);
 }finally{tx.prepare=prepare;}
});
test('typed native time and Undo retain Registry booking authority and managed content boundaries',()=>{
 const native=typedPacket,entity=require('../scripts/entity-sheet-source.cjs'),before=entity.compile(native),forward=adapter.prepare(native,timeRequest(native),context),undo=adapter.prepare(forward.packet,undoRequest(forward.packet,forward.record.id),context),after=entity.compile(undo.packet);
 for(const proposal of [forward,undo]){
  for(const key of ['registryAuthority','bookingAuthority','bookingWorkbook','sharedProfiles','linkedFinance'])assert.deepEqual(proposal.packet[key],native[key]);
  assert.deepEqual(proposal.packet.tables.Media,native.tables.Media);assert.deepEqual(proposal.packet.tables.Participants,native.tables.Participants);
 }
 for(const key of ['bookings','finances','stays','bookingChecklist','quiz'])assert.deepEqual(after.source.sections[key],before.source.sections[key]);
 const portable={...context,storedAssetPaths:Object.freeze(['/images/jp3/uji-osaka-banner.webp','/images/jp3/temple-1.webp','/images/jp3/kobe-1.webp','/images/jp3/kobe-2.webp'])};
 assert.throws(()=>adapter.prepare(native,timeRequest(native),portable),/Portable booking authority composition requires separate reviewed support/);
});
test('owned timing descriptions retain exact baseline bytes with seven physical compilations',()=>{
 // Frozen585cca5 golden hashes include packet, journal/proof and both complete
 // public projections. They are independent old-implementation outputs.
 const sha=value=>require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex'),entity=require('../scripts/entity-sheet-source.cjs');
 const compile=reader.compile,nativeCompile=entity.compile,verify=planner.verify,describe=planner.describe;
 const measured=(p,r)=>{const counts={physical:0,native:0,canonical:0,descriptions:0};reader.compile=(...args)=>{counts.physical++;return compile(...args);};entity.compile=(...args)=>{counts.native++;return nativeCompile(...args);};planner.verify=(...args)=>{counts.canonical++;return verify(...args);};planner.describe=(...args)=>{counts.descriptions++;return describe(...args);};try{return{result:adapter.prepareWithPublicProjection(p,r,{...context,compiled:{rows:[]},model:{plan:[]},beforePlan:[]}),counts};}finally{reader.compile=compile;entity.compile=nativeCompile;planner.verify=verify;planner.describe=describe;}};
 const timing={v:2,trip:'example',attempt:'synthetic-owned-time-parity-0001',before:digest(packet),action:{kind:'time-batch',operations:[{id:first.id,kind:'time',date:first.date,start:'15:00',minutes:60}]}},time=measured(packet,timing);
 assert.equal(sha(time.result),'c08570d456d09c5d121e5a14b527e7dd63894a8a349c1df6f7b467f049f2d4de');assert.deepEqual(time.counts,{physical:7,native:2,canonical:1,descriptions:0});
 const undo=measured(time.result.proposal.packet,{v:2,trip:'example',attempt:'synthetic-owned-undo-parity-0001',before:digest(time.result.proposal.packet),action:{kind:'undo',transaction:timing.attempt}});
 assert.equal(sha(undo.result),'ae305235b8b515e9456cbaa499c6a79a8e3ef005fc2fbeb380d3fb68cc184223');assert.deepEqual(undo.counts,time.counts);
 const legacy=measured(packet,{v:1,trip:'example',attempt:'synthetic-owned-skip-parity-0001',before:digest(packet),operation:{id:first.id,kind:'skip'}});assert.equal(sha(legacy.result),'81c438b700ad59dd1ad8df8ad28a19d689b6719b34dd8959309cbca3d6925b73');assert.deepEqual(legacy.counts,{physical:5,native:2,canonical:0,descriptions:0});
});
test('owned reuse keeps projected authority fallback and rejects source context mismatches',()=>{
 const describe=planner.describe;let calls=0;planner.describe=(...args)=>{calls++;return describe(...args);};try{adapter.prepareWithPublicProjection(typedPacket,{...timeRequest(typedPacket),attempt:'synthetic-projected-fallback-0001'},context);}finally{planner.describe=describe;}assert.equal(calls,2,'Effective projections retain both independent physical descriptions');
 for(const mutate of [p=>{p.registryAuthority.route.workbook='synthetic-wrong-workbook-123456';},p=>{p.bookingAuthority.publicDigest='0'.repeat(64);},p=>{p.registryAuthority.sharedProfiles.Users[1][1]='Altered owner';}]){const bad=structuredClone(typedPacket);mutate(bad);assert.throws(()=>adapter.prepare(bad,timeRequest(bad),context));}
 assert.throws(()=>adapter.prepare(packet,timeRequest(packet),{...context,workbook:'synthetic-wrong-workbook-123456'}),/Registry workbook mapping/,'The retained planner still validates Registry/source routing before proposing');
});
console.log(`${count} native packet scheduling proof journeys passed (no writer/activation).`);
