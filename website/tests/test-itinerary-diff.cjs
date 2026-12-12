const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { compareItineraries, digest, enforcePreservation, inventory, recordAudit, removedFields } = require('../scripts/itinerary-diff.cjs');
const { importTrip } = require('../scripts/import-website-data.cjs');

const clone = value => structuredClone(value);
function dataset() {
  return {
    registry: [{ key: 'example', code: 'FIX01', name: 'Example', nameZh: '示例' }],
    trips: { example: {
      days: [
        { date: '2099-01-01', title: 'Example City', titleZh: '示例城市', stops: [
          { id: 'museum', title: 'Example Museum', titleZh: '示例博物馆', type: 'Visit', note: 'Keep this visit.' },
          { id: 'garden', title: 'Optional Garden', titleZh: '可选花园', type: 'Optional', note: 'Keep optional too.' }
        ] },
        { date: '2099-01-02', title: 'Sample City', titleZh: '样本城市', stops: [] }
      ],
      sections: { arrival: {}, route: {}, stays: { 'Example Inn': { nameZh: '示例旅馆', amenities: {} } },
        bookings: { flights: [{ number: 'ZZ101', route: 'Example → Sample', date: '2099-01-01',
          travellers: [{ id: 'example', ticket: 'https://example.org/ticket.pdf', bookingCode: 'TEST01' }] }] },
        bookingChecklist: { items: [{ id: 'train', name: ['Example train', '示例列车'], status: 'waiting_window' }] } }
    } }
  };
}

function testBookingIdentity() {
  const before = dataset(), bookings = before.trips.example.sections.bookings;
  bookings.paymentReceipts = [
    { bookingCode: 'TEST01', total: 50, currency: 'SGD', source: 'https://example.org/source-a' },
    { bookingCode: 'TEST02', total: 80, currency: 'MYR', source: 'https://example.org/source-b' }
  ];
  const after = clone(before), changed = after.trips.example.sections.bookings;
  changed.flights[0].route = 'Example (T1) → Sample (T2)';
  changed.paymentReceipts[0].total = 70;
  changed.paymentReceipts.reverse();
  const report = enforcePreservation(compareItineraries(before, after));
  assert.equal(report.counts.removed, 0);
  assert.equal(report.counts.modified, 2);
  assert.doesNotMatch(JSON.stringify(report), /TEST01|TEST02|ZZ101|source-a|source-b/);

  const moved = clone(after);
  moved.trips.example.sections.bookings.flights[0].date = '2099-01-02';
  assert.throws(() => enforcePreservation(compareItineraries(before, moved)), /Unapproved itinerary/);
  delete changed.paymentReceipts[1].source;
  assert.throws(() => enforcePreservation(compareItineraries(before, after)), /Unapproved itinerary/);

  const duplicate = clone(before);
  duplicate.trips.example.sections.bookings.paymentReceipts.push({ ...bookings.paymentReceipts[0], bookingCode: 'test01' });
  assert.throws(() => inventory(duplicate), /Duplicate stable itinerary identifier/);
  duplicate.trips.example.sections.bookings.paymentReceipts.pop();
  duplicate.trips.example.sections.bookings.flights.push({ ...bookings.flights[0], route: 'Altered route label' });
  assert.throws(() => inventory(duplicate), /Duplicate stable itinerary identifier/);
}

testBookingIdentity();

