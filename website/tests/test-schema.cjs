const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const schema = require('../scripts/website-schema.cjs');
const { renderPages } = require('../scripts/import-website-data.cjs');

const clone = value => structuredClone(value);
const pair = ['Example', '示例'];
const date = '2099-01-01';
const allowedDates = new Set([date]);

// Prepared flight separators and numeric/named terminal labels remain source-owned.
for(const route of ['Origin → Destination','Origin -> Destination','起点飞往终点','起点飞终点'])schema.flightRoute(route,'synthetic flight');
for(const route of [undefined,null,0,'','Origin Destination','Origin →','→ Destination','Origin -> ','起点飞往','飞终点','A → B → C','A -> B飞C','A飞往B飞C','A → -> B'])assert.throws(()=>schema.flightRoute(route,'invalid synthetic flight'));
for(const terminal of ['1','12','1A','International Terminal','国际航站楼','Terminal 2 (International)','T1'])schema.flightTerminal(terminal,'synthetic terminal');
for(const terminal of [undefined,null,0,'','0','01','1a',' International Terminal','International Terminal ','Named\nTerminal','<script>','Terminal"','https://example.org','x'.repeat(81)])assert.throws(()=>schema.flightTerminal(terminal,'invalid synthetic terminal'));

// Advice has no mandatory categories or quota; each supplied tip stays bilingual.
{
  schema.recommendation(undefined, 'synthetic/recommendation');
  for (const fields of [['ahead'], ['behind'], ['next'], ['ahead', 'next'], ['ahead', 'behind', 'next']]) {
    const value = Object.fromEntries(fields.map(field => [field, clone(pair)]));
    value.sources = ['https://example.org/advice'];
    value.timingType = 'planning';
    const original = clone(value);
    schema.recommendation(value, 'synthetic/recommendation');
    schema.recommendation({ ...value, sources: [] }, 'synthetic/recommendation');
    const withoutSources = { ...value }; delete withoutSources.sources;
    schema.recommendation(withoutSources, 'synthetic/recommendation');
    assert.deepEqual(value, original, 'Recommendation validation preserves source');
    for (const section of ['arrival', 'route']) {
      schema.sectionKeys({ [section]: { [date]: { agentRecommendation: value } } }, 'synthetic');
    }
  }
  for (const invalid of [null, false, 0, '', 'Advice', [], {}, { sources: [] }, { timingType: 'planning' }]) {
    assert.throws(() => schema.recommendation(invalid, 'synthetic/recommendation'));
  }
  for (const empty of [['', ''], [' ', '\t']]) {
    const value = { ahead: pair, next: empty }, original = clone(value);
    schema.recommendation(value, 'synthetic/recommendation');
    assert.deepEqual(value, original, 'Paired-empty optional categories preserve source');
    assert.throws(() => schema.recommendation({ ahead: empty, behind: empty, next: empty }, 'synthetic/recommendation'), /at least one useful/);
  }
  const renderer = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  const recommendationRenderer = renderer.slice(renderer.indexOf('function dayRecommendation('), renderer.indexOf('function renderCityGuide('));
  for (const language of [0, 1]) {
    const html = require('node:vm').runInNewContext(recommendationRenderer + ';dayRecommendation({},plan)', {
      plan: { ahead: pair, next: ['', ''] }, text: value => Array.isArray(value) ? value[language] : value,
      esc: value => value, formatTimes: value => value, local: (en, zh) => [en, zh][language], sourceLinks: () => ''
    });
    assert.equal((html.match(/<li>/g) || []).length, 1, 'Renderer omits paired-empty optional categories in both languages');
    assert.ok(html.includes('<li>' + pair[language] + '</li>'));
  }
  for (const field of ['ahead', 'behind', 'next']) {
    for (const invalid of [undefined, null, '', [], ['English only'], ['English', ' '], ['English', 7], {}, false]) {
      assert.throws(() => schema.recommendation({ ahead: pair, [field]: invalid }, 'synthetic/recommendation'), /English and Chinese/);
    }
  }
  for (const sources of [undefined, null, 'https://example.org/', {}, 42, [null], ['http://example.org/'], ['javascript:alert(1)'], [{ url: 'https://example.org/' }]]) {
    assert.throws(() => schema.recommendation({ next: pair, sources }, 'synthetic/recommendation'));
  }
  const unknown = { ahead: pair, unrelated: pair };
  assert.throws(() => schema.recommendation(unknown, 'synthetic/recommendation'), /Unsupported Website Data field/);
  for (const section of ['arrival', 'route']) {
    assert.throws(() => schema.sectionKeys({ [section]: { [date]: { agentRecommendation: unknown } } }, 'synthetic'), /Unsupported Website Data field/);
  }
}

// Display totals are a deliberate per-stay booking summary, never an export of
// source-only payment records. Reject misspellings and invalid divisors.
{
  const cost = { currency: 'SGD', totalMinor: 200000, travellers: 2, nights: 4 };
  const sections = value => ({ stays: { example: { cost: value } } });
  schema.sectionKeys(sections(cost), 'synthetic');
  schema.sectionKeys({ stays: { example: {} } }, 'synthetic');
  schema.sectionKeys(sections({ ...cost, currency: 'JPY' }), 'synthetic');
  schema.sectionKeys(sections({ ...cost, currency: 'KWD' }), 'synthetic');
  for (const invalid of [{ ...cost, totalMinor: -1 }, { ...cost, totalMinor: 1.5 },
    { ...cost, travellers: 0 }, { ...cost, nights: 0 }, { ...cost, currency: 'sgd' },
    { ...cost, currency: 12 }, { ...cost, currency: 'ZZZ' }, { ...cost, totalMinor: Number.MAX_SAFE_INTEGER + 1 },
    { ...cost, totalMinor: '200000' }, { ...cost, travellers: 1.5 }, { ...cost, nights: Infinity },
    { ...cost, total: 2000 }, null, [], '2000']) {
    assert.throws(() => schema.sectionKeys(sections(invalid), 'synthetic'));
  }
  for (const field of Object.keys(cost)) {
    const incomplete = { ...cost }; delete incomplete[field];
    assert.throws(() => schema.sectionKeys(sections(incomplete), 'synthetic'));
  }
}

