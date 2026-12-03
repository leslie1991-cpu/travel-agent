// HTTP integration of the actual demo transport. No browser/Google claims.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {dummy}=require('../scripts/trip-workbook-dummy.cjs'),users=require('../scripts/registry-users.cjs'),{prepare}=require('../scripts/table-schedule-demo.cjs'),{create}=require('../scripts/serve-schedule-demo.cjs');
(async()=>{
 const s=users.stage(dummy().tabs),now=new Date().toISOString(),e=prepare({v:1,trip:'demo',tabs:s.tabs,sharedProfiles:s.shared,retrievedAt:now});
 e.tabs['Trip setup'].find(r=>r[0]==='Source format')[1]='trip-tables-preview-1';
 e.tabs['Plan origins']=[['Event ID','Original day'],...e.tabs.Plan.slice(1).map(r=>[r[12],r[0]])];
 const directory=path.resolve(__dirname,'../.private/tests/schedule-http-'+process.pid),app=create(e,{port:0,directory});await app.listen();
 try{
  const origin='http://127.0.0.1:'+app.server.address().port,endpoint=origin+'/__schedule';
  const page=await(await fetch(origin+'/demo/')).text();assert.match(page,/schedule-preview-config/);assert.match(page,/preview only, not saved to Sheets/);assert.match(page,/function timedStop/);
  const initial=await(await fetch(endpoint+'/model')).json();assert.equal(initial.mode,'local-rehearsal');assert.equal(initial.model.plan.length,37);
  const request={v:1,trip:'demo',attempt:'http-synthetic-attempt-0001',before:initial.model.sourceRevision,action:{kind:'apply',operations:[{id:'event-1-6-all',kind:'time',date:'2099-04-01',start:'19:00',minutes:60}]}};
  const post=(payload,token=app.token)=>fetch(endpoint+'/apply',{method:'POST',headers:{'Content-Type':'application/json','X-Schedule-Preview':token,Origin:origin},body:JSON.stringify(payload)});
  assert.equal((await post(request,'wrong-token')).status,409,'Cross-origin/untrusted writes rejected');
  const choiceRequest={trip:'demo',id:'event-1-6-all',minutes:1,before:initial.model.sourceRevision};
  const choiceResponse=await fetch(endpoint+'/choices',{method:'POST',headers:{'Content-Type':'application/json','X-Schedule-Preview':app.token,Origin:origin},body:JSON.stringify(choiceRequest)});
  assert.equal(choiceResponse.status,200);const choices=await choiceResponse.json();assert.equal(choices.minutes,1);assert.equal(choices.dates.length,1);assert.ok(choices.dates[0].times.includes('18:00'));
  assert.equal(app.response().model.sourceRevision,initial.model.sourceRevision);assert.equal(app.response().model.history.length,0,'Reading choices is not a save');
  const staleChoices=await fetch(endpoint+'/choices',{method:'POST',headers:{'Content-Type':'application/json','X-Schedule-Preview':app.token,Origin:origin},body:JSON.stringify({...choiceRequest,before:'0'.repeat(64)})});assert.equal(staleChoices.status,409);

  let r=await post(request);assert.equal(r.status,200);const saved=await r.json();assert.equal(saved.model.plan.find(p=>p.id==='event-1-7-all').start,'20:15');
  assert.equal((await post(request)).status,200,'Exact retry succeeds once');assert.equal(app.response().model.history.length,1);
  assert.equal((await post({...request,attempt:'http-synthetic-stale-0001'})).status,409,'Stale source rejected');
  const undo={v:1,trip:'demo',attempt:'http-synthetic-undo-00001',before:saved.model.sourceRevision,action:{kind:'undo',transaction:request.attempt}};
  r=await post(undo);assert.equal(r.status,200);assert.equal((await r.json()).model.plan.find(p=>p.id==='event-1-6-all').start,'18:00');
  assert.equal(await new Promise((resolve,reject)=>require('node:http').get(origin+'/__schedule/model',{headers:{Host:'evil.invalid'}},r=>{r.resume();resolve(r.statusCode);}).on('error',reject)),403);
  console.log('Actual demo HTTP: page/config, public model, origin/token checks, coordinated dinner/return preview, retry, stale rejection and Undo passed. No Sheets write or visual QA performed.');
 }finally{await new Promise(resolve=>app.server.close(resolve));fs.rmSync(directory,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
