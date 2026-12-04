const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const script = html.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/, '\n');
const fixture = { sections: { bookings: { flights: ['XY101', 'AB202'].map((number, index) => ({
  number, ...(index ? {} : {checkInUrl:'https://example.org/airline/check-in'}), date: '2199-01-0' + (index + 1), time: '09:00', route: 'Origin → Destination', routeZh: '起点 → 终点',
  ...(index ? { scope: 'pre-trip' } : {}),
  travellers: Array.from({ length: 8 }, (_, mask) => ({
    id: 'synthetic-' + mask, en: 'Example ' + mask, zh: '示例' + mask,
    bookingCode: mask < 4 ? 'GROUP-A' : 'GROUP-B',
    ...(mask & 1 ? { seat: '12' + String.fromCharCode(65 + mask) } : {}),
    ...(mask & 2 ? { cabin: 'Economy' } : {}),
    ...(mask & 4 ? { ticket: 'https://example.org/ticket-' + mask } : {})
  }))
})) } }, images: {}, days: [] };
function runtime(store = new Map(), { blocked = false, quota = false, source = fixture } = {}) {
  function node() { return { dataset: {}, innerHTML: '', disabled: false, attributes: {}, listeners: {},
    addEventListener(type, fn) { const before = this.listeners[type]; this.listeners[type] = before ? event => { before(event); fn(event); } : fn; },
    setAttribute(key, value) { this.attributes[key] = value; }, querySelectorAll() { return []; } }; }
  const nodes = new Map(), controls = [];
  const element = id => { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); };
  const document = { documentElement: { lang: 'en', dataset: {} }, getElementById: element,
    addEventListener() {}, querySelectorAll: selector => selector === '[data-flight-checkin]' ? controls : [] };
  const ctx = vm.createContext({ document, URL, URLSearchParams, Intl, Date, AbortSignal, setTimeout, clearTimeout,
    window: { matchMedia: () => ({ matches: false }) },
    localStorage: { getItem(key) { if (blocked) throw Error('denied'); return store.get(key) ?? null; },
      setItem(key, value) { if (blocked || quota) throw Error('denied'); store.set(key, value); } } });
  vm.runInContext(script, ctx);
  ctx.fixture = structuredClone(source); vm.runInContext("tripData=fixture;activeTrip={key:'synthetic-trip'};trip=[];", ctx);
  function button(index = 0, passenger = 0) {
    const key = ctx.flightCheckInKey(ctx.fixture.sections.bookings.flights[index].travellers[passenger], index);
    const value = node(); value.dataset.flightCheckin = key;
    const action={outerHTML:''};value.parentElement={dataset:{},querySelector:()=>action};
    controls.push(value); return value;
  }
  return { ctx, store, button, controls, document, panel: element('itinerary') };
}
const store = new Map(), a = runtime(store), original = JSON.stringify(a.ctx.fixture);
const first = a.button(), twin = a.button(), otherPassenger = a.button(0, 1), otherFlight = a.button(1);
assert.equal(a.ctx.flightCheckInStatus(first.dataset.flightCheckin).checked, false);
// Exercise the shipped delegated click listener; native keyboard activation produces this same click.
a.panel.listeners.click({ target: { closest: selector => selector === '[data-flight-checkin]' ? first : null } });
assert.equal(first.attributes['aria-pressed'], 'true');
assert.equal(twin.attributes['aria-pressed'], 'true', 'Both rendered instances update without replacing the focused button');
assert.match(first.innerHTML, /<svg/); assert.match(first.parentElement.querySelector().outerHTML, /disabled/);
assert.equal(a.ctx.flightCheckInStatus(otherPassenger.dataset.flightCheckin).checked, false);
assert.equal(a.ctx.flightCheckInStatus(otherFlight.dataset.flightCheckin).checked, false);
assert.deepEqual(JSON.parse(store.get(first.dataset.flightCheckin)), { v: 1, checked: true });
assert.doesNotMatch([...store].flat().join(' '), /GROUP-A|synthetic-trip|Example 0|ticket|12A/, 'Stored marker contains no booking/passenger metadata');
const reopened = runtime(store), reopenedButton = reopened.button();
assert.equal(reopened.ctx.flightCheckInStatus(reopenedButton.dataset.flightCheckin).checked, true, 'Close/reopen restores the manual marker');
reopened.ctx.toggleFlightCheckIn(reopenedButton);
assert.equal(reopenedButton.attributes['aria-pressed'], 'false'); assert.doesNotMatch(reopenedButton.innerHTML, /<svg/);
a.ctx.flightCheckInStorageChanged({ key: first.dataset.flightCheckin });
assert.equal(first.attributes['aria-pressed'], 'false', 'Same-origin tab changes update existing controls');
store.clear(); a.ctx.flightCheckInStorageChanged({ key: null });
assert.equal(a.ctx.flightCheckInStatus(first.dataset.flightCheckin).checked, false);
const oldKey = first.dataset.flightCheckin;
vm.runInContext("activeTrip={key:'different-trip'}", a.ctx);
assert.notEqual(a.ctx.flightCheckInKey(a.ctx.fixture.sections.bookings.flights[0].travellers[0], 0), oldKey);
vm.runInContext("activeTrip={key:'synthetic-trip'}", a.ctx);
a.ctx.fixture.sections.bookings.flights[0].travellers.reverse();
assert.equal(a.ctx.flightCheckInKey(a.ctx.fixture.sections.bookings.flights[0].travellers.at(-1), 0), oldKey, 'Reordering never transfers a marker');
a.ctx.fixture.sections.bookings.flights[0].travellers.reverse();
a.ctx.setUserProfile('');
assert.equal(a.ctx.flightCheckInKey(a.ctx.fixture.sections.bookings.flights[0].travellers[0], 0), oldKey, 'A marker belongs to the passenger-flight, not the active profile');
const priorEntries = [...store];
const disabled = { ...first, disabled: true }; a.ctx.toggleFlightCheckIn(disabled); assert.deepEqual([...store], priorEntries);
a.ctx.toggleFlightCheckIn({ dataset: { flightCheckin: oldKey + '-stale' } }); assert.deepEqual([...store], priorEntries, 'Stale/unbound keys cannot create markers');
for (const options of [{ blocked: true }, { quota: true }]) {
  const fallback = runtime(new Map(), options), button = fallback.button(); fallback.ctx.toggleFlightCheckIn(button);
  assert.equal(fallback.ctx.flightCheckInStatus(button.dataset.flightCheckin).checked, true);
  assert.equal(fallback.ctx.flightCheckInStatus(button.dataset.flightCheckin).persisted, false);
  assert.match(button.title, /this visit only/);
  assert.match(button.attributes['aria-label'], /this visit only/);
  fallback.ctx.toggleFlightCheckIn(button); assert.equal(button.attributes['aria-pressed'], 'false');
}
for (const bad of ['{', 'null', '{"v":1,"checked":"true"}', '{"v":1,"checked":true,"extra":1}']) {
  const corrupted = runtime(new Map([[oldKey, bad]])); assert.equal(corrupted.ctx.flightCheckInStatus(oldKey).checked, false);
}
for (const language of ['en', 'zh-Hans']) {
  a.document.documentElement.lang = language;
  for (const filter of [undefined, '2199-01-01', '2199-01-02']) {
    let cards = a.ctx.flightCards(filter), count = filter ? 8 : 16;
    assert.equal((cards.match(/class="flight-checkin"/g) ?? []).length, count);
    assert.equal((cards.match(/class="flight-checkin-toggle"/g) ?? []).length, count);
    assert.equal((cards.match(/aria-pressed="false"/g) ?? []).length, count);
    assert.equal((cards.match(/class="action"/g) ?? []).length, count, 'Every existing E-ticket slot survives');
    assert.match(cards, language === 'en' ? /Check in/ : /值机/);
    assert.doesNotMatch(cards, /flight-checkin-scope|data-checkin-scope|Check-in marks|值机标记/, 'No detached storage caption beneath flight controls');
    assert.match(cards, language === 'en' ? /title="[^"]*saved on this device/ : /title="[^"]*仅保存在此设备/, 'Storage scope stays attached to the relevant control');
    assert.match(cards, /class="flight-actions"/); assert.doesNotMatch(cards, /<details[^>]*\bopen\b/);
  }
  a.ctx.toggleFlightCheckIn(first);
  assert.match(a.ctx.flightCheckInButton(a.ctx.fixture.sections.bookings.flights[0].travellers[0], 0), /aria-pressed="true"[^]*<svg/);
  a.ctx.toggleFlightCheckIn(first);
}