function checklist(item = {}) {
  return { asOf: date, windowDatesAreEstimates: true,
    categoryOrder: ['train', 'ferry'], completionRules: {
      exclude: ['optional', 'cancelled'], separate: ['waiting_window'], confirmed: ['confirmed', 'confirmed_paid', 'confirmed_unpaid']
    }, items: [{ id: 'example-train', category: 'train', name: pair, notes: pair,
      date, bookingOpens: null, status: 'waiting_window', bookingRequired: true,
      passengerCount: 4, travellers: 4, ...item }] };
}

function enhancedSections() {
  return {
    arrival: {},
    route: { [date]: {
      title: pair,
      walkingPlan: { method: 'Stop allowance estimate', totalSteps: 1500, coreSteps: 1000,
        distanceKm: 0.975, coreDistanceKm: 0.65, movingMinutes: 24,
        optionalSourceOrders: [2], restRule: pair, schedule: [{ time: '10:00', activity: pair }] },
      pendingAlternatives: [{ id: 'example-island', name: pair, status: 'decision_required',
        notes: pair, proposedDate: date, sourceId: 'island', sources: ['https://example.org/ferry'] }],
      stops: [{ sourceOrder: 1, optional: false, estimatedSteps: 1000,
        walkingEstimate: { distanceKm: 0.65, movingMinutes: 16, method: 'Derived estimate' },
        walking: { steps: 1000, distanceKm: 0.65, minutes: 16, measurement: 'estimate',
          kind: 'within_attraction', start: pair, end: pair, entrance: pair, exit: pair, terrain: pair,
          stairs: pair, uphill: pair, accessibility: pair, taxiAlternative: pair,
          transitAlternative: pair, rest: pair, difficulty: pair, maps: 'https://maps.google.com/' },
        guide: { about: pair, aboutExtended: pair, facts: [pair, pair, pair], photoSpots: [pair],
          closureWarnings: [pair], researchStatus: ['Editorial enhancement; not fully verified', '资料补充；尚未全部核实'],
          highlights: [{ label: pair, description: pair, why: pair, availability: 'closed',
            imageSearch: 'Example architectural detail', imageStatus: 'photo pending',
            imageAsset: { filePage: 'https://example.org/file', fileName: 'Example.jpg', author: 'Example creator',
              license: 'CC BY 4.0', status: 'license checked; download pending', caption: pair } }],
          restaurants: [{ name: pair, address: pair, hours: pair, notes: pair,
            dinnerBudgetJPY: [2000, 4000], budgetBasis: pair, tabelogUrl: 'https://example.org/restaurant',
            reservationPolicy: pair, checked: date, tabelogRating: 3.5, tabelogReviewCount: 40,
            reservationUrl: 'https://example.org/reserve' }],
          visitorInfo: { checked: date, notes: pair, referenceAdultAdmissionJPY: 1000,
            referenceTotalJPY: 4000, hours: pair, payment: pair, admission: pair,
            closureStart: date, closureEnd: '2099-01-03', affected: pair, source: 'https://example.org/closure' }
        } }, { sourceOrder: 2, optional: true, estimatedSteps: 500 }]
    } },
    bookings: { documents: [{ name: pair, category: 'insurance', status: 'missing' }] },
    bookingChecklist: checklist({ documents: [{ name: pair, status: 'missing' }],
      restaurantOptions: [{ name: pair, dinnerBudgetJPY: [1000, 2000], reservationPolicy: pair }] }),
    planning: { items: [{ id: 'example-deferred', name: pair, status: 'deferred', reason: pair,
      sourceId: 'example-stop', proposedDate: date, sources: ['https://example.org/planning'] }] },
    itineraryRules: { dayZero: { date, longHaulRedEye: true, reason: pair, source: 'https://example.org/flight' } }
  };
}

