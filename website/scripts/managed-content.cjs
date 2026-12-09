// Pure preparation only: no database, network, Sheet writes or activation.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const own = (v, k) => v !== null && typeof v === 'object' && Object.hasOwn(v, k);
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const unsafe = new Set(['__proto__', 'prototype', 'constructor']);
function json(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') return assert.ok(Number.isFinite(value), 'Expected finite JSON number');
  assert.ok(object(value) || Array.isArray(value), 'Expected JSON content');
  assert.ok(!seen.has(value), 'Cyclic content');
  assert.ok([Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(value)), 'Expected plain JSON content');
  seen.add(value);
  for (const key of Object.keys(value)) {
    assert.ok(!unsafe.has(key), 'Unsafe content key');
    assert.ok(Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'), 'Unexpected accessor');
    json(value[key], seen);
  }
  if (Array.isArray(value)) assert.equal(Object.keys(value).length, value.length, 'Sparse content array');
  seen.delete(value);
}
const clone = value => JSON.parse(JSON.stringify(value));
function canonical(value) {
  return Array.isArray(value) ? value.map(canonical) : object(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
}
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const exact = (value, keys) => assert.deepEqual(Object.keys(value).sort(), keys.slice().sort(), 'Unexpected manifest fields');
const slug = value => assert.match(value ?? '', /^[a-z][a-z0-9-]{0,79}$/, 'Expected trip slug');
const english = value => Array.isArray(value) ? value[0] ?? null : value ?? null;
const day = (model, date) => (model.days ?? []).find(item => item.date === date);
const roots = model => ['arrival', 'route'].flatMap(kind => Object.entries(model.sections?.[kind] ?? {}).map(([date, root]) => ({kind, date, root})));
const quizFields = new Set(['title', 'questions', 'versionIds', 'themes', 'archivedThemes']);
const readingFields = new Set(['cityGuide', 'regionGuide', 'topicGuides']);
const walkingStopFields = new Set(['estimatedSteps', 'estimatedStepsMethod', 'walkingEstimate', 'walking']);
const translatedDayFields = new Set(['titleZh', 'summaryZh']);
const translatedStopFields = new Set(['titleZh', 'timeZh', 'typeZh', 'noteZh']);
function at(model, path) {
  let value = model;
  for (const token of path) {
    assert.ok(typeof token === 'string' && !unsafe.has(token) && own(value, token), 'Managed parent missing');
    value = value[token];
  }
  return value;
}
function sourceStop(model, date, stop) {
  const d = day(model, date);
  if (stop.sourceId) {
    const matches = (model.days ?? []).flatMap(d => d.stops ?? []).filter(s => s.id === stop.sourceId);
    assert.ok(matches.length <= 1, 'Ambiguous source stop');
    if (matches.length) return matches[0];
  }
  return Number.isInteger(stop.sourceOrder) && stop.sourceOrder > 0 ? d?.stops?.[stop.sourceOrder - 1] : undefined;
}
function cardTarget(model, kind, date, stop, field = 'guide') {
  if (typeof stop.sourceId === 'string' && stop.sourceId) return {kind: 'card', sourceId: stop.sourceId, sourcePart: stop.sourcePart ?? null, field};
  const source = sourceStop(model, date, stop);
  assert.ok(typeof source?.id === 'string' && source.id, 'Guide requires stable source identity');
  return {kind: 'legacy-card', section: kind, date, stopId: source.id, field};
}
function parent(model, target) {
  if (target.kind === 'path') return at(model, target.path);
  if (target.kind === 'day' || target.kind === 'day-stop') {
    const matches = (model.days ?? []).filter(d => d.date === target.date);
    assert.equal(matches.length, 1, 'Managed day missing or ambiguous');
    if (target.kind === 'day') return matches[0];
    const stops = (matches[0].stops ?? []).filter(s => s.id === target.stopId);
    assert.equal(stops.length, 1, 'Managed stop missing or ambiguous');
    return stops[0];
  }
  let matches;
  if (target.kind === 'card') matches = roots(model).flatMap(({date, root}) => (root.stops ?? []).filter(s => s.sourceId === target.sourceId && (s.sourcePart ?? null) === target.sourcePart).map(stop => ({date, stop})));
  else {
    const root = model.sections?.[target.section]?.[target.date];
    matches = (root?.stops ?? []).filter(s => sourceStop(model, target.date, s)?.id === target.stopId).map(stop => ({date: target.date, stop}));
  }
  assert.equal(matches.length, 1, 'Guide source missing or ambiguous');
  return matches[0].stop;
}
function guard(model, target, family, mode) {
  const p = parent(model, target);
  if (family === 'walking') {
    const routes = roots(model).filter(({root}) => target.kind === 'path' ? target.field === 'estimatedSteps' || root === p : (root.stops ?? []).includes(p)).sort((a, b) => (a.kind + a.date).localeCompare(b.kind + b.date));
    const points = Object.fromEntries(Object.entries(model.sections?.points ?? {}).map(([key, point]) => [key,
      Array.isArray(point) ? point.slice(0, 3) : [point.latitude ?? null, point.longitude ?? null, english(point.name)]]));
    return [points, routes.map(({kind, date, root}) => [kind, date,
      (day(model, date)?.stops ?? []).map(s => [s.id ?? null, s.time ?? null, english(s.title), english(s.type), s.optional ?? null, s.parallelGroup ?? null, s.scheduleState ?? null]),
      (root.stops ?? []).map(s => [s.sourceId ?? null, s.sourcePart ?? null, s.sourceOrder ?? null, s.time ?? null, s.timing ?? null, s.leg?.from ?? null, s.leg?.to ?? null, s.leg?.mode ?? null, s.optional ?? null, s.parallelGroup ?? null, s.scheduleState ?? null]),
      english(root.start), english(root.end), root.map?.walk ?? null,
      (root.actions ?? []).map(a => Array.isArray(a) ? a : [a.from ?? null, a.to ?? null, a.mode ?? null]),
      root.direction ? [root.direction.from ?? null, root.direction.to ?? null, root.direction.mode ?? null] : null])];
  }
  if (family === 'translation') {
    if (mode === 'pair') return english(p[target.field]);
    const sibling = target.field.slice(0, -2);
    assert.ok(own(p, sibling) && typeof p[sibling] === 'string', 'Translation English source missing');
    return p[sibling];
  }
  if (family === 'quiz') {
    assert.ok(typeof p.id === 'string' && p.id, 'Quiz requires stable identity'); return p.id;
  }
  if (family === 'ballot') return [p.id ?? null, english(p.city ?? day(model, target.path[2])?.title)];
  if (target.kind === 'card' || target.kind === 'legacy-card') {
    const found = roots(model).flatMap(({date, root}) => (root.stops ?? []).filter(s => s === p).map(() => date));
    const source = sourceStop(model, found[0], p);
    assert.ok(typeof source?.id === 'string' && source.id && typeof english(source.title) === 'string', 'Guide English source missing');
    return [source.id, english(source.title)];
  }
  const date = target.path[2];
  const heading = english(day(model, date)?.title ?? p.title);
  assert.equal(typeof heading, 'string', 'Reading English source missing');
  return heading;
}
function contentValue(family, target, mode, value) {
  if (family === 'translation') return assert.equal(typeof value, 'string', 'Expected Chinese text');
  if (value === null) return;
  if (family === 'quiz' || family === 'ballot' || family === 'reading' && target.field === 'topicGuides') assert.ok(Array.isArray(value), 'Expected content collection');
  else if (family === 'reading') assert.ok(object(value), 'Expected reading content object');
  // Full domain validation follows composition; unknown metadata is retained.
}
function allowed(target, family, mode) {
  assert.ok(object(target), 'Expected managed locator');
  if (target.kind === 'card') {
    exact(target, ['kind', 'sourceId', 'sourcePart', 'field']);
    assert.ok(typeof target.sourceId === 'string' && target.sourceId && (target.sourcePart === null || typeof target.sourcePart === 'string'), 'Invalid card identity');
    assert.ok(family === 'reading' && target.field === 'guide' || family === 'walking' && walkingStopFields.has(target.field), 'Invalid card field'); return;
  }
  if (target.kind === 'legacy-card') {
    exact(target, ['kind', 'section', 'date', 'stopId', 'field']);
    assert.ok(['route', 'arrival'].includes(target.section) && typeof target.date === 'string' && typeof target.stopId === 'string' && target.stopId, 'Invalid legacy card identity');
    assert.ok(family === 'reading' && target.field === 'guide' || family === 'walking' && walkingStopFields.has(target.field), 'Invalid legacy card field'); return;
  }
  if (target.kind === 'day' || target.kind === 'day-stop') {
    exact(target, ['kind', 'date', 'field', ...(target.kind === 'day-stop' ? ['stopId'] : [])]);
    assert.ok(family === 'translation' && mode === 'scalar' && (target.kind === 'day' ? translatedDayFields : translatedStopFields).has(target.field), 'Unclassified translation'); return;
  }
  exact(target, ['kind', 'path', 'field']);
  assert.equal(target.kind, 'path');
  assert.ok(Array.isArray(target.path) && target.path.every(k => typeof k === 'string' && k && !unsafe.has(k)) && typeof target.field === 'string' && !unsafe.has(target.field), 'Unsafe managed path');
  const path = target.path.join('/');
  if (family === 'walking') assert.ok(path === 'sections' && target.field === 'estimatedSteps' || /^sections\/(arrival|route)\/\d{4}-\d{2}-\d{2}$/.test(path) && target.field === 'walkingPlan', 'Unclassified walking field');
  else if (family === 'quiz') assert.ok((path === 'sections/overview/quiz' || /^sections\/quiz\/[^/]+$/.test(path)) && quizFields.has(target.field), 'Unclassified quiz field');
  else if (family === 'reading') assert.ok(/^sections\/(arrival|route)\/\d{4}-\d{2}-\d{2}$/.test(path) && readingFields.has(target.field), 'Unclassified reading field');
  else if (family === 'ballot') assert.ok(/^sections\/route\/\d{4}-\d{2}-\d{2}\/(lunch|dinner)$/.test(path) && target.field === 'groups', 'Unclassified ballot field');
  else assert.ok(family === 'translation' && mode === 'pair' && (path === 'sections/overview' && ['title', 'countryTitle'].includes(target.field) || /^sections\/(arrival|route)\/\d{4}-\d{2}-\d{2}$/.test(path) && ['title', 'overviewTitle', 'start', 'end', 'note'].includes(target.field)), 'Unclassified translation');
}
function translationTarget(model, pointer) {
  assert.ok(typeof pointer === 'string' && /^\/(?:[^~\/]|~[01])+(?:\/(?:[^~\/]|~[01])+)*$/.test(pointer), 'Expected translation JSON pointer');
  const path = pointer.slice(1).split('/').map(k => k.replaceAll('~1', '/').replaceAll('~0', '~'));
  assert.ok(path.every(k => !unsafe.has(k)), 'Unsafe translation pointer');
  const field = path.pop();
  if (path[0] === 'days') {
    assert.match(path[1] ?? '', /^(0|[1-9]\d*)$/, 'Expected day position');
    const d = model.days?.[Number(path[1])]; assert.ok(d, 'Translation day missing');
    if (path.length === 2) return {kind: 'day', date: d.date, field};
    assert.ok(path.length === 4 && path[2] === 'stops' && /^(0|[1-9]\d*)$/.test(path[3]), 'Unclassified translation');
    const stop = d.stops?.[Number(path[3])]; assert.ok(stop?.id, 'Translation requires stable stop identity');
    return {kind: 'day-stop', date: d.date, stopId: stop.id, field};
  }
  return {kind: 'path', path, field};
}
function extractManagedContent(model, {trip, generatedTranslations = [], manualTranslations = []} = {}) {
  slug(trip); json(model); assert.ok(object(model.sections), 'Expected trip model');
  assert.ok(Array.isArray(generatedTranslations) && Array.isArray(manualTranslations) && generatedTranslations.every(v => typeof v === 'string') && manualTranslations.every(v => typeof v === 'string'), 'Expected translation provenance lists');
  const source = clone(model), records = [];
  function take(family, target, mode = 'field') {
    allowed(target, family, mode);
    const original = parent(model, target), retained = parent(source, target);
    assert.ok(own(original, target.field), 'Managed field missing');
    const raw = original[target.field];
    if (mode === 'pair') assert.ok(Array.isArray(raw) && raw.length === 2 && raw.every(v => typeof v === 'string'), 'Expected bilingual text pair');
    if (mode === 'scalar') assert.equal(typeof raw, 'string', 'Expected Chinese text');
    const value = mode === 'pair' ? raw[1] : raw;
    contentValue(family, target, mode, value);
    const id = hash([trip, family, target]);
    assert.ok(!records.some(r => r.id === id), 'Duplicate managed locator');
    records.push({id, family, target, mode, sourceDigest: hash(guard(model, target, family, mode)), valueDigest: hash(value), value: clone(value)});
    if (mode === 'pair') retained[target.field] = [raw[0]]; else delete retained[target.field];
  }
  const primary = source.sections.overview?.quiz;
  if (primary) for (const field of quizFields) if (own(primary, field)) take('quiz', {kind: 'path', path: ['sections', 'overview', 'quiz'], field});
  for (const [key, bank] of Object.entries(source.sections.quiz ?? {})) for (const field of quizFields) if (own(bank, field)) take('quiz', {kind: 'path', path: ['sections', 'quiz', key], field});
  for (const {kind, date, root} of roots(model)) {
    for (const field of readingFields) if (own(root, field)) take('reading', {kind: 'path', path: ['sections', kind, date], field});
    for (const stop of root.stops ?? []) {
      // Null is an explicit absence, not a content entity requiring a guessed ID.
      if (own(stop, 'guide') && stop.guide !== null) take('reading', cardTarget(model, kind, date, stop));
      for (const field of walkingStopFields) if (own(stop, field)) take('walking', cardTarget(model, kind, date, stop, field));
    }
    if (own(root, 'walkingPlan')) take('walking', {kind: 'path', path: ['sections', kind, date], field: 'walkingPlan'});
    if (kind === 'route') for (const meal of ['lunch', 'dinner']) if (own(root[meal], 'groups')) take('ballot', {kind: 'path', path: ['sections', kind, date, meal], field: 'groups'});
  }
  if (own(model.sections, 'estimatedSteps')) take('walking', {kind: 'path', path: ['sections'], field: 'estimatedSteps'});
  const excluded = new Set(manualTranslations);
  assert.equal(new Set(generatedTranslations).size, generatedTranslations.length, 'Duplicate translation provenance');
  for (const pointer of generatedTranslations) if (!excluded.has(pointer)) {
    const target = translationTarget(model, pointer);
    take('translation', target, target.field.endsWith('Zh') ? 'scalar' : 'pair');
  }
  const bundle = {version: 1, trip, sourceDigest: hash(source), records};
  bundle.manifestDigest = hash(bundle);
  return {source, bundle};
}
function overlayManagedContent(source, bundle, {trip} = {}) {
  slug(trip); json(source); json(bundle);
  exact(bundle, ['version', 'trip', 'sourceDigest', 'records', 'manifestDigest']);
  assert.equal(bundle.version, 1, 'Unknown managed-content version');
  assert.equal(bundle.trip, trip, 'Wrong trip');
  assert.ok(/^[a-f0-9]{64}$/.test(bundle.sourceDigest), 'Invalid source digest');
  const {manifestDigest, ...unsigned} = bundle;
  assert.equal(manifestDigest, hash(unsigned), 'Managed manifest changed');
  assert.ok(Array.isArray(bundle.records), 'Expected managed records');
  const result = clone(source), seen = new Set(), resolved = [];
  // Resolve and validate everything before restoring any field. Translation
  // guards must see the reduced source, not an earlier reconstructed sibling.
  for (const record of bundle.records) {
    exact(record, ['id', 'family', 'target', 'mode', 'sourceDigest', 'valueDigest', 'value']);
    const {id, family, target, mode, value} = record;
    assert.ok(['field', 'pair', 'scalar'].includes(mode), 'Unknown managed mode');
    assert.equal(family === 'translation', mode !== 'field', 'Invalid managed mode');
    allowed(target, family, mode);
    contentValue(family, target, mode, value);
    assert.equal(id, hash([trip, family, target]), 'Managed locator changed');
    assert.ok(!seen.has(id), 'Duplicate managed locator'); seen.add(id);
    assert.equal(record.valueDigest, hash(value), 'Managed value changed');
    const p = parent(result, target);
    assert.ok(!resolved.some(item => item.parent === p && item.record.target.field === target.field), 'Overlapping managed locator');
    if (mode === 'pair') assert.ok(Array.isArray(p[target.field]) && p[target.field].length === 1 && typeof p[target.field][0] === 'string' && typeof value === 'string', 'Managed translation already exists or is invalid');
    else assert.ok(!own(p, target.field), 'Managed field already exists');
    assert.equal(record.sourceDigest, hash(guard(result, target, family, mode)), 'Managed source changed');
    resolved.push({parent: p, record});
  }
  for (const {parent: p, record: r} of resolved) p[r.target.field] = r.mode === 'pair' ? [p[r.target.field][0], clone(r.value)] : clone(r.value);
  require('./reading-bindings.cjs').validate(result.sections.overview?.readingBindings, result.sections);
  return result;
}
module.exports = {extractManagedContent, overlayManagedContent};
