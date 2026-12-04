// Standalone Google Apps Script. Configure QUIZ_TRIPS in Script Properties.
// Only the fixed Quiz Results tab is writable. No OAuth token reaches the client.
const QUIZ_HEADERS = ['Trip ID', 'Player ID', 'Quiz ID', 'Fingerprint', 'Attempt ID', 'Revision', 'Answered', 'Complete', 'Score', 'Updated at', 'Payload hash'];
const QUIZ_RESULTS_TAB = 'Quiz Results';
const QUIZ_MAX_ROWS = 2000;

function qFail(code) { throw new Error(code); }
function qObject(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) qFail('invalid_request');
}
function qId(value) { return typeof value === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(value); }
function qTrips() {
  const registered=typeof resultRegistryTrips_==='function'?resultRegistryTrips_('quiz'):undefined;
  const trips = registered===undefined?JSON.parse(PropertiesService.getScriptProperties().getProperty('QUIZ_TRIPS') || '{}'):registered;
  if (!trips || Array.isArray(trips) || typeof trips !== 'object' || !Object.keys(trips).length) qFail('not_configured');
  for (const [id, workbook] of Object.entries(trips)) if (!qId(id) || typeof workbook !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(workbook)) qFail('not_configured');
  return trips;
}
// Explicit owner-reviewed aliases bridge a Registry slug change without
// rewriting old result rows or guessing identity from names/workbook alone.
function qTripIdentity(trip) {
  const trips=qTrips(),aliases=JSON.parse(PropertiesService.getScriptProperties().getProperty('QUIZ_TRIP_ALIASES')||'{}');
  if(!aliases||typeof aliases!=='object'||Array.isArray(aliases))qFail('not_configured');
  for(const [alias,target]of Object.entries(aliases)){
    if(!qId(alias)||!qId(target)||alias===target||!Object.prototype.hasOwnProperty.call(trips,alias)||!Object.prototype.hasOwnProperty.call(trips,target)||Object.prototype.hasOwnProperty.call(aliases,target)||trips[alias]!==trips[target])qFail('not_configured');
  }
  if(!qId(trip)||!Object.prototype.hasOwnProperty.call(trips,trip))qFail('unknown_trip');
  const canonical=Object.prototype.hasOwnProperty.call(aliases,trip)?aliases[trip]:trip;
  return {canonical,workbook:trips[canonical],ids:[canonical,...Object.keys(aliases).filter(alias=>aliases[alias]===canonical).sort()]};
}
function qFingerprint(quiz) {
  const input = JSON.stringify(quiz); let a = 2166136261, b = 5381;
  for (let i = 0; i < input.length; i++) { const c = input.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return input.length + ':' + (a >>> 0).toString(36) + ':' + (b >>> 0).toString(36);
}
function qCatalog(trip) {
  const identity=qTripIdentity(trip);
  const book = SpreadsheetApp.openById(identity.workbook), normalized=typeof tableCatalog_==='function'?tableCatalog_(identity.canonical,book,'quiz'):null, tab = normalized?null:book.getSheetByName('Website Data');
  if (!normalized&&!tab) qFail('source_unavailable');
  const keys = normalized?['overview',...Object.keys(normalized.sections.quiz??{}).map(id=>'quiz '+id)]:tab.getRange(1, 12, tab.getLastRow(), 1).getValues().map(row => row[0]);
  function config(key) {
    if(normalized){if(key==='overview')return normalized.sections.overview;const quiz=normalized.sections.quiz[key.slice(5)];if(!quiz)qFail('invalid_source');return quiz;}
    const matches = keys.map((value, index) => value === key ? index + 1 : 0).filter(Boolean);
    if (matches.length !== 1) qFail('invalid_source');
    return JSON.parse(tab.getRange(matches[0], 13).getValue());
  }
  const overview = config('overview'), primary = overview.quiz;
  if (!primary || !Array.isArray(overview.participants)) qFail('invalid_source');
  if(primary.resultsEpoch!==undefined&&(!Number.isSafeInteger(primary.resultsEpoch)||primary.resultsEpoch<=0))qFail('invalid_source');
  const players = overview.participants.map(person => person.id);
  if (!players.length || players.some(id => !qId(id) || id === 'device') || new Set(players).size !== players.length) qFail('invalid_source');
  const bank = [primary, ...(primary.versionIds || []).map(id => config('quiz ' + id))];
  const questions = new Map();
  for (const quiz of bank) for (const question of quiz.questions || []) {
    if (!qId(question.id) || questions.has(question.id) || !Number.isInteger(question.answer) || question.answer < 0 || question.answer > 3) qFail('invalid_source');
    questions.set(question.id, question);
  }
  const quizzes = (primary.themes ? [...primary.themes,...(primary.archivedThemes||[])].map(theme => ({ id: theme.id, title: theme.title, icon: theme.icon, questions: theme.questionIds.map(id => questions.get(id)) })) : bank).map(quiz=>primary.resultsEpoch===undefined?quiz:{...quiz,resultsEpoch:primary.resultsEpoch});
  if (!quizzes.length || new Set(quizzes.map(quiz => quiz.id)).size !== quizzes.length) qFail('invalid_source');
  for (const quiz of quizzes) if (!qId(quiz.id) || !Array.isArray(quiz.questions) || quiz.questions.length !== 10 || quiz.questions.some(question => !question)) qFail('invalid_source');
  return { book, players, quizzes };
}
function qTab(book) {
  const tab = book.getSheetByName(QUIZ_RESULTS_TAB);
  if (!tab || JSON.stringify(tab.getRange(1, 1, 1, QUIZ_HEADERS.length).getValues()[0]) !== JSON.stringify(QUIZ_HEADERS) || tab.getLastColumn() > QUIZ_HEADERS.length) qFail('results_not_ready');
  if (tab.getLastRow() > QUIZ_MAX_ROWS + 1) qFail('results_full');
  return tab;
}
function qRows(tab) {
  return tab.getLastRow() > 1 ? tab.getRange(2, 1, tab.getLastRow() - 1, QUIZ_HEADERS.length).getValues() : [];
}
function qSummary(trip, catalog, rows, historical = false) {
  const current = new Map(catalog.quizzes.map(quiz => [quiz.id, qFingerprint(quiz)])), summaries = new Map(), tripIds=qTripIdentity(trip).ids, attempts=new Set();
  for (const row of rows) {
    const [rowTrip, player, quiz, fingerprint, attempt, revision, answered, complete, score, updatedAt, hash] = row;
    if (!tripIds.includes(rowTrip) || !catalog.players.includes(player) || (current.get(quiz) !== fingerprint) !== historical) continue;
    if (!qId(quiz) || typeof fingerprint !== 'string' || !/^[1-9]\d{0,6}:[a-z0-9]{1,7}:[a-z0-9]{1,7}$/.test(fingerprint) || typeof attempt !== 'string' || !/^[A-Za-z0-9-]{16,80}$/.test(attempt) || !Number.isSafeInteger(revision) || revision < 1 || !Number.isInteger(answered) || answered < 1 || answered > 10 || complete !== (answered === 10) || (complete ? !Number.isInteger(score) || score < 0 || score > 10 : score !== '') || typeof updatedAt !== 'string' || !/^\d{4}-\d\d-\d\dT.*Z$/.test(updatedAt) || !Number.isFinite(Date.parse(updatedAt)) || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) qFail('invalid_results');
    const key = JSON.stringify([player,quiz,fingerprint]),attemptKey=JSON.stringify([player,quiz,fingerprint,attempt]);
    if(attempts.has(attemptKey))qFail('invalid_results');attempts.add(attemptKey);
    let summary = summaries.get(key);
    if (!summary) { summary = { player, quiz, fingerprint, answered: 0, best: null, last: null, updatedAt }; summaries.set(key, summary); }
    summary.answered = Math.max(summary.answered, answered);
    if (complete) {
      summary.best = Math.max(summary.best === null ? 0 : summary.best, score);
      if (!summary.completedAt || updatedAt >= summary.completedAt) { summary.last = score; summary.completedAt = updatedAt; }
    }
    if (updatedAt > summary.updatedAt) summary.updatedAt = updatedAt;
  }
  return [...summaries.values()].map(({ completedAt, ...summary }) => summary);
}
function qResult(trip, catalog, rows, version = 1, ack) {
  return { v: version, ok: true, trip, catalog: catalog.quizzes.map(quiz => ({ id: quiz.id, fingerprint: qFingerprint(quiz) })), rows: qSummary(trip, catalog, rows), ...(version===2?{history:qSummary(trip,catalog,rows,true)}:{}), ...(ack ? {ack} : {}) };
}
function qAck(body, row) {
  return {trip: body.trip, player: body.player, quiz: body.quiz, fingerprint: body.fingerprint,
    attempt: body.attempt, revision: row[5], hash: row[10]};
}
function qSave(body) {
  qObject(body, ['v', 'trip', 'player', 'quiz', 'fingerprint', 'attempt', 'revision', 'answers', 'submitted']);
  if (![1, 2].includes(body.v) || !qId(body.player) || !qId(body.quiz) || typeof body.attempt !== 'string' || !/^[A-Za-z0-9-]{16,80}$/.test(body.attempt) || !Number.isSafeInteger(body.revision) || body.revision < 1 || body.revision > 1000000 || !Number.isInteger(body.submitted) || body.submitted < 1 || body.submitted > 10 || !Array.isArray(body.answers) || body.answers.length !== 10 || body.answers.some((answer, index) => index < body.submitted ? !Number.isInteger(answer) || answer < 0 || answer > 3 : answer !== null)) qFail('invalid_request');
  const identity=qTripIdentity(body.trip),catalog = qCatalog(body.trip), quiz = catalog.quizzes.find(item => item.id === body.quiz);
  if (!catalog.players.includes(body.player) || !quiz) qFail('unknown_player_or_quiz');
  if (body.fingerprint !== qFingerprint(quiz)) qFail('source_changed');
  const tab = qTab(catalog.book), rows = qRows(tab);
  const canonical = JSON.stringify([body.fingerprint, body.answers, body.submitted]);
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, canonical, Utilities.Charset.UTF_8).map(value => ((value + 256) % 256).toString(16).padStart(2, '0')).join('');
  const tripIds=identity.ids;
  const matches = rows.map((row, index) => tripIds.includes(row[0]) && row[1] === body.player && row[2] === body.quiz && row[3] === body.fingerprint && row[4] === body.attempt ? index : -1).filter(index => index >= 0);
  if (matches.length > 1) qFail('invalid_results');
  const index = matches[0], previous = index === undefined ? null : rows[index];
  if (previous) {
    if (body.revision < previous[5]) {
      if (body.v === 2) qFail('revision_conflict');
      return qResult(body.trip, catalog, rows);
    }
    if (body.revision === previous[5]) {
      if (previous[10] !== hash) qFail('revision_conflict');
      return qResult(body.trip, catalog, rows, body.v, body.v === 2 ? qAck(body, previous) : undefined);
    }
    if (previous[7]) {
      if (previous[10] !== hash) qFail('attempt_conflict');
      // Persist a newer revision even if completed answers are identical.
      // A v2 acknowledgement must describe the exact persisted request.
    }
    if (body.submitted < previous[6]) qFail('attempt_conflict');
  } else if (rows.length >= QUIZ_MAX_ROWS) qFail('results_full');
  const complete = body.submitted === 10, score = complete ? quiz.questions.reduce((total, question, index) => total + (question.answer === body.answers[index] ? 1 : 0), 0) : '';
  const row = [previous?previous[0]:body.trip, body.player, body.quiz, body.fingerprint, body.attempt, body.revision, body.submitted, complete, score, previous && previous[7] ? previous[9] : new Date().toISOString(), hash];
  // Validate the whole candidate before any write; never overwrite itinerary tabs.
  const candidate = rows.slice(); if (previous) candidate[index] = row; else candidate.push(row);
  const result = qResult(body.trip, catalog, candidate, body.v, body.v === 2 ? qAck(body, row) : undefined);
  const fresh = qCatalog(body.trip), current = fresh.quizzes.find(item => item.id === body.quiz);
  if (JSON.stringify(qTripIdentity(body.trip))!==JSON.stringify(identity)||!fresh.players.includes(body.player) || !current || qFingerprint(current) !== body.fingerprint) qFail('source_changed');
  const target = previous ? index + 2 : rows.length + 2;
  tab.getRange(target, 10, 1, 2).setNumberFormat('@');
  tab.getRange(target, 1, 1, QUIZ_HEADERS.length).setValues([row]);
  SpreadsheetApp.flush();
  if (JSON.stringify(tab.getRange(target, 1, 1, QUIZ_HEADERS.length).getValues()[0]) !== JSON.stringify(row)) qFail('write_not_verified');
  return result;
}
function qOutput(fn) {
  let result;
  try { result = fn(); } catch (error) {
    const allowed = ['invalid_request', 'not_configured', 'unknown_trip', 'source_unavailable', 'invalid_source', 'results_not_ready', 'results_full', 'invalid_results', 'unknown_player_or_quiz', 'source_changed', 'revision_conflict', 'attempt_conflict', 'write_not_verified', 'busy'];
    result = { v: 1, ok: false, error: allowed.includes(error.message) ? error.message : 'service_unavailable' };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(event) {
  if(typeof emilieDeploymentProbe_==='function'&&event&&event.parameter&&event.parameter.deployment!==undefined)return emilieDeploymentProbe_(event);
  return qOutput(() => {
    const params = event && event.parameter; qObject(params, ['v', 'trip']);
    if (!['1', '2'].includes(params.v)) qFail('invalid_request');
    const catalog = qCatalog(params.trip);
    return qResult(params.trip, catalog, qRows(qTab(catalog.book)), Number(params.v));
  });
}
function doPost(event) {
  return qOutput(() => {
    if (!event || !event.postData || typeof event.postData.contents !== 'string' || event.postData.contents.length > 8192) qFail('invalid_request');
    const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) qFail('busy');
    try { return qSave(JSON.parse(event.postData.contents)); } finally { lock.releaseLock(); }
  });
}
// Run once as the owner. Existing tabs are verified, never reset or cleared.
function setupQuizResults() {
  for (const workbook of Object.values(qTrips())) {
    const book = SpreadsheetApp.openById(workbook);
    if (!book.getSheetByName(QUIZ_RESULTS_TAB)) book.insertSheet(QUIZ_RESULTS_TAB).getRange(1, 1, 1, QUIZ_HEADERS.length).setValues([QUIZ_HEADERS]);
    qTab(book);
  }
}