function testCompatibilityAndGuides() {
  const sections = enhancedSections();
  schema.sectionKeys(sections, 'fixture');
  schema.bookingChecklist(sections.bookingChecklist, 'fixture/bookingChecklist', allowedDates);
  schema.planning(sections.planning, 'fixture/planning');
  const route = sections.route[date];
  schema.walkingPlan(route.walkingPlan, route.stops, 'fixture/walkingPlan', 2);
  schema.walking(route.stops[0].walking, 'fixture/walking');
  const warnings = new Set(), images = [];
  const guide = route.stops[0].guide;
  for (const field of ['about', 'aboutExtended', 'label']) {
    for (const empty of [['', ''], [' ', '\t']]) {
      const candidate = { ...clone(guide), [field]: empty }, original = clone(candidate);
      schema.guide(candidate, 'fixture/guide', () => {}, new Set());
      assert.deepEqual(candidate, original, 'Optional paired-empty text preserves every guide field');
    }
    const absent = clone(guide); delete absent[field];
    schema.guide(absent, 'fixture/guide', () => {}, new Set());
    for (const invalid of [null, '', [], [''], ['', '', ''], [null, null], [0, 0], ['English', ''], ['', '中文']]) {
      assert.throws(() => schema.guide({ ...clone(guide), [field]: invalid }, 'fixture/guide', () => {}, new Set()), /English and Chinese/);
    }
  }
  assert.throws(() => schema.pair(['', ''], 'fixture/title'), /English and Chinese/);
  assert.throws(() => schema.recommendation({ ahead: ['', ''] }, 'fixture/recommendation'), /at least one useful/);
  for (const invalid of [{ facts: [['', '']] }, { highlights: [{ label: ['', ''] }] }]) {
    assert.throws(() => schema.guide(invalid, 'fixture/guide', () => {}, new Set()), /English and Chinese/);
  }
  schema.guide(guide, 'fixture/guide', key => images.push(key), warnings);
  assert.equal(images.length, 0, 'A proposed imageAsset must not be treated as a stored photograph');
  assert.ok(warnings.has('Proposed image assets are not verified stored photographs.'));
  assert.ok(warnings.has('Photo references remain pending for some highlights.'));
  const stored = clone(guide);
  stored.highlights[0].image = 'example-detail';
  images.length = 0;
  schema.guide(stored, 'fixture/guide', key => images.push(key), new Set());
  assert.deepEqual(images, ['example-detail']);

  const bad = clone(sections);
  bad.route[date].stops[0].guide.highlights[0].imageAsset.unverifiedDirectUrl = 'https://example.org/picture.jpg';
  assert.throws(() => schema.sectionKeys(bad, 'fixture'), /Unsupported Website Data field:.*unverifiedDirectUrl/);
  const invalidImage = clone(guide);
  invalidImage.highlights[0].imageAsset.filePage = 'http://example.org/file';
  assert.throws(() => schema.guide(invalidImage, 'fixture/guide', () => {}, new Set()), /Expected HTTPS/);
  const invalidClosure = clone(guide);
  invalidClosure.visitorInfo.closureEnd = '2098-12-31';
  assert.throws(() => schema.guide(invalidClosure, 'fixture/guide', () => {}, new Set()), /Closure ends before/);
  const invalidBilingual = clone(guide);
  invalidBilingual.highlights[0].why = ['English only'];
  assert.throws(() => schema.guide(invalidBilingual, 'fixture/guide', () => {}, new Set()), /English and Chinese/);
  const invalidRestaurant = clone(guide);
  invalidRestaurant.restaurants[0].dinnerBudgetJPY = [4000, 1000];
  assert.throws(() => schema.guide(invalidRestaurant, 'fixture/guide', () => {}, new Set()), /Invalid dinner budget/);
  const invalidRating = clone(guide);
  invalidRating.restaurants[0].tabelogRating = 6;
  assert.throws(() => schema.guide(invalidRating, 'fixture/guide', () => {}, new Set()), /Invalid restaurant rating/);
}

function testWalking() {
  const stops = [{ sourceOrder: 1, estimatedSteps: 1000 }, { sourceOrder: 2, estimatedSteps: 500 }];
  const plan = { totalSteps: 1500, coreSteps: 1000, optionalSourceOrders: [2] };
  schema.walkingPlan(plan, stops, 'fixture/walkingPlan', 2);
  assert.throws(() => schema.walkingPlan({ ...plan, totalSteps: 1600 }, stops, 'fixture/walkingPlan', 2), /Walking total differs/);
  assert.throws(() => schema.walkingPlan({ ...plan, coreSteps: 1500 }, stops, 'fixture/walkingPlan', 2), /Core walking total differs/);
  assert.throws(() => schema.walkingPlan({ ...plan, optionalSourceOrders: [2, 2] }, stops, 'fixture/walkingPlan', 2), /Duplicate optional source/);
  assert.throws(() => schema.walkingPlan({ ...plan, optionalSourceOrders: [3] }, stops, 'fixture/walkingPlan', 2), /Invalid optional source/);
  assert.throws(() => schema.walkingPlan({ totalSteps: -1 }, [], 'fixture/walkingPlan', 2), /nonnegative/);
  assert.throws(() => schema.walkingPlan({ coreSteps: 1.5 }, [], 'fixture/walkingPlan', 2), /integer/);
  assert.throws(() => schema.walkingPlan({ totalSteps: 100, coreSteps: 101 }, [], 'fixture/walkingPlan', 2), /Core.*total|coreSteps.*totalSteps/i);
  assert.throws(() => schema.walkingPlan({ distanceKm: 1, coreDistanceKm: 2 }, [], 'fixture/walkingPlan', 2), /Core.*distance|coreDistanceKm.*distanceKm/i);
  // Alternatives for different parties run in parallel, so take the group maximum.
  schema.walkingPlan({ totalSteps: 1300, coreSteps: 1100 }, [
    { sourceOrder: 1, estimatedSteps: 300, parallelGroup: 'split' },
    { sourceOrder: 2, estimatedSteps: 500, parallelGroup: 'split', optional: true },
    { sourceOrder: 3, estimatedSteps: 800 }
  ], 'fixture/parallel', 3);
  // Unknown allowances must not silently be counted as zero.
  schema.walkingPlan({ totalSteps: 2000, coreSteps: 1000 }, [{ sourceOrder: 1, estimatedSteps: 500 }, { sourceOrder: 2 }], 'fixture/unknown', 2);
  schema.walking({ distanceKm: 1, minutes: 24, measurement: 'estimate', kind: 'between_attractions' }, 'fixture/walking');
  assert.throws(() => schema.walking({ steps: 1.5 }, 'fixture/walking'), /integer/);
  assert.throws(() => schema.walking({ minutes: -1 }, 'fixture/walking'), /nonnegative/);
  assert.throws(() => schema.walking({ measurement: 'verified_route', distanceKm: 1 }, 'fixture/walking'), /Expected HTTPS/);
  schema.walking({ measurement: 'verified_route', distanceKm: 1, source: 'https://example.org/pedestrian-route' }, 'fixture/walking');
}

