// Real GS orchestrator + authenticated transport + full canonical owner replay.
// All workbook/HTTP operations are synthetic. No real provisioning or secrets.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const {fixture:google}=require('../itinerary-editor/test-new-trip.cjs');
const {fixture:archive}=require('./test-registry-owner-updates.cjs');
const source=require('../scripts/managed-registry-source.cjs'),owner=require('../scripts/registry-owner-updates.cjs');
const {digest}=require('../scripts/itinerary-diff.cjs');
const copy=structuredClone,helper=fs.readFileSync(require.resolve('../itinerary-editor/NewTripAuthority.gs'),'utf8');
function fixture({formatting=true}={}){
 const h=google(formatting),legacyRegistry=h.registryId,original=copy(h.root.sheets.map(s=>({name:s.name,rows:s.rows,formulas:s.formulas}))),state={snapshot:source.prepareRegistrySnapshot(archive()),revision:1,requests:[],posts:0,beforePost:null,afterPost:null,losePost:false,mode:'active'};
 const registry=state.snapshot.source.registryId,binding={administrator:'admin@example.test',registry};
 h.request.spec.participants[0]='alex';h.context.tripCreationBinding_=()=>({...binding});
 h.props.set('TABLE_REGISTRY_AUTHORITY','d1');h.props.set('REGISTRY_OWNER_TOKEN','a'.repeat(64));
 h.context.PropertiesService={getScriptProperties:()=>h.context.editorOwner_()};h.context.Utilities={newBlob:raw=>({getBytes:()=>Array.from(Buffer.from(raw))}),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(algorithm,text)=>Array.from(require('node:crypto').createHash('sha256').update(text).digest())};
 vm.runInContext(require('../scripts/apps-script-bundle.cjs').bundle('new-trip-workbook','NewTripWorkbook',{discover:true}),h.context);
 const open=h.context.SpreadsheetApp.openById;h.context.SpreadsheetApp.openById=id=>{assert.notEqual(id,registry,'D1 must not open the canonical Registry Sheet');assert.notEqual(id,legacyRegistry,'D1 must not read the old Registry Sheet');return open(id);};
 const batch=h.context.Sheets.Spreadsheets.batchUpdate;h.context.Sheets.Spreadsheets.batchUpdate=(value,id)=>{assert.notEqual(id,registry);assert.notEqual(id,legacyRegistry);return batch(value,id);};
 h.context.UrlFetchApp={fetch(url,options){
  const path=new URL(url).pathname;state.requests.push({path,method:options.method,payload:options.payload});assert.equal(options.headers.Authorization,'Bearer '+'a'.repeat(64));
  let value,status=200;
  if(state.mode!=='active'){status=503;value={v:1,ok:false,error:'registry_owner_inactive'};}
  else if(path.endsWith('/new-trip-context')){value={v:1,ok:true,mode:'active',revision:state.revision,registry,trips:state.snapshot.projection.trips,users:state.snapshot.projection.users,media:state.snapshot.projection.media};}
  else{
   assert(path.endsWith('/new-trip-draft'));assert.equal(options.method,'post');state.posts++;const body=JSON.parse(options.payload);state.beforePost?.();
   if(body.expectedRevision!==state.revision){status=409;value={v:1,ok:false,error:'registry_owner_stale'};}
   else{try{const next=owner.appendNewTripDraft(state.snapshot,body.intent,{verifiedAt:'2026-12-08T07:00:00.000Z'});state.snapshot=next.snapshot;if(!next.replayed)state.revision++;value={v:1,ok:true,mode:'active',revision:state.revision,sourceDigest:state.snapshot.source.digest,receipt:next.receipt,replayed:next.replayed};}catch{status=409;value={v:1,ok:false,error:'registry_owner_conflict'};}}
   state.afterPost?.();if(state.losePost){state.losePost=false;throw Error('unknown POST outcome');}
  }
  const raw=JSON.stringify(value);return {getResponseCode:()=>status,getContentText:()=>raw,getAllHeaders:()=>({'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store',Vary:'Authorization','X-Content-Type-Options':'nosniff'})};
 }};
 vm.runInContext(helper,h.context);
 return {...h,server:state,binding,assertPreserved(){assert.deepEqual(h.root.sheets.map(s=>({name:s.name,rows:s.rows,formulas:s.formulas})),original);assert(h.state.batches.every(b=>b.id!==registry&&b.id!==legacyRegistry));assert.equal(source.verifyRegistrySnapshot(state.snapshot),true);}};
}
test('actual D1 creation and exact server receipt replay preserve original capture and never open Registry Sheets',()=>{
 const h=fixture(),before=copy(h.server.snapshot),first=h.context.createTrip(h.request);assert.equal(first.status,'draft');assert.equal(first.formatting,'complete');assert.equal(first.servicesEnabled,false);assert.equal(h.state.creates,1);
 assert.deepEqual(h.server.snapshot.archive.registry,before.archive.registry);assert.deepEqual(h.server.snapshot.archive.participants,before.archive.participants);assert.deepEqual(h.server.snapshot.projection.routes,before.projection.routes);assert.equal(h.server.snapshot.archive.ownerUpdates.entries.length,1);
 const intent=h.server.snapshot.archive.ownerUpdates.entries[0],saved=copy(h.server.snapshot),writes=h.state.batches.length;assert.equal(intent.requestDigest,digest({spec:h.request.spec,newUsers:h.request.newUsers,binding:h.binding}));assert.equal(intent.templateDigest,digest(h.context.newTripRows_(h.context.NewTripWorkbook.prepare(h.request.spec,{Users:[['User ID','Name','姓名','Portrait asset'],...h.server.snapshot.projection.users.map(u=>[u.id,u.name,u.nameZh,u.portrait])],'Profile media':[['Asset ID','URL','Alt','替代文字','Credit','Source URL']]}).sheets)));
 assert.equal(h.context.createTrip(h.request).workbook,first.workbook);assert.equal(h.state.creates,1);assert.equal(h.state.batches.length,writes);assert.deepEqual(h.server.snapshot,saved);assert.equal(h.server.posts,2);h.assertPreserved();
});
test('uncertain owner POST retries immutable intent against the same workbook, including newly added users',()=>{
 const h=fixture();h.server.losePost=true;assert.throws(()=>h.context.createTrip(h.request),/authority_unavailable/);const saved=copy(h.server.snapshot),post=JSON.parse(h.server.requests.find(r=>r.method==='post').payload).intent;assert.equal(h.state.creates,1);assert.equal(h.server.snapshot.projection.users.at(-1).id,'new-person');
 assert.equal(h.context.createTrip(h.request).status,'draft');assert.equal(h.state.creates,1);assert.deepEqual(h.server.snapshot,saved);assert.deepEqual(JSON.parse(h.server.requests.filter(r=>r.method==='post').at(-1).payload).intent,post);h.assertPreserved();
});
test('uncertain workbook creation, lost workbook receipt and failed workbook batches never duplicate',()=>{
 for(const failure of ['createUnknown','failReceiptAfterCreate','failWorkbookBefore','failWorkbookAfter']){const h=fixture();h.state[failure]=true;assert.throws(()=>h.context.createTrip(h.request));h.state[failure]=false;assert.equal(h.state.creates,1);if(['createUnknown','failReceiptAfterCreate'].includes(failure))assert.throws(()=>h.context.createTrip(h.request),/creation_uncertain/);else assert.equal(h.context.createTrip(h.request).status,'draft');assert.equal(h.state.creates,1);h.assertPreserved();}
});
test('legacy completed, pending and STARTED attempts fail specifically and preserve known workbook/receipt',()=>{
 for(const kind of ['draft','registry_pending','created','started']){const h=fixture(),key='TRIP_CREATION_ATTEMPT_'+h.request.attempt,hash=digest({spec:h.request.spec,newUsers:h.request.newUsers,binding:h.binding});
  if(kind==='started')h.props.set('TRIP_CREATION_STARTED_'+h.request.attempt,'true');else{h.props.set(key,JSON.stringify({v:1,attempt:h.request.attempt,digest:hash,slug:h.request.spec.slug,state:kind,workbook:'knownLegacyWorkbook00000001',tabs:[]}));h.props.set('TRIP_CREATION_SLUG_'+h.request.spec.slug,h.request.attempt);}
  const before=copy([...h.props]);assert.throws(()=>h.context.createTrip(h.request),/new_trip_legacy_attempt_unverified/);assert.deepEqual([...h.props],before);assert.equal(h.state.creates,0);assert.equal(h.server.requests.length,0);h.assertPreserved();
 }
});
test('D1 marker is exact, hash-bound and read back before workbook creation',()=>{
 for(const marker of [null,false,0,'',{v:1,attempt:'other-attempt-00001',digest:'a'.repeat(64)},{v:2,attempt:'attempt-synthetic-trip-0001',digest:'a'.repeat(64)},{v:1,attempt:'attempt-synthetic-trip-0001',digest:'a'.repeat(64),extra:true}]){const h=fixture();h.props.set('TRIP_CREATION_D1_ATTEMPT_'+h.request.attempt,JSON.stringify(marker));assert.throws(()=>h.context.createTrip(h.request),/attempt_conflict/);assert.equal(h.state.creates,0);}
 const h=fixture(),api=h.context.editorOwner_(),set=api.setProperty;api.setProperty=(key,value)=>{if(!key.startsWith('TRIP_CREATION_D1_ATTEMPT_'))set(key,value);};h.context.editorOwner_=()=>api;assert.throws(()=>h.context.createTrip(h.request),/attempt_conflict/);assert.equal(h.state.creates,0);h.assertPreserved();
});
test('Registry revision races before POST or final readback fail without resetting the workbook',()=>{
 for(const phase of ['before','after']){const h=fixture();h.server[phase==='before'?'beforePost':'afterPost']=()=>h.server.revision++;assert.throws(()=>h.context.createTrip(h.request),/authority_stale/);assert.equal(h.state.creates,1);h.server.beforePost=h.server.afterPost=null;assert.equal(h.context.createTrip(h.request).status,'draft');assert.equal(h.state.creates,1);h.assertPreserved();}
});
test('auth, paused authority, invalid specs and existing identities fail before provisioning',()=>{
 for(const change of [h=>h.state.identity=h.state.effective='editor@example.test',h=>h.server.mode='paused',h=>h.request.spec.end='2099-04-01',h=>h.request.spec.slug='example',h=>h.request.spec.code='EX',h=>h.request.newUsers[0].id='alex']){const h=fixture();change(h);assert.throws(()=>h.context.createTrip(h.request));assert.equal(h.state.creates,0);assert.equal(h.server.posts,0);h.assertPreserved();}
});
test('known workbook edits and changed exact retry requests are preserved and rejected',()=>{
 const h=fixture(),first=h.context.createTrip(h.request),book=h.state.books.get(first.workbook);book.sheets[0].rows[0][0]='Newer owner content';const before=copy(book.sheets.map(s=>s.rows));assert.throws(()=>h.context.createTrip(h.request),/workbook_changed/);assert.deepEqual(book.sheets.map(s=>s.rows),before);assert.equal(h.state.creates,1);const changed=copy(h.request);changed.spec.name='Other title';assert.throws(()=>h.context.createTrip(changed),/attempt_conflict/);h.assertPreserved();
});
test('binding and effective editor identity are rechecked before POST and final acknowledgement',()=>{
 for(const phase of ['before-post','after-readback','after-format']){const h=fixture(),switchIdentity=()=>{h.binding.administrator='editor@example.test';h.state.identity=h.state.effective='editor@example.test';};
  if(phase==='before-post'){const batch=h.context.Sheets.Spreadsheets.batchUpdate;h.context.Sheets.Spreadsheets.batchUpdate=(value,id)=>{batch(value,id);if(value.requests.some(r=>r.updateCells))switchIdentity();};}
  else if(phase==='after-readback'){const exact=h.context.newTripWorkbookExact_;h.context.newTripWorkbookExact_=(...args)=>{const result=exact(...args);if(h.server.posts)switchIdentity();return result;};}
  else{const format=h.context.newTripFormat_;h.context.newTripFormat_=(...args)=>{const result=format(...args);switchIdentity();return result;};}
  assert.throws(()=>h.context.createTrip(h.request),/binding_changed/);assert.equal(h.state.creates,1);assert.equal(h.server.posts,phase==='before-post'?0:1);h.assertPreserved();
 }
});
test('missing D1 helper or malformed authority mode cannot fall back to the legacy Registry writer',()=>{
 for(const mode of ['d1','invalid']){const h=google();h.props.set('TABLE_REGISTRY_AUTHORITY',mode);assert.throws(()=>h.context.createTrip(h.request),/authority_config/);assert.equal(h.state.opens,0);assert.equal(h.state.creates,0);assert.equal(h.state.batches.length,0);}
});
test('installed transport with known Sheet authority keeps the original legacy path',()=>{
 const h=google();h.props.set('TABLE_REGISTRY_AUTHORITY','sheets');h.context.PropertiesService={getScriptProperties:()=>h.context.editorOwner_()};vm.runInContext(helper,h.context);assert.equal(h.context.createTrip(h.request).status,'draft');assert.equal(h.state.creates,1);assert.equal(h.root.getSheetByName('Trips').rows.length,3);assert.equal(h.props.has('TRIP_CREATION_D1_ATTEMPT_'+h.request.attempt),false);
});
test('new D1 branch remains Apps Script syntax compatible',()=>{require('../scripts/apps-script-syntax.cjs').check(fs.readFileSync(require.resolve('../itinerary-editor/NewTrip.gs'),'utf8'),'NewTrip.gs');});
