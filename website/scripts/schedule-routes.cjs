// Strict source-only, evidence-prepared route alternatives for flexible plans.
const assert=require('node:assert/strict');
const exact=(value,required,optional=[])=>{assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'Expected prepared route object');assert.ok(required.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>[...required,...optional].includes(key)),'Unexpected or missing prepared route fields');};
const id=value=>assert.match(value??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid prepared route identity');
const pair=value=>assert.ok(Array.isArray(value)&&value.length===2&&value.every(text=>typeof text==='string'&&text.trim()),'Expected bilingual route text');
function https(value){const url=new URL(value);assert.ok(url.protocol==='https:'&&!url.username&&!url.password,'Expected credential-free HTTPS route URL');return url;}
function validate(value){
 assert.ok(Array.isArray(value)&&value.length>0&&value.length<=2000,'Expected bounded prepared route alternatives');const keys=new Set(),ids=new Set();
 for(const item of value){
  exact(item,['date','from','to','journey'],['through']);assert.match(item.date??'',/^\d{4}-\d\d-\d\d$/);assert.equal(new Date(item.date).toISOString().slice(0,10),item.date);id(item.from);id(item.to);assert.notEqual(item.from,item.to,'Route edge must connect distinct identities');
  const group=item.journey;exact(group,['id','title','legs'],['note','sources','parallelGroup','meals']);if(group.parallelGroup!==undefined)id(group.parallelGroup);
  if(item.through!==undefined){assert.ok(Array.isArray(item.through)&&item.through.length>0&&item.through.length<=20,'Invalid prepared meal path');item.through.forEach(id);assert.equal(new Set([item.from,...item.through,item.to]).size,item.through.length+2,'Repeated prepared meal path endpoint');}
  if(group.meals!==undefined){
   assert.ok(Array.isArray(group.meals)&&group.meals.length>0&&group.meals.length===1,'Prepared composite routes support one retained meal');
   for(const meal of group.meals){exact(meal,['id','kind','title','note','placement','timing']);id(meal.id);assert.ok(['breakfast','lunch','dinner'].includes(meal.kind),'Invalid prepared meal kind');pair(meal.title);pair(meal.note);assert.ok(['before','after'].includes(meal.placement),'Invalid prepared meal placement');exact(meal.timing,['start','minutes']);assert.match(meal.timing.start??'',/^(?:[01]\d|2[0-3]):[0-5]\d$/);assert.ok(Number.isSafeInteger(meal.timing.minutes)&&meal.timing.minutes>0&&minutes(meal.timing.start)+meal.timing.minutes<1440,'Invalid prepared meal timing');}
  }
  assert.deepEqual(item.through??[],[...(group.meals??[]).filter(meal=>meal.placement==='before'),...(group.meals??[]).filter(meal=>meal.placement==='after')].map(meal=>meal.id),'Prepared meal path differs from source presentation');
  const key=JSON.stringify([item.date,item.from,item.to,group.parallelGroup??null,item.through??[]]);assert.ok(!keys.has(key),'Duplicate prepared route edge');keys.add(key);
  id(group.id);assert.ok(!ids.has(group.id),'Duplicate prepared journey identity');ids.add(group.id);pair(group.title);if(group.note!==undefined)pair(group.note);
  if(group.sources!==undefined){assert.ok(Array.isArray(group.sources)&&group.sources.length>0&&group.sources.length<=20,'Invalid prepared route sources');group.sources.forEach(https);}
  assert.ok(Array.isArray(group.legs)&&group.legs.length>0&&group.legs.length<=20,'Prepared route needs legs');
  for(const leg of group.legs){exact(leg,['from','to','mode','duration','map'],['note']);for(const key of ['from','to','mode','duration'])pair(leg[key]);if(leg.note!==undefined)pair(leg.note);https(leg.map);}
  for(let i=1;i<group.legs.length;i++)assert.deepEqual(group.legs[i-1].to,group.legs[i].from,'Prepared route legs do not connect');
 }
 const meals=new Map();for(const item of value)for(const meal of item.journey.meals??[]){const key=item.date+'/'+meal.id,content={...meal};delete content.timing;if(meals.has(key))assert.deepEqual(meals.get(key),content,'Prepared meal alternatives change retained content');else meals.set(key,content);}
 return value;
}
const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
const copy=value=>JSON.parse(JSON.stringify(value));
const order=(a,b)=>minutes(a.start)-minutes(b.start)||a.id.localeCompare(b.id);
function clock(value){assert.ok(Number.isSafeInteger(value)&&value>=0&&value<1440,'Revised journey crosses the day boundary');return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');}
function validateBranches(templates,rules,plan){
 for(const item of templates){
  const lane=item.journey.parallelGroup;
  if(lane!==undefined)assert.ok(plan.some(stop=>stop.date===item.date&&rules.stops.find(rule=>rule.id===stop.id)?.parallelGroup===lane),'Prepared route names an unknown parallel branch for this date');
  for(const point of [item.from,item.to]){
   const rule=rules.stops.find(stop=>stop.id===point);
   if(!rule?.parallelGroup)continue;
   assert.equal(lane,rule.parallelGroup,'Prepared journey crosses or omits its constrained branch');
   assert.ok(plan.some(stop=>stop.id===point&&stop.date===item.date),'Parallel route endpoint is outside its fixed day');
  }
 }
}
function validateParts(plan,rules,parts){
 for(const [id,primary]of Object.entries(parts)){
  const part=plan.find(stop=>stop.id===id),base=plan.find(stop=>stop.id===primary);
  assert.ok(part&&base&&part.date===base.date,'Split card must retain its primary source day');
  for(const point of [id,primary]){const rule=rules.stops.find(stop=>stop.id===point);assert.ok(rule&&['fixed','transfer'].includes(rule.kind)&&!rule.parallelGroup,'Split cards need fixed nonparallel constraints');}
 }
 for(const day of rules.days){
  const sorted=plan.filter(stop=>stop.date===day.date).sort(order),seen=new Set();let previous=null;
  for(const stop of sorted){const primary=Object.hasOwn(parts,stop.id)?parts[stop.id]:stop.id;if(primary!==previous){assert.ok(!seen.has(primary),'Split cards must remain contiguous in source presentation');seen.add(primary);assert.equal(stop.id,primary,'Primary card must precede fixed split parts');}previous=primary;}
 }
}
// Only timing is derived for embedded meals; provenance and presentation stay exact.
function content(group){const {placement,sourceOrder,suggestedStart,suggestedArrival,...value}=copy(group);for(const meal of value.meals??[])delete meal.timing;return value;}
const path=item=>[item.from,...(item.through??[]),item.to];
function journeys(plan,rules,templates,{separateDinners=[],fixedParts={},journeyMeals=[]}={}){
 validateBranches(templates,rules,plan);validateParts(plan,rules,fixedParts);
 const partFor=id=>Object.hasOwn(fixedParts,id)?fixedParts[id]:undefined,mealIds=new Set(journeyMeals);
 assert.equal(mealIds.size,journeyMeals.length,'Journey meals must have unique active identities');
 for(const item of templates)for(const meal of item.journey.meals??[]){
  const current=plan.find(stop=>stop.id===meal.id),constraint=rules.stops.find(stop=>stop.id===meal.id);
  assert.ok(current&&current.date===item.date&&mealIds.has(meal.id),'Prepared meal is outside its retained source day');
  assert.ok(constraint&&(constraint.kind===meal.kind||meal.kind==='breakfast'&&constraint.kind==='fixed'),'Prepared meal needs matching source constraints');
  assert.equal(constraint.parallelGroup,item.journey.parallelGroup,'Prepared meal and route branch disagree');
 }
 const result=new Map();
 for(const day of rules.days){
  const all=plan.filter(stop=>stop.date===day.date&&!separateDinners.includes(stop.id)&&!partFor(stop.id)&&!mealIds.has(stop.id)).sort(order);
  const laneFor=id=>rules.stops.find(stop=>stop.id===id)?.parallelGroup;
  const lanes=[...new Set(plan.filter(stop=>stop.date===day.date).map(stop=>laneFor(stop.id)).filter(Boolean))].sort(),groups=[],shared=new Map();
  for(const lane of lanes.length?lanes:[null]){
   const active=plan.filter(stop=>stop.date===day.date&&!stop.skipped&&(!laneFor(stop.id)||laneFor(stop.id)===lane)).sort(order),points=[day.startPoint,...active.map(stop=>stop.id),day.endPoint];
   const link=(from,to)=>{const value=rules.links.find(item=>item.date===day.date&&item.from===from&&item.to===to);assert.ok(value,'Replacement travel allowance is unknown');return value;};
   for(let index=0;index<points.length-1;){
    if(partFor(points[index+1])&&(partFor(points[index])??points[index])===partFor(points[index+1])){assert.equal(link(points[index],points[index+1]).minutes,0,'Fixed split interior needs explicit same-location evidence');index++;continue;}
    const matches=templates.filter(item=>item.date===day.date&&item.from===points[index]&&!mealIds.has(item.from)&&!mealIds.has(item.to)&&path(item).every((point,i)=>point===points[index+i])&&(item.through??[]).every(id=>mealIds.has(id)));
    const tagged=matches.filter(item=>lane&&item.journey.parallelGroup===lane),neutral=matches.filter(item=>item.journey.parallelGroup===undefined),candidates=tagged.length?tagged:neutral;
    assert.equal(candidates.length,1,candidates.length?'Ambiguous prepared journey path':'Replacement journey is not prepared for this change');
    const template=candidates[0],steps=path(template),next=index+steps.length-1;
    for(let i=1;i<steps.length;i++)link(steps[i-1],steps[i]);
    const before=(template.journey.meals??[]).filter(meal=>meal.placement==='before'),after=(template.journey.meals??[]).filter(meal=>meal.placement==='after');
    let previous=template.from;for(const meal of before){assert.equal(link(previous,meal.id).minutes,0,'Before-journey meal transport needs separate integration');previous=meal.id;}
    const departFrom=before.at(-1)?.id??template.from,departTo=after[0]?.id??template.to,end=next===points.length-1,start=index===0;
    const source=plan.find(stop=>stop.id===departFrom),destination=plan.find(stop=>stop.id===departTo);
    const departure=departTo===day.endPoint?minutes(source.start)+source.minutes:minutes(destination.start)-link(departFrom,departTo).minutes;
    if(after.length&&!end)assert.equal(link(after.at(-1).id,template.to).minutes,0,'Nonterminal after-meal transport needs a separate prepared journey');
    const dinner=!end&&separateDinners.includes(template.to),group={...copy(template.journey),placement:start?'start':end?'end':dinner?'dinner':'before',...(!start&&!end&&!dinner?{sourceOrder:all.findIndex(stop=>stop.id===template.to)+1}:{}),suggestedStart:clock(departure)};
    if(group.meals)for(const meal of group.meals){const current=plan.find(stop=>stop.id===meal.id);meal.timing={start:current.start,minutes:current.minutes};}
    if(end){const last=plan.find(stop=>stop.id===points.at(-2));group.suggestedArrival=clock(minutes(last.start)+last.minutes+link(last.id,day.endPoint).minutes);}
    if(group.parallelGroup===undefined){const prior=shared.get(group.id);if(prior){assert.deepEqual(prior.group,group,'Shared route differs across parallel branches');prior.lanes.add(lane);}else{shared.set(group.id,{group,lanes:new Set([lane])});groups.push(group);}}
    else groups.push(group);
    index=next;
   }
  }
  for(const value of shared.values())assert.equal(value.lanes.size,lanes.length||1,'Parallel branch needs its own prepared journey');
  result.set(day.date,groups);
 }
 return result;
}
module.exports={validate,journeys,content,path};