// Undated checklist requirements preserve absent dates without inventing trip days.
{
 for(const dateValue of [undefined,null,date]){
  const value=checklist({date:dateValue});
  if(dateValue===undefined)delete value.items[0].date;
  const original=clone(value);
  schema.bookingChecklist(value,'fixture/optional-checklist-date',allowedDates);
  assert.deepEqual(value,original,'Optional checklist date validation preserves source');
 }
 for(const invalid of ['',false,0,{},[], 'not a date','2099-02-30','2099-01-02']){
  assert.throws(()=>schema.bookingChecklist(checklist({date:invalid}),'fixture/invalid-checklist-date',allowedDates),/Checklist date outside trip/);
 }
}

// Confirmed flights need no invented booking window or filler notes.
{
 const confirmed=checklist({status:'confirmed',category:'flight'});delete confirmed.windowDatesAreEstimates;delete confirmed.items[0].notes;delete confirmed.items[0].bookingOpens;const original=clone(confirmed);
 schema.bookingChecklist(confirmed,'fixture/confirmed-flight',allowedDates);assert.deepEqual(confirmed,original);
 for(const bookingOpens of [undefined,null])schema.bookingChecklist({...confirmed,items:[{...confirmed.items[0],bookingOpens}]},'fixture/no-window',allowedDates);
 for(const flag of [true,false])schema.bookingChecklist({...confirmed,windowDatesAreEstimates:flag},'fixture/explicit-flag',allowedDates);
 for(const flag of [null,0,'false',{}])assert.throws(()=>schema.bookingChecklist({...confirmed,windowDatesAreEstimates:flag},'fixture/bad-flag',allowedDates),/boolean/);
 for(const notes of [null,'',[],['Only English'],['English',''],[1,2],{}])assert.throws(()=>schema.bookingChecklist({...confirmed,items:[{...confirmed.items[0],notes}]},'fixture/bad-notes',allowedDates),/English and Chinese/);
 for(const bookingOpens of ['',false,'2099-02-30','not a date','2099-01-02'])assert.throws(()=>schema.bookingChecklist({...confirmed,windowDatesAreEstimates:false,items:[{...confirmed.items[0],bookingOpens}]},'fixture/bad-window',allowedDates));
 for(const schedule of [{bookingOpens:date},{releaseTime:'09:00'},{releaseTimeSingapore:'10:00'},{releaseTimeZone:'Asia/Singapore'},{releaseRule:'Synthetic release rule'},{releaseTimeLookup:'https://example.org/release'},{releaseRuleVerified:true}]){
  const scheduled={...confirmed,items:[{...confirmed.items[0],...schedule}]};assert.throws(()=>schema.bookingChecklist(scheduled,'fixture/window-needs-flag',allowedDates),/boolean/);
 }
 const scheduled={...confirmed,windowDatesAreEstimates:false,items:[{...confirmed.items[0],bookingOpens:date}]};schema.bookingChecklist(scheduled,'fixture/verified-window',allowedDates);
}

function testBookingAndPlanning() {
  for (const status of ['confirmed', 'confirmed_paid', 'confirmed_unpaid', 'partial', 'pending', 'optional',
    'waiting_window', 'booking_required', 'booking_available', 'pending_confirmation', 'onsite', 'on_site',
    'decision_required', 'decision_pending', 'reservation_check', 'cancelled']) {
    schema.bookingChecklist(checklist({ status }), 'fixture/checklist', allowedDates);
  }
  schema.bookingChecklist(checklist({ status: 'confirmed_paid', paymentStatus: 'paid' }), 'fixture/checklist', allowedDates);
  schema.bookingChecklist(checklist({ status: 'confirmed_unpaid', paymentStatus: 'unpaid' }), 'fixture/checklist', allowedDates);
  // Payment is not proof of booking confirmation.
  schema.bookingChecklist(checklist({ status: 'pending_confirmation', paymentStatus: 'paid' }), 'fixture/checklist', allowedDates);
  assert.throws(() => schema.bookingChecklist(checklist({ status: 'confirmed_paid', paymentStatus: 'unpaid' }), 'fixture/checklist', allowedDates), /payment|paid/i);
  assert.throws(() => schema.bookingChecklist(checklist({ status: 'confirmed_unpaid', paymentStatus: 'paid' }), 'fixture/checklist', allowedDates), /payment|unpaid/i);
  assert.throws(() => schema.bookingChecklist(checklist({ paymentStatus: 'settled-ish' }), 'fixture/checklist', allowedDates), /payment/i);
  assert.throws(() => schema.bookingChecklist(checklist({ passengerCount: 0 }), 'fixture/checklist', allowedDates), /positive passenger/);
  assert.throws(() => schema.bookingChecklist(checklist({ passengerCount: 4, travellers: 3 }), 'fixture/checklist', allowedDates), /passenger|travellers/i);
  assert.throws(() => schema.bookingChecklist(checklist({ bookingRequired: 'true' }), 'fixture/checklist', allowedDates), /boolean/);
  assert.throws(() => schema.bookingChecklist(checklist({ releaseTime: '25:00' }), 'fixture/checklist', allowedDates), /HH:MM/);
  assert.throws(() => schema.bookingChecklist(checklist({ bookingOpens: '2099-01-02' }), 'fixture/checklist', allowedDates), /opens after activity/);
  assert.throws(() => schema.bookingChecklist(checklist({ deadline: '2099-01-02' }), 'fixture/checklist', allowedDates), /deadline follows activity/);
  assert.throws(() => schema.bookingChecklist(checklist({ documents: [{ name: pair, status: 'available' }] }), 'fixture/checklist', allowedDates), /document link or mark it missing/);
  const duplicate = checklist(); duplicate.items.push(clone(duplicate.items[0]));
  assert.throws(() => schema.bookingChecklist(duplicate, 'fixture/checklist', allowedDates), /Duplicate checklist ID/);
  const planning = { items: [{ id: 'example-pending', name: pair, status: 'pending', reason: pair }] };
  schema.planning(planning, 'fixture/planning');
  planning.items.push(clone(planning.items[0]));
  assert.throws(() => schema.planning(planning, 'fixture/planning'), /Duplicate planning ID/);
}

