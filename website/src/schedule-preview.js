// Real demo-page interaction; local rehearsal transport never claims a Sheets ACK.
(()=>{
 const config=JSON.parse(document.getElementById('schedule-preview-config').textContent);
 const tr=(en,zh)=>document.documentElement.lang==='zh-Hans'?zh:en;
 let model=null,busy=false,origin=null,editing=null,pending=null,editorEpoch=0;
 const dialog=document.createElement('dialog');dialog.className='schedule-dialog schedule-move-dialog';dialog.setAttribute('aria-labelledby','schedule-dialog-heading');dialog.setAttribute('aria-describedby','schedule-dialog-note');document.body.append(dialog);
 const request=async(path,body)=>{const r=await fetch(config.endpoint+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Schedule-Preview':config.token}:{},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(20000)});const v=await r.json();if(!r.ok)throw Error(v.error||'Schedule unavailable');return v;};
 const status=value=>{const n=dialog.querySelector('.schedule-save-status');if(n)n.textContent=value;};
 const icon=name=>lineIcon(name);
 function button(label,glyph,action){const b=document.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=icon(glyph);b.onclick=action;return b;}
 function decorate(){if(!model)return;for(const node of document.querySelectorAll('[data-event-id]')){
  const id=node.dataset.eventId,s=model.stops.find(s=>s.id===id);if(!s?.canEdit)continue;const signature=JSON.stringify([document.documentElement.lang,model.plan.find(p=>p.id===id)?.skipped]);if(node.dataset.scheduleSignature===signature&&node.querySelector('.schedule-card-tools'))continue;node.dataset.scheduleSignature=signature;node.querySelector('.schedule-card-tools')?.remove();
  let frame=node.querySelector(':scope > .schedule-widget-frame');
  if(!frame){const card=node.querySelector(':scope > .timed-stop-card, :scope > .skipped-stop');if(!card)continue;frame=document.createElement('div');frame.className='schedule-widget-frame';card.before(frame);frame.append(card);}
  node.classList.add('schedule-editable');frame.classList.toggle('has-skip-control',s.sourceKind==='attraction');const controls=document.createElement('div');controls.className='schedule-card-tools';
  controls.append(button(tr('Change day or time','调整日期或时间'),'edit',()=>open(id,node)));
  if(s.sourceKind==='attraction'){const skipped=model.plan.find(s=>s.id===id).skipped;controls.append(button(tr(skipped?'Restore for everyone':'Skip for everyone',skipped?'全组恢复':'全组跳过'),skipped?'reload':'close',()=>open(id,node,skipped?'restore':'skip')));}
  frame.append(controls);
 }}
 function redraw(data){const date=trip[selectedDay]?.date;tripData=data;trip=data.days;selectedDay=Math.max(0,trip.findIndex(d=>d.date===date));if(view==='day')show(selectedDay);else if(view==='bookings')bookings(false);else if(view==='about')about();else overview();decorate();}
 function accept(value){if(value.mode!=='local-rehearsal'||value.model.trip!==activeTrip.key)throw Error('Unexpected scheduling response');model=value.model;if(value.data)redraw(value.data);else decorate();}
 async function load(){try{accept(await request('/model'));}catch(e){const banner=document.getElementById('schedule-preview-notice');if(banner)banner.textContent=tr('Itinerary editor unavailable: ','行程编辑器暂不可用：')+e.message;}}
 function close(){if(busy||pending)return;editorEpoch++;dialog.close();origin?.isConnected&&origin.focus();}
 function open(id,card,action='time'){
  if(busy||!model)return;origin=card.contains(document.activeElement)?document.activeElement:card.querySelector('.schedule-card-tools button');editing=id;pending=null;const epoch=++editorEpoch,stop=model.stops.find(s=>s.id===id),plan=model.plan.find(s=>s.id===id);
  dialog.replaceChildren();const h=document.createElement('h2');h.id='schedule-dialog-heading';h.textContent=(action==='time'?(stop.sourceKind==='attraction'?tr('Move ','移动 '):tr('Change time · ','调整时间 · ')):'')+stop.title[document.documentElement.lang==='zh-Hans'?1:0];dialog.append(h);
  const note=document.createElement('p');note.id='schedule-dialog-note';note.className='schedule-context';note.textContent=stop.sourceKind==='attraction'?tr('Move earlier or later using slots that pass the preview city, opening-window, rest and connecting-journey checks. Flights, booked trains and essential transfers stay fixed. Dinner can move separately.','可提前或推迟至通过预览城市停留、开放窗口、休息及衔接路程检查的时段。航班、已预订列车及必要接送保持不变，晚餐时间可单独调整。'):tr('Change the time on this day. Keep travel and fixed commitments intact; linked return timing moves with dinner.','调整当天时间，保留交通和固定安排；晚餐的关联返程时间会一并调整。');note.hidden=action!=='time';dialog.append(note);
  const fields=document.createElement('div');fields.className='schedule-fields';let minutesInput,startInput,customField,timeSelect,dayChoices,choiceNote,chosenDate=plan.date,available=null,checking=false,choiceSerial=0,debounce;
  const dateLabel=date=>{const index=trip.findIndex(d=>d.date===date);return tr('Day '+(index+1),'第'+(index+1)+'天')+' · '+new Intl.DateTimeFormat(document.documentElement.lang==='zh-Hans'?'zh-SG':'en-SG',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));};
  const startValue=()=>timeSelect?.value==='custom'?startInput.value:timeSelect?.value;
  const canApply=()=>!checking&&Number.isSafeInteger(Number(minutesInput?.value))&&available?.dates.some(d=>d.date===chosenDate&&d.times.includes(startValue()));
  const refreshApply=()=>{apply.disabled=busy||(!pending&&action==='time'&&!canApply());};
  function renderTimes(){
   const previous=startValue()||plan.start,times=available?.dates.find(d=>d.date===chosenDate)?.times??[];timeSelect.replaceChildren();
   const shown=times.filter((t,i)=>i===0||i===times.length-1||Number(t.slice(3))%15===0||t===previous||t===plan.start);
   for(const value of shown){const o=document.createElement('option');o.value=value;o.textContent=formatTimes(value);timeSelect.append(o);}
   if(times.length){const custom=document.createElement('option');custom.value='custom';custom.textContent=tr('Another time…','其他时间…');timeSelect.append(custom);timeSelect.value=times.includes(previous)?previous:times[0];}
   else{const empty=document.createElement('option');empty.value='';empty.textContent=tr('No available times','没有可用时段');timeSelect.append(empty);}
   timeSelect.disabled=!times.length;startInput.hidden=true;customField.hidden=true;refreshApply();
  }
  function renderDays(){
   if(!dayChoices)return;dayChoices.replaceChildren();const legend=document.createElement('legend');legend.textContent=tr('Choose a day','选择日期');dayChoices.append(legend);
   if(!available.dates.some(d=>d.date===chosenDate&&d.times.length))chosenDate=available.dates.find(d=>d.times.length)?.date??plan.date;
   for(const day of available.dates){const label=document.createElement('label');label.className='schedule-day-choice';const radio=document.createElement('input');radio.type='radio';radio.name='schedule-target-day';radio.value=day.date;radio.disabled=!day.times.length;radio.checked=day.date===chosenDate;const copy=document.createElement('span'),title=document.createElement('strong'),hint=document.createElement('small');title.textContent=dateLabel(day.date)+(day.date===plan.date?tr(' · Current',' · 当前'):'');hint.textContent=day.times.length?tr('Available preview slots','可用预览时段'):day.blocked==='city'?tr('Outside this city stay','不在此城市停留日期内'):day.blocked==='duration'?tr('Too short for this activity','短于此活动所需时间'):tr('Doesn’t fit around the current plan','与当前行程时间冲突');copy.append(title,hint);label.append(radio,copy);radio.addEventListener('change',()=>{chosenDate=day.date;renderTimes();});dayChoices.append(label);}
  }
  async function refreshChoices(){
   const serial=++choiceSerial;checking=true;available=null;timeSelect.disabled=true;refreshApply();choiceNote.textContent=tr('Checking available times…','正在检查可用时段…');
   if(!Number.isSafeInteger(Number(minutesInput.value))||Number(minutesInput.value)<Number(minutesInput.min)||Number(minutesInput.value)>=1440){checking=false;choiceNote.textContent=tr('Enter a positive whole number of minutes.','请输入正整数分钟数。');refreshApply();return;}
   const revision=model.sourceRevision,minutes=Number(minutesInput.value);
   try{const value=await request('/choices',{trip:model.trip,before:revision,id,minutes});if(epoch!==editorEpoch||serial!==choiceSerial||!dialog.open)return;if(value.v!==1||value.trip!==model.trip||value.sourceRevision!==revision||value.id!==id||value.minutes!==minutes)throw Error('Schedule changed; reopen this editor');available=value;checking=false;renderDays();renderTimes();choiceNote.textContent=plan.skipped?tr('This activity stays skipped until you restore it.','此活动将保持跳过状态，直至你恢复它。'):tr('Times include travel and fixed commitments.','时段已检查交通及固定安排。');refreshApply();}
   catch(e){if(epoch!==editorEpoch||serial!==choiceSerial||!dialog.open)return;checking=false;available=null;choiceNote.textContent=tr('Unable to check times: ','无法检查时段：')+e.message;refreshApply();}
  }
  if(action==='time'){
   if(stop.sourceKind==='attraction'){dayChoices=document.createElement('fieldset');dayChoices.className='schedule-day-choices';const legend=document.createElement('legend');legend.textContent=tr('Choose a day','选择日期');dayChoices.append(legend);dialog.append(dayChoices);}
   else{const day=document.createElement('p');day.className='schedule-current-day';day.textContent=dateLabel(plan.date);dialog.append(day);}
   const add=(label,input)=>{const l=document.createElement('label');l.append(document.createTextNode(label),input);fields.append(l);};
   timeSelect=document.createElement('select');timeSelect.disabled=true;add(tr('Start','开始'),timeSelect);
   minutesInput=document.createElement('input');minutesInput.type='number';minutesInput.min=stop.minimumMinutes;minutesInput.max=1439;minutesInput.step=1;minutesInput.required=true;minutesInput.value=plan.minutes;add(tr('Minutes','分钟'),minutesInput);
   startInput=document.createElement('input');startInput.type='time';startInput.value=plan.start;startInput.hidden=true;startInput.setAttribute('aria-label',tr('Another start time','其他开始时间'));customField=document.createElement('label');customField.className='schedule-custom-time';customField.hidden=true;customField.append(document.createTextNode(tr('Start at','开始于')),startInput);fields.append(customField);
   timeSelect.addEventListener('change',()=>{startInput.hidden=timeSelect.value!=='custom';customField.hidden=startInput.hidden;refreshApply();});startInput.addEventListener('input',refreshApply);
   minutesInput.addEventListener('input',()=>{clearTimeout(debounce);choiceSerial++;available=null;checking=true;refreshApply();debounce=setTimeout(refreshChoices,300);});
   if(['lunch','dinner'].includes(stop.sourceKind)){const warning=document.createElement('span');const update=()=>{warning.textContent=Number(minutesInput.value)<90?tr('Shorter than the 90-minute default.','短于默认的90分钟。'):'';warning.hidden=!warning.textContent;};minutesInput.parentElement.append(warning);minutesInput.addEventListener('input',update);update();}
   dialog.append(fields);choiceNote=document.createElement('p');choiceNote.className='schedule-choice-note';choiceNote.setAttribute('role','status');dialog.append(choiceNote);
  }else{const p=document.createElement('p');p.textContent=tr(action==='skip'?'Skip for the whole group? The card and its details are retained.':'Restore this activity for the whole group?',action==='skip'?'全组跳过？卡片与全部资料会保留。':'为全组恢复此活动？');dialog.append(p);}
  const out=document.createElement('p');out.className='schedule-save-status';out.setAttribute('role','status');out.setAttribute('aria-live','polite');dialog.append(out);
  const actions=document.createElement('div');actions.className='schedule-dialog-actions';const apply=document.createElement('button');apply.type='button';apply.textContent=tr('Apply to preview','应用至预览');apply.onclick=async()=>{
   if(busy)return;if(!pending&&action==='time'&&(!canApply()||!minutesInput.reportValidity()))return;
   const op=action==='time'?{id,kind:'time',date:chosenDate,start:startValue(),minutes:Number(minutesInput.value)}:{id,kind:action};
   if(!pending)pending={v:1,trip:model.trip,attempt:crypto.randomUUID(),before:model.sourceRevision,action:{kind:'apply',operations:[op]}};
   busy=true;apply.disabled=true;cancel.disabled=true;status(tr('Checking the complete plan…','正在检查完整行程…'));
   try{const result=await request('/apply',pending);accept(result);pending=null;busy=false;editorEpoch++;dialog.close();const node=document.querySelector('[data-event-id="'+id+'"] .schedule-card-tools button');node?.focus();}
   catch(e){const uncertain=/unknown|timeout|abort|fetch|network/i.test(e.message);status(uncertain?tr('Outcome unknown. Retry to check this preview.','结果尚未确认，请重试以检查此预览。'):tr('Not applied: ','未应用：')+e.message);if(!uncertain)pending=null;else{apply.textContent=tr('Retry this preview change','重试此次预览修改');dialog.querySelectorAll('input,select').forEach(input=>input.disabled=true);}}
   finally{busy=false;refreshApply();cancel.disabled=false;}
  };
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent=tr('Cancel','取消');cancel.onclick=close;actions.append(apply,cancel);
  const footer=document.createElement('div');footer.className='schedule-preview-meta';const scope=document.createElement('span');scope.textContent=tr('Local preview · Not saved to Sheets','本地预览 · 不保存至表格');footer.append(scope);
  if(model.history.length){const undo=document.createElement('button');undo.type='button';undo.textContent=tr('Undo last preview change','撤销上次预览修改');undo.onclick=async()=>{if(busy||pending)return;busy=true;try{accept(await request('/apply',{v:1,trip:model.trip,attempt:crypto.randomUUID(),before:model.sourceRevision,action:{kind:'undo',transaction:model.history.at(-1).id}}));busy=false;editorEpoch++;dialog.close();}catch(e){status(e.message);}finally{busy=false;}};footer.append(undo);}
  dialog.append(actions,footer);dialog.showModal();refreshApply();if(action==='time')refreshChoices();
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 new MutationObserver(()=>decorate()).observe(panel,{childList:true,subtree:true});
 new MutationObserver(()=>decorate()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 // Tool insertion itself also mutates the panel. Decorate only missing/stale controls.
 load();
})();