function testUntimedStatePreservation() {
  const before=dataset(),route={stops:[{sourceId:'museum',sourceOrder:1,guide:{about:['Keep the full visit.','保留完整参观内容。']},scheduleState:{originDate:'2099-01-01',skipped:false,unscheduled:true}}]};
  before.trips.example.sections.route['2099-01-01']=route;
  const stop=value=>value.trips.example.sections.route['2099-01-01'].stops[0];
  for(const skipped of [false,true]){
    const after=clone(before);delete stop(after).scheduleState.unscheduled;stop(after).scheduleState.skipped=skipped;
    const report=enforcePreservation(compareItineraries(before,after));
    assert.deepEqual(report.changes.filter(change=>change.entityType==='schedule-state').map(change=>({kind:change.kind,destructive:change.destructive,removedFields:change.removedFields})),[{kind:'modified',destructive:false,removedFields:[]}]);
  }
  for(const mutate of [
    value=>{delete stop(value).scheduleState;},
    value=>{value.trips.example.sections.route['2099-01-01'].stops=[];},
    value=>{delete stop(value).scheduleState.unscheduled;stop(value).scheduleState.originDate='2099-01-02';},
    value=>{delete stop(value).scheduleState.unscheduled;delete stop(value).scheduleState.skipped;},
    value=>{delete stop(value).scheduleState.unscheduled;delete stop(value).guide.about;},
    value=>{value.trips.example.days[0].stops.shift();}
  ]){
    const after=clone(before);mutate(after);
    assert.throws(()=>enforcePreservation(compareItineraries(before,after)),/Unapproved itinerary/,'Untimed state transitions cannot erase the retained record, original date, required state or content');
  }
  const unrelated=dataset();unrelated.trips.example.sections.route['2099-01-01']={stops:[{sourceId:'museum',sourceOrder:1,guide:{unscheduled:true}}]};
  const changed=clone(unrelated);delete stop(changed).guide.unscheduled;
  assert.throws(()=>enforcePreservation(compareItineraries(unrelated,changed)),/Unapproved itinerary/,'The state exception cannot apply to other fields named unscheduled');
}
testUntimedStatePreservation();

function testDiffs() {
  const before = dataset();
  enforcePreservation(compareItineraries(before, clone(before)));
  let after = clone(before);
  after.trips.example.days[1].stops.push(after.trips.example.days[0].stops.pop());
  let report = compareItineraries(before, after);
  assert.equal(report.counts.rescheduled, 1);
  assert.equal(report.counts.removed, 0);
  enforcePreservation(report);

  after = clone(before);
  after.trips.example.days[0].stops.pop();
  report = compareItineraries(before, after);
  assert.equal(report.counts.removed, 1);
  assert.throws(() => enforcePreservation(report), /Unapproved itinerary/);
  const approval = { beforeDigest: report.beforeDigest, afterDigest: report.afterDigest,
    approvedBy: 'Example reviewer', approvedAt: new Date().toISOString(),
    changes: report.changes.filter(change => change.destructive).map(change => ({ id: change.id, reason: 'Explicit synthetic approval.' })) };
  enforcePreservation(report, approval);
  assert.throws(() => enforcePreservation(report, { ...approval, afterDigest: 'stale' }), /Unapproved itinerary/);
  assert.throws(() => enforcePreservation(report, { ...approval, changes: [] }), /Missing explicit approval/);

  after.trips.example.sections.planning = { items: [{ id: 'deferred-garden', sourceId: 'garden',
    name: ['Optional Garden', '可选花园'], status: 'deferred', reason: ['Awaiting decision.', '等待决定。'] }] };
  report = compareItineraries(before, after);
  assert.equal(report.counts.deferred, 1);
  enforcePreservation(report);

  after = clone(before);
  after.trips.example.days[0].stops[0].title = 'Renamed Museum';
  report = compareItineraries(before, after);
  assert.equal(report.counts.modified, 1);
  assert.equal(report.counts.removed, 0);
  enforcePreservation(report);

  after = clone(before);
  after.trips.example.days[1].stops.push(clone(after.trips.example.days[0].stops[0]));
  assert.throws(() => inventory(after), /Duplicate stable/);
  for (const mutate of [
    value => { delete value.trips.example.sections.stays['Example Inn']; },
    value => { value.trips.example.sections.bookings.flights = []; },
    value => { delete value.trips.example.sections.bookings.flights[0].travellers[0].ticket; },
    value => { value.trips.example.sections.bookingChecklist.items[0].status = 'cancelled'; },
    value => { value.trips.example.sections.bookingChecklist.items = []; },
    value => { delete value.trips.example.days[0].stops[0].note; }
  ]) {
    after = clone(before); mutate(after);
    assert.throws(() => enforcePreservation(compareItineraries(before, after)), /Unapproved itinerary/);
  }

  const pending = clone(before);
  pending.trips.example.sections.route['2099-01-01'] = {
    title: ['Example route', '示例路线'], pendingAlternatives: [
      { name: ['Example island', '示例岛屿'], status: 'decision_required', notes: ['Not approved.', '尚未批准。'] }
    ]
  };
  after = clone(pending);
  after.trips.example.sections.route['2099-01-01'].pendingAlternatives = [];
  assert.throws(() => enforcePreservation(compareItineraries(pending, after)), /Unapproved itinerary/);

  const legacy = dataset();
  delete legacy.trips.example.days[0].stops[0].id;
  after = clone(legacy);
  after.trips.example.days[1].stops.push(after.trips.example.days[0].stops.shift());
  report = compareItineraries(legacy, after);
  assert.equal(report.counts.rescheduled, 1);
  assert.equal(report.counts.removed, 0);
  enforcePreservation(report);
  after = clone(legacy);
  after.trips.example.days[0].stops[0].id = 'new-stable-id';
  report = compareItineraries(legacy, after);
  assert.equal(report.counts.removed, 0, 'Adding a stable ID must preserve the legacy activity');

  const ambiguous = dataset();
  delete ambiguous.trips.example.days[0].stops[0].id;
  ambiguous.trips.example.days[1].stops.push(clone(ambiguous.trips.example.days[0].stops[0]));
  after = clone(ambiguous);
  after.trips.example.days[0].date = '2099-01-03';
  after.trips.example.days[1].date = '2099-01-04';
  assert.throws(() => enforcePreservation(compareItineraries(ambiguous, after)), /ambiguous legacy/);

  const serialized = JSON.stringify(compareItineraries(before, dataset()));
  assert.ok(!serialized.includes('TEST01') && !serialized.includes('ticket.pdf') && !serialized.includes('Example Museum'));
}