function testPendingAlternativesInChecker() {
  const root = path.resolve(__dirname, '..');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-schema-'));
  try {
    for (const directory of ['src', 'scripts']) fs.cpSync(path.join(root, directory), path.join(scratch, directory), { recursive: true });
    fs.mkdirSync(path.join(scratch,'itinerary-editor'),{recursive:true});
    fs.copyFileSync(path.join(root,'itinerary-editor/runtime.cjs'),path.join(scratch,'itinerary-editor/runtime.cjs'));
    const out = path.join(scratch, 'dist'); fs.mkdirSync(out);
    const entry = { key: 'example', code: 'FIX01', name: 'Example', nameZh: '示例', flag: '🗺️', href: '/', timezone: 'Asia/Tokyo' };
    const stop = { id: 'example-stop', title: 'Example Visit', titleZh: '示例参观', time: '09:00', timeZh: '09:00',
      type: 'Visit', typeZh: '游览', note: 'Example note.', noteZh: '示例说明。' };
    const data = { registry: [entry], trips: { example: { days: [{ date, dayNumber: 1, label: 'Thu 1 Jan', title: 'Example City',
      titleZh: '示例城市', summary: 'Example day.', summaryZh: '示例行程。', stops: [stop] }], images: {}, schedules: {},
      sections: { arrival: {}, route: { [date]: { title: pair, stops: [{ sourceOrder: 1 }],
        pendingAlternatives: [{ id: 'example-island', name: pair, notes: pair, status: 'decision_required' }] } } } } } };
    function check(candidate, { release = false, photoPolicy = true } = {}) {
      if (release) {
        candidate = clone(candidate);
        Object.assign(candidate, { sourceVerified: true, sourceDigest: 'a'.repeat(64), sourceVerifiedAt: new Date().toISOString() });
        if(photoPolicy)candidate.trips.example.sections.overview = { attractionPhotos: 'required' };
      }
      fs.writeFileSync(path.join(out, 'trips.json'), JSON.stringify(candidate));
      for (const [file, html] of renderPages(candidate, fs.readFileSync(path.join(scratch, 'src/index.html'), 'utf8'))) {
        const target = path.join(out, path.relative(path.join(root, 'dist'), file));
        fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, html);
      }
      return spawnSync(process.execPath, [path.join(scratch, 'scripts/check-trips.cjs'), ...(release ? ['--release'] : [])], { encoding: 'utf8' });
    }
    let result = check(data); assert.equal(result.status, 0, result.stderr);
    const optionalAdvice = clone(data);
    optionalAdvice.trips.example.sections.route[date].agentRecommendation = { ahead: pair, next: ['', ''] };
    const adviceBytes = JSON.stringify(optionalAdvice);
    result = check(optionalAdvice); assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.stringify(optionalAdvice), adviceBytes, 'Checker preserves empty optional recommendation categories');
    optionalAdvice.trips.example.sections.route[date].agentRecommendation.ahead = ['', ''];
    result = check(optionalAdvice); assert.notEqual(result.status, 0); assert.match(result.stderr, /at least one useful/);
    const emptyGuide = clone(data);
    emptyGuide.trips.example.sections.route[date].stops[0].guide = {
      about: ['', ''], aboutExtended: ['', ''], label: ['', ''],
      tips: [pair], highlights: [{ label: pair, description: pair }],
      sources: ['https://example.org/guide'], gallery: []
    };
    const emptyGuideBytes = JSON.stringify(emptyGuide);
    result = check(emptyGuide); assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.stringify(emptyGuide), emptyGuideBytes, 'Checker preserves paired-empty guide source unchanged');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'trips.json'), 'utf8')), emptyGuide);
    for (const field of ['about', 'aboutExtended', 'label']) {
      for (const invalid of [['English', ''], ['', '中文'], null, [''], [0, 0]]) {
        const malformed = clone(emptyGuide); malformed.trips.example.sections.route[date].stops[0].guide[field] = invalid;
        result = check(malformed); assert.notEqual(result.status, 0, 'Checker rejects malformed optional guide text');
        assert.match(result.stderr, /English and Chinese/);
      }
    }
    const retained = clone(data), retainedName = 'Retained Example Stay';
    retained.trips.example.days[0].stops = [];
    retained.trips.example.days[0].summary = ''; retained.trips.example.days[0].summaryZh = '';
    retained.trips.example.sections.route[date] = { stops: [] };
    retained.trips.example.sections.stays = { [retainedName]: { nameZh: '保留示例住宿', lodgingZh: '保留示例住宿 · 待确认' } };
    const retainedBytes = JSON.stringify(retained);
    result = check(retained, { release: true }); assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.stringify(retained), retainedBytes, 'Validation must preserve unused unresolved metadata unchanged');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'trips.json'), 'utf8')).trips.example.sections.stays,
      retained.trips.example.sections.stays, 'Release output retains every unused stay field');
    const active = clone(retained); active.trips.example.days[0].lodging = retainedName;
    result = check(active, { release: true }); assert.notEqual(result.status, 0, 'Active stays still require amenities');
    assert.match(result.stderr, /Add hotel amenities/);
    active.trips.example.sections.stays[retainedName].amenities = { breakfast: null, dryer: false, gym: true, laundry: null };
    result = check(active, { release: true }); assert.equal(result.status, 0, result.stderr);
    const validUnused = clone(retained); validUnused.trips.example.sections.stays[retainedName].amenities = { breakfast: null };
    result = check(validUnused, { release: true }); assert.equal(result.status, 0, result.stderr);
    for (const fields of [
      { amenities: null }, { amenities: [] }, { amenities: 'unknown' }, { amenities: { gym: 'unknown' } },
      { amenities: { mystery: true } }, { displayName: 'English only' }, { displayName: ['English only'] },
      { nameZh: 42 }, { lodgingZh: false },
      { address: 'Incorrect scalar address' }, { address: [42] }, { bookingHotel: 'yes' },
      { checkIn: '25:00' }, { cost: { currency: 'SGD', totalMinor: -1, travellers: 1, nights: 1 } }, { unsupported: true }
    ]) {
      const malformed = clone(retained); Object.assign(malformed.trips.example.sections.stays[retainedName], fields);
      result = check(malformed, { release: true }); assert.notEqual(result.status, 0, 'Malformed unused stay fields must still fail: ' + JSON.stringify(fields));
    }
    const longName = clone(retained), longKey = 'Retained unresolved stay with a deliberately long name';
    longName.trips.example.sections.stays = { [longKey]: { nameZh: '保留住宿' } };
    const assertRetainedWarning = candidate => {
      const bytes = JSON.stringify(candidate), result = check(candidate, { release: true });
      assert.equal(result.status, 0, result.stderr);assert.match(result.stdout + result.stderr, /retained unused stay display names exceed 32/);
      assert.equal(JSON.stringify(candidate), bytes, 'Unused name warnings must preserve source');
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'trips.json'), 'utf8')).trips.example.sections.stays, candidate.trips.example.sections.stays);
    };
    assertRetainedWarning(longName);
    longName.trips.example.sections.stays[longKey].displayName = ['A'.repeat(35), '保留住宿'];assertRetainedWarning(longName);
    const activeLong = clone(longName);activeLong.trips.example.days[0].lodging = longKey;
    activeLong.trips.example.sections.stays[longKey].amenities = { breakfast: null, dryer: null, gym: null, laundry: null };
    result = check(activeLong, { release: true });assert.notEqual(result.status, 0, 'Rendered active names retain the 32-character cap');assert.match(result.stderr, /shorter display name/);
    activeLong.trips.example.sections.stays[longKey].displayName = ['Short stay', '简短住宿'];
    result = check(activeLong, { release: true });assert.equal(result.status, 0, result.stderr);
    const standalone = clone(longName);standalone.trips.example.sections.bookings = { hotel: { name: 'Standalone Example', nameZh: '独立示例' } };
    standalone.trips.example.sections.stays[longKey].bookingHotel = true;
    result = check(standalone, { release: true });assert.notEqual(result.status, 0, 'The first standalone hotel record is rendered and requires amenities');assert.match(result.stderr, /Add hotel amenities/);
    standalone.trips.example.sections.stays[longKey].amenities = { breakfast: null };
    result = check(standalone, { release: true });assert.notEqual(result.status, 0);assert.match(result.stderr, /shorter display name/);
    standalone.trips.example.sections.stays[longKey].displayName = ['Short standalone', '简短独立住宿'];
    result = check(standalone, { release: true });assert.equal(result.status, 0, result.stderr);
    standalone.trips.example.sections.stays['Later linked unused stay'] = { bookingHotel: true, displayName: ['B'.repeat(35), '后续保留住宿'] };assertRetainedWarning(standalone);
    delete standalone.trips.example.sections.bookings.hotel;delete standalone.trips.example.sections.stays[longKey].amenities;assertRetainedWarning(standalone);

    const duplicateId = clone(data);
    duplicateId.trips.example.sections.route[date].pendingAlternatives.push({ id: 'example-island',
      name: ['Other island', '另一个岛屿'], notes: pair, status: 'decision_required' });
    result = check(duplicateId);
    assert.notEqual(result.status, 0, 'Duplicate pending-alternative IDs must fail release checks');
    assert.match(result.stderr, /Duplicate.*alternative/i);
    const duplicateName = clone(data);
    duplicateName.trips.example.sections.route[date].pendingAlternatives.push({ id: 'another-id',
      name: pair, notes: pair, status: 'decision_required' });
    result = check(duplicateName);
    assert.notEqual(result.status, 0, 'Duplicate pending-alternative names must fail release checks');
    assert.match(result.stderr, /Duplicate.*alternative/i);
    const empty = clone(data), emptyTrip = empty.trips.example;
    emptyTrip.days[0].stops = [];
    emptyTrip.days[0].summary = ''; emptyTrip.days[0].summaryZh = '';
    emptyTrip.sections.route[date] = { stops: [] };
    result = check(empty, { release: true }); assert.equal(result.status, 0, result.stderr);
    const emptyBefore=JSON.stringify(empty);
    result=check(empty,{release:true,photoPolicy:false});assert.equal(result.status,0,result.stderr);assert.equal(JSON.stringify(empty),emptyBefore,'Empty trips need no fabricated attraction policy');
    for(const scheduleState of [undefined,{skipped:true},{deferred:true}]){
      const retainedSource=clone(data);delete retainedSource.trips.example.sections.route[date];if(scheduleState)retainedSource.trips.example.days[0].stops[0].scheduleState=scheduleState;
      result=check(retainedSource,{release:true,photoPolicy:false});assert.notEqual(result.status,0);assert.match(result.stderr,/attraction photo policy/,'Every retained source stop requires policy even with no overlay or an inactive state');
    }
    const overlayOnly=clone(empty);overlayOnly.trips.example.sections.route[date].stops=[{sourceOrder:1}];result=check(overlayOnly,{release:true,photoPolicy:false});assert.notEqual(result.status,0);assert.match(result.stderr,/attraction photo policy/,'An overlay stop cannot evade the policy gate');
    const noOverlay = clone(empty); delete noOverlay.trips.example.sections.route[date];
    result = check(noOverlay, { release: true }); assert.equal(result.status, 0, result.stderr);
    for (const mutate of [
      candidate => { candidate.trips.example.days[0].titleZh = ''; },
      candidate => { candidate.trips.example.days[0].summary = 'Only one language'; },
      candidate => { candidate.trips.example.days[0].stops = null; },
      candidate => { candidate.trips.example.sections.route[date].stops = null; },
    ]) {
      const malformed = clone(empty); mutate(malformed);
      result = check(malformed, { release: true }); assert.notEqual(result.status, 0, 'Malformed empty days must fail');
    }
    const populated = clone(data); populated.trips.example.sections.route[date].stops = [];
    result = check(populated); assert.notEqual(result.status, 0, 'Populated source days still require route events');
    assert.match(result.stderr, /Incomplete route/);
    populated.trips.example.days[0].summary = ''; populated.trips.example.days[0].summaryZh = '';
    result = check(populated); assert.notEqual(result.status, 0, 'Populated days still require bilingual summaries');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

