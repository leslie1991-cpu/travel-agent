/* Trip-scoped sync survives view navigation; only the view subscription is disposable. */
function expenseSharedAdapter(options){
 const api=options.api||globalThis.EmilieExpenses;
 if(options.localFirst===false)return globalThis.createExpenseSync({...options,resolveEndpoint:options.resolveSharedEndpoint,api});
 const adapters=createExpenseUI.sharedAdapters||(createExpenseUI.sharedAdapters=new Map()),queueEndpoint=options.queueEndpoint||options.endpoint,key=options.tripId+'|'+queueEndpoint;
 if(!adapters.has(key)){
  const remote=globalThis.createExpenseSync({...options,resolveEndpoint:options.resolveSharedEndpoint,api});
  adapters.set(key,globalThis.createExpenseLocalSync({...options.localSyncOptions,remote,api,tripId:options.tripId,endpoint:queueEndpoint,profile:options.profile}));
 }
 return adapters.get(key);
}
/* One controller for the in-trip view and the Google-authenticated ledger. */
function createExpenseUI(options) {
 'use strict';
 const api=options.api||globalThis.EmilieExpenses,root=options.root,tr=options.local,esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 if(options.endpoint&&!options.adapter){try{options={...options,familyShared:true,adapter:expenseSharedAdapter({...options,api})};}catch{options={...options,familyShared:true,adapter:{load:async()=>{throw Error('ledger');},save:async()=>{throw Error('save_unknown');}}};}}
 const text=pair=>tr(pair[0],pair[1]),key='emilie-expenses:v1:'+options.tripId;
 let familyShared=Boolean(options.familyShared||options.adapter?.importDevice);const migrationKey='emilie-expense-migration:v1:'+options.tripId;
 let localFirst=Boolean(options.adapter?.localFirst);
 const appShared=()=>(typeof options.sourceLabel==='function'?options.sourceLabel():options.sourceLabel)==='app'||options.adapter?.source==='app';
 async function ensureShared(){
  if(options.adapter||typeof options.resolveSharedEndpoint!=='function')return;
  const endpoint=await options.resolveSharedEndpoint();if(!endpoint)return;
  const previous=state;options.adapter=expenseSharedAdapter({...options,endpoint,api});familyShared=true;localFirst=Boolean(options.adapter.localFirst);
  if(modal&&previous)modal.base=copy(previous);
  if(localFirst)unsubscribeLocal=options.adapter.subscribe(localChanged);
  const fresh=api.validate(await options.adapter.load());if(fresh.tripId!==options.tripId)throw Error('invalid');state=fresh;sharedConnected=true;
  const ledger=value=>JSON.stringify([value.people,value.accounts,value.expenses,value.payments]);
  if(previous&&ledger(previous)!==ledger(fresh)){
   if(modal){modal.base=copy(fresh);modal.revision=fresh.revision;modal.requestId=uid();modal.reviewRequired=true;render();renderDialog();throw Error('refreshed');}
   throw Error('stale');
  }
 }

 const sessions=createExpenseUI.sessions||(createExpenseUI.sessions=new Map());
 const rateKey='emilie-expense-card-rates:v1:'+options.tripId;
 let importedRates=[],rateRefreshing=false;
 const sessionOnly=createExpenseUI.sessionOnly||(createExpenseUI.sessionOnly=new Set());
 const uid=()=>globalThis.crypto.randomUUID(),today=()=>new Date().toLocaleDateString('sv-SE');
 let state,tab='expenses',currency=options.currency||'SGD',preferredNetwork='mastercard',personal=false,modal=null,dialog=null,trigger=null,notice='',busy=false,storageOK=!sessionOnly.has(key),destroyed=false,storageRaw=null,rateRequest=0;
 let sharedConnected=false,loading=false,loadRequest=0,migration=null,migrationError='',mounted=false;
 let syncPhase='loading',lastSyncedAt=null,unsubscribeLocal=null,localStatus=null,lastLocalView=null;
 function syncLabel(phase=syncPhase,at=lastSyncedAt){
  const labels={loading:['Checking trip sheet…','正在检查行程表…'],saving:['Saving to trip sheet…','正在保存至行程表…'],checked:['Trip sheet checked','已检查行程表'],saved:localFirst?['Saved to Sheets','已保存至表格']:['Saved to trip sheet','已保存至行程表'],device:['Saved on device','已保存在设备'],syncing:['Syncing…','正在同步…'],offline:['Saved on device · sync will retry','已保存在设备 · 将重试同步'],review:['Review entry · ledger refreshed','请检查输入 · 账本已刷新'],unknown:['Save unconfirmed · retry unchanged','保存尚未确认 · 请原样重试'],stale:['Changed elsewhere · refresh','其他设备已更改 · 请刷新'],error:['Not saved · retry','尚未保存 · 请重试'],unavailable:['Cannot connect','无法连接']};
  if(appShared())Object.assign(labels,{loading:['Checking shared expenses…','正在检查共享分账…'],saving:['Saving shared expenses…','正在保存共享分账…'],checked:['Shared expenses checked','已检查共享分账'],saved:['Saved in app','已保存至应用']});
  if(localFirst&&phase==='busy'){const pending=localStatus?.pending||0;return pending?tr('Saved on device · server busy · will retry','已保存在设备 · 服务器繁忙 · 将重试')+' · '+pending+tr(' pending','条待同步'):tr('Server busy · showing saved entries','服务器繁忙 · 显示已保存记录');}
  if(localFirst&&phase==='offline'&&!localStatus?.pending)return tr('Offline · showing saved entries','离线 · 显示已保存记录');
  const label=localFirst&&phase==='review'?tr('Saved on device · review sync','已保存在设备 · 同步需检查'):text(labels[phase]||labels.error),count=localFirst&&localStatus?.pending?' · '+localStatus.pending+tr(' pending','条待同步'):'';return label+count+(at&&!localFirst&&['checked','saved'].includes(phase)?' · '+at.toLocaleTimeString(tr('en-SG','zh-SG'),{hour:'2-digit',minute:'2-digit',hour12:false}):'');
 }
 function syncMarkup(inDialog=false){const phase=inDialog?(modal?.syncPhase||syncPhase):syncPhase,at=inDialog?modal?.syncedAt:lastSyncedAt;return familyShared?'<p'+(inDialog&&!modal?.syncVisible?' hidden':'')+' class="expense-muted expense-sync" data-expense-sync="'+phase+'" role="status" aria-live="polite" aria-atomic="true">'+esc(syncLabel(phase,at))+'</p>':'';}
 function setSync(phase,attempt=null){
  if(!familyShared||destroyed)return;syncPhase=phase;if(['checked','saved'].includes(phase))lastSyncedAt=new Date();
  if(attempt&&modal===attempt){attempt.syncVisible=true;attempt.syncPhase=phase;attempt.syncedAt=lastSyncedAt;}
  for(const scope of [root,dialog]){if(scope===dialog&&(!attempt||modal!==attempt))continue;for(const node of scope?.querySelectorAll('[data-expense-sync]')||[]){if(node.dataset.expenseSync!==phase)node.dataset.expenseSync=phase;const label=syncLabel();if(node.textContent!==label)node.textContent=label;if(scope===dialog)node.hidden=false;}}
 }
 function localChanged(event){
  if(destroyed)return;
  const status=event.status||options.adapter.status,signature=JSON.stringify({state:event.state,status,context:options.adapter.context,source:appShared()});
  if(signature===lastLocalView)return;lastLocalView=signature;
  if(event.state){const next=api.validate(event.state);if(next.tripId!==options.tripId)return;if(modal&&modal.resetEpoch!==next.resetEpoch){capture();modal.resetRequired=true;modal.reviewRequired=true;if(dialog)renderDialog();}state=next;sharedConnected=true;}
  localStatus=status;
  setSync(localStatus.phase||'loading');
  if(state&&!busy)render();
 }
 const failedSync=error=>error.message==='save_unknown'?'unknown':error.message==='stale'?'stale':'error';
 const errors={fx:['Enter a rate above 0 (for example, 0.008) and a fee between 0% and 100%.','请输入有效的新币汇率，手续费须为0%至100%。'],invalid:['This record is invalid.','此记录无效。'],amount:['Enter a valid amount with the correct currency precision.','请按币种精度输入有效金额。'],currency:['Choose a supported currency.','请选择支持的币种。'],description:['Add a description (up to 160 characters).','请填写说明（最多160个字符）。'],participants:['Choose the people involved.','请选择参与成员。'],percent:['Percentages must add up to 100%.','百分比合计必须为100%。'],exact:['Amounts must add up to the expense total.','金额合计必须等于支出总额。'],shares:['Enter at least one positive share.','请至少输入一个大于零的份数。'],split:['Check the split values.','请检查分摊数值。'],group:['Choose group members and a payment contact.','请选择组员和收付款联系人。'],name:['Enter a name (up to 120 characters).','请输入姓名或名称（最多120个字符）。'],date:['Enter a valid date.','请输入有效日期。'],refund:['Check the remaining expense amount. Undo its refunds or partial voids before editing or voiding the original.','请检查支出剩余金额。编辑或作废原支出前须先撤销相关退款或部分作废。'],payment:['The payment exceeds the current amount owed or received. Refresh the balances.','还款超过当前应付或应收金额，请刷新余额。'],stale:['The ledger changed. Reload it, then review your entry before saving again.','账本已更改，请重新加载并检查输入后再保存。'],conflict:['This save ID was already used for a different change. Reload the ledger.','此保存编号已用于其他更改，请重新加载账本。'],group_history:['These accounts appear in payment history. Keep their account IDs when regrouping.','这些账户存在还款历史，重新分组时须保留其账户编号。'],limit:['This ledger has reached its record limit. Export a backup and start a new ledger.','账本已达记录上限，请导出备份并建立新账本。']};
 Object.assign(errors,{rate_pending:['No matching estimated expense needs this rate.','没有需要此汇率的匹配估算支出。'],rate_quote:['This official quote is invalid or out of date.','此官方汇率无效或已过期。'],rate_older:['A newer capture is already saved for this network and date.','已保存此卡组织及日期的更新汇率。'],rate_import:['Use a fresh rate file for the selected network, currency and date.','请使用与所选卡组织、币种及日期相符的新汇率文件。'],access:['Google sign-in and permission for this trip are required.','请使用拥有此行程权限的Google账号登录。'],ledger:['The shared ledger could not be read. Ask its organizer to check the file.','无法读取共享账本，请让组织者检查文件。'],busy:['Someone else is saving. Keep your entry open and retry.','其他人正在保存，请保留输入后重试。'],save_unknown:['This may already be saved. Retry the unchanged entry, or reload and check the ledger before adding it again.','此记录可能已保存。请原样重试，或重新加载并检查账本后再添加。']});
 if(familyShared)Object.assign(errors,{access:['The shared trip ledger cannot be opened. Retry this family trip link.','无法打开共享行程账本，请重试此家庭行程链接。'],ledger:['The shared ledger could not be read. Check the Shared Expenses tab in the trip sheet.','无法读取共享账本，请检查行程表中的Shared Expenses标签页。']});
 errors.reset=['This ledger was reset. Reload it and review this entry before saving.','账本已重置，请重新加载并检查输入后再保存。'];
 errors.refreshed=['Ledger refreshed automatically. Your entry is kept; review it and press Save again.','账本已自动刷新，输入已保留；请检查后再次保存。'];
 Object.assign(errors,{local_storage_unavailable:['Device storage is unavailable. Your entry is still open and has not been saved.','设备存储不可用，输入仍保留，尚未保存。'],local_storage_write_failed:['Could not save on this device. Keep your entry open and retry.','无法保存到此设备，请保留输入后重试。'],local_storage_blocked:['Device storage is busy in another tab. Keep your entry and retry.','另一标签页正使用设备存储，请保留输入后重试。'],local_queue_unreadable:['Pending device entries could not be read. They have been kept; do not clear this site’s data.','无法读取设备上的待同步记录，记录已保留；请勿清除此网站的数据。'],local_inflight:['This entry is syncing. Keep your edits open and save again after it finishes.','此记录正在同步，请保留修改，完成后再次保存。']});
 Object.assign(errors,{local_storage_invalid:['Pending device entries could not be read. They are retained; do not clear site data.','无法读取设备上的待同步记录，记录仍保留；请勿清除网站数据。'],local_storage_limit:['Device storage has reached its limit. Your entry is still open and has not been saved.','设备存储已达上限，输入仍保留，尚未保存。'],local_pending:['Sync the pending device changes before moving older entries. The original backup is retained.','请先同步待处理的设备修改，再迁移旧记录。原始备份仍保留。']});
 const message=error=>{
  if(familyShared&&error.message==='access')return tr('The shared trip ledger cannot be opened. Retry this family trip link.','无法打开共享行程账本，请重试此家庭行程链接。');
  if(familyShared&&appShared()&&error.message==='ledger')return tr('Shared expenses could not be loaded. Refresh this trip to reconnect.','无法加载共享分账，请刷新行程以重新连接。');
  return Object.prototype.hasOwnProperty.call(errors,error.message)?text(errors[error.message]):tr('Unable to save or load. Your entry is still open; retry or reload.','无法保存或加载，输入仍保留，请重试或重新加载。');
 };
 async function loadStoredRate(currency,date,provider,force=false){
  const rates=globalThis.EmilieExpenseRates;
  if(localFirst&&!force){const existing=rates.card(currency,date,provider,(state?.expenses||[]).flatMap(expense=>expense.fx?.quotes||[]));if(existing.status==='available')return existing;}
  const loader=options.rates||options.adapter?.rates;
  if(loader){try{const result=await loader(currency,date,provider);if(rates.card(currency,date,provider,result?.quotes||[]).status==='available')return result;}catch{}}
  return rates.fetchSheet(currency,date,provider,{endpoint:(typeof options.rateEndpoint==='function'?options.rateEndpoint():options.rateEndpoint)||rates.sheetEndpoint});
 }
 function rateLabel(quote){return networkName(quote?.provider)+(globalThis.EmilieExpenseRates.isArchiveQuote(quote||{})?tr(' · archived rate',' · 存档汇率'):'');}
 const entryCurrencies=()=>options.currencies||[...new Set(['SGD',...(['JPY','CNY','MYR'].includes(options.currency)?[options.currency]:[])])];
 const defaultSessions=createExpenseUI.defaultSessions||(createExpenseUI.defaultSessions=new Map()),defaultContexts=new Map(),defaultSessionOnly=createExpenseUI.defaultSessionOnly||(createExpenseUI.defaultSessionOnly=new Set());
 const preferenceClients=createExpenseUI.preferenceClients||(createExpenseUI.preferenceClients=new Map());let activeDefaultsKey=null;
 const defaultsKey=()=> 'emilie-expense-defaults:v1:'+options.tripId+':'+encodeURIComponent(options.profile?.()||'unselected');
 const initialDefaults=()=>({v:1,currency:'SGD',payer:'profile',basis:'person',network:'mastercard',rateMode:'card',fee:'3.25',fixedRates:{}});
 const copy=value=>JSON.parse(JSON.stringify(value));
 const epoch=value=>value?.resetEpoch===undefined?{}:{resetEpoch:value.resetEpoch};
 function validateDefaults(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='basis,currency,fee,fixedRates,network,payer,rateMode,v'||value.v!==1||!entryCurrencies().includes(value.currency)||typeof value.payer!=='string'||value.payer.length>100||!['person','account'].includes(value.basis)||!['mastercard','visa'].includes(value.network)||!['card','fixed'].includes(value.rateMode)||typeof value.fee!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(value.fee)||Number(value.fee)>100||!value.fixedRates||typeof value.fixedRates!=='object'||Array.isArray(value.fixedRates))throw Error('defaults');
  for(const [code,rate]of Object.entries(value.fixedRates)){if(!entryCurrencies().includes(code)||code==='SGD'||typeof rate!=='string'||!/^\d+(?:\.\d{1,8})?$/.test(rate))throw Error('defaults');try{globalThis.EmilieExpenseRates.rateFromDecimal(rate);}catch{throw Error('defaults');}}
  if(value.rateMode==='fixed'&&value.currency!=='SGD'&&!value.fixedRates[value.currency])throw Error('defaults_fixed');
  return copy(value);
 }
 function defaultsContext(){
  const id=defaultsKey();if(defaultContexts.has(id)){const context=defaultContexts.get(id);if(!context.sharedPreferences)bindPreferences(context);return context;}
  const context={id,raw:null,saved:initialDefaults(),draft:null,durable:true,error:'',status:'',warning:false};
  let raw;try{if(defaultSessionOnly.has(id))throw Error('session');raw=localStorage.getItem(id);context.raw=raw;}catch{context.durable=false;defaultSessionOnly.add(id);raw=defaultSessions.get(id)||null;context.raw=raw;}
  try{if(raw){if(raw.length>4096)throw Error('defaults');context.saved=validateDefaults(JSON.parse(raw));}}catch{context.warning=true;}
  context.draft=copy(context.saved);defaultContexts.set(id,context);bindPreferences(context);return context;
 }
 const equalDefaults=(a,b)=>['v','currency','payer','basis','network','rateMode','fee'].every(key=>a[key]===b[key])&&Object.keys(a.fixedRates).length===Object.keys(b.fixedRates).length&&Object.entries(a.fixedRates).every(([code,rate])=>b.fixedRates[code]===rate);
 function preferenceMessage(context){
  if(context.editConflict)return tr('Defaults changed elsewhere. Reload defaults to review before saving.','其他设备已更改默认设置，请重新加载并检查后再保存。');
  const code=context.preferenceError||context.preference?.error;
  if(context.preference?.pending?.status==='review')return tr('Shared defaults changed. Reload to inspect them, then choose Use shared defaults before saving your edits again.','共享默认设置已更改。请重新加载检查，再选择使用共享设置，之后可重新保存修改。');
  if(code==='preferences_storage_conflict')return tr('Defaults changed in another tab. Reload defaults; your edits and pending save are kept.','另一标签页已更改默认设置。请重新加载，修改和待保存内容仍保留。');
  if(code?.startsWith('preferences_storage_')||code==='preferences_cache_invalid')return tr('Device storage could not be verified. Keep your edits and reload defaults before retrying.','无法验证设备存储。请保留修改并重新加载默认设置后重试。');
  return code?tr('Shared defaults could not be confirmed. Keep your edits and retry or reload defaults.','无法确认共享默认设置。请保留修改并重试或重新加载。'):'';
 }
 function preferenceStatus(context){
  if(context.loadingPreferences)return tr('Checking shared defaults…','正在检查共享默认设置…');
  const s=context.preference,pending=s?.pending;
  if(s?.phase==='syncing'||context.savingPreferences)return tr('Saving shared defaults…','正在保存共享默认设置…');
  if(pending)return s.durable?pending.status==='review'?tr('On this device · shared defaults need review','此设备已保留 · 共享设置需检查'):tr('On this device · shared save unconfirmed','此设备已保留 · 共享保存尚未确认'):tr('Not saved permanently · keep your edits','尚未永久保存 · 请保留修改');
  if(s?.phase==='saved'&&s.durable)return tr('Defaults saved in app','默认设置已保存至应用');
  if(s?.phase==='checked'&&s.head&&s.head.revision!==null)return context.reviewedPreferences?tr('Shared defaults loaded. Your edits are kept; review before saving.','已加载共享设置。修改仍保留，请检查后再保存。'):tr('Shared defaults checked','已检查共享默认设置');
  if(s?.head?.preferences&&!s.durable)return tr('Defaults loaded · device cache unavailable','已加载默认设置 · 设备缓存不可用');
  return tr('Device defaults · shared defaults not confirmed','设备默认设置 · 尚未确认共享设置');
 }
 function settingsControls(context){
  const p=context.preference?.pending,review=p?.status==='review',working=context.savingPreferences||context.loadingPreferences;
  const blocked=context.sharedPreferences&&(working||!context.preferenceClient||context.preference?.phase==='blocked'||context.editConflict||review);
  return '<button type="submit" data-expense-action="settings-save"'+(blocked?' disabled':'')+'>'+tr(p&&!review?'Retry unchanged':'Save defaults',p&&!review?'原样重试':'保存默认设置')+'</button>'+
   (review?button('settings-use-shared',tr('Use shared defaults','使用共享设置'),working?'disabled':''):button('settings-reset',tr('Reset defaults','重置默认设置'),context.sharedPreferences&&(working||p)?'disabled':''))+
   (context.sharedPreferences||context.conflict?button('settings-reload',tr('Reload defaults','重新加载设置'),working?'disabled':''):'');
 }
 function paintPreferences(context){
  if(destroyed||defaultsKey()!==context.id)return;
  const form=root.querySelector('[data-expense-settings]');if(!form||form.dataset.preferenceKey!==context.id)return;
  const d=context.draft,fields={defaultCurrency:d.currency,defaultPayer:d.payer,defaultBasis:d.basis,defaultNetwork:d.network,rateMode:d.rateMode,defaultFee:d.fee,...Object.fromEntries(entryCurrencies().filter(c=>c!=='SGD').map(c=>['fixedRate_'+c,d.fixedRates[c]||'']))};
  for(const [name,value]of Object.entries(fields)){const input=form.elements.namedItem(name);if(input&&input.value!==value)input.value=value;}
  const fieldset=form.querySelector('fieldset');if(fieldset)fieldset.hidden=d.rateMode!=='fixed';
  form.querySelector('[data-settings-error]').textContent=context.error||preferenceMessage(context);
  const status=form.querySelector('[data-settings-status]');status.textContent=preferenceStatus(context);status.dataset.preferencePhase=context.preference?.phase||'unavailable';
  form.querySelector('[data-settings-actions]').innerHTML=settingsControls(context);
 }
 function adoptPreferences(context,snapshot){
  if(destroyed)return;
  const form=root.querySelector('[data-expense-settings]');if(form?.dataset.preferenceKey===context.id)captureSettings();
  const dirty=context.resolvingPreferences||!equalDefaults(context.draft,context.saved),previous=context.preference;
  if(dirty&&!context.confirmingPreferences&&!previous?.pending&&!snapshot.pending&&snapshot.head?.revision!==null&&snapshot.head?.revision!==previous?.head?.revision)context.editConflict=true;
  context.preference=copy(snapshot);context.preferenceError='';
  if(snapshot.preferences){try{context.saved=validateDefaults(snapshot.preferences);if(!dirty)context.draft=copy(context.saved);context.warning=false;}catch{context.preferenceError='preferences_protocol';}}
  paintPreferences(context);
 }
 function bindPreferences(context,recreate=false){
  const profile=options.profile?.();if(typeof profile!=='string'||!(options.people||[]).some(p=>p.id===profile))return;
  let endpoint;try{endpoint=typeof options.preferenceEndpoint==='function'?options.preferenceEndpoint():options.preferenceEndpoint;}catch{context.sharedPreferences=true;context.preferenceError='preferences_unavailable';return;}
  if(!endpoint)return;
  context.sharedPreferences=true;context.preferenceProfile=profile;context.preferenceEndpoint=endpoint;
  const create=options.createPreferenceSync||globalThis.createPreferenceSync,scope=options.tripId+'|'+endpoint+'|'+profile;
  try{
   if(typeof create!=='function')throw Error('preferences_unavailable');
   const previous=context.preferenceClient;
   let client=preferenceClients.get(scope);
   if(recreate||!client){client=create({tripId:options.tripId,profile,endpoint,origin:options.origin,validateDefaults});const oldPending=previous?.snapshot().pending,newPending=client.snapshot().pending;if(oldPending&&oldPending.body!==newPending?.body)throw Error('preferences_storage_conflict');preferenceClients.set(scope,client);}
   context.unsubscribePreferences?.();context.preferenceClient=client;context.unsubscribePreferences=client.subscribe(snapshot=>adoptPreferences(context,snapshot));adoptPreferences(context,client.snapshot());
  }catch(error){context.preferenceError=error.message;}
 }
 async function loadPreferences(context,{recreate=false,review=false}={}){
  if(!context.sharedPreferences)return;if(context.preferenceLoad)return context.preferenceLoad;
  context.requestedPreferences=true;context.loadingPreferences=true;context.confirmingPreferences=review;context.preferenceError='';paintPreferences(context);
  const operation=(async()=>{try{
   if(recreate||!context.preferenceClient)bindPreferences(context,true);if(context.preferenceError)throw Error(context.preferenceError);if(!context.preferenceClient)throw Error('preferences_unavailable');
   await context.preferenceClient.load();context.rebindPreferences=false;if(review){context.editConflict=false;context.reviewedPreferences=true;}
   return true;
  }catch(error){context.preferenceError=error.message;return false;}finally{context.loadingPreferences=false;context.confirmingPreferences=false;paintPreferences(context);}})();
  context.preferenceLoad=operation;try{return await operation;}finally{if(context.preferenceLoad===operation)context.preferenceLoad=null;}
 }
 async function useSharedPreferences(context){
  const pending=context.preferenceClient?.snapshot().pending;if(!pending||pending.status!=='review'||context.savingPreferences)return;
  captureSettings();const client=context.preferenceClient;context.savingPreferences=true;context.confirmingPreferences=true;context.resolvingPreferences=true;paintPreferences(context);
  try{
   await client.load();if(destroyed||defaultsKey()!==context.id||context.preferenceClient!==client)return;
   await client.discardPending(pending.id);if(destroyed||defaultsKey()!==context.id||context.preferenceClient!==client)return;
   captureSettings();context.reviewDraft=copy(context.draft);context.editConflict=false;context.reviewedPreferences=true;
  }
  catch(error){context.preferenceError=error.message;}
  finally{context.savingPreferences=false;context.confirmingPreferences=false;context.resolvingPreferences=false;paintPreferences(context);}
 }
 function captureSettings(){
  const form=root.querySelector('[data-expense-settings]');if(!form)return;
  const context=defaultContexts.get(form.dataset.preferenceKey);if(!context)return;const data=new FormData(form),fixedRates={};
  for(const code of entryCurrencies().filter(c=>c!=='SGD')){const rate=String(data.get('fixedRate_'+code)||'').trim().replace(/^\./,'0.');if(rate)fixedRates[code]=rate;}
  context.draft={v:1,currency:String(data.get('defaultCurrency')),payer:String(data.get('defaultPayer')),basis:String(data.get('defaultBasis')),network:String(data.get('defaultNetwork')),rateMode:String(data.get('rateMode')),fee:String(data.get('defaultFee')??'').trim().replace(/^\./,'0.'),fixedRates};
 }
 function settingsView(){
  const context=defaultsContext(),d=context.draft;
  const select=(name,values,value)=>'<select name="'+name+'">'+values.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';
  const field=(label,name,value,attrs='')=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
  return '<form class="expense-settings" data-expense-settings data-preference-key="'+esc(context.id)+'"><h3>'+(context.sharedPreferences?tr('Your defaults for this trip','此行程的个人默认设置'):tr('Your defaults for this trip · this device','此行程的个人默认设置 · 此设备'))+'</h3><p class="expense-muted">'+(context.sharedPreferences?tr('Used for new entries only. Shared with your profile on other devices.','仅用于新支出，可随个人档案在其他设备使用。'):tr('Used for new entries only. Existing expenses stay unchanged. No account sync.','仅用于新支出，已有支出不变，不随账号同步。'))+'</p>'+
   '<p class="expense-error" data-settings-warning role="status">'+(context.warning?(context.sharedPreferences?tr('Saved device defaults are invalid. Shared defaults cannot be confirmed.','设备上的默认设置无效，无法确认共享设置。'):tr('Saved defaults are invalid. Using standard defaults; save to repair them.','已保存的设置无效，现使用标准设置，保存即可修复。')):'')+'</p>'+
   '<div class="expense-field-pair"><label>'+tr('Enter amounts in','金额输入币种')+select('defaultCurrency',entryCurrencies().map(c=>[c,c]),d.currency)+'</label><label>'+tr('Default payer','默认付款人')+select('defaultPayer',[['profile',tr('Use my profile','使用我的个人档案')],...currentPeople().map(p=>[p.id,text(p.name)]),...(!currentPeople().some(p=>p.id===d.payer)&&d.payer!=='profile'?[[d.payer,tr('Unavailable person · use my profile','成员已不可用 · 使用我的个人档案')]]:[])],d.payer)+'</label></div>'+
   '<div class="expense-field-pair"><label>'+tr('Equal split','平均分摊')+select('defaultBasis',[['person',tr('Per person','按个人')],['account',tr('Per family','按家庭')]],d.basis)+'</label><label>'+tr('Preferred card network','首选卡组织')+select('defaultNetwork',[['mastercard','Mastercard'],['visa','Visa']],d.network)+'</label></div>'+
   '<div class="expense-field-pair"><label>'+tr('Rate mode','汇率方式')+select('rateMode',[['card',tr('Card rate · automatic','卡组织汇率 · 自动')],['fixed',tr('Fixed money-changer rate','固定换汇汇率')]],d.rateMode)+'</label>'+field(tr('FCY processing fee %','外币手续费 %'),'defaultFee',d.fee,'inputmode="decimal" type="number" min="0" max="100" step="0.01" required')+'</div>'+
   '<fieldset'+(d.rateMode==='fixed'?'':' hidden')+'><legend>'+tr('Fixed rates in SGD','固定汇率（新币）')+'</legend><div class="expense-field-pair">'+entryCurrencies().filter(c=>c!=='SGD').map(c=>field('1 '+esc(c)+' = '+tr('SGD','新币'),'fixedRate_'+c,d.fixedRates[c]||'','inputmode="decimal" type="number" min="0.00000001" step="0.00000001"')).join('')+'</div><p class="expense-muted">'+tr('Fixed rates never refresh. For cash, the fee can be 0%.','固定汇率不会自动更新。现金手续费可设为0%。')+'</p></fieldset>'+
   '<p class="expense-error" data-settings-error role="alert">'+esc(context.error||(context.sharedPreferences?preferenceMessage(context):''))+'</p><p class="expense-muted" data-settings-status role="status"'+(context.sharedPreferences?' data-preference-phase="'+esc(context.preference?.phase||'unavailable')+'"':'')+'>'+esc(context.sharedPreferences?preferenceStatus(context):context.status||(!context.durable?tr('Device storage unavailable · defaults last for this visit only.','设备存储不可用 · 默认设置仅保留在本次访问。'):''))+'</p><div class="expense-actions" data-settings-actions>'+settingsControls(context)+'</div></form>';
 }
 async function saveDefaults(reset=false){
  const form=root.querySelector('[data-expense-settings]');if(form&&form.dataset.preferenceKey!==defaultsKey()){render();return;}
  captureSettings();const context=defaultsContext();context.error='';context.status='';let value;
  const retry=context.sharedPreferences&&context.preferenceClient?.snapshot().pending&&!reset;
  try{if(!retry)value=validateDefaults(reset?initialDefaults():context.draft);}catch(error){context.error=error.message==='defaults_fixed'?tr('Enter a fixed SGD rate for your default foreign currency.','请填写默认外币的固定新币汇率。'):tr('Check the currency, positive fixed rates (up to 8 decimals), and fee from 0 to 100 (up to 2 decimals).','请检查币种、正数固定汇率（最多8位小数）及0至100的手续费（最多2位小数）。');render();return;}
  if(context.sharedPreferences){
   const pending=context.preferenceClient?.snapshot().pending;
   if(context.savingPreferences||context.loadingPreferences||context.editConflict||pending?.status==='review')return;
   if(reset)context.draft=copy(value);context.savingPreferences=true;context.preferenceError='';context.reviewedPreferences=false;paintPreferences(context);
   try{if(!context.preferenceClient)throw Error('preferences_unavailable');if(pending){if(reset)return;await context.preferenceClient.retry();}else await context.preferenceClient.save(value);}
   catch(error){context.preferenceError=error.message;}
   finally{context.savingPreferences=false;paintPreferences(context);}return;
  }
  const raw=JSON.stringify(value);let conflict=false;
  if(context.durable){
   try{const current=localStorage.getItem(context.id);if(current!==context.raw)conflict=true;else{localStorage.setItem(context.id,raw);if(localStorage.getItem(context.id)!==raw)conflict=true;}}
   catch{context.durable=false;defaultSessionOnly.add(context.id);}
  }else if((defaultSessions.get(context.id)||null)!==context.raw)conflict=true;
  if(conflict){context.conflict=true;context.error=tr('Defaults changed in another tab. Reload defaults to review the newer values before saving.','另一标签页已更改设置，请重新加载设置并检查后再保存。');render();return;}
  context.saved=copy(value);context.draft=copy(value);context.raw=raw;context.warning=false;context.conflict=false;defaultSessions.set(context.id,raw);
  context.status=context.durable?tr('Defaults saved on this device for this trip and profile.','已在此设备为此行程和个人档案保存默认设置。'):tr('Defaults saved for this visit only. Device storage could not be verified; they are not saved permanently.','默认设置仅保留在本次访问。无法验证设备存储，尚未永久保存。');
  preferredNetwork=value.network;render(false);
 }
 const currentPeople=()=>options.tripParticipants?(options.people||[]).map(p=>state.people.find(x=>x.id===p.id)).filter(Boolean):state.people;
 const netClass=value=>value<0?'expense-owes':value>0?'expense-receives':'expense-settled';
 const money=value=>api.money(value,currency,tr('en','zh-Hans'));
 const personLabel=id=>{const p=state.people.find(x=>x.id===id);return p?text(options.tripParticipants?(options.people.find(x=>x.id===id)?.name||p.name):p.name):id;};
 const payerLabel=id=>{const account=state.accounts.find(a=>a.id===id);return account?personLabel(account.contactId):id;};
 const tabIcon=id=>'<svg class="expense-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+({expenses:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 7h6M9 11h6M9 15h3"/>',balances:'<path d="M12 3v17M7 21h10M4 7h16M6 7l-4 8h8L6 7Zm12 0-4 8h8l-4-8Z"/>',people:'<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 3 2 2-1 3 3 2 3-1 2 2 3-1 1-3 3-1 2-3-2-2 1-3-3-2-3 1-2-2-3 1Z"/>'})[id]+'</svg>';
 const networkName=provider=>provider==='visa'?'Visa':'Mastercard';
 const paymentLabel=(payment,side)=>payment[side+'PersonId']?personLabel(payment[side+'PersonId']):payerLabel(payment[side]);
 const accountLabel=id=>{const a=state.accounts.find(x=>x.id===id);return a?text(a.name):id;};
 const identity=(id,settings)=>options.identity?.(id,state.people.find(x=>x.id===id)?.name,settings)||esc(personLabel(id));
 const selectionIdentity=id=>identity(id,{interactive:false});
 const mutations=['refresh-estimates','new','edit','refund','partial_void','void','person','group','payment','reverse','select-all','select-none','select-group','import-device'];
 const allowed=action=>!(options.tripParticipants&&action==='person')&&!(options.readOnly&&mutations.includes(action))&&!(options.organizer===false&&['person','group','reverse'].includes(action));
 const button=(action,label,extra='')=>allowed(action)?'<button type="button" data-expense-action="'+action+'" '+extra+(familyShared&&loading&&(mutations.includes(action)||action==='reload')?' disabled':'')+'>'+label+'</button>':'';
 const currencies=()=>[...new Set([...entryCurrencies(),options.currency||'SGD',currency,...state.expenses.map(e=>e.currency),...state.payments.map(p=>p.currency)])].sort();
 function localLoad(){
  if(!storageOK)return state||sessions.get(key)||api.initial(options.tripId,options.people);
  let raw;try{raw=localStorage.getItem(key);}catch{storageOK=false;sessionOnly.add(key);return state||sessions.get(key)||api.initial(options.tripId,options.people);}
  storageRaw=raw;if(!raw)return api.initial(options.tripId,options.people);
  const value=api.validate(JSON.parse(raw));if(value.tripId!==options.tripId)throw new Error('invalid');return value;
 }
 function deviceBackup(){try{const raw=localStorage.getItem(key);if(!raw)return null;const value=api.validate(JSON.parse(raw));return value.tripId===options.tripId?value:null;}catch{return null;}}
 const hasRecords=value=>value&&(value.revision>0||value.expenses.length>0||value.payments.length>0);
 function savedMigration(){
  try{const raw=localStorage.getItem(migrationKey);if(!raw)return null;const value=JSON.parse(raw);if(!value||Object.keys(value).sort().join(',')!=='completed,id,state,tripId,v'||value.v!==1||value.tripId!==options.tripId||typeof value.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(value.id)||typeof value.completed!=='boolean')throw Error('migration');api.validate(value.state);if(value.state.tripId!==options.tripId)throw Error('migration');return value;}catch{return false;}
 }
 function migrationPanel(){
  if(!familyShared||!sharedConnected||typeof options.adapter.importDevice!=='function')return '';
  const backup=deviceBackup(),saved=migration||savedMigration();if(!hasRecords(backup)&&!saved)return '';
  if(saved?.completed)return '<p class="expense-muted" data-device-migration>'+tr('Device entries moved · backup retained','设备记录已迁移 · 备份仍保留')+'</p>';
  const empty=!hasRecords(state),eligible=saved!==false&&((saved&&!saved.completed)||empty&&hasRecords(backup));
  return '<div class="expense-device-backup" data-device-migration><p class="expense-muted">'+(saved===false?tr('Saved migration information could not be read. Your device backup is retained.','无法读取已保存的迁移信息，设备备份仍保留。'):eligible?tr('Move device entries to Sheets; the original backup stays on this device','可将设备记录迁移至表格，原始备份仍保留在设备上'):tr('Device backup retained · existing Sheets entries unchanged','设备备份仍保留 · 表格中的现有记录不变'))+'</p>'+(eligible?button('import-device',saved?tr('Retry device move','重试设备迁移'):tr('Move device entries to shared ledger','将设备记录迁移至共享账本')):'')+'<p class="expense-error" role="status">'+esc(migrationError)+'</p></div>';
 }
 async function importDevice(){
  if(busy||loading||destroyed||!sharedConnected||!familyShared||typeof options.adapter.importDevice!=='function')return;
  let record=migration||savedMigration();if(record===false||record?.completed)return;
  if(!record){if(hasRecords(state))return;const backup=deviceBackup();if(!hasRecords(backup))return;record={v:1,tripId:options.tripId,id:uid(),state:JSON.parse(JSON.stringify(backup)),completed:false};}
  try{const raw=JSON.stringify(record);localStorage.setItem(migrationKey,raw);if(localStorage.getItem(migrationKey)!==raw)throw Error('storage');}catch{migrationError=tr('Could not save safe retry information. Device entries have not been moved; the backup is retained.','无法保存安全重试信息，设备记录尚未迁移，备份仍保留。');render();return;}
  migration=record;busy=true;migrationError='';setSync('saving');render();
  try{const loaded=api.validate(await options.adapter.importDevice(record.state,record.id));if(destroyed)return;if(loaded.tripId!==options.tripId)throw Error('invalid');state=loaded;setSync('saved');migration={...record,completed:true};try{localStorage.setItem(migrationKey,JSON.stringify(migration));}catch{}notice=tr('Device entries moved. Original device backup retained.','设备记录已迁移，原设备备份已保留。');}
  catch(error){if(!destroyed){setSync(failedSync(error));migrationError=message(error);}}
  finally{busy=false;if(!destroyed)render();}
 }
 function sharedUnavailable(){root.innerHTML='<section class="expenses-view"><h2>'+tr('Expenses','分账')+'</h2>'+syncMarkup()+'<p>'+(loading?tr('Loading shared ledger…','正在加载共享账本…'):tr('Entries cannot be saved on this device while disconnected.','连接中断时无法在此设备保存支出。'))+'</p>'+(!loading?button('reload',tr('Retry','重试')):'')+'</section>';}
 async function load(){
  if(destroyed)return false;
  const refreshCached=options.refreshOnMount&&!mounted&&localFirst&&options.adapter.sharedState;const request=++loadRequest;loading=true;setSync('loading');if(familyShared){if(!state)sharedUnavailable();else render();if(dialog)dialog.querySelectorAll('[type="submit"]').forEach(node=>node.disabled=true);}
  try{await ensureShared();const loaded=options.adapter?await options.adapter.load():localLoad();if(destroyed||request!==loadRequest)return false;state=api.validate(loaded);if(state.tripId!==options.tripId)throw new Error('invalid');sharedConnected=true;loading=false;setSync(localFirst?(options.adapter.status?.phase||'checked'):'checked');if(!options.adapter){sessions.set(key,state);if(storageOK){try{localStorage.setItem(key+':probe','1');localStorage.removeItem(key+':probe');}catch{storageOK=false;sessionOnly.add(key);}}}if(options.tripParticipants&&!options.adapter){for(const p of options.people||[]){if(!state.people.some(x=>x.id===p.id))await commit({id:uid(),revision:state.revision,...epoch(state),type:'person',payload:{id:p.id,name:p.name}});}}render();mounted=true;if(refreshCached)options.adapter.syncNow().catch(()=>{});if(!modal)refreshEstimates();}
  catch(error){if(destroyed||request!==loadRequest)return false;loading=false;sharedConnected=false;setSync('unavailable');if(familyShared)sharedUnavailable();else root.innerHTML='<section class="expenses-view"><h2>'+tr('Expenses','分账')+'</h2><p role="alert">'+esc(message(error))+'</p>'+button('reload',tr('Reload ledger','重新加载账本'))+'</section>';return false;}
  return true;
 }
 function info(){return familyShared?(appShared()?tr('Shared · app','共享 · 应用'):tr('Shared · trip sheet','共享 · 行程表')):options.adapter?tr('Shared ledger · Google sign-in','共享账本 · Google登录'):storageOK?tr('Saved on this device · export a backup to transfer or share','保存在此设备 · 可导出备份以转移或分享'):tr('Saved for this visit only · device storage is unavailable; export before leaving','仅保留在本次访问 · 设备存储不可用，离开前请导出');}
 function netLabel(value){return value===0?tr('Settled up','已结清'):value<0?tr('Owes ','应付 ')+money(-value):tr('Receives ','应收 ')+money(value);}
 function render(captureDefaults=true){
  if(destroyed)return;if(familyShared&&!sharedConnected){sharedUnavailable();return;}if(!state)return;
  if(captureDefaults)captureSettings();
  const defaults=defaultsContext();if(defaultsKey()!==activeDefaultsKey||defaults.sharedPreferences&&!defaults.requestedPreferences){activeDefaultsKey=defaultsKey();if(defaults.sharedPreferences)loadPreferences(defaults);}
  const opened=new Set([...root.querySelectorAll('details[open][data-expense-disclosure]')].map(node=>node.dataset.expenseDisclosure));
  const b=api.balances(state,currency),selected=state.people.find(p=>p.id===options.profile?.()),own=selected?b.accounts[selected.accountId]:null;
  const activeExpenses=state.expenses.filter(e=>!e.void).map(e=>({e,value:currency==='SGD'?api.converted(e,state):{currency:e.currency,total:e.total}})).filter(x=>x.value.currency===currency),total=activeExpenses.reduce((n,x)=>n+(x.e.refundOf?-x.value.total:x.value.total),0);
  root.innerHTML='<section class="expenses-view" aria-labelledby="expenses-title"><div class="expense-heading expense-header"><div class="expense-header-copy"><h2 id="expenses-title">'+tr('Expenses','分账')+'</h2>'+(familyShared?syncMarkup():'')+'</div><div class="expense-header-actions">'+button('new',tr('Add expense','添加支出'))+(familyShared&&!options.hideHeaderRefresh?button('reload','<svg class="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6m2-12v6h-6"/></svg>','class="expense-refresh" aria-label="'+esc(tr('Refresh','刷新'))+'" title="'+esc(tr('Refresh','刷新'))+'"'):'')+'</div></div>'+(!familyShared?'<p class="expense-muted">'+esc(info())+'</p>':'')+
   (localFirst?pendingSyncPanel():'')+(!familyShared&&options.endpoint?'<a class="action" href="'+esc(options.endpoint)+'?trip='+encodeURIComponent(options.tripId)+'" target="_blank" rel="noopener">'+tr('Open shared ledger','打开共享账本')+'</a>':'')+
   (tab==='settings'?'':'<div class="expense-summary"><div><span class="expense-muted">'+(own?esc(accountLabel(own.id)):tr('Recorded shared costs','已记录的分摊支出'))+'</span><strong class="'+(own?netClass(own.net):'')+'">'+esc(own?netLabel(own.net):money(total))+'</strong></div><label>'+tr('Currency','币种')+'<select data-expense-currency aria-label="'+tr('Balance currency','余额币种')+'">'+currencies().map(c=>'<option'+(c===currency?' selected':'')+'>'+c+'</option>').join('')+'</select></label></div>')+
   '<div class="expense-tabs" role="group" aria-label="'+tr('Expense sections','分账栏目')+'">'+[['expenses','Expenses','支出'],['balances','Balances','余额'],['people','People','成员'],['settings','Settings','设置']].map(([id,en,zh])=>button('tab',tabIcon(id)+'<span>'+tr(en,zh)+'</span>','data-tab="'+id+'" aria-pressed="'+(tab===id)+'"')).join('')+'</div><p class="expense-notice" role="status" aria-live="polite">'+esc(notice)+'</p>'+
   (tab==='settings'?settingsView():tab==='expenses'?expenseList():tab==='balances'?balanceList(b):peopleList())+
   (tab!=='settings'?'':pendingRatesPanel()+'<details class="expense-tools" data-expense-disclosure="tools"><summary>'+tr('Backups and history','备份与历史')+'</summary>'+(familyShared?migrationPanel():'')+'<p class="expense-muted">'+(familyShared&&appShared()?(localFirst?tr('Changes save on this device and sync to the app automatically. Exports are backups.','修改先保存在此设备，再自动同步至应用。导出文件为备份。'):tr('Expenses are shared in the app. Exports are backups. Use Move device entries when shown.','支出在应用中共享，导出文件为备份。如显示设备迁移按钮，可用它迁移设备记录。')):familyShared?localFirst?tr('Changes save on this device and sync to the trip sheet automatically. Exports are backups.','修改先保存在此设备，再自动同步至行程表。导出文件为备份。'):tr('Expenses are saved in the trip sheet. Exports are backups. Use Move device entries when shown.','支出保存在行程表中，导出文件为备份。如显示设备迁移按钮，可用它迁移设备记录。'):tr('Backups contain financial details. Keep them somewhere private. Import is available only into an empty device ledger for this trip.','备份包含财务明细，请妥善保管。仅可导入到本行程的空白设备账本。'))+'</p><div class="expense-actions">'+button('export',tr('Export backup','导出备份'))+(!options.adapter?button('import',tr('Import backup','导入备份')):'')+button('reload',tr('Reload ledger','重新加载账本'))+'</div><ol class="expense-history">'+[...state.audit].reverse().slice(0,30).map(a=>'<li>'+esc(a.at.slice(0,16).replace('T',' '))+' · '+esc(actionName(a.action))+' · '+esc(a.actor==='device'?tr('This device','此设备'):a.actor)+'</li>').join('')+'</ol></details>')+'</section>';
  for(const node of root.querySelectorAll('details[data-expense-disclosure]'))if(opened.has(node.dataset.expenseDisclosure))node.open=true;
 }
 function actionName(action){return text(({expense:['Expense saved','支出已保存'],person:['Person added','成员已添加'],group:['Grouping changed','分组已更改'],void:['Entry voided','记录已作废'],refund:['Refund added','退款已添加'],partial_void:['Part of expense voided','部分支出已作废'],resolve_rate:['Estimated rate finalized','估算汇率已更新为正式汇率'],payment:['Payment recorded','还款已记录'],reverse:['Payment reversed','还款已撤销']})[action]||[action,action]);}
 function pendingSyncPanel(){
  const entries=options.adapter.pendingChanges||[],problems=entries.filter(entry=>entry.error||entry.status==='unknown');
  if(!problems.length)return '';
  const shared=options.adapter.sharedState;
  const describe=payload=>esc(payload.description||(Array.isArray(payload.name)?text(payload.name):'')||actionName(payload.type||'expense'))+(Number.isSafeInteger(payload.total??payload.amount)&&payload.currency?' · '+esc(api.money(payload.total??payload.amount,payload.currency,tr('en','zh-Hans'))):'');
  const reasons={entry_changed:['Shared entry changed.','共享记录已更改。'],participants_changed:['Participants changed.','成员已更改。'],grouping_changed:['Family grouping changed.','家庭分组已更改。'],request_conflict:['This save ID is already used for a different change.','此保存编号已用于其他更改。'],dependencies_changed:['Related entries changed.','相关记录已更改。']};
  const fieldNames={description:['description','说明'],total:['amount','金额'],amount:['amount','金额'],currency:['currency','币种'],date:['date','日期'],note:['note','备注'],payers:['payers','付款人'],split:['split','分摊方式'],allocations:['shares','分摊金额'],fx:['exchange rate','汇率'],void:['void status','作废状态'],reversed:['reversal status','撤销状态'],adjustments:['adjustments','调整'],name:['name','名称'],members:['members','成员'],contactId:['payer','付款人'],from:['sender','付款方'],to:['recipient','收款方']};
  return '<details class="expense-tools" data-expense-disclosure="sync-review"><summary>'+tr('Review sync','检查同步')+' · '+problems.length+'</summary>'+problems.map(entry=>{
   const p=entry.payload,current=entry.type==='payment'||entry.type==='reverse'?shared?.payments.find(payment=>payment.id===p.id):entry.type==='group'?shared?.accounts.find(account=>account.id===p.id):entry.type==='person'?shared?.people.find(person=>person.id===p.id):entry.type==='resolve_rate'?null:shared?.expenses.find(expense=>expense.id===(p.originalId||p.id)),attempted=Boolean(entry.attempt);
   const payment=entry.type==='payment'||entry.type==='reverse',from=shared?.accounts.find(account=>account.id===(p.from||current?.from)),to=shared?.accounts.find(account=>account.id===(p.to||current?.to));
   const context=payment&&from&&to?' · '+esc(text(from.name)+' → '+text(to.name)):entry.type==='group'?' · '+esc((p.members||[]).map(personLabel).join(', ')):p.quote?' · '+esc(networkName(p.quote.provider)+' · '+p.quote.from+' → SGD · '+p.quote.date):'';
   const counterpart=entry.type==='resolve_rate'?'':'<p class="expense-muted">'+(appShared()?tr('Shared entry: ','共享记录：'):tr('In Sheets: ','表格中的记录：'))+(current?describe(current):esc(shared?tr('Not in last shared read.','最近一次共享读取中未找到。'):tr('Missing','缺失')))+'</p>';
   const detail=entry.reviewDetails,reason=detail&&Object.hasOwn(reasons,detail.reason)?text(reasons[detail.reason]):'',fields=reason&&Array.isArray(detail.fields)?[...new Set(detail.fields.filter(field=>Object.hasOwn(fieldNames,field)).map(field=>text(fieldNames[field])))]:[];
   const explanation=reason+(fields.length?' '+tr('Changed: ','更改项：')+fields.join(tr(', ','、'))+'.':'');
   return '<div class="expense-sync-review"><p>'+describe({...p,currency:p.currency||current?.currency,total:p.total??(entry.type==='reverse'?current?.amount:undefined),type:entry.type})+context+'</p><p class="expense-muted">'+esc(attempted?tr('Save is being checked. Your device entry is kept.','正在检查保存结果，设备记录已保留。'):explanation||(entry.error==='stale'?tr('This change needs review before syncing.','此修改需要检查后才能同步。'):message(Error(entry.error))))+'</p>'+counterpart+(!attempted?'<div class="expense-actions">'+button('sync-keep',tr('Keep my change','保留我的修改'),'data-id="'+esc(entry.id)+'"')+button('sync-discard',appShared()?tr('Use shared version','使用共享版本'):tr('Use Sheets version','使用表格版本'),'data-id="'+esc(entry.id)+'"')+'</div>':'')+'</div>';
  }).join('')+'</details>';
 }
 function pendingRates(){
  const keys=new Map();for(const e of state.expenses)if(!e.void&&!e.refundOf&&e.fx?.pendingCard){const key=e.fx.pendingCard+'|'+e.currency+'|'+e.date;if(!keys.has(key))keys.set(key,{provider:e.fx.pendingCard,from:e.currency,date:e.date});}return [...keys.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.provider.localeCompare(b.provider)||a.from.localeCompare(b.from));
 }
 function pendingRatesPanel(){
  const requests=pendingRates();if(!requests.length)return '';
  return '<details class="expense-tools" data-expense-disclosure="pending-rates"><summary>'+tr('Estimated rates pending: ','待更新估算汇率：')+requests.length+'</summary><p class="expense-muted">'+tr('Only the networks, currencies and dates used by estimated expenses are checked. One quote updates all matching estimates.','仅查询估算支出使用的卡组织、币种及日期，一条汇率可更新所有匹配估算。')+'</p>'+requests.map(r=>'<p class="expense-muted">'+esc(networkName(r.provider)+' · '+r.from+' → SGD · '+r.date)+(r.date>today()?' · '+tr('Waiting for this date','等待此日期'):'')+'</p>').join('')+button('refresh-estimates',tr('Check needed rates','查询所需汇率'))+'</details>';
 }
 const provisionalMatches=quote=>state.expenses.some(e=>!e.void&&!e.refundOf&&e.fx?.source==='reference'&&e.fx.pendingCard===quote.provider&&e.currency===quote.from&&e.date===quote.date);
 function sgdCosts(){return state.expenses.filter(e=>!e.void&&(e.fx||e.currency==='SGD')).reduce((n,e)=>n+(e.refundOf?-1:1)*api.converted(e,state).total,0);}
 function rateUpdateNotice(delta){return tr('Estimated rates updated · SGD total change: ','估算汇率已更新 · 新币总额变化：')+(delta>0?'+':delta<0?'−':'')+api.money(Math.abs(delta),'SGD',tr('en','zh-Hans'));}
 async function resolveQuote(quote){
  if(busy||loading||destroyed||options.readOnly||!provisionalMatches(quote))return false;
  const current=modal,before=sgdCosts(),request={id:uid(),revision:state.revision,...epoch(state),type:'resolve_rate',payload:{quote}};
  busy=true;try{api.apply(state,request);await commit(request);}finally{busy=false;}if(current&&modal===current){
   if(localFirst){try{modal.base=api.apply(modal.base,{...request,revision:modal.base.revision});}catch{}modal.revision=modal.base.revision;}else modal.revision=state.revision;const d=modal.draft;
   if(modal.type==='expense'&&d.currency===quote.from&&d.date===quote.date&&d.fxSource==='reference'&&d.fxPendingCard===quote.provider){
    d.fxRate=String(quote.rate1e8/1e8);d.fxSource='card-network';d.fxDate=quote.date;d.fxQuotes=[quote];d.fxReference=undefined;d.fxPendingCard=undefined;
    dialog.querySelector('[name="fxRate"]').value=d.fxRate;updateFX();
   }
  }const delta=sgdCosts()-before;notice=rateUpdateNotice(delta);render();return {delta};
 }
 async function refreshEstimates(){
  if(busy||loading||rateRefreshing||destroyed||options.readOnly||!pendingRates().some(r=>r.date<=today()))return;rateRefreshing=true;let updated=false,failed=false,delta=0;
  try{for(const r of pendingRates().filter(r=>r.date<=today())){
   let selected=globalThis.EmilieExpenseRates.card(r.from,r.date,r.provider,readImportedRates().filter(q=>q.from===r.from&&q.date===r.date));
   const loader=loadStoredRate;
   if(selected.status!=='available'&&loader){let reply;try{reply=await loader(r.from,r.date,r.provider);}catch{failed=true;continue;}selected=globalThis.EmilieExpenseRates.card(r.from,r.date,r.provider,reply?.quotes||[]);}
   if(destroyed)return;if(selected.status==='available'){const result=await resolveQuote(selected.quotes[0]);if(result){updated=true;delta+=result.delta;}}
  }notice=updated?rateUpdateNotice(delta):failed?tr('Some rates could not be checked. Estimates remain active.','部分汇率暂时无法查询，估算仍有效。'):tr('Official rates are still pending. Estimates remain active.','官方汇率仍待获取，估算仍有效。');}
  catch(error){notice=message(error);}finally{rateRefreshing=false;if(!destroyed)render();}
 }
 function voidedLabel(expense){
  const event=[...state.audit].reverse().find(a=>a.action==='void'&&a.recordId===expense.id);
  if(!event)return tr('Voided · Date missing','已作废 · 日期缺失');
  const date=new Date(event.at).toLocaleDateString(tr('en-SG','zh-Hans'),{year:'numeric',month:'short',day:'numeric'});
  return tr('Voided on ','作废于 ')+date;
 }
 function expenseList(){
  const list=[...state.expenses].filter(e=>e.currency===currency||currency==='SGD'&&e.fx).sort((a,b)=>b.date.localeCompare(a.date)||state.expenses.indexOf(b)-state.expenses.indexOf(a));
  if(!list.length)return '<div class="expense-empty"><h3>'+tr('Start with the people sharing costs','先设置一起分摊支出的成员')+'</h3><p>'+tr('Group couples or families, then add your first expense.','将情侣或家庭设为一组，再添加第一笔支出。')+'</p>'+button('tab',tr('Set up people','设置成员'),'data-tab="people"')+'</div>';
  const card=e=>'<details data-expense-disclosure="expense-'+e.id+'" class="expense-card expense-entry'+(e.void?' expense-void':'')+'"><summary><span class="expense-entry-info"><strong>'+esc(e.description)+'</strong><span class="expense-muted"> · '+(e.refundOf?(e.adjustment==='void'?tr('Partial void','部分作废'):tr('Refund','退款')):tr('Paid by ','付款人：')+e.payers.map(p=>esc(personLabel(p.personId))).join(', '))+(e.void?' · '+esc(voidedLabel(e)):e.adjustment==='void'?' · '+esc(tr('Voided on ','作废于 ')+e.date):'')+'</span></span><strong>'+esc((e.refundOf?'−':'')+api.money(e.total,e.currency,tr('en','zh-Hans')))+'</strong></summary>'+(e.fx?'<p class="expense-muted">'+esc((e.fx.pendingCard?tr('Estimated · waiting for ','估算 · 等待 ')+networkName(e.fx.pendingCard)+' · ':e.fx.source==='card-network'?rateLabel(e.fx.quotes[0])+' · ':'')+tr('Rate: 1 ','汇率：1 ')+e.currency+' = SGD '+e.fx.rate1e8/1e8+' · '+tr('Fee ','手续费 ')+e.fx.feeBps/100+'%')+(!e.void?' · '+esc(api.money(api.converted(e,state).total,'SGD',tr('en','zh-Hans'))):'')+'</p>':'')+'<dl class="expense-breakdown">'+e.allocations.map(a=>'<div><dt>'+identity(a.personId)+'</dt><dd>'+esc(api.money(a.amount,e.currency,tr('en','zh-Hans')))+'</dd></div>').join('')+'</dl>'+(e.note?'<p>'+esc(e.note)+'</p>':'')+adjustmentSummary(e)+expenseActions(e)+'</details>';
  return list.map((e,i)=>(!i||list[i-1].date!==e.date?'<h3 class="expense-day-divider"><time datetime="'+esc(e.date)+'">'+esc(new Date(e.date+'T00:00:00Z').toLocaleDateString(tr('en-SG','zh-Hans'),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}))+'</time></h3>':'')+card(e)).join('');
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
   '<div class="expense-section-heading"><h3>'+tr('Settle up','结清')+'</h3></div><p class="expense-muted">'+tr('Payments below net all family balances. Record a payment only after money has moved.','以下方案合并所有家庭的净余额，请在实际转账后记录还款。')+'</p>'+ (api.plan(state,currency).map((p,i)=>'<div class="expense-transfer"><p><strong class="expense-owes">'+esc(payerLabel(p.from))+'</strong> '+tr('pays','支付给')+' <strong class="expense-receives">'+esc(payerLabel(p.to))+'</strong><span> · '+esc(money(p.amount))+'</span></p>'+button('payment',tr('Record payment','记录还款'),'data-index="'+i+'"')+'</div>').join('')||'<p>'+tr('All accounts are settled in this currency.','此币种的所有账户均已结清。')+'</p>')+
   '<h3>'+tr('Payment history','还款历史')+'</h3>'+state.payments.filter(p=>p.currency===currency).slice().reverse().map(p=>'<div class="expense-transfer"><p>'+esc(paymentLabel(p,'from'))+' → '+esc(paymentLabel(p,'to'))+'<span> · '+esc(money(p.amount))+' · '+esc(p.date)+(p.reversed?' · '+tr('Reversed','已撤销'):'')+'</span></p>'+(!p.reversed?button('reverse',tr('Reverse','撤销'),'data-id="'+p.id+'"'):'')+'</div>').join('');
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
  if(dialog)close();trigger=document.activeElement;modal={type,draft,heading,revision:state.revision,...epoch(state),requestId:uid(),base:localFirst?copy(state):null};dialog=document.createElement('dialog');dialog.className='expense-dialog'+(type==='expense'?' expense-entry-dialog':'');dialog.setAttribute('aria-labelledby','expense-dialog-heading');document.body.append(dialog);renderDialog();dialog.addEventListener('cancel',event=>{event.preventDefault();if(!busy)close();});fitDialog();globalThis.visualViewport?.addEventListener('resize',fitDialog);globalThis.visualViewport?.addEventListener('scroll',fitDialog);dialog.showModal();
 }
 function fitDialog(){const viewport=globalThis.visualViewport;if(!dialog||!viewport)return;dialog.style.setProperty('--expense-viewport-height',viewport.height+'px');dialog.style.setProperty('--expense-viewport-top',viewport.offsetTop+'px');}
 function close(){if(busy)return;globalThis.visualViewport?.removeEventListener('resize',fitDialog);globalThis.visualViewport?.removeEventListener('scroll',fitDialog);if(dialog){dialog.close();dialog.remove();dialog=null;}modal=null;if(trigger?.isConnected)trigger.focus();}
 function renderDialog(){
  if(!modal)return;const d=modal.draft;
  let content='';
  if(modal.type==='expense'){
   content=input(tr('Description','说明'),'description',d.description,'maxlength="160" required')+'<div class="expense-field-pair">'+input(tr('Amount','金额'),'total',d.total,'inputmode="decimal" required')+'<label>'+tr('Currency','币种')+choices('currency',[...new Set([...entryCurrencies(),...(state.expenses.some(e=>e.id===d.id)?[d.currency]:[])])].map(c=>[c,c+(c==='SGD'?tr(' · Home',' · 本币'):tr(' · Foreign',' · 外币'))]),d.currency)+'</label></div><div data-expense-fx>'+fxFields()+'</div><div class="expense-field-pair">'+dateInput()+
    '<label>'+tr('Paid by','付款人')+choices('payer',expensePeople().map(p=>[p.id,text(p.name)]),d.payer)+'</label></div><label class="expense-check"><input type="checkbox" name="multiple"'+(d.multiple?' checked':'')+'>'+tr('More than one payer','多位付款人')+'</label><div data-payers>'+payerFields()+'</div>'+
    '<fieldset class="expense-included"><legend>'+tr('Who is included?','谁参与分摊？')+'</legend><div class="expense-actions expense-selection-actions">'+button('select-all',tr('Select all','全选'))+button('select-none',tr('Clear selection','清除选择'))+participantGroupButtons()+'</div>'+'<div class="expense-participant-grid">'+participantChoices()+'</div>'+'</fieldset>'+
    '<div class="expense-field-pair"><label>'+tr('Split method','分摊方式')+choices('mode',[['equal',tr('Equal','平均')],['percent',tr('Percentage','百分比')],['exact',tr('Exact amounts','指定金额')],['shares',tr('Shares','份数')]],d.mode)+'</label><label>'+tr('Split basis','分摊单位')+choices('basis',[['person',tr('Per person','按个人')],['account',tr('Per family','按家庭')]],d.basis)+'</label></div><div data-split-values>'+splitFields()+'</div><div class="expense-extra-options"><details class="expense-allocation"><summary>'+tr('Split details','分摊明细')+'</summary><div data-expense-preview role="status" aria-live="polite"></div></details><details class="expense-note"'+(d.note?' open':'')+'><summary>'+tr('Note (optional)','备注（选填）')+'</summary><label>'+tr('Note','备注')+'<textarea name="note" maxlength="1000">'+esc(d.note)+'</textarea></label></details></div>';
  }else if(modal.type==='person')content=input(tr('Name','姓名'),'name',d.name,'maxlength="120" required');
  else if(modal.type==='group')content=input(tr('Family / couple name','家庭 / 情侣名称'),'name',d.name,'maxlength="120" required')+'<fieldset><legend>'+tr('Members','成员')+'</legend>'+currentPeople().map(p=>'<label class="expense-check"><input name="members" type="checkbox" value="'+p.id+'"'+(d.members.includes(p.id)?' checked':'')+'>'+selectionIdentity(p.id)+'</label>').join('')+'</fieldset><label>'+tr('Payer','付款人')+choices('contactId',currentPeople().map(p=>[p.id,text(p.name)]),d.contactId)+'</label><p class="expense-muted">'+(state.payments.some(p=>!p.reversed)?tr('Past payments stay with the original sender and recipient. Remaining balances adjust automatically.','过去的还款保留原付款人与收款人，剩余余额会自动调整。'):tr('Existing expense shares stay the same. Balances combine for settlement.','现有支出分摊保持不变，余额合并结算。'))+'</p><div data-group-preview></div>';
  else if(modal.type==='payment')content='<p>'+esc(payerLabel(d.from))+' → '+esc(payerLabel(d.to))+'</p>'+input(tr('Amount already paid','实际已付金额'),'amount',d.amount,'inputmode="decimal" required')+dateInput();
  else if(modal.type==='partial_void')content='<p class="expense-muted">'+tr('Only this amount is cancelled. The rest stays active; recorded repayments stay in history.','仅取消指定金额，其余金额保持有效，已记录还款保留在历史中。')+'</p>'+input(tr('Amount to void','作废金额')+' ('+esc(d.currency)+')','amount',d.amount,'inputmode="decimal" required')+'<p class="expense-muted">'+tr('Available to void: ','可作废金额：')+esc(api.money(d.remaining,d.currency,tr('en','zh-Hans')))+'</p>'+dateInput();
  else if(modal.type==='refund')content=input(tr('Refund amount','退款金额')+' ('+esc(d.currency)+')','amount',d.amount,'inputmode="decimal" required')+dateInput();
  else content='<p>'+esc(d.explanation)+'</p>';
  dialog.innerHTML='<form class="expense-form"><div class="expense-heading expense-form-heading"><h2 id="expense-dialog-heading">'+esc(modal.heading)+'</h2>'+button('close','×','aria-label="'+tr('Cancel','取消')+'" title="'+tr('Cancel','取消')+'"')+'</div><div class="expense-form-body">'+content+'</div><div class="expense-form-footer">'+syncMarkup(true)+'<p class="expense-error" role="alert">'+(modal.resetRequired?esc(text(errors.reset)):modal.reviewRequired?esc(text(errors.refreshed)):'')+'</p><div class="expense-actions"><button type="submit">'+tr('Save','保存')+'</button>'+button('close',tr('Cancel','取消'))+button('reload','<svg class="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6m2-12v6h-6"/></svg>','class="expense-form-refresh" aria-label="'+tr('Reload ledger','重新加载账本')+'" title="'+tr('Reload ledger','重新加载账本')+'"')+'</div></div></form>';
  dialog.addEventListener('click',onDialogClick);dialog.addEventListener('input',onInput);dialog.addEventListener('change',onChange);dialog.addEventListener('submit',submit);
  preview();if(busy)lockSaveFields(true);if(modal.type==='expense'&&modal.draft.currency!=='SGD'&&!modal.draft.fxRate)loadCardRate();
 }
 function expensePeople(){const included=modal?.draft?.included||[],payer=modal?.draft?.payer;return state.expenses.some(e=>e.id===modal?.draft?.id)?state.people.filter(p=>currentPeople().some(x=>x.id===p.id)||included.includes(p.id)||p.id===payer||Object.hasOwn(modal.draft.payers,p.id)):currentPeople();}
 function participantGroupButtons(){return state.accounts.filter(a=>expensePeople().filter(p=>p.accountId===a.id).length>1).map(a=>button('select-group',esc(text(a.name)),'data-id="'+esc(a.id)+'" aria-label="'+esc(tr('Toggle family: ','切换家庭选择：')+text(a.name))+'"')).join('');}
 function participantChoices(){
  const choice=p=>'<label class="expense-check"><input name="included" type="checkbox" value="'+esc(p.id)+'"'+(modal.draft.included.includes(p.id)?' checked':'')+'>'+selectionIdentity(p.id)+'</label>';
  return state.accounts.map(a=>{const members=expensePeople().filter(p=>p.accountId===a.id);if(members.length<2)return members.map(choice).join('');return '<div class="expense-participant-group">'+members.map(choice).join('')+'</div>';}).join('');
 }
 function payerTotal(){try{return Math.max(0,api.minor(modal.draft.total,modal.draft.currency));}catch{return 0;}}
 function balancePayers(changed){
  const d=modal.draft;if(!d.multiple)return;
  if(!d.payerIds)d.payerIds=Object.keys(d.payers).length?Object.keys(d.payers):[d.payer,...expensePeople().filter(p=>p.id!==d.payer).slice(0,1).map(p=>p.id)].filter(Boolean);
  const ids=d.payerIds,total=payerTotal();if(!ids.length){d.payers={};return;}
  const weights=ids.map(id=>{try{return Math.max(0,api.minor(d.payers[id]||'0',d.currency));}catch{return 0;}});
  let amounts;
  if(changed&&ids.includes(changed)){
   const index=ids.indexOf(changed),value=ids.length===1?total:Math.min(total,weights[index]),others=portions(total-value,weights.filter((_,i)=>i!==index));let next=0;
   amounts=ids.map((_,i)=>i===index?value:others[next++]);
  }else amounts=portions(total,weights);
  d.payers=Object.fromEntries(ids.map((id,i)=>[id,api.decimal(amounts[i],d.currency)]));
 }
 function payerFields(){
  const d=modal.draft;if(!d.multiple)return '';balancePayers();
  return '<fieldset data-payer-picker><legend>'+tr('Who paid?','谁付款了？')+'</legend><div class="expense-participant-grid">'+expensePeople().map(p=>'<label class="expense-check"><input type="checkbox" name="paying" value="'+esc(p.id)+'"'+(d.payerIds.includes(p.id)?' checked':'')+'>'+selectionIdentity(p.id)+'</label>').join('')+'</div></fieldset><p class="expense-muted">'+tr('Enter an amount or %, or move a slider. Other payments adjust to cover the bill exactly.','输入金额或百分比，或拖动滑块。其他付款金额会自动调整，合计始终等于账单总额。')+'</p><div class="expense-payer-controls">'+d.payerIds.map(id=>'<div class="expense-split-control"><label><span>'+esc(personLabel(id))+'</span><input type="range" name="paid_'+esc(id)+'" min="0" max="'+payerTotal()+'" step="1" value="'+api.minor(d.payers[id],d.currency)+'"'+(d.payerIds.length===1?' disabled':'')+'></label><output data-payer-output="'+esc(id)+'"></output><div class="expense-payer-inputs"><label>'+esc(d.currency)+'<input type="number" name="contributionAmount_'+esc(id)+'" data-payer-entry="amount" data-person="'+esc(id)+'" aria-label="'+esc(tr('Amount paid by ','付款金额：')+personLabel(id)+' ('+d.currency+')')+'" inputmode="decimal" min="0" step="'+String(10**-api.digits(d.currency))+'" required></label><label>%<input type="number" name="contributionPercent_'+esc(id)+'" data-payer-entry="percent" data-person="'+esc(id)+'" aria-label="'+esc(tr('Percentage paid by ','付款百分比：')+personLabel(id))+'" inputmode="decimal" min="0" max="100" step="0.01" required></label></div></div>').join('')+'</div><p data-payer-total role="status" aria-live="polite"></p>';
 }
 function updatePayerControls(editing){
  const d=modal.draft;if(!d.multiple)return;balancePayers();const total=payerTotal();
  for(const node of dialog.querySelectorAll('[name^="paid_"]')){node.max=total;node.value=api.minor(d.payers[node.name.slice(5)]||'0',d.currency);}
  for(const node of dialog.querySelectorAll('[data-payer-output]')){const amount=api.minor(d.payers[node.dataset.payerOutput]||'0',d.currency);node.textContent=api.money(amount,d.currency,tr('en','zh-Hans'))+' · '+(total?amount/total*100:0).toFixed(2)+'%';dialog.querySelector('[name="paid_'+node.dataset.payerOutput+'"]').setAttribute('aria-valuetext',node.textContent);}
  for(const node of dialog.querySelectorAll('[data-payer-entry]')){
   const amount=api.minor(d.payers[node.dataset.person]||'0',d.currency);node.disabled=d.payerIds.length===1||!total;
   if(node.dataset.payerEntry==='amount')node.max=api.decimal(total,d.currency);
   if(node!==editing&&!node.validity.customError)node.value=node.dataset.payerEntry==='amount'?api.decimal(amount,d.currency):(total?amount/total*100:0).toFixed(2);
  }
  const host=dialog.querySelector('[data-payer-total]');if(host)host.textContent=!d.payerIds.length?tr('Select at least one payer.','请至少选择一位付款人。'):!total?tr('Enter the bill amount first.','请先输入账单金额。'):tr('Paid: ','已付：')+api.money(total,d.currency,tr('en','zh-Hans'))+tr(' · 100% covered',' · 已付清100%');
  if(!d.payerIds.length||!total||[...dialog.querySelectorAll('[data-payer-entry]')].some(n=>!n.disabled&&!n.validity.valid))dialog.querySelector('[type="submit"]').disabled=true;
 }
 function payerEntry(event){
  const node=event.target;if(modal.type!=='expense'||!node.dataset.payerEntry)return false;
  capture();const d=modal.draft,total=payerTotal();let amount;
  try{
   if(!d.payerIds.includes(node.dataset.person)||!total)throw Error();
   if(node.dataset.payerEntry==='amount')amount=api.minor(node.value,d.currency);
   else{if(!/^\d+(?:\.\d{1,2})?$/.test(node.value)||Number(node.value)>100)throw Error();const bps=Math.round(Number(node.value)*100);amount=Number((BigInt(total)*BigInt(bps)+5000n)/10000n);}
   if(amount<0||amount>total)throw Error();node.setCustomValidity('');
  }catch{node.setCustomValidity(tr('Enter an amount within the bill total, or a percentage from 0 to 100.','请输入账单总额范围内的金额，或0至100的百分比。'));dialog.querySelector('[type="submit"]').disabled=true;return true;}
  d.payers[node.dataset.person]=api.decimal(amount,d.currency);balancePayers(node.dataset.person);preview(event.type==='input'?node:undefined);return true;
 }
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
  const d=modal.draft;if(d.mode==='equal')return '';
  const units=splitUnits();if(d.mode==='percent')balancePercent();
  if(d.mode==='exact')return units.map(id=>input(esc(d.basis==='person'?personLabel(id):accountLabel(id)),'split_'+id,d.values[id]??'','inputmode="decimal" required')).join('');
  return '<p class="expense-muted">'+(d.mode==='percent'?tr('Move a slider; the others adjust to keep the total at 100%.','拖动滑块，其他比例会自动调整，合计始终为100%。'):tr('Use + or − to adjust shares. Percentages are calculated automatically.','用＋或－调整份数，百分比会自动计算。'))+'</p>'+units.map(id=>{
   if(d.values[id]===undefined)d.values[id]='1';const name=esc(d.basis==='person'?personLabel(id):accountLabel(id));
   return '<div class="expense-split-control">'+(d.mode==='percent'?'<label><span>'+name+'</span><input type="range" name="split_'+esc(id)+'" min="0" max="100" step="0.01" value="'+esc(d.values[id])+'"'+(units.length===1?' disabled':'')+'></label>':'<span>'+name+'</span><div class="expense-share-stepper">'+button('share-down','−','data-id="'+esc(id)+'" aria-label="'+esc(tr('Decrease shares for ','减少份数：')+(d.basis==='person'?personLabel(id):accountLabel(id)))+'"')+'<input type="hidden" name="split_'+esc(id)+'" value="'+esc(d.values[id])+'"><output data-share-count="'+esc(id)+'"></output>'+button('share-up','+','data-id="'+esc(id)+'" aria-label="'+esc(tr('Increase shares for ','增加份数：')+(d.basis==='person'?personLabel(id):accountLabel(id)))+'"')+'</div>')+'<output data-split-output="'+esc(id)+'"></output></div>';
  }).join('')+'<p data-split-total role="status" aria-live="polite"></p>';
 }
 function updateSplitControls(){
  const d=modal.draft;if(!['percent','shares'].includes(d.mode)){dialog.querySelector('[type="submit"]').disabled=busy||familyShared&&loading;return;}
  const units=splitUnits(),weights=units.map(id=>Math.round(Number(d.values[id]||0)*100)),total=weights.reduce((a,b)=>a+b,0),values=total?portions(10000,weights):units.map(()=>0);
  for(const node of dialog.querySelectorAll('[name^="split_"]'))node.value=d.values[node.name.slice(6)];
  for(const node of dialog.querySelectorAll('[data-split-output]')){const i=units.indexOf(node.dataset.splitOutput);node.textContent=(d.mode==='percent'?Number(d.values[units[i]]):values[i]/100).toFixed(2)+'%';}
  for(const node of dialog.querySelectorAll('[data-share-count]'))node.textContent=d.values[node.dataset.shareCount];
  for(const node of dialog.querySelectorAll('[data-expense-action="share-down"]'))node.disabled=busy||Number(d.values[node.dataset.id])<=0;
  const host=dialog.querySelector('[data-split-total]');if(host)host.textContent=!units.length?tr('Select at least one participant.','请至少选择一位参与者。'):!total?tr('Add at least one share to continue.','请至少添加一份以继续。'):tr('Total: 100.00%','合计：100.00%');
  dialog.querySelector('[type="submit"]').disabled=busy||familyShared&&loading||!units.length||!total;
 }
 function capture(){
  if(!modal||!dialog||dialog.querySelector('[data-expense-save-locked]'))return;const data=new FormData(dialog.querySelector('form')),d=modal.draft;
  if(modal.type==='expense'){
   for(const field of ['description','total','currency','date','payer','mode','basis','note','fxRate','fxFee'])d[field]=String(data.get(field)||'');d.currency=d.currency.toUpperCase();d.included=data.getAll('included');d.multiple=data.has('multiple');
   for(const [key,value]of data){if(key.startsWith('split_'))d.values[key.slice(6)]=value;if(key.startsWith('paid_'))d.payers[key.slice(5)]=api.decimal(Number(value),d.currency);}
   if(dialog.querySelector('[data-payer-picker]'))d.payerIds=data.getAll('paying');
  }else if(modal.type==='group'){d.name=data.get('name');d.members=data.getAll('members');d.contactId=data.get('contactId');}
  else for(const [key,value]of data)d[key]=value;
 }
 function fxFields(){
  const d=modal.draft;if(d.currency==='SGD')return '';
  return '<div class="expense-fx"><div class="expense-section-heading"><strong>'+tr('SGD equivalent','折合新币')+'</strong><output data-fx-total>—</output></div><div class="expense-network-options" role="group" aria-label="'+tr('Card network','卡组织')+'">'+['mastercard','visa'].map(provider=>button('network',networkName(provider),'data-network="'+provider+'" aria-pressed="'+(d.fxNetwork===provider)+'"')).join('')+'</div><div class="expense-field-pair">'+input(tr('1 '+d.currency+' in SGD','1 '+d.currency+' 折合新币'),'fxRate',d.fxRate||'','type="number" min="0.00000001" step="0.00000001" inputmode="decimal" required')+input(tr('Processing fee %','手续费 %'),'fxFee',d.fxFee??'3.25','type="number" min="0" max="100" step="0.01" inputmode="decimal" required')+'</div><p class="expense-muted" data-fx-status></p><details class="expense-fx-sources"><summary>'+tr('Card rates & sources','卡组织汇率与来源')+'</summary><p class="expense-muted">'+tr('Use the selected card network before fees. ECB is the last fallback. Override with the rate actually charged.','优先使用所选卡组织的未含手续费汇率，欧洲央行仅作最后备用，可改为实际扣款汇率。')+'</p><div class="expense-actions"><a href="https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html" target="_blank" rel="noopener">Mastercard ↗</a><a href="https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html" target="_blank" rel="noopener">Visa ↗</a>'+button('card-rate',tr('Use selected card rate','使用所选卡组织汇率'))+button('import-rate',tr('Import captured rate','导入已捕获汇率'))+button('reference-rate',tr('Use ECB fallback','使用欧洲央行备用汇率'))+'</div></details></div>';
 }
 function fxPayload(){
  const d=modal.draft,rate=String(d.fxRate||'').trim().replace(/^\./,'0.'),fee=String(d.fxFee||'').trim().replace(/^\./,'0.');if(!/^\d+(?:\.\d{1,8})?$/.test(rate)||!/^\d+(?:\.\d{1,2})?$/.test(fee))throw new Error('fx');
  let rate1e8;try{rate1e8=globalThis.EmilieExpenseRates.rateFromDecimal(rate);}catch{throw new Error('fx');}const fx={rate1e8,feeBps:Math.round(Number(fee)*100),source:d.fxSource||'manual',date:d.fxDate||d.date,...(d.fxQuotes?{quotes:d.fxQuotes}:{}),...(d.fxReference?{reference:d.fxReference}:{}),...(d.fxSource==='reference'&&d.fxPendingCard?{pendingCard:d.fxPendingCard}:{})};api.fxSnapshot(fx,d.currency);return fx;
 }
 function updateFX(){
  const d=modal.draft;if(d.currency==='SGD')return;
  const total=dialog.querySelector('[data-fx-total]'),status=dialog.querySelector('[data-fx-status]');if(!total||!status)return;
  try{total.textContent=api.money(api.convertedTotal(api.minor(d.total,d.currency),d.currency,fxPayload()),'SGD',tr('en','zh-Hans'));}catch{total.textContent='—';}
  status.textContent=d.fxSource==='reference'?(d.fxPendingCard?networkName(d.fxPendingCard)+tr(' pending · Estimated ECB · ','待获取 · 欧洲央行估算汇率 · '):d.fxReferenceChosen?tr('ECB fallback · ','欧洲央行备用汇率 · '):networkName(d.fxNetwork)+tr(' unavailable · ECB fallback · ','暂缺 · 欧洲央行备用汇率 · '))+(d.fxDate||d.date)+tr(' · card rate may differ',' · 实际卡汇率可能不同'):d.fxSource==='card-network'?(d.fxQuotes?.[0]?rateLabel(d.fxQuotes[0]):networkName(d.fxNetwork))+tr(' rate · ','汇率 · ')+(d.fxDate||d.date):d.fxSource==='card-average'?tr('Mastercard + Visa average · ','万事达卡与Visa平均汇率 · ')+(d.fxDate||d.date):d.fxRate?tr('Your rate · fees included in SGD total. Warning: this rate is fixed and will not refresh automatically.','自定汇率 · 新币总额已含手续费。注意：此汇率固定保存，不会自动更新。'):d.fxLookupDone?tr('Rate unavailable · enter your own rate','汇率暂缺 · 请输入自定汇率'):tr('Looking up ','正在查询 ')+networkName(d.fxNetwork)+tr(' rate · you can enter your own','汇率 · 可输入自定汇率');
 }
 function readImportedRates(){
  try{const stored=JSON.parse(localStorage.getItem(rateKey)||'[]');if(!Array.isArray(stored)||stored.length>64)throw Error('rate_import');return [...importedRates,...stored].sort((a,b)=>Date.parse(b.quotedAt)-Date.parse(a.quotedAt)).filter((q,i,all)=>all.findIndex(x=>x.provider===q.provider&&x.from===q.from&&x.date===q.date)===i).map(q=>globalThis.EmilieExpenseRates.validateQuote(q));}catch{return importedRates;}
 }
 function pickCardRate(){
  const current=modal,d=current.draft,lookup=d.currency+'|'+d.date+'|'+d.fxNetwork,request=rateRequest,input=document.createElement('input');input.type='file';input.accept='.json,application/json';
  input.addEventListener('change',async()=>{
   try{
    const file=input.files[0];if(!file)return;if(file.size>16000)throw Error('rate_import');
    const quote=globalThis.EmilieExpenseRates.validateQuote(JSON.parse(await file.text()));
    if(modal!==current||request!==rateRequest||d.currency+'|'+d.date+'|'+d.fxNetwork!==lookup)return;
    const selected=globalThis.EmilieExpenseRates.card(d.currency,d.date,d.fxNetwork,[quote]);if(selected.status!=='available')throw Error('rate_import');
    const previous=readImportedRates().find(q=>q.provider===quote.provider&&q.from===quote.from&&q.date===quote.date);if(previous&&Date.parse(previous.quotedAt)>Date.parse(quote.quotedAt))throw Error('rate_older');
    if(options.adapter?.importRates){try{await options.adapter.importRates([quote]);}catch(error){if(modal===current&&request===rateRequest)dialog.querySelector('.expense-error').textContent=message(error);return;}if(modal!==current||request!==rateRequest||d.currency+'|'+d.date+'|'+d.fxNetwork!==lookup)return;}
    importedRates=[quote,...readImportedRates().filter(q=>!(q.provider===quote.provider&&q.from===quote.from&&q.date===quote.date))].slice(0,64);
    try{localStorage.setItem(rateKey,JSON.stringify(importedRates));}catch{}
    await resolveQuote(quote);if(modal!==current||request!==rateRequest||d.currency+'|'+d.date+'|'+d.fxNetwork!==lookup)return;
    rateRequest++;d.fxRate=String(selected.rate1e8/1e8);d.fxPendingCard=undefined;d.fxSource='card-network';d.fxDate=selected.date;d.fxQuotes=selected.quotes;d.fxReference=undefined;d.fxLookupDone=true;
    dialog.querySelector('[name="fxRate"]').value=d.fxRate;dialog.querySelector('.expense-error').textContent='';preview();
   }catch(error){if(modal===current&&request===rateRequest)dialog.querySelector('.expense-error').textContent=message(Error(['rate_older','stale','save_unknown','access','busy','conflict','rate_pending','fx'].includes(error.message)?error.message:'rate_import'));}
  });input.click();
 }
 async function loadCardRate(force=false,referenceOnly=false){
  if(!modal||modal.type!=='expense'||modal.draft.currency==='SGD')return;
  const current=modal,d=modal.draft,lookup=d.currency+'|'+d.date+'|'+d.fxNetwork,id=++rateRequest,loader=loadStoredRate;
  const stillCurrent=()=>modal===current&&id===rateRequest&&modal.draft.currency+'|'+modal.draft.date+'|'+modal.draft.fxNetwork===lookup;
  try{
   let verified;d.fxLookupDone=false;d.fxReferenceChosen=referenceOnly;if(!referenceOnly)verified=globalThis.EmilieExpenseRates.card(d.currency,d.date,d.fxNetwork,readImportedRates().filter(q=>q.from===d.currency&&q.date===d.date));if(loader&&!referenceOnly&&verified?.status!=='available'){let reply;try{reply=await loader(d.currency,d.date,d.fxNetwork,force);}catch{}if(!stillCurrent())return;verified=globalThis.EmilieExpenseRates.card(d.currency,d.date,d.fxNetwork,reply?.quotes||[]);}
   if(verified?.status!=='available'&&(!force||referenceOnly)){
    const result=await (options.referenceRates||globalThis.EmilieExpenseRates.fetchReference)(d.currency,d.date);if(!stillCurrent())return;
    if(result?.status==='available'&&result.source==='reference'){
     const ref=result.reference;verified=globalThis.EmilieExpenseRates.reference(d.currency,d.date,[{base:ref?.from,quote:ref?.to,date:ref?.date,rate:ref?.rate1e8/1e8}]);
    }
   }
   if(verified?.status==='available'&&(force||!d.fxRate)){
    if(verified.source==='card-network'){await resolveQuote(verified.quotes[0]);if(!stillCurrent())return;}
    d.fxPendingCard=verified.source==='reference'?d.fxNetwork:undefined;d.fxRate=String(verified.rate1e8/1e8);d.fxSource=verified.source==='reference'?'reference':'card-network';d.fxDate=verified.date;d.fxQuotes=verified.quotes;d.fxReference=verified.reference;
    dialog.querySelector('[name="fxRate"]').value=d.fxRate;
   }
  }catch{}if(modal===current&&stillCurrent()){d.fxLookupDone=true;updateFX();preview();}
 }
 function expensePayload(){
  const d=modal.draft;if(!entryCurrencies().includes(d.currency)&&!state.expenses.some(e=>e.id===d.id&&e.currency===d.currency))throw new Error('currency');const total=api.minor(d.total,d.currency),entries=d.included.map(personId=>{const unit=d.basis==='person'?personId:state.people.find(p=>p.id===personId).accountId,raw=d.values[unit];let value=1;if(d.mode==='exact')value=api.minor(raw||'0',d.currency);if(d.mode==='percent'||d.mode==='shares'){if(!/^\d+(?:\.\d{1,2})?$/.test(raw||''))throw new Error(d.mode==='percent'?'percent':'shares');value=Number(raw)*100;value=Math.round(value);}return {personId,value};});
  const payers=d.multiple?state.people.filter(p=>d.payers[p.id]&&api.minor(d.payers[p.id],d.currency)>0).map(p=>({personId:p.id,amount:api.minor(d.payers[p.id],d.currency)})):[{personId:d.payer,amount:total}];
  return {id:d.id,description:d.description.trim(),note:d.note,currency:d.currency,total,date:d.date,payers,split:{mode:d.mode,basis:d.basis,entries},...(d.currency!=='SGD'?{fx:fxPayload()}:{} )};
 }
 function preview(editing){
  if(!dialog)return;
  if(modal.type==='expense'){updateSplitControls();updatePayerControls(editing);updateFX();}
  if(modal.type==='expense'){const host=dialog.querySelector('[data-expense-preview]');try{const p=expensePayload(),a=api.allocate(state,p.total,p.split);host.innerHTML='<dl class="expense-breakdown">'+a.map(x=>'<div><dt>'+selectionIdentity(x.personId)+'</dt><dd>'+esc(api.money(x.amount,p.currency,tr('en','zh-Hans')))+'</dd></div>').join('')+'</dl>';}catch(error){host.textContent=modal.draft.total.trim()?message(error):'';}}
  if(modal.type==='group'){const host=dialog.querySelector('[data-group-preview]');try{const d=modal.draft,group={id:d.id,name:[d.name,d.name],members:d.members,contactId:d.contactId},next=api.apply(localFirst?modal.base:state,{id:modal.requestId,revision:modal.revision,...epoch(modal),type:'group',payload:group});host.textContent=tr('Combined balance: ','合并余额：')+netLabel(api.balances(next,currency).accounts[d.id].net);}catch(error){host.textContent=message(error);}}
 }
 function onInput(event){if(payerEntry(event))return;capture();if(modal.type==='expense'&&event.target.name?.startsWith('paid_'))balancePayers(event.target.name.slice(5));if(modal.type==='expense'&&event.target.name==='fxRate'){modal.draft.fxDate=modal.draft.date;modal.draft.fxSource='manual';modal.draft.fxPendingCard=undefined;modal.draft.fxQuotes=undefined;modal.draft.fxReference=undefined;rateRequest++;}if(modal.type==='expense'&&modal.draft.mode==='percent'&&event.target.name?.startsWith('split_'))balancePercent(event.target.name.slice(6));preview();}
 function onChange(event){if(payerEntry(event))return;if(event.target.type==='range'){onInput(event);return;}capture();if(modal.type==='expense'&&['currency','date'].includes(event.target.name)){modal.draft.fxRate='';modal.draft.fxDate=modal.draft.date;modal.draft.fxSource='manual';modal.draft.fxPendingCard=undefined;modal.draft.fxQuotes=undefined;modal.draft.fxReference=undefined;modal.draft.fxFee=modal.draft.fxFee||modal.draft.entryDefaults?.fee||'3.25';rateRequest++;const fixed=applyFixedDefault(modal.draft);dialog.querySelector('[data-expense-fx]').innerHTML=fxFields();if(!fixed)loadCardRate();}if(modal.type==='expense'&&['mode','basis'].includes(event.target.name))modal.draft.values={};if(modal.type==='expense'&&['mode','basis','included','multiple','paying','currency'].includes(event.target.name)){dialog.querySelector('[data-split-values]').innerHTML=splitFields();dialog.querySelector('[data-payers]').innerHTML=payerFields();}preview();}
 function onDialogClick(event){const control=event.target.closest('[data-expense-action]');if(!control)return;const action=control.dataset.expenseAction;if(action==='close'){close();return;}if(action==='network'){if(busy||!['mastercard','visa'].includes(control.dataset.network))return;capture();const d=modal.draft;preferredNetwork=d.fxNetwork=control.dataset.network;d.fxRate='';d.fxSource='manual';d.fxPendingCard=undefined;d.fxDate=d.date;d.fxQuotes=undefined;d.fxReference=undefined;d.fxLookupDone=false;rateRequest++;dialog.querySelector('[data-expense-fx]').innerHTML=fxFields();preview();loadCardRate();return;}if(action==='reload'){reloadLedger();return;}if(action==='import-rate'){capture();pickCardRate();return;}if(action==='card-rate'||action==='reference-rate'){capture();loadCardRate(true,action==='reference-rate');return;}if(action==='share-up'||action==='share-down'){if(busy)return;capture();const d=modal.draft,id=control.dataset.id;if(d.mode!=='shares'||!splitUnits().includes(id))return;d.values[id]=String(Math.max(0,Math.round(Number(d.values[id])*100)+(action==='share-up'?50:-50))/100);preview();return;}if(action.startsWith('select-')){capture();const nodes=dialog.querySelectorAll('[name="included"]'),members=action==='select-group'?state.people.filter(p=>p.accountId===control.dataset.id).map(p=>p.id):[];const all=members.every(id=>modal.draft.included.includes(id));for(const input of nodes){if(action==='select-all')input.checked=true;if(action==='select-none')input.checked=false;if(members.includes(input.value))input.checked=!all;}capture();dialog.querySelector('[data-split-values]').innerHTML=splitFields();preview();}}
 function mergeResolvedDraft(){
  if(modal?.type!=='expense')return;const d=modal.draft,saved=state.expenses.find(e=>e.id===d.id);
  if(d.fxSource==='reference'&&d.fxPendingCard&&saved?.fx?.source==='card-network'&&saved.fx.quotes[0].provider===d.fxPendingCard&&saved.currency===d.currency&&saved.date===d.date){d.fxRate=String(saved.fx.rate1e8/1e8);d.fxSource='card-network';d.fxDate=saved.fx.date;d.fxQuotes=saved.fx.quotes;d.fxReference=undefined;d.fxPendingCard=undefined;}
 }
 async function reloadLedger(){
  if(localFirst){if(busy)return;capture();const current=modal;try{await options.adapter.syncNow();if(current&&modal===current&&modal.resetRequired){modal.base=copy(state);modal.revision=state.revision;modal.resetEpoch=state.resetEpoch;modal.resetRequired=false;modal.requestId=uid();modal.reviewRequired=true;renderDialog();}}catch(error){if(!destroyed){notice=message(error);render();}}return;}
  if(busy)return;capture();notice='';const savedRequest=modal?.requestId;if(!await load())return;
  if(modal){const recorded=state.requests.find(r=>r.id===savedRequest);let currentPayload;try{currentPayload=JSON.stringify(mutation());}catch{}if(recorded&&recorded.payload===currentPayload){close();notice=tr('Your previous save is already recorded.','上次保存的记录已存在。');render();return;}modal.revision=state.revision;modal.resetEpoch=state.resetEpoch;modal.resetRequired=false;modal.base=localFirst?copy(state):null;modal.requestId=uid();modal.syncVisible=false;mergeResolvedDraft();renderDialog();dialog.querySelector('.expense-error').textContent=recorded?tr('Your previous save is recorded. Your newer edits are still here; review them before saving again.','上次保存的记录已存在，较新的修改仍保留在此，请检查后再保存。'):tr('Ledger reloaded. Review your entry before saving again.','账本已重新加载，请检查输入后再保存。');}
 }
 async function commit(request,recover=true){
  await ensureShared();
  if(localFirst){
   try{state=api.validate(await options.adapter.save(request,{base:modal?.requestId===request.id?modal.base:state}));if(state.tripId!==options.tripId)throw Error('invalid');localStatus=options.adapter.status;setSync(localStatus.phase||'device');return;}
   catch(error){
    if(error.message==='stale'&&modal?.requestId===request.id){modal.base=copy(state);modal.revision=state.revision;modal.requestId=uid();modal.reviewRequired=true;renderDialog();throw Error('refreshed');}
    throw error;
   }
  }
  if(options.adapter){
   const attempt=modal?.requestId===request.id?modal:null,base=state;
   setSync('saving',attempt);
   try{const value=api.validate(await options.adapter.save(request));if(value.tripId!==options.tripId)throw new Error('invalid');state=value;setSync('saved',attempt);return;}
   catch(error){
    if(familyShared&&recover&&['stale','save_unknown','reset'].includes(error.message)){
     setSync('loading',attempt);
     let fresh;
     try{fresh=api.validate(await options.adapter.load());if(fresh.tripId!==options.tripId||fresh.revision<base.revision)throw new Error('invalid');}
     catch{setSync(failedSync(error),attempt);throw error;}
     if(destroyed)throw error;
     if(fresh.resetEpoch!==base.resetEpoch){state=fresh;if(attempt&&modal===attempt){attempt.resetRequired=true;attempt.reviewRequired=true;renderDialog();}setSync('review',attempt);render();throw Error('reset');}
     const recorded=fresh.requests.find(record=>record.id===request.id);
     if(recorded?.payload===JSON.stringify({type:request.type,payload:request.payload})){state=fresh;setSync('saved',attempt);return;}
     if(recorded){setSync('error',attempt);throw new Error('conflict');}
     // A missing receipt after an uncertain write is not proof that it failed.
     if(error.message==='save_unknown'){setSync('unknown',attempt);throw error;}
     state=fresh;render();
     const independent=request.type==='expense'&&!base.expenses.some(e=>e.id===request.payload.id)&&!fresh.expenses.some(e=>e.id===request.payload.id)&&JSON.stringify(base.people)===JSON.stringify(fresh.people)&&JSON.stringify(base.accounts)===JSON.stringify(fresh.accounts);
     if(independent){
      const retry={...request,revision:fresh.revision};try{api.apply(fresh,retry);}catch(invalid){setSync('error',attempt);throw invalid;}
      if(attempt&&modal===attempt)attempt.revision=fresh.revision;
      return commit(retry,false);
     }
     // Edits, repayments and grouping changes need an explicit review, never a blind retry.
     if(attempt&&modal===attempt){attempt.revision=fresh.revision;attempt.requestId=uid();attempt.reviewRequired=true;mergeResolvedDraft();}
     setSync('review',attempt);if(attempt&&modal===attempt)renderDialog();throw new Error('refreshed');
    }
    setSync(failedSync(error),attempt);throw error;
   }
  }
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
 function lockSaveFields(locked){
  if(!dialog)return;
  for(const node of dialog.querySelectorAll('button,input,select,textarea')){
   if(locked&&!node.disabled){node.dataset.expenseSaveLocked='';node.disabled=true;}
   else if(!locked&&node.hasAttribute('data-expense-save-locked')){node.disabled=false;delete node.dataset.expenseSaveLocked;}
  }
 }
 async function submit(event){
  event.preventDefault();if(busy||familyShared&&loading)return;if(modal.type==='expense'&&[...dialog.querySelectorAll('[data-payer-entry]')].some(n=>!n.disabled&&!n.checkValidity()))return;capture();const d=modal.draft;
  try{
   if(modal.resetRequired)throw Error('reset');
   const {type,payload}=mutation(),request={id:modal.requestId,revision:modal.revision,...epoch(modal),type,payload};api.apply(localFirst?modal.base:state,request);busy=true;lockSaveFields(true);
   await commit(request);if(type==='expense')currency=payload.fx?'SGD':d.currency;busy=false;close();notice=localFirst?'':tr('Saved.','已保存。');render();
  }catch(error){busy=false;if(dialog){lockSaveFields(false);dialog.querySelector('.expense-error').textContent=message(error);if(modal.type==='expense'){preview();}}}
 }
 function applyFixedDefault(d){
  const prefs=d.entryDefaults;if(!prefs||prefs.rateMode!=='fixed'||d.currency==='SGD')return false;
  const rate=prefs.fixedRates[d.currency];if(!rate){notice=tr('No fixed rate for ','未设置固定汇率：')+d.currency+tr(' · using automatic lookup.',' · 使用自动查询。');render();return false;}
  d.fxRate=rate;d.fxSource='manual';d.fxDate=d.date;d.fxPendingCard=undefined;d.fxQuotes=undefined;d.fxReference=undefined;d.fxLookupDone=true;return true;
 }
 function newExpense(existing){
  const prefs=defaultsContext().saved;
  const d=existing?{id:existing.id,description:existing.description,note:existing.note,currency:existing.currency,total:api.decimal(existing.total,existing.currency),date:existing.date,payer:existing.payers[0].personId,multiple:existing.payers.length>1,payers:Object.fromEntries(existing.payers.map(p=>[p.personId,api.decimal(p.amount,existing.currency)])),included:existing.allocations.map(a=>a.personId),mode:'exact',basis:'person',values:Object.fromEntries(existing.allocations.map(a=>[a.personId,api.decimal(a.amount,existing.currency)]))}:{id:uid(),description:'',note:'',currency:prefs.currency,total:'',date:today(),payer:(currentPeople().some(p=>p.id===prefs.payer)?prefs.payer:currentPeople().some(p=>p.id===options.profile?.())?options.profile():currentPeople()[0]?.id),multiple:false,payers:{},included:currentPeople().map(p=>p.id),mode:'equal',basis:prefs.basis,values:{},entryDefaults:copy(prefs)};
  if(existing){const reusable=existing.split.basis==='person'||existing.split.entries.every(e=>e.accountId===state.people.find(p=>p.id===e.personId)?.accountId);if(reusable){d.mode=existing.split.mode;d.basis=existing.split.basis;d.values={};for(const e of existing.split.entries){const unit=d.basis==='person'?e.personId:e.accountId;d.values[unit]=d.mode==='exact'?api.decimal(e.value,existing.currency):d.mode==='equal'?'1':String(e.value/100);}}}
  d.fxNetwork=existing?.fx?.source==='card-network'?existing.fx.quotes[0].provider:existing?.fx?.pendingCard||prefs.network;d.fxPendingCard=existing?.fx?.pendingCard;
  d.fxRate=existing?.fx?String(existing.fx.rate1e8/1e8):'';d.fxFee=existing?.fx?String(existing.fx.feeBps/100):prefs.fee;d.fxSource=existing?.fx?.source||'manual';d.fxDate=existing?.fx?.date||d.date;d.fxQuotes=existing?.fx?.quotes;d.fxReference=existing?.fx?.reference;
  if(!existing)applyFixedDefault(d);
  open('expense',d,existing?tr('Edit expense','编辑支出'):tr('Add expense','添加支出'));
 }
 async function backupImport(file){
  if(!file||file.size>3000000)throw new Error('limit');const parsed=api.validate(JSON.parse(await file.text()));if(parsed.tripId!==options.tripId||state.revision!==0||state.expenses.length||state.payments.length)throw new Error('conflict');
  const perform=()=>{const fresh=localLoad();if(fresh.revision!==0)throw new Error('stale');localStorage.setItem(key,JSON.stringify(parsed));state=parsed;sessions.set(key,state);storageRaw=JSON.stringify(parsed);};if(globalThis.navigator?.locks)await navigator.locks.request(key,perform);else perform();notice=tr('Backup imported.','已导入备份。');render();
 }
 async function onClick(event){
  const control=event.target.closest('[data-expense-action]');if(!control)return;const action=control.dataset.expenseAction,id=control.dataset.id;
  if(action.startsWith('settings-')&&root.querySelector('[data-expense-settings]')?.dataset.preferenceKey!==defaultsKey()){event.preventDefault();render();return;}
  if(action==='reload'){await reloadLedger();return;}
  if(localFirst&&['sync-keep','sync-discard'].includes(action)){
   try{const next=await options.adapter.resolve(id,action==='sync-keep'?'retry':'discard');if(next)state=api.validate(next);render();}catch(error){notice=message(error);render();}return;
  }
  if(busy||familyShared&&loading&&mutations.includes(action))return;
  if(!state||!allowed(action))return;
  if(action==='import-device'){await importDevice();return;}
  if(action==='settings-save'||action==='settings-reset'){event.preventDefault();saveDefaults(action==='settings-reset');return;}
  if(action==='settings-reload'){captureSettings();const context=defaultsContext();if(context.sharedPreferences){await loadPreferences(context,{recreate:context.rebindPreferences||context.preference?.phase==='blocked',review:true});}else{defaultContexts.delete(defaultsKey());render(false);}return;}
  if(action==='settings-use-shared'){await useSharedPreferences(defaultsContext());return;}
  if(action==='refresh-estimates'){await refreshEstimates();return;}
  if(action==='tab'){captureSettings();if(control.dataset.tab==='settings'&&tab!=='settings'){const context=defaultsContext();if(context.sharedPreferences)loadPreferences(context);else if(context.conflict)defaultContexts.delete(defaultsKey());}tab=control.dataset.tab;render(false);}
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
 function onCurrency(event){if(event.target.closest('[data-expense-settings]')){captureSettings();if(event.target.name==='rateMode')render(false);return;}if(event.target.matches('[data-expense-currency]')){currency=event.target.value;render();}}
 function onStorage(event){const active=defaultContexts.get(defaultsKey());if(active?.sharedPreferences&&(event.key===active.id||event.key===active.preferenceClient?.metadataKey)){captureSettings();active.preferenceError='preferences_storage_conflict';active.editConflict=true;active.rebindPreferences=true;paintPreferences(active);return;}if(event.key===defaultsKey()){const context=defaultContexts.get(event.key);if(context&&event.newValue!==context.raw){captureSettings();if(JSON.stringify(context.draft)===JSON.stringify(context.saved)){defaultContexts.delete(event.key);if(tab==='settings')render(false);}else{context.conflict=true;context.error=tr('Defaults changed in another tab. Reload defaults before saving.','另一标签页已更改设置，请重新加载设置后再保存。');if(tab==='settings')render(false);}}return;}if(!options.adapter&&event.key===key&&event.newValue!==storageRaw){notice=tr('This ledger changed in another tab. Reload before saving.','另一标签页已更改账本，请重新加载后再保存。');render();}}
 function onSettingsInput(event){if(event.target.closest('[data-expense-settings]'))captureSettings();}
 function onSettingsSubmit(event){if(!event.target.matches('[data-expense-settings]'))return;event.preventDefault();saveDefaults();}
 root.addEventListener('submit',onSettingsSubmit);root.addEventListener('click',onClick);root.addEventListener('change',onCurrency);root.addEventListener('input',onSettingsInput);globalThis.addEventListener?.('storage',onStorage);
 if(localFirst)unsubscribeLocal=options.adapter.subscribe(localChanged);
 load();
 return {refreshShared(){if(destroyed||busy||loading||modal)return Promise.resolve(false);return localFirst?options.adapter.syncNow():load();},refresh(){capture();render();if(modal){modal.heading=text(({expense:['Edit expense','编辑支出'],person:['Add person','添加成员'],group:['Group people','设置分组'],payment:['Record payment','记录还款'],refund:['Add refund','添加退款'],partial_void:['Void part of expense','部分作废支出'],void:['Void entry','作废记录'],reverse:['Reverse payment','撤销还款']})[modal.type]);renderDialog();}},destroy(){destroyed=true;busy=false;unsubscribeLocal?.();for(const context of defaultContexts.values())context.unsubscribePreferences?.();close();root.removeEventListener('submit',onSettingsSubmit);root.removeEventListener('click',onClick);root.removeEventListener('change',onCurrency);root.removeEventListener('input',onSettingsInput);globalThis.removeEventListener?.('storage',onStorage);}};
}
createExpenseUI.sharedAdapter=expenseSharedAdapter;
if(typeof module!=='undefined'&&module.exports)module.exports=createExpenseUI;
else globalThis.createExpenseUI=createExpenseUI;