function testDistinctExplicitReplacementIdentities() {
  const cases = [
    { name: 'same-name stops', prepare(before, after) {
      for (const value of [before, after]) for (const stop of value.trips.example.days[0].stops) stop.title = 'Same visit';
      after.trips.example.days[0].stops.forEach((stop, index) => { stop.id = 'replacement-' + index; });
    }, types: ['stop'] },
    { name: 'quiz questions and theme memberships', prepare(before, after) {
      for (const value of [before, after]) value.trips.example.sections.overview = { quiz: {
        id: 'synthetic-bank', questions: ['first', 'second'].map(id => ({ id, prompt: ['Same topic', '相同主题'], answer: 0 })),
        themes: [{ id: 'synthetic-theme', questionIds: ['first', 'second'] }]
      } };
      after.trips.example.sections.overview.quiz.questions.forEach((question, index) => { question.id = 'replacement-' + index; });
      after.trips.example.sections.overview.quiz.themes[0].questionIds = ['replacement-0', 'replacement-1'];
    }, types: ['quiz-question', 'quiz-theme-question'] },
    { name: 'schedule states', prepare(before, after) {
      for (const value of [before, after]) value.trips.example.sections.route['2099-01-01'] = { stops:
        value.trips.example.days[0].stops.map(stop => ({ sourceId: stop.id, scheduleState: { originDate: '2099-01-01', skipped: false } })) };
      after.trips.example.days[0].stops.forEach((stop, index) => { stop.id = 'replacement-' + index; });
      after.trips.example.sections.route['2099-01-01'].stops.forEach((stop, index) => { stop.sourceId = 'replacement-' + index; });
    }, types: ['stop', 'schedule-state'] }
  ];
  for (const scenario of cases) {
    const before = dataset(), after = clone(before); scenario.prepare(before, after);
    const report = compareItineraries(before, after);
    assert.deepEqual(report.conflicts, [], scenario.name + ': distinct explicit IDs are never ambiguous legacy matches');
    for (const type of scenario.types) {
      const changes = report.changes.filter(change => change.entityType === type);
      assert.equal(changes.filter(change => change.kind === 'removed' && change.destructive).length, 2, scenario.name);
      assert.equal(changes.filter(change => change.kind === 'added').length, 2, scenario.name);
      assert.ok(changes.every(change => ['removed', 'added'].includes(change.kind)), 'Distinct IDs must not be paired by name or content');
    }
    assert.throws(() => enforcePreservation(report), /Unapproved itinerary/);
    const approval = { beforeDigest: report.beforeDigest, afterDigest: report.afterDigest,
      approvedBy: 'Synthetic reviewer', approvedAt: '2099-01-01T00:00:00.000Z',
      changes: report.changes.filter(change => change.destructive).map(change => ({ id: change.id, reason: 'Explicit synthetic replacement approval.' })) };
    assert.equal(enforcePreservation(report, approval), report);
    assert.throws(() => enforcePreservation(report, { ...approval, afterDigest: 'stale' }), /Unapproved itinerary/);
    assert.throws(() => enforcePreservation(report, { ...approval, changes: approval.changes.slice(1) }), /Missing explicit approval/);
  }
  // A single missing identity still leaves the whole unmatched name group ambiguous.
  const before = dataset();
  before.trips.example.days[0].stops.forEach(stop => { stop.title = 'Same visit'; });
  delete before.trips.example.days[0].stops[0].id;
  const after = clone(before);
  after.trips.example.days[0].stops.forEach((stop, index) => { stop.id = 'replacement-' + index; stop.note = 'Different synthetic details.'; });
  const report = compareItineraries(before, after);
  assert.ok(report.conflicts.some(conflict => conflict.entityType === 'stop'));
  assert.throws(() => enforcePreservation(report, { beforeDigest: report.beforeDigest, afterDigest: report.afterDigest,
    approvedBy: 'Synthetic reviewer', approvedAt: '2099-01-01T00:00:00.000Z',
    changes: report.changes.filter(change => change.destructive).map(change => ({ id: change.id, reason: 'Cannot resolve missing identity.' })) }), /ambiguous legacy/);
}
testDistinctExplicitReplacementIdentities();

