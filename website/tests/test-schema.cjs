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
    const out = path.join(scratch, 'dist'); fs.mkdirSync(out);
    const entry = { key: 'example', code: 'FIX01', name: 'Example', nameZh: '示例', flag: '🗺️', href: '/', timezone: 'Asia/Tokyo' };
    const stop = { id: 'example-stop', title: 'Example Visit', titleZh: '示例参观', time: '09:00', timeZh: '09:00',
      type: 'Visit', typeZh: '游览', note: 'Example note.', noteZh: '示例说明。' };
    const data = { registry: [entry], trips: { example: { days: [{ date, dayNumber: 1, label: 'Thu 1 Jan', title: 'Example City',
      titleZh: '示例城市', summary: 'Example day.', summaryZh: '示例行程。', stops: [stop] }], images: {}, schedules: {},
      sections: { arrival: {}, route: { [date]: { title: pair, stops: [{ sourceOrder: 1 }],
        pendingAlternatives: [{ id: 'example-island', name: pair, notes: pair, status: 'decision_required' }] } } } } } };
    function check(candidate, { release = false } = {}) {
      if (release) {
        candidate = clone(candidate);
        Object.assign(candidate, { sourceVerified: true, sourceDigest: 'a'.repeat(64), sourceVerifiedAt: new Date().toISOString() });
        candidate.trips.example.sections.overview = { attractionPhotos: 'required' };
      }
      fs.writeFileSync(path.join(out, 'trips.json'), JSON.stringify(candidate));
      for (const [file, html] of renderPages(candidate, fs.readFileSync(path.join(scratch, 'src/index.html'), 'utf8'))) {
        const target = path.join(out, path.relative(path.join(root, 'dist'), file));
        fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, html);
      }
      return spawnSync(process.execPath, [path.join(scratch, 'scripts/check-trips.cjs'), ...(release ? ['--release'] : [])], { encoding: 'utf8' });
    }
    let result = check(data); assert.equal(result.status, 0, result.stderr);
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
