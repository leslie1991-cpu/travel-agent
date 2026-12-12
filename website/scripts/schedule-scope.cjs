// An explicit source-only scope can freeze unsupported dates (v1: arrival only)
// without disabling scheduling on every other day. It grants no write authority:
// callers still validate fresh source, permissions, plan feasibility and losses.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const clone=value=>value===undefined?undefined:structuredClone(value);
const validDate=value=>{assert.match(value??'',/^\d{4}-\d\d-\d\d$/,'Invalid scheduling scope date');assert.equal(new Date(value).toISOString().slice(0,10),value,'Invalid scheduling scope date');};
function validate(value){
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join()==='supportedDates,v','Unexpected scheduling scope fields');assert.ok([1,2].includes(value.v),'Unsupported scheduling scope version');
 assert.ok(Array.isArray(value.supportedDates)&&value.supportedDates.length>0&&value.supportedDates.length<=2000,'Missing supported scheduling dates');value.supportedDates.forEach(validDate);assert.equal(new Set(value.supportedDates).size,value.supportedDates.length,'Duplicate supported scheduling date');return value;
}
function idsFor(imported,date){
 const ids=new Set();const add=id=>{if(id!==undefined){assert.match(id??'',/^[a-z][a-z0-9-]{0,79}$/,'Protected scheduling records require stable IDs');ids.add(id);}};
 for(const stop of imported.days.find(day=>day.date===date)?.stops??[])add(stop.id);
 for(const root of [imported.sections.arrival?.[date],imported.sections.route?.[date]])if(root){
  for(const stop of root.stops??[]){add(stop.sourceId);if(stop.sourcePart)add(stop.sourceId+'-part-'+stop.sourcePart);}
  add(root.dinner?.id);add(root.lunch?.id);for(const group of root.journey??[])for(const meal of group.meals??[])add(meal.id);
 }
 return [...ids];
}
function partition(imported){
 const dates=imported.days.map(day=>day.date);dates.forEach(validDate);assert.equal(new Set(dates).size,dates.length,'Duplicate trip day');
 const policy=imported.sections.itineraryRules?.schedulingScope;
 if(policy===undefined)return {scoped:false,supportedDates:dates,protectedDates:[],protectedIds:[]};
 validate(policy);assert.ok(policy.supportedDates.every(date=>dates.includes(date)),'Unknown supported scheduling date');
 const supportedDates=dates.filter(date=>policy.supportedDates.includes(date)),protectedDates=dates.filter(date=>!supportedDates.includes(date));
 assert.ok(supportedDates.every(date=>!imported.sections.arrival?.[date]),'Arrival presentations cannot be editable until their adapter is supported');
 if(policy.v===1)assert.ok(protectedDates.every(date=>imported.sections.arrival?.[date]),'Scheduling scope cannot exclude a nonarrival trip day');
 const protectedIds=[...new Set(protectedDates.flatMap(date=>idsFor(imported,date)))],supportedIds=new Set(supportedDates.flatMap(date=>idsFor(imported,date)));
 assert.ok(protectedIds.every(id=>!supportedIds.has(id)),'Protected scheduling identity also belongs to an editable day');
 return {scoped:true,supportedDates,protectedDates,protectedIds};
}
function assertCoverage(imported,rules){
 const scope=partition(imported),bounded=imported.sections.itineraryRules?.schedulingScope?.v===2;
 assert.ok(Array.isArray(rules?.days),'Missing scheduling day constraints');
 assert.deepEqual(rules.days.map(day=>day.date).sort(),(bounded?scope.supportedDates:imported.days.map(day=>day.date)).slice().sort(),bounded?'Source constraints must cover exactly the supported scheduling dates':'Source constraints must still cover every trip day');
}
function derive(imported,{rules,plan,templates}){
 const scope=partition(imported);if(!scope.scoped)return {scope,rules:clone(rules),plan:clone(plan),templates:templates===undefined?undefined:clone(templates)};
 require('./schedule-constraints.cjs').validate(rules);
 assertCoverage(imported,rules);
 const supported=new Set(scope.supportedDates),protectedIds=new Set(scope.protectedIds),activePlan=plan.filter(stop=>supported.has(stop.date)),activeIds=new Set(activePlan.map(stop=>stop.id));
 for(const stop of plan){assert.ok(supported.has(stop.date)||scope.protectedDates.includes(stop.date),'Plan outside scheduling scope');assert.ok(!supported.has(stop.date)||!protectedIds.has(stop.id),'Protected stop appears on an editable date');if(!supported.has(stop.date))assert.ok(protectedIds.has(stop.id),'Unknown protected plan identity');}
 for(const b of rules.containedMeals??[])assert.ok(scope.supportedDates.includes(b.date)&&activeIds.has(b.transport)&&activeIds.has(b.meal)&&!protectedIds.has(b.transport)&&!protectedIds.has(b.meal),'Contained meal crosses protected scheduling scope');
 const bounded=imported.sections.itineraryRules.schedulingScope.v===2;
 for(const rule of rules.stops){assert.ok(activeIds.has(rule.id)||!bounded&&protectedIds.has(rule.id),'Constraint identity has no supported or protected source record');if(bounded)assert.ok(rule.windows.every(window=>supported.has(window.date)),'Constraints reference a read-only date');}
 if(bounded){
  assert.ok(rules.days.every(day=>!protectedIds.has(day.startPoint)&&!protectedIds.has(day.endPoint)),'Scheduling endpoint references a read-only stop');
  assert.ok(rules.links.every(link=>supported.has(link.date)),'Travel allowance references a read-only date');
  assert.ok(!templates||templates.every(template=>supported.has(template.date)),'Prepared route references a read-only date');
 }
 const scopedRules=clone(rules);scopedRules.days=scopedRules.days.filter(day=>supported.has(day.date));scopedRules.stops=scopedRules.stops.filter(stop=>activeIds.has(stop.id)).map(stop=>({...stop,windows:stop.windows.filter(window=>supported.has(window.date))}));
 // Every removed record remains in original source. Only the independent kernel
 // view omits immutable dates; no synthetic meals, clocks or routes are created.
 const points=new Set([...activeIds,...scopedRules.days.flatMap(day=>[day.startPoint,day.endPoint])]);
 scopedRules.links=scopedRules.links.filter(link=>supported.has(link.date)&&points.has(link.from)&&points.has(link.to));
 if(bounded)assert.ok(!templates||templates.every(template=>points.has(template.from)&&points.has(template.to)&&(!template.through||template.through.every(id=>activeIds.has(id)))),'Prepared route references a read-only or unknown stop');
 const scopedTemplates=templates===undefined?undefined:clone(templates).filter(template=>supported.has(template.date)&&points.has(template.from)&&points.has(template.to));
 assert.ok(!scopedTemplates||scopedTemplates.every(template=>points.has(template.from)&&points.has(template.to)),'Editable journey references an immutable arrival stop');
 require('./schedule-constraints.cjs').validate(scopedRules);
 return {scope,rules:scopedRules,plan:clone(activePlan),templates:scopedTemplates};
}
function assertOperations(scope,operations){
 if(!scope.scoped)return;
 assert.ok(Array.isArray(operations),'Expected scheduling operations');
 for(const operation of operations){assert.ok(operation&&typeof operation==='object','Invalid scheduling operation');assert.ok(!scope.protectedIds.includes(operation.id),'This day is read-only; its stops cannot change');if(operation.date!==undefined)assert.ok(scope.supportedDates.includes(operation.date),'This day is read-only; stops cannot move into it');}
}
// Compare original raw cells and imported semantic presentation. Column groups
// stay independent when a legacy physical row co-locates a schedule alias and
// unrelated section data. The global adapter invariant protects everything else.
function snapshot(rows,imported,scope){
 const frozen=new Set(scope.protectedDates),cols=[0,1,2,3,4,5,6,7,8,9,10,18,19,20,21,22,23,28,29];
 return {policy:clone(imported.sections.itineraryRules?.schedulingScope),days:clone(imported.days.filter(day=>frozen.has(day.date))),
  arrival:Object.fromEntries(scope.protectedDates.map(date=>[date,clone(imported.sections.arrival?.[date])])),route:Object.fromEntries(scope.protectedDates.map(date=>[date,clone(imported.sections.route?.[date])])),
  sourceRows:rows.flatMap((row,index)=>frozen.has(row[0])?[{index,cells:cols.map(column=>row[column]??'')}]:[]),
  sections:rows.flatMap((row,index)=>typeof row[11]==='string'&&/^(?:arrival|route) /.test(row[11])&&frozen.has(row[11].split(' ')[1])?[{index,name:row[11],value:row[12]}]:[]),
  aliases:rows.flatMap((row,index)=>frozen.has(row[14])?[{index,cells:[14,15,16,17].map(column=>row[column]??'')}]:[])};
}
function assertImmutable(beforeRows,beforeImported,afterRows,afterImported,scope=partition(beforeImported)){
 if(!scope.scoped)return;
 assert.ok(same(partition(afterImported),scope),'Scheduling scope changed during an edit');assert.ok(same(snapshot(afterRows,afterImported,scope),snapshot(beforeRows,beforeImported,scope)),beforeImported.sections.itineraryRules?.schedulingScope?.v===2?'Immutable read-only day source or presentation changed':'Immutable arrival day source or presentation changed');
}
module.exports={validate,partition,assertCoverage,derive,assertOperations,snapshot,assertImmutable};