function testGuideLabels() {
  const before = dataset();
  before.trips.example.sections.route['2099-01-01'] = { stops: [{ sourceOrder: 1, guide: {
    highlights: [{ label: ['Historic engine', '历史发动机'], imageSearch: 'Engine detail',
      description: ['Keep the moving demonstration.', '保留动态演示。'], source: 'https://example.org/engine' },
    { label: ['Original workshop', '原始工坊'], imageSearch: 'Workshop detail' }]
  } }] };
  const guide = value => value.trips.example.sections.route['2099-01-01'].stops[0].guide;
  const after = clone(before);
  guide(after).highlights[0].image = 'reviewed-engine';
  guide(after).highlights.reverse();
  enforcePreservation(compareItineraries(before, after));
  for (const mutate of [
    value => { delete guide(value).highlights[0].description; },
    value => { delete guide(value).highlights[0].source; },
    value => { guide(value).highlights.shift(); },
    value => { guide(value).highlights[0].label = ['Different exhibit', '其他展品']; },
    value => { guide(value).highlights[0].label[1] = '其他展品'; }
  ]) {
    const changed = clone(before); mutate(changed);
    assert.throws(() => enforcePreservation(compareItineraries(before, changed)), /Unapproved itinerary/);
  }
  const labels = [{ label: ['Same title', '相同标题'], detail: ['First detail', '第一条'] },
    { label: ['Same title', '相同标题'], detail: ['Second detail', '第二条'] }];
  const changed = clone(labels); changed[0].detail = ['Changed detail', '已修改'];
  assert.ok(removedFields(labels, changed, 'guide.highlights').length, 'Repeated labels cannot authorize an ambiguous rewrite');
  const otherList = [{ label: ['Some label', '某标签'], text: ['Original content', '原内容'] }];
  const enriched = clone(otherList); enriched[0].extra = 'Added';
  assert.ok(removedFields(otherList, enriched, 'unrelatedList').length,
    'Label matching is scoped to known guide lists, not arbitrary labelled data');
  assert.ok(removedFields([['Original full account', '原有完整说明']], [['Short rewrite', '简短改写']]).length,
    'Unreviewed bilingual rewrites in guide lists remain flagged');
}