testCompatibilityAndGuides();
testWalking();
testBookingAndPlanning();
testPendingAlternativesInChecker();
console.log('Verified enhanced schema compatibility, walking arithmetic, booking/payment distinctions, planning uniqueness and unverified image proposals.');

const journey = [{ id: 'outbound', placement: 'before', sourceOrder: 1, title: pair, suggestedStart: '07:00', legs: [{
  from: pair, to: pair, mode: pair, duration: pair, map: 'https://www.google.com/maps/'
}] }];
schema.sectionKeys({ route: { [date]: { journey } } }, 'fixture');
schema.journey(journey, 'fixture/journey', 2);
for (const mutate of [
  v => { v[0].sourceOrder = 3; }, v => { v[0].legs[0].duration = ['English only']; },
  v => { v[0].legs[0].map = 'https://example.org/'; }, v => { v.push(clone(v[0])); },
  v => { v[0].placement = 'invalid'; },
  v => { v[0].suggestedStart = '24:00'; }, v => { v[0].suggestedStart = '7am'; },
  v => { v[0].suggestedStart = { time: '07:00' }; }
]) {
  const bad = clone(journey); mutate(bad);
  assert.throws(() => schema.journey(bad, 'fixture/journey', 2));
}
// Missing prepared maps remain unchanged; invalid nonempty values never become missing.
for(const provider of ['google','amap']){
 const missing=clone(journey);delete missing[0].legs[0].map;const before=clone(missing);
 schema.journey(missing,'fixture/missing-map',2,provider);assert.deepEqual(missing,before);
 missing[0].legs[0].map=undefined;schema.journey(missing,'fixture/undefined-map',2,provider);
 const blank=clone(journey);blank[0].legs[0].map='';const blankBefore=clone(blank);
 schema.journey(blank,'fixture/blank-map',2,provider);assert.deepEqual(blank,blankBefore,'Optional blank map must remain an honest source absence');
 for(const map of [null,' ',false,0,{},[],'not a url','http://www.google.com/maps/','javascript:alert(1)','https://example.org/maps/']){
  const invalid=clone(journey);invalid[0].legs[0].map=map;assert.throws(()=>schema.journey(invalid,'fixture/invalid-map',2,provider));
 }
}
const amap = clone(journey); amap[0].legs[0].map = 'https://uri.amap.com/navigation';
schema.journey(amap, 'fixture/journey', 2, 'amap');
assert.throws(() => schema.journey(journey, 'fixture/journey', 2, 'amap'), /map provider/);
console.log('Journey schema validates anchors, stable IDs, bilingual endpoints, duration and trip map provider.');
const returnJourney = [{ ...clone(journey[0]), id: 'hotel-return', placement: 'end', suggestedArrival: '21:00' }];
delete returnJourney[0].sourceOrder;
schema.journey(returnJourney, 'fixture/return', 2);
schema.sectionKeys({ route: { [date]: { dinner: { suggestedStart: '18:30' }, journey: returnJourney } } }, 'fixture');
for (const invalid of ['24:00', '18:60', '6:30pm', '', null, 1830, ['18:30']]) {
  assert.throws(() => schema.sectionKeys({ route: { [date]: { dinner: { suggestedStart: invalid } } } }, 'fixture'));
  const bad = clone(returnJourney); bad[0].suggestedArrival = invalid;
  assert.throws(() => schema.journey(bad, 'fixture/return', 2));
  assert.throws(() => schema.sectionKeys({ route: { [date]: { journey: bad } } }, 'fixture'));
}
const wrongPlacement = clone(journey); wrongPlacement[0].suggestedArrival = '21:00';
assert.throws(() => schema.journey(wrongPlacement, 'fixture/return', 2), /end journey/);
assert.throws(() => schema.sectionKeys({ route: { [date]: { journey: wrongPlacement } } }, 'fixture'), /end journey/);

