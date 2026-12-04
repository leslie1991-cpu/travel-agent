// Strict source-only, evidence-prepared route alternatives for flexible plans.
const assert=require('node:assert/strict');
const exact=(value,required,optional=[])=>{assert.ok(value&&typeof value==='object'&&!Array.isArray(value),'Expected prepared route object');assert.ok(required.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>[...required,...optional].includes(key)),'Unexpected or missing prepared route fields');};
const id=value=>assert.match(value??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid prepared route identity');
const pair=value=>assert.ok(Array.isArray(value)&&value.length===2&&value.every(text=>typeof text==='string'&&text.trim()),'Expected bilingual route text');
function https(value){const url=new URL(value);assert.ok(url.protocol==='https:'&&!url.username&&!url.password,'Expected credential-free HTTPS route URL');return url;}
function validate(value){
 assert.ok(Array.isArray(value)&&value.length>0&&value.length<=2000,'Expected bounded prepared route alternatives');const keys=new Set(),ids=new Set();
 for(const item of value){
  exact(item,['date','from','to','journey']);assert.match(item.date??'',/^\d{4}-\d\d-\d\d$/);assert.equal(new Date(item.date).toISOString().slice(0,10),item.date);id(item.from);id(item.to);assert.notEqual(item.from,item.to,'Route edge must connect distinct identities');
  const group=item.journey;exact(group,['id','title','legs'],['note','sources','parallelGroup']);if(group.parallelGroup!==undefined)id(group.parallelGroup);
  const key=JSON.stringify([item.date,item.from,item.to,group.parallelGroup??null]);assert.ok(!keys.has(key),'Duplicate prepared route edge');keys.add(key);
  id(group.id);assert.ok(!ids.has(group.id),'Duplicate prepared journey identity');ids.add(group.id);pair(group.title);if(group.note!==undefined)pair(group.note);
  if(group.sources!==undefined){assert.ok(Array.isArray(group.sources)&&group.sources.length>0&&group.sources.length<=20,'Invalid prepared route sources');group.sources.forEach(https);}
  assert.ok(Array.isArray(group.legs)&&group.legs.length>0&&group.legs.length<=20,'Prepared route needs legs');
  for(const leg of group.legs){exact(leg,['from','to','mode','duration','map'],['note']);for(const key of ['from','to','mode','duration'])pair(leg[key]);if(leg.note!==undefined)pair(leg.note);https(leg.map);}
  for(let i=1;i<group.legs.length;i++)assert.deepEqual(group.legs[i-1].to,group.legs[i].from,'Prepared route legs do not connect');
 }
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
function journeys(plan,rules,templates,{separateDinners=[],fixedParts={}}={}){
 validateBranches(templates,rules,plan);validateParts(plan,rules,fixedParts);
 const partFor=id=>Object.hasOwn(fixedParts,id)?fixedParts[id]:undefined;
 const result=new Map();
 for(const day of rules.days){
  const all=plan.filter(stop=>stop.date===day.date&&!separateDinners.includes(stop.id)&&!partFor(stop.id)).sort(order);
  const laneFor=id=>rules.stops.find(stop=>stop.id===id)?.parallelGroup;
  const lanes=[...new Set(plan.filter(stop=>stop.date===day.date).map(stop=>laneFor(stop.id)).filter(Boolean))].sort(),groups=[],shared=new Map();
  for(const lane of lanes.length?lanes:[null]){
  const active=plan.filter(stop=>stop.date===day.date&&!stop.skipped&&(!laneFor(stop.id)||laneFor(stop.id)===lane)).sort(order);
  const points=[day.startPoint,...active.map(stop=>stop.id),day.endPoint];
  for(let i=1;i<points.length;i++){
   const link=rules.links.find(item=>item.date===day.date&&item.from===points[i-1]&&item.to===points[i]);assert.ok(link,'Replacement travel allowance is unknown');
   if(partFor(points[i])&&(partFor(points[i-1])??points[i-1])===partFor(points[i])){
    assert.equal(link.minutes,0,'Fixed split interior needs explicit same-location evidence');continue;
   }
   const matches=templates.filter(item=>item.date===day.date&&item.from===points[i-1]&&item.to===points[i]);
   const template=matches.find(item=>lane&&item.journey.parallelGroup===lane)??matches.find(item=>item.journey.parallelGroup===undefined);assert.ok(template,'Replacement journey is not prepared for this change');
   const end=i===points.length-1,start=i===1;
   const departure=end?minutes(active.at(-1).start)+active.at(-1).minutes:minutes(active[i-1].start)-link.minutes;
   const dinner=!end&&separateDinners.includes(active[i-1].id);
   const group={...copy(template.journey),placement:start?'start':end?'end':dinner?'dinner':'before',...(!start&&!end&&!dinner?{sourceOrder:all.findIndex(stop=>stop.id===active[i-1].id)+1}:{}),suggestedStart:clock(departure),...(end?{suggestedArrival:clock(departure+link.minutes)}:{})};
   if(group.parallelGroup===undefined){
    const prior=shared.get(group.id);if(prior){assert.deepEqual(prior.group,group,'Shared route differs across parallel branches');prior.lanes.add(lane);}
    else{shared.set(group.id,{group,lanes:new Set([lane])});groups.push(group);}
   }else groups.push(group);
  }
  }
  // An unlabelled group is rendered as shared travel. Never let a neutral
  // shortcut used by only one branch masquerade as everyone's connection.
  for(const value of shared.values())assert.equal(value.lanes.size,lanes.length||1,'Parallel branch needs its own prepared journey');
  result.set(day.date,groups);
 }
 return result;
}
module.exports={validate,journeys};
