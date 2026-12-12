const assert=require('node:assert/strict');
const {digest}=require('./itinerary-diff.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
function exact(value,fields){
  assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'Expected scheduling object');
  assert.deepEqual(Object.keys(value).sort(),fields.slice().sort(),'Unexpected or missing scheduling fields');
}
function id(value){assert.match(value??'',/^[a-z][a-z0-9-]{0,79}$/,'Expected stable scheduling ID');}
function date(value){assert.match(value??'',/^\d{4}-\d\d-\d\d$/,'Expected scheduling date');assert.equal(new Date(value).toISOString().slice(0,10),value,'Invalid scheduling date');}
function clock(value){assert.match(value??'',/^(?:[01]\d|2[0-3]):[0-5]\d$/,'Expected scheduling HH:MM');return Number(value.slice(0,2))*60+Number(value.slice(3));}
function positive(value){assert.ok(Number.isSafeInteger(value)&&value>0&&value<1440,'Invalid scheduling duration');}
function timestamp(value){assert.match(value??'',/^\d{4}-\d\d-\d\dT.*Z$/,'Expected scheduling UTC timestamp');assert.ok(Number.isFinite(Date.parse(value)),'Invalid scheduling UTC timestamp');}
function unique(items,key){assert.equal(new Set(items.map(key)).size,items.length,'Duplicate scheduling identity');}
function planning(rules){return rules?.v===2&&rules.mode==='planning';}
function referenceAt(rules){return planning(rules)?rules.preparedAt:rules.verifiedAt;}
function inCity(day,city){return day.city===city||(planningDay(day)&&day.allowedCities.includes(city));}
function planningDay(day){return Array.isArray(day.allowedCities);}
function validate(rules){
  const planned=planning(rules);
  exact(rules,planned?['v','mode','preparedAt','validUntil','sources','days','stops','links',...(Object.hasOwn(rules,'containedMeals')?['containedMeals']:[])]:['v','verifiedAt','validUntil','sources','days','stops','links']);assert.ok(planned||rules.v===1,'Unknown scheduling contract');
  timestamp(referenceAt(rules));timestamp(rules.validUntil);assert.ok(Date.parse(rules.validUntil)>Date.parse(referenceAt(rules)),'Invalid scheduling evidence window');
  assert.ok(Array.isArray(rules.sources)&&rules.sources.length>0&&rules.sources.length<=100,'Scheduling needs source evidence');
  for(const source of rules.sources){const url=new URL(source);assert.ok(url.protocol==='https:'&&!url.username&&!url.password,'Expected HTTPS scheduling source');}
  for(const name of ['days','stops','links'])assert.ok(Array.isArray(rules[name])&&rules[name].length>0&&rules[name].length<=2000,'Incomplete scheduling constraints');
  unique(rules.days,day=>day.date);unique(rules.stops,stop=>stop.id);unique(rules.links,link=>JSON.stringify([link.date,link.from,link.to]));
  for(const day of rules.days){exact(day,['date','city','start','end','startPoint','endPoint',...(planned&&Object.hasOwn(day,'allowedCities')?['allowedCities']:[])]);date(day.date);id(day.city);if(Object.hasOwn(day,'allowedCities')){assert.ok(planned&&Array.isArray(day.allowedCities)&&day.allowedCities.length>0&&day.allowedCities.length<=20,'Invalid planning cities');day.allowedCities.forEach(id);unique(day.allowedCities,x=>x);assert.ok(day.allowedCities.includes(day.city),'Planning cities must include overnight base');}id(day.startPoint);id(day.endPoint);assert.ok(clock(day.end)>clock(day.start),'Invalid scheduling day bounds');}
  assert.ok(rules.days.every(day=>!rules.stops.some(stop=>stop.id===day.startPoint||stop.id===day.endPoint)),'Scheduling endpoints must differ from stop IDs');
  for(const stop of rules.stops){
    exact(stop,['id','city','kind','minimumMinutes','windows','mealException',...(Object.hasOwn(stop,'parallelGroup')?['parallelGroup']:[]),...(planned?['availability']:[])]);if(planned)assert.ok(['unknown','estimated','verified'].includes(stop.availability),'Invalid planning availability evidence');id(stop.id);id(stop.city);positive(stop.minimumMinutes);
    if(stop.parallelGroup!==undefined)id(stop.parallelGroup);
    assert.ok(['flexible','fixed','transfer','lunch','dinner'].includes(stop.kind),'Unknown scheduling kind');
    assert.ok(Array.isArray(stop.mealException)&&[0,2].includes(stop.mealException.length)&&stop.mealException.every(text=>typeof text==='string'&&text.trim()),'Expected bilingual meal exception or empty array');
    assert.ok(Array.isArray(stop.windows)&&stop.windows.length>0&&stop.windows.length<=100,'Missing availability windows');
    for(const window of stop.windows){exact(window,['date','start','end']);date(window.date);const day=rules.days.find(day=>day.date===window.date);assert.ok(day&&inCity(day,stop.city),'Availability outside prepared city stay');assert.ok(clock(window.end)>clock(window.start),'Invalid availability interval');}
  }
  for(const link of rules.links){
    exact(link,['date','from','to','minutes',...(planned?['certainty']:[])]);date(link.date);id(link.from);id(link.to);
    if(planned)assert.ok(['unknown','estimated','verified'].includes(link.certainty),'Invalid planning travel evidence');
    if(planned&&link.certainty==='unknown')assert.equal(link.minutes,null,'Unknown travel must remain null');
    else assert.ok(Number.isSafeInteger(link.minutes)&&link.minutes>=0&&link.minutes<1440,'Invalid travel allowance');
    const day=rules.days.find(day=>day.date===link.date);assert.ok(day,'Travel link outside trip');
    const points=new Set([day.startPoint,day.endPoint,...rules.stops.map(stop=>stop.id)]);assert.ok(points.has(link.from)&&points.has(link.to),'Unknown travel link endpoint');
  }
  contained(rules);return rules;
}
// Explicit private planning evidence, never inferred from overlapping clocks.
function contained(rules,plan){
 const bindings=rules.containedMeals??[];assert.ok(Array.isArray(bindings)&&bindings.length<=100,'Invalid contained meals');
 if(Object.hasOwn(rules,'containedMeals'))assert.ok(planning(rules)&&bindings.length>0,'Contained meals require explicit planning mode');
 const parents=new Set(),children=new Set(),owners=new Set();
 for(const b of bindings){
  exact(b,['v','date','transport','meal','journey']);assert.equal(b.v,1,'Unknown contained meal version');date(b.date);[b.transport,b.meal,b.journey].forEach(id);
  assert.ok(b.transport!==b.meal&&!parents.has(b.transport)&&!children.has(b.meal)&&!owners.has(b.journey),'Duplicate contained meal');parents.add(b.transport);children.add(b.meal);owners.add(b.journey);
  const parent=rules.stops.find(s=>s.id===b.transport),child=rules.stops.find(s=>s.id===b.meal);
  assert.ok(rules.days.some(d=>d.date===b.date)&&parent?.kind==='transfer'&&['lunch','dinner'].includes(child?.kind)&&!parent.parallelGroup&&!child.parallelGroup,'Contained meal needs nonparallel transport and meal');
  if(plan){
   assert.ok(!plan.some(s=>s.date===b.date&&rules.stops.find(r=>r.id===s.id)?.parallelGroup),'Contained meals require a nonparallel day');
   const p=plan.find(s=>s.id===b.transport),m=plan.find(s=>s.id===b.meal);
   assert.ok(p&&m&&p.date===b.date&&m.date===b.date&&!p.skipped&&!p.unscheduled&&!m.skipped&&!m.unscheduled,'Contained records must remain active on their prepared day');
   assert.ok(clock(p.start)<=clock(m.start)&&clock(m.start)+m.minutes<=clock(p.start)+p.minutes,'Meal lies outside fixed transport');
  }
 }
 assert.ok([...children].every(child=>!parents.has(child)),'Nested contained meals are unsupported');return children;
}
function containedSource(trip){
 const rules=trip.sections.itineraryRules?.scheduling;if(!rules?.containedMeals)return;
 contained(rules);
 for(const b of rules.containedMeals){
  const route=trip.sections.route?.[b.date],cards=route?.stops?.filter(s=>s.sourceId===b.transport)??[],source=trip.days.find(d=>d.date===b.date)?.stops.find(s=>s.id===b.transport);
  const transportType=value=>typeof value==='string'&&/^(?:transit(?: \((?:scheduled|on demand|private driver)\))?|transfer|transport|train|定时交通|交通|接送)$/i.test(value.trim());
  assert.ok(cards.length===1&&!cards[0].sourcePart&&!cards[0].parallelGroup&&transportType(source?.type)&&(cards[0].type===undefined||(Array.isArray(cards[0].type)?cards[0].type:[cards[0].type]).every(transportType)),'Contained parent must be one primary physical transport');
  const meals=Object.values(trip.sections.route??{}).flatMap(r=>(r.journey??[]).flatMap(g=>(g.meals??[]).filter(m=>m.id===b.meal).map(m=>({g,m}))));
  assert.ok(meals.length===1&&route.journey.includes(meals[0].g)&&meals[0].g.id===b.journey&&!meals[0].g.parallelGroup&&meals[0].m.placement==='before'&&meals[0].m.kind===rules.stops.find(s=>s.id===b.meal).kind,'Contained meal must retain its declared physical journey');
 }
}
function indexes(rules){return {days:new Map(rules.days.map(day=>[day.date,day])),stops:new Map(rules.stops.map(stop=>[stop.id,stop])),links:new Map(rules.links.map(link=>[link.date+'/'+link.from+'/'+link.to,link]))};}
function validatePlan(plan,rules,now=Date.now()){validate(rules);return checkPlan(plan,rules,now,indexes(rules));}
// A private immutable copy makes repeated slot validation fast without a caller
// flag that could bypass the public contract or mutate validated constraints.
function validator(rules,now=Date.now()){const prepared=clone(rules);validate(prepared);const preparedIndexes=indexes(prepared);return plan=>checkPlan(plan,prepared,now,preparedIndexes);}
function checkPlan(plan,rules,now,index){
  assert.ok(Array.isArray(plan),'Expected complete scheduling plan');
  const containedIds=contained(rules,plan);
  const planned=planning(rules);assert.ok(Date.parse(referenceAt(rules))<=now&&Date.parse(rules.validUntil)>=now,'Scheduling evidence is unavailable or expired');
  assert.ok(Array.isArray(plan)&&plan.length===rules.stops.length,'Every scheduling record must be retained');unique(plan,stop=>stop.id);
  const warnings=planned?[{code:'planning_mode'}]:[];
  for(const stop of plan){
    exact(stop,['id','date','start','minutes','skipped',...(Object.hasOwn(stop,'unscheduled')?['unscheduled']:[])]);id(stop.id);date(stop.date);clock(stop.start);positive(stop.minutes);assert.equal(typeof stop.skipped,'boolean','Expected reversible skip state');
    if(Object.hasOwn(stop,'unscheduled'))assert.equal(stop.unscheduled,true,'Unscheduled state is explicit true or absent');
    const constraint=index.stops.get(stop.id),day=index.days.get(stop.date);
    assert.ok(constraint&&day&&inCity(day,constraint.city),'Stop outside prepared city stay');
    assert.ok(!(stop.skipped||stop.unscheduled)||constraint.kind==='flexible','Only flexible sightseeing may be skipped or unscheduled');
    assert.ok(!(stop.skipped&&stop.unscheduled),'A stop cannot be both skipped and unscheduled');
    if(stop.skipped||stop.unscheduled)continue;
    const start=clock(stop.start),end=start+stop.minutes;
    assert.ok(stop.minutes>=constraint.minimumMinutes&&end<1440,'Visit duration below minimum or crosses midnight');
    assert.ok(constraint.windows.some(window=>window.date===stop.date&&clock(window.start)<=start&&clock(window.end)>=end),'Visit outside verified availability');
    if(planned&&!['fixed','transfer'].includes(constraint.kind)&&constraint.availability!=='verified')warnings.push({id:stop.id,date:stop.date,code:constraint.availability==='estimated'?'estimated_opening_hours':'unverified_opening_hours'});
    if(['lunch','dinner'].includes(constraint.kind)&&stop.minutes<90)warnings.push({id:stop.id,code:'short_'+constraint.kind,reason:constraint.mealException});
    if(['lunch','dinner'].includes(constraint.kind)&&stop.minutes>=120)warnings.push({id:stop.id,code:'relaxed_'+constraint.kind,minutes:stop.minutes});
  }
  for(const day of rules.days){
    const all=plan.filter(stop=>stop.date===day.date&&!stop.skipped&&!stop.unscheduled),groups=[...new Set(plan.filter(stop=>stop.date===day.date).map(stop=>index.stops.get(stop.id).parallelGroup).filter(Boolean))];
    for(const group of groups.length?groups:[null]){
    const active=all.filter(stop=>!containedIds.has(stop.id)).filter(stop=>{const lane=index.stops.get(stop.id).parallelGroup;return !lane||lane===group;}).sort((a,b)=>clock(a.start)-clock(b.start));
    for(const meal of ['lunch','dinner'])assert.ok(all.filter(stop=>{const lane=index.stops.get(stop.id).parallelGroup;return !lane||lane===group;}).some(stop=>index.stops.get(stop.id).kind===meal),'Missing daily '+meal);
    let from=day.startPoint,end=clock(day.start);
    for(const stop of active){
      const link=index.links.get(day.date+'/'+from+'/'+stop.id);
      assert.ok(link,'Connecting route allowance is unknown');assert.ok(end<=clock(stop.start),'Travel or activity overlap: '+day.date+' '+from+' → '+stop.id);
      if(link.minutes!==null)assert.ok(end+link.minutes<=clock(stop.start),'Travel or activity overlap: '+day.date+' '+from+' → '+stop.id);
      if(planned&&link.certainty!=='verified')warnings.push({date:day.date,from,to:stop.id,code:link.certainty==='unknown'?'unknown_travel_time':'estimated_travel_time'});
      from=stop.id;end=clock(stop.start)+stop.minutes;
    }
    const last=index.links.get(day.date+'/'+from+'/'+day.endPoint);
    assert.ok(last,'Return to hotel or departure endpoint is unknown');assert.ok(end<=clock(day.end),'Return misses hotel or departure endpoint');
    if(last.minutes!==null)assert.ok(end+last.minutes<=clock(day.end),'Return misses hotel or departure endpoint');
    if(planned&&last.certainty!=='verified')warnings.push({date:day.date,from,to:day.endPoint,code:last.certainty==='unknown'?'unknown_travel_time':'estimated_travel_time'});
    }
  }
  return warnings;
}
function prepare(plan,rules,request,now=Date.now()){
  validatePlan(plan,rules,now);exact(request,['v','before','operations']);assert.equal(request.v,1,'Unknown scheduling operation version');
  assert.equal(request.before,digest({plan,rules}),'Schedule changed; reload before editing');
  assert.ok(Array.isArray(request.operations)&&request.operations.length>0&&request.operations.length<=100,'Expected bounded scheduling operations');
  unique(request.operations,operation=>operation.id);const after=clone(plan);
  for(const operation of request.operations){
    const stop=after.find(stop=>stop.id===operation.id),constraint=rules.stops.find(stop=>stop.id===operation.id);assert.ok(stop&&constraint,'Unknown scheduling identity');
    assert.ok(!contained(rules).has(operation.id),'Contained meal clocks are fixed');
    assert.ok(!['fixed','transfer'].includes(constraint.kind),'Fixed booking or essential transfer cannot change');
    if(['skip','restore','unschedule'].includes(operation.kind)){
      // Complete skip targets are used by the trusted structural Undo inverse.
      // Public command validators still reject caller-supplied targeted skips.
      const target=['date','start','minutes'].some(key=>Object.hasOwn(operation,key));
      exact(operation,target?['id','kind','date','start','minutes']:['id','kind']);assert.equal(constraint.kind,'flexible','Meals cannot be skipped');
      if(target){stop.date=operation.date;stop.start=operation.start;stop.minutes=operation.minutes;}
      stop.skipped=operation.kind==='skip';
      if(operation.kind==='unschedule')stop.unscheduled=true;else delete stop.unscheduled;
    }else{
      exact(operation,['id','kind','date','start','minutes']);assert.equal(operation.kind,'time','Unknown scheduling operation');
      if(operation.date!==stop.date)assert.equal(constraint.kind,'flexible','Meals remain on their own day');
      stop.date=operation.date;stop.start=operation.start;stop.minutes=operation.minutes;
      delete stop.unscheduled;
    }
  }
  const warnings=validatePlan(after,rules,now);
  return {plan:after,beforeRevision:digest({plan,rules}),afterRevision:digest({plan:after,rules}),warnings,
    inverse:clone(plan),changed:request.operations.map(operation=>operation.id)};
}
function undo(plan,rules,history,now=Date.now()){
  assert.equal(digest({plan,rules}),history.afterRevision,'A newer edit prevents this Undo');
  validatePlan(history.inverse,rules,now);
  return clone(history.inverse);
}
function validateJourneys(value){
  assert.ok(Array.isArray(value)&&value.length>0&&value.length<=2000,'Expected bounded scheduling journey bindings');
  unique(value,item=>JSON.stringify([item.date,item.id]));
  for(const item of value){exact(item,['date','id','from','to',...(Object.hasOwn(item,'through')?['through']:[])]);date(item.date);id(item.id);id(item.from);id(item.to);assert.notEqual(item.from,item.to,'Invalid journey edge');
    if(item.through!==undefined){assert.ok(Array.isArray(item.through)&&item.through.length>0&&item.through.length<=20,'Expected bounded journey meal path');item.through.forEach(id);unique(item.through,x=>x);assert.ok(!item.through.includes(item.from)&&!item.through.includes(item.to),'Repeated journey path endpoint');}
  }
  return value;
}
module.exports={contained,containedSource,validate,validatePlan,prepare,undo,validateJourneys,planning,referenceAt,validator};
