const assert = require('node:assert/strict');
const {extractManagedContent: extract, overlayManagedContent: overlay} = require('../scripts/managed-content.cjs');
const {digest} = require('../scripts/itinerary-diff.cjs');
const clone = v => JSON.parse(JSON.stringify(v));
const options = {trip: 'example'};
const date = '2099-01-01', nextDate = '2099-01-02';
function fixture() {
  return {days: [{date, title: 'Old Town', titleZh: '旧城', summary: 'Day summary', summaryZh: '每日摘要', stops: [
    {id: 'museum', title: 'Museum', titleZh: '博物馆', time: '09:00', timeZh: '上午九点', note: 'Keep this note', noteZh: '保留备注'},
    {id: 'garden', title: 'Garden', titleZh: '花园', time: '10:00', timeZh: '上午十点'}]},
    {date: nextDate, title: 'New Town', titleZh: '新城', stops: []}], images: {}, schedules: {}, unknown: {keep: null}, sections: {
      overview: {title: ['Trip', '旅行'], participants: [{id: 'alex', name: ['Alex', '小亚']}], quiz: {
        id: 'main-quiz', title: ['Quiz', '问答'], questions: [{id: 'one', prompt: ['Question', '问题'], options: [['A', '甲']], answer: 0,
          explanation: ['A museum fact', '博物馆知识'], source: {section: 'route ' + date, path: '/stops/0/guide/about', label: ['Museum guide', '博物馆指南']}}],
        themes: [], archivedThemes: [], resultsEpoch: 2, sync: {endpoint: 'https://example.org/legacy'}, unknown: 'retain'},
        readingBindings: [{section: 'route ' + date, path: '/stops/0/guide/about', sourceId: 'museum', relativePath: '/guide/about'}]},
      quiz: {extra: {id: 'extra', title: ['Extra', '附加'], questions: [], keep: false}},
      points: {museum: [1.2, 103.4, 'Museum', '博物馆'], garden: [1.3, 103.5, 'Garden', '花园']},
      estimatedSteps: {unit: ['steps', '步'], byDate: {[date]: 2000}, parallelDates: [date], aggregationRules: {parallel: ['maximum', '最大值'], roundTo: 100}, unknown: []},
      route: {[date]: {title: ['Old Town', '旧城'], cityGuide: {id: 'old-town', overview: ['History', '历史'], sources: [{url: 'https://example.org/history', label: ['Archive', '档案']}], unknown: null},
        regionGuide: null, topicGuides: [], walkingPlan: {totalSteps: 2000, optionalSourceOrders: [2], restRule: ['Rest', '休息']},
        stops: [{sourceId: 'museum', sourceOrder: 1, guide: {about: ['Museum fact', '博物馆知识'], gallery: [], bookingInfo: {referenceTotal: 0, status: ['Checked', '已查核']}, unknown: {keep: true}}, estimatedSteps: 1200, estimatedStepsMethod: 'prepared', walkingEstimate: {distanceKm: 0.5, movingMinutes: 10}, walking: {steps: 1200, source: 'https://example.org/walk'}},
          {sourceId: 'garden', sourceOrder: 2, guide: null}],
        lunch: {id: 'lunch-one', city: ['Old Town', '旧城'], timing: {start: '12:00', minutes: 60}, groups: [[['Local', '本地'], [{id: 'cafe', name: ['Cafe', '咖啡馆'], source: 'https://example.org/cafe'}]]]},
        map: {walk: ['museum', 'garden']}, actions: [{from: 'museum', to: 'garden', mode: 'walk'}]}, [nextDate]: {stops: []}}, arrival: {},
      finances: {currency: 'SGD', byCategory: {food: 42}}, bookings: {unchanged: 'booking-reference'}}};
}
let checks = 0;
function run(name, fn) { fn(); checks++; }
function resign(bundle) { delete bundle.manifestDigest; bundle.manifestDigest = digest(bundle); return bundle; }
run('lossless extraction and unchanged source input', () => {
  const model = fixture(), before = clone(model), {source, bundle} = extract(model, options);
  assert.deepEqual(model, before); assert.deepEqual(overlay(source, bundle, options), before);
  assert.equal(source.sections.overview.quiz.resultsEpoch, 2); assert.deepEqual(source.sections.overview.quiz.sync, before.sections.overview.quiz.sync);
  assert.equal(source.sections.overview.quiz.id, 'main-quiz'); assert.equal(source.sections.overview.quiz.unknown, 'retain');
  assert.equal(source.sections.route[date].stops[0].guide, undefined); assert.equal(source.sections.route[date].stops[1].guide, null);
  assert.deepEqual(source.sections.finances, before.sections.finances); assert.deepEqual(source.sections.bookings, before.sections.bookings);
  assert.deepEqual(source.sections.route[date].lunch.timing, before.sections.route[date].lunch.timing);
  assert.equal(bundle.sourceDigest, digest(source)); assert.equal(bundle.manifestDigest, digest(Object.fromEntries(Object.entries(bundle).filter(([key]) => key !== 'manifestDigest'))));
});
run('real importer JSON projection roundtrips', () => {
  const {tripRows} = require('./fixtures/site.cjs'), {importTrip} = require('../scripts/import-website-data.cjs');
  for (const n of [0, 1]) {const original = clone(importTrip(tripRows(n), 'example')); const {source, bundle} = extract(original, options); assert.deepEqual(overlay(source, bundle, options), original);}
});
run('default retains unclassified/manual Chinese and numeric coordinates', () => {
  const {source} = extract(fixture(), options);
  assert.equal(source.days[0].titleZh, '旧城'); assert.deepEqual(source.sections.overview.title, ['Trip', '旅行']);
  assert.deepEqual(source.sections.points.museum, [1.2, 103.4, 'Museum', '博物馆']);
  assert.deepEqual(source.sections.overview.participants[0].name, ['Alex', '小亚']);
});
run('explicit generated translations use stable day and stop IDs; manual exclusions win', () => {
  const original = fixture(), generatedTranslations = ['/days/0/titleZh', '/days/0/stops/0/titleZh', '/sections/overview/title'];
  const {source, bundle} = extract(original, {...options, generatedTranslations, manualTranslations: ['/days/0/titleZh']});
  assert.equal(source.days[0].titleZh, '旧城'); assert.equal(source.days[0].stops[0].titleZh, undefined); assert.deepEqual(source.sections.overview.title, ['Trip']);
  assert.deepEqual(overlay(source, bundle, options), original);
  const missingEnglish = fixture(); delete missingEnglish.days[0].stops[0].title;
  assert.throws(() => extract(missingEnglish, {...options, generatedTranslations: ['/days/0/stops/0/titleZh']}), /English source missing/);
  for (const pointer of ['/sections/points/museum', '/unknown/keep', '/__proto__/x']) assert.throws(() => extract(original, {...options, generatedTranslations: [pointer]}));
});
run('unrelated source edits survive; changed English translations conflict', () => {
  const {source, bundle} = extract(fixture(), {...options, generatedTranslations: ['/days/0/summaryZh']});
  source.sections.bookings.updated = 'new'; source.days[0].stops[0].note = 'New unrelated note';
  const result = overlay(source, bundle, options); assert.equal(result.sections.bookings.updated, 'new'); assert.equal(result.days[0].stops[0].note, 'New unrelated note');
  source.days[0].summary = 'Changed summary'; assert.throws(() => overlay(source, bundle, options), /Managed source changed/);
});
run('stable guides follow route reordering and preserve original quiz reading citations', () => {
  const original = fixture(); delete original.sections.estimatedSteps; delete original.sections.route[date].walkingPlan;
  for (const stop of original.sections.route[date].stops) for (const field of ['walking', 'walkingEstimate', 'estimatedSteps', 'estimatedStepsMethod']) delete stop[field];
  const {source, bundle} = extract(original, options); source.sections.route[date].stops.reverse();
  const result = overlay(source, bundle, options);
  assert.deepEqual(require('../scripts/reading-bindings.cjs').resolve(result.sections, original.sections.overview.quiz.questions[0].source), ['Museum fact', '博物馆知识']);
  const moved = source.sections.route[date].stops.pop(); source.sections.route[nextDate].stops.push(moved);
  assert.deepEqual(require('../scripts/reading-bindings.cjs').resolve(overlay(source, bundle, options).sections, original.sections.overview.quiz.questions[0].source), ['Museum fact', '博物馆知识']);
});
run('legacy sourceOrder joins stable day IDs and rejects reassignment or duplicates', () => {
  const original = fixture(); delete original.sections.overview.readingBindings; delete original.sections.route[date].stops[0].sourceId;
  const {source, bundle} = extract(original, options); assert.deepEqual(overlay(source, bundle, options), original);
  const duplicate = clone(source); duplicate.sections.route[date].stops.push(clone(duplicate.sections.route[date].stops[0]));
  assert.throws(() => overlay(duplicate, bundle, options), /ambiguous/);
  const renamed = clone(source); renamed.days[0].stops[0].id = 'replacement'; assert.throws(() => overlay(renamed, bundle, options), /missing or ambiguous/);
  const changed = clone(source); changed.days[0].stops[0].title = 'Different place'; assert.throws(() => overlay(changed, bundle, options), /source changed/);
  const missing = fixture(); delete missing.sections.route[date].stops[0].sourceId; delete missing.days[0].stops[0].id; assert.throws(() => extract(missing, options), /stable source identity/);
});
run('walking rules and exceptions retain evidence; route/spatial edits invalidate estimates', () => {
  const original = fixture(), {source, bundle} = extract(original, options);
  assert.deepEqual(overlay(source, bundle, options).sections.estimatedSteps, original.sections.estimatedSteps);
  for (const mutate of [s => s.sections.points.museum[0] += 0.01, s => s.days[0].stops[0].time = '11:00', s => s.days[0].stops[0].title = 'Different destination', s => s.days[0].stops[0].type = 'Transport', s => s.sections.route[date].stops[0].leg = {from: 'museum', to: 'garden', mode: 'taxi'}, s => s.sections.route[date].stops[0].optional = true, s => s.sections.route[date].stops[0].parallelGroup = 'group-one', s => s.sections.route[date].stops[0].scheduleState = 'skipped', s => s.sections.route[date].stops.reverse(), s => s.sections.route[date].actions[0].to = 'elsewhere']) {
    const changed = clone(source); mutate(changed); assert.throws(() => overlay(changed, bundle, options), /source changed/);
  }
});
run('wrong trip, corruption, duplicate locators, forbidden targets and occupied fields fail closed', () => {
  const {source, bundle} = extract(fixture(), options);
  assert.throws(() => overlay(source, bundle, {trip: 'another'}), /Wrong trip/);
  const corrupt = clone(bundle); corrupt.records[0].value = ['changed']; assert.throws(() => overlay(source, corrupt, options), /manifest changed/);
  resign(corrupt); assert.throws(() => overlay(source, corrupt, options), /value changed/);
  const duplicate = clone(bundle); duplicate.records.push(clone(duplicate.records[0])); resign(duplicate); assert.throws(() => overlay(source, duplicate, options), /Duplicate managed locator/);
  const forbidden = clone(bundle), r = forbidden.records[0]; r.target = {kind: 'path', path: ['sections', 'finances'], field: 'byCategory'}; r.id = digest(['example', r.family, r.target]); resign(forbidden); assert.throws(() => overlay(source, forbidden, options), /Unclassified quiz field/);
  const occupied = clone(source); occupied.sections.overview.quiz.title = ['new', '新']; assert.throws(() => overlay(occupied, bundle, options), /already exists/);
  assert.throws(() => overlay(source, {...bundle, unexpected: true}, options), /Unexpected manifest fields/);
  assert.throws(() => extract({...fixture(), unsupported: undefined}, options), /Expected JSON content/);
});
run('missing reading citations reject reconstructed content', () => {
  const {source, bundle} = extract(fixture(), options), altered = clone(bundle);
  const guide = altered.records.find(r => r.family === 'reading' && r.target.kind === 'card'); guide.value.about = null; guide.valueDigest = digest(guide.value); resign(altered);
  assert.throws(() => overlay(source, altered, options), /public reading text/);
});
console.log(`Managed content passed ${checks} journeys: lossless JSON extraction/overlay, stable reading/quiz references, provenance-bound translations, guarded walking evidence and corruption/conflict rejection; no writes or activation.`);
