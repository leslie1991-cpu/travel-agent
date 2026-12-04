// Normalized Plan adapter. Every scheduling dependency participates in the revision.
const assert=require('node:assert/strict');
const contract=require('./trip-template-contract.cjs');
const kernel=require('./schedule-constraints.cjs');
const tx=require('./schedule-transactions.cjs');
const {digest}=require('./itinerary-diff.cjs');
const clone=v=>JSON.parse(JSON.stringify(v));
const clock=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const headers={
 'Meal exceptions':['Event ID','Reason','原因','Evidence status','Source URL'],
 'Schedule days':['Day ID','Start','End','Start place','End place'],
 'Schedule policy':['Setting','Value'],
 'Schedule followers':['Event ID','Follows','Gap minutes'],
};
function encode(envelope){
 const context=clone(envelope);delete context.retrievedAt;delete context.tabs.Plan;
 // Evaluated view/formula output is not a scheduling authority.
 for(const name of contract.derivedTables)delete context.tabs[name];
 if(context.tabs.Participants)delete context.tabs.People;
 return [...clone(envelope.tabs.Plan),['schedule-context-v1',JSON.stringify(context)]];
}
function decode(rows){
 assert.equal(rows.at(-1)?.[0],'schedule-context-v1','Scheduling context unavailable');
 const e=JSON.parse(rows.at(-1)[1]);e.tabs.Plan=clone(rows.slice(0,-1));
 // Reader validates headers of derived views, never their cached cell values.
 const views=require('./trip-workbook-demo.cjs').demo().tabs;
 for(const name of contract.derivedTables)e.tabs[name]=views[name];
 e.retrievedAt=new Date().toISOString();return e;
}
function model(rows,now=Date.now()){
 const e=decode(rows),input=contract.inspect(e.tabs,{sharedProfiles:e.sharedProfiles}),m=input.model;
 for(const [name,h]of Object.entries(headers).filter(([name])=>name!=='Meal exceptions'||e.tabs[name]))assert.deepEqual(e.tabs[name]?.[0],h,'Scheduling table unavailable: '+name);
 const policy=new Map(e.tabs['Schedule policy'].slice(1));
 assert.equal(policy.size,e.tabs['Schedule policy'].length-1,'Duplicate schedule policy');
 assert.deepEqual([...policy.keys()].sort(),['Evidence','Valid until','Verified at']);
 // This contract is intentionally dummy-only. Synthetic constraints never authorize real trips.
 assert.equal(e.trip,'demo','Normalized scheduling is not activated for real trips');
 assert.equal(policy.get('Evidence'),'synthetic-demo','Fictional constraints must be explicit');
 const byDay=new Map(m.tables.Days.map(d=>[d['Day ID'],d])),byEvent=new Map(m.events.map(s=>[s['Event ID'],s]));
 const days=e.tabs['Schedule days'].slice(1).map(([id,start,end,from,to])=>{
  const d=byDay.get(id);assert.ok(d,'Unknown scheduling day');
  const places=new Set(m.tables.Places.map(p=>p['Place ID']));assert.ok(places.has(from)&&places.has(to),'Unknown scheduling endpoint');
  return {date:d.Date,city:d['City ID'],start,end,startPoint:'start-'+id,endPoint:'end-'+id,from,to};
 });
 assert.equal(days.length,byDay.size,'Every day needs endpoints');
 const followers=e.tabs['Schedule followers'].slice(1).map(([id,parent,gap])=>{
  const child=byEvent.get(id),anchor=byEvent.get(parent);assert.ok(child?.Kind==='hotel_return'&&anchor?.Kind==='dinner'&&child.Party==='all'&&anchor.Party==='all','Only same-day dinner return followers supported');
  assert.ok(child['Day ID']===anchor['Day ID'],'Follower leaves meal day');
  const n=Number(gap);assert.ok(Number.isSafeInteger(n)&&n>=0&&n<1440,'Invalid return gap');
  assert.equal(clock(child.start)-clock(anchor.start)-anchor.minutes,n,'Dinner return timing disagrees');return {id,parent,gap:n};
 });
 assert.equal(new Set(followers.map(f=>f.id)).size,followers.length,'Duplicate follower');
 const availability=e.tabs.Availability.slice(1),sources=new Set(),exceptions=new Map();
 for(const [id,en,zh,status,url]of e.tabs['Meal exceptions']?.slice(1)??[]){assert.equal(byEvent.get(id)?.Kind,'lunch','Meal exception needs a retained lunch');assert.ok([en,zh].every(s=>typeof s==='string'&&s.trim()),'Short lunch needs bilingual context');assert.equal(status,'synthetic','Demo meal exception must be synthetic');sources.add(url);exceptions.set(id,[en,zh]);}
 const stops=m.events.map(s=>{
  const windows=availability.filter(a=>a[0]===s['Event ID']);assert.ok(windows.length,'Missing availability: '+s['Event ID']);
  const minimum=new Set(windows.map(w=>Number(w[4])));assert.equal(minimum.size,1,'Inconsistent minimum');
  for(const w of windows){assert.equal(w[6],'synthetic','Demo window must be explicitly synthetic');sources.add(w[7]);assert.equal(w[8],policy.get('Verified at'),'Constraint evidence timestamp mismatch');assert.ok(['yes','no'].includes(w[5]),'Invalid movable state');}
  const canEdit=s.Party==='all'&&['attraction','rest','lunch','dinner'].includes(s.Kind)&&windows.every(w=>w[5]==='yes');
  const kind=canEdit?(s.Kind==='lunch'||s.Kind==='dinner'?s.Kind:'flexible'):followers.some(f=>f.id===s['Event ID'])?'flexible':'fixed';
  return {id:s['Event ID'],city:byDay.get(s['Day ID'])['City ID'],kind,minimumMinutes:[...minimum][0],mealException:exceptions.get(s['Event ID'])??[],...(s.Party==='all'?{}:{parallelGroup:s.Party}),windows:windows.map(w=>({date:w[1],start:w[2],end:time(clock(w[3])+Number(w[4]))})),canEdit,sourceKind:s.Kind};
 });
 const travel=new Map();for(const [from,to,day,minutes,mode,status,url]of e.tabs['Travel links'].slice(1)){
  assert.equal(status,'synthetic','Demo route must be explicitly synthetic');sources.add(url);const n=Number(minutes);assert.ok(Number.isSafeInteger(n)&&n>=0&&n<1440,'Invalid travel allowance');travel.set(JSON.stringify([day,from,to]),n);
 }
 const flight=new Map(m.tables.Flights.map(f=>[f['Flight ID'],f]));
 const endPlace=s=>s['Flight ID']?flight.get(s['Flight ID'])['To place']:s['Place ID'];
 const beginPlace=s=>s['Flight ID']?flight.get(s['Flight ID'])['From place']:s['Place ID'];
 const links=[];
 for(const d of days){
  const dayId=m.tables.Days.find(v=>v.Date===d.date)['Day ID'];
  const nodes=[{id:d.startPoint,end:d.from},...m.events.filter(s=>stops.find(r=>r.id===s['Event ID']).windows.some(w=>w.date===d.date)).map(s=>({id:s['Event ID'],end:endPlace(s)}))];
  const targets=[...m.events.filter(s=>stops.find(r=>r.id===s['Event ID']).windows.some(w=>w.date===d.date)).map(s=>({id:s['Event ID'],begin:beginPlace(s),allow:['transfer','hotel_return'].includes(s.Kind)?s.minutes:0})),{id:d.endPoint,begin:d.to,allow:0}];
  for(const a of nodes)for(const b of targets){if(a.id===b.id)continue;const n=a.end===b.begin?0:travel.get(JSON.stringify([dayId,a.end,b.begin]));if(n!==undefined)links.push({date:d.date,from:a.id,to:b.id,minutes:Math.max(0,n-b.allow)});}
 }
 const rules={v:1,verifiedAt:policy.get('Verified at'),validUntil:policy.get('Valid until'),sources:[...sources],days:days.map(({from,to,...d})=>d),stops:stops.map(({canEdit,sourceKind,...s})=>s),links};
 const plan=m.events.map(s=>({id:s['Event ID'],date:s.date,start:s.start,minutes:s.minutes,skipped:['skipped','deferred'].includes(s.State)}));
 kernel.validatePlan(plan,rules,now);
 return {input,e,rules,plan,stops,followers};
}
// Read-only choices use the same whole-plan checks as Apply; no transaction/history write.
function choices(rows,id,minutes,now=Date.now()){
 const v=model(rows,now),rule=v.stops.find(s=>s.id===id),original=v.plan.find(p=>p.id===id);
 assert.ok(rule?.canEdit,'Fixed arrangement is read-only');
 assert.ok(Number.isSafeInteger(minutes)&&minutes>0&&minutes<1440,'Enter a positive whole-minute duration');
 const dates=v.rules.days.filter(d=>rule.sourceKind==='attraction'||d.date===original.date).map(day=>{
  const windows=rule.windows.filter(w=>w.date===day.date),times=[];
  if(!windows.length)return {date:day.date,times,blocked:'city'};
  if(minutes<rule.minimumMinutes)return {date:day.date,times,blocked:'duration'};
  const plan=clone(v.plan),stop=plan.find(p=>p.id===id);Object.assign(stop,{date:day.date,minutes,skipped:false});
  for(let n=0;n<1440;n++){
   if(!windows.some(w=>clock(w.start)<=n&&n+minutes<=clock(w.end)))continue;
   stop.start=time(n);let fits=true;
   for(const f of v.followers.filter(f=>f.parent===id)){const child=plan.find(p=>p.id===f.id),start=n+minutes+f.gap;if(start>=1440){fits=false;break;}child.start=time(start);}
   if(!fits)continue;
   try{kernel.validatePlan(plan,v.rules,now);times.push(stop.start);}catch(error){if(error.code!=='ERR_ASSERTION')throw error;}
  }
  return {date:day.date,times,blocked:times.length?null:'conflict'};
 });
 return {v:1,trip:v.e.trip,id,minutes,sourceRevision:digest(rows),dates};
}
function factory(now=Date.now(),{publicFlightDetails=true}={}){
 const full=rows=>require('./table-feed.cjs').read(decode(rows),{publicFlightDetails});
 const validate=(before,after)=>{
  const a=model(before,now),b=model(after,now);const sourceBefore=full(before),sourceAfter=full(after);require('./table-feed.cjs').preserve(sourceBefore.source,sourceAfter.source);assert.equal(before.length,after.length,'Every Plan record must remain');
  assert.equal(before.at(-1)[1],after.at(-1)[1],'Scheduling dependencies changed');
  for(let r=0;r<before.length-1;r++)for(let c=0;c<13;c++)if(![0,1,2,6,9].includes(c))assert.deepEqual(before[r][c]??'',after[r][c]??'','Immutable Plan field changed');
  for(const s of a.plan){const next=b.plan.find(p=>p.id===s.id),rule=a.stops.find(p=>p.id===s.id);
   if(!rule.canEdit&&!a.followers.some(f=>f.id===s.id))assert.deepEqual(next,s,'Fixed arrangement changed');
   if(rule.sourceKind!=='attraction'){assert.equal(next.date,s.date,'Meals/rest remain on their day');assert.equal(next.skipped,s.skipped,'Only attractions skip');}
  }
  for(const f of b.followers){const child=b.plan.find(p=>p.id===f.id),parent=b.plan.find(p=>p.id===f.parent);assert.equal(clock(child.start)-clock(parent.start)-parent.minutes,f.gap,'Return must follow dinner');}
  return b;
 };
 return {
  describe(rows){const v=model(rows,now);full(rows);return {v:1,trip:v.e.trip,mode:'flexible',evidence:'synthetic-demo',sourceRevision:digest(rows),plan:v.plan,stops:v.stops.map(s=>({...s,title:(()=>{const e=v.input.model.events.find(e=>e['Event ID']===s.id),p=v.input.model.tables.Places.find(p=>p['Place ID']===e['Place ID']);return p?[p.Name,p['名称']]:[e['Flight ID'],e['Flight ID']];})()})),fixed:v.stops.filter(s=>!s.canEdit).map(s=>s.id),history:[]};},
  prepare(rows,operations){
   const v=model(rows,now),expanded=clone(operations);
   for(const op of operations){const rule=v.stops.find(s=>s.id===op.id),prior=v.plan.find(s=>s.id===op.id);assert.ok(rule?.canEdit,'Fixed booking, transfer or split-party stop is read-only');
    if(op.kind!=='time')assert.equal(rule.sourceKind,'attraction','Only attractions skip/restore');
    else if(rule.sourceKind!=='attraction')assert.equal(op.date,prior.date,'Meals/rest remain on their day');
    if(op.kind==='time')for(const f of v.followers.filter(f=>f.parent===op.id)){const p=v.plan.find(s=>s.id===f.id);const n=clock(op.start)+op.minutes+f.gap;assert.ok(n<1440,'Return crosses midnight');expanded.push({id:f.id,kind:'time',date:p.date,start:time(n),minutes:p.minutes});}
   }
   const result=kernel.prepare(v.plan,v.rules,{v:1,before:digest({plan:v.plan,rules:v.rules}),operations:expanded},now),next=clone(rows),dayIds=new Map(v.input.model.tables.Days.map(d=>[d.Date,d['Day ID']]));
   for(const p of result.plan){const r=next.findIndex(row=>row[12]===p.id),s=v.input.model.events.find(s=>s['Event ID']===p.id);next[r][0]=dayIds.get(p.date);if(!s['Flight ID']){next[r][1]=p.start;next[r][2]=String(p.minutes);}if(p.skipped!==['skipped','deferred'].includes(s.State))next[r][6]=p.skipped?'skipped':(v.e.tabs.Availability.some(w=>w[0]===p.id&&w[9]?.includes('Optional'))?'optional':'scheduled');}
   for(const day of new Set(result.plan.map(p=>p.date))){const originalOrder=p=>Number(next[next.findIndex(row=>row[12]===p.id)][9]),items=result.plan.filter(p=>p.date===day),sorted=items.slice().sort((a,b)=>clock(a.start)-clock(b.start)||originalOrder(a)-originalOrder(b)||a.id.localeCompare(b.id)),current=items.slice().sort((a,b)=>originalOrder(a)-originalOrder(b));if(new Set(items.map(originalOrder)).size!==items.length||JSON.stringify(sorted.map(p=>p.id))!==JSON.stringify(current.map(p=>p.id)))sorted.forEach((p,i)=>{next[next.findIndex(row=>row[12]===p.id)][9]=String((i+1)*10);});}
   const writes=[];for(let r=1;r<rows.length-1;r++)for(const c of [0,1,2,6,9])if(digest(rows[r][c]??'')!==digest(next[r][c]??''))writes.push({row:r,column:c,before:rows[r][c]??'',value:next[r][c]??''});
   assert.ok(writes.length,'No scheduling changes');validate(rows,next);return {writes};
  },validate,validateUndo:validate,
 };
}
// Validated public snapshot for the authenticated synthetic-demo read bridge.
// Reuse the original compiler; never return the source envelope or raw tables.
function publicSnapshot(rows,{now=Date.now(),publicFlightDetails=false}={}){
 const envelope=decode(rows);assert.equal(envelope.trip,'demo','Only the synthetic demo snapshot is supported');
 envelope.retrievedAt=new Date(now).toISOString();
 const validated=require('./table-feed.cjs').read(envelope,{publicFlightDetails}),input=contract.inspect(envelope.tabs,{sharedProfiles:envelope.sharedProfiles});
 const compiled=require('./compile-trip-workbook.cjs').compile(input.base,{retrievedAt:envelope.retrievedAt,coordinates:input.coordinates,origins:input.origins,backupOptions:input.backupOptions,lunchChoices:input.lunchChoices,foodShortlist:input.foodShortlist,flightServices:input.flightServices});
 assert.equal(digest(compiled.data.trips.demo),digest(validated.data),'Public snapshot compiler disagrees with validated source');
 require('./privacy-check.cjs').checkPrivacy(compiled.data,{includePublicFlightDetails:publicFlightDetails});
 const described=factory(now,{publicFlightDetails}).describe(rows);
 return {v:1,trip:'demo',data:compiled.data,model:described,sourceRevision:digest(rows),checkedAt:envelope.retrievedAt};
}
module.exports={headers,encode,decode,model,choices,factory,publicSnapshot,run:tx.run,cancel:tx.cancel,validRecord:tx.validRecord,digest};
