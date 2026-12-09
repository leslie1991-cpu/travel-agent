import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createMockD1} from './helpers/mock-d1.mjs';
import {createRuntime} from '../worker/index.mjs';
import {createQuizCatalog,quizCatalogFlag} from '../worker/quiz-catalog.mjs';
import {createCatalogProvenance} from '../worker/catalog-provenance.mjs';
import {managedCatalogDigest} from '../worker/managed-catalog.mjs';
import {handleQuiz,resultFingerprint} from '../worker/results.mjs';
import {createRegistryOwner,createRegistryStore,registryDigest} from '../worker/registry.mjs';
import {createManagedCatalogStore} from '../worker/managed-catalog.mjs';
import {verifyManagedRuntime} from '../worker/managed-validation.mjs';
import {createD1Store,hashJSON} from '../worker/d1-store.mjs';
const require=createRequire(import.meta.url),{tripRows}=require('./fixtures/site.cjs'),{importTrip}=require('../scripts/import-website-data.cjs'),{projectExport}=require('../scripts/export-policy.cjs'),{prepareManagedPayload}=require('../scripts/managed-catalog-source.cjs');
const copy=value=>structuredClone(value),trip='example';
async function fixture(){
 const db=createMockD1();for(const file of ['0002_sync_services.sql','0003_managed_catalog.sql','0004_preferences.sql','0005_weather.sql','0006_rates.sql','0007_registry.sql','0009_catalog_provenance.sql'])db.sqlite.exec(readFileSync(new URL('../worker/migrations/'+file,import.meta.url),'utf8'));
 const runtime=JSON.parse(JSON.stringify(projectExport({trips:{example:importTrip(tripRows(0),trip)}}).trips.example));runtime.sections.bookings.flights=[];
 runtime.sections.overview.participants=[{id:'alex',name:['Alex','亚力']},{id:'bea',name:['Bea','小贝']}];runtime.sections.overview.places=['Useful reading','有用的文章'];
 runtime.sections.overview.dataFeed={endpoint:'https://script.google.com/macros/s/synthetic_managed_d1_catalog_000000/exec'};
 const question=(bank,i)=>({id:'question-'+bank+'-'+i,prompt:['Question '+bank+' '+i,'问题 '+bank+' '+i],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']],answer:i%4,explanation:['Useful answer','有用的答案'],source:{section:'overview',path:'/places',label:['Reading','文章']}});
 const banks=Array.from({length:5},(_,bank)=>({id:'bank-'+bank,title:['Bank '+bank,'题库 '+bank],questions:Array.from({length:10},(_,i)=>question(bank,i))}));
 runtime.sections.overview.quiz={...banks[0],resultsEpoch:3,versionIds:banks.slice(1).map(b=>b.id),themes:banks.map((bank,i)=>({id:'theme-'+i,title:['Theme '+i,'主题 '+i],icon:'book',questionIds:bank.questions.map(q=>q.id)})),archivedThemes:[{id:'previous',title:['Previous theme','旧主题'],icon:'book',questionIds:banks[0].questions.map(q=>q.id)}]};runtime.sections.quiz=Object.fromEntries(banks.slice(1).map(bank=>[bank.id,bank]));
 const date=runtime.days[1].date;
 for(const meal of ['dinner'])runtime.sections.route[date][meal]={...(meal==='lunch'?{meal}:{}),city:['City','城市'],groups:[[['Food','食物'],[{id:'choice',name:['Lunch','午餐'],source:'https://example.invalid/food'}]]]};
 const sourceId='synthetic_registry_1234567890',projection={trips:[{key:trip,code:'TEST',name:'Test trip',nameZh:'测试旅行',start:runtime.days[0].date,end:runtime.days.at(-1).date,spreadsheet:'synthetic_book',filename:'',flag:'',timezone:'Asia/Tokyo',month:'',recordType:'trip',status:'Upcoming',websiteState:'Sheet linked'}],users:[{id:'bea',name:'Updated Bea',nameZh:'更新小贝',portrait:''},{id:'alex',name:'Updated Alex',nameZh:'更新亚力',portrait:''}],media:[],routes:[{trip,sourceFormat:'normalized-entity-tables-v1',workbook:'synthetic_book',registry:sourceId,manifestSheet:'Source layout',tablePrefix:'',manifestDigest:'a'.repeat(64),finance:null,quiz:'Enabled',lunch:'Enabled',dinner:'Enabled',reviewState:'Reviewed'}],memberships:[{trip,user:'bea',order:1,participation:'unconfirmed'},{trip,user:'alex',order:2,participation:'attended'}]};
 const archive={projection:copy(projection),private:'PRIVATE_METADATA_MUST_NOT_LEAK'},snapshot={v:1,source:{registryId:sourceId,digest:await registryDigest(archive)},archive,projection};
 const owner=createRegistryOwner(db,{authorizeOwner:async()=>true,validateSnapshot:async value=>value.source.digest===await registryDigest(value.archive)&&await registryDigest(value.archive.projection)===await registryDigest(value.projection)});
 await owner.prepare(snapshot,{expectedRevision:null});await owner.transition({from:'prepared',to:'active',expectedRevision:0});
 const catalog=createManagedCatalogStore(db,{validateRuntime:verifyManagedRuntime}),payload=prepareManagedPayload(runtime,{trip}),prepared=await catalog.commit(trip,null,payload);
 const head=await catalog.setMode(trip,{revision:prepared.revision,sourceRevision:prepared.source.revision,managedRevision:prepared.managed.revision},'active');
 const provenance=createCatalogProvenance(db,{authorizeOwner:async()=>true,validateEvidence:async()=>true});await provenance.bind(trip,{catalogRevision:head.revision,version:head.version,runtimeChecksum:head.runtimeChecksum,sourceRevision:head.source.revision,sourceDigest:head.source.digest,managedRevision:head.managed.revision,managedDigest:head.managed.digest,registryRevision:1,provenanceRevision:null},{feedRevision:'f'.repeat(64),checkedAt:'2026-12-09T00:00:00.000Z',changedAt:'2026-12-08T00:00:00.000Z'});
 const resultStore=createD1Store(db),engine=require('../src/shared-expenses.js')();
 for(const scope of ['quiz']){
  const state=scope==='expenses'?{ledger:engine.initial(trip,runtime.sections.overview.participants),migration:null}:{v:1,rows:[],...(scope==='quiz'?{resultsEpoch:3}:{resetEpoch:2})};
  await resultStore.commit(scope,trip,null,state);db.sqlite.prepare('INSERT INTO app_sync_services VALUES(?,?,?,?,?,?,?,?)').run(trip,scope,'active',await hashJSON(state),'b'.repeat(64),'[]',new Date().toISOString(),new Date().toISOString());
 }
 const h={db,runtime,payload,catalog,owner,resultStore,date,assets:0,google:0};
 h.env={QUIZ_CATALOG_D1:'active',TRAVEL_DB:db,ASSETS:{fetch:async()=>{h.assets++;throw Error('Assets unavailable');}}};
 h.handler=createRuntime({catalogProvider:{load:async()=>{h.google++;throw Error('Google unavailable');}}});
 h.request=(path,options)=>h.handler(new Request('https://travel.test'+path,options),h.env);
 h.get=path=>h.request(path);return h;
}
function journey(name,fn){test(name,async()=>{const h=await fixture();try{await fn(h);}finally{h.db.close();}});}
const catalogPath='/api/trips/example/quiz-catalog',resultPath='/api/trips/example/quiz';
test('independent flag accepts only undefined/inactive/active',()=>{assert.equal(quizCatalogFlag({}),false);assert.equal(quizCatalogFlag({QUIZ_CATALOG_D1:'inactive'}),false);assert.equal(quizCatalogFlag({QUIZ_CATALOG_D1:'active'}),true);for(const value of ['true','Active',true,null,0])assert.throws(()=>quizCatalogFlag({QUIZ_CATALOG_D1:value}));});
journey('active public envelope is exact, complete, canonical and scoped without Google/assets or writes',async h=>{
 const before=h.db.batches.length,response=await h.get(catalogPath),body=await response.json();assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(Object.keys(body).sort(),['v','ok','trip','revision','version','rosterRevision','quiz','bank','participants','digest'].sort());assert.equal(body.v,1);assert.equal(body.ok,true);assert.equal(body.trip,trip);assert.ok(Number.isSafeInteger(body.revision));assert.match(body.version,/^[a-f0-9-]{36}$/);assert.equal(body.rosterRevision,1);assert.deepEqual(body.quiz,h.runtime.sections.overview.quiz);assert.deepEqual(body.bank,h.runtime.sections.quiz);assert.equal(body.quiz.resultsEpoch,3);assert.equal(body.quiz.archivedThemes[0].id,'previous');assert.deepEqual(body.participants.map(p=>[p.id,p.name[0]]),[['bea','Updated Bea'],['alex','Updated Alex']]);const {digest,...unsigned}=body;assert.equal(digest,await managedCatalogDigest(unsigned));assert.equal(h.assets,0);assert.equal(h.google,0);assert.equal(h.db.batches.length,before);for(const text of ['PRIVATE_METADATA','synthetic_book','manifestDigest','unconfirmed','spreadsheet','route','boundRegistryRevision'])assert.ok(!JSON.stringify(body).includes('"'+text+'"'));
});
journey('inactive route returns exact404 before DB/ASSETS/Google and does not activate global reads',async h=>{
 for(const value of [undefined,'inactive']){if(value===undefined)delete h.env.QUIZ_CATALOG_D1;else h.env.QUIZ_CATALOG_D1=value;const n=h.db.queries.length,response=await h.get(catalogPath);assert.equal(response.status,404);assert.deepEqual(await response.json(),{v:1,ok:false,error:'quiz_catalog_inactive'});assert.equal(h.db.queries.length,n);}
 h.env.QUIZ_CATALOG_D1='active';assert.equal((await h.get('/api/trips/example/roster')).status,404);assert.equal((await h.get('/api/registry')).status,404);assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('strict endpoint method/query/hash and invalid flags fail without catalog reads',async h=>{
 for(const path of [catalogPath+'?all=1',catalogPath+'#private'])assert.equal((await h.get(path)).status,400);assert.equal((await h.request(catalogPath,{method:'POST'})).status,400);for(const value of ['true',true,null]){h.env.QUIZ_CATALOG_D1=value;assert.equal((await h.get(catalogPath)).status,503);}assert.equal(h.assets,0);assert.equal(h.google,0);
});
journey('cold quiz results GET/POST use same D1 banks/fingerprints/epoch3 with exact ACK and idempotency',async h=>{
 const loaded=await createQuizCatalog(h.db).load(trip),direct=await(await handleQuiz(new Request('https://travel.test'+resultPath+'?v=2&trip=example'),{trip,store:h.resultStore,config:loaded.runtime})).json();const response=await h.get(resultPath+'?v=2&trip=example'),read=await response.json();assert.deepEqual(read,direct);assert.equal(read.catalog.length,6);const item=read.catalog.find(q=>q.id==='theme-0'),theme={...loaded.catalog.quiz.themes[0],questions:loaded.catalog.quiz.questions,resultsEpoch:3};delete theme.questionIds;assert.equal(item.fingerprint,resultFingerprint(theme));
 const body={v:2,trip,player:'bea',quiz:item.id,fingerprint:item.fingerprint,attempt:crypto.randomUUID(),revision:1,answers:Array.from({length:10},(_,i)=>i%4),submitted:10},post=()=>h.request(resultPath,{method:'POST',headers:{Origin:'https://travel.test'},body:JSON.stringify(body)});const first=await(await post()).json(),state=await h.resultStore.load('quiz',trip),batches=h.db.batches.length;assert.equal(first.ok,true);assert.equal(first.rows[0].best,10);assert.equal(first.ack.attempt,body.attempt);assert.equal(first.ack.revision,1);const replay=await(await post()).json();assert.deepEqual(replay,first);assert.equal(h.db.batches.length,batches);assert.equal(state.state.resultsEpoch,3);assert.equal(state.state.rows.length,1);assert.equal(h.google,0);assert.equal(h.assets,0);
});
journey('stale fingerprint/player never triggers provider forced-refresh or a result write',async h=>{
 const read=await(await h.get(resultPath+'?v=2&trip=example')).json(),base={v:2,trip,player:'bea',quiz:read.catalog[0].id,fingerprint:read.catalog[0].fingerprint,attempt:crypto.randomUUID(),revision:1,answers:Array(10).fill(0),submitted:10},before=await h.resultStore.load('quiz',trip),n=h.db.batches.length;
 for(const body of [{...base,fingerprint:'1:0:0'},{...base,player:'unknown'}]){const reply=await(await h.request(resultPath,{method:'POST',body:JSON.stringify(body)})).json();assert.equal(reply.ok,false);}assert.deepEqual(await h.resultStore.load('quiz',trip),before);assert.equal(h.db.batches.length,n);assert.equal(h.google,0);assert.equal(h.assets,0);
});
journey('discovery v2 retains exactly five old capability flags, services and inactive path behavior',async h=>{
 h.env.ASSETS.fetch=async()=>Response.json({sourceVerified:true,registry:[{key:trip,timezone:'Asia/Tokyo'}],trips:{[trip]:h.runtime}});const before=await(await h.get('/api/sync/config?trip=example&v=2')).json();assert.deepEqual(before.capabilities,{registry:false,content:false,preferences:false,rates:false,weather:false});assert.deepEqual(before.services,{expenses:false,quiz:true,lunch:false,dinner:false});delete h.env.QUIZ_CATALOG_D1;assert.deepEqual(await(await h.get('/api/sync/config?trip=example&v=2')).json(),before);assert.equal((await h.get(catalogPath)).status,404);
});
for(const sql of ["UPDATE managed_catalog_heads SET mode='prepared'","UPDATE managed_catalog_heads SET mode='paused'",'DELETE FROM managed_catalog_heads',"UPDATE registry_head SET mode='prepared'","UPDATE registry_head SET mode='paused'",'DELETE FROM registry_head','DELETE FROM managed_catalog_provenance',"UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'","UPDATE managed_catalog_chunks SET data='corrupt'"])journey('missing/paused/corrupt authority has no fallback: '+sql,async h=>{
 h.db.sqlite.exec(sql);const before=h.db.batches.length;for(const path of [catalogPath,resultPath+'?v=2&trip=example'])assert.equal((await h.get(path)).status,503);assert.equal(h.assets,0);assert.equal(h.google,0);assert.equal(h.db.batches.length,before);
});
journey('only eligible existing trip with a reviewed enabled quiz route may read',async h=>{
 assert.equal((await h.get('/api/trips/unknown/quiz-catalog')).status,503);for(const modify of [s=>s.projection.routes[0].quiz='Disabled',s=>s.projection.routes[0].reviewState='Paused',s=>{s.projection.trips[0].recordType='draft';s.projection.routes=[];s.projection.memberships=[];}]){
 const head=await createRegistryStore(h.db).status(),{snapshot}=await h.owner.readArchiveSnapshot({revision:head.snapshotRevision});modify(snapshot);snapshot.archive.projection=copy(snapshot.projection);snapshot.source.digest=await registryDigest(snapshot.archive);await h.owner.commit(snapshot,{expectedRevision:head.revision});assert.equal((await h.get(catalogPath)).status,503);assert.equal((await h.get(resultPath+'?v=2&trip=example')).status,503);
 }assert.equal(h.assets,0);assert.equal(h.google,0);
});
const driftSQL=['UPDATE registry_head SET revision=revision+1',"UPDATE registry_head SET mode='paused'",'UPDATE managed_catalog_heads SET revision=revision+1',"UPDATE managed_catalog_heads SET mode='paused'","UPDATE managed_catalog_provenance SET checksum='"+'0'.repeat(64)+"'","UPDATE registry_snapshots SET source_hash='"+'0'.repeat(64)+"'"];
journey('final single native snapshot catches every authority drift after all hashing and validation',async h=>{
 for(const sql of driftSQL){h.db.sqlite.exec('SAVEPOINT drift');let count=0;h.db.beforeRead=query=>{if(query.includes('v.checksum AS catalog_checksum')&&++count===2)h.db.sqlite.exec(sql);};try{await assert.rejects(createQuizCatalog(h.db).load(trip),/quiz_catalog_unavailable/);assert.equal(count,2);}finally{h.db.beforeRead=null;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
journey('asynchronous public digest/provenance verifier cannot return mixed authority',async h=>{
 const original=crypto.subtle.digest.bind(crypto.subtle);for(const marker of ['"ok":true','"boundRegistryRevision"'])for(const sql of driftSQL){h.db.sqlite.exec('SAVEPOINT drift');let hit=false;crypto.subtle.digest=async(algorithm,bytes)=>{const hash=await original(algorithm,bytes);if(!hit&&new TextDecoder().decode(bytes).includes(marker)){hit=true;h.db.sqlite.exec(sql);}return hash;};try{await assert.rejects(createQuizCatalog(h.db).load(trip),/quiz_catalog_unavailable/);assert.equal(hit,true);}finally{crypto.subtle.digest=original;h.db.sqlite.exec('ROLLBACK TO drift');h.db.sqlite.exec('RELEASE drift');}}
});
journey('final native snapshot has no later asynchronous validation/read and performs no network/writes',async h=>{
 const native=h.db.prepare,original=crypto.subtle.digest.bind(crypto.subtle),oldFetch=globalThis.fetch;let count=0,final=false;h.db.prepare=sql=>{assert.ok(!final);const statement=native(sql),all=statement.all;statement.all=async function(){const result=await all.call(this);if(sql.includes('v.checksum AS catalog_checksum')&&++count===2)final=true;return result;};return statement;};crypto.subtle.digest=async(...args)=>{assert.ok(!final);return original(...args);};globalThis.fetch=()=>{throw Error('Network forbidden');};const before=h.db.batches.length;try{assert.equal((await createQuizCatalog(h.db).load(trip)).catalog.quiz.resultsEpoch,3);assert.equal(final,true);assert.equal(h.db.batches.length,before);}finally{h.db.prepare=native;crypto.subtle.digest=original;globalThis.fetch=oldFetch;}
});
