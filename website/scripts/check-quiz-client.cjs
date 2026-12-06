// Read-only checks of the served trip model and its actual quiz service.
// This is a prerequisite check, never evidence of a browser save or Sheet write.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { inlineExpenseScripts } = require('./import-website-data.cjs');

const ENDPOINT = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
const ID = /^[a-z][a-z0-9-]{0,79}$/;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '../quiz-sync/Code.gs'), 'utf8');
function clientFunction(name) {
  const source = template.match(new RegExp('^(?:async )?function ' + name + '\\([^]*?^\\}', 'm'))?.[0];
  if (!source) throw Error('client_contract_unavailable');
  return source;
}
const clientSource = ['quizVersions', 'quizFingerprint', 'quizSyncDecode'].map(clientFunction).join('\n');
// Derive the probe budget from the actual trusted client timer, not a separate
// timeout that could accept a reply after the browser has already aborted.
const clientRequest = clientFunction('quizSyncRequest');
const clientTimeoutMs = Number(clientRequest.match(/const timeoutMs=(\d+),controller=new AbortController\(\),timer=setTimeout\(\(\)=>controller\.abort\(\),timeoutMs\);/)?.[1]);
if (!Number.isSafeInteger(clientTimeoutMs) || clientTimeoutMs <= 0 || clientTimeoutMs > 120000) throw Error('client_transport_contract_unavailable');
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const canonical = value => JSON.stringify(value, (_, item) => object(item) ?
  Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
function scripts(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map(([, attributes, content]) => ({ attributes, content }));
}
const trustedScripts = scripts(inlineExpenseScripts(template)).filter(script => !/\bid\s*=\s*["']trip-data["']/i.test(script.attributes));
function pageTargets(model, target) {
  if (!Array.isArray(model.registry) || model.registry.length !== Object.keys(model.trips).length) throw Error('invalid_registry');
  const routes = new Map(), used = new Set();
  for (const entry of model.registry) {
    if (!object(entry) || !ID.test(entry.key ?? '') || !Object.hasOwn(model.trips, entry.key) || routes.has(entry.key) ||
        typeof entry.href !== 'string' || !/^\/(?:[a-z][a-z0-9-]*\/)*$/.test(entry.href) || used.has(entry.href)) throw Error('invalid_registry');
    const url = new URL(entry.href, target);
    if (url.origin !== target.origin) throw Error('invalid_registry');
    // Home selects the current/next trip; pin its registered owner when
    // checking that trip's actual client and quiz configuration.
    if (entry.href === '/') url.searchParams.set('trip', entry.key);
    routes.set(entry.key, url); used.add(entry.href);
  }
  return routes;
}
function quizModel(trip) {
  const overview = trip?.sections?.overview;
  return { quiz: overview?.quiz, participants: overview?.participants, dataFeed: overview?.dataFeed, banks: trip?.sections?.quiz };
}
function checkPage(html, trip, data, route, target) {
  const body = html.match(/<body\b([^>]*)>/i)?.[1] ?? '';
  const bodyTrips = [...body.matchAll(/\bdata-trip\s*=\s*(["'])(.*?)\1/gi)];
  if (bodyTrips.length !== 1 || bodyTrips[0][2] !== trip) throw Error('page_trip_mismatch');
  const allScripts = scripts(html), inert = allScripts.filter(script => /\bid\s*=\s*["']trip-data["']/i.test(script.attributes));
  const clientMatches = canonical(allScripts.filter(script => !inert.includes(script))) === canonical(trustedScripts);
  let embeddedModelMatches = false, embeddedTrip;
  if (inert.length === 1 && /^\s+id=["']trip-data["']\s+type=["']application\/json["']\s*$/i.test(inert[0].attributes)) {
    try {
      const embedded = JSON.parse(inert[0].content), routes = pageTargets(embedded, target);
      embeddedModelMatches = routes.get(trip)?.href === route.href &&
        canonical(quizModel(embedded.trips[trip])) === canonical(quizModel(data));
      if (embeddedModelMatches) embeddedTrip = embedded.trips[trip];
    } catch (_) { /* Invalid inert JSON is a mismatch; never execute remote code. */ }
  }
  return { clientMatches, embeddedModelMatches, embeddedTrip };
}

function modelTarget(value) {
  const url = new URL(value);
  if (url.username || url.password || url.hash || url.search ||
      !(url.protocol === 'https:' || url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) throw Error('invalid_model_url');
  return url;
}
function originTarget(value) {
  const url = modelTarget(value);
  if (url.pathname !== '/') throw Error('invalid_origin');
  return url.origin;
}
function allowedServiceURL(url) {
  return url.protocol === 'https:' && !url.username && !url.password && !url.hash &&
    (url.hostname === 'script.google.com' && /^\/macros\//.test(url.pathname) ||
      url.hostname === 'script.googleusercontent.com' && url.pathname === '/macros/echo');
}
async function readResponse(target, { fetchImpl, origin, service = false }) {
  const signal = AbortSignal.timeout(service ? clientTimeoutMs : 20000);
  let url = new URL(target), redirects = 0, corsAllowed = true, effectiveOrigin = origin;
  while (true) {
    const response = await fetchImpl(url.href, {
      method: 'GET', redirect: 'manual', credentials: 'omit', cache: 'no-store', signal,
      headers: effectiveOrigin ? { Origin: effectiveOrigin } : {}
    });
    if (service) {
      const allow = response.headers.get('access-control-allow-origin');
      corsAllowed &&= allow === '*' || allow === effectiveOrigin;
    }
    if (REDIRECTS.has(response.status)) {
      if (++redirects > 5 || !response.headers.get('location')) throw Error('redirect_failed');
      const next = new URL(response.headers.get('location'), url);
      if (service ? !allowedServiceURL(next) : next.origin !== new URL(target).origin) throw Error('redirect_failed');
      // Fetch taints the request origin after a cross-origin continuation when
      // the previous request was already cross-origin to the application.
      // Preserve the opaque origin on later hops; do not bless ACAO that only
      // echoes the application's original origin after Google's redirect.
      if (service && next.origin !== url.origin && effectiveOrigin !== url.origin) effectiveOrigin = 'null';
      url = next;
      continue;
    }
    if (!response.ok) throw Error('http_error');
    const limit = service ? 1024 * 1024 : 16 * 1024 * 1024;
    if (Number(response.headers.get('content-length')) > limit) throw Error('response_too_large');
    // Bound streamed bodies as well as declared lengths; never retain result data.
    let content;
    if (response.body?.getReader) {
      const reader = response.body.getReader(), chunks = [];
      let size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > limit) throw Error('response_too_large');
          chunks.push(Buffer.from(value));
        }
        content = Buffer.concat(chunks).toString('utf8');
      } finally { await reader.cancel().catch(() => {}); }
    } else {
      content = await response.text();
      if (Buffer.byteLength(content) > limit) throw Error('response_too_large');
    }
    return { content, corsAllowed, redirects };
  }
}
async function readJSON(target, options) {
  const response = await readResponse(target, options);
  return { ...response, data: JSON.parse(response.content) };
}

// Use the actual renderer projection/decoder and actual service fingerprint code.
// Only trusted repository code is evaluated; model/response data never becomes code.
function contracts(trip, data) {
  const scope = vm.createContext({ tripData: data, model: data, trip,
    SpreadsheetApp: { openById: () => ({}) },
    tableCatalog_: () => ({ sections: data.sections }) });
  vm.runInContext(server + '\n' + clientSource + '\n' +
    'qTripIdentity = () => ({canonical: trip, workbook: trip, ids: [trip]});\n' +
    'const clientQuizzes = quizVersions(true);\n' +
    'const serviceCatalog = qCatalog(trip);\n' +
    'const context = {trip, players: serviceCatalog.players, quizzes: clientQuizzes};\n' +
    'const clientCatalog = clientQuizzes.map(quiz => ({id: quiz.id, fingerprint: quizFingerprint(quiz)}));\n' +
    'const expectedCatalog = serviceCatalog.quizzes.map(quiz => ({id: quiz.id, fingerprint: qFingerprint(quiz)}));', scope, { timeout: 1000 });
  const result = vm.runInContext('JSON.stringify({clientCatalog,expectedCatalog})', scope, { timeout: 1000 });
  const { clientCatalog, expectedCatalog } = JSON.parse(result);
  if (JSON.stringify(clientCatalog) !== JSON.stringify(expectedCatalog)) throw Error('client_service_contract_mismatch');
  return { catalog: clientCatalog, decode(reply) {
    scope.reply = reply;
    vm.runInContext('quizSyncDecode(reply, context)', scope, { timeout: 1000 });
    delete scope.reply;
  } };
}

async function check({ modelUrl, origin, fetchImpl = fetch }) {
  const target = modelTarget(modelUrl), browserOrigin = originTarget(origin ?? target.origin);
  const report = { v: 1, checkedAt: new Date().toISOString(), clientTimeoutMs, readyForSaveTest: false,
    writesPerformed: false, realSaveVerified: false, browserVerified: false, trips: [], findings: [] };
  let model;
  try { model = (await readJSON(target, { fetchImpl })).data; }
  catch (_) { report.findings.push('model_request_failed'); return report; }
  if (!model?.trips || typeof model.trips !== 'object' || Array.isArray(model.trips) ||
      !Object.keys(model.trips).length || Object.keys(model.trips).length > 100 || Object.keys(model.trips).some(key => !ID.test(key))) {
    report.findings.push('invalid_trip_model'); return report;
  }
  let routes;
  try { routes = pageTargets(model, target); }
  catch (_) { report.findings.push('invalid_trip_registry'); return report; }
  for (const [trip, data] of Object.entries(model.trips)) {
    const overview = data?.sections?.overview;
    const result = { trip, quizConfigured: false, feedConfigured: ENDPOINT.test(overview?.dataFeed?.endpoint ?? ''),
      quizCount: 0, clientMatches: false, embeddedModelMatches: false,
      catalogMatches: false, serviceProtocolValid: false, corsAllowed: false, redirectCount: 0, findings: [] };
    report.trips.push(result);
    let clientData = data;
    try {
      const page = await readResponse(routes.get(trip), { fetchImpl });
      const { embeddedTrip, ...checks } = checkPage(page.content, trip, data, routes.get(trip), target);
      Object.assign(result, checks);
      if (embeddedTrip) clientData = embeddedTrip;
      if (!result.clientMatches) result.findings.push('served_client_mismatch');
      if (!result.embeddedModelMatches) result.findings.push('embedded_quiz_model_mismatch');
    } catch (error) {
      result.findings.push(error.message === 'page_trip_mismatch' ? 'page_trip_mismatch' : 'page_request_failed');
    }
    const endpoint = overview?.quiz?.sync?.endpoint;
    const sync = overview?.quiz?.sync;
    if (!sync || typeof sync !== 'object' || Array.isArray(sync) || Object.keys(sync).length !== 1 || !ENDPOINT.test(endpoint ?? '')) {
      result.findings.push(endpoint === undefined ? 'quiz_sync_missing' : 'quiz_sync_invalid'); continue;
    }
    result.quizConfigured = true;
    let contract;
    try { contract = contracts(trip, clientData); result.quizCount = contract.catalog.length; }
    catch (_) { result.findings.push('invalid_quiz_model'); continue; }
    const url = new URL(endpoint); url.searchParams.set('v', '2'); url.searchParams.set('trip', trip);
    let reply;
    try { reply = await readJSON(url, { fetchImpl, origin: browserOrigin, service: true }); }
    catch (_) { result.findings.push('quiz_service_request_failed'); continue; }
    result.redirectCount = reply.redirects;
    result.corsAllowed = reply.corsAllowed;
    if (!result.corsAllowed) result.findings.push('quiz_cors_missing_or_mismatched');
    try {
      contract.decode(reply.data);
      result.serviceProtocolValid = true;
      result.catalogMatches = true;
    } catch (error) {
      result.findings.push(error.message === 'source_changed' ? 'quiz_catalog_mismatch' : 'quiz_service_invalid_reply');
    }
  }
  report.readyForSaveTest = report.trips.every(trip => trip.findings.length === 0);
  return report;
}

async function main(args) {
  if (args.length !== 1 && !(args.length === 3 && args[1] === '--origin')) throw Error('invalid_arguments');
  return check({ modelUrl: args[0], origin: args[2] });
}
if (require.main === module) main(process.argv.slice(2)).then(report => {
  console.log(JSON.stringify(report, null, 2));
  if (!report.readyForSaveTest) process.exitCode = 1;
}).catch(() => {
  console.error('Quiz client preflight failed: invalid arguments or unavailable contract. No private values printed.');
  process.exitCode = 1;
});
module.exports = { check, contracts, clientTimeoutMs };
