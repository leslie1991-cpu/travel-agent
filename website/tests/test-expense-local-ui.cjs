// Synthetic DOM/controller journeys. No real trip records, Google writes,
// browser geometry, or production save is certified by these checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dependencyPaths = [path.resolve(__dirname, '../itinerary-editor')];
const {JSDOM, VirtualConsole} = require(require.resolve('jsdom', {paths: dependencyPaths}));
const {IDBFactory} = require(require.resolve('fake-indexeddb', {paths: dependencyPaths}));
const api = require('../src/shared-expenses.js')();
const sourceFiles = ['expense-rates.js', 'shared-expenses.js', 'shared-expenses-sync.js', 'shared-expenses-local.js', 'shared-expenses-ui.js'];
const source = sourceFiles.map(file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8'));
const people = ['alex', 'blair', 'casey'].map(id => ({id, name: [id, id + '中']}));
const tripId = 'synthetic-local-ui';
const endpoint = 'https://script.google.com/macros/s/synthetic-local-ui/exec';
const copy = value => JSON.parse(JSON.stringify(value));
const turn = () => new Promise(resolve => setImmediate(resolve));
async function settle() { for (let i = 0; i < 6; i++) await turn(); }
async function until(predicate, label = 'controller state') {
  const deadline = Date.now() + 4000;
  while (!predicate()) { assert.ok(Date.now() < deadline, 'Timed out waiting for ' + label); await turn(); }
}
function clock() {
  let time = Date.now(), next = 0;
  const timers = new Map();
  return {
    now: () => time,
    setTimeout(fn, ms) { const id = ++next; timers.set(id, {at: time + ms, fn}); return id; },
    clearTimeout(id) { timers.delete(id); },
    async advance(ms) {
      const target = time + ms;
      for (let count = 0; count < 1000; count++) {
        const nextTimer = [...timers].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!nextTimer) { time = target; await settle(); return; }
        timers.delete(nextTimer[0]); time = nextTimer[1].at;
        nextTimer[1].fn(); await settle();
      }
      throw Error('Unexpected timer loop');
    }
  };
}
function backend(initial = api.initial(tripId, people)) {
  let state = copy(initial);
  const server = {
    calls: [], offline: false, busy: null, holdPosts: false, loseReply: false, held: [],
    get state() { return copy(state); },
    reset() { state = {...api.initial(tripId, people), revision: state.revision + 1, resetEpoch: Date.now()}; },
    change(type, payload) { state = api.apply(state, {id: 'external-' + (server.calls.length + state.revision), revision: state.revision, type, payload}); },
    posts() { return server.calls.filter(call => call.options.method === 'POST'); },
    async fetch(url, options) {
      server.calls.push({url, options: {...options}});
      const response = value => ({ok: true, text: async () => JSON.stringify(value)});
      if (server.offline) throw Error('Synthetic offline');
      if (server.busy === options.method) return response({v: 1, ok: false, error: 'busy'});
      if (options.method === 'GET') return response({v: 1, ok: true, state, currency: 'SGD', currencies: ['SGD', 'JPY']});
      const body = JSON.parse(options.body);
      const complete = () => {
        try {
          state = api.apply(state, body.request, body.profile || 'family-link');
          if (server.loseReply) { server.loseReply = false; throw Error('lost-reply'); }
          return response({v: 1, ok: true, state});
        } catch (error) {
          if (error.message === 'lost-reply') throw error;
          return response({v: 1, ok: false, error: error.message});
        }
      };
      if (server.holdPosts) return new Promise((resolve, reject) => server.held.push(() => { try { resolve(complete()); } catch (error) { reject(error); } }));
      return complete();
    }
  };
  return server;
}
async function fixture({server = backend(), indexedDB = new IDBFactory(), timer = clock(), language = 'en', theme = 'light', initialProfile = 'alex', rates, localOptions = {}, factory = false, route = () => endpoint, queueEndpoint = endpoint, ...extra} = {}) {
  const errors = [], virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => { if (error.type === 'unhandled exception') errors.push(error); });
  const dom = new JSDOM('<!doctype html><html><body><article id="root"></article></body></html>', {url: 'https://synthetic.invalid/local-expenses', runScripts: 'outside-only', virtualConsole});
  const w = dom.window, root = w.document.getElementById('root');
  w.structuredClone = structuredClone; w.TextEncoder = TextEncoder;
  Object.defineProperty(w.crypto, 'subtle', {value: require('node:crypto').webcrypto.subtle});
  w.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
  w.HTMLDialogElement.prototype.close = function() { this.open = false; };
  for (const script of source) w.eval(script);
  let profile = initialProfile, controller, adapter, lastNotification, notifyLocal;
  w.document.documentElement.dataset.theme = theme;
  const mount = async () => {
    if (factory) {
      w.indexedDB = indexedDB; w.fetch = server.fetch;
      controller = w.createExpenseUI({root, endpoint: route(), queueEndpoint, resolveSharedEndpoint: route, sourceLabel: () => route() === endpoint ? 'sheet' : 'app', localSyncOptions: {indexedDB, now: timer.now, setTimeout: timer.setTimeout, clearTimeout: timer.clearTimeout, eventTarget: w, ...localOptions}, familyShared: true, tripId, people: copy(people), tripParticipants: true, currency: 'SGD', currencies: ['SGD', 'JPY'], profile: () => profile, rates, referenceRates: async () => ({status: 'unavailable'}), local: (en, zh) => language === 'en' ? en : zh, ...extra});
      adapter = w.createExpenseUI.sharedAdapters.get(tripId + '|' + queueEndpoint);
    } else {
    const remote = w.createExpenseSync({api: w.EmilieExpenses, endpoint, tripId, profile: () => profile, fetchImpl: server.fetch});
    adapter = w.createExpenseLocalSync({remote, api: w.EmilieExpenses, endpoint, tripId, profile: () => profile, indexedDB, now: timer.now, setTimeout: timer.setTimeout, clearTimeout: timer.clearTimeout, eventTarget: w, ...localOptions});
    const subscribe=adapter.subscribe.bind(adapter);adapter.subscribe=listener=>subscribe(event=>{lastNotification=event;notifyLocal=listener;listener(event);});
    controller = w.createExpenseUI({root, adapter, familyShared: true, tripId, people: copy(people), tripParticipants: true, currency: 'SGD', currencies: ['SGD', 'JPY'], profile: () => profile, rates, referenceRates: async () => ({status: 'unavailable'}), local: (en, zh) => language === 'en' ? en : zh, ...extra});
    }
    await until(() => root.querySelector('[data-expense-action="new"]'), 'initial local ledger');
    await settle();
  };
  await mount();
  const f = {
    w, dom, root, server, timer, indexedDB, errors,
    get adapter() { return adapter; },
    dialog: () => w.document.querySelector('dialog'),
    status: () => root.querySelector('[data-expense-sync]'),
    controllerRefresh() { return controller.refreshShared(); },
    repeatLocalNotification() { notifyLocal(copy(lastNotification)); },
    setProfile(value) { profile = value; },
    async click(action, selector = '', scope = root) {
      const node = scope.querySelector('[data-expense-action="' + action + '"]' + selector);
      assert.ok(node, 'Missing action ' + action + selector); assert.equal(node.disabled, false, action + ' unexpectedly disabled');
      node.click(); await settle(); return node;
    },
    set(name, value, event = 'input') {
      const field = f.dialog()?.querySelector('[name="' + name + '"]');
      assert.ok(field, 'Missing field ' + name); assert.equal(field.disabled, false, name + ' unexpectedly disabled');
      field.value = value; field.dispatchEvent(new w.Event(event, {bubbles: true})); return field;
    },
    async submit() {
      const form = f.dialog()?.querySelector('form'); assert.ok(form, 'Missing form');
      form.dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true})); await settle();
    },
    async add(description, amount = '12') {
      await f.click('new'); f.set('description', description); f.set('total', amount); await f.submit();
      await until(() => !f.dialog(), 'device save closes dialog');
    },
    async language(value) { language = value; w.document.documentElement.lang = value; controller.refresh(); await settle(); },
    async remount() { controller.destroy(); if (!factory) adapter.destroy(); await mount(); },
    destroy() { controller.destroy(); adapter.destroy(); w.close(); }
  };
  return f;
}
let passed = 0;
async function test(name, run) {
  try { await run(); passed++; }
  catch (error) { error.message = name + ': ' + error.message; throw error; }
}
(async () => {
  for(const language of ['en','zh-Hans'])for(const theme of ['light','dark'])await test('server contention is labelled without claiming offline or losing pending intent: '+language+'/'+theme,async()=>{
    const f=await fixture({language,theme,sourceLabel:'app'});try{
      f.server.busy='GET';await f.controllerRefresh();await settle();
      assert.equal(f.adapter.status.error,'busy');assert.equal(f.adapter.status.pending,0);
      assert.match(f.status().textContent,language==='en'?/Server busy · showing saved entries/:/服务器繁忙 · 显示已保存记录/);
      assert.doesNotMatch(f.status().textContent,/Offline|离线|Saved on device|已保存在设备/);
      const status=f.status();await f.controllerRefresh();await settle();assert.equal(f.status(),status,'Repeated contention keeps the same live notice');
      f.server.busy='POST';await f.add('Kept during contention');await f.adapter.syncNow();await settle();
      assert.equal(f.adapter.status.error,'busy');assert.equal(f.adapter.status.pending,1);
      assert.match(f.status().textContent,language==='en'?/Saved on device · server busy, will retry · 1 pending/:/已保存在设备 · 服务器繁忙，将重试同步 · 1条待同步/);
      assert.doesNotMatch(f.status().textContent,/Offline|离线/);
      const sent=f.server.posts().at(-1).options.body;
      assert.equal(f.server.state.expenses.length,0);assert.ok(f.adapter.pendingChanges[0].attempt);
      f.server.busy=null;await f.adapter.syncNow();await settle();
      assert.equal(f.server.posts().at(-1).options.body,sent,'Retry retains the original request bytes');
      assert.equal(f.adapter.status.pending,0);assert.equal(f.server.state.expenses.length,1);
      assert.equal(f.status().dataset.expenseSync,'saved');assert.deepEqual(f.errors,[]);
    }finally{f.destroy();}
  });

  for(const language of ['en','zh-Hans'])for(const theme of ['light','dark'])await test('quiet checks retain DOM and live status while external revisions still render: '+language+'/'+theme,async()=>{
    const f=await fixture({language,theme,sourceLabel:'app'});let observer;try{
      await f.add('Acknowledged expense');await f.adapter.syncNow();await settle();
      const status=f.status(),button=f.root.querySelector('[data-expense-action="new"]'),mutations=[];
      observer=new f.w.MutationObserver(records=>mutations.push(...records));observer.observe(f.root,{subtree:true,childList:true,characterData:true,attributes:true});
      const reads=f.server.calls.filter(call=>call.options.method==='GET').length;
      for(let i=0;i<3;i++){await f.timer.advance(1000);await f.controllerRefresh();}
      assert.equal(f.server.calls.filter(call=>call.options.method==='GET').length,reads+3,'Freshness remains one GET per refresh');
      f.repeatLocalNotification();await settle();assert.equal(f.status(),status);assert.equal(f.root.querySelector('[data-expense-action="new"]'),button);assert.equal(mutations.length,0,'No unchanged DOM replacement or live-region announcement');
      const {allocations,void:inactive,...payload}=f.server.state.expenses[0];f.server.change('expense',{...payload,id:'another-device',description:'New remote entry'});await f.controllerRefresh();await settle();
      assert.match(f.root.textContent,/New remote entry/);assert.notEqual(f.root.querySelector('[data-expense-action="new"]'),button);assert.equal(f.status().dataset.expenseSync,'saved');
      f.server.offline=true;await f.controllerRefresh();assert.equal(f.status().dataset.expenseSync,'offline');assert.doesNotMatch(f.status().textContent,/Saved on device|已保存在设备/);assert.match(f.root.textContent,/New remote entry/);
      mutations.length=0;const offlineStatus=f.status();for(let i=0;i<2;i++)await f.controllerRefresh();await settle();assert.equal(f.status(),offlineStatus);assert.equal(mutations.length,0,'Repeated failed reads retain the existing offline notice quietly');
      f.server.offline=false;await f.controllerRefresh();assert.equal(f.status().dataset.expenseSync,'saved');
      assert.deepEqual(f.errors,[]);
    }finally{observer?.disconnect();f.destroy();}
  });

  for(const language of ['en','zh-Hans'])await test('reset retains an open draft but requires explicit reload before a new-epoch save: '+language,async()=>{
    const f=await fixture({language});try{
      await f.click('new');f.set('description','Intended after review');f.set('total','12');f.server.reset();await f.adapter.syncNow();await settle();
      assert.equal(f.dialog().querySelector('[name="description"]').value,'Intended after review');assert.match(f.dialog().querySelector('.expense-error').textContent,language==='en'?/ledger was reset/:/账本已重置/);
      await f.submit();assert.ok(f.dialog());assert.equal(f.server.posts().length,0);assert.equal(f.adapter.pendingChanges.length,0,'The old form is not silently rebased');
      await f.click('reload','',f.dialog());await until(()=>!(/ledger was reset|账本已重置/.test(f.dialog().querySelector('.expense-error').textContent)),'reset reload finishes');await f.submit();await until(()=>!f.dialog(),'reviewed save closes');assert.equal(f.adapter.pendingChanges[0].resetEpoch,f.server.state.resetEpoch);await f.timer.advance(0);await until(()=>f.adapter.status.pending===0);assert.equal(f.server.state.expenses.length,1);assert.equal(JSON.parse(f.server.posts()[0].options.body).request.resetEpoch,f.server.state.resetEpoch);assert.deepEqual(f.errors,[]);
    }finally{f.destroy();}
  });
  await test('D1 remount and offline reload reuse the legacy queue namespace without losing pending entries', async () => {
    let authority = endpoint; const route = () => authority, server = backend(), indexedDB = new IDBFactory(), timer = clock();
    const first = await fixture({factory: true, route, server, indexedDB, timer}); let second;
    try {
      await first.add('Retained during D1 activation', '18'); const adapter = first.adapter, pending = copy(adapter.pendingChanges);
      authority = 'https://synthetic.invalid/api/trips/' + tripId + '/expenses'; server.offline = true;
      await first.remount(); assert.equal(first.adapter, adapter); assert.deepEqual(copy(first.adapter.pendingChanges), pending); assert.match(first.root.textContent, /Retained during D1 activation/);
      first.destroy(); second = await fixture({factory: true, route, server, indexedDB, timer});
      assert.deepEqual(copy(second.adapter.pendingChanges), pending); assert.match(second.root.textContent, /Retained during D1 activation/);
      const boundary = server.calls.length; server.offline = false; await second.adapter.syncNow();
      assert.equal(second.adapter.status.pending, 0); assert.equal(server.state.expenses.length, 1); assert.ok(server.calls.slice(boundary).every(call => new URL(call.url).pathname === '/api/trips/' + tripId + '/expenses')); assert.match(second.status().textContent, /Saved in app/);
    } finally { first.destroy(); second?.destroy(); }
  });
  for (const language of ['en', 'zh-Hans']) for (const theme of ['light', 'dark']) {
    await test('five consecutive immediate device saves and delayed shared acknowledgements: ' + language + '/' + theme, async () => {
      const f = await fixture({language, theme});
      try {
        for (let i = 1; i <= 5; i++) await f.add('Queued cost ' + i, String(i));
        assert.equal(f.server.posts().length, 0, 'Save must not synchronously send to Google');
        assert.equal(f.server.state.expenses.length, 0);
        assert.equal(f.adapter.status.pending, 5);
        for (let i = 1; i <= 5; i++) assert.match(f.root.textContent, new RegExp('Queued cost ' + i));
        assert.match(f.status().textContent, language === 'en' ? /Saved on device/ : /设备/);
        assert.doesNotMatch(f.status().textContent, language === 'en' ? /Saved to Sheets/ : /已保存至.*表/);
        assert.equal(f.root.querySelector('[data-expense-action="new"]').disabled, false);
        const header = f.root.querySelector('.expense-header-actions');
        assert.ok(header.querySelector('[data-expense-action="new"]'));
        assert.ok(header.querySelector('[data-expense-action="reload"] svg'));
        await f.timer.advance(2999); assert.equal(f.server.posts().length, 0);
        await f.timer.advance(1);
        await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'automatic sync acknowledgement');
        assert.equal(f.server.state.expenses.length, 5);
        assert.match(f.status().textContent, language === 'en' ? /Saved to Sheets/ : /表/);
        assert.equal(f.errors.length, 0, f.errors.map(error => error.message).join('\n'));
      } finally { f.destroy(); }
    });
  }
  await test('a held Google save permits another expense and preserves an open draft on acknowledgement', async () => {
    const f = await fixture();
    try {
      await f.add('First queued cost'); f.server.holdPosts = true;
      await f.timer.advance(3000); await until(() => f.server.held.length === 1, 'held first POST');
      await f.add('Next queued cost');
      assert.equal(f.dialog(), null); assert.match(f.root.textContent, /Next queued cost/);
      await f.click('new'); f.set('description', 'Still typing while sync finishes'); f.set('total', '7');
      f.server.holdPosts = false; f.server.held.shift()(); await settle();
      assert.ok(f.dialog()); assert.equal(f.dialog().querySelector('[name="description"]').value, 'Still typing while sync finishes');
      assert.equal(f.dialog().querySelector('[name="total"]').value, '7');
      await f.submit(); await until(() => !f.dialog(), 'new draft device save after acknowledgement');
      await f.timer.advance(3000); await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'next automatic batch');
      assert.equal(f.server.state.expenses.length, 3);
    } finally { f.destroy(); }
  });
  await test('pending work survives language changes and cached remount while Google is offline', async () => {
    const f = await fixture();
    try {
      await f.add('Retained offline cost'); f.server.offline = true;
      await f.language('zh-Hans'); assert.match(f.root.textContent, /Retained offline cost/);
      await f.remount(); assert.match(f.root.textContent, /Retained offline cost/);
      assert.equal(f.adapter.status.pending, 1); assert.equal(f.root.querySelector('[data-expense-action="new"]').disabled, false);
      await f.add('Second offline cost');
      f.server.offline = false; f.w.dispatchEvent(new f.w.Event('online'));
      await f.timer.advance(3000); await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'reconnected automatic sync');
      assert.equal(f.server.state.expenses.length, 2);
    } finally { f.destroy(); }
  });
  await test('delayed sends retain the profile selected at device save', async () => {
    const f = await fixture({initialProfile: 'alex'});
    try {
      await f.add('Alex entered this'); f.setProfile('blair');
      await f.timer.advance(3000); await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'profile-attributed sync');
      const sent = JSON.parse(f.server.posts()[0].options.body); assert.equal(sent.profile, 'alex');
      assert.equal(f.server.state.expenses.length, 1);
    } finally { f.destroy(); }
  });
  await test('lost acknowledgement is reconciled without duplicate expenses or a reload prompt', async () => {
    const f = await fixture();
    try {
      await f.add('Exactly once cost'); f.server.loseReply = true;
      await f.timer.advance(3000); await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'lost reply recovery');
      assert.equal(f.server.state.expenses.length, 1);
      assert.doesNotMatch(f.root.textContent, /The ledger changed\. Reload it/);
      assert.equal(f.root.querySelector('[data-expense-action="new"]').disabled, false);
    } finally { f.destroy(); }
  });
  await test('two independent device entries sync together and refresh both panels without review',async()=>{
    const server=backend(),fetch=server.fetch;let reads=0;
    server.fetch=async(url,options)=>{
      const response=await fetch(url,options),reply=JSON.parse(await response.text());
      if(options.method==='GET'&&++reads%2===0){
        reply.state.people=reply.state.people.map(person=>({accountId:person.accountId,name:person.name,id:person.id}));
        reply.state.accounts=reply.state.accounts.map(account=>({contactId:account.contactId,name:account.name,id:account.id}));
      }
      return {ok:true,text:async()=>JSON.stringify(reply)};
    };
    const phone=await fixture({server,sourceLabel:'app'}),browser=await fixture({server,sourceLabel:'app',currencies:['SGD','CNY']});
    try{
      await phone.add('Independent phone expense','12');
      await browser.click('new');browser.set('description','Independent browser expense');browser.set('currency','CNY','change');browser.set('total','10');browser.set('fxRate','0.19');browser.set('fxFee','0');await browser.submit();
      await until(()=>!browser.dialog(),'browser device save closes');
      assert.equal(phone.adapter.pendingChanges.length,1);assert.equal(browser.adapter.pendingChanges.length,1);
      const ids=[phone.adapter.pendingChanges[0].id,browser.adapter.pendingChanges[0].id];assert.notEqual(ids[0],ids[1]);
      await phone.adapter.syncNow();await browser.adapter.syncNow();await phone.adapter.syncNow();await settle();
      for(const device of [phone,browser]){
        assert.equal(device.adapter.pendingChanges.length,0);assert.equal(device.status().dataset.expenseSync,'saved');
        assert.match(device.root.textContent,/Independent phone expense/);assert.match(device.root.textContent,/Independent browser expense/);
        assert.equal(device.root.querySelector('[data-expense-disclosure="sync-review"]'),null);assert.deepEqual(device.errors,[]);
      }
      assert.equal(server.state.expenses.length,2);assert.equal(server.state.expenses.find(entry=>entry.description==='Independent browser expense').total,1000);
      assert.deepEqual(server.state.requests.map(request=>request.id).sort(),ids.sort(),'Each device entry is acknowledged once under its original request ID');
    }finally{phone.destroy();browser.destroy();}
  });
  for(const sourceLabel of ['sheet','app'])for(const language of ['en','zh-Hans'])for(const theme of ['light','dark'])await test('a conflicting shared edit retains both versions and requires explicit keep before sending: '+sourceLabel+'/'+language+'/'+theme, async () => {
    const payload = {id: 'existing-cost', description: 'Original shared cost', note: '', total: 1200, currency: 'SGD', date: '2026-12-07', payers: [{personId: 'alex', amount: 1200}], split: {mode: 'equal', basis: 'person', entries: people.map(person => ({personId: person.id, value: 1}))}};
    const initial = api.apply(api.initial(tripId, people), {id: 'original-request', revision: 0, type: 'expense', payload});
    const f = await fixture({server: backend(initial),sourceLabel,language,theme});
    try {
      await f.click('edit', '[data-id="existing-cost"]'); f.set('description', 'My retained correction'); await f.submit();
      await until(() => !f.dialog(), 'local edit closes dialog');
      f.server.change('expense', {...payload, description: 'Correction from another device'});
      await f.timer.advance(3000);
      await until(() => f.status()?.dataset.expenseSync === 'review', 'conflicting edit review');
      assert.equal(f.server.posts().length, 0, 'A conflicting draft must not overwrite shared data');
      assert.equal(f.server.state.expenses[0].description, 'Correction from another device');
      const panel = f.root.querySelector('[data-expense-disclosure="sync-review"]');
      assert.ok(panel); assert.match(panel.textContent, /My retained correction/); assert.match(panel.textContent, /Correction from another device/);
      assert.match(panel.textContent,language==='en'?(sourceLabel==='app'?/Shared entry: /:/In Sheets: /):(sourceLabel==='app'?/共享记录：/:/表格中的记录：/));
      assert.equal(panel.querySelector('[data-expense-action="sync-discard"]').textContent,language==='en'?(sourceLabel==='app'?'Use shared version':'Use Sheets version'):(sourceLabel==='app'?'使用共享版本':'使用表格版本'));
      if(sourceLabel==='app')assert.doesNotMatch(panel.textContent,/Sheets|表格/);
      assert.match(panel.textContent,language==='en'?/Shared entry changed\. Changed: description\./:/共享记录已更改。 更改项：说明/);
      assert.equal(f.adapter.pendingChanges[0].reviewDetails.reason,'entry_changed');
      assert.deepEqual(copy(f.adapter.pendingChanges[0].reviewDetails.fields),['description']);
      assert.equal(f.root.querySelector('[data-expense-action="new"]').disabled, false);
      for(const tab of ['settings','balances','people','expenses']){await f.click('tab','[data-tab="'+tab+'"]');assert.ok(f.root.querySelector('[data-expense-disclosure="sync-review"]'),'Unsynced review stays visible on '+tab);assert.equal(Boolean(f.root.querySelector('[data-expense-disclosure="tools"]')),tab==='settings');}
      await f.click('sync-keep'); await f.timer.advance(3000);
      await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'explicit conflict choice sync');
      assert.equal(f.server.state.expenses[0].description, 'My retained correction');
      assert.equal(f.server.state.expenses.length, 1);
    } finally { f.destroy(); }
  });
  for(const sourceLabel of ['sheet','app'])for(const language of ['en','zh-Hans'])for(const theme of ['light','dark'])await test('retained review with no shared counterpart is explicit and preserves the pending record: '+sourceLabel+'/'+language+'/'+theme,async()=>{
    let value=null;
    const store={read:async()=>copy(value),update:async change=>{value=copy(change(copy(value)));return copy(value);}};
    const f=await fixture({sourceLabel,language,theme,localOptions:{store}});
    try{
      await f.add('Retained independent device entry','10');
      await store.update(record=>{record.entries[0].status='review';record.entries[0].error='stale';return record;});
      const pending=copy(value.entries);
      await f.remount();
      const panel=f.root.querySelector('[data-expense-disclosure="sync-review"]');
      assert.ok(panel);assert.match(panel.textContent,/Retained independent device entry/);
      assert.match(panel.textContent,language==='en'?/Not in last shared read\./:/最近一次共享读取中未找到/);
      assert.doesNotMatch(panel.textContent,/Changed on another device|其他设备已修改/);
      if(sourceLabel==='app')assert.doesNotMatch(panel.textContent,/Sheets|表格/);
      assert.deepEqual(copy(f.adapter.pendingChanges).map(({reviewDetails,...entry})=>entry),pending,'Displaying review keeps the exact pending payload and request ID');
      assert.deepEqual(value.entries,pending,'Diagnostics never persist into the pending record');
      assert.equal(f.server.posts().length,0,'Showing a missing counterpart never sends or discards the device entry');
      const discard=panel.querySelector('[data-expense-action="sync-discard"]');
      assert.equal(discard.textContent,language==='en'?(sourceLabel==='app'?'Use shared version':'Use Sheets version'):(sourceLabel==='app'?'使用共享版本':'使用表格版本'));
      assert.equal(f.adapter.sharedState.expenses.length,0);
    }finally{f.destroy();}
  });
  for(const language of ['en','zh-Hans'])await test('review diagnostics use bounded translated fields and protect an uncertain attempt: '+language,async()=>{
    let value=null;
    const store={read:async()=>copy(value),update:async change=>{value=copy(change(copy(value)));return copy(value);}};
    const f=await fixture({sourceLabel:'app',language,localOptions:{store}});
    try{
      await f.add('Pending device entry','10');
      await store.update(record=>{record.entries[0].status='review';record.entries[0].error='stale';return record;});
      await f.remount();
      const pending=copy(value.entries),original=Object.getOwnPropertyDescriptor(f.adapter,'pendingChanges').get;
      let diagnostic;
      Object.defineProperty(f.adapter,'pendingChanges',{get(){return original.call(f.adapter).map(entry=>({...entry,reviewDetails:diagnostic}));}});
      const reasons=[['entry_changed','Shared entry changed.','共享记录已更改。'],['participants_changed','Participants changed.','成员已更改。'],['grouping_changed','Family grouping changed.','家庭分组已更改。'],['request_conflict','This save ID is already used for a different change.','此保存编号已用于其他更改。'],['dependencies_changed','Related entries changed.','相关记录已更改。']];
      for(const [reason,en,zh]of reasons){
        diagnostic={reason,fields:['description','total','total','<script>private raw diagnostic</script>']};await f.language(language);
        const panel=f.root.querySelector('[data-expense-disclosure="sync-review"]');
        assert.ok(panel.textContent.includes(language==='en'?en:zh));
        assert.match(panel.textContent,language==='en'?/Changed: description, amount\./:/更改项：说明、金额/);
        assert.doesNotMatch(panel.textContent,/private raw diagnostic|entry_changed|participants_changed|grouping_changed|request_conflict|dependencies_changed/);
        assert.equal(panel.querySelector('script'),null);assert.deepEqual(value.entries,pending);
      }
      diagnostic={reason:'unknown_reason',fields:['description']};await f.language(language);
      assert.match(f.root.querySelector('[data-expense-disclosure="sync-review"]').textContent,language==='en'?/This change needs review before syncing/:/此修改需要检查后才能同步/);
      await store.update(record=>{const entry=record.entries[0];entry.status='unknown';entry.error='save_unknown';entry.attempt={id:entry.id,revision:record.base.revision,type:entry.type,payload:copy(entry.payload),...(entry.resetEpoch===undefined?{}:{resetEpoch:entry.resetEpoch})};return record;});
      const uncertain=copy(value.entries);await f.remount();
      const panel=f.root.querySelector('[data-expense-disclosure="sync-review"]');
      assert.match(panel.textContent,language==='en'?/Save is being checked/:/正在检查保存结果/);
      assert.equal(panel.querySelector('[data-expense-action="sync-keep"]'),null);assert.equal(panel.querySelector('[data-expense-action="sync-discard"]'),null);
      assert.deepEqual(copy(f.adapter.pendingChanges),uncertain,'Uncertain attempts remain byte-for-byte intact');assert.equal(f.server.posts().length,0);
    }finally{f.destroy();}
  });
  await test('a failed device transaction keeps the complete entry open and sends nothing', async () => {
    let value = null, fail = false;
    const store = {read: async () => copy(value), update: async change => {
      if (fail) throw Error('local_storage_write_failed');
      value = copy(change(copy(value))); return copy(value);
    }};
    const f = await fixture({localOptions: {store}});
    try {
      await f.click('new'); f.set('description', 'Keep after storage failure'); f.set('total', '19.25');
      fail = true; await f.submit();
      assert.ok(f.dialog());
      assert.equal(f.dialog().querySelector('[name="description"]').value, 'Keep after storage failure');
      assert.equal(f.dialog().querySelector('[name="total"]').value, '19.25');
      assert.equal(f.dialog().querySelector('[type="submit"]').disabled, false);
      assert.match(f.dialog().querySelector('.expense-error').textContent, /save on this device/);
      assert.equal(f.server.posts().length, 0);
      fail = false; await f.submit(); await until(() => !f.dialog(), 'retry successful device transaction');
      assert.equal(f.adapter.status.pending, 1);
    } finally { f.destroy(); }
  });
  await test('estimated-rate finalization is queued locally instead of bypassing the delay', async () => {
    const date = new Date().toISOString().slice(0, 10), prior = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
    const reference = {provider: 'ECB', from: 'JPY', to: 'SGD', date: prior, rate1e8: 800000, sourceUrl: 'https://api.frankfurter.dev/v2/rates', quotedAt: new Date().toISOString()};
    const initial = api.apply(api.initial(tripId, people), {id: 'initial-estimate', revision: 0, type: 'expense', payload: {id: 'estimated-entry', description: 'Existing estimated cost', note: '', total: 10000, currency: 'JPY', date, payers: [{personId: 'alex', amount: 10000}], split: {mode: 'equal', basis: 'person', entries: [{personId: 'alex', value: 1}, {personId: 'blair', value: 1}]}, fx: {rate1e8: 800000, feeBps: 0, source: 'reference', date: prior, reference, pendingCard: 'mastercard'}}});
    const quote = {provider: 'mastercard', from: 'JPY', to: 'SGD', date, rate1e8: 1000000, sourceUrl: 'https://www.mastercard.com/global/en/personal/get-support/convert-currency.html', quotedAt: new Date().toISOString()};
    const f = await fixture({server: backend(initial), rates: async () => ({quotes: [quote]})});
    try {
      await until(() => f.adapter.status.pending === 1, 'local rate resolution');
      assert.equal(f.server.posts().length, 0, 'Background FX lookup must not directly write Google');
      assert.equal(f.server.state.expenses[0].fx.source, 'reference');
      await f.timer.advance(3000); await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'rate-resolution delayed sync');
      assert.equal(f.server.state.expenses[0].fx.source, 'card-network');
    } finally { f.destroy(); }
  });
  for (const draft of ['fresh', 'matching-estimate', 'manual-override', 'finalized']) {
    await test('an open ' + draft + ' draft saves after delayed local FX resolution without losing its rate', async () => {
      const date = new Date().toISOString().slice(0, 10), prior = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
      const reference = {provider: 'ECB', from: 'JPY', to: 'SGD', date: prior, rate1e8: 800000, sourceUrl: 'https://api.frankfurter.dev/v2/rates', quotedAt: new Date().toISOString()};
      const payload = {id: 'delayed-estimate', description: 'Existing delayed estimate', note: '', total: 10000, currency: 'JPY', date, payers: [{personId: 'alex', amount: 10000}], split: {mode: 'equal', basis: 'person', entries: [{personId: 'alex', value: 1}, {personId: 'blair', value: 1}]}, fx: {rate1e8: 800000, feeBps: 0, source: 'reference', date: prior, reference, pendingCard: 'mastercard'}};
      const quote = {provider: 'mastercard', from: 'JPY', to: 'SGD', date, rate1e8: 1000000, sourceUrl: 'https://www.mastercard.com/global/en/personal/get-support/convert-currency.html', quotedAt: new Date().toISOString()};
      let initial = api.apply(api.initial(tripId, people), {id: 'delayed-estimate-request', revision: 0, type: 'expense', payload});
      if (draft === 'finalized') initial = api.apply(initial, {id: 'finalized-request', revision: initial.revision, type: 'expense', payload: {...payload, id: 'finalized-entry', description: 'Existing final rate', fx: {rate1e8: 900000, feeBps: 0, source: 'card-network', date, quotes: [{...quote, provider: 'visa', rate1e8: 900000, sourceUrl: 'https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html'}]}}});
      const finalizedFX = draft === 'finalized' ? copy(initial.expenses.find(expense => expense.id === 'finalized-entry').fx) : null;
      let release;
      const f = await fixture({server: backend(initial), rates: () => new Promise(resolve => { release = () => resolve({quotes: [quote]}); })});
      try {
        await until(() => Boolean(release), 'delayed rate request starts');
        if (draft === 'fresh') { await f.click('new'); f.set('total', '9'); }
        else await f.click('edit', '[data-id="' + (draft === 'finalized' ? 'finalized-entry' : 'delayed-estimate') + '"]');
        f.set('description', 'Draft retained through delayed ' + draft);
        if (draft === 'manual-override') { f.set('fxRate', '0.01234567'); f.set('fxFee', '1'); }
        release();
        await until(() => f.adapter.status.pending === 1, 'rate resolution saved locally');
        await settle();
        assert.ok(f.dialog(), 'Background rate acknowledgement must keep the draft open');
        assert.equal(f.dialog().querySelector('[name="description"]').value, 'Draft retained through delayed ' + draft);
        if (draft !== 'fresh') assert.equal(Number(f.dialog().querySelector('[name="fxRate"]').value), draft === 'manual-override' ? 0.01234567 : draft === 'finalized' ? 0.009 : 0.01);
        assert.equal(f.server.posts().length, 0, 'Rate resolution stays queued while the form remains open');
        await f.submit();
        await until(() => !f.dialog(), 'one Save succeeds after known local rate mutation');
        assert.equal(f.adapter.status.pending, 2);
        await f.timer.advance(3000);
        await until(() => f.adapter.status.pending === 0 && f.status()?.dataset.expenseSync === 'saved', 'resolved rate and retained draft sync');
        const saved = f.server.state.expenses.find(expense => expense.description === 'Draft retained through delayed ' + draft);
        assert.ok(saved, 'Retained draft reaches the shared ledger');
        if (draft === 'manual-override') { assert.equal(saved.fx.source, 'manual'); assert.equal(saved.fx.rate1e8, 1234567); assert.equal(saved.fx.feeBps, 100); assert.equal(saved.fx.pendingCard, undefined); }
        if (draft === 'finalized') assert.deepEqual(saved.fx, finalizedFX);
        if (draft === 'matching-estimate') { assert.equal(saved.fx.source, 'card-network'); assert.equal(saved.fx.rate1e8, 1000000); }
        assert.equal(f.errors.length, 0, f.errors.map(error => error.message).join('\n'));
      } finally { f.destroy(); }
    });
  }
  console.log('Local-first expense UI: ' + passed + ' synthetic DOM journeys passed; no live save/browser claim.');
})().catch(error => { console.error(error); process.exitCode = 1; });
