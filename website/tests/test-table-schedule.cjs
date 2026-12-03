const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {dummy}=require('../scripts/trip-workbook-dummy.cjs'),registry=require('../scripts/registry-users.cjs'),api=require('../scripts/table-schedule.cjs'),{patch}=require('../scripts/schedule-transactions.cjs');
const staged=registry.stage(dummy().tabs);staged.tabs['Plan origins']=[['Event ID','Original day'],...staged.tabs.Plan.slice(1).map(r=>[r[12],r[0]])];
staged.tabs['Trip setup'].find(r=>r[0]==='Source format')[1]='trip-tables-preview-1';
const now=Date.parse('2026-12-03T00:00:00Z');
function fixture(){return require('../scripts/table-schedule-demo.cjs').prepare({v:1,trip:'demo',tabs:staged.tabs,sharedProfiles:staged.shared,retrievedAt:new Date(now).toISOString()},new Date(now).toISOString());}
const adapter=api.factory(now),e=fixture(),rows=api.encode(e),base=JSON.stringify(e),describe=adapter.describe(rows);
assert.throws(()=>api.factory(now,{publicFlightDetails:false}).describe(rows),'Flight disclosure requires explicit service policy');
assert.equal(describe.plan.length,37);assert.equal(describe.evidence,'synthetic-demo');assert.ok(describe.fixed.includes('event-3-2-parents'));
function apply(rows,ops){const result=adapter.prepare(rows,ops),next=patch(rows,result.writes);adapter.validate(rows,next);return next;}
const operation=(id,date,start,minutes)=>({id,kind:'time',date,start,minutes});
const short=apply(rows,[operation('event-1-4-all','2099-04-01','12:30',60)]);assert.equal(adapter.describe(short).plan.find(s=>s.id==='event-1-4-all').minutes,60);assert.equal(adapter.describe(short).stops.find(s=>s.id==='event-1-4-all').mealException.length,0,'Shortening a meal needs no special exception');
for(const minutes of [15,30,44]){const changed=apply(rows,[operation('event-1-4-all','2099-04-01','12:30',minutes)]);assert.equal(adapter.describe(changed).plan.find(s=>s.id==='event-1-4-all').minutes,minutes);}
for(const minutes of [120,180]){const changed=apply(rows,[operation('event-4-2-all','2099-04-04','11:00',minutes)]);assert.equal(adapter.describe(changed).plan.find(s=>s.id==='event-4-2-all').minutes,minutes);}
let next=apply(rows,[operation('event-1-6-all','2099-04-01','19:00',90)]),model=adapter.describe(next);
assert.equal(model.plan.find(p=>p.id==='event-1-7-all').start,'20:45','Dinner return follows with its original travel allowance');
for(const minutes of [30,60,120,180]){const changed=apply(rows,[operation('event-1-6-all','2099-04-01','18:00',minutes)]),p=adapter.describe(changed).plan;assert.equal(p.find(s=>s.id==='event-1-6-all').minutes,minutes);const expected=18*60+minutes+15;assert.equal(p.find(s=>s.id==='event-1-7-all').start,String(Math.floor(expected/60)).padStart(2,'0')+':'+String(expected%60).padStart(2,'0'));}
assert.ok(describe.plan.filter(p=>['lunch','dinner'].includes(describe.stops.find(s=>s.id===p.id).sourceKind)).every(p=>p.minutes===90),'Unedited meals keep the 90-minute default');
next=apply(rows,[{id:'event-1-5-all',kind:'skip'}]);assert.ok(adapter.describe(next).plan.find(p=>p.id==='event-1-5-all').skipped);assert.equal(next.length,rows.length);
next=apply(next,[{id:'event-1-5-all',kind:'restore'}]);assert.ok(!adapter.describe(next).plan.find(p=>p.id==='event-1-5-all').skipped);
next=apply(rows,[operation('event-1-5-all','2099-04-02','16:15',60)]);assert.equal(adapter.describe(next).plan.find(p=>p.id==='event-1-5-all').date,'2099-04-02');
assert.equal(api.decode(next).tabs['Plan origins'].find(r=>r[0]==='event-1-5-all')[1],'day-1');
next=apply(next,[operation('event-1-5-all','2099-04-01','16:00',60)]);assert.equal(adapter.describe(next).plan.find(p=>p.id==='event-1-5-all').date,'2099-04-01','Moves work in both directions');
for(const ops of [
 [operation('event-1-1-all','2099-04-01','10:00',120)],
 [operation('event-1-2-all','2099-04-01','11:45',45)],
 [{id:'event-1-4-all',kind:'skip'}],
 [{id:'event-1-3-all',kind:'skip'}],
 [operation('event-1-6-all','2099-04-02','18:00',90)],
 [operation('event-1-4-all','2099-04-01','12:30',0)],
 [operation('event-1-5-all','2099-04-03','16:00',60)],
 [operation('event-1-5-all','2099-04-01','12:45',60)],
 [operation('event-1-5-all','2099-04-01','22:00',60)],
 [operation('event-3-2-parents','2099-04-03','11:00',60)],
 [{id:'event-1-7-all',kind:'skip'}],
 [operation('event-1-6-all','2099-04-01','22:00',90)],
])assert.throws(()=>apply(rows,ops));
assert.throws(()=>api.factory(now+8*86400000).describe(rows),/expired/);
const immutable=structuredClone(rows);immutable[1][7]='replacement content';assert.throws(()=>adapter.validate(rows,immutable),/Immutable/);
const sourceChange=fixture();sourceChange.tabs.Places[1][0]='Updated place';assert.notEqual(api.digest(api.encode(sourceChange)),api.digest(rows),'Source edits invalidate the complete schedule revision');
assert.equal(JSON.stringify(e),base,'Preparation does not mutate its source');
const choiceRows=JSON.stringify(rows),suggestions=api.choices(rows,'event-1-5-all',60,now);
assert.equal(suggestions.sourceRevision,api.digest(rows));assert.equal(suggestions.dates.length,4);
assert.ok(suggestions.dates.filter(d=>d.blocked==='city').length===2,'Days outside the city stay remain visible with a reason');
for(const day of suggestions.dates.filter(d=>d.times.length))for(const start of [day.times[0],day.times.at(-1)]){if(start===describe.plan.find(p=>p.id==='event-1-5-all').start&&day.date==='2099-04-01')continue;apply(rows,[operation('event-1-5-all',day.date,start,60)]);}
assert.ok(suggestions.dates.every(d=>!d.times.includes('03:00')),'Impossible clock times are never offered');
assert.equal(JSON.stringify(rows),choiceRows,'Reading available choices cannot change source or history');
assert.throws(()=>api.choices(rows,'event-1-1-all',60,now),/read-only/);
assert.throws(()=>api.choices(rows,'event-1-5-all',0,now),/positive/);