const headers = ['Date', 'Day', 'City', 'Overview', 'Stay', 'Order', 'Time', 'Stop', 'Type', 'Details',
  'Stop ID', 'Website field', 'Configuration (JSON)', '', '', '', '', '',
  'Day title (中文)', 'Overview (中文)', 'Stop (中文)', 'Details (中文)',
  'Agent recommendation (EN)', 'Agent recommendation (中文)', 'Image key', 'Site image path', 'Alt (EN)', 'Alt (中文)'];
function rows() {
  return [headers, ...[0, 1].map(index => {
    const row = ['2099-01-0' + (index + 1), index + 1, 'Example City', 'Example day.', '', 1,
      '09:00', 'Example stop ' + index, 'Visit', 'Example visit.', 'stop-' + ['a', 'b'][index]];
    Object.assign(row, { 18: '示例城市', 19: '示例行程。', 20: '示例景点' + index, 21: '示例参观。', 28: '09:00', 29: '游览' });
    return row;
  })];
}
function snapshot(itinerary = rows()) {
  return { registry: [['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Time zone', 'Spreadsheet ID'],
    ['example', 'FIX01', 'Example', '示例', '🗺️', 'Asia/Tokyo', 'fixture-example']],
    pastTrips: [['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Month', 'Planner filename']], example: [
      ...itinerary,
      [...Array(11).fill(''), 'overview', JSON.stringify({ attractionPhotos: 'required' })],
      ...['2099-01-01', '2099-01-02'].map(date => [...Array(11).fill(''), 'route ' + date,
        JSON.stringify({ stops: [{ sourceOrder: 1, photo: 'garden', guide: {
          gallery: [1, 2, 3].map(index => ({ image: 'gallery-' + index, label: ['Synthetic view ' + index, '测试景观 ' + index] }))
        } }] })]),
      [...Array(24).fill(''), 'garden', '/images/example/garden.png', 'Synthetic garden', '测试花园'],
      ...[1, 2, 3].map(index => [...Array(24).fill(''), 'gallery-' + index,
        '/images/example/gallery-' + index + '.png', 'Synthetic view ' + index, '测试景观 ' + index])
    ] };
}

function testJourneyPreservation() {
  const before = dataset();
  before.trips.example.sections.route['2099-01-01'] = { title: ['Garden day', '花园日'],
    journey: [{ id: 'outbound', placement: 'before', sourceOrder: 1, title: ['Hotel to garden', '酒店到花园'], suggestedStart: '08:40',
      legs: [{ from: ['Hotel', '酒店'], to: ['Garden', '花园'], mode: ['Walk', '步行'], duration: ['~10 min', '约10分钟'], map: 'https://www.google.com/maps/' }] }] };
  for (const mutate of [
    v => { v.trips.example.sections.route['2099-01-01'].journey = []; },
    v => { delete v.trips.example.sections.route['2099-01-01'].journey[0].legs[0].map; },
    v => { delete v.trips.example.sections.route['2099-01-01'].journey[0].legs[0].duration; },
    v => { delete v.trips.example.sections.route['2099-01-01'].journey[0].suggestedStart; }
  ]) {
    const after = clone(before); mutate(after);
    assert.throws(() => enforcePreservation(compareItineraries(before, after)), /Unapproved itinerary/);
  }
  const moved = clone(before);
  moved.trips.example.sections.route['2099-01-02'] = { title: ['Sample day', '样本日'], journey: moved.trips.example.sections.route['2099-01-01'].journey };
  moved.trips.example.sections.route['2099-01-01'].journey = [];
  const report = compareItineraries(before, moved);
  assert.ok(report.changes.some(c => c.entityType === 'journey' && c.kind === 'rescheduled'));
  enforcePreservation(report);
}
testJourneyPreservation();

