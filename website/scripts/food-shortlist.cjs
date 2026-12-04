// Sheet-owned reusable candidates. Meal assignment is explicit; votes and
// scheduling remain separate, and consideration never consumes a restaurant.
const assert=require('node:assert/strict');
const headers={
 'Food shortlist':['Choice ID','Place ID','Cuisine','菜系','Note','备注','Lunch','Dinner','From day','Until day'],
 'Food meals':['Event ID','Use shortlist','Intro','简介','Area place','Max travel minutes'],
};
const id=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(value);
function prepare(tables,model,{allowSynthetic=false}={}){
 const places=new Map(model.tables.Places.map(p=>[p['Place ID'],p])),days=new Map(model.tables.Days.map(d=>[d['Day ID'],d])),events=new Map(model.events.map(e=>[e['Event ID'],e]));
 const candidates=[],usedPlaces=new Set(),usedIds=new Set(),meals=new Map();
 for(const row of tables['Food shortlist']??[]){
  const [choice,place,cuisine,zh,note,noteZh,lunch,dinner,from,until]=row,p=places.get(place);
  assert.ok(id(choice)&&!usedIds.has(choice)&&p?.Kind==='restaurant'&&!usedPlaces.has(place),'Invalid or duplicate shortlist restaurant identity');
  usedIds.add(choice);usedPlaces.add(place);
  assert.ok([cuisine,zh].every(v=>typeof v==='string'&&v.trim())&&[note,noteZh].every(v=>typeof v==='string'),'Invalid bilingual shortlist details');
  assert.ok(['yes','no'].includes(lunch)&&['yes','no'].includes(dinner)&&(lunch==='yes'||dinner==='yes'),'Invalid shortlist meal eligibility');
  assert.ok(from===''&&until===''||days.has(from)&&days.has(until)&&days.get(from).Date<=days.get(until).Date,'Invalid shortlist day window');
  candidates.push({'Choice ID':choice,'Place ID':place,Cuisine:cuisine,'菜系':zh,Note:note,'备注':noteZh,city:p['City ID'],meals:[...(lunch==='yes'?['lunch']:[]),...(dinner==='yes'?['dinner']:[])],from:from?days.get(from).Date:null,until:until?days.get(until).Date:null});
 }
 for(const [event,enabled,intro,introZh,origin,rawLimit]of tables['Food meals']??[]){
  const e=events.get(event);assert.ok(!meals.has(event)&&e&&['lunch','dinner'].includes(e.Kind)&&e.Party==='all'&&e.State==='scheduled'&&['yes','no'].includes(enabled),'Invalid shortlist meal binding');
  assert.ok([intro,introZh].every(v=>typeof v==='string')&&Boolean(intro.trim())===Boolean(introZh.trim()),'Invalid bilingual shortlist introduction');
  const limit=rawLimit===''?30:typeof rawLimit==='string'&&/^[1-9]\d*$/.test(rawLimit)?Number(rawLimit):rawLimit;
  assert.ok(Number.isSafeInteger(limit)&&limit>0&&limit<=1440,'Invalid food travel limit');
  assert.ok(enabled==='no'&&origin===''||places.has(origin)&&places.get(origin)['City ID']===days.get(e['Day ID'])['City ID'],'Food meal needs an area place in its city');
  meals.set(event,{enabled:enabled==='yes',intro:[intro,introZh],origin,limit});
 }
 const travel=new Map();
 if(meals.size)for(const [from,to,day,raw,mode,status,source]of tables['Travel links']??[]){
  const minutes=typeof raw==='string'&&/^(?:0|[1-9]\d*)$/.test(raw)?Number(raw):raw;
  assert.ok(places.has(from)&&places.has(to)&&days.has(day)&&Number.isSafeInteger(minutes)&&minutes>=0&&minutes<=1440,'Invalid food travel reference or minutes');
  assert.ok(['walk','taxi','train','bus','ferry','flight'].includes(mode)&&['unverified','verified','expired','synthetic'].includes(status),'Invalid food travel mode/evidence');
  const url=new URL(source);assert.ok(url.protocol==='https:'&&!url.username&&!url.password,'Invalid food travel evidence URL');
  const key=JSON.stringify([from,to,day]),values=travel.get(key)??[];
  assert.ok(!values.some(row=>row.mode===mode),'Duplicate food travel evidence');
  values.push({minutes,mode,usable:status==='verified'||allowSynthetic&&status==='synthetic'});travel.set(key,values);
 }
 return {candidates,meals,travel,placeCities:new Map([...places].map(([id,p])=>[id,p['City ID']]))};
}
function choices(shortlist,event,city,date,existing){
 const scope=shortlist?.meals.get(event['Event ID']);
 if(!scope?.enabled)return existing.map(row=>({...row}));
 const inArea=place=>{
  if(shortlist.placeCities.get(place)!==city)return false;
  if(place===scope.origin)return true; // Exact same prepared place requires no journey.
  return (shortlist.travel.get(JSON.stringify([scope.origin,place,event['Day ID']]))??[]).some(row=>row.usable&&row.minutes<=scope.limit);
 };
 const eligible=candidate=>candidate.city===city&&candidate.meals.includes(event.Kind)&&(!candidate.from||date>=candidate.from)&&(!candidate.until||date<=candidate.until)&&inArea(candidate['Place ID']);
 const byPlace=new Map(shortlist.candidates.map(row=>[row['Place ID'],row]));
 const result=existing.filter(row=>inArea(row['Place ID'])&&(!byPlace.has(row['Place ID'])||eligible(byPlace.get(row['Place ID'])))).map(row=>({...row}));
 const seen=new Set(result.map(row=>row['Place ID'])),ids=new Map(result.map(row=>[row['Choice ID'],row['Place ID']]));
 for(const candidate of shortlist.candidates){
  if(!eligible(candidate)||seen.has(candidate['Place ID']))continue;
  assert.ok(!ids.has(candidate['Choice ID'])||ids.get(candidate['Choice ID'])===candidate['Place ID'],'Shortlist choice ID conflicts with an existing meal choice');
  const {'Choice ID':id,'Place ID':place,Cuisine,'菜系':zh,Note,'备注':noteZh}=candidate;
  result.push({'Choice ID':id,'Place ID':place,Cuisine,'菜系':zh,Note,'备注':noteZh,'Event ID':event['Event ID']});seen.add(place);ids.set(id,place);
 }
 return result;
}
module.exports={headers,prepare,choices};
