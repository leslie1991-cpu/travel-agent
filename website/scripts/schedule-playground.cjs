// Pure, local-only interaction model. Not a Website Data schema or write API.
function createSchedulePlayground() {
 const clone=value=>JSON.parse(JSON.stringify(value));
 const clock=value=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Invalid clock');return Number(value.slice(0,2))*60+Number(value.slice(3));};
 const time=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
 const pair=(en,zh)=>[en,zh];
 function fixture(scenario='rest'){const source={
  days:[{id:'arrival',title:pair('Day 1 · Arrival','第1天 · 抵达')},{id:'departure',title:pair('Day 2 · Leave Fuzhou','第2天 · 离开福州')},{id:'next-city',title:pair('Day 3 · Next city','第3天 · 下一座城市')}],
  // Every boundary, route allowance and opening window below is invented for UI review.
  stays:[{cityId:'fuzhou',day:'arrival',from:'12:00',until:'23:59'},{cityId:'fuzhou',day:'departure',from:'00:00',until:'12:00'}],
  events:[
   {id:'flight',day:'arrival',start:'11:40',minutes:20,kind:'flight',fixed:true,title:pair('Flight arrival','航班抵达'),note:pair('Fixed flight. Arrival time is an illustrative example.','固定航班；抵达时间仅为示例。')},
   {id:'transfer',day:'arrival',start:'12:00',minutes:60,kind:'Taxi',fixed:true,title:pair('Airport → hotel','机场 → 酒店'),note:pair('Essential arrival transfer stays in place.','保留必要的抵达接送安排。')},
   {id:'rest',day:'arrival',start:'13:00',minutes:90,kind:'Hotel',fixed:true,title:pair('Check in & rest','入住与休息'),note:pair('Keep the hotel; adjust how long you rest.','保留酒店安排，可调整休息时间。')},
   {id:'lanes',day:'arrival',start:'15:00',minutes:90,kind:'Attraction',cityId:'fuzhou',fixed:false,title:pair('Sanfang Qixiang','三坊七巷'),note:pair('Historic lanes and courtyard houses. All timings and constraints on this page are illustrative, not verified opening hours or routes.','历史街巷与院落民居。本页时间与限制均为示例，未经开放时间或路线核实。'),
    windows:[{day:'arrival',from:'15:00',until:'19:30',latestEnd:'19:30',beforeMinutes:30,afterMinutes:30,verified:true},{day:'departure',from:'09:00',until:'11:30',latestEnd:'11:30',beforeMinutes:30,afterMinutes:30,verified:true}]},
   {id:'dinner',day:'arrival',start:'18:00',minutes:60,kind:'Food',cityId:'fuzhou',fixed:false,meal:true,title:pair('Dinner near hotel','酒店附近晚餐'),note:pair('Unbooked dinner can move later; the return journey and hotel arrival move with it.','未预订的晚餐可推迟，返程与抵达酒店时间随之调整。'),windows:[{day:'arrival',from:'17:30',until:'21:00',latestEnd:'21:00',beforeMinutes:30,afterMinutes:0,verified:true}]},
   {id:'return',follows:'dinner',day:'arrival',start:'19:00',minutes:30,kind:'Taxi',fixed:true,title:pair('Return to hotel','返回酒店'),note:pair('Follows dinner, keeping the 30-minute journey to the hotel.','随晚餐调整，保留30分钟返回酒店的路程。')},
   {id:'hotel',follows:'dinner',latestArrival:'22:00',day:'arrival',start:'19:30',minutes:0,kind:'Hotel',fixed:true,title:pair('Overnight hotel','当晚酒店'),note:pair('Same hotel; arrive by the illustrative 22:00 limit.','酒店不变，须在示例限制22:00前抵达。')},
   {id:'lunch',day:'departure',start:'11:30',minutes:30,kind:'Food',fixed:true,title:pair('Lunch before departure','离开前午餐'),note:pair('Meal anchor before the fixed station transfer.','固定车站接送前的用餐节点。')},
   {id:'station',day:'departure',start:'12:00',minutes:60,kind:'Taxi',fixed:true,title:pair('Hotel → station','酒店 → 车站'),note:pair('Leaving the city; sightseeing must finish before this transfer.','即将离开城市，游览须在接送前结束。')},
   {id:'train',day:'departure',start:'13:00',minutes:60,kind:'Train',fixed:true,title:pair('Booked train','已预订列车'),note:pair('Fixed service; cannot move or skip.','固定班次，不可移动或跳过。')},
   {id:'next-hotel',day:'next-city',start:'09:00',minutes:0,kind:'Hotel',fixed:true,title:pair('Hotel in the next city','下一座城市的酒店'),note:pair('Fuzhou sightseeing cannot be moved here.','福州的游览不能移到此日。')}
  ]};
  if(scenario==='energetic'){const stop=source.events.find(e=>e.id==='lanes');stop.day='departure';stop.start='09:00';}
  return source;
 }
 const reasons={meal:pair('Keep dinner on this day; change its time instead','保留当天晚餐，仅调整时间'),hotel:pair('Return journey or hotel arrival limit would be exceeded','超出返程或抵达酒店时间限制'),fixed:pair('Fixed arrangement','固定安排'),city:pair('Outside your city stay','已离开此城市'),unknown:pair('Opening hours or connecting journeys need verification','开放时间或衔接路线待核实'),window:pair('Not enough time before the next commitment','下一个安排前时间不足'),overlap:pair('Conflicts with another activity or transfer','与其他活动或接送冲突'),rest:pair('Not enough time after hotel rest and the outbound journey','休息及出发路程后时间不足')};
 function checkEvent(source,state,id,day,start){
  const event=source.events.find(e=>e.id===id);if(!event)throw Error('Unknown stop');
  if(event.fixed)return {ok:false,reason:'fixed'};
  if(event.meal&&day!==event.day)return {ok:false,reason:'meal'};
  const begin=clock(start),end=begin+event.minutes;
  const stay=source.stays.find(s=>s.cityId===event.cityId&&s.day===day&&begin>=clock(s.from)&&end<=clock(s.until));
  if(!stay)return {ok:false,reason:'city'};
  const window=event.windows.find(w=>w.day===day);
  if(!window||!window.verified||!Number.isSafeInteger(window.beforeMinutes)||!Number.isSafeInteger(window.afterMinutes))return {ok:false,reason:'unknown'};
  if(begin<clock(window.from)||end>clock(window.until)||end>clock(window.latestEnd))return {ok:false,reason:'window'};
  for(const other of source.events){
   if(other.id===id)continue;
   const value=state.changes[other.id]??other;if(value.status==='skipped'||value.day!==day)continue;
   const otherStart=clock(value.start),otherEnd=otherStart+(other.id==='rest'?state.restMinutes:other.minutes);
   // A verified before/after allowance connects the candidate to its neighbours.
   if(otherStart<=begin&&otherEnd>begin-window.beforeMinutes)return {ok:false,reason:other.id==='rest'?'rest':'overlap'};
   if(otherStart>begin&&otherStart<end+window.afterMinutes)return {ok:false,reason:'overlap'};
  }
  return {ok:true};
 }
 function setMove(source,state,id,day,start){
  state.changes[id]={day,start,status:'scheduled'};
  if(id!=='dinner')return;
  const dinner=source.events.find(e=>e.id===id),delta=clock(start)-clock(dinner.start);
  for(const dependent of source.events.filter(e=>e.follows===id)){
   const minute=clock(dependent.start)+delta;
   if(minute<0||minute>=1440)throw Error('hotel');
   state.changes[dependent.id]={day,start:time(minute),status:'scheduled'};
  }
 }
 function validate(source,state){
  for(const event of source.events.filter(e=>!e.fixed)){
   const value=state.changes[event.id]??event;if(value.status==='skipped'){if(event.meal)return {ok:false,reason:'meal'};continue;}
   const result=checkEvent(source,state,event.id,value.day,value.start);if(!result.ok)return result;
  }
  const dinner=source.events.find(e=>e.id==='dinner'),value=state.changes.dinner??dinner;
  for(const dependent of source.events.filter(e=>e.follows==='dinner')){
   const moved=state.changes[dependent.id]??dependent;
   if(moved.day!==value.day||clock(moved.start)!==clock(value.start)+clock(dependent.start)-clock(dinner.start))return {ok:false,reason:'hotel'};
   const end=clock(moved.start)+dependent.minutes;
   if(!source.stays.some(stay=>stay.cityId===dinner.cityId&&stay.day===moved.day&&clock(moved.start)>=clock(stay.from)&&end<=clock(stay.until))||dependent.latestArrival&&clock(moved.start)>clock(dependent.latestArrival))return {ok:false,reason:'hotel'};
   for(const fixed of source.events.filter(e=>e.fixed&&!e.follows)){
    const other=state.changes[fixed.id]??fixed;
    if(other.day===moved.day&&clock(other.start)<end&&clock(other.start)+(fixed.id==='rest'?state.restMinutes:fixed.minutes)>clock(moved.start))return {ok:false,reason:'overlap'};
   }
  }
  return {ok:true};
 }
 function check(source,state,id,day,start){
  if(id!=='dinner'||source.events.find(e=>e.id===id)?.fixed)return checkEvent(source,state,id,day,start);
  clock(start);
  const next=clone(state);try{setMove(source,next,id,day,start);}catch(error){if(error.message==='hotel')return {ok:false,reason:'hotel'};throw error;}
  return validate(source,next);
 }
 function options(source,state,id,day){
  const slots=[];let blocked='city';
  for(let minute=0;minute<24*60;minute+=30){const result=check(source,state,id,day,time(minute));if(result.ok)slots.push(time(minute));else if(result.reason!=='city')blocked=result.reason;}
  return {day,slots,reason:slots.length?null:blocked};
 }
 function initial(){return {restMinutes:90,changes:{},history:[]};}
 function apply(source,state,action){
  const next=clone(state);
  if(action.type==='undo'){if(!next.history.length)throw Error('Nothing to undo');const previous=next.history.pop();return {...previous,history:next.history};}
  if(action.type==='rest'){
   if(![90,120,150,180,210,240].includes(action.minutes))throw Error('Invalid rest duration');
   next.restMinutes=action.minutes;
  }else{
   const event=source.events.find(e=>e.id===action.id);if(!event)throw Error('Unknown stop');if(event.fixed)throw Error('Fixed arrangement');
   if(action.type==='skip'&&event.meal)throw Error('meal');
   if(action.type==='skip')next.changes[event.id]={day:(next.changes[event.id]??event).day,start:(next.changes[event.id]??event).start,status:'skipped'};
   else if(action.type==='move')setMove(source,next,event.id,action.day,action.start);
   else throw Error('Unknown action');
  }
  const result=validate(source,next);if(!result.ok)throw Error(result.reason);
  next.history.push({restMinutes:state.restMinutes,changes:clone(state.changes)});
  return next;
 }
 return {fixture,initial,check,options,apply,reasons};
}
module.exports={createSchedulePlayground};
