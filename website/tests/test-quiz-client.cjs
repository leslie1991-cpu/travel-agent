const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { check, contracts, clientTimeoutMs } = require('../scripts/check-quiz-client.cjs');
const { inlineExpenseScripts, renderPages } = require('../scripts/import-website-data.cjs');
const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const modelUrl = 'http://127.0.0.1:8081/trips.json';
const endpoint = 'https://script.google.com/macros/s/syntheticDeploymentId1234567890/exec';
const redirect = 'https://script.googleusercontent.com/macros/echo?user_content_key=synthetic';
const origin = 'http://127.0.0.1:8081';
const pair = value => [value, '示例 ' + value];
function fixture() {
  const questions = Array.from({ length: 10 }, (_, i) => ({ id: 'question-' + i, prompt: pair('Question ' + i),
    options: ['a', 'b', 'c', 'd'].map(pair), answer: i % 4, explanation: pair('Synthetic reading'),
    source: { section: 'overview', path: '/places', label: pair('Reading') } }));
  const data = { sections: { overview: { places: pair('Synthetic reading'), participants: [{ id: 'alpha', name: pair('Synthetic player') }],
    dataFeed: { endpoint }, quiz: { id: 'bank', title: pair('Question bank'), questions, sync: { endpoint },
      resultsEpoch: 2, themes: [{ id: 'active-theme', title: pair('Active'), icon: 'food', questionIds: questions.map(q => q.id) }],
      archivedThemes: [{ id: 'retained-theme', title: pair('Retained'), icon: 'quiz', questionIds: questions.map(q => q.id) }] } } } };
  return { registry: [{ key: 'example', href: '/' }, { key: 'another', href: '/another/' }], trips: { example: data, another: structuredClone(data) } };
}
function htmlPage(model, trip) {
  return inlineExpenseScripts(template).replace('__TRIP_SLUG__', trip).replace('<!--TRIP_DATA-->', () => JSON.stringify(model).replaceAll('<', '\\u003c'));
}
function response(body, { status = 200, cors = '*', location } = {}) {
  return new Response(JSON.stringify(body), { status, headers: {
    ...(cors === null ? {} : { 'Access-Control-Allow-Origin': cors }), ...(location ? { location } : {}) } });
}
function pageURL(entry) {
  const url = new URL(entry.href, modelUrl);
  if (entry.href === '/') url.searchParams.set('trip', entry.key);
  return url.href;
}
function legacyDiscovery(url) {
  const pathname = new URL(url).pathname;
  if (pathname === '/api/sync/config') return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  if (pathname.endsWith('/quiz-catalog')) return new Response('{"v":1,"ok":false,"error":"quiz_catalog_inactive"}', { status: 404 });
  return null;
}
function harness(model = fixture(), mutateReply = value => value, options = {}) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    assert.equal(init.method, 'GET', 'Preflight is read-only');
    assert.equal(init.body, undefined, 'No answers or personal result writes');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'manual');
    if (url === modelUrl) return response(model);
    const discovery = legacyDiscovery(url); if (discovery) return discovery;
    const page = model.registry?.find(entry => pageURL(entry) === url);
    if (page) {
      const html = htmlPage(options.embeddedModel ?? model, page.key);
      return new Response(options.mutateHtml ? options.mutateHtml(html, page.key) : html);
    }
    const parsed = new URL(url);
    assert.equal(init.headers.Origin, parsed.origin === 'https://script.googleusercontent.com' ? 'null' : origin);
    if (parsed.origin === 'https://script.google.com') {
      assert.equal(parsed.searchParams.get('v'), '2');
      assert.ok(['example', 'another'].includes(parsed.searchParams.get('trip')));
      if (options.redirect) return response(null, { status: 302, location: redirect + '&trip=' + parsed.searchParams.get('trip'), cors: options.redirectCors === undefined ? '*' : options.redirectCors });
    }
    const trip = parsed.searchParams.get('trip');
    const catalog = contracts(trip, model.trips[trip]).catalog;
    return response(mutateReply({ v: 2, ok: true, trip, catalog, rows: [], history: [] }, trip), {
      cors: options.cors === undefined ? '*' : options.cors
    });
  };
  return { requests, fetchImpl, run: () => check({ modelUrl, fetchImpl }) };
}
function d1Catalog(trip) {
  const base = fixture().trips.example.sections.overview.quiz, quiz = { id: base.id, title: base.title, questions: structuredClone(base.questions), resultsEpoch: 3,
    versionIds: [], themes: [], archivedThemes: [] }, bank = {}, all = [];
  for (let n = 0; n < 6; n++) {
    const questions = structuredClone(base.questions).map((question, i) => ({ ...question, id: 'catalog-question-' + n + '-' + i, prompt: pair('Catalog question ' + n + '-' + i) }));
    all.push(...questions);
    if (n === 0) quiz.questions = questions;
    else { const id = 'catalog-bank-' + n; quiz.versionIds.push(id); bank[id] = { id, title: pair('Catalog bank ' + n), questions }; }
  }
  for (let n = 0; n < 6; n++) (n < 5 ? quiz.themes : quiz.archivedThemes).push({ id: 'catalog-theme-' + n, title: pair('Catalog theme ' + n), icon: 'quiz', questionIds: all.slice(n * 10, n * 10 + 10).map(q => q.id) });
  return { v: 1, ok: true, trip, revision: 4, version: '12345678-abcd-1234-abcd-123456789abc', rosterRevision: 8,
    quiz, bank, participants: [{ id: 'beta', name: pair('Catalog participant') }] };
}
function catalogDigest(value) {
  const ordered = item => Array.isArray(item) ? item.map(ordered) : item && typeof item === 'object' ? Object.fromEntries(Object.keys(item).sort().map(k => [k, ordered(item[k])])) : item;
  return createHash('sha256').update(JSON.stringify(ordered(value))).digest('hex');
}
function d1Harness(options = {}) {
  const model = fixture(), requests = [], catalogs = {};
  // The active D1 catalog replaces these stale embedded questions/roster/config.
  for (const trip of Object.values(model.trips)) delete trip.sections.overview.quiz.sync;
  const fetchImpl = async (url, init) => {
    requests.push({ url, init }); assert.equal(init.method, 'GET'); assert.equal(init.body, undefined); assert.equal(init.credentials, 'omit');
    if (url === modelUrl) return response(model);
    const page = model.registry.find(entry => pageURL(entry) === url);
    if (page) { const html = htmlPage(options.embeddedModel ?? model, page.key); return new Response(options.mutateHtml ? options.mutateHtml(html) : html); }
    const parsed = new URL(url); assert.equal(parsed.origin, origin, 'D1 preflight never calls the configured legacy Google service');
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': options.cacheControl ?? 'private, no-store', ...(options.cors ? { 'Access-Control-Allow-Origin': options.cors } : {}) };
    if (parsed.pathname === '/api/sync/config') {
      if (options.legacyDiscovery) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
      if (options.discoveryOversize) return new Response(' '.repeat(4097), { headers });
      const trip = parsed.searchParams.get('trip'), value = { v: 1, ok: true, trip, services: { expenses: true, quiz: true, lunch: true, dinner: true }, capabilities: { registry: false, content: false, preferences: false, rates: true, weather: false } };
      return new Response(JSON.stringify(options.discovery ? options.discovery(value, parsed) : value), { status: options.discoveryStatus ?? 200, headers });
    }
    const trip = parsed.pathname.split('/')[3]; assert.ok(Object.hasOwn(model.trips, trip));
    if (parsed.pathname.endsWith('/quiz-catalog')) {
      if (options.catalogNull) return new Response('null', { headers });
      if (options.catalogOversize) return new Response(' '.repeat(524289), { headers });
      if (options.invalidLength) return new Response('{}', { headers: { ...headers, 'Content-Length': '-1' } });
      if (options.catalogInactive) return new Response('{"v":1,"ok":false,"error":"quiz_catalog_inactive"}', { status: 404, headers });
      if (options.catalogRedirect) return new Response('', { status: 302, headers: { ...headers, location: 'https://other.example/catalog' } });
      let value = d1Catalog(trip); if (options.catalog) value = options.catalog(value); const envelope = structuredClone(value); delete envelope.digest;
      value.digest = options.invalidDigest ? '0'.repeat(64) : catalogDigest(envelope); catalogs[trip] = value;
      return new Response(JSON.stringify(value), { headers });
    }
    if (options.resultRedirect) return new Response('', { status: 302, headers: { ...headers, location: origin + '/another/' } });
    assert.equal(parsed.pathname, '/api/trips/' + trip + '/quiz'); assert.equal(parsed.searchParams.get('v'), '2'); assert.equal(parsed.searchParams.get('trip'), trip);
    const catalog = catalogs[trip], data = catalog ? { sections: { overview: { ...model.trips[trip].sections.overview, quiz: catalog.quiz, participants: catalog.participants }, quiz: catalog.bank } } : model.trips[trip];
    const reply = { v: 2, ok: true, trip, catalog: contracts(trip, data).catalog, rows: [], history: [] };
    return new Response(JSON.stringify(options.results ? options.results(reply) : reply), { headers });
  };
  return { requests, run: () => check({ modelUrl, fetchImpl, ...(options.browserOrigin ? { origin: options.browserOrigin } : {}) }) };
}
async function main() {
  const passing = harness(undefined, undefined, { redirect: true });
  const originalTimeout = AbortSignal.timeout, probeBudgets = [];
  AbortSignal.timeout = function(ms) { probeBudgets.push(ms); return originalTimeout.call(this, ms); };
  let report;
  try { report = await passing.run(); } finally { AbortSignal.timeout = originalTimeout; }
  assert.equal(clientTimeoutMs, 60000, 'Preflight uses the timeout extracted from the actual client timer');
  assert.equal(report.clientTimeoutMs, clientTimeoutMs);
  assert.deepEqual(probeBudgets, [20000, 20000, 8000, 10000, clientTimeoutMs, 20000, 8000, 10000, clientTimeoutMs],
    'Each service redirect chain uses the actual client budget; model and HTML retain independent bounded reads');
  assert.equal(report.readyForSaveTest, true);
  assert.equal(report.writesPerformed, false);
  assert.equal(report.realSaveVerified, false);
  assert.equal(report.browserVerified, false);
  assert.equal(passing.requests.length, 11);
  assert.ok(passing.requests.some(request => request.url === origin + '/?trip=example'),
    'The root-owned trip is explicitly selected instead of checking the automatic home choice');
  assert.ok(!passing.requests.some(request => request.url === origin + '/'),
    'Quiz preflight must not depend on which trip is currently selected by home');
  for (const trip of report.trips) {
    assert.equal(trip.quizCount, 2, 'Archived themes must remain in catalog comparison');
    assert.equal(trip.redirectCount, 1);
    assert.equal(trip.catalogMatches, true);
    assert.equal(trip.feedConfigured, true);
    assert.equal(trip.clientMatches, true);
    assert.equal(trip.embeddedModelMatches, true);
  }
  assert.doesNotMatch(JSON.stringify(report), /Synthetic player|question-|Question bank|active-theme|retained-theme|user_content_key|script.google|"answers"|"rows"|fingerprint/,
    'Output contains only safe aggregate findings, never quizzes, results, URLs or personal content');

  const renderedModel = fixture();
  for (const trip of Object.values(renderedModel.trips)) Object.assign(trip, { days: [], sections: { ...trip.sections, route: {}, arrival: {} } });
  const rendered = [...renderPages(renderedModel, template).values()];
  assert.ok(rendered.every(html => !html.includes('/*EXPENSE_BUNDLE*/') && html.includes('function createExpenseRates()')));
  report = await harness(renderedModel, undefined, { mutateHtml: (_, trip) => rendered[renderedModel.registry.findIndex(entry => entry.key === trip)] }).run();
  assert.equal(report.readyForSaveTest, true, 'Actual rendered pages with all three inlined expense modules match the trusted client');
  assert.equal(inlineExpenseScripts(inlineExpenseScripts(template)), inlineExpenseScripts(template), 'Already inlined templates remain unchanged');
  const expenseScript = /(<script data-shared-expenses>)[\s\S]*?(<\/script>)/;
  for (const mutateHtml of [
    html => html.replace(expenseScript, '$1/*EXPENSE_BUNDLE*/$2'),
    html => html.replace('function createExpenseRates() {', 'function createExpenseRates() { /* stale expense module */'),
    html => html.replace(expenseScript, '$1throw Error("remote-expense-code-must-never-execute");$2')
  ]) {
    report = await harness(undefined, undefined, { mutateHtml }).run();
    assert.equal(report.readyForSaveTest, false);
    assert.ok(report.trips.every(trip => trip.findings.includes('served_client_mismatch') && trip.embeddedModelMatches),
      'Raw placeholders, stale expense modules and tampered expense scripts cannot pass the served-client check');
  }

  const missing = fixture();
  for (const data of Object.values(missing.trips)) { delete data.sections.overview.quiz.sync; delete data.sections.overview.dataFeed; }
  const old = harness(missing); report = await old.run();
  assert.equal(old.requests.length, 7, 'Browser-local builds check HTML/discovery/independent inactive catalog but cannot attempt a result read');
  assert.equal(report.readyForSaveTest, false);
  assert.ok(report.trips.every(trip => trip.findings.includes('quiz_sync_missing') && !trip.feedConfigured));

  for (const bad of [endpoint + '?token=private', endpoint.replace('https:', 'http:'), endpoint.replace('script.google.com', 'example.org'), endpoint.replace('/exec', '/dev')]) {
    const model = fixture();
    for (const data of Object.values(model.trips)) data.sections.overview.quiz.sync.endpoint = bad;
    const invalid = harness(model); report = await invalid.run();
    assert.equal(invalid.requests.length, 7);
    assert.ok(report.trips.every(trip => trip.findings.includes('quiz_sync_invalid')));
  }
  const unknownField = fixture();
  for (const data of Object.values(unknownField.trips)) data.sections.overview.quiz.sync.extra = 'private';
  assert.ok((await harness(unknownField).run()).trips.every(trip => trip.findings.includes('quiz_sync_invalid')));

  report = await harness(undefined, (reply, trip) => trip === 'example' ? { ...reply, catalog: reply.catalog.map((row, i) => i ? row : { ...row, fingerprint: 'stale' }) } : reply).run();
  assert.equal(report.readyForSaveTest, false);
  assert.deepEqual(report.trips[0].findings, ['quiz_catalog_mismatch']);
  assert.deepEqual(report.trips[1].findings, [], 'Every trip is checked independently');
  for (const change of [reply => ({ ...reply, catalog: reply.catalog.slice(0, 1) }), reply => ({ ...reply, catalog: [reply.catalog[0], reply.catalog[0]] })]) {
    assert.ok((await harness(undefined, change).run()).trips.every(trip => trip.findings.includes('quiz_catalog_mismatch')));
  }
  for (const change of [reply => ({ ...reply, v: 1 }), reply => ({ ...reply, unexpected: 'private' }), reply => ({ ...reply, trip: 'wrong' }),
    reply => ({ ...reply, rows: [{ player: 'private-person', score: 10 }] }), reply => ({ ...reply, ack: {} }),
    () => ({ v: 2, ok: false, error: 'not_configured' })]) {
    assert.ok((await harness(undefined, change).run()).trips.every(trip => trip.findings.includes('quiz_service_invalid_reply')));
  }
  for (const options of [{ cors: null }, { cors: 'https://different.example' }, { redirect: true, redirectCors: null }]) {
    const blocked = await harness(undefined, undefined, options).run();
    assert.equal(blocked.readyForSaveTest, false);
    assert.ok(blocked.trips.every(trip => trip.findings.includes('quiz_cors_missing_or_mismatched')));
  }
  assert.equal((await harness(undefined, undefined, { cors: origin }).run()).readyForSaveTest, true);
  report = await harness(undefined, undefined, { redirect: true, cors: origin }).run();
  assert.equal(report.readyForSaveTest, false);
  assert.ok(report.trips.every(trip => trip.findings.includes('quiz_cors_missing_or_mismatched')),
    'The original application Origin cannot authorize a final response after a cross-origin redirect taints Origin');
  assert.equal((await harness(undefined, undefined, { redirect: true, cors: 'null' }).run()).readyForSaveTest, true,
    'An explicitly allowed opaque Origin matches the redirected browser request');
  const chainedModel = fixture();
  report = await check({ modelUrl, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET');
    if (url === modelUrl) return response(chainedModel);
    const discovery = legacyDiscovery(url); if (discovery) return discovery;
    const page = chainedModel.registry.find(entry => pageURL(entry) === url);
    if (page) return new Response(htmlPage(chainedModel, page.key));
    const parsed = new URL(url), trip = parsed.searchParams.get('trip'), hop = Number(parsed.searchParams.get('hop') || 0);
    assert.equal(init.headers.Origin, hop < 2 ? origin : 'null',
      'Same-origin redirects preserve the effective Origin, and opaque Origin persists after taint');
    const cors = hop < 2 ? origin : 'null';
    if (hop < 3) {
      const next = new URL(hop === 0 ? endpoint : redirect);
      next.searchParams.set('trip', trip); next.searchParams.set('hop', hop + 1);
      return response(null, { status: 302, location: next.href, cors });
    }
    return response({ v: 2, ok: true, trip, catalog: contracts(trip, chainedModel.trips[trip]).catalog, rows: [] }, { cors });
  } });
  assert.equal(report.readyForSaveTest, true);
  assert.ok(report.trips.every(trip => trip.redirectCount === 3));

  const noFeed = fixture();
  for (const data of Object.values(noFeed.trips)) delete data.sections.overview.dataFeed;
  report = await harness(noFeed).run();
  assert.equal(report.readyForSaveTest, true, 'Feed readiness is reported separately from quiz readiness');
  assert.ok(report.trips.every(trip => trip.feedConfigured === false));
  const broken = fixture();
  for (const data of Object.values(broken.trips)) data.sections.overview.quiz.themes[0].questionIds[0] = 'unknown';
  assert.ok((await harness(broken).run()).trips.every(trip => trip.findings.includes('invalid_quiz_model')));

  for (const model of [{}, { trips: [] }, { trips: {} }, { trips: { 'private-person@example.com': {} } }]) {
    report = await harness(model).run();
    assert.deepEqual(report.findings, ['invalid_trip_model']);
    assert.doesNotMatch(JSON.stringify(report), /private-person/);
  }
  for (const change of [model => delete model.registry, model => model.registry.push({ key: 'unknown', href: '/unknown/' }),
    model => model.registry[1] = { key: 'example', href: '/another/' }, model => model.registry[1].href = '/',
    ...['https://other.example/', '//other.example/', '/../private/', '/%2e%2e/private/', '/another/?trip=example', '/another/#fragment', '/another\\private/'].map(href => model => { model.registry[1].href = href; })]) {
    const model = fixture(); change(model);
    const invalid = harness(model); report = await invalid.run();
    assert.deepEqual(report.findings, ['invalid_trip_registry']);
    assert.equal(invalid.requests.length, 1, 'Invalid registry routes must never be requested');
  }
  report = await harness(undefined, undefined, { mutateHtml: html => html.replace('function quizSyncContext(){', 'function quizSyncContext(){return null;') }).run();
  assert.equal(report.readyForSaveTest, false);
  assert.ok(report.trips.every(trip => trip.findings.includes('served_client_mismatch') && trip.embeddedModelMatches), 'New JSON cannot bless stale HTML client code');
  report = await harness(undefined, undefined, { mutateHtml: html => html.replace('<script>\n', '<script>\nthrow Error("remote-code-must-never-execute");\n') }).run();
  assert.ok(report.trips.every(trip => trip.findings.includes('served_client_mismatch')), 'Remote scripts are compared as inert strings, never executed');
  report = await harness(undefined, undefined, { mutateHtml: html => html.replace('</body>', '<script src="https://other.example/script.js"></script></body>') }).run();
  assert.ok(report.trips.every(trip => trip.findings.includes('served_client_mismatch')), 'Unexpected external scripts cannot override reviewed client unnoticed');
  const staleEmbedded = fixture();
  for (const data of Object.values(staleEmbedded.trips)) delete data.sections.overview.quiz.sync;
  report = await harness(undefined, undefined, { embeddedModel: staleEmbedded }).run();
  assert.ok(report.trips.every(trip => trip.findings.includes('embedded_quiz_model_mismatch') && trip.clientMatches));
  const changedQuestion = fixture();
  changedQuestion.trips.another.sections.overview.quiz.questions[0].answer = 3;
  report = await harness(undefined, undefined, { embeddedModel: changedQuestion }).run();
  assert.deepEqual(report.trips[0].findings, []);
  assert.deepEqual(report.trips[1].findings, ['embedded_quiz_model_mismatch']);
  const shallowReorder = Object.fromEntries(Object.entries(fixture()).reverse());
  assert.equal((await harness(undefined, undefined, { embeddedModel: shallowReorder }).run()).readyForSaveTest, true,
    'Equivalent embedded JSON root property order is not a false mismatch');
  const reorder = value => Array.isArray(value) ? value.map(reorder) : value && typeof value === 'object' ?
    Object.fromEntries(Object.keys(value).reverse().map(key => [key, reorder(value[key])])) : value;
  report = await harness(undefined, undefined, { embeddedModel: reorder(fixture()) }).run();
  assert.ok(report.trips.every(trip => trip.embeddedModelMatches && trip.findings.includes('quiz_catalog_mismatch')),
    'Fingerprint-sensitive question object order must be tested from actual embedded data, not blessed using trips.json');
  for (const mutateHtml of [html => html.replace('id="trip-data"', 'id="other-data"'),
    html => html.replace('type="application/json"', 'type="text/javascript"'),
    html => html.replace('<script id="trip-data"', '<script id="trip-data" type="application/json">{}</script><script id="trip-data"')]) {
    assert.ok((await harness(undefined, undefined, { mutateHtml }).run()).trips.every(trip => trip.findings.includes('embedded_quiz_model_mismatch')));
  }
  report = await harness(undefined, undefined, { mutateHtml: html => html.replace(/data-trip="[^"]+"/, 'data-trip="wrong"') }).run();
  assert.ok(report.trips.every(trip => trip.findings.includes('page_trip_mismatch')));
  report = await check({ modelUrl, fetchImpl: async () => { throw Error('private network details'); } });
  assert.deepEqual(report.findings, ['model_request_failed']);
  assert.doesNotMatch(JSON.stringify(report), /private network/);

  for (const location of ['https://evil.example/collect', 'https://accounts.google.com/login']) {
    let calls = 0;
    const fetchImpl = async (url, init) => {
      calls++; assert.equal(init.method, 'GET');
      if (url === modelUrl) return response(fixture());
      const discovery = legacyDiscovery(url); if (discovery) return discovery;
      if (url === origin + '/?trip=example') return new Response(htmlPage(fixture(), 'example'));
      if (url === origin + '/another/') return new Response(htmlPage(fixture(), 'another'));
      return response(null, { status: 302, location });
    };
    report = await check({ modelUrl, fetchImpl });
    assert.equal(calls, 9, 'Untrusted or login redirects are never requested');
    assert.ok(report.trips.every(trip => trip.findings.includes('quiz_service_request_failed')));
  }
  let redirects = 0;
  report = await check({ modelUrl, fetchImpl: async url => {
    if (url === modelUrl) return response(fixture());
    const discovery = legacyDiscovery(url); if (discovery) return discovery;
    if (url === origin + '/?trip=example') return new Response(htmlPage(fixture(), 'example'));
    if (url === origin + '/another/') return new Response(htmlPage(fixture(), 'another'));
    redirects++; return response(null, { status: 302, location: redirect });
  } });
  assert.equal(redirects, 12, 'Redirect loops are bounded for each trip');
  assert.ok(report.trips.every(trip => trip.findings.includes('quiz_service_request_failed')));
  for (const bad of ['http://example.org/trips.json', modelUrl + '?token=private', 'https://person:secret@example.org/trips.json', modelUrl + '#fragment']) {
    await assert.rejects(() => check({ modelUrl: bad, fetchImpl: () => assert.fail('Invalid URL must not be fetched') }));
  }
  const d1 = d1Harness(); report = await d1.run();
  assert.equal(report.readyForSaveTest, true, JSON.stringify(report));
  assert.ok(report.trips.every(trip => trip.authority === 'd1-catalog' && trip.quizConfigured && trip.quizCount === 6 && trip.catalogMatches && trip.serviceProtocolValid && trip.corsAllowed));
  assert.equal(d1.requests.length, 11, 'Each trip checks its actual HTML, v3 and legacy v2 discovery, independent catalog and results');
  assert.ok(d1.requests.every(request => new URL(request.url).origin === origin));
  assert.doesNotMatch(JSON.stringify(report), /Catalog participant|catalog-question|catalog-theme|beta|"rows"|fingerprint|https?:/,
    'D1 reports only aggregate findings, never catalog contents, personal results, fingerprints or endpoints');
  assert.equal(report.writesPerformed, false); assert.equal(report.realSaveVerified, false); assert.equal(report.browserVerified, false);
  report = await d1Harness({ mutateHtml: html => html.replace('function createExpenseRates() {', 'function createExpenseRates() { /* unrelated module release */') }).run();
  assert.equal(report.readyForSaveTest, false, 'D1 routing keeps exact inert full-script parity; unrelated served code changes need the matching trusted checkout');
  assert.ok(report.trips.every(trip => trip.findings.includes('served_client_mismatch')));
  const optimize = require('../scripts/optimize-browser-page.cjs').optimizeBrowserPage;
  report = await d1Harness({ mutateHtml: optimize }).run();
  assert.equal(report.readyForSaveTest, true, 'Optimized publisher retains exact locally-derived full-script parity');
  report = await d1Harness({ mutateHtml: html => optimize(html).replace('<script>', '<script>/* foreign code */') }).run();
  assert.equal(report.readyForSaveTest, false, 'Even a comment added to an optimized script is an untrusted release');
  report = await d1Harness({ mutateHtml: html => html.replace(/<script>[\s\S]*?<\/script>/, tag => optimize(tag)) }).run();
  assert.equal(report.readyForSaveTest, false, 'Mixed readable/optimized script sequences are not a supported publication');
  const legacyDiscoveryNativeCatalog = d1Harness({ legacyDiscovery: true });
  report = await legacyDiscoveryNativeCatalog.run();
  assert.equal(report.readyForSaveTest, true, 'Independent active D1 catalog overrides accepted HTML404 discovery exactly as the served browser does');
  assert.ok(report.trips.every(trip => trip.authority === 'd1-catalog' && trip.catalogMatches && trip.serviceProtocolValid));
  assert.equal(legacyDiscoveryNativeCatalog.requests.filter(request => new URL(request.url).pathname.endsWith('/quiz-catalog')).length, 2);
  assert.ok(legacyDiscoveryNativeCatalog.requests.every(request => new URL(request.url).origin === origin), 'HTML404 discovery cannot send active D1 catalog results to Google');
  for (const options of [{ invalidDigest: true }, { catalogRedirect: true }, { catalogOversize: true }, { catalogNull: true }]) {
    const deniedCatalog = d1Harness({ legacyDiscovery: true, ...options }); report = await deniedCatalog.run();
    assert.equal(report.readyForSaveTest, false);
    assert.ok(deniedCatalog.requests.every(request => new URL(request.url).origin === origin), 'A denied/invalid catalog never silently falls back after HTML404 discovery');
  }
  const oldEmbedded = fixture();
  report = await d1Harness({ embeddedModel: oldEmbedded }).run();
  assert.equal(report.readyForSaveTest, false, 'D1 catalog replacement does not conceal stale embedded HTML versus the served static model');
  assert.ok(report.trips.every(trip => trip.findings.includes('embedded_quiz_model_mismatch')));
  for (const mutateHtml of [html => html.replace('function quizSyncDecode(data,context,payload,hash){', 'function quizSyncDecode(data,context,payload,hash){ /* stale decoder */'),
    html => html.replace('async function decodeQuizCatalog(value,tripKey){', 'async function decodeQuizCatalog(value,tripKey){ /* stale catalog */'),
    html => html.replace('function appSyncRoute(tripKey,service){', 'function appSyncRoute(tripKey,service){ /* wrong routing */'),
    html => html.replace('function quizPrimary(){', 'function quizPrimary(){return null;}\nfunction quizPrimary(){'),
    html => html.replace('</body>', '<script src="https://other.example/override.js"></script></body>'),
    html => html.replace('</body>', '<script>function quizSyncDecode(){}</script></body>')]) {
    report = await d1Harness({ mutateHtml }).run(); assert.equal(report.readyForSaveTest, false); assert.ok(report.trips.every(trip => trip.findings.includes('served_client_mismatch')));
  }
  for (const options of [{ invalidDigest: true }, { catalog: value => ({ ...value, trip: 'wrong' }) },
    { catalog: value => ({ ...value, participants: [value.participants[0], value.participants[0]] }) },
    { catalog: value => { value.quiz.questions[0].answer = 4; return value; } },
    { catalog: value => ({ ...value, unexpected: true }) }]) {
    report = await d1Harness(options).run(); assert.equal(report.readyForSaveTest, false); assert.ok(report.trips.every(trip => trip.findings.includes('invalid_quiz_model')));
  }
  for (const results of [value => ({ ...value, catalog: value.catalog.slice(1) }), value => ({ ...value, catalog: value.catalog.map(item => ({ ...item, fingerprint: 'stale' })) })]) {
    report = await d1Harness({ results }).run(); assert.ok(report.trips.every(trip => trip.findings.includes('quiz_catalog_mismatch')));
  }
  for (const results of [value => ({ ...value, v: 1 }), value => ({ ...value, ack: {} }), value => ({ ...value, trip: 'wrong' }), value => ({ ...value, rows: [{ player: 'alpha' }] })]) {
    report = await d1Harness({ results }).run(); assert.ok(report.trips.every(trip => trip.findings.includes('quiz_service_invalid_reply')));
  }
  for (const runtime of [false, true]) {
    report = await d1Harness({ discovery: value => ({ ...value, capabilities: { ...value.capabilities, runtime } }) }).run();
    assert.equal(report.readyForSaveTest, true, 'The actual client accepts the optional native whole-trip runtime capability');
    assert.ok(report.trips.every(trip => trip.authority === 'd1-catalog'));
  }
  const scheduleCapability = trip => ({v:1,mode:'active',endpoint:'/api/trips/'+trip+'/schedule',ids:['synthetic-attraction']});
  report = await d1Harness({ discovery: value => ({...value,capabilities:{...value.capabilities,runtime:true,schedule:scheduleCapability(value.trip)}}) }).run();
  assert.equal(report.readyForSaveTest,true,'The live browser accepts a typed native skip/Revert capability alongside quiz discovery');
  const timingCapability = trip => ({...scheduleCapability(trip),v:2,time:{v:1,ids:['synthetic-attraction'],maxOperations:16,choices:true,preview:true,undo:true}});
  const negotiated = d1Harness({discovery:(value,url)=>({...value,capabilities:{...value.capabilities,runtime:true,schedule:url.searchParams.get('v')==='3'?timingCapability(value.trip):scheduleCapability(value.trip)}})});
  report = await negotiated.run();assert.equal(report.readyForSaveTest,true,'v3 timing negotiates independently while old v2 clients retain exact v1');
  assert(negotiated.requests.some(request=>new URL(request.url).pathname==='/api/sync/config'&&new URL(request.url).searchParams.get('v')==='3'));assert(negotiated.requests.some(request=>new URL(request.url).pathname==='/api/sync/config'&&new URL(request.url).searchParams.get('v')==='2'));
  report = await d1Harness({discovery:value=>({...value,capabilities:{...value.capabilities,runtime:true,schedule:timingCapability(value.trip)}})}).run();assert.equal(report.readyForSaveTest,false,'A server leaking the v2 timing capability to legacy v2 discovery fails the prerequisite check');
  for(const change of [s=>true,s=>null,s=>({...s,v:2}),s=>({...s,mode:'inactive'}),s=>({...s,endpoint:'/api/trips/wrong/schedule'}),s=>({...s,endpoint:'https://foreign.invalid/schedule'}),s=>({...s,ids:[]}),s=>({...s,ids:['same','same']}),s=>({...s,ids:['bad_id']}),s=>({...s,extra:true})]){
    report = await d1Harness({ discovery: value => ({...value,capabilities:{...value.capabilities,runtime:true,schedule:change(scheduleCapability(value.trip))}}) }).run();
    assert.equal(report.readyForSaveTest,false,'Malformed scheduling metadata still blocks discovery; no legacy fallback');
    assert.ok(report.trips.every(trip=>trip.findings.includes('quiz_discovery_request_failed')));
  }
  for (const options of [{ discovery: value => ({ ...value, capabilities: { ...value.capabilities, runtime: 'active' } }) },
    { discovery: value => ({ ...value, capabilities: { ...value.capabilities, booking: true } }) },
    { discovery: value => ({ ...value, unexpected: true }) }, { discovery: value => ({ ...value, services: { quiz: true } }) },
    { discoveryStatus: 404 }, { discoveryOversize: true }, { catalogOversize: true }, { invalidLength: true }, { catalogRedirect: true }, { resultRedirect: true }, { cacheControl: 'public, max-age=60' }]) {
    const invalid = d1Harness(options); report = await invalid.run(); assert.equal(report.readyForSaveTest, false);
    assert.ok(invalid.requests.every(request => new URL(request.url).origin === origin), 'A discovery/catalog error cannot trigger a legacy fallback or untrusted redirect');
  }
  report = await d1Harness({ browserOrigin: 'https://viewer.example' }).run();
  assert.ok(report.trips.every(trip => trip.findings.includes('quiz_cors_missing_or_mismatched')));
  assert.equal((await d1Harness({ browserOrigin: 'https://viewer.example', cors: 'https://viewer.example' }).run()).readyForSaveTest, true);
  report = await d1Harness({ catalogInactive: true }).run();
  assert.equal(report.readyForSaveTest, true, 'Activated D1 results can still use the verified embedded catalog before the separate catalog cutover');
  assert.ok(report.trips.every(trip => trip.authority === 'd1-results' && trip.quizCount === 2));
  const inactive = harness();
  report = await check({ modelUrl, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET');
    const parsed = new URL(url);
    if (parsed.pathname === '/api/sync/config') return response({ v: 1, ok: true, trip: parsed.searchParams.get('trip'), services: { expenses: false, quiz: false, lunch: false, dinner: false } });
    if (parsed.pathname.endsWith('/quiz-catalog')) return new Response('{"v":1,"ok":false,"error":"quiz_catalog_inactive"}', { status: 404 });
    return inactive.fetchImpl(url, init);
  } });
  assert.equal(report.readyForSaveTest, true, 'Explicit inactive discovery/catalog preserve the configured legacy Google path');
  assert.ok(report.trips.every(trip => trip.authority === 'legacy'));
  assert.ok(inactive.requests.some(request => new URL(request.url).hostname === 'script.google.com'));
  console.log('Quiz client preflight passed: served HTML runtime and inert model parity, safe Registry routes, actual renderer/service contracts, every trip/theme including archived/epoch catalogs, strict v2 replies, bounded trusted redirects/CORS and GET-only/no-write semantics.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