const cityGuide = { id: 'example-city', name: ['Example City', '示例城市'],
  overview: ['A city beside a broad river.', '一座位于大河畔的城市。'], culture: ['Pottery and tea traditions.', '陶器与茶文化。'],
  history: ['A riverside trading town.', '一座沿河贸易城镇。'], significance: ['A regional craft centre.', '区域工艺中心。'],
  knownFor: [['Tea and pottery', '茶与陶器']], facts: [['The river shaped the old street plan.', '旧街巷沿河流形成。']],
  sources: [{ url: 'https://example.org/city-history', label: ['City museum', '城市博物馆'] }], optional: false };
schema.sectionKeys({ arrival: { [date]: { cityGuide } } }, 'fixture');
for (const mutate of [
  v => { v.name = ['Only English']; }, v => { v.overview = null; }, v => { v.history = null; }, v => { v.culture = ''; }, v => { v.significance = ''; },
  v => { v.knownFor = []; }, v => { v.facts = [['English only']]; },
  v => { v.sources = []; }, v => { v.sources[0].url = 'javascript:alert(1)'; },
  v => { v.sources[0].label = ['English only']; }, v => { v.optional = 'maybe'; },
  v => { v.passport = 'unexpected'; }
]) {
  const bad = clone(cityGuide); mutate(bad);
  assert.throws(() => schema.sectionKeys({ route: { [date]: { cityGuide: bad } } }, 'fixture'));
}
for (const bad of [null, false, []]) assert.throws(() => schema.sectionKeys({ route: { [date]: { cityGuide: bad } } }, 'fixture'));
assert.throws(() => schema.sectionKeys({ arrival: { [date]: { cityGuide } }, route: { '2099-01-02': { cityGuide } } }, 'fixture'), /once per trip/);
const regionGuide = { ...clone(cityGuide), id: 'example-region', name: ['Example Region', '示例地区'] };
for (const section of ['arrival', 'route']) {
  schema.sectionKeys({ [section]: { [date]: { cityGuide, regionGuide } } }, 'fixture');
  schema.sectionKeys({ [section]: { [date]: { regionGuide } } }, 'fixture');
  for (const mutate of [v => { v.history = null; }, v => { v.name = ['English only']; },
    v => { v.sources = []; }, v => { v.sources[0].url = 'javascript:alert(1)'; },
    v => { v.extra = 'unexpected'; }, v => { v.sources[0].extra = 'unexpected'; }]) {
    const invalid = clone(regionGuide); mutate(invalid);
    assert.throws(() => schema.sectionKeys({ [section]: { [date]: { regionGuide: invalid } } }, 'fixture'));
  }
  for (const invalid of [null, false, [], 'Example Region']) {
    assert.throws(() => schema.sectionKeys({ [section]: { [date]: { regionGuide: invalid } } }, 'fixture'));
  }
}
assert.throws(() => schema.sectionKeys({ arrival: { [date]: { regionGuide } },
  route: { '2099-01-02': { regionGuide } } }, 'fixture'), /once per trip/);