// Reuse the same durable coordinator semantics as the Google service.
const state={rows:structuredClone(rows),history:[],commits:0};const storage={guard(){},read:()=>structuredClone(state.rows),history:()=>structuredClone(state.history),prepare:r=>state.history.push(structuredClone(r)),abort:r=>{state.history.find(v=>v.id===r.id).state='aborted';},assertLiteral(){},commit:r=>{state.rows=patch(state.rows,r.writes);state.history.find(v=>v.id===r.id).state='committed';state.commits++;}};
const request={v:1,trip:'demo',attempt:'demo-rehearsal-attempt-1',before:api.digest(rows),action:{kind:'apply',operations:[operation('event-1-6-all','2099-04-01','19:00',60)]}};
const ack=api.run(storage,adapter,request,'synthetic-editor',new Date(now).toISOString());assert.equal(ack.status,'committed');api.run(storage,adapter,request,'synthetic-editor');assert.equal(state.commits,1,'Retry is idempotent');
api.run(storage,adapter,{v:1,trip:'demo',attempt:'demo-rehearsal-undo-0001',before:api.digest(state.rows),action:{kind:'undo',transaction:request.attempt}},'synthetic-editor');assert.deepEqual(state.rows,rows,'Undo restores all dependent times and order together');
assert.throws(()=>api.run(storage,adapter,{...request,attempt:'demo-stale-attempt-0001',before:'0'.repeat(64)},'synthetic-editor'),/Source changed/);
const source=fs.readFileSync(path.resolve(__dirname,'../src/index.html'),'utf8');assert.match(source,/sourceId:dinner.id,type:'Food'/);assert.match(source,/data-event-id/);
const js=fs.readFileSync(path.resolve(__dirname,'../src/schedule-preview.js'),'utf8');assert.match(js,/Apply to preview/);assert.match(js,/Not saved to Sheets/);assert.doesNotMatch(js,/save.textContent=tr\('Save to Sheets'/);assert.match(js,/model.mode|mode!=='local-rehearsal'/);assert.match(js,/scheduleSignature===signature/,'Observer must settle rather than endlessly replace controls');
console.log('Normalized scheduling: source revisions, meal/fixed locks, city/stay windows, skip/restore, bidirectional moves, dependent return, retained origins, immutable content, idempotency, conflict and Undo passed. Google activation/browser QA not established.');
