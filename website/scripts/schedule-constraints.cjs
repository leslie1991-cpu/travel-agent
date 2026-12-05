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
function validate(rules){
  exact(rules,['v','verifiedAt','validUntil','sources','days','stops','links']);assert.equal(rules.v,1,'Unknown scheduling contract');
  timestamp(rules.verifiedAt);timestamp(rules.validUntil);assert.ok(Date.parse(rules.validUntil)>Date.parse(rules.verifiedAt),'Invalid scheduling evidence window');
  assert.ok(Array.isArray(rules.sources)&&rules.sources.length>0&&rules.sources.length<=100,'Scheduling needs source evidence');
  for(const source of rules.sources){const url=new URL(source);assert.ok(url.protocol==='https:'&&!url.username&&!url.password,'Expected HTTPS scheduling source');}
  for(const name of ['days','stops','links'])assert.ok(Array.isArray(rules[name])&&rules[name].length>0&&rules[name].length<=2000,'Incomplete scheduling constraints');
  unique(rules.days,day=>day.date);unique(rules.stops,stop=>stop.id);unique(rules.links,link=>JSON.stringify([link.date,link.from,link.to]));
  for(const day of rules.days){exact(day,['date','city','start','end','startPoint','endPoint']);date(day.date);id(day.city);id(day.startPoint);id(day.endPoint);assert.ok(clock(day.end)>clock(day.start),'Invalid scheduling day bounds');}
  assert.ok(rules.days.every(day=>!rules.stops.some(stop=>stop.id===day.startPoint||stop.id===day.endPoint)),'Scheduling endpoints must differ from stop IDs');
  for(const stop of rules.stops){
    exact(stop,['id','city','kind','minimumMinutes','windows','mealException',...(Object.hasOwn(stop,'parallelGroup')?['parallelGroup']:[])]);id(stop.id);id(stop.city);positive(stop.minimumMinutes);
    if(stop.parallelGroup!==undefined)id(stop.parallelGroup);
    assert.ok(['flexible','fixed','transfer','lunch','dinner'].includes(stop.kind),'Unknown scheduling kind');
    assert.ok(Array.isArray(stop.mealException)&&[0,2].includes(stop.mealException.length)&&stop.mealException.every(text=>typeof text==='string'&&text.trim()),'Expected bilingual meal exception or empty array');
    assert.ok(Array.isArray(stop.windows)&&stop.windows.length>0&&stop.windows.length<=100,'Missing availability windows');
    for(const window of stop.windows){exact(window,['date','start','end']);date(window.date);const day=rules.days.find(day=>day.date===window.date);assert.ok(day&&day.city===stop.city,'Availability outside verified city stay');assert.ok(clock(window.end)>clock(window.start),'Invalid availability interval');}
  }
  for(const link of rules.links){
    exact(link,['date','from','to','minutes']);date(link.date);id(link.from);id(link.to);
    assert.ok(Number.isSafeInteger(link.minutes)&&link.minutes>=0&&link.minutes<1440,'Invalid verified travel allowance');
    const day=rules.days.find(day=>day.date===link.date);assert.ok(day,'Travel link outside trip');
    const points=new Set([day.startPoint,day.endPoint,...rules.stops.map(stop=>stop.id)]);assert.ok(points.has(link.from)&&points.has(link.to),'Unknown travel link endpoint');
  }
  return rules;
}
function validatePlan(plan,rules,now=Date.now()){
  validate(rules);assert.ok(Date.parse(rules.verifiedAt)<=now&&Date.parse(rules.validUntil)>=now,'Scheduling evidence is unavailable or expired');
  assert.ok(Array.isArray(plan)&&plan.length===rules.stops.length,'Every scheduling record must be retained');unique(plan,stop=>stop.id);
  const warnings=[];
  for(const stop of plan){
    exact(stop,['id','date','start','minutes','skipped']);id(stop.id);date(stop.date);clock(stop.start);positive(stop.minutes);assert.equal(typeof stop.skipped,'boolean','Expected reversible skip state');
    const constraint=rules.stops.find(item=>item.id===stop.id),day=rules.days.find(day=>day.date===stop.date);
    assert.ok(constraint&&day&&day.city===constraint.city,'Stop outside verified city stay');
    assert.ok(!stop.skipped||constraint.kind==='flexible','Only flexible sightseeing may be skipped');
    if(stop.skipped)continue;
    const start=clock(stop.start),end=start+stop.minutes;
    assert.ok(stop.minutes>=constraint.minimumMinutes&&end<1440,'Visit duration below minimum or crosses midnight');
    assert.ok(constraint.windows.some(window=>window.date===stop.date&&clock(window.start)<=start&&clock(window.end)>=end),'Visit outside verified availability');
    if(['lunch','dinner'].includes(constraint.kind)&&stop.minutes<90)warnings.push({id:stop.id,code:'short_'+constraint.kind,reason:constraint.mealException});
    if(['lunch','dinner'].includes(constraint.kind)&&stop.minutes>=120)warnings.push({id:stop.id,code:'relaxed_'+constraint.kind,minutes:stop.minutes});
  }
  for(const day of rules.days){
    const all=plan.filter(stop=>stop.date===day.date&&!stop.skipped),groups=[...new Set(plan.filter(stop=>stop.date===day.date).map(stop=>rules.stops.find(rule=>rule.id===stop.id).parallelGroup).filter(Boolean))];
    for(const group of groups.length?groups:[null]){
    const active=all.filter(stop=>{const lane=rules.stops.find(rule=>rule.id===stop.id).parallelGroup;return !lane||lane===group;}).sort((a,b)=>clock(a.start)-clock(b.start));
    for(const meal of ['lunch','dinner'])assert.ok(active.some(stop=>rules.stops.find(item=>item.id===stop.id).kind===meal),'Missing daily '+meal);
    let from=day.startPoint,end=clock(day.start);
    for(const stop of active){
      const link=rules.links.find(link=>link.date===day.date&&link.from===from&&link.to===stop.id);
      assert.ok(link,'Connecting route allowance is unknown');assert.ok(end+link.minutes<=clock(stop.start),'Travel or activity overlap: '+day.date+' '+from+' → '+stop.id);
      from=stop.id;end=clock(stop.start)+stop.minutes;
    }
    const last=rules.links.find(link=>link.date===day.date&&link.from===from&&link.to===day.endPoint);
    assert.ok(last,'Return to hotel or departure endpoint is unknown');assert.ok(end+last.minutes<=clock(day.end),'Return misses hotel or departure endpoint');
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
    assert.ok(!['fixed','transfer'].includes(constraint.kind),'Fixed booking or essential transfer cannot change');
    if(operation.kind==='skip'||operation.kind==='restore'){
      // Complete skip targets are used by the trusted structural Undo inverse.
      // Public command validators still reject caller-supplied targeted skips.
      const target=['date','start','minutes'].some(key=>Object.hasOwn(operation,key));
      exact(operation,target?['id','kind','date','start','minutes']:['id','kind']);assert.equal(constraint.kind,'flexible','Meals cannot be skipped');
      if(target){stop.date=operation.date;stop.start=operation.start;stop.minutes=operation.minutes;}
      stop.skipped=operation.kind==='skip';
    }else{
      exact(operation,['id','kind','date','start','minutes']);assert.equal(operation.kind,'time','Unknown scheduling operation');
      if(operation.date!==stop.date)assert.equal(constraint.kind,'flexible','Meals remain on their own day');
      stop.date=operation.date;stop.start=operation.start;stop.minutes=operation.minutes;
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
module.exports={validate,validatePlan,prepare,undo,validateJourneys};