assert.throws(() => schema.sectionKeys({ route: { [date]: { cityGuide, regionGuide: cityGuide } } }, 'fixture'), /once per trip/);
console.log('City guides require bilingual, sourced content, reject unexpected fields and appear only once per trip.');

// Verified aircraft layouts and explicit portraits are public prepared fields.
{
  const layout = { seatGroups: [['A', 'B'], ['C', 'D']] };
  const sections = { bookings: { flights: [{ aircraftLayout: layout, travellers: [
    { id: 'unmatched-profile-id', seat: '12 A', portrait: 'example-portrait' }, { seat: '12D' }
  ] }] } };
  const original = clone(sections);
  schema.sectionKeys(sections, 'synthetic', { source: true });
  schema.sectionKeys(sections, 'synthetic');
  schema.participantImages({ sections, images: { 'example-portrait': {} } }, 'synthetic');
  assert.deepEqual(sections, original, 'Layout and portrait validation never rewrites source');
  assert.throws(() => schema.participantImages({ sections, images: {} }, 'synthetic'), /Unknown flight portrait image key/);
  for (const invalid of [null, [], 'AB/CD', {}, { seatGroups: [] }, { seatGroups: [['A'], []] },
    { seatGroups: ['AB', 'CD'] }, { seatGroups: [['A', 'A']] }, { seatGroups: [['A'], ['A']] },
    { seatGroups: [['a']] }, { seatGroups: [['AA']] }, { seatGroups: [[1]] },
    { seatGroups: [['A']], source: 'https://example.org/guess' }]) {
    const candidate = clone(sections); candidate.bookings.flights[0].aircraftLayout = invalid;
    assert.throws(() => schema.sectionKeys(candidate, 'synthetic'));
  }
  for (const invalid of [null, {}, 'https://example.org/person.jpg', '', '../portrait']) {
    const candidate = clone(sections); candidate.bookings.flights[0].travellers[0].portrait = invalid;
    assert.throws(() => schema.sectionKeys(candidate, 'synthetic'), /portrait/);
  }
  for (const invalid of ['12Z', '0A', 'seat 12A', 12, {}]) {
    const candidate = clone(sections); candidate.bookings.flights[0].travellers[0].seat = invalid;
    assert.throws(() => schema.sectionKeys(candidate, 'synthetic'), /assigned seat|Assigned seat/);
  }
  const duplicate = clone(sections); duplicate.bookings.flights[0].travellers[1].seat = '12a';
  assert.throws(() => schema.sectionKeys(duplicate, 'synthetic'), /Duplicate assigned seat/);
  const missing = clone(sections); missing.bookings.flights[0].travellers.forEach(person => delete person.seat);
  schema.sectionKeys(missing, 'synthetic');
  delete missing.bookings.flights[0].aircraftLayout; schema.sectionKeys(missing, 'synthetic');
  const unknown = clone(sections); unknown.bookings.flights[0].travellers[0].portraitUrl = 'https://example.org/private';
  assert.throws(() => schema.sectionKeys(unknown, 'synthetic'), /Unsupported Website Data field/);
}
console.log('Verified strict prepared seat groups, assigned-seat consistency, portrait references and immutable source.');

// Check-in destinations are prepared source URLs, not carrier-specific renderer guesses.
{
 const value=url=>({bookings:{flights:[{checkInUrl:url}]}});
 schema.sectionKeys(value('https://example.org/check-in'),'synthetic');
 schema.sectionKeys({bookings:{flights:[{}]}},'synthetic');
 for(const invalid of ['',null,42,'http://example.org/','javascript:alert(1)','https://user:secret@example.org/'])
  assert.throws(()=>schema.sectionKeys(value(invalid),'synthetic'));
 assert.throws(()=>schema.sectionKeys({bookings:{flights:[{checkInURL:'https://example.org/'}]}},'synthetic'),/Unsupported/);
}
