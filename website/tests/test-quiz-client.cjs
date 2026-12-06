const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
function harness(model = fixture(), mutateReply = value => value, options = {}) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    assert.equal(init.method, 'GET', 'Preflight is read-only');
    assert.equal(init.body, undefined, 'No answers or personal result writes');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'manual');
    if (url === modelUrl) return response(model);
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
async function main() {
  const passing = harness(undefined, undefined, { redirect: true });
  const originalTimeout = AbortSignal.timeout, probeBudgets = [];
  AbortSignal.timeout = function(ms) { probeBudgets.push(ms); return originalTimeout.call(this, ms); };
  let report;
  try { report = await passing.run(); } finally { AbortSignal.timeout = originalTimeout; }
  assert.equal(clientTimeoutMs, 60000, 'Preflight uses the timeout extracted from the actual client timer');
  assert.equal(report.clientTimeoutMs, clientTimeoutMs);
  assert.deepEqual(probeBudgets, [20000, 20000, clientTimeoutMs, 20000, clientTimeoutMs],
    'Each service redirect chain uses the actual client budget; model and HTML retain independent bounded reads');
  assert.equal(report.readyForSaveTest, true);
  assert.equal(report.writesPerformed, false);
  assert.equal(report.realSaveVerified, false);
  assert.equal(report.browserVerified, false);
  assert.equal(passing.requests.length, 7);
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
  assert.equal(old.requests.length, 3, 'Browser-local builds check HTML but cannot attempt a service read');
  assert.equal(report.readyForSaveTest, false);
  assert.ok(report.trips.every(trip => trip.findings.includes('quiz_sync_missing') && !trip.feedConfigured));

  for (const bad of [endpoint + '?token=private', endpoint.replace('https:', 'http:'), endpoint.replace('script.google.com', 'example.org'), endpoint.replace('/exec', '/dev')]) {
    const model = fixture();
    for (const data of Object.values(model.trips)) data.sections.overview.quiz.sync.endpoint = bad;
    const invalid = harness(model); report = await invalid.run();
    assert.equal(invalid.requests.length, 3);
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
      if (url === origin + '/?trip=example') return new Response(htmlPage(fixture(), 'example'));
      if (url === origin + '/another/') return new Response(htmlPage(fixture(), 'another'));
      return response(null, { status: 302, location });
    };
    report = await check({ modelUrl, fetchImpl });
    assert.equal(calls, 5, 'Untrusted or login redirects are never requested');
    assert.ok(report.trips.every(trip => trip.findings.includes('quiz_service_request_failed')));
  }
  let redirects = 0;
  report = await check({ modelUrl, fetchImpl: async url => {
    if (url === modelUrl) return response(fixture());
    if (url === origin + '/?trip=example') return new Response(htmlPage(fixture(), 'example'));
    if (url === origin + '/another/') return new Response(htmlPage(fixture(), 'another'));
    redirects++; return response(null, { status: 302, location: redirect });
  } });
  assert.equal(redirects, 12, 'Redirect loops are bounded for each trip');
  assert.ok(report.trips.every(trip => trip.findings.includes('quiz_service_request_failed')));
  for (const bad of ['http://example.org/trips.json', modelUrl + '?token=private', 'https://person:secret@example.org/trips.json', modelUrl + '#fragment']) {
    await assert.rejects(() => check({ modelUrl: bad, fetchImpl: () => assert.fail('Invalid URL must not be fetched') }));
  }
  console.log('Quiz client preflight passed: served HTML runtime and inert model parity, safe Registry routes, actual renderer/service contracts, every trip/theme including archived/epoch catalogs, strict v2 replies, bounded trusted redirects/CORS and GET-only/no-write semantics.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
