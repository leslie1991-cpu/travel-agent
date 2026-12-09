import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRegistryStore,createRegistryOwner,registryDigest} from '../worker/registry.mjs';
const copy=value=>JSON.parse(JSON.stringify(value));
const context={ownerToken:'synthetic-owner-context'},sourceId='synthetic_registry_1234567890';
const clock=()=>Date.parse('2027-01-01T15:59:59Z');
function trip(key='sample',patch={}){return {code:key.toUpperCase(),name:key+' trip',nameZh:'测试 '+key,start:'2026-12-25',end:'2027-01-01',spreadsheet:'synthetic_book_'+key,filename:'',key,flag:'',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked',...patch};}
function route(key='sample'){return {trip:key,sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book_'+key,registry:sourceId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:{sheet:'Website Data',cell:'M17',provider:'prism'},quiz:'Enabled',dinner:'Enabled',lunch:'Disabled',reviewState:'Reviewed'};}
async function seal(snapshot){snapshot.archive.runtimeProjection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);return snapshot;}
async function input(){
 const projection={
  trips:[trip(),trip('past',{recordType:'archive',spreadsheet:'',timezone:'',start:'',end:'',filename:'past-plan.json',month:'2024-03',websiteState:'Planner only',status:'Past'}),trip('future',{recordType:'draft',start:'',end:'',status:'Unknown'})],
  users:[{id:'alex',name:'Alex',nameZh:'甲',portrait:'alex-photo'},{id:'bea',name:'Bea',nameZh:'乙',portrait:''},{id:'former',name:'Former traveller',nameZh:'旧成员',portrait:''}],
  media:[{id:'alex-photo',url:'https://images.test/alex.jpg',alt:'Alex',altZh:'甲',credit:'Synthetic image',sourceUrl:'https://images.test/credit'}],
  routes:[route()],
  // Original table order is preserved in owner archives. Runtime roster order
  // follows the recorded explicit Order, independently of statuses or dates.
  memberships:[{trip:'future',user:'alex',order:7,participation:'planned'},{trip:'sample',user:'bea',order:5,participation:'unconfirmed'},{trip:'past',user:'former',order:3,participation:'unconfirmed'},{trip:'sample',user:'alex',order:2,participation:'attended'}]
 };
 return seal({v:1,source:{registryId:sourceId,digest:'0'.repeat(64)},archive:{registry:{Trips:{formula:[['name','=SOURCE!A1','']],values:[['name','calculated','']]},'Website Schema':{unknown:{preserve:true}}},compactTrip:{Trip:{Participants:[['User ID','Order','Participation'],['bea',5,'unconfirmed'],['alex',2,'attended']]},'Source layout':[['pin','raw-formula']]},privateMetadata:{editorEmail:'synthetic-owner@example.test',permission:'NOT A PROFILE ROLE',retainedUnknown:[null,0,false,'']}},projection});
}
async function fixture(){
 const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0007_registry.sql',import.meta.url),'utf8'));
 const h={db,store:createRegistryStore(db,{now:clock}),calls:[],validation:[],snapshot:await input()};
 h.authorize=async(ctx,operation)=>{h.calls.push(operation);return ctx?.ownerToken===context.ownerToken;};
 h.validate=async(snapshot,operation)=>{h.validation.push(operation);assert.equal(Object.isFrozen(snapshot),true);assert.equal(Object.isFrozen(snapshot.projection.trips[0]),true);return await registryDigest(snapshot.archive.runtimeProjection)===await registryDigest(snapshot.projection)&&snapshot.source.digest===await registryDigest(snapshot.archive);};
 h.owner=createRegistryOwner(db,{authorizeOwner:(...args)=>h.authorize(...args),validateSnapshot:(...args)=>h.validate(...args),now:clock});
 h.prepare=async(snapshot=h.snapshot,expectedRevision=null)=>h.owner.prepare(snapshot,{expectedRevision,context});
 h.activate=async()=>{const s=await h.store.status();return h.owner.transition({expectedRevision:s.revision,from:s.mode,to:'active',context});};
 h.ready=async()=>{await h.prepare();await h.activate();};return h;
}
function journey(name,run){test(name,async()=>{const h=await fixture();try{await run(h);}finally{h.db.close();}});}

journey('schema is additive/inactive and runtime reads never auto-seed or fall back',async h=>{
 assert.equal(await h.store.status(),null);for(const read of [()=>h.store.discovery(),()=>h.store.trip('sample'),()=>h.store.roster('sample'),()=>h.store.user('alex')])await assert.rejects(read,/registry_not_active/);
 assert.equal(h.db.batches.length,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_head').get().n,0);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM app_state_heads').get().n,0);
 assert.deepEqual(await h.prepare(),{mode:'prepared',revision:0,snapshotRevision:0,previousRevision:null});await assert.rejects(h.store.discovery(),/registry_not_active/);
 assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_guards').get().n,0);
});
journey('mandatory separate owner authorization and full validator protect every mutation/archive read',async h=>{
 assert.throws(()=>createRegistryOwner(h.db),/registry_owner_required/);assert.throws(()=>createRegistryOwner(h.db,{authorizeOwner:async()=>true}),/registry_owner_required/);
 for(const ctx of [undefined,{selectedProfile:'alex'},{authorized:true,profile:'alex'},{ownerToken:'wrong'}])await assert.rejects(h.owner.prepare(h.snapshot,{expectedRevision:null,context:ctx}),/registry_owner_required/);
 h.validate=async()=>false;await assert.rejects(h.prepare(),/registry_validation_required/);assert.equal(h.db.batches.length,0);
 h.validate=async()=>undefined;await assert.rejects(h.prepare(),/registry_validation_required/);assert.equal(h.db.batches.length,0);
 h.validate=async()=>true;await h.prepare();await assert.rejects(h.owner.readArchiveSnapshot({revision:0,context:{selectedProfile:'alex'}}),/registry_owner_required/);
 h.authorize=async()=>false;await assert.rejects(h.owner.transition({expectedRevision:0,from:'prepared',to:'active',context}),/registry_owner_required/);assert.equal((await h.store.status()).mode,'prepared');
});
journey('lossless private snapshot preserves raw formulas, blank cells, unknown metadata and input ordering',async h=>{
 const before=copy(h.snapshot);await h.prepare();const loaded=await h.owner.readArchiveSnapshot({revision:0,context});assert.deepEqual(loaded.snapshot,before);assert.deepEqual(h.snapshot,before);
 assert.equal(loaded.snapshot.archive.registry.Trips.formula[0][1],'=SOURCE!A1');assert.deepEqual(loaded.snapshot.archive.privateMetadata.retainedUnknown,[null,0,false,'']);
 assert.deepEqual(loaded.snapshot.projection.memberships,before.projection.memberships);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_snapshots').get().n,1);
});
journey('private UTF-8 archive chunks round-trip exact data without runtime archive/history reads',async h=>{
 h.snapshot.archive.registry.largeUnknown='界🧭'.repeat(18000);await seal(h.snapshot);await h.ready();assert.ok(h.db.sqlite.prepare('SELECT archive_chunks n FROM registry_snapshots').get().n>1);
 assert.deepEqual((await h.owner.readArchiveSnapshot({revision:0,context})).snapshot,h.snapshot);h.db.queries.length=0;
 await h.store.discovery();await h.store.trip('sample');await h.store.user('alex');await h.store.roster('sample');await h.store.memberships('alex');
 assert.equal(h.db.queries.some(q=>/registry_archive_chunks|ORDER BY kind|SELECT \* FROM registry_snapshots/.test(q.sql)),false);
 assert.ok(h.db.queries.filter(q=>/registry_memberships/.test(q.sql)).every(q=>q.sql.includes('snapshot_revision=?')&&/AND (trip|user)=\?/.test(q.sql)));
});
journey('active discovery excludes drafts while preserving archive identity and public fields without pins',async h=>{
 await h.ready();const before=h.db.batches.length,found=await h.store.discovery();assert.equal(found.revision,1);assert.deepEqual(found.trips.map(t=>t.key),['sample','past']);assert.equal(found.trips[0].status,'Current');assert.equal(found.trips[1].status,'Past');
 assert.equal(found.trips[1].filename,'past-plan.json');const raw=JSON.stringify(found);for(const text of ['synthetic_book','Source layout','manifestDigest','editorEmail','ownerToken','privateMetadata','registryId'])assert.equal(raw.includes(text),false);
 assert.equal((await h.store.trip('future')).trip.recordType,'draft');assert.equal((await h.store.trip('past')).trip.start,'');assert.equal(h.db.batches.length,before);
});
journey('status uses trip-local date boundaries and never infers attendance',async h=>{
 await h.ready();const late=createRegistryStore(h.db,{now:()=>Date.parse('2027-01-01T16:00:00Z')});assert.equal((await h.store.trip('sample')).trip.status,'Current');assert.equal((await late.trip('sample')).trip.status,'Past');
 assert.equal((await late.roster('past')).members[0].participation,'unconfirmed');assert.deepEqual((await late.roster('sample')).members.map(m=>m.participation),['attended','unconfirmed']);
 assert.equal((await late.trip('future')).trip.status,'Unknown');
});
journey('rosters preserve stable identities, sparse order and recorded participation namespaces',async h=>{
 await h.ready();assert.deepEqual((await h.store.roster('sample')).members,[{trip:'sample',user:'alex',order:2,participation:'attended'},{trip:'sample',user:'bea',order:5,participation:'unconfirmed'}]);
 assert.deepEqual((await h.store.memberships('alex')).members.map(x=>[x.trip,x.order,x.participation]),[['future',7,'planned'],['sample',2,'attended']]);
 assert.equal((await h.store.user('former')).user.id,'former');assert.equal((await h.store.media('alex-photo')).media.altZh,'甲');assert.equal((await h.store.user('alex')).user.portrait,'alex-photo');
 for(const [method,field]of [['trip','trip'],['user','user'],['media','media'],['roster','members'],['memberships','members']])assert.equal((await h.store[method]('missing'))[field],null);
});
journey('route pins and review/enable switches remain independent from profiles and memberships',async h=>{
 await h.ready();assert.deepEqual((await h.store.route('sample')).route,h.snapshot.projection.routes[0]);await assert.rejects(h.store.route('sample','lunch'),/registry_service_disabled/);assert.equal((await h.store.route('past')).route,null);
 for(const state of ['Prepared','Paused']){const s=copy(h.snapshot);s.projection.routes[0].reviewState=state;await seal(s);const current=await h.store.status();await h.owner.commit(s,{expectedRevision:current.revision,context});await assert.rejects(h.store.route('sample'),/registry_route_not_reviewed/);}
 assert.equal((await h.store.roster('sample')).members.length,2);await assert.rejects(h.store.route('sample','owner'),/registry_invalid/);
});
journey('prepared/active/paused owner CAS transitions never permit active-to-prepared or bypass validation',async h=>{
 await h.prepare();h.validate=async()=>false;await assert.rejects(h.activate(),/registry_validation_required/);assert.equal((await h.store.status()).mode,'prepared');h.validate=async()=>true;await h.activate();
 await assert.rejects(h.owner.transition({expectedRevision:1,from:'active',to:'prepared',context}),/registry_invalid/);await assert.rejects(h.owner.transition({expectedRevision:0,from:'active',to:'paused',context}),/registry_stale/);
 await h.owner.transition({expectedRevision:1,from:'active',to:'paused',context});for(const read of [()=>h.store.discovery(),()=>h.store.roster('sample'),()=>h.store.route('sample')])await assert.rejects(read,/registry_paused/);
 h.validate=async()=>false;await assert.rejects(h.owner.transition({expectedRevision:2,from:'paused',to:'active',context}),/registry_validation_required/);h.validate=async()=>true;await h.activate();assert.equal((await h.store.status()).revision,3);
});
journey('historical prepare is rejected after activation; explicit reviewed owner commits preserve mode',async h=>{
 await h.ready();const changed=copy(h.snapshot);changed.projection.users[0].name='Updated Alex';changed.projection.routes[0].manifestDigest='b'.repeat(64);await seal(changed);
 await assert.rejects(h.owner.prepare(changed,{expectedRevision:1,context}),/registry_late_import/);assert.equal((await h.store.user('alex')).user.name,'Alex');
 const saved=await h.owner.commit(changed,{expectedRevision:1,context});assert.deepEqual(saved,{mode:'active',revision:2,snapshotRevision:2,previousRevision:0});assert.equal((await h.store.user('alex')).user.name,'Updated Alex');assert.equal((await h.store.route('sample')).route.manifestDigest,'b'.repeat(64));
 await assert.rejects(h.owner.commit(h.snapshot,{expectedRevision:1,context}),/registry_stale/);await assert.rejects(h.owner.commit(h.snapshot,{expectedRevision:null,context}),/registry_invalid/);
 await h.owner.transition({expectedRevision:2,from:'active',to:'paused',context});await h.owner.commit(h.snapshot,{expectedRevision:3,context});assert.equal((await h.store.status()).mode,'paused');await assert.rejects(h.prepare(h.snapshot,4),/registry_late_import/);
});
journey('current plus previous snapshots are bounded; no full retained-history scans',async h=>{
 await h.ready();for(let i=0;i<5;i++){const s=copy(h.snapshot);s.archive.extra=i;await seal(s);const status=await h.store.status();await h.owner.commit(s,{expectedRevision:status.revision,context});}
 const head=await h.store.status();assert.equal(head.revision,6);assert.equal(head.snapshotRevision,6);assert.equal(head.previousRevision,5);assert.deepEqual(h.db.sqlite.prepare('SELECT revision FROM registry_snapshots ORDER BY revision').all().map(x=>x.revision),[5,6]);
 for(const table of ['registry_records','registry_record_index','registry_archive_chunks','registry_memberships'])assert.deepEqual(h.db.sqlite.prepare('SELECT DISTINCT snapshot_revision FROM '+table+' ORDER BY snapshot_revision').all().map(x=>x.snapshot_revision),[5,6]);
 assert.equal((await h.owner.readArchiveSnapshot({revision:5,context})).snapshot.archive.extra,3);await assert.rejects(h.owner.readArchiveSnapshot({revision:0,context}),/registry_snapshot_missing/);
});
journey('unchanged explicit snapshot commits perform no writes and do not advance revision',async h=>{
 await h.ready();const before=h.db.batches.length;assert.deepEqual(await h.owner.commit(copy(h.snapshot),{expectedRevision:1,context}),{mode:'active',revision:1,snapshotRevision:0,previousRevision:null});assert.equal(h.db.batches.length,before);
 await assert.rejects(h.owner.commit(copy(h.snapshot),{expectedRevision:0,context}),/registry_stale/);
});
journey('existing owner new-trip/user/roster setup remains usable after activation with one reviewed authority',async h=>{
 await h.ready();const added=copy(h.snapshot);added.projection.trips.push(trip('newtrip'));added.projection.users.push({id:'newperson',name:'New person',nameZh:'新成员',portrait:''});added.projection.routes.push(route('newtrip'));added.projection.memberships.push({trip:'newtrip',user:'newperson',order:4,participation:'planned'},{trip:'newtrip',user:'alex',order:1,participation:'unconfirmed'});added.archive.newTripRaw={Trip:[['Participants'],['alex',1,'unconfirmed'],['newperson',4,'planned']]};await seal(added);
 await h.owner.commit(added,{expectedRevision:1,context});assert.equal((await h.store.status()).mode,'active');assert.equal((await h.store.discovery()).trips.at(-1).key,'newtrip');assert.equal((await h.store.user('newperson')).user.name,'New person');assert.equal((await h.store.route('newtrip')).route.workbook,'synthetic_book_newtrip');assert.deepEqual((await h.store.roster('newtrip')).members.map(m=>[m.user,m.order,m.participation]),[['alex',1,'unconfirmed'],['newperson',4,'planned']]);
 assert.equal((await h.store.roster('past')).members[0].user,'former');assert.deepEqual((await h.owner.readArchiveSnapshot({revision:0,context})).snapshot,h.snapshot);
});
journey('prepared snapshot replacement stays inactive with previous snapshot retained',async h=>{
 await h.prepare();const next=copy(h.snapshot);next.archive.existingUnknown='preserved';await seal(next);assert.deepEqual(await h.prepare(next,0),{mode:'prepared',revision:1,snapshotRevision:1,previousRevision:0});await assert.rejects(h.store.discovery(),/registry_not_active/);assert.deepEqual((await h.owner.readArchiveSnapshot({revision:0,context})).snapshot,h.snapshot);await h.activate();assert.equal((await h.store.status()).revision,2);
});
journey('concurrent initial imports and owner commits are fenced by transactional CAS',async h=>{
 const initial=await Promise.allSettled([h.prepare(),h.prepare()]);assert.equal(initial.filter(x=>x.status==='fulfilled').length,1);assert.match(initial.find(x=>x.status==='rejected').reason.message,/registry_stale/);await h.activate();
 const a=copy(h.snapshot),b=copy(h.snapshot);a.projection.users[0].name='One';b.projection.users[0].name='Two';await seal(a);await seal(b);
 const results=await Promise.allSettled([h.owner.commit(a,{expectedRevision:1,context}),h.owner.commit(b,{expectedRevision:1,context})]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal((await h.store.status()).revision,2);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_snapshots').get().n,2);
});
journey('mode changes queued after validation are rechecked in SQL before any imported row is committed',async h=>{
 await h.ready();const changed=copy(h.snapshot);changed.archive.extra='new';await seal(changed);const batch=h.db.batch;let once=true;h.db.batch=async statements=>{if(once){once=false;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");}return batch(statements);};
 await assert.rejects(h.owner.commit(changed,{expectedRevision:1,context}),/registry_stale/);assert.equal((await h.store.status()).mode,'paused');assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_snapshots').get().n,1);assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM registry_guards').get().n,0);
});
journey('caller mutation during awaited authorization cannot change validated or stored snapshot bytes',async h=>{
 const original=copy(h.snapshot);h.authorize=async()=>{h.snapshot.projection.users[0].name='Injected after call';h.snapshot.archive.registry.Trips.formula[0][1]='=WRONG';return true;};await h.prepare();assert.deepEqual((await h.owner.readArchiveSnapshot({revision:0,context})).snapshot,original);
});
journey('incomplete source projection cannot pass the required owner parity validator',async h=>{
 const broken=copy(h.snapshot);broken.projection.memberships.pop();await assert.rejects(h.prepare(broken),/registry_validation_required/);assert.equal(h.db.batches.length,0);
});
journey('owner preservation verifier can reject removed archive/draft/user identities on active commits',async h=>{
 await h.ready();const priorValidate=h.validate;h.validate=async(snapshot,operation)=>await priorValidate(snapshot,operation)&&h.snapshot.projection.trips.every(t=>snapshot.projection.trips.some(next=>next.key===t.key))&&h.snapshot.projection.users.every(u=>snapshot.projection.users.some(next=>next.id===u.id));
 const removed=copy(h.snapshot);removed.projection.trips=removed.projection.trips.filter(t=>t.key!=='future');removed.projection.memberships=removed.projection.memberships.filter(m=>m.trip!=='future');await seal(removed);const batches=h.db.batches.length;await assert.rejects(h.owner.commit(removed,{expectedRevision:1,context}),/registry_validation_required/);assert.equal(h.db.batches.length,batches);assert.equal((await h.store.trip('future')).trip.recordType,'draft');
});
journey('duplicate identities, mismatched joins, permissions and invalid status/order payloads fail before writes',async h=>{
 const changes=[s=>s.projection.trips.push(copy(s.projection.trips[0])),s=>s.projection.users.push(copy(s.projection.users[0])),s=>s.projection.trips[1].code='SAMPLE',s=>s.projection.trips[2].spreadsheet=s.projection.trips[0].spreadsheet,s=>s.projection.users[0].role='editor',s=>s.projection.users[0].portrait='missing',s=>s.projection.memberships[0].user='outsider',s=>s.projection.memberships[0].trip='missing',s=>s.projection.memberships[0].participation='Past',s=>s.projection.memberships[0].order='1',s=>s.projection.memberships[1].order=2,s=>s.projection.routes[0].workbook='wrong',s=>s.projection.routes[0].registry='wrong',s=>s.projection.routes[0].manifestDigest='',s=>s.projection.routes[0].reviewState='active',s=>s.projection.trips[0].start='2026-02-30',s=>s.projection.trips[0].timezone='invalid',s=>s.projection.trips[0].recordType='active',s=>s.projection.media[0].url='http://unsafe.test',s=>s.projection.routes[0].finance={sheet:'x'},s=>s.projection.trips[2].status='planned'];
 for(const change of changes){const s=copy(h.snapshot);change(s);await assert.rejects(h.prepare(s));}assert.equal(h.db.batches.length,0);
});
journey('stored row and private archive corruption fail closed without fallback or repair',async h=>{
 await h.ready();const before=h.db.batches.length;h.db.sqlite.prepare("UPDATE registry_records SET data_json=? WHERE kind='user' AND id='alex'").run(JSON.stringify({...h.snapshot.projection.users[0],name:'Corrupt'}));await assert.rejects(h.store.user('alex'),/registry_unavailable/);await assert.rejects(h.owner.readArchiveSnapshot({revision:0,context}),/registry_unavailable/);
 await assert.rejects(h.owner.commit(h.snapshot,{expectedRevision:1,context}),/registry_unavailable/);
 h.db.sqlite.exec("UPDATE registry_archive_chunks SET data='{}'");await assert.rejects(h.owner.readArchiveSnapshot({revision:0,context}),/registry_unavailable/);assert.equal(h.db.batches.length,before);
});
journey('missing known indexed rows and removed roster members are detected, never silently omitted',async h=>{
 await h.ready();h.db.sqlite.exec("DELETE FROM registry_records WHERE kind='user' AND id='alex'");await assert.rejects(h.store.user('alex'),/registry_unavailable/);
 h.db.sqlite.exec("DELETE FROM registry_memberships WHERE trip='sample' AND user='bea'");await assert.rejects(h.store.roster('sample'),/registry_unavailable/);h.db.sqlite.exec("DELETE FROM registry_records WHERE kind='trip' AND id='past'");await assert.rejects(h.store.discovery(),/registry_unavailable/);
});
for(const [kind,key]of [['trip','sample'],['user','alex'],['media','alex-photo'],['route','sample']])journey('both indexed '+kind+' record/index asymmetries fail while unknown keys remain null',async h=>{
 await h.ready();const read=()=>h.store[kind](key);assert.equal((await h.store[kind]('unknown'))[kind],null);
 for(const table of ['registry_record_index','registry_records']){
  h.db.sqlite.exec('SAVEPOINT damaged_peer');
  try{
   h.db.sqlite.prepare('DELETE FROM '+table+' WHERE snapshot_revision=0 AND kind=? AND id=?').run(kind,key);
   await assert.rejects(read,/registry_unavailable/);
   if(kind==='trip')await assert.rejects(h.store.discovery(),/registry_unavailable/);
   await assert.rejects(h.owner.readArchiveSnapshot({revision:0,context}),/registry_unavailable/);
  }finally{h.db.sqlite.exec('ROLLBACK TO damaged_peer');h.db.sqlite.exec('RELEASE damaged_peer');}
 }
 assert.ok((await read())[kind]);
 const queries=h.db.queries.filter(q=>q.sql.includes('UNION ALL')&&q.sql.includes('r.id=?'));
 assert.ok(queries.length>0&&queries.every(q=>q.values.length===6&&q.sql.includes('i.id=?')),'Both probes retain bounded primary-key predicates');
 const plan=h.db.sqlite.prepare('EXPLAIN QUERY PLAN '+queries[0].sql).all(...queries[0].values).map(p=>p.detail).join('\n');assert.match(plan,/SEARCH r USING INDEX/);assert.match(plan,/SEARCH i USING INDEX/);assert.doesNotMatch(plan,/SCAN [ri]\b/);
});
journey('discovery projection, route link and roster metadata corruption are checked before activation',async h=>{
 await h.prepare();h.db.sqlite.exec("UPDATE registry_records SET members_count=0 WHERE kind='trip' AND id='sample'");await assert.rejects(h.activate(),/registry_unavailable/);assert.equal((await h.store.status()).mode,'prepared');
});
journey('discovery-only corruption and route deletion fail on active reads',async h=>{
 await h.ready();h.db.sqlite.exec("UPDATE registry_records SET public_json='{}' WHERE kind='trip' AND id='sample'");await assert.rejects(h.store.discovery(),/registry_unavailable/);
 h.db.sqlite.exec("DELETE FROM registry_records WHERE kind='route' AND id='sample'");await assert.rejects(h.store.route('sample'),/registry_unavailable/);
});
journey('mid-read owner commit or pause never returns a mixed or revoked active snapshot',async h=>{
 await h.ready();let once=true;h.db.beforeRead=sql=>{if(once&&sql.includes('FROM registry_memberships')){once=false;h.db.sqlite.exec("UPDATE registry_head SET revision=revision+1,mode='paused'");}};await assert.rejects(h.store.roster('sample'),/registry_stale_read/);assert.equal((await h.store.status()).mode,'paused');
});
journey('runtime reads remain independent of unavailable Google or other network providers',async h=>{
 await h.ready();const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('network unavailable');};try{assert.equal((await h.store.discovery()).trips.length,2);assert.equal((await h.store.roster('sample')).members.length,2);assert.equal((await h.store.route('sample','quiz')).route.quiz,'Enabled');assert.equal((await h.store.user('alex')).user.id,'alex');}finally{globalThis.fetch=original;}
});
journey('failed SQL batch rolls back completely; uncertain response never triggers a repeated mutation',async h=>{
 h.db.failAt=5;await assert.rejects(h.prepare(),/Injected D1 batch failure/);assert.equal(await h.store.status(),null);for(const table of ['registry_head','registry_snapshots','registry_records','registry_archive_chunks','registry_guards'])assert.equal(h.db.sqlite.prepare('SELECT count(*) n FROM '+table).get().n,0);
 h.db.failAt=null;h.db.afterBatch=()=>{throw Error('lost response');};await assert.rejects(h.prepare(),/lost response/);assert.equal((await h.store.status()).revision,0);const count=h.db.batches.length;await assert.rejects(h.prepare(),/registry_stale/);assert.equal(h.db.batches.length,count);
});
journey('existing real-result generation, ledgers, accounts, groups and payment contacts stay byte-for-byte untouched',async h=>{
 const retained=JSON.stringify({epoch:2,people:['alex','former'],accounts:[{id:'family',contactId:'former'}],groups:[{id:'family',members:['alex','former']}],expenses:[{id:'real-expense',amount:123}],results:[{person:'alex',score:7}]});
 h.db.sqlite.prepare('INSERT INTO app_state_heads VALUES(?,?,?,?,?,?,?)').run('expenses','sample',19,'retained-version','c'.repeat(64),retained.length,1);h.db.sqlite.prepare('INSERT INTO app_state_chunks VALUES(?,?,?,?,?)').run('expenses','sample','retained-version',0,retained);
 const before=h.db.sqlite.prepare('SELECT * FROM app_state_heads').all(),chunksBefore=h.db.sqlite.prepare('SELECT * FROM app_state_chunks').all();await h.ready();const next=copy(h.snapshot);next.archive.extra='approved-newtrip-setup';await seal(next);await h.owner.commit(next,{expectedRevision:1,context});await h.owner.transition({expectedRevision:2,from:'active',to:'paused',context});
 assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM app_state_heads').all(),before);assert.deepEqual(h.db.sqlite.prepare('SELECT * FROM app_state_chunks').all(),chunksBefore);
 assert.ok(h.db.batches.flat().every(q=>!q.sql.includes('app_state_')));
});
journey('private source metadata retains exact stored trip/draft/status/order and disabled/unreviewed routes without archive reads',async h=>{
 h.snapshot.projection.trips.push(trip('prepared'),trip('paused'));h.snapshot.projection.routes.push({...route('prepared'),reviewState:'Prepared',quiz:'Disabled'},{...route('paused'),reviewState:'Paused',dinner:'Disabled'});await seal(h.snapshot);await h.ready();
 h.db.queries.length=0;const batches=h.db.batches.length,value=await h.store.sourceMetadata();assert.deepEqual(Object.keys(value).sort(),['revision','source','trips','routes'].sort());assert.deepEqual(value.source,{registryId:sourceId});assert.deepEqual(value.trips,h.snapshot.projection.trips);assert.deepEqual(value.routes,h.snapshot.projection.routes);assert.equal(value.trips[0].status,'Upcoming');assert.equal((await h.store.trip('sample')).trip.status,'Current');
 assert(!h.db.queries.some(q=>q.sql.includes('registry_archive_chunks')||q.sql.includes('SELECT * FROM registry_snapshots')));assert.equal(h.db.batches.length,batches);assert.equal(value.trips[2].recordType,'draft');value.routes[0].quiz='corrupt';assert.equal((await h.store.sourceMetadata()).routes[0].quiz,'Enabled');
});
journey('source metadata verifies both index peers, full projection omissions and derived membership/public/link hashes',async h=>{
 await h.ready();const cases=["DELETE FROM registry_record_index WHERE kind='route'","DELETE FROM registry_records WHERE kind='route'","DELETE FROM registry_records WHERE kind='trip' AND id='future'; DELETE FROM registry_record_index WHERE kind='trip' AND id='future'","UPDATE registry_memberships SET member_order=member_order+100","UPDATE registry_records SET members_hash='0000000000000000000000000000000000000000000000000000000000000000' WHERE kind='user'","UPDATE registry_records SET public_json='{}' WHERE kind='trip' AND id='sample'","UPDATE registry_records SET linked_hash=NULL WHERE kind='trip' AND id='sample'","UPDATE registry_snapshots SET discovery_count=discovery_count+1"];
 for(const sql of cases){h.db.sqlite.exec('SAVEPOINT corruption');h.db.sqlite.exec(sql);await assert.rejects(h.store.sourceMetadata(),/registry_unavailable/);h.db.sqlite.exec('ROLLBACK TO corruption');h.db.sqlite.exec('RELEASE corruption');}
 assert.equal((await h.store.sourceMetadata()).trips.length,3);
});
journey('source metadata rejects prepared/paused ownership and mid-read changes without writes',async h=>{
 await h.prepare();await assert.rejects(h.store.sourceMetadata(),/registry_not_active/);await h.activate();const batches=h.db.batches.length;let changed=false;h.db.beforeRead=sql=>{if(!changed&&sql.includes('FROM registry_memberships')){changed=true;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");}};await assert.rejects(h.store.sourceMetadata(),/registry_stale_read/);h.db.beforeRead=null;await assert.rejects(h.store.sourceMetadata(),/registry_paused/);assert.equal(h.db.batches.length,batches);
});
journey('canonical finance cells require strings and cannot inherit array/string coercion through metadata',async h=>{
 for(const cell of [['M17'],{valueOf:()=> 'M17'},17]){const invalid=copy(h.snapshot);invalid.projection.routes[0].finance.cell=cell;await assert.rejects(h.owner.prepare(invalid,{expectedRevision:null,context}));}assert.equal(await h.store.status(),null);
});
journey('status fences a pause committed while its source digest is awaited',async h=>{
 await h.ready();const digest=crypto.subtle.digest.bind(crypto.subtle);let changed=false;
 crypto.subtle.digest=async(...args)=>{const value=await digest(...args);if(!changed){changed=true;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");}return value;};
 try{await assert.rejects(h.store.status(),/registry_stale_read/);}finally{crypto.subtle.digest=digest;}
 assert.equal(changed,true);assert.equal((await h.store.status()).mode,'paused');
});
journey('last coherence check fences revocation during its own awaited digest',async h=>{
 await h.ready();const digest=crypto.subtle.digest.bind(crypto.subtle);let headReads=0,changed=false;
 h.db.beforeRead=sql=>{if(sql.includes('FROM registry_head h'))headReads++;};
 crypto.subtle.digest=async(...args)=>{const value=await digest(...args);if(headReads>=3&&!changed){changed=true;h.db.sqlite.exec("UPDATE registry_head SET mode='paused',revision=revision+1");}return value;};
 try{await assert.rejects(h.store.sourceMetadata(),/registry_stale_read/);}finally{crypto.subtle.digest=digest;h.db.beforeRead=null;}
 assert.equal(changed,true);assert.equal((await h.store.status()).mode,'paused');
});
