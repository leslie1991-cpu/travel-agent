const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createSchedulePlayground}=require('./schedule-playground.cjs');
function previewSchedulePlayground(template){
 const api=createSchedulePlayground(),source=api.fixture(),cards={};
 const element=()=>({addEventListener(){},querySelectorAll(){return []},classList:{add(){},toggle(){}}});
 const document={documentElement:{lang:'en'},getElementById:element,querySelectorAll:()=>[],querySelector:element};
 const ctx=vm.createContext({document,URL,URLSearchParams,Intl,Date,AbortSignal,Map,setTimeout,clearTimeout,
  window:{matchMedia:()=>({matches:false})},localStorage:{getItem:()=>null},fetch:()=>Promise.reject(Error('Offline synthetic review'))});
 vm.runInContext(template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/,'\n'),ctx);
 vm.runInContext("tripData={images:{lanes:{path:'/images/cn4/sanfang-qixiang-banner.webp',alt:['Sanfang Qixiang','三坊七巷']}}};",ctx);
 for(const lang of ['en','zh-Hans']){
  document.documentElement.lang=lang;cards[lang]={};
  for(const event of source.events){
   const starts=event.fixed&&!event.follows?[event.start]:Array.from({length:48},(_,i)=>String(Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00'));
   for(const start of starts)for(const minutes of event.id==='rest'?[90,120,150,180,210,240]:[event.minutes]){
    ctx.event={...event,start,minutes};
    cards[lang][event.id+':'+start+':'+minutes]=vm.runInContext("timedStop(text(event.title),event.start,'<p>'+esc(text(event.note))+'</p>',{schedule:[event.start,event.minutes],type:event.kind,flight:event.kind==='flight',photo:event.id==='lanes'?'lanes':undefined,description:event.id==='lanes'?local('Historic lanes and courtyard houses','历史街巷与院落民居'):undefined})",ctx);
   }
  }
 }
 const icons=Object.fromEntries(['edit','close','reload'].map(name=>[name,vm.runInContext('lineIcon('+JSON.stringify(name)+')',ctx)]));
 const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Flexible day · Emilie Travel</title><style>${template.match(/<style>([\s\S]*?)<\/style>/)[1]}
 .schedule-review-tools,.schedule-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
 .schedule-review button,.schedule-review select{font-size:var(--text-label);font-weight:var(--weight-medium);min-height:var(--action-size-compact);padding:var(--compact-action-pad-block) var(--compact-action-pad-inline);color:var(--ink);background:var(--card);border:1px solid var(--border);border-radius:8px;max-width:100%}
 .schedule-review button:disabled{color:var(--muted);cursor:default;border-style:dotted}
 .schedule-review label{font-size:var(--text-support)}
 .schedule-actions{grid-column:1;margin:0;padding:8px 12px}
 .schedule-actions p{margin:0;font-size:var(--text-label);color:var(--muted)}
 .schedule-card-frame{position:relative;min-width:0}
 .schedule-card-frame>.timed-stop-card>summary{position:relative;display:grid;grid-template-columns:clamp(70px,21vw,110px) minmax(0,1fr);row-gap:6px}
 .schedule-card-frame>.timed-stop-card>summary:after{position:absolute;bottom:10px;right:12px;margin:0}
 .schedule-card-frame .stop-copy{display:contents}
 .schedule-card-frame .stop-copy h3{grid-column:1/-1;grid-row:1;padding-inline-end:calc(2 * var(--action-size-compact) + 12px);min-height:var(--action-size-compact)}
 .schedule-card-frame summary>img{grid-column:1;grid-row:2/span 2;align-self:start}
 .schedule-card-frame .stop-description,.schedule-card-frame .stop-duration{grid-column:2;margin:0;align-self:start}
 .schedule-card-frame .stop-description{grid-row:2}
 .schedule-card-frame .stop-duration{grid-row:3;padding-inline-end:20px}
 .schedule-card-frame summary:not(:has(>img)){grid-template-columns:minmax(0,1fr)}
 .schedule-card-frame summary:not(:has(>img)) .stop-description,.schedule-card-frame summary:not(:has(>img)) .stop-duration{grid-column:1}
 .schedule-card-frame .schedule-state{grid-column:1/-1;grid-row:4}
 .schedule-dotted .schedule-card-frame .schedule-state{grid-row:2}
 .schedule-card-tools{position:absolute;top:8px;right:8px;display:flex;gap:4px}
 .schedule-review .schedule-icon-action{display:grid;place-items:center;flex:none;width:var(--action-size-compact);height:var(--action-size-compact);padding:var(--compact-action-pad-block)}
 .schedule-state{font-size:var(--text-label);font-weight:var(--weight-medium);color:var(--muted)}
 .schedule-review .schedule-dotted .timed-stop-card{border:1px dotted var(--muted)}
 .schedule-review .schedule-dotted>.rail-time{display:none}
 .schedule-review .schedule-dotted .stop-description,.schedule-review .schedule-dotted .stop-duration,.schedule-review .schedule-dotted summary img{display:none}
 .schedule-choice{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:8px;padding:8px 0}
 .schedule-choice input{margin:4px 0}
 .schedule-choice span span{display:block;color:var(--muted);font-size:var(--text-support);font-weight:var(--weight-normal)}
 .schedule-move-dialog{box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;margin:auto;padding:16px;border:1px solid var(--border);border-radius:16px;background:var(--paper);color:var(--ink);box-shadow:0 16px 60px #0003}
 .schedule-move-dialog::backdrop{background:#0006;backdrop-filter:blur(3px)}
 .schedule-move-dialog h2{margin:0 0 8px;font-size:var(--text-section);font-weight:var(--weight-heading)}
 .schedule-review fieldset{min-width:0;border:1px solid var(--border);border-radius:12px;padding:12px;margin:12px 0}
 .schedule-review legend{font-weight:var(--weight-medium)}
 .schedule-review .schedule-note{color:var(--muted);font-size:var(--text-support);margin:6px 0 12px}
 .schedule-review #move-notice:empty{display:none}
 .schedule-review #move-notice{font-size:var(--text-support);color:var(--muted);margin:8px 0}
 .schedule-review #notice{min-height:1.5em;font-size:var(--text-support);margin:8px 0}
 .schedule-future-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:8px 0}
 .schedule-future-row p{margin:0;font-size:var(--text-support)}
 .schedule-review [hidden]{display:none}
 </style></head><body><main class="schedule-review"><header><h1 id="heading"></h1><p id="intro" class="schedule-note"></p><div class="schedule-review-tools"><button id="language" type="button">中文</button><button id="theme" type="button"></button><button id="undo" type="button"></button><button id="reset" type="button"></button></div></header>
 <p id="notice" role="status" aria-live="polite" aria-atomic="true"></p>
 <div class="schedule-review-tools"><label for="scenario" id="scenario-label"></label><select id="scenario"></select><label for="day" id="day-label"></label><select id="day"></select></div>
 <section id="future-panel" hidden aria-labelledby="future-heading"><h3 id="future-heading"></h3><div id="future-stops"></div></section>
 <section aria-label="Itinerary example"><div id="timeline" class="day-timeline plain-timeline"></div></section>
 </main><dialog id="move-panel" class="schedule-review schedule-move-dialog" aria-labelledby="move-heading" aria-describedby="move-note"><h2 id="move-heading"></h2><p id="move-note" class="schedule-note"></p><fieldset id="choices"></fieldset><p id="move-notice" role="status" aria-live="polite" aria-atomic="true"></p><div class="schedule-review-tools"><label id="time-label" for="move-time"></label><select id="move-time"></select><button id="apply" type="button"></button><button id="cancel" type="button"></button></div></dialog><script>
 const api=(${createSchedulePlayground.toString()})();let source=${json(source)};const cards=${json(cards)},icons=${json(icons)};
 (${playgroundUI.toString()})();
 </script></body></html>`;
}
// Browser-only controller. No network, storage, identity or Google write capability.
function playgroundUI(){
 let state=api.initial(),lang='en',day='arrival',editing=null,dark=false,scenario='rest',moveTrigger=null;
 const $=id=>document.getElementById(id),tr=(en,zh)=>lang==='en'?en:zh,text=pair=>pair[lang==='en'?0:1];
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const label=id=>text(source.days.find(d=>d.id===id).title);
 function notice(message){$('notice').textContent=message;$('move-notice').textContent=editing?message:'';}
 function failure(error){return api.reasons[error.message]?text(api.reasons[error.message]):tr('That adjustment cannot be applied.','无法应用此调整。');}
 function change(action){try{state=api.apply(source,state,action);editing=null;render();notice(tr('Example updated locally. No Sheet was changed.','示例已在本页更新，未更改表格。'));return true;}catch(error){notice(failure(error));return false;}}
 function iconAction(action,id,icon,label){return '<button type="button" class="schedule-icon-action" data-'+action+'="'+esc(id)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icons[icon]+'</button>';}
 function card(event,value,ghost){
  const minutes=event.id==='rest'?state.restMinutes:event.minutes;
  let html=cards[lang][event.id+':'+(ghost?event.start:value.start)+':'+minutes];
  const skipped=value.status==='skipped',status=ghost?tr('Moved to ','已移至 ')+label(value.day):skipped?tr('Skipped','已跳过'):value.day!==event.day?tr('Moved from ','移自 ')+label(event.day):'';
  let actions='',tools='';
  if(event.id==='rest'){
   const options=[90,120,150,180,210,240].map(n=>{
    let disabled=false;try{api.apply(source,state,{type:'rest',minutes:n});}catch{disabled=true;}
    const until=13*60+n,clock=String(Math.floor(until/60)).padStart(2,'0')+':'+String(until%60).padStart(2,'0');
    return '<option value="'+n+'"'+(n===state.restMinutes?' selected':'')+(disabled?' disabled':'')+'>'+esc(clock+(disabled?tr(' · move or skip sightseeing first',' · 请先移动或跳过游览'):''))+'</option>';
   }).join('');
   actions='<label for="rest">'+tr('Rest until','休息至')+'</label><select id="rest">'+options+'</select>';
  }else if(!event.fixed&&!ghost){
   const title=text(event.title);
   tools=iconAction('move',event.id,'edit',(event.meal?tr('Change time for ','调整时间：'):tr('Change day or time for ','调整日期或时间：'))+title)+
    (event.meal?'':skipped?iconAction('restore',event.id,'reload',tr('Restore ','恢复：')+title):iconAction('skip',event.id,'close',tr('Skip ','跳过：')+title));
  }
  if(status)html=html.replace(/<h3\b[^>]*>/,heading=>'<span class="schedule-state">'+esc(status)+'</span>'+heading);
  if(event.fixed&&!event.follows&&event.id!=='rest')html=html.replace('</h3>',' <span class="schedule-state">· '+tr('Fixed','固定')+'</span></h3>');
  if(event.follows)html=html.replace('</h3>',' <span class="schedule-state">· '+tr('Follows dinner','随晚餐调整')+'</span></h3>');
  html=html.replace('class="stop timed-stop"','class="stop timed-stop'+(ghost||skipped?' schedule-dotted':'')+'" data-event="'+event.id+'"');
  if(tools)html=html.replace('<details class="timed-stop-card">','<div class="schedule-card-frame"><details class="timed-stop-card">').replace('</details></div>','</details><div class="schedule-card-tools" role="group" aria-label="'+esc(tr('Adjust stop','调整此站'))+'">'+tools+'</div></div></div>');
  return html.replace('</details></div>','</details>'+(actions?'<div class="schedule-actions">'+actions+'</div>':'')+'</div>');
 }
 function render(){
  const open=[...document.querySelectorAll('[data-event] details[open]')].map(node=>node.closest('[data-event]').dataset.event);
  document.documentElement.lang=lang;
  $('heading').textContent=tr('A more flexible day','更灵活的一天');
  $('intro').textContent=tr('Local prototype · timings, city boundaries and route allowances are invented for review. Nothing saves to Sheets; reloading resets the example.','本地原型 · 时间、城市停留范围与路程预留均为评审示例。不保存至表格，刷新即重置。');
  $('language').textContent=tr('中文','English');$('theme').textContent=dark?tr('Light mode','浅色模式'):tr('Dark mode','深色模式');
  $('undo').textContent=tr('Undo','撤销');$('undo').disabled=!state.history.length;$('reset').textContent=tr('Reset example','重置示例');
  $('day-label').textContent=tr('Review day','查看日期');$('day').innerHTML=source.days.map(d=>'<option value="'+d.id+'"'+(day===d.id?' selected':'')+'>'+esc(text(d.title))+'</option>').join('');
  $('scenario-label').textContent=tr('Example','示例');$('scenario').innerHTML=[['rest',tr('Rest / move later','休息 / 推迟游览')],['energetic',tr('Bring tomorrow forward','提前明天的游览')]].map(([id,title])=>'<option value="'+id+'"'+(id===scenario?' selected':'')+'>'+esc(title)+'</option>').join('');
  const future=source.events.filter(event=>{
   const value=state.changes[event.id]??event;
   return !event.fixed&&!event.meal&&value.status!=='skipped'&&source.days.findIndex(d=>d.id===value.day)>source.days.findIndex(d=>d.id===day);
  });
  $('future-panel').hidden=!future.length;$('future-heading').textContent=tr('From later days','后几天的游览');
  $('future-stops').innerHTML=future.map(event=>{
   const value=state.changes[event.id]??event,available=api.options(source,state,event.id,day);
   return '<div class="schedule-future-row"><p>'+esc(text(event.title))+' · '+esc(label(value.day))+'</p>'+(available.slots.length?'<button type="button" data-forward="'+event.id+'">'+tr('Move to this day','移至当天')+'</button>':'<p>'+esc(text(api.reasons[available.reason]))+'</p>')+'</div>';
  }).join('');
  const events=source.events.flatMap(event=>{
   const value=state.changes[event.id]??event;
   if(value.day===day)return [{event,value,ghost:false}];
   if(event.day===day)return [{event,value,ghost:true}];
   return [];
  }).sort((a,b)=>(a.ghost?a.event.start:a.value.start).localeCompare(b.ghost?b.event.start:b.value.start));
  $('timeline').innerHTML=events.map(item=>card(item.event,item.value,item.ghost)).join('');
  document.querySelectorAll('[data-event] details').forEach(node=>{node.open=open.includes(node.closest('[data-event]').dataset.event);});
  if(editing){renderMove();if(!$('move-panel').open)$('move-panel').showModal();}
  else if($('move-panel').open)$('move-panel').close();
 }
 function openMove(id,kind){$('move-notice').textContent='';moveTrigger={id,kind};editing=id;render();$('choices').querySelector('input:checked:not(:disabled)')?.focus();}
 function dismissMove(){editing=null;render();const trigger=moveTrigger;moveTrigger=null;if(trigger)document.querySelector('[data-'+trigger.kind+'="'+trigger.id+'"]')?.focus();}
 function renderMove(){
  const event=source.events.find(e=>e.id===editing);
  $('move-heading').textContent=(event.meal?tr('Change time · ','调整时间 · '):tr('Move ','移动 '))+text(event.title);
  $('choices').hidden=!!event.meal;
  $('move-note').textContent=event.meal?tr('Change dinner time on this day. The return journey and hotel arrival move together, keeping travel time and the hotel arrival limit.','调整当天晚餐时间。返程和抵达酒店时间随之调整，保留路程时间与抵达限制。'):tr('Move earlier or later using slots that pass the example city, opening-window, rest and connecting-journey checks. Flights, booked trains and essential transfers stay fixed. Dinner can move separately.','可提前或推迟至通过示例城市停留、开放窗口、休息及衔接路程检查的时段。航班、已预订列车及必要接送保持不变，晚餐时间可单独调整。');
  const choices=source.days.filter(d=>!event.meal||d.id===event.day).map(d=>api.options(source,state,editing,d.id)),first=choices.find(c=>c.slots.length&&c.day===day)??choices.find(c=>c.slots.length);
  $('choices').innerHTML='<legend>'+tr('Choose a day','选择日期')+'</legend>'+choices.map(c=>'<label class="schedule-choice"><input type="radio" name="target-day" value="'+c.day+'"'+(!c.slots.length?' disabled':first?.day===c.day?' checked':'')+'><span>'+esc(label(c.day))+'<span>'+esc(c.slots.length?tr('Available example slots','可用示例时段'):text(api.reasons[c.reason]))+'</span></span></label>').join('');
  $('time-label').textContent=tr('Start','开始');$('apply').textContent=tr('Apply to example','应用至示例');$('cancel').textContent=tr('Cancel','取消');
  document.querySelectorAll('[name="target-day"]').forEach(node=>node.onchange=renderTimes);renderTimes();
 }
 function renderTimes(){
  const target=document.querySelector('[name="target-day"]:checked')?.value;
  $('move-time').innerHTML=(target?api.options(source,state,editing,target).slots:[]).map(start=>'<option value="'+start+'">'+start+'</option>').join('');
  const current=state.changes[editing]??source.events.find(e=>e.id===editing);
  if(target&&api.options(source,state,editing,target).slots.includes(current.start))$('move-time').value=current.start;
  $('apply').disabled=!target||!$('move-time').value;
 }
 $('timeline').onclick=event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.skip){change({type:'skip',id:button.dataset.skip});$('undo').focus();}
  if(button.dataset.move)openMove(button.dataset.move,'move');
  if(button.dataset.restore){const original=source.events.find(e=>e.id===button.dataset.restore),value=state.changes[original.id]??original;change({type:'move',id:original.id,day:value.day,start:value.start});$('undo').focus();}
 };
 $('timeline').onchange=event=>{if(event.target.id==='rest'){change({type:'rest',minutes:Number(event.target.value)});$('rest').focus();}};
 $('future-stops').onclick=event=>{const button=event.target.closest('button[data-forward]');if(!button)return;openMove(button.dataset.forward,'forward');};
 $('apply').onclick=()=>{const target=document.querySelector('[name="target-day"]:checked')?.value;if(change({type:'move',id:editing,day:target,start:$('move-time').value})){$('undo').focus();}};
 $('cancel').onclick=dismissMove;
 $('move-panel').oncancel=event=>{event.preventDefault();dismissMove();};
 $('move-panel').onclose=()=>{if(editing&&!$('move-panel').open)dismissMove();};
 $('undo').onclick=()=>{change({type:'undo'});$('day').focus();};
 $('reset').onclick=()=>{state=api.initial();editing=null;day='arrival';render();notice(tr('Example reset.','示例已重置。'));};
 $('scenario').onchange=()=>{scenario=$('scenario').value;source=api.fixture(scenario);state=api.initial();editing=null;day='arrival';render();notice(tr('Example reset. No Sheet was changed.','示例已重置，未更改表格。'));};
 $('language').onclick=()=>{lang=lang==='en'?'zh-Hans':'en';notice('');render();};
 $('theme').onclick=()=>{dark=!dark;document.documentElement.dataset.theme=dark?'dark':'light';render();};
 $('day').onchange=()=>{day=$('day').value;editing=null;render();};
 render();
}
if(require.main===module){
 const output=path.resolve(process.argv[2]??path.join(__dirname,'../.private/schedule-playground/index.html'));
 const repo=path.resolve(__dirname,'../..');assert.ok(!output.startsWith(repo+path.sep)||output.startsWith(path.join(repo,'website/.private/')),'Keep previews private');
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,previewSchedulePlayground(fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8')),{mode:0o600});
 console.log('Local-only scheduling example generated. No Google reads/writes; browser QA pending.');
}
module.exports={previewSchedulePlayground};