// Navigation never marks completion; the separate native toggle updates the link.
{
 const link = a.ctx.flightCheckInLink(a.ctx.fixture.sections.bookings.flights[0].travellers[0], 0, {checked:false});
 assert.match(link, /href="https:\/\/example.org\/airline\/check-in"/);
 assert.match(link, /target="_blank" rel="noopener noreferrer"/);
 assert.doesNotMatch(link, /data-flight-checkin=/);
 for(const person of a.ctx.fixture.sections.bookings.flights[0].travellers){
  const done=a.ctx.flightCheckInLink(person,0,{checked:true});
  if(person.ticket)assert.ok(done.includes(person.ticket));
  else{assert.match(done, /<button[^>]+disabled/);assert.doesNotMatch(done, /href=/);}
  assert.doesNotMatch(done, /airline\/check-in/);
 }
 const noAirline=a.ctx.flightCheckInLink(a.ctx.fixture.sections.bookings.flights[1].travellers[0],1,{checked:false});
 assert.match(noAirline, /disabled/);assert.doesNotMatch(noAirline, /href=/);
 for(const unsafe of ['javascript:alert(1)','http://example.org/','https://user:secret@example.org/']){
  const p={...a.ctx.fixture.sections.bookings.flights[0].travellers[0],ticket:unsafe};
  assert.doesNotMatch(a.ctx.flightCheckInLink(p,0,{checked:true}), /href=/);
 }
 const ready=a.button(0,4);a.ctx.toggleFlightCheckIn(ready);
 assert.match(ready.parentElement.querySelector().outerHTML, /ticket-4/);
 a.ctx.toggleFlightCheckIn(ready);
 assert.match(ready.parentElement.querySelector().outerHTML, /airline\/check-in/);
}
assert.equal(JSON.stringify(a.ctx.fixture), original, 'Manual tracking never modifies booking source records');
assert.match(html, /\.flight-checkin-control\{[^}]*border:2px dotted var\(--muted\)/);
assert.match(html, /\.flight-checkin-control\[data-checked="true"\]\{[^}]*border:2px solid var\(--ink\)/);
assert.match(html, /\.flight-checkin,\.flight-checkin-toggle\{[^}]*font-size:var\(--text-label\)/);
assert.match(html, /\.flight-actions\{display:contents/);
assert.match(html, /@container \(max-width:380px\)/);
assert.match(html, /grid-template-columns:max-content minmax\(0,1fr\) max-content max-content/);
assert.match(html, /\.flight-passenger>strong\{grid-column:1\/-1/);
assert.match(html, /addEventListener\?\.\('storage',flightCheckInStorageChanged\)/);
console.log('Manual check-in regressions passed: all passengers/carriers/views, bilingual states, tick/outline, native toggle, undo, reload/tab sync, identity isolation, storage failure and immutable booking data. Cross-device/Sheet sync and browser layout are not verified.');
