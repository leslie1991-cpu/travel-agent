// Read-only loopback integration. Editing opens the existing signed Google editor;
// neither link clicks nor this bridge send an itinerary write or OAuth credential.
(()=>{
 const config=JSON.parse(document.getElementById('google-schedule-config').textContent);
 if(config.endpoint!=='/__google-demo/snapshot'||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(config.editorEndpoint)||typeof config.checkedAt!=='string'||!Number.isFinite(Date.parse(config.checkedAt)))throw Error('Invalid Google schedule link configuration');
 let model=config.model,revision=config.sourceRevision,busy=false,pending=null,checkedAt=config.checkedAt;
 const tr=(en,zh)=>document.documentElement.lang==='zh-Hans'?zh:en;
 function link(id,intent,label,glyph){
  const url=new URL(config.editorEndpoint);url.searchParams.set('trip','demo');url.searchParams.set('stop',id);url.searchParams.set('intent',intent);url.searchParams.set('lang',document.documentElement.lang==='zh-Hans'?'zh':'en');
  const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.title=label;a.setAttribute('aria-label',label);a.innerHTML=lineIcon(glyph);return a;
 }
 function decorate(){if(!model)return;for(const node of document.querySelectorAll('[data-event-id]')){
  const id=node.dataset.eventId,stop=model.stops.find(s=>s.id===id),plan=model.plan.find(p=>p.id===id);
  if(!stop?.canEdit||!plan||model.fixed.includes(id))continue;
  const signature=JSON.stringify([document.documentElement.lang,plan.skipped]);if(node.dataset.googleScheduleSignature===signature&&node.querySelector('.google-schedule-tools'))continue;
  node.dataset.googleScheduleSignature=signature;node.querySelector('.google-schedule-tools')?.remove();
  let frame=node.querySelector(':scope > .schedule-widget-frame');if(!frame){const card=node.querySelector(':scope > .timed-stop-card, :scope > .skipped-stop');if(!card)continue;frame=document.createElement('div');frame.className='schedule-widget-frame';card.before(frame);frame.append(card);}
  const attraction=stop.sourceKind==='attraction';frame.classList.toggle('has-skip-control',attraction);const tools=document.createElement('div');tools.className='schedule-card-tools google-schedule-tools';
  tools.append(link(id,'time',tr('Change day or time','调整日期或时间'),'edit'));
  if(attraction)tools.append(link(id,plan.skipped?'restore':'skip',tr(plan.skipped?'Restore for everyone':'Skip for everyone',plan.skipped?'全组恢复':'全组跳过'),plan.skipped?'reload':'close'));
  frame.append(tools);
 }}
 function redraw(value){
  const date=trip[selectedDay]?.date,scroll=window.scrollY;
  const key=node=>{const parts=[];for(let item=node;item;item=item.parentElement?.closest?.('details'))parts.unshift(item.id||item.dataset?.dinnerRestaurant||item.dataset?.dinnerDisclosure||item.querySelector('summary')?.textContent?.trim());return JSON.stringify(parts);};
  const opened=new Set([...panel.querySelectorAll('details[open]')].map(key));
  const old={model,revision,tripData,trip,profileTripDirectory,pastTrips,snapshotDate,sourceVerifiedAt,selectedDay};
  const render=()=>{renderUserProfile();if(view==='day')show(selectedDay);else if(view==='bookings')bookings(false);else if(view==='about')about();else overview();panel.querySelectorAll('details').forEach(node=>{if(opened.has(key(node)))node.open=true;});window.scrollTo(0,scroll??0);decorate();};
  pending=null;
  try{
   model=value.model;revision=value.sourceRevision;tripData=value.data.trips.demo;trip=tripData.days;
   profileTripDirectory={registry:value.data.registry,trips:value.data.trips};pastTrips=value.data.pastTrips??[];snapshotDate=value.data.updated;sourceVerifiedAt=value.checkedAt;
   selectedDay=Math.max(0,trip.findIndex(day=>day.date===date));render();pending=null;
  }catch(error){
   ({model,revision,tripData,trip,profileTripDirectory,pastTrips,snapshotDate,sourceVerifiedAt,selectedDay}=old);try{render();}catch{}throw error;
  }
  updateSnapshotAge();
 }
 const status=text=>{const node=document.getElementById('trip-feed-status');if(node)node.textContent=text?' · '+text:'';};
 async function refresh(){
  if(busy||document.hidden)return;busy=true;
  try{
   const response=await fetch(config.endpoint,{method:'GET',credentials:'omit',mode:'same-origin',headers:{'X-Emilie-Demo':config.token},cache:'no-store',signal:AbortSignal.timeout(65000)});
   if(!response.ok)throw Error('snapshot_unavailable');const value=await response.json();
   if(value.v!==1||value.trip!=='demo'||value.model?.trip!=='demo'||value.sourceRevision!==value.model.sourceRevision||!value.data?.trips?.demo||!Number.isFinite(Date.parse(value.checkedAt))||checkedAt&&Date.parse(value.checkedAt)<Date.parse(checkedAt))throw Error('invalid_snapshot');
   checkedAt=value.checkedAt;pending=null;
   if(value.sourceRevision!==revision){if(document.querySelector('dialog[open]'))pending=value;else redraw(value);}else{sourceVerifiedAt=value.checkedAt;updateSnapshotAge();}
   status('');
  }catch(_){pending=null;status(tr('Refresh unavailable','暂时无法刷新'));}finally{busy=false;}
 }
 document.addEventListener('close',()=>{if(pending&&!document.querySelector('dialog[open]')){const value=pending;try{redraw(value);status('');}catch{status(tr('Refresh unavailable','暂时无法刷新'));}}},true);
 new MutationObserver(decorate).observe(panel,{childList:true,subtree:true});
 new MutationObserver(decorate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});setInterval(refresh,60000);decorate();
})();
