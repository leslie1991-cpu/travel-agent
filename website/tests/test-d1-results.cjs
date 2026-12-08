const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const copy=value=>JSON.parse(JSON.stringify(value)),date='2099-01-02',trip='example';
const question=(id,answer)=>({id,answer,question:['Synthetic question','示例问题'],options:[['A','甲'],['B','乙'],['C','丙'],['D','丁']]});
const questions=Array.from({length:10},(_,i)=>question('question-'+i,i%4));
const quiz={id:'mixed',title:['Mixed','综合'],icon:'?',questions};
const meal=kind=>({...kind==='lunch'?{meal:'lunch'}:{},groups:[[['Local','本地'],['alpha','beta'].map(id=>({id,name:'Synthetic '+id,source:'https://example.invalid/'+id}))]]});
const fixture=()=>({sections:{overview:{participants:[{id:'alex'},{id:'bea'}],quiz:copy(quiz)},quiz:{},route:{[date]:{lunch:meal('lunch'),dinner:meal('dinner')}}},aliases:['old-example']});
class Store{
 constructor(){this.data=new Map();this.writes=0;this.onLoad=null;this.beforeCommit=null;this.loseReply=false;}
 key(scope,trip){return scope+'/'+trip;}
 async load(scope,trip){const row=copy(this.data.get(this.key(scope,trip))||null);if(this.onLoad)await this.onLoad(scope,trip);return row;}
 async commit(scope,trip,expected,state){if(this.beforeCommit)await this.beforeCommit(scope,trip,expected,state);const key=this.key(scope,trip),prior=this.data.get(key);if((prior?.revision??null)!==expected)throw Error('stale');const row={revision:prior?prior.revision+1:0,state:copy(state)};this.data.set(key,row);this.writes++;if(this.loseReply){this.loseReply=false;throw Error('Network uncertainty');}return copy(row);}
 seed(scope,rows,resultsEpoch){this.data.set(this.key(scope,trip),{revision:0,state:{v:1,rows:copy(rows),...(resultsEpoch===undefined?{}:{resultsEpoch})}});}
 rows(scope){return copy(this.data.get(this.key(scope,trip))?.state.rows||[]);}
}
const get=(name,params)=>new Request('https://example.invalid/api/trips/'+trip+'/'+name+'?'+new URLSearchParams(params));
const post=(name,body)=>new Request('https://example.invalid/api/trips/'+trip+'/'+name,{method:'POST',body:JSON.stringify(body)});
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
async function main(){
 const {handleQuiz,handleVotes,resultFingerprint}=await import('../worker/results.mjs');let checks=0;
 const legacy=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../quiz-sync/Code.gs'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../dinner-voting/Code.gs'),'utf8'),legacy);
 const run=async(name,fn)=>{await fn();checks++;};
 const qbody=(fingerprint,values={})=>({v:2,trip,player:'alex',quiz:'mixed',fingerprint,attempt:crypto.randomUUID(),revision:1,answers:questions.map((q,i)=>i<3?q.answer:null),submitted:3,...values});
 const vbody=(ballot,values={})=>({v:2,trip,date,player:'alex',fingerprint:ballot.fingerprint,choice:['alpha'],before:0,request:crypto.randomUUID(),...values});
 const qread=async context=>(await handleQuiz(get('quiz',{v:'2',trip}),context)).json();
 const qsave=async(context,body)=>(await handleQuiz(post('quiz',body),context)).json();
 const vread=async context=>(await handleVotes(get('votes/'+context.meal,{v:'2',trip,meal:context.meal}),context)).json();
 const vsave=async(context,body)=>(await handleVotes(post('votes/'+context.meal,body),context)).json();
 await run('quiz fingerprint and server scoring',async()=>{
  const context={trip,config:fixture(),store:new Store()},first=await qread(context),fingerprint=first.catalog[0].fingerprint;
  assert.equal(fingerprint,legacy.qFingerprint(quiz));assert.equal(fingerprint,resultFingerprint(quiz));
  const body=qbody(fingerprint),result=await qsave(context,body);assert.equal(result.ok,true);assert.equal(result.rows[0].best,null);assert.equal(result.rows[0].answered,3);assert.deepEqual(result.ack,{trip,player:'alex',quiz:'mixed',fingerprint,attempt:body.attempt,revision:1,hash:hash(JSON.stringify([fingerprint,body.answers,3]))});
  assert.deepEqual(await qsave(context,body),result);assert.equal(context.store.writes,1);assert.equal((await qsave(context,{...body,answers:[3,...body.answers.slice(1)]})).error,'revision_conflict');
  const complete={...body,revision:2,submitted:10,answers:questions.map(q=>q.answer)};assert.equal((await qsave(context,complete)).rows[0].best,10);assert.equal(context.store.rows('quiz')[0][8],10);
  assert.equal((await qsave(context,{...complete,revision:3,answers:Array(10).fill(0)})).error,'attempt_conflict');
  assert.equal((await qsave(context,{...body,revision:3})).error,'attempt_conflict');
  assert.equal((await qsave(context,{...complete,revision:1})).error,'revision_conflict');
  assert.equal((await qsave(context,{...complete,v:1,revision:1})).ok,true,'Legacy older revisions remain no-op reads');
  const completedAt=context.store.rows('quiz')[0][9];assert.equal((await qsave(context,{...complete,revision:3})).ack.revision,3);assert.equal(context.store.rows('quiz')[0][9],completedAt);
 });
 await run('quiz two devices and uncertain retry',async()=>{
  const context={trip,config:fixture(),store:new Store()},fp=(await qread(context)).catalog[0].fingerprint;
  const a=qbody(fp),b=qbody(fp,{player:'bea'}),results=await Promise.all([qsave(context,a),qsave(context,b)]);assert.ok(results.every(r=>r.ok));assert.equal(context.store.rows('quiz').length,2);assert.equal((await qread(context)).rows.length,2);
  const next=qbody(fp);context.store.loseReply=true;assert.equal((await qsave(context,next)).error,'service_unavailable');const writes=context.store.writes;assert.ok((await qsave(context,next)).ack);assert.equal(context.store.writes,writes);
 });
 await run('quiz current and historical aliases preserved',async()=>{
  const context={trip,config:fixture(),store:new Store()},fp=(await qread(context)).catalog[0].fingerprint,body=qbody(fp);
  await qsave(context,body);const current=context.store.rows('quiz')[0];current[0]='old-example';
  const historical=['old-example','alex','mixed','1:a:b',crypto.randomUUID(),1,10,true,7,'2099-01-01T00:00:00.000Z','a'.repeat(64)],unrelated=['another-trip','someone','other','1:c:d',crypto.randomUUID(),1,10,true,4,'2099-01-01T00:00:00.000Z','b'.repeat(64)];
  context.store.seed('quiz',[current,historical,unrelated]);const read=await qread(context);assert.equal(read.rows.length,1);assert.equal(read.history[0].best,7);
  await qsave(context,{...body,revision:2,submitted:4,answers:questions.map((q,i)=>i<4?q.answer:null)});
  const rows=context.store.rows('quiz');assert.equal(rows[0][0],'old-example');assert.deepEqual(rows.slice(1),[historical,unrelated]);
  const alias=await(await handleQuiz(get('quiz',{v:'2',trip:'old-example'}),context)).json();assert.equal(alias.trip,'old-example');assert.equal(alias.rows.length,1);
  context.config.sections.overview.quiz.title=['Changed','更改'];const changed=await qread(context);assert.equal(changed.rows.length,0);assert.equal(changed.history.length,2);assert.equal((await qsave(context,qbody(fp))).error,'source_changed');
 });
 await run('theme epoch and archived fingerprint parity',async()=>{
  const config=fixture(),primary=config.sections.overview.quiz;primary.themes=[{id:'theme',title:['Theme','主题'],icon:'T',questionIds:questions.map(q=>q.id)}];primary.archivedThemes=[{...primary.themes[0],id:'previous'}];primary.resultsEpoch=2;
  const store=new Store();store.seed('quiz',[],2);const response=await qread({trip,config,store});assert.deepEqual(response.catalog.map(q=>q.id),['theme','previous']);assert.equal(response.catalog[0].fingerprint,legacy.qFingerprint({id:'theme',title:['Theme','主题'],icon:'T',questions,resultsEpoch:2}));
 });
 await run('quiz epoch fences stale catalogs on reads and writes and survives new saves',async()=>{
  const store=new Store(),config=fixture(),context={trip,config,store},old=(await qread(context)).catalog[0].fingerprint;
  store.seed('quiz',[],1);assert.equal((await qread(context)).error,'source_changed');assert.equal((await qsave(context,qbody(old))).error,'source_changed');assert.equal(store.writes,0);
  config.sections.overview.quiz.resultsEpoch=1;const current=await qread(context);assert.equal(current.ok,true);assert.notEqual(current.catalog[0].fingerprint,old);
  assert.equal((await qsave(context,qbody(old))).error,'source_changed');assert.equal((await qsave(context,qbody(current.catalog[0].fingerprint))).ok,true);assert.equal((await store.load('quiz',trip)).state.resultsEpoch,1);
  const missing=new Store();assert.equal((await qread({trip,config,store:missing})).error,'source_changed');
  for(const epoch of [0,-1,1.5,'1',null]){store.seed('quiz',[],epoch);assert.equal((await qread(context)).error,'invalid_results');}
 });
 await run('quiz reset CAS race cannot restore a stale attempt',async()=>{
  const store=new Store(),config=fixture(),context={trip,config,store},fp=(await qread(context)).catalog[0].fingerprint;
  store.seed('quiz',[]);let reset=false;store.beforeCommit=()=>{if(!reset){reset=true;store.data.set(store.key('quiz',trip),{revision:1,state:{v:1,rows:[],resultsEpoch:1}});}};
  assert.equal((await qsave(context,qbody(fp))).error,'source_changed');assert.equal(store.writes,0);assert.deepEqual((await store.load('quiz',trip)).state,{v:1,rows:[],resultsEpoch:1});
 });
 await run('vote scopes reject quiz epoch metadata',async()=>{
  for(const meal of ['lunch','dinner']){const store=new Store(),context={trip,meal,config:fixture(),store};const ballot=(await vread(context)).catalog[0];store.seed('votes-'+meal,[],1);assert.equal((await vread(context)).error,'invalid_votes');assert.equal((await vsave(context,vbody(ballot))).error,'invalid_votes');assert.equal(store.writes,0);}
 });
 await run('quiz rejects malformed and client scoring inputs',async()=>{
  const context={trip,config:fixture(),store:new Store()},fp=(await qread(context)).catalog[0].fingerprint;
  for(const values of [{score:10},{player:'device'},{quiz:'missing'},{revision:0},{submitted:0},{answers:[0]},{attempt:'short'},{trip:'unknown'},{fingerprint:'wrong'}])assert.equal((await qsave(context,qbody(fp,values))).ok,false);
  assert.equal(context.store.writes,0);assert.equal((await(await handleQuiz(get('quiz',{v:'2',trip,extra:'x'}),context)).json()).error,'invalid_request');
  assert.equal((await(await handleQuiz(post('quiz',{...qbody(fp),note:'x'.repeat(8192)}),context)).json()).error,'invalid_request');
  context.config.sections.overview.participants=[{id:'device'}];assert.equal((await qread(context)).error,'invalid_source');
 });
 await run('catalog is rechecked before commit',async()=>{
  const context={trip,config:fixture(),store:new Store()},fp=(await qread(context)).catalog[0].fingerprint;
  context.store.onLoad=()=>{context.config.sections.overview.quiz.title=['Changed','更改'];};assert.equal((await qsave(context,qbody(fp))).error,'source_changed');assert.equal(context.store.writes,0);
 });
 for(const kind of ['lunch','dinner'])await run(kind+' vote protocol, CAS, history and alias parity',async()=>{
  const context={trip,meal:kind,config:fixture(),store:new Store()},ballot=(await vread(context)).catalog[0];
  const legacyFingerprint=legacy.dWithMeal_(kind,()=>legacy.dFingerprint(['alpha','beta']));assert.equal(ballot.fingerprint,legacyFingerprint);
  const body=vbody(ballot,{meal:kind}),first=await vsave(context,body);assert.equal(first.ok,true);assert.equal(first.meal,kind);assert.equal(first.ack.revision,1);assert.deepEqual(first.votes[0].choice,['alpha']);
  assert.deepEqual(await vsave(context,body),first);assert.equal(context.store.writes,1);assert.equal((await vsave(context,{...body,choice:['beta']})).error,'request_conflict');
  assert.equal((await vsave(context,vbody(ballot))).error,'revision_conflict');
  const results=await Promise.all([vsave(context,vbody(ballot,{before:1,choice:['beta']})),vsave(context,vbody(ballot,{before:1,choice:['alpha','beta']}))]);assert.equal(results.filter(r=>r.ok).length,1);assert.equal(results.filter(r=>r.error==='revision_conflict').length,1);
  const secondDevice=await vsave(context,vbody(ballot,{player:'bea'}));assert.equal(secondDevice.votes.length,2);
  const rows=context.store.rows('votes-'+kind);rows[0][0]='old-example';const historical=['old-example',date,'1:a:b','alex','legacy-choice',1,crypto.randomUUID(),'c'.repeat(64),'2099-01-01T00:00:00.000Z'];rows.push(historical);context.store.seed('votes-'+kind,rows);
  const revision=rows[0][5];const withdrawal=await vsave(context,vbody(ballot,{before:revision,choice:[]}));assert.deepEqual(withdrawal.votes.find(v=>v.player==='alex').choice,[]);assert.deepEqual(context.store.rows('votes-'+kind).at(-1),historical);assert.equal(context.store.rows('votes-'+kind)[0][0],'old-example');
  const legacyBody=vbody(ballot,{v:1,choice:'alpha',before:revision+1});assert.deepEqual((await vsave(context,legacyBody)).votes.find(v=>v.player==='alex').choice,['alpha']);
  context.config.sections.route[date][kind].groups[0][1].push({id:'gamma',name:'Gamma',source:'https://example.invalid/gamma'});assert.equal((await vread(context)).votes.length,0);assert.equal((await vsave(context,vbody(ballot,{before:revision+2}))).error,'source_changed');
 });
 await run('meal scopes are independent and legacy derived option IDs match',async()=>{
  const store=new Store(),config=fixture(),lunch={trip,meal:'lunch',config,store},dinner={trip,meal:'dinner',config,store};
  for(const kind of ['lunch','dinner'])for(const place of config.sections.route[date][kind].groups[0][1])delete place.id;
  const l=(await vread(lunch)).catalog[0],d=(await vread(dinner)).catalog[0];assert.notEqual(l.fingerprint,d.fingerprint);assert.deepEqual(d.options,Array.from(legacy.dChoices(config.sections.route[date].dinner)));
  await vsave(lunch,vbody(l,{choice:[l.options[0]]}));await vsave(dinner,vbody(d,{choice:[d.options[1]]}));assert.equal(store.rows('votes-lunch').length,1);assert.equal(store.rows('votes-dinner').length,1);
 });
 await run('vote validation, retries and changed players',async()=>{
  const context={trip,meal:'dinner',config:fixture(),store:new Store()},ballot=(await vread(context)).catalog[0];
  for(const values of [{choice:['alpha','alpha']},{choice:['missing']},{choice:null},{choice:'alpha'},{before:-1},{player:'device'},{meal:'lunch'},{trip:'missing'},{score:10}])assert.equal((await vsave(context,vbody(ballot,values))).ok,false);assert.equal(context.store.writes,0);
  assert.equal((await(await handleVotes(get('votes/dinner',{v:'1',trip}),context)).json()).error,'invalid_request');
  const body=vbody(ballot);context.store.loseReply=true;assert.equal((await vsave(context,body)).error,'service_unavailable');const writes=context.store.writes;assert.ok((await vsave(context,body)).ack);assert.equal(context.store.writes,writes);
  context.store.onLoad=()=>{context.config.sections.overview.participants=[{id:'alex'}];};assert.equal((await vsave(context,vbody(ballot,{player:'bea'}))).error,'source_changed');
 });
 await run('CAS exhaustion and malformed imported result rows fail closed',async()=>{
  const store=new Store(),context={trip,config:fixture(),store},fp=(await qread(context)).catalog[0].fingerprint;store.beforeCommit=()=>{throw Error('stale');};assert.equal((await qsave(context,qbody(fp))).error,'busy');assert.equal(store.writes,0);
  store.beforeCommit=null;store.seed('quiz',[[trip]]);assert.equal((await qread(context)).error,'invalid_results');
  store.seed('votes-dinner',[[trip]]);assert.equal((await vread({...context,meal:'dinner'})).error,'invalid_votes');
 });
 await run('actual D1 SQL integration, devices, CAS and raw-history preservation',async()=>{
  const {createD1Store}=await import('../worker/d1-store.mjs'),{createMockD1}=await import('./helpers/mock-d1.mjs'),db=createMockD1();
  try{
   const store=createD1Store(db),config=fixture(),context={trip,config,store},fp=(await qread(context)).catalog[0].fingerprint;
   const historical=['old-example','alex','mixed','1:a:b',crypto.randomUUID(),1,10,true,8,'2099-01-01T00:00:00.000Z','d'.repeat(64)];
   await store.commit('quiz',trip,null,{v:1,rows:[historical]});
   const a=qbody(fp),b=qbody(fp,{player:'bea'}),answers=await Promise.all([qsave(context,a),qsave(context,b)]);assert.ok(answers.every(result=>result.ok));
   const saved=await store.load('quiz',trip);assert.equal(saved.state.rows.length,3);assert.deepEqual(saved.state.rows[0],historical);assert.equal((await qread(context)).history[0].best,8);
   const before=saved.revision;assert.ok((await qsave(context,a)).ack);assert.equal((await store.load('quiz',trip)).revision,before);
   for(const kind of ['lunch','dinner']){const votes={...context,meal:kind},ballot=(await vread(votes)).catalog[0];assert.ok((await vsave(votes,vbody(ballot,{meal:kind}))).ack);assert.equal((await store.load('votes-'+kind,trip)).state.rows.length,1);}
   assert.equal(await store.load('quiz','another-trip'),null);
  }finally{db.close();}
 });
 await run('meal reset fences old queued and in-flight votes; new votes retain generation',async()=>{
  for(const kind of ['lunch','dinner']){
   const store=new Store(),context={trip,config:fixture(),store,meal:kind},scope='votes-'+kind,ballot=(await vread(context)).catalog[0];
   store.data.set(store.key(scope,trip),{revision:7,state:{v:1,rows:[],resetEpoch:100}});
   const read=await vread(context);assert.equal(read.resetEpoch,100);assert.deepEqual(read.votes,[]);
   assert.equal((await vsave(context,vbody(ballot,{meal:kind}))).error,'reset_required');assert.equal(store.writes,0);
   const current=vbody(ballot,{meal:kind,resetEpoch:100});assert.equal((await vsave(context,current)).ok,true);assert.equal((await store.load(scope,trip)).state.resetEpoch,100);assert.equal((await vsave(context,current)).resetEpoch,100);
   let reset=false;store.beforeCommit=()=>{if(!reset){reset=true;const old=store.data.get(store.key(scope,trip));store.data.set(store.key(scope,trip),{revision:old.revision+1,state:{v:1,rows:[],resetEpoch:101}});}};
   assert.equal((await vsave(context,vbody(ballot,{meal:kind,resetEpoch:100,player:'bea'}))).error,'reset_required');assert.deepEqual((await store.load(scope,trip)).state,{v:1,rows:[],resetEpoch:101});
  }
 });
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../worker/results.mjs'),'utf8'),/SpreadsheetApp|fetch\(|eval\(|new Function/);
 console.log('D1 quiz/vote results: '+checks+' journeys passed (protocol parity, server scoring, two devices, CAS/retries, source changes, aliases and raw history).');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
