/* One controller for the in-trip view and the Google-authenticated ledger. */
function createExpenseUI(options) {
 'use strict';
 const api=options.api||globalThis.EmilieExpenses,root=options.root,tr=options.local,esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const text=pair=>tr(pair[0],pair[1]),key='emilie-expenses:v1:'+options.tripId;
 const sessions=createExpenseUI.sessions||(createExpenseUI.sessions=new Map());
 const sessionOnly=createExpenseUI.sessionOnly||(createExpenseUI.sessionOnly=new Set());
 const uid=()=>globalThis.crypto.randomUUID(),today=()=>new Date().toLocaleDateString('sv-SE');
 let state,tab='expenses',currency=options.currency||'SGD',personal=false,modal=null,dialog=null,trigger=null,notice='',busy=false,storageOK=!sessionOnly.has(key),destroyed=false,storageRaw=null,rateRequest=0;
 const errors={fx:['Enter a rate above 0 (for example, 0.008) and a fee between 0% and 100%.','请输入有效的新币汇率，手续费须为0%至100%。'],invalid:['This record is invalid.','此记录无效。'],amount:['Enter a valid amount with the correct currency precision.','请按币种精度输入有效金额。'],currency:['Choose a supported currency.','请选择支持的币种。'],description:['Add a description (up to 160 characters).','请填写说明（最多160个字符）。'],participants:['Choose the people involved.','请选择参与成员。'],percent:['Percentages must add up to 100%.','百分比合计必须为100%。'],exact:['Amounts must add up to the expense total.','金额合计必须等于支出总额。'],shares:['Enter at least one positive share.','请至少输入一个大于零的份数。'],split:['Check the split values.','请检查分摊数值。'],group:['Choose group members and a payment contact.','请选择组员和收付款联系人。'],name:['Enter a name (up to 120 characters).','请输入姓名或名称（最多120个字符）。'],date:['Enter a valid date.','请输入有效日期。'],refund:['Check the remaining expense amount. Undo its refunds or partial voids before editing or voiding the original.','请检查支出剩余金额。编辑或作废原支出前须先撤销相关退款或部分作废。'],payment:['The payment exceeds the current amount owed or received. Refresh the balances.','还款超过当前应付或应收金额，请刷新余额。'],stale:['The ledger changed. Reload it, then review your entry before saving again.','账本已更改，请重新加载并检查输入后再保存。'],conflict:['This save ID was already used for a different change. Reload the ledger.','此保存编号已用于其他更改，请重新加载账本。'],group_history:['These accounts appear in payment history. Keep their account IDs when regrouping.','这些账户存在还款历史，重新分组时须保留其账户编号。'],limit:['This ledger has reached its record limit. Export a backup and start a new ledger.','账本已达记录上限，请导出备份并建立新账本。']};
 Object.assign(errors,{access:['Google sign-in and permission for this trip are required.','请使用拥有此行程权限的Google账号登录。'],ledger:['The shared ledger could not be read. Ask its organizer to check the file.','无法读取共享账本，请让组织者检查文件。'],busy:['Someone else is saving. Keep your entry open and retry.','其他人正在保存，请保留输入后重试。'],save_unknown:['This may already be saved. Retry the unchanged entry, or reload and check the ledger before adding it again.','此记录可能已保存。请原样重试，或重新加载并检查账本后再添加。']});
 const message=error=>errors[error.message]?text(errors[error.message]):tr('Unable to save or load. Your entry is still open; retry or reload.','无法保存或加载，输入仍保留，请重试或重新加载。');
 const entryCurrencies=()=>options.currencies||[...new Set(['SGD',...(['JPY','CNY','MYR'].includes(options.currency)?[options.currency]:[])])];
 const currentPeople=()=>options.tripParticipants?(options.people||[]).map(p=>state.people.find(x=>x.id===p.id)).filter(Boolean):state.people;
 const netClass=value=>value<0?'expense-owes':value>0?'expense-receives':'expense-settled';
 const money=value=>api.money(value,currency,tr('en','zh-Hans'));
 const personLabel=id=>{const p=state.people.find(x=>x.id===id);return p?text(options.tripParticipants?(options.people.find(x=>x.id===id)?.name||p.name):p.name):id;};
 const payerLabel=id=>{const account=state.accounts.find(a=>a.id===id);return account?personLabel(account.contactId):id;};
 const tabIcon=id=>'<svg class="expense-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+({expenses:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 7h6M9 11h6M9 15h3"/>',balances:'<path d="M12 3v17M7 21h10M4 7h16M6 7l-4 8h8L6 7Zm12 0-4 8h8l-4-8Z"/>',people:'<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3"/>'})[id]+'</svg>';
 const paymentLabel=(payment,side)=>payment[side+'PersonId']?personLabel(payment[side+'PersonId']):payerLabel(payment[side]);
 const accountLabel=id=>{const a=state.accounts.find(x=>x.id===id);return a?text(a.name):id;};
 const identity=id=>options.identity?.(id,state.people.find(x=>x.id===id)?.name)||esc(personLabel(id));
 const mutations=['new','edit','refund','partial_void','void','person','group','payment','reverse','select-all','select-none','select-group'];
 const allowed=action=>!(options.tripParticipants&&action==='person')&&!(options.readOnly&&mutations.includes(action))&&!(options.organizer===false&&['person','group','reverse'].includes(action));
 const button=(action,label,extra='')=>allowed(action)?'<button type="button" data-expense-action="'+action+'" '+extra+'>'+label+'</button>':'';
 const currencies=()=>[...new Set([...entryCurrencies(),options.currency||'SGD',currency,...state.expenses.map(e=>e.currency),...state.payments.map(p=>p.currency)])].sort();
 function localLoad(){
  if(!storageOK)return state||sessions.get(key)||api.initial(options.tripId,options.people);
  let raw;try{raw=localStorage.getItem(key);}catch{storageOK=false;sessionOnly.add(key);return state||sessions.get(key)||api.initial(options.tripId,options.people);}
  storageRaw=raw;if(!raw)return api.initial(options.tripId,options.people);
  const value=api.validate(JSON.parse(raw));if(value.tripId!==options.tripId)throw new Error('invalid');return value;
 }
 async function load(){
  try{state=options.adapter?await options.adapter.load():localLoad();api.validate(state);if(state.tripId!==options.tripId)throw new Error('invalid');if(!options.adapter){sessions.set(key,state);if(storageOK){try{localStorage.setItem(key+':probe','1');localStorage.removeItem(key+':probe');}catch{storageOK=false;sessionOnly.add(key);}}}if(options.tripParticipants&&!options.adapter){for(const p of options.people||[]){if(!state.people.some(x=>x.id===p.id))await commit({id:uid(),revision:state.revision,type:'person',payload:{id:p.id,name:p.name}});}}render();}
  catch(error){root.innerHTML='<section class="expenses-view"><h2>'+tr('Expenses','分账')+'</h2><p role="alert">'+esc(message(error))+'</p>'+button('reload',tr('Reload ledger','重新加载账本'))+'</section>';return false;}
  return true;
 }
 function info(){return options.adapter?tr('Shared ledger · Google sign-in','共享账本 · Google登录'):storageOK?tr('Saved on this device · export a backup to transfer or share','保存在此设备 · 可导出备份以转移或分享'):tr('Saved for this visit only · device storage is unavailable; export before leaving','仅保留在本次访问 · 设备存储不可用，离开前请导出');}
 function netLabel(value){return value===0?tr('Settled up','已结清'):value<0?tr('Owes ','应付 ')+money(-value):tr('Receives ','应收 ')+money(value);}
 function render(){
  if(destroyed||!state)return;
  const opened=new Set([...root.querySelectorAll('details[open][data-expense-disclosure]')].map(node=>node.dataset.expenseDisclosure));
  const b=api.balances(state,currency),selected=state.people.find(p=>p.id===options.profile?.()),own=selected?b.accounts[selected.accountId]:null;
  const activeExpenses=state.expenses.filter(e=>!e.void).map(e=>({e,value:currency==='SGD'?api.converted(e,state):{currency:e.currency,total:e.total}})).filter(x=>x.value.currency===currency),total=activeExpenses.reduce((n,x)=>n+(x.e.refundOf?-x.value.total:x.value.total),0);
  root.innerHTML='<section class="expenses-view" aria-labelledby="expenses-title"><div class="expense-heading"><h2 id="expenses-title">'+tr('Expenses','分账')+'</h2>'+button('new',tr('Add expense','添加支出'))+'</div><p class="expense-muted">'+esc(info())+'</p>'+
   (options.endpoint?'<a class="action" href="'+esc(options.endpoint)+'?trip='+encodeURIComponent(options.tripId)+'" target="_blank" rel="noopener">'+tr('Open shared ledger','打开共享账本')+'</a>':'')+
   '<div class="expense-summary"><div><span class="expense-muted">'+(own?esc(accountLabel(own.id)):tr('Recorded shared costs','已记录的分摊支出'))+'</span><strong class="'+(own?netClass(own.net):'')+'">'+esc(own?netLabel(own.net):money(total))+'</strong></div><label>'+tr('Currency','币种')+'<select data-expense-currency aria-label="'+tr('Balance currency','余额币种')+'">'+currencies().map(c=>'<option'+(c===currency?' selected':'')+'>'+c+'</option>').join('')+'</select></label></div>'+
   '<div class="expense-tabs" role="group" aria-label="'+tr('Expense sections','分账栏目')+'">'+[['expenses','Expenses','支出'],['balances','Balances','余额'],['people','People','成员']].map(([id,en,zh])=>button('tab',tabIcon(id)+'<span>'+tr(en,zh)+'</span>','data-tab="'+id+'" aria-pressed="'+(tab===id)+'"')).join('')+'</div><p class="expense-notice" role="status" aria-live="polite">'+esc(notice)+'</p>'+
   (tab==='expenses'?expenseList():tab==='balances'?balanceList(b):peopleList())+
   '<details class="expense-tools" data-expense-disclosure="tools"><summary>'+tr('Backups and history','备份与历史')+'</summary><p class="expense-muted">'+tr('Backups contain financial details. Keep them somewhere private. Import is available only into an empty device ledger for this trip.','备份包含财务明细，请妥善保管。仅可导入到本行程的空白设备账本。')+'</p><div class="expense-actions">'+button('export',tr('Export backup','导出备份'))+(!options.adapter?button('import',tr('Import backup','导入备份')):'')+button('reload',tr('Reload ledger','重新加载账本'))+'</div><ol class="expense-history">'+[...state.audit].reverse().slice(0,30).map(a=>'<li>'+esc(a.at.slice(0,16).replace('T',' '))+' · '+esc(actionName(a.action))+' · '+esc(a.actor==='device'?tr('This device','此设备'):a.actor)+'</li>').join('')+'</ol></details></section>';
  for(const node of root.querySelectorAll('details[data-expense-disclosure]'))if(opened.has(node.dataset.expenseDisclosure))node.open=true;
 }
 function actionName(action){return text(({expense:['Expense saved','支出已保存'],person:['Person added','成员已添加'],group:['Grouping changed','分组已更改'],void:['Entry voided','记录已作废'],refund:['Refund added','退款已添加'],partial_void:['Part of expense voided','部分支出已作废'],payment:['Payment recorded','还款已记录'],reverse:['Payment reversed','还款已撤销']})[action]||[action,action]);}
 function voidedLabel(expense){
  const event=[...state.audit].reverse().find(a=>a.action==='void'&&a.recordId===expense.id);
  if(!event)return tr('Voided · Date missing','已作废 · 日期缺失');
  const date=new Date(event.at).toLocaleDateString(tr('en-SG','zh-Hans'),{year:'numeric',month:'short',day:'numeric'});
  return tr('Voided on ','作废于 ')+date;
 }
 function expenseList(){
  const list=[...state.expenses].filter(e=>e.currency===currency||currency==='SGD'&&e.fx).sort((a,b)=>b.date.localeCompare(a.date)||state.expenses.indexOf(b)-state.expenses.indexOf(a));
  if(!list.length)return '<div class="expense-empty"><h3>'+tr('Start with the people sharing costs','先设置一起分摊支出的成员')+'</h3><p>'+tr('Group couples or families, then add your first expense.','将情侣或家庭设为一组，再添加第一笔支出。')+'</p>'+button('tab',tr('Set up people','设置成员'),'data-tab="people"')+'</div>';
  return list.map(e=>'<details data-expense-disclosure="expense-'+e.id+'" class="expense-card'+(e.void?' expense-void':'')+'"><summary><span><strong>'+esc(e.description)+'</strong><span class="expense-muted">'+esc(e.date)+' · '+(e.refundOf?(e.adjustment==='void'?tr('Partial void','部分作废'):tr('Refund','退款')):tr('Paid by ','付款人：')+e.payers.map(p=>esc(personLabel(p.personId))).join(', '))+(e.void?' · '+esc(voidedLabel(e)):e.adjustment==='void'?' · '+esc(tr('Voided on ','作废于 ')+e.date):'')+'</span></span><strong>'+esc((e.refundOf?'−':'')+api.money(e.total,e.currency,tr('en','zh-Hans')))+'</strong></summary>'+(e.fx?'<p class="expense-muted">'+esc(tr('Rate: 1 ','汇率：1 ')+e.currency+' = SGD '+e.fx.rate1e8/1e8+' · '+tr('Fee ','手续费 ')+e.fx.feeBps/100+'%')+(!e.void?' · '+esc(api.money(api.converted(e,state).total,'SGD',tr('en','zh-Hans'))):'')+'</p>':'')+'<dl class="expense-breakdown">'+e.allocations.map(a=>'<div><dt>'+identity(a.personId)+'</dt><dd>'+esc(api.money(a.amount,e.currency,tr('en','zh-Hans')))+'</dd></div>').join('')+'</dl>'+(e.note?'<p>'+esc(e.note)+'</p>':'')+adjustmentSummary(e)+expenseActions(e)+'</details>').join('');
 }
 function adjustments(expense){return state.expenses.filter(e=>e.refundOf===expense.id&&!e.void);}
 function adjustmentSummary(expense){
  if(expense.void||expense.refundOf)return '';
  const entries=adjustments(expense),cancelled=entries.filter(e=>e.adjustment==='void').reduce((n,e)=>n+e.total,0);
  if(!cancelled)return '';
  const remaining=expense.total-entries.reduce((n,e)=>n+e.total,0),format=value=>api.money(value,expense.currency,tr('en','zh-Hans'));
  return '<p class="expense-muted">'+tr('Voided: ','已作废：')+'<s>'+esc(format(cancelled))+'</s> · '+tr('Remaining: ','剩余：')+esc(format(remaining))+'</p>';
 }
 function expenseActions(expense){
  if(expense.void)return '';
  const attr='data-id="'+expense.id+'"';let actions='';
  if(expense.refundOf)actions=button('void',expense.adjustment==='void'?tr('Undo partial void','撤销部分作废'):tr('Void entry','作废记录'),attr);
  else{
   const entries=adjustments(expense),remaining=expense.total-entries.reduce((n,e)=>n+e.total,0);
   if(!entries.length)actions+=button('edit',tr('Edit','编辑'),attr);
   if(remaining>0)actions+=button('refund',tr('Add refund','添加退款'),attr)+button('partial_void',tr('Void part','部分作废'),attr);
   if(!entries.length)actions+=button('void',tr('Void entry','作废记录'),attr);
  }
  return actions?'<div class="expense-actions">'+actions+'</div>':'';
 }
 function balanceAccountLabel(account){
  const members=state.people.filter(p=>p.accountId===account.id),showMembers=members.length>1||members.length===1&&text(account.name)!==personLabel(members[0].id);
  return esc(text(account.name))+(showMembers?' <span class="expense-balance-members">('+members.map(p=>esc(personLabel(p.id))).join(', ')+')</span>':'');
 }
 function balanceList(b){
  const rows=personal?state.people:state.accounts.filter(a=>state.people.some(p=>p.accountId===a.id)||b.accounts[a.id].net!==0);
  return '<div class="expense-balance-toggle"><span>'+tr('Families','家庭')+'</span>'+button('personal','<span class="expense-toggle-thumb" aria-hidden="true"></span>','role="switch" aria-checked="'+personal+'" aria-label="'+tr('Individual balances','按个人查看余额')+'"')+'<span>'+tr('People','个人')+'</span></div>'+(personal?'<p class="expense-muted">'+tr('Personal cost contributions before family repayments. Repayments are tracked on the family account.','个人支出贡献尚未计入家庭还款；还款记录在家庭账户中。')+'</p>':'')+rows.map(row=>{const v=personal?b.people[row.id]:b.accounts[row.id];return '<details data-expense-disclosure="balance-'+row.id+'" class="expense-card"><summary><span>'+(personal?identity(row.id):balanceAccountLabel(row))+'</span><strong class="'+netClass(v.net)+'">'+esc(netLabel(v.net))+'</strong></summary><dl class="expense-breakdown"><div><dt>'+tr('Paid','已付')+'</dt><dd>'+esc(money(v.paid))+'</dd></div><div><dt>'+tr('Share of costs','应摊支出')+'</dt><dd>'+esc(money(v.share))+'</dd></div>'+(!personal?'<div><dt>'+tr('Payments sent / received','还款已付 / 已收')+'</dt><dd>'+esc(money(v.sent))+' / '+esc(money(v.received))+'</dd></div>':'')+'</dl></details>';}).join('')+
   '<div class="expense-section-heading"><h3>'+tr('Settle up','结清')+'</h3></div><p class="expense-muted">'+tr('Payments below net all family balances. Record a payment only after money has moved.','以下方案合并所有家庭的净余额，请在实际转账后记录还款。')+'</p>'+ (api.plan(state,currency).map((p,i)=>'<div class="expense-transfer"><p><strong class="expense-owes">'+esc(payerLabel(p.from))+'</strong> '+tr('pays','支付给')+' <strong class="expense-receives">'+esc(payerLabel(p.to))+'</strong><span>'+esc(money(p.amount))+'</span></p>'+button('payment',tr('Record payment','记录还款'),'data-index="'+i+'"')+'</div>').join('')||'<p>'+tr('All accounts are settled in this currency.','此币种的所有账户均已结清。')+'</p>')+
   '<h3>'+tr('Payment history','还款历史')+'</h3>'+state.payments.filter(p=>p.currency===currency).slice().reverse().map(p=>'<div class="expense-transfer"><p>'+esc(paymentLabel(p,'from'))+' → '+esc(paymentLabel(p,'to'))+'<span>'+esc(money(p.amount))+' · '+esc(p.date)+(p.reversed?' · '+tr('Reversed','已撤销'):'')+'</span></p>'+(!p.reversed?button('reverse',tr('Reverse','撤销'),'data-id="'+p.id+'"'):'')+'</div>').join('');
 }
 function peopleList(){
  return '<div class="expense-actions">'+button('person',tr('Add person','添加成员'))+button('group',tr('New group','新建分组'))+'</div><p class="expense-muted">'+(options.tripParticipants?tr('Participants come from this trip. Group couples or families for settlement.','成员来自此行程，可将情侣或家庭分组结算。'):tr('Group couples or families for combined settlement.','将情侣或家庭分组，合并结算。'))+'</p><div class="expense-people-grid">'+state.accounts.filter(a=>currentPeople().some(p=>p.accountId===a.id)).map(a=>{
   const members=currentPeople().filter(p=>p.accountId===a.id),individual=members.length===1;
   return '<div class="expense-person-card"><div class="expense-person-heading"><strong>'+(individual?identity(members[0].id):esc(text(a.name)))+'</strong>'+button('group',tr('Edit','编辑'),'data-id="'+esc(a.id)+'" aria-label="'+esc(tr('Edit grouping: ','编辑分组：')+(individual?personLabel(members[0].id):text(a.name)))+'"')+'</div>'+(individual?'':'<p>'+members.map(p=>identity(p.id)).join(' · ')+'</p><span class="expense-muted">'+tr('Payer: ','付款人：')+esc(personLabel(a.contactId))+'</span>')+'</div>';
  }).join('')+'</div>';
 }
 function input(label,name,value='',extra=''){return '<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+extra+'></label>';}
 function choices(name,values,current){return '<select name="'+name+'">'+values.map(([value,label])=>'<option value="'+esc(value)+'"'+(current===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';}
 function dateInput(){return input(tr('Date','日期'),'date',modal.draft.date,'type="date" required');}
 function open(type,draft,heading){
  if(dialog)close();trigger=document.activeElement;modal={type,draft,heading,revision:state.revision,requestId:uid()};dialog=document.createElement('dialog');dialog.className='expense-dialog';dialog.setAttribute('aria-labelledby','expense-dialog-heading');document.body.append(dialog);renderDialog();dialog.addEventListener('cancel',event=>{event.preventDefault();if(!busy)close();});dialog.showModal();
 }
 function close(){if(busy)return;if(dialog){dialog.close();dialog.remove();dialog=null;}modal=null;if(trigger?.isConnected)trigger.focus();}
 function renderDialog(){
  if(!modal)return;const d=modal.draft;
  let content='';
  if(modal.type==='expense'){
   content=input(tr('Description','说明'),'description',d.description,'maxlength="160" required')+'<div class="expense-field-pair">'+input(tr('Amount','金额'),'total',d.total,'inputmode="decimal" required')+'<label>'+tr('Currency','币种')+choices('currency',[...new Set([...entryCurrencies(),...(state.expenses.some(e=>e.id===d.id)?[d.currency]:[])])].map(c=>[c,c+(c==='SGD'?tr(' · Home',' · 本币'):tr(' · Foreign',' · 外币'))]),d.currency)+'</label></div><div data-expense-fx>'+fxFields()+'</div><div class="expense-field-pair">'+dateInput()+
    '<label>'+tr('Paid by','付款人')+choices('payer',expensePeople().map(p=>[p.id,text(p.name)]),d.payer)+'</label></div><label class="expense-check"><input type="checkbox" name="multiple"'+(d.multiple?' checked':'')+'>'+tr('More than one payer','多位付款人')+'</label><div data-payers>'+payerFields()+'</div>'+
    '<fieldset><legend>'+tr('Who is included?','谁参与分摊？')+'</legend><div class="expense-actions">'+button('select-all',tr('Select all','全选'))+button('select-none',tr('Clear selection','清除选择'))+'</div>'+'<div class="expense-participant-grid">'+participantChoices()+'</div>'+'</fieldset>'+
    '<div class="expense-field-pair"><label>'+tr('Split method','分摊方式')+choices('mode',[['equal',tr('Equal','平均')],['percent',tr('Percentage','百分比')],['exact',tr('Exact amounts','指定金额')],['shares',tr('Shares','份数')]],d.mode)+'</label><label>'+tr('Split basis','分摊单位')+choices('basis',[['person',tr('Per person','按个人')],['account',tr('Per family','按家庭')]],d.basis)+'</label></div><div data-split-values>'+splitFields()+'</div><div data-expense-preview role="status" aria-live="polite"></div><details class="expense-note"'+(d.note?' open':'')+'><summary>'+tr('Note (optional)','备注（选填）')+'</summary><label>'+tr('Note','备注')+'<textarea name="note" maxlength="1000">'+esc(d.note)+'</textarea></label></details>';
  }else if(modal.type==='person')content=input(tr('Name','姓名'),'name',d.name,'maxlength="120" required');
  else if(modal.type==='group')content=input(tr('Family / couple name','家庭 / 情侣名称'),'name',d.name,'maxlength="120" required')+'<fieldset><legend>'+tr('Members','成员')+'</legend>'+currentPeople().map(p=>'<label class="expense-check"><input name="members" type="checkbox" value="'+p.id+'"'+(d.members.includes(p.id)?' checked':'')+'>'+identity(p.id)+'</label>').join('')+'</fieldset><label>'+tr('Payer','付款人')+choices('contactId',currentPeople().map(p=>[p.id,text(p.name)]),d.contactId)+'</label><p class="expense-muted">'+(state.payments.some(p=>!p.reversed)?tr('Past payments stay with the original sender and recipient. Remaining balances adjust automatically.','过去的还款保留原付款人与收款人，剩余余额会自动调整。'):tr('Existing expense shares stay the same. Balances combine for settlement.','现有支出分摊保持不变，余额合并结算。'))+'</p><div data-group-preview></div>';
  else if(modal.type==='payment')content='<p>'+esc(payerLabel(d.from))+' → '+esc(payerLabel(d.to))+'</p>'+input(tr('Amount already paid','实际已付金额'),'amount',d.amount,'inputmode="decimal" required')+dateInput();
  else if(modal.type==='partial_void')content='<p class="expense-muted">'+tr('Only this amount is cancelled. The rest stays active; recorded repayments stay in history.','仅取消指定金额，其余金额保持有效，已记录还款保留在历史中。')+'</p>'+input(tr('Amount to void','作废金额')+' ('+esc(d.currency)+')','amount',d.amount,'inputmode="decimal" required')+'<p class="expense-muted">'+tr('Available to void: ','可作废金额：')+esc(api.money(d.remaining,d.currency,tr('en','zh-Hans')))+'</p>'+dateInput();
  else if(modal.type==='refund')content=input(tr('Refund amount','退款金额')+' ('+esc(d.currency)+')','amount',d.amount,'inputmode="decimal" required')+dateInput();
  else content='<p>'+esc(d.explanation)+'</p>';
  dialog.innerHTML='<form><div class="expense-heading"><h2 id="expense-dialog-heading">'+esc(modal.heading)+'</h2>'+button('close',tr('Cancel','取消'))+'</div>'+content+'<p class="expense-error" role="alert"></p><div class="expense-actions"><button type="submit">'+tr('Save','保存')+'</button>'+button('close',tr('Cancel','取消'))+button('reload',tr('Reload ledger','重新加载账本'))+'</div></form>';
  dialog.addEventListener('click',onDialogClick);dialog.addEventListener('input',onInput);dialog.addEventListener('change',onChange);dialog.addEventListener('submit',submit);
  preview();if(modal.type==='expense'&&modal.draft.currency!=='SGD'&&!modal.draft.fxRate)loadCardRate();
 }
 function expensePeople(){const included=modal?.draft?.included||[],payer=modal?.draft?.payer;return state.expenses.some(e=>e.id===modal?.draft?.id)?state.people.filter(p=>currentPeople().some(x=>x.id===p.id)||included.includes(p.id)||p.id===payer):currentPeople();}
 function participantChoices(){
  const choice=p=>'<label class="expense-check"><input name="included" type="checkbox" value="'+esc(p.id)+'"'+(modal.draft.included.includes(p.id)?' checked':'')+'>'+identity(p.id)+'</label>';
  return state.accounts.map(a=>{const members=expensePeople().filter(p=>p.accountId===a.id);if(members.length<2)return members.map(choice).join('');return '<div class="expense-participant-group">'+button('select-group',esc(text(a.name)),'data-id="'+esc(a.id)+'" aria-label="'+esc(tr('Toggle family: ','切换家庭选择：')+text(a.name))+'"')+members.map(choice).join('')+'</div>';}).join('');
 }
 function payerFields(){if(!modal.draft.multiple)return '';return expensePeople().map(p=>input(esc(personLabel(p.id)),'paid_'+p.id,modal.draft.payers[p.id]||'','inputmode="decimal"')).join('');}
 function splitUnits(){const d=modal.draft;return d.basis==='person'?d.included:[...new Set(d.included.map(id=>state.people.find(p=>p.id===id).accountId))];}
 function portions(total,weights){
  const sum=weights.reduce((n,w)=>n+BigInt(w),BigInt(0)),denominator=sum||BigInt(weights.length||1);
  const numerators=weights.map(w=>BigInt(total)*(sum?BigInt(w):BigInt(1))),base=numerators.map(n=>Number(n/denominator));
  const order=numerators.map((n,i)=>({i,remainder:n%denominator})).sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1);
  for(let n=total-base.reduce((a,b)=>a+b,0),i=0;i<n;i++)base[order[i].i]++;
  return base;
 }
 function balancePercent(changed){
  const d=modal.draft,units=splitUnits();if(!units.length)return;
  const weights=units.map(id=>Math.max(0,Math.round(Number(d.values[id]||0)*100)));
  if(changed&&units.includes(changed)){
   const index=units.indexOf(changed),value=units.length===1?10000:Math.min(10000,weights[index]);
   const others=portions(10000-value,weights.filter((_,i)=>i!==index));let next=0;
   units.forEach((id,i)=>{d.values[id]=String((i===index?value:others[next++])/100);});
  }else if(weights.reduce((a,b)=>a+b,0)!==10000){const values=portions(10000,weights);units.forEach((id,i)=>{d.values[id]=String(values[i]/100);});}
 }
 function splitFields(){
  const d=modal.draft;if(d.mode==='equal')return '<p class="expense-muted">'+tr('Each selected person or family gets one equal share.','每位已选成员或每个已选家庭各占相等的一份。')+'</p>';
  const units=splitUnits();if(d.mode==='percent')balancePercent();
  if(d.mode==='exact')return units.map(id=>input(esc(d.basis==='person'?personLabel(id):accountLabel(id)),'split_'+id,d.values[id]??'','inputmode="decimal" required')).join('');
  return '<p class="expense-muted">'+(d.mode==='percent'?tr('Move a slider; the others adjust to keep the total at 100%.','拖动滑块，其他比例会自动调整，合计始终为100%。'):tr('Use + or − to adjust shares. Percentages are calculated automatically.','用＋或－调整份数，百分比会自动计算。'))+'</p>'+units.map(id=>{
   if(d.values[id]===undefined)d.values[id]='1';const name=esc(d.basis==='person'?personLabel(id):accountLabel(id));
   return '<div class="expense-split-control">'+(d.mode==='percent'?'<label><span>'+name+'</span><input type="range" name="split_'+esc(id)+'" min="0" max="100" step="0.01" value="'+esc(d.values[id])+'"'+(units.length===1?' disabled':'')+'></label>':'<span>'+name+'</span><div class="expense-share-stepper">'+button('share-down','−','data-id="'+esc(id)+'" aria-label="'+esc(tr('Decrease shares for ','减少份数：')+(d.basis==='person'?personLabel(id):accountLabel(id)))+'"')+'<input type="hidden" name="split_'+esc(id)+'" value="'+esc(d.values[id])+'"><output data-share-count="'+esc(id)+'"></output>'+button('share-up','+','data-id="'+esc(id)+'" aria-label="'+esc(tr('Increase shares for ','增加份数：')+(d.basis==='person'?personLabel(id):accountLabel(id)))+'"')+'</div>')+'<output data-split-output="'+esc(id)+'"></output></div>';
  }).join('')+'<p data-split-total role="status" aria-live="polite"></p>';
 }
 function updateSplitControls(){
  const d=modal.draft;if(!['percent','shares'].includes(d.mode)){dialog.querySelector('[type="submit"]').disabled=busy;return;}
  const units=splitUnits(),weights=units.map(id=>Math.round(Number(d.values[id]||0)*100)),total=weights.reduce((a,b)=>a+b,0),values=total?portions(10000,weights):units.map(()=>0);
  for(const node of dialog.querySelectorAll('[name^="split_"]'))node.value=d.values[node.name.slice(6)];
  for(const node of dialog.querySelectorAll('[data-split-output]')){const i=units.indexOf(node.dataset.splitOutput);node.textContent=(d.mode==='percent'?Number(d.values[units[i]]):values[i]/100).toFixed(2)+'%';}
  for(const node of dialog.querySelectorAll('[data-share-count]'))node.textContent=d.values[node.dataset.shareCount];
  for(const node of dialog.querySelectorAll('[data-expense-action="share-down"]'))node.disabled=busy||Number(d.values[node.dataset.id])<=0;
  const host=dialog.querySelector('[data-split-total]');if(host)host.textContent=!units.length?tr('Select at least one participant.','请至少选择一位参与者。'):!total?tr('Add at least one share to continue.','请至少添加一份以继续。'):tr('Total: 100.00%','合计：100.00%');
  dialog.querySelector('[type="submit"]').disabled=busy||!units.length||!total;
 }
 function capture(){
  if(!modal||!dialog)return;const data=new FormData(dialog.querySelector('form')),d=modal.draft;
  if(modal.type==='expense'){
   for(const field of ['description','total','currency','date','payer','mode','basis','note','fxRate','fxFee'])d[field]=String(data.get(field)||'');d.currency=d.currency.toUpperCase();d.included=data.getAll('included');d.multiple=data.has('multiple');
   for(const [key,value]of data){if(key.startsWith('split_'))d.values[key.slice(6)]=value;if(key.startsWith('paid_'))d.payers[key.slice(5)]=value;}
  }else if(modal.type==='group'){d.name=data.get('name');d.members=data.getAll('members');d.contactId=data.get('contactId');}
  else for(const [key,value]of data)d[key]=value;
 }
 function fxFields(){
  const d=modal.draft;if(d.currency==='SGD')return '';
  return '<div class="expense-fx"><div class="expense-section-heading"><strong>'+tr('SGD equivalent','折合新币')+'</strong><output data-fx-total>—</output></div><div class="expense-field-pair">'+input(tr('1 '+d.currency+' in SGD','1 '+d.currency+' 折合新币'),'fxRate',d.fxRate||'','type="number" min="0.00000001" step="0.00000001" inputmode="decimal" required')+input(tr('Processing fee %','手续费 %'),'fxFee',d.fxFee??'3.25','type="number" min="0" max="100" step="0.01" inputmode="decimal" required')+'</div><p class="expense-muted" data-fx-status></p><details class="expense-fx-sources"><summary>'+tr('Card rates & sources','卡组织汇率与来源')+'</summary><p class="expense-muted">'+tr('Average of Mastercard + Visa before fees. Override with the rate actually charged.','万事达卡与Visa的平均汇率（未含手续费），可改为实际扣款汇率。')+'</p><div class="expense-actions"><a href="https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html" target="_blank" rel="noopener">Mastercard ↗</a><a href="https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html" target="_blank" rel="noopener">Visa ↗</a>'+button('card-rate',tr('Use card average','使用卡组织平均汇率'))+button('reference-rate',tr('Use reference rate','使用参考汇率'))+'</div></details></div>';
 }
 function fxPayload(){
  const d=modal.draft,rate=String(d.fxRate||'').trim().replace(/^\./,'0.'),fee=String(d.fxFee||'').trim().replace(/^\./,'0.');if(!/^\d+(?:\.\d{1,8})?$/.test(rate)||!/^\d+(?:\.\d{1,2})?$/.test(fee))throw new Error('fx');
  let rate1e8;try{rate1e8=globalThis.EmilieExpenseRates.rateFromDecimal(rate);}catch{throw new Error('fx');}const fx={rate1e8,feeBps:Math.round(Number(fee)*100),source:d.fxSource||'manual',date:d.fxDate||d.date,...(d.fxQuotes?{quotes:d.fxQuotes}:{}),...(d.fxReference?{reference:d.fxReference}:{})};api.fxSnapshot(fx,d.currency);return fx;
 }
 function updateFX(){
  const d=modal.draft;if(d.currency==='SGD')return;
  const total=dialog.querySelector('[data-fx-total]'),status=dialog.querySelector('[data-fx-status]');if(!total||!status)return;
  try{total.textContent=api.money(api.convertedTotal(api.minor(d.total,d.currency),d.currency,fxPayload()),'SGD',tr('en','zh-Hans'));}catch{total.textContent='—';}
  status.textContent=d.fxSource==='reference'?tr('ECB reference · ','欧洲央行参考汇率 · ')+(d.fxDate||d.date)+tr(' · card rate may differ',' · 实际卡汇率可能不同'):d.fxSource==='card-average'?tr('Mastercard + Visa average · ','万事达卡与Visa平均汇率 · ')+(d.fxDate||d.date):d.fxRate?tr('Your rate · fees included in SGD total','自定汇率 · 新币总额已含手续费'):d.fxLookupDone?tr('Rate unavailable · enter your own rate','汇率暂缺 · 请输入自定汇率'):tr('Fetching reference rate · you can enter your own','正在获取参考汇率 · 可输入自定汇率');
 }
 async function loadCardRate(force=false,referenceOnly=false){
  if(!modal||modal.type!=='expense'||modal.draft.currency==='SGD')return;
  const current=modal,d=modal.draft,lookup=d.currency+'|'+d.date,id=++rateRequest,loader=options.rates||options.adapter?.rates;
  const stillCurrent=()=>modal===current&&id===rateRequest&&modal.draft.currency+'|'+modal.draft.date===lookup;
  try{
   let verified;d.fxLookupDone=false;if(loader&&!referenceOnly){let reply;try{reply=await loader(d.currency,d.date);}catch{}if(!stillCurrent())return;verified=globalThis.EmilieExpenseRates.average(d.currency,d.date,reply?.quotes||[]);}
   if(verified?.status!=='available'&&(!force||referenceOnly)){
    const result=await (options.referenceRates||globalThis.EmilieExpenseRates.fetchReference)(d.currency,d.date);if(!stillCurrent())return;
    if(result?.status==='available'&&result.source==='reference'){
     const ref=result.reference;verified=globalThis.EmilieExpenseRates.reference(d.currency,d.date,[{base:ref?.from,quote:ref?.to,date:ref?.date,rate:ref?.rate1e8/1e8}]);
    }
   }
   if(verified?.status==='available'&&(force||!d.fxRate)){
    d.fxRate=String(verified.rate1e8/1e8);d.fxSource=verified.source==='reference'?'reference':'card-average';d.fxDate=verified.date;d.fxQuotes=verified.quotes;d.fxReference=verified.reference;
    dialog.querySelector('[name="fxRate"]').value=d.fxRate;
   }
  }catch{}if(modal===current&&stillCurrent()){d.fxLookupDone=true;updateFX();preview();}
 }
 function expensePayload(){
  const d=modal.draft;if(!entryCurrencies().includes(d.currency)&&!state.expenses.some(e=>e.id===d.id&&e.currency===d.currency))throw new Error('currency');const total=api.minor(d.total,d.currency),entries=d.included.map(personId=>{const unit=d.basis==='person'?personId:state.people.find(p=>p.id===personId).accountId,raw=d.values[unit];let value=1;if(d.mode==='exact')value=api.minor(raw||'0',d.currency);if(d.mode==='percent'||d.mode==='shares'){if(!/^\d+(?:\.\d{1,2})?$/.test(raw||''))throw new Error(d.mode==='percent'?'percent':'shares');value=Number(raw)*100;value=Math.round(value);}return {personId,value};});
  const payers=d.multiple?state.people.filter(p=>d.payers[p.id]&&api.minor(d.payers[p.id],d.currency)>0).map(p=>({personId:p.id,amount:api.minor(d.payers[p.id],d.currency)})):[{personId:d.payer,amount:total}];
  return {id:d.id,description:d.description.trim(),note:d.note,currency:d.currency,total,date:d.date,payers,split:{mode:d.mode,basis:d.basis,entries},...(d.currency!=='SGD'?{fx:fxPayload()}:{} )};
 }
 function preview(){
  if(!dialog)return;
  if(modal.type==='expense'){updateSplitControls();updateFX();}
  if(modal.type==='expense'){const host=dialog.querySelector('[data-expense-preview]');try{const p=expensePayload(),a=api.allocate(state,p.total,p.split);host.innerHTML='<dl class="expense-breakdown">'+a.map(x=>'<div><dt>'+identity(x.personId)+'</dt><dd>'+esc(api.money(x.amount,p.currency,tr('en','zh-Hans')))+'</dd></div>').join('')+'</dl>';}catch(error){host.textContent=message(error);}}
  if(modal.type==='group'){const host=dialog.querySelector('[data-group-preview]');try{const d=modal.draft,group={id:d.id,name:[d.name,d.name],members:d.members,contactId:d.contactId},next=api.apply(state,{id:modal.requestId,revision:modal.revision,type:'group',payload:group});host.textContent=tr('Combined balance: ','合并余额：')+netLabel(api.balances(next,currency).accounts[d.id].net);}catch(error){host.textContent=message(error);}}
 }
 function onInput(event){capture();if(modal.type==='expense'&&event.target.name==='fxRate'){modal.draft.fxDate=modal.draft.date;modal.draft.fxSource='manual';modal.draft.fxQuotes=undefined;modal.draft.fxReference=undefined;rateRequest++;}if(modal.type==='expense'&&modal.draft.mode==='percent'&&event.target.name?.startsWith('split_'))balancePercent(event.target.name.slice(6));preview();}
 function onChange(event){if(event.target.type==='range'){onInput(event);return;}capture();if(modal.type==='expense'&&['currency','date'].includes(event.target.name)){modal.draft.fxRate='';modal.draft.fxDate=modal.draft.date;modal.draft.fxSource='manual';modal.draft.fxQuotes=undefined;modal.draft.fxReference=undefined;modal.draft.fxFee=modal.draft.fxFee||'3.25';dialog.querySelector('[data-expense-fx]').innerHTML=fxFields();loadCardRate();}if(modal.type==='expense'&&['mode','basis'].includes(event.target.name))modal.draft.values={};if(modal.type==='expense'&&['mode','basis','included','multiple'].includes(event.target.name)){dialog.querySelector('[data-split-values]').innerHTML=splitFields();dialog.querySelector('[data-payers]').innerHTML=payerFields();}preview();}
 function onDialogClick(event){const control=event.target.closest('[data-expense-action]');if(!control)return;const action=control.dataset.expenseAction;if(action==='close'){close();return;}if(action==='reload'){reloadLedger();return;}if(action==='card-rate'||action==='reference-rate'){capture();loadCardRate(true,action==='reference-rate');return;}if(action==='share-up'||action==='share-down'){if(busy)return;capture();const d=modal.draft,id=control.dataset.id;if(d.mode!=='shares'||!splitUnits().includes(id))return;d.values[id]=String(Math.max(0,Math.round(Number(d.values[id])*100)+(action==='share-up'?50:-50))/100);preview();return;}if(action.startsWith('select-')){capture();const nodes=dialog.querySelectorAll('[name="included"]'),members=action==='select-group'?state.people.filter(p=>p.accountId===control.dataset.id).map(p=>p.id):[];const all=members.every(id=>modal.draft.included.includes(id));for(const input of nodes){if(action==='select-all')input.checked=true;if(action==='select-none')input.checked=false;if(members.includes(input.value))input.checked=!all;}capture();dialog.querySelector('[data-split-values]').innerHTML=splitFields();preview();}}
 async function reloadLedger(){
  if(busy)return;capture();notice='';const savedRequest=modal?.requestId;if(!await load())return;
  if(modal){const recorded=state.requests.find(r=>r.id===savedRequest);let currentPayload;try{currentPayload=JSON.stringify(mutation());}catch{}if(recorded&&recorded.payload===currentPayload){close();notice=tr('Your previous save is already recorded.','上次保存的记录已存在。');render();return;}modal.revision=state.revision;modal.requestId=uid();renderDialog();dialog.querySelector('.expense-error').textContent=recorded?tr('Your previous save is recorded. Your newer edits are still here; review them before saving again.','上次保存的记录已存在，较新的修改仍保留在此，请检查后再保存。'):tr('Ledger reloaded. Review your entry before saving again.','账本已重新加载，请检查输入后再保存。');}
 }
 async function commit(request){
  if(options.adapter){const value=api.validate(await options.adapter.save(request));if(value.tripId!==options.tripId)throw new Error('invalid');state=value;return;}
  const perform=()=>{const fresh=storageOK?localLoad():sessions.get(key)||state;if(fresh.revision!==state.revision)throw new Error('stale');const next=api.apply(fresh,request);if(storageOK){const raw=JSON.stringify(next);localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw new Error('stale');storageRaw=raw;}state=next;sessions.set(key,state);};
  if(globalThis.navigator?.locks)await navigator.locks.request(key,perform);else perform();
 }
 function mutation(){
   const d=modal.draft,type=modal.type;let payload;
   if(type==='expense')payload=expensePayload();
   else if(type==='person')payload={id:d.id,name:[d.name.trim(),d.name.trim()]};
   else if(type==='group')payload={id:d.id,name:[d.name.trim(),d.name.trim()],members:d.members,contactId:d.contactId};
   else if(type==='payment')payload={id:d.id,from:d.from,to:d.to,amount:api.minor(d.amount,currency),currency,date:d.date};
   else if(type==='refund'||type==='partial_void')payload={id:d.id,originalId:d.originalId,amount:api.minor(d.amount,d.currency),date:d.date};
   else payload={id:d.id};
   return {type,payload};
 }
 async function submit(event){
  event.preventDefault();if(busy)return;capture();const d=modal.draft;
  try{
   const {type,payload}=mutation(),request={id:modal.requestId,revision:modal.revision,type,payload};api.apply(state,request);busy=true;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);
   await commit(request);if(type==='expense')currency=payload.fx?'SGD':d.currency;busy=false;close();notice=tr('Saved.','已保存。');render();
  }catch(error){busy=false;if(dialog){dialog.querySelectorAll('button').forEach(b=>b.disabled=false);dialog.querySelector('.expense-error').textContent=message(error);if(modal.type==='expense')updateSplitControls();}}
 }
 function newExpense(existing){
  const d=existing?{id:existing.id,description:existing.description,note:existing.note,currency:existing.currency,total:api.decimal(existing.total,existing.currency),date:existing.date,payer:existing.payers[0].personId,multiple:existing.payers.length>1,payers:Object.fromEntries(existing.payers.map(p=>[p.personId,api.decimal(p.amount,existing.currency)])),included:existing.allocations.map(a=>a.personId),mode:'exact',basis:'person',values:Object.fromEntries(existing.allocations.map(a=>[a.personId,api.decimal(a.amount,existing.currency)]))}:{id:uid(),description:'',note:'',currency,total:'',date:today(),payer:(currentPeople().some(p=>p.id===options.profile?.())?options.profile():currentPeople()[0]?.id),multiple:false,payers:{},included:currentPeople().map(p=>p.id),mode:'equal',basis:'person',values:{}};
  if(existing){const reusable=existing.split.basis==='person'||existing.split.entries.every(e=>e.accountId===state.people.find(p=>p.id===e.personId)?.accountId);if(reusable){d.mode=existing.split.mode;d.basis=existing.split.basis;d.values={};for(const e of existing.split.entries){const unit=d.basis==='person'?e.personId:e.accountId;d.values[unit]=d.mode==='exact'?api.decimal(e.value,existing.currency):d.mode==='equal'?'1':String(e.value/100);}}}
  d.fxRate=existing?.fx?String(existing.fx.rate1e8/1e8):'';d.fxFee=existing?.fx?String(existing.fx.feeBps/100):'3.25';d.fxSource=existing?.fx?.source||'manual';d.fxDate=existing?.fx?.date||d.date;d.fxQuotes=existing?.fx?.quotes;d.fxReference=existing?.fx?.reference;
  open('expense',d,existing?tr('Edit expense','编辑支出'):tr('Add expense','添加支出'));
 }
 async function backupImport(file){
  if(!file||file.size>3000000)throw new Error('limit');const parsed=api.validate(JSON.parse(await file.text()));if(parsed.tripId!==options.tripId||state.revision!==0||state.expenses.length||state.payments.length)throw new Error('conflict');
  const perform=()=>{const fresh=localLoad();if(fresh.revision!==0)throw new Error('stale');localStorage.setItem(key,JSON.stringify(parsed));state=parsed;sessions.set(key,state);storageRaw=JSON.stringify(parsed);};if(globalThis.navigator?.locks)await navigator.locks.request(key,perform);else perform();notice=tr('Backup imported.','已导入备份。');render();
 }
 async function onClick(event){
  const control=event.target.closest('[data-expense-action]');if(!control)return;const action=control.dataset.expenseAction,id=control.dataset.id;
  if(action==='reload'){await reloadLedger();return;}
  if(!state||!allowed(action))return;
  if(action==='tab'){tab=control.dataset.tab;render();}
  if(action==='personal'){personal=!personal;render();root.querySelector('[data-expense-action="personal"]')?.focus();}
  if(action==='new'){if(!currentPeople().length){tab='people';notice=tr('Add at least one person first.','请先添加至少一位成员。');render();return;}newExpense();}
  if(action==='edit')newExpense(state.expenses.find(e=>e.id===id));
  if(action==='person')open('person',{id:uid(),name:''},tr('Add person','添加成员'));
  if(action==='group'){if(!currentPeople().length)return;const a=state.accounts.find(a=>a.id===id);open('group',{id:a?.id||uid(),name:a&&currentPeople().filter(p=>p.accountId===id).length>1?text(a.name):tr('Group ','分组 ')+(state.accounts.filter(a=>currentPeople().filter(p=>p.accountId===a.id).length>1).length+1),members:a?currentPeople().filter(p=>p.accountId===id).map(p=>p.id):[],contactId:currentPeople().some(p=>p.id===a?.contactId)?a.contactId:currentPeople()[0].id},tr('Group people','设置分组'));}
  if(action==='payment'){const p=api.plan(state,currency)[Number(control.dataset.index)];if(p)open('payment',{...p,id:uid(),amount:api.decimal(p.amount,currency),date:today()},tr('Record payment','记录还款'));}
  if(action==='refund'||action==='partial_void'){const original=state.expenses.find(e=>e.id===id),remaining=original.total-state.expenses.filter(e=>e.refundOf===id&&!e.void).reduce((n,e)=>n+e.total,0);open(action,{id:uid(),originalId:id,currency:original.currency,remaining,amount:api.decimal(remaining,original.currency),date:today()},action==='partial_void'?tr('Void part of expense','部分作废支出'):tr('Add refund','添加退款'));}
  if(action==='void'||action==='reverse')open(action,{id,explanation:tr('This changes balances and keeps the original record in history. A settled account may become outstanding again.','此操作会更新余额并保留原记录，已结清账户可能重新产生余额。')},action==='void'?tr('Void entry','作废记录'):tr('Reverse payment','撤销还款'));
  if(action==='export'){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=options.tripId+'-expenses-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  if(action==='import'){const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.addEventListener('change',async()=>{try{await backupImport(input.files[0]);}catch(error){notice=message(error);render();}});input.click();}
 }
 function onCurrency(event){if(event.target.matches('[data-expense-currency]')){currency=event.target.value;render();}}
 function onStorage(event){if(event.key===key&&event.newValue!==storageRaw){notice=tr('This ledger changed in another tab. Reload before saving.','另一标签页已更改账本，请重新加载后再保存。');render();}}
 root.addEventListener('click',onClick);root.addEventListener('change',onCurrency);globalThis.addEventListener?.('storage',onStorage);load();
 return {refresh(){capture();render();if(modal){modal.heading=text(({expense:['Edit expense','编辑支出'],person:['Add person','添加成员'],group:['Group people','设置分组'],payment:['Record payment','记录还款'],refund:['Add refund','添加退款'],partial_void:['Void part of expense','部分作废支出'],void:['Void entry','作废记录'],reverse:['Reverse payment','撤销还款']})[modal.type]);renderDialog();}},destroy(){destroyed=true;busy=false;close();root.removeEventListener('click',onClick);root.removeEventListener('change',onCurrency);globalThis.removeEventListener?.('storage',onStorage);}};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseUI;
else globalThis.createExpenseUI=createExpenseUI;