function testImportAndRelease() {
  const duplicate = rows(); duplicate[2][10] = duplicate[1][10];
  assert.throws(() => importTrip(duplicate, 'example'), /Duplicate Stop ID across itinerary dates/);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-preservation-'));
  try {
    const app = path.join(scratch, 'website');
    for (const part of ['src', 'scripts']) fs.cpSync(path.join(__dirname, '..', part), path.join(app, part), { recursive: true });
    fs.writeFileSync(path.join(app, 'app-release.json'), JSON.stringify({ version: '9.4.0' }));
    fs.mkdirSync(path.join(app,'itinerary-editor'),{recursive:true});
    fs.copyFileSync(path.join(__dirname,'../itinerary-editor/runtime.cjs'),path.join(app,'itinerary-editor/runtime.cjs'));
    fs.mkdirSync(path.join(app, 'dist'), { recursive: true });
    fs.mkdirSync(path.join(app, 'dist/images/example'), { recursive: true });
    fs.writeFileSync(path.join(app, 'dist/images/example/garden.png'), Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9RkAAAAASUVORK5CYII=', 'base64'));
    for (const index of [1, 2, 3]) fs.copyFileSync(path.join(app, 'dist/images/example/garden.png'),
      path.join(app, 'dist/images/example/gallery-' + index + '.png'));
    function release(fixture, flags = []) {
      const first = path.join(scratch, 'first.json'), second = path.join(scratch, 'second.json');
      fs.writeFileSync(first, JSON.stringify({ ...fixture, retrievedAt: new Date(Date.now() - 1000).toISOString() }));
      fs.writeFileSync(second, JSON.stringify({ ...fixture, retrievedAt: new Date().toISOString() }));
      return spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second, ...flags], { encoding: 'utf8' });
    }
    assert.notEqual(release(snapshot()).status, 0, 'First release must explicitly establish its baseline');
    assert.ok(!fs.existsSync(path.join(app, 'dist/trips.json')));
    const withoutPhotoPolicy = snapshot();
    withoutPhotoPolicy.example.find(row => row[11] === 'overview')[12] = '{}';
    assert.notEqual(release(withoutPhotoPolicy, ['--initialize-baseline']).status, 0,
      'A new trip cannot bypass attraction coverage by omitting the policy');
    assert.match(fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8'),
      /Release requires the attraction photo policy/);
    assert.ok(!fs.existsSync(path.join(app, 'dist/trips.json')), 'An incomplete first release cannot create public output');
    let result = release(snapshot(), ['--initialize-baseline']);
    assert.equal(result.status, 0, result.stderr);
    const original = fs.readFileSync(path.join(app, 'dist/trips.json'));
    const originalHtml = fs.readFileSync(path.join(app, 'dist/index.html'));
    assert.ok(originalHtml.includes('ATLAS · v9.4.0 · made by LIFTNEST'), 'Staged release preserves its configured app version');
    assert.ok(!originalHtml.includes('<!--APP_RELEASE_VERSION-->'), 'Staged release resolves the version placeholder');
    const unchanged = () => {
      assert.deepEqual(fs.readFileSync(path.join(app, 'dist/trips.json')), original);
      assert.deepEqual(fs.readFileSync(path.join(app, 'dist/index.html')), originalHtml);
    };
    const injectedFailure = spawnSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const fs = require('node:fs');
      const path = require('node:path');
      const app = ${JSON.stringify(app)};
      const { writeGeneratedFiles } = require(path.join(app, 'scripts/import-website-data.cjs'));
      const data = JSON.parse(fs.readFileSync(path.join(app, 'dist/trips.json'), 'utf8'));
      const rename = fs.renameSync;
      let count = 0;
      fs.renameSync = (...args) => {
        if (++count === 2) throw Error('Injected write failure');
        return rename(...args);
      };
      assert.throws(() => writeGeneratedFiles(new Map([
        [path.join(app, 'dist/index.html'), 'Changed candidate']
      ]), { ...data, updated: '2099-01-03' }, data.registry), /Injected write failure/);
    `], { encoding: 'utf8' });
    assert.equal(injectedFailure.status, 0, injectedFailure.stderr);
    unchanged();
    const removal = rows(); removal.pop();
    assert.notEqual(release(snapshot(removal)).status, 0);
    unchanged();

    const unsupported = rows();
    unsupported.push([...Array(11).fill(''), 'unknownSection', '{}']);
    assert.notEqual(release(snapshot(unsupported)).status, 0);
    unchanged();

    // Import succeeds; the deeper release checker fails. Neither output changes.
    const invalidStay = rows();
    invalidStay[1][4] = 'Example Inn'; // Active lodging must still provide amenities.
    invalidStay.push([...Array(11).fill(''), 'stays', JSON.stringify({ 'Example Inn': { nameZh: '示例旅馆' } })]);
    assert.notEqual(release(snapshot(invalidStay)).status, 0);
    unchanged();

    const blockedPrivate = rows();
    blockedPrivate.push([...Array(11).fill(''), 'bookings', JSON.stringify({ flights: [{ date: '2099-01-01',
      number: 'ZZ101', route: 'Example → Sample', routeZh: '示例 → 样本', time: '09:00',
      travellers: [{ id: 'example', en: 'Example', zh: '示例', bookingCode: 'TEST01' }] }] })]);
    assert.notEqual(release(snapshot(blockedPrivate)).status, 0);
    unchanged();

    const changed = rows(); changed[1][6] = '10:00'; changed[1][28] = '10:00';
    result = release(snapshot(changed));
    assert.equal(result.status, 0, result.stderr);
    assert.notDeepEqual(fs.readFileSync(path.join(app, 'dist/trips.json')), original);
    const history = path.join(app, '.private/itinerary-history');
    const audit = fs.readFileSync(path.join(history, 'changes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.ok(audit.some(item => item.status === 'blocked'));
    assert.ok(audit.some(item => item.status === 'validation-failed'));
    assert.ok(audit.some(item => item.status === 'release-validated-local'));
    assert.ok(fs.readdirSync(history).filter(file => /^[a-f0-9]{64}\.json$/.test(file)).length >= 2);
    assert.equal(fs.statSync(path.join(history, 'changes.jsonl')).mode & 0o077, 0);
    assert.equal(fs.readdirSync(path.join(app, '.private')).filter(name => name.startsWith('release-stage-')).length, 0);

    const privateAudit = path.join(scratch, 'audit');
    const baseline = dataset(), proposed = clone(baseline);
    proposed.trips.example.days[0].stops.pop();
    recordAudit(privateAudit, baseline, proposed, compareItineraries(baseline, proposed), 'blocked');
    assert.equal(JSON.parse(fs.readFileSync(path.join(privateAudit, digest(baseline) + '.json'), 'utf8')).trips.example.days[0].stops.length, 2);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

function testCityGuidePreservation() {
  const before = dataset();
  before.trips.example.sections.route['2099-01-01'] = { title: ['Example day', '示例日'],
    cityGuide: { id: 'example-city', history: ['A trading port.', '贸易港口。'],
      sources: [{ url: 'https://example.org/history', label: ['City archive', '城市档案'] }] } };
  before.trips.example.sections.route['2099-01-01'].regionGuide = {
    id: 'example-region', history: ['Mountain valleys and coastal ports.', '山谷与沿海港口。'],
    sources: [{ url: 'https://example.org/region', label: ['Regional archive', '地区档案'] }]
  };
  for (const remove of [
    config => { delete config.cityGuide; },
    config => { delete config.cityGuide.history; },
    config => { config.cityGuide.sources = []; },
    config => { delete config.regionGuide; },
    config => { delete config.regionGuide.history; },
    config => { config.regionGuide.sources = []; }
  ]) {
    const after = clone(before);
    remove(after.trips.example.sections.route['2099-01-01']);
    assert.throws(() => enforcePreservation(compareItineraries(before, after)), /Unapproved itinerary/,
      'City and regional profile text and references participate in the existing removal gate');
  }
}

testCityGuidePreservation();
// Planning times are source data too; removing them must not bypass preservation.
{
  const before = dataset();
  before.trips.example.sections.route['2099-01-01'] = { title: ['Example day', '示例日'],
    dinner: { suggestedStart: '18:30' },
    journey: [{ id: 'hotel-return', placement: 'end', suggestedArrival: '21:00' }] };
  for (const remove of [
    config => { delete config.dinner.suggestedStart; },
    config => { delete config.journey[0].suggestedArrival; }
  ]) {
    const after = clone(before); remove(after.trips.example.sections.route['2099-01-01']);
    assert.throws(() => enforcePreservation(compareItineraries(before, after)), /Unapproved itinerary/);
  }
}
testDiffs();
testGuideLabels();
testImportAndRelease();
console.log('Verified itinerary preservation, rescheduling, deferrals, explicit approvals, private audits, and transactional release failures.');
