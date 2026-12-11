import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createRegistrySource} from '../worker/registry-source.mjs';
import {createRegistryStore,createRegistryOwner,registryDigest} from '../worker/registry.mjs';
import {createRuntime} from '../worker/index.mjs';
import {createMockD1} from './helpers/mock-d1.mjs';
const require=createRequire(import.meta.url),copy=v=>structuredClone(v),secret='0123456789abcdef'.repeat(4),sourceId='synthetic_registry_1234567890';
const now=()=>Date.parse('2099-01-01T12:00:00Z');
const record=(key='example',patch={})=>({code:key.toUpperCase(),name:key,nameZh:'测试 '+key,start:'2099-01-01',end:'2099-01-02',spreadsheet:'synthetic_book_'+key,filename:'',key,flag:'',timezone:'Asia/Singapore',month:'',recordType:'trip',status:'Current',websiteState:'Sheet linked',...patch});
const route=()=>({trip:'example',sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book_example',registry:sourceId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:{sheet:'Website Data',cell:'M17',provider:'prism'},quiz:'Enabled',dinner:'Enabled',lunch:'Disabled',reviewState:'Reviewed'});
function snapshot(){return {v:1,source:{registryId:sourceId,digest:'b'.repeat(64)},archive:{privateEditorEmail:'private@example.invalid',editorRoles:['owner'],rawFormula:'=SECRET()',sourceToken:'private-archive-sentinel'},projection:{trips:[record(),record('past',{start:'',end:'',spreadsheet:'',timezone:'',filename:'past.json',month:'2098-01',recordType:'archive',status:'Past',websiteState:'Planner only'}),record('draft',{recordType:'draft'})],routes:[route()],users:[{id:'alex',name:'Alex',nameZh:'甲',portrait:'shared-photo'},{id:'bea',name:'Bea',nameZh:'乙',portrait:'shared-photo'},{id:'stranger',name:'Not in trip',nameZh:'其他成员',portrait:'other-photo'}],media:[{id:'shared-photo',url:'https://images.test/shared.jpg',alt:'Family',altZh:'家人',credit:'Synthetic',sourceUrl:'https://images.test/credit'},{id:'other-photo',url:'https://images.test/private.jpg',alt:'Other',altZh:'其他',credit:'Synthetic',sourceUrl:'https://images.test/private'}],memberships:[{trip:'example',user:'bea',order:7,participation:'unconfirmed'},{trip:'example',user:'alex',order:2,participation:'attended'}]}};}
async function fixture({ready=true,mutate}={}){
 const db=createMockD1();db.sqlite.exec(readFileSync(new URL('../worker/migrations/0007_registry.sql',import.meta.url),'utf8'));const store=createRegistryStore(db,{now}),owner=createRegistryOwner(db,{authorizeOwner:async context=>context==='owner',validateSnapshot:async()=>true,now}),input=snapshot();mutate?.(input);input.source.digest=await registryDigest(input.archive);await owner.prepare(input,{expectedRevision:null,context:'owner'});if(ready)await owner.transition({expectedRevision:0,from:'prepared',to:'active',context:'owner'});
 return {db,store,owner,input,source:createRegistrySource(store,{secret}),async pause(){const head=await store.status();await owner.transition({expectedRevision:head.revision,from:'active',to:'paused',context:'owner'});},close(){db.close();}};
}
const request=(headers={},method='GET',url='https://source.invalid/owner/registry')=>new Request(url,{method,headers:{Authorization:'Bearer '+secret,...headers}});
async function json(response,status=200){assert.equal(response.status,status);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);return response.json();}
async function journey(run,options){const f=await fixture(options);try{await run(f);}finally{f.close();}}

test('private trip reply directly reuses existing route and shared-profile readers with sparse original membership',async()=>journey(async f=>{
 const batches=f.db.batches.length,packet=await json(await f.source.trip(request(),{trip:'example'}));assert.deepEqual(Object.keys(packet).sort(),['mode','ok','participants','record','revision','route','sharedProfiles','trip','v']);assert.equal(packet.revision,1);assert.equal(packet.record.spreadsheet,'synthetic_book_example');assert.deepEqual(packet.participants,[['User ID','Order','Participation'],['alex',2,'attended'],['bea',7,'unconfirmed']]);assert.deepEqual(packet.sharedProfiles.Users,[['User ID','Name','姓名','Portrait asset'],['alex','Alex','甲','shared-photo'],['bea','Bea','乙','shared-photo']]);assert.equal(packet.sharedProfiles['Profile media'].length,2);
 const config=require('../scripts/entity-sheet-source.cjs').config(packet.route,packet.record.spreadsheet,sourceId);assert.deepEqual(config,packet.route);const joined=require('../scripts/registry-users.cjs').join({Participants:packet.participants,Media:[['Asset ID','URL','Alt','替代文字','Credit','Source URL']]},packet.sharedProfiles);assert.deepEqual(joined.members,[{user:'alex',order:2,participation:'attended'},{user:'bea',order:7,participation:'unconfirmed'}]);assert.equal(f.db.batches.length,batches);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM app_state_heads').get().n,0);
}));
test('catalog retains public trip/archive order and excludes drafts, workbook IDs, routing and profiles',async()=>journey(async f=>{
 const result=await json(await f.source.catalog(request()));assert.deepEqual(result.trips.map(t=>t.key),['example','past']);assert.equal(result.trips[1].filename,'past.json');const raw=JSON.stringify(result);for(const forbidden of ['synthetic_book','manifestDigest','registryId','private@example.invalid','owner','alex','stranger','private-archive-sentinel'])assert(!raw.includes(forbidden));
}));
test('owner auth is required before any Registry query and cannot be replaced by profile/cookies',async()=>journey(async f=>{
 for(const headers of [{Authorization:''},{Authorization:'Bearer '+'f'.repeat(64)},{Authorization:'Bearer short'},{Authorization:'',Cookie:'owner=true; profile=alex'},{Authorization:'Bearer '+secret,Origin:'https://source.invalid'},{Authorization:'Bearer '+secret,'Sec-Fetch-Site':'none'},{Authorization:'Bearer '+secret,'Sec-Fetch-Mode':'navigate'}]){f.db.queries.length=0;await json(await f.source.trip(request(headers),{trip:'example'}),403);assert.equal(f.db.queries.length,0);}
}));
test('missing, short and unbounded configuration secrets fail closed without data access',async()=>journey(async f=>{
 for(const value of [undefined,'','a'.repeat(63),'a'.repeat(65),'A'.repeat(64),'x'.repeat(10000)]){f.db.queries.length=0;await json(await createRegistrySource(f.store,{secret:value}).catalog(request()),503);assert.equal(f.db.queries.length,0);}
}));
test('GET only, strict selectors and no query tokens; error replies never echo request/secret details',async()=>journey(async f=>{
 for(const method of ['POST','PUT','DELETE','HEAD'])await json(await f.source.catalog(request({},method)),405);
 for(const args of [{trip:'example',kind:'owner'},{trip:'../example'},{trip:'constructor'},{trip:'example',kind:'finance'}])await json(await f.source.trip(request(),args),400);
 await json(await f.source.trip(request({},'GET','https://source.invalid/owner/registry?token='+secret),{trip:'example'}),400);
 const response=await f.source.trip(request({Authorization:'Bearer '+'f'.repeat(64)}),{trip:'example'}),raw=await response.text();assert(!raw.includes(secret));assert(!raw.includes('synthetic_book'));assert(!raw.includes('profile'));
}));
test('prepared, paused and unknown source state never invokes a Google fallback or auto-activation',async()=>{
 await journey(async f=>{const before=f.db.batches.length;await json(await f.source.trip(request(),{trip:'example'}),503);assert.equal(f.db.batches.length,before);assert.equal((await f.store.status()).mode,'prepared');},{ready:false});
 await journey(async f=>{await f.pause();await json(await f.source.catalog(request()),503);await json(await f.source.trip(request(),{trip:'example'}),503);});
});
test('unknown, archive and draft trips are unavailable to source reads',async()=>journey(async f=>{
 for(const trip of ['unknown','past','draft'])await json(await f.source.trip(request(),{trip}),404);
}));
test('service review and enable switches gate source reads independently from profile membership',async()=>{
 await journey(async f=>{await json(await f.source.trip(request(),{trip:'example',kind:'quiz'}));await json(await f.source.trip(request(),{trip:'example',kind:'lunch'}),404);});
 await journey(async f=>{await json(await f.source.trip(request(),{trip:'example'}),409);},{mutate:s=>s.projection.routes[0].reviewState='Prepared'});
});
test('source reads use bounded indexed methods and never reread private snapshots or archive chunks',async()=>journey(async f=>{
 f.db.queries.length=0;const before=f.db.batches.length;await json(await f.source.trip(request(),{trip:'example'}));const queries=f.db.queries;assert(queries.length<40);assert(!queries.some(q=>/registry_archive_chunks|ORDER BY kind|SELECT \* FROM registry_snapshots/.test(q.sql)));assert(queries.filter(q=>q.sql.includes('registry_memberships')).every(q=>q.sql.includes('AND trip=?')));assert.equal(queries.filter(q=>q.sql.includes('registry_records')&&q.values.includes('media')).length,1);assert.equal(f.db.batches.length,before);
}));
test('revision changes at every awaited indexed boundary or final status fail instead of mixing records',async()=>{
 for(const method of ['trip','route','roster','user','media'])await journey(async f=>{let changed=false;const wrapper={...f.store,sourceTrip:undefined,[method]:async(...args)=>{const result=await f.store[method](...args);if(!changed){changed=true;await f.pause();}return result;}};const source=createRegistrySource(wrapper,{secret});const reply=await source.trip(request(),{trip:'example'});assert.notEqual(reply.status,200);});
 await journey(async f=>{let calls=0;const wrapper={...f.store,status:async()=>{const result=await f.store.status();if(++calls===2)return {...result,revision:result.revision+1};return result;}};await json(await createRegistrySource(wrapper,{secret}).trip(request(),{trip:'example'}),409);});
});
test('catalog checks final head and rejects excess public records',async()=>journey(async f=>{
 const original=await f.store.discovery();const changed={...f.store,discovery:async()=>({...original,revision:original.revision+1})};await json(await createRegistrySource(changed,{secret}).catalog(request()),409);
 const excess={...f.store,discovery:async()=>({...original,trips:Array.from({length:501},(_,i)=>({...original.trips[0],key:'trip-'+i}))})};await json(await createRegistrySource(excess,{secret}).catalog(request()),413);
}));
test('overlarge rosters and response byte budgets fail without truncation',async()=>journey(async f=>{
 const roster=await f.store.roster('example'),many={...f.store,sourceTrip:undefined,roster:async()=>({...roster,members:Array.from({length:201},()=>roster.members[0])})};await json(await createRegistrySource(many,{secret}).trip(request(),{trip:'example'}),413);
 const user=await f.store.user('alex'),huge={...f.store,sourceTrip:undefined,user:async id=>id==='alex'?{revision:user.revision,user:{...user.user,name:'x'.repeat(1048576)}}:f.store.user(id)};await json(await createRegistrySource(huge,{secret}).trip(request(),{trip:'example'}),413);
}));
test('private/unknown fields, broken media references and duplicate/sorted membership corruption fail closed',async()=>{
 for(const replacement of [
  ['user',result=>({...result,user:{...result.user,editorRole:'owner'}})],
  ['user',result=>({...result,user:null})],
  ['media',result=>({...result,media:{...result.media,url:'https://name:secret@images.test/photo.jpg'}})],
  ['media',result=>({...result,media:{...result.media,privateToken:'do-not-echo'}})],
  ['route',result=>({...result,route:{...result.route,editorEmails:['private@example.invalid']}})],
  ['roster',result=>({...result,members:[result.members[0],result.members[0]]})],
  ['roster',result=>({...result,members:result.members.slice().reverse()})]
 ])await journey(async f=>{const [method,mutate]=replacement,wrapper={...f.store,sourceTrip:undefined,[method]:async(...args)=>mutate(await f.store[method](...args))};const result=await createRegistrySource(wrapper,{secret}).trip(request(),{trip:'example'});assert.equal(result.status,503);const raw=await result.text();assert(!raw.includes('do-not-echo'));assert(!raw.includes('private@example.invalid'));});
});
test('full source allowlist includes only scoped roster media and never private archive/roles/results',async()=>journey(async f=>{
 const result=await json(await f.source.trip(request(),{trip:'example'})),raw=JSON.stringify(result);for(const forbidden of ['stranger','other-photo','private.jpg','privateEditorEmail','editorRoles','rawFormula','sourceToken','private-archive-sentinel','expenses','resetEpoch','ownerToken'])assert(!raw.includes(forbidden));result.sharedProfiles.Users[1][1]='Changed';assert.equal((await json(await f.source.trip(request(),{trip:'example'}))).sharedProfiles.Users[1][1],'Alex');
}));
test('private metadata includes exact original canonical drafts/status/order and all route service/review states only',async()=>journey(async f=>{
 const queries=f.db.queries.length,batches=f.db.batches.length,reply=await json(await f.source.metadata(request()));assert.deepEqual(Object.keys(reply).sort(),['v','ok','mode','revision','source','trips','routes'].sort());assert.deepEqual(reply.source,{registryId:sourceId});assert.deepEqual(reply.trips,f.input.projection.trips);assert.deepEqual(reply.routes,f.input.projection.routes);assert.equal(reply.trips[2].recordType,'draft');assert.equal(reply.routes[0].reviewState,'Paused');assert.equal(reply.routes[0].quiz,'Disabled');
 const raw=JSON.stringify(reply);for(const forbidden of ['privateEditorEmail','editorRoles','private-archive-sentinel','users','memberships','stranger','shared-photo','private@example.invalid'])assert.equal(raw.includes(forbidden),false);assert.equal(f.db.batches.length,batches);assert(!f.db.queries.slice(queries).some(q=>q.sql.includes('registry_archive_chunks')));
},{mutate:s=>{s.projection.trips[0].status='Upcoming';s.projection.routes[0].reviewState='Paused';s.projection.routes[0].quiz='Disabled';}}));
test('metadata uses existing server-only auth before all source queries and retains method/query restrictions',async()=>journey(async f=>{
 for(const headers of [{Authorization:''},{Authorization:'Bearer '+'f'.repeat(64)},{Origin:'null'},{'Sec-Fetch-Dest':'empty'}]){const n=f.db.queries.length;await json(await f.source.metadata(request(headers)),403);assert.equal(f.db.queries.length,n);}
 await json(await f.source.metadata(request({},'POST')),405);await json(await f.source.metadata(request({},'GET','https://source.invalid/metadata?token='+secret)),400);const n=f.db.queries.length;await json(await createRegistrySource(f.store,{}).metadata(request()),503);assert.equal(f.db.queries.length,n);
}));
test('metadata final fence and strict response allowlist reject revoked revision/private fields or finance array coercion',async()=>journey(async f=>{
 const original=await f.store.sourceMetadata();for(const change of [v=>v.users=['private'],v=>v.source.secret='private',v=>v.trips[0].role='owner',v=>v.routes[0].finance.cell=['M17'],v=>v.routes[0].registry='other_registry_1234567890']){const value=copy(original);change(value);const wrapped={...f.store,sourceMetadata:async()=>value},response=await createRegistrySource(wrapped,{secret}).metadata(request());assert.notEqual(response.status,200);assert.equal((await response.text()).includes('private'),false);}
 const wrapped={...f.store,sourceMetadata:async()=>{const value=await f.store.sourceMetadata();await f.pause();return value;}};await json(await createRegistrySource(wrapped,{secret}).metadata(request()),503);
}));
test('metadata remains unavailable for prepared/paused Registry without activating or reading archives',async()=>{
 await journey(async f=>{const n=f.db.batches.length;await json(await f.source.metadata(request()),503);assert.equal(f.db.batches.length,n);},{ready:false});await journey(async f=>{await f.pause();const n=f.db.batches.length;await json(await f.source.metadata(request()),503);assert.equal(f.db.batches.length,n);});
});
test('actual Worker routes private metadata without assets and preserves authentication/activation fences',async()=>journey(async f=>{
 const runtime=createRuntime(),env={TRAVEL_DB:f.db,REGISTRY_D1:'active',REGISTRY_SOURCE_READ_TOKEN:secret,ASSETS:{fetch(){throw Error('Unexpected asset read');}}},url='https://source.invalid/api/internal/registry/metadata';
 const result=await runtime(request({},'GET',url),env),value=await json(result);assert.deepEqual(value.trips,f.input.projection.trips);assert.deepEqual(value.routes,f.input.projection.routes);
 const count=f.db.queries.length;await json(await runtime(request({Authorization:''},'GET',url),env),403);assert.equal(f.db.queries.length,count);
 await json(await runtime(request({},'POST',url),env),405);await json(await runtime(request({},'GET',url+'?token='+secret),env),400);
 const batches=f.db.batches.length;await json(await runtime(request({},'GET',url),{...env,REGISTRY_D1:undefined}),503);assert.equal(f.db.batches.length,batches);
 await f.pause();await json(await runtime(request({},'GET',url),env),503);
}));
const draftMembers=s=>s.projection.memberships.push(...s.projection.memberships.map(m=>({...m,trip:'draft'})));
test('private draft returns exact scoped roster without a published route or private archive',async()=>journey(async f=>{
 const n=f.db.batches.length,reply=await json(await f.source.draft(request(),{trip:'draft'}));assert.deepEqual(Object.keys(reply).sort(),['v','ok','mode','revision','trip','record','participants','sharedProfiles'].sort());assert.equal(reply.record.recordType,'draft');assert.deepEqual(reply.participants,[['User ID','Order','Participation'],['alex',2,'attended'],['bea',7,'unconfirmed']]);assert.equal(reply.sharedProfiles['Profile media'].length,2);for(const text of ['stranger','other-photo','privateEditorEmail','private-archive-sentinel','manifestDigest','editorRole'])assert(!JSON.stringify(reply).includes(text));assert.equal(f.db.batches.length,n);require('../scripts/registry-source-client.cjs').validateDraftPacket(reply);
 for(const trip of ['example','past','unknown'])await json(await f.source.draft(request(),{trip}),404);await json(await f.source.trip(request(),{trip:'draft'}),404);
},{mutate:draftMembers}));
test('private draft retains auth, selector, state, every indexed-read and final revision fences',async()=>{
 await journey(async f=>{
  for(const headers of [{Authorization:''},{Authorization:'Bearer '+'f'.repeat(64)},{Origin:'null'},{'Sec-Fetch-Site':'none'}]){const n=f.db.queries.length;await json(await f.source.draft(request(headers),{trip:'draft'}),403);assert.equal(f.db.queries.length,n);}
  await json(await f.source.draft(request({},'POST'),{trip:'draft'}),405);await json(await f.source.draft(request({},'GET','https://source.invalid/draft?token='+secret),{trip:'draft'}),400);await json(await f.source.draft(request(),{trip:'../draft'}),400);
 },{mutate:draftMembers});
 for(const method of ['trip','roster','user','media','status'])await journey(async f=>{let calls=0;const wrapped={...f.store,[method]:async(...args)=>{const r=await f.store[method](...args);if(++calls===(method==='status'?2:1)){if(method==='status')return {...r,revision:r.revision+1};await f.pause();}return r;}};assert.notEqual((await createRegistrySource(wrapped,{secret}).draft(request(),{trip:'draft'})).status,200);},{mutate:draftMembers});
 await journey(async f=>{await json(await f.source.draft(request(),{trip:'draft'}),503);},{ready:false,mutate:draftMembers});
});
test('actual Worker private draft route preserves activation and rejects browser access before queries',async()=>journey(async f=>{
 const runtime=createRuntime(),env={TRAVEL_DB:f.db,REGISTRY_D1:'active',REGISTRY_SOURCE_READ_TOKEN:secret,ASSETS:{fetch(){throw Error('Unexpected assets');}}},url='https://source.invalid/api/internal/registry/drafts/draft';
 assert.equal((await json(await runtime(request({},'GET',url),env))).record.recordType,'draft');for(const headers of [{Authorization:''},{Origin:'https://source.invalid'},{'Sec-Fetch-Mode':'navigate'}]){const n=f.db.queries.length;await json(await runtime(request(headers,'GET',url),env),403);assert.equal(f.db.queries.length,n);}
 await json(await runtime(request({},'POST',url),env),405);await json(await runtime(request({},'GET',url+'?x=1'),env),400);await json(await runtime(request({},'GET',url),{...env,REGISTRY_D1:undefined}),503);await f.pause();await json(await runtime(request({},'GET',url),env),503);
},{mutate:draftMembers}));

test('scoped source packet matches legacy readers for sparse/shared/blank portraits and trip-local status',async()=>{
 const variants=[()=>{},s=>{s.projection.users[0].portrait='';},s=>{s.projection.users[1].portrait='other-photo';},s=>{s.projection.trips[0].timezone='Pacific/Honolulu';s.projection.trips[0].start='2099-01-02';s.projection.trips[0].end='2099-01-03';}];
 for(const mutate of variants)await journey(async f=>{
  const legacy=createRegistrySource({...f.store,sourceTrip:undefined},{secret}),before=f.db.batches.length;
  const fast=await f.source.trip(request(),{trip:'example'}),slow=await legacy.trip(request(),{trip:'example'});
  assert.deepEqual([...fast.headers],[...slow.headers]);assert.deepEqual(await json(fast),await json(slow));assert.equal(f.db.batches.length,before);
 },{mutate});
});
test('four unique scoped portraits reduce real SQL reads from 61 to 19 without projection/archive scans',async()=>journey(async f=>{
 const legacy=createRegistrySource({...f.store,sourceTrip:undefined},{secret});f.db.queries.length=0;
 const old=await json(await legacy.trip(request(),{trip:'example'}));assert.equal(f.db.queries.length,61);
 f.db.queries.length=0;assert.deepEqual(await json(await f.source.trip(request(),{trip:'example'})),old);assert.equal(f.db.queries.length,19);
 assert.equal(f.db.queries.filter(q=>q.sql.includes('FROM registry_head h')).length,8);
 assert(!f.db.queries.some(q=>/registry_archive_chunks|ORDER BY kind|SELECT \* FROM registry_snapshots/.test(q.sql)));
 const probes=f.db.queries.filter(q=>q.sql.includes('UNION ALL'));assert.equal(probes.length,10);
 for(const q of probes){const plan=f.db.sqlite.prepare('EXPLAIN QUERY PLAN '+q.sql).all(...q.values).map(p=>p.detail).join('\n');assert.doesNotMatch(plan,/SCAN [ri]\b/);}
},{mutate:s=>{
 s.projection.users=[];s.projection.media=[];s.projection.memberships=[];
 for(let i=0;i<4;i++){const id='person-'+i,portrait='photo-'+i;s.projection.users.push({id,name:id,nameZh:'测试'+i,portrait});s.projection.media.push({id:portrait,url:'https://images.test/'+i,alt:id,altZh:'测试'+i,credit:'Synthetic',sourceUrl:'https://images.test/credit'});s.projection.memberships.push({trip:'example',user:id,order:i*3+1,participation:'planned'});}
}}));
test('scoped source denials match legacy readers for missing/draft/routes and service review gates',async()=>{
 const variants=[()=>{},s=>{s.projection.routes=[];},s=>{s.projection.routes[0].reviewState='Prepared';},s=>{s.projection.routes[0].reviewState='Paused';},s=>{s.projection.routes[0].quiz='Disabled';},s=>{s.projection.memberships=[];}];
 for(const mutate of variants)await journey(async f=>{
  const legacy=createRegistrySource({...f.store,sourceTrip:undefined},{secret});
  for(const args of [{trip:'unknown'},{trip:'draft'},{trip:'past'},{trip:'example'},{trip:'example',kind:'quiz'},{trip:'example',kind:'lunch'}]){
   const fast=await f.source.trip(request(),args),slow=await legacy.trip(request(),args);assert.equal(fast.status,slow.status);assert.deepEqual(await fast.json(),await slow.json());
  }
 },{mutate});
});
test('scoped source detects record/index peer loss, link corruption, membership loss and missing linked identities',async()=>journey(async f=>{
 const damage=[];
 for(const [kind,id] of [['trip','example'],['route','example'],['user','alex'],['media','shared-photo']])for(const table of ['registry_records','registry_record_index'])damage.push(`DELETE FROM ${table} WHERE kind='${kind}' AND id='${id}'`);
 for(const kind of ['user','media'])damage.push(`DELETE FROM registry_records WHERE kind='${kind}'; DELETE FROM registry_record_index WHERE kind='${kind}'`);
 damage.push("UPDATE registry_records SET linked_hash=NULL WHERE kind='trip' AND id='example'","DELETE FROM registry_memberships WHERE user='alex'","UPDATE registry_memberships SET member_order=member_order+100","UPDATE registry_memberships SET data_json='{}'","UPDATE registry_records SET members_count=99 WHERE kind='trip' AND id='example'","UPDATE registry_records SET members_hash='"+'0'.repeat(64)+"' WHERE kind='trip' AND id='example'","UPDATE registry_records SET data_json='{}' WHERE kind='media'","UPDATE registry_record_index SET expected_hash='"+'0'.repeat(64)+"' WHERE kind='user'");
 for(const sql of damage){f.db.sqlite.exec('SAVEPOINT scoped_damage');try{f.db.sqlite.exec(sql);const response=await f.source.trip(request(),{trip:'example'});assert.equal(response.status,503,sql);assert.equal((await response.json()).error,'registry_source_unavailable',sql);}finally{f.db.sqlite.exec('ROLLBACK TO scoped_damage');f.db.sqlite.exec('RELEASE scoped_damage');}}
}));
test('scoped source rejects owner transitions during membership/user/media crypto and its final head digest',async()=>{
 for(const stage of ['membership','user','media','scoped-final-head','final-head'])for(const mode of ['active','paused'])await journey(async f=>{
  const digest=crypto.subtle.digest.bind(crypto.subtle);let changed=false,headReads=0;
  f.db.beforeRead=sql=>{if(sql.includes('FROM registry_head h'))headReads++;};
  crypto.subtle.digest=async(...args)=>{
   const result=await digest(...args),raw=new TextDecoder().decode(args[1]);
   const hit=stage==='membership'?raw.includes('"participation"'):stage==='user'?raw.includes('"nameZh"')&&raw.includes('"portrait"'):stage==='media'?raw.includes('"sourceUrl"'):headReads===(stage==='scoped-final-head'?5:7);
   if(hit&&!changed){changed=true;f.db.sqlite.exec(`UPDATE registry_head SET mode='${mode}',revision=revision+1`);}return result;
  };
  try{const response=await f.source.trip(request(),{trip:'example'});assert.notEqual(response.status,200);assert.equal((await response.json()).error,'registry_stale_read');assert.equal(changed,true,stage);}finally{crypto.subtle.digest=digest;f.db.beforeRead=null;}
 });
});
test('scoped source retains source field validation and final handler fence after the composite returns',async()=>journey(async f=>{
 const original=await f.store.sourceTrip('example');
 for(const mutate of [p=>p.users[0].editorRole='owner',p=>p.users[0].name='',p=>p.media[0].alt='',p=>p.media[0].url='https://secret@images.test/image',p=>p.members.reverse(),p=>p.members.push(p.members[0]),p=>p.route.privateToken='private']){
  const packet=copy(original);mutate(packet);const response=await createRegistrySource({...f.store,sourceTrip:async()=>packet},{secret}).trip(request(),{trip:'example'});assert.equal(response.status,503);
 }
 const wrapped={...f.store,sourceTrip:async(...args)=>{const packet=await f.store.sourceTrip(...args);await f.pause();return packet;}};
 await json(await createRegistrySource(wrapped,{secret}).trip(request(),{trip:'example'}),503);
}));

test('scoped source rejects 201 members before linked user or media reads',async()=>journey(async f=>{
 f.db.queries.length=0;const response=await f.source.trip(request(),{trip:'example'});assert.equal(response.status,413);assert.equal((await response.json()).error,'registry_source_limit');assert.equal(f.db.queries.filter(q=>q.values.includes('user')||q.values.includes('media')).length,0);
},{mutate:s=>{
 s.projection.memberships=[];for(let i=0;i<201;i++){const id='extra-'+i;s.projection.users.push({id,name:id,nameZh:'成员'+i,portrait:''});s.projection.memberships.push({trip:'example',user:id,order:i+1,participation:'planned'});}
}}));
