const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { loadSheets, sourceDigest } = require('./import-website-data.cjs');

const root = path.resolve(__dirname, '..');
const repo = path.dirname(root);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
function save(file, value) {
  const temporary = file + '.next';
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temporary, file);
}
function privatePath(file) {
  const resolved = path.resolve(file);
  assert.ok(!resolved.startsWith(repo + path.sep) || resolved.startsWith(path.join(root, '.private') + path.sep),
    'Store sync state and generated previews outside tracked application directories');
  assert.ok(resolved !== repo && resolved !== root, 'Private path cannot be the application root');
  return resolved;
}
function argumentsFor(argv) {
  const options = { snapshots: [], interval: 60 };
  const values = new Map([['--baseline', 'baseline'], ['--state-dir', 'stateDir'], ['--output', 'output'],
    ['--approval', 'approval'], ['--interval', 'interval']]);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (values.has(arg)) {
      assert.ok(argv[i + 1] && !argv[i + 1].startsWith('--'), 'Missing value for ' + arg);
      options[values.get(arg)] = argv[++i];
    } else if (arg === '--watch') options.watch = true;
    else if (arg === '--force') options.force = true;
    else if (arg === '--google-adc') options.googleAdc = true;
    else if (arg === '--include-public-flight-details') options.includePublicFlightDetails = true;
    else { assert.ok(!arg.startsWith('--'), 'Unknown sync option: ' + arg); options.snapshots.push(path.resolve(arg)); }
  }
  assert.ok([0, 2].includes(options.snapshots.length), 'Use two independent fresh connector reads, or direct Google Sheets access');
  assert.ok(!options.watch || !options.snapshots.length, 'Watch mode requires live Sheets access, not replayed snapshot files');
  assert.ok(!options.approval || options.snapshots.length === 2, 'Digest-bound approval requires the exact two reviewed snapshot files, not a new live read');
  options.interval = Number(options.interval);
  assert.ok(Number.isInteger(options.interval) && options.interval >= 30 && options.interval <= 3600, 'Watch interval must be 30–3600 seconds');
  options.stateDir = privatePath(options.stateDir ?? path.join(root, '.private/sheets-sync'));
  options.output = privatePath(options.output ?? path.join(options.stateDir, 'dist'));
  assert.equal(path.dirname(options.output), options.stateDir, 'Preview output must be a direct child of its private state directory');
  assert.notEqual(path.basename(options.output), 'history', 'Output cannot replace source audit history');
  if (options.baseline) options.baseline = path.resolve(options.baseline);
  if (options.approval) options.approval = path.resolve(options.approval);
  return options;
}
function codeDigest() {
  const digest = createHash('sha256');
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else { digest.update(path.relative(root, file)); digest.update(fs.readFileSync(file)); }
    }
  }
  // A code/artwork change must rebuild even if the Sheet is unchanged.
  digest.update('app-release.json'); digest.update(fs.readFileSync(path.join(root, 'app-release.json')));
  walk(path.join(root, 'src')); walk(path.join(root, 'scripts'));
  function assets(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) assets(file);
      else if (entry.name !== 'index.html' && entry.name !== 'trips.json') { digest.update(path.relative(root, file)); digest.update(fs.readFileSync(file)); }
    }
  }
  assets(path.join(root, 'dist'));
  return digest.digest('hex');
}
function tokenFor(options) {
  if (options.googleAdc) {
    try {
      const token = execFileSync('gcloud', ['auth', 'application-default', 'print-access-token'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 }).trim();
      assert.ok(token); return token;
    } catch { throw new Error('Google Application Default Credentials unavailable; configure the local Google CLI account and read-only Sheets access.'); }
  }
  assert.ok(process.env.GOOGLE_SHEETS_ACCESS_TOKEN, 'Live sync needs a local read-only Google Sheets credential or --google-adc. Connector users can supply two fresh private snapshots instead.');
  return process.env.GOOGLE_SHEETS_ACCESS_TOKEN;
}
async function syncOnce(options, dependencies = {}) {
  fs.mkdirSync(options.stateDir, { recursive: true, mode: 0o700 });
  const lock = path.join(options.stateDir, 'sync.lock');
  let fd;
  try { fd = fs.openSync(lock, 'wx', 0o600); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('Another sync owns this state directory. If a process crashed, inspect and remove its stale sync.lock before retrying.'); throw error; }
  fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
  const statusFile = path.join(options.stateDir, 'status.json');
  const previous = fs.existsSync(statusFile) ? read(statusFile) : {};
  let scratch, movedPrevious = false, installed = false, keepScratch = false;
  const pendingStatus = statusFile + '.candidate';
  try {
    const baseline = previous.lastSuccess?.sourceBaseline ?? options.baseline;
    assert.ok(baseline && fs.existsSync(baseline), 'First sync needs --baseline pointing to a reviewed full-source dataset; a public export cannot protect omitted private records.');
    assert.ok(!path.resolve(baseline).startsWith(options.output + path.sep), 'Source baseline cannot be inside the replaceable preview output');
    // Read the current state before deciding to skip; a stale file never passes freshness checks.
    const getLive = dependencies.loadSheets ?? loadSheets;
    const token = options.snapshots.length ? undefined : tokenFor(options);
    const first = options.snapshots.length ? read(options.snapshots[0]) : await getLive({ token });
    assertFresh(first.retrievedAt);
    const digest = sourceDigest(first), applicationDigest = codeDigest();
    const policy = Boolean(options.includePublicFlightDetails);
    const publicFile = path.join(options.output, 'trips.json');
    if (!options.force && previous.lastSuccess?.sourceDigest === digest && previous.lastSuccess?.codeDigest === applicationDigest &&
        previous.lastSuccess?.publicFlightDetails === policy && previous.lastSuccess?.output === options.output &&
        fs.existsSync(publicFile) && hash(fs.readFileSync(publicFile)) === previous.lastSuccess.publicDigest) {
      save(statusFile, { ...previous, lastAttempt: { at: new Date().toISOString(), status: 'unchanged' } });
      return { status: 'unchanged', published: false, lastBuiltAt: previous.lastSuccess.builtAt };
    }
    const second = options.snapshots.length ? read(options.snapshots[1]) : await getLive({ token });
    assertFresh(second.retrievedAt);
    assert.ok(Date.parse(second.retrievedAt) > Date.parse(first.retrievedAt), 'Verification must be a later independent Sheets read');
    if (options.snapshots.length) assert.notEqual(fs.realpathSync(options.snapshots[0]), fs.realpathSync(options.snapshots[1]), 'Verification needs separate files');
    assert.equal(sourceDigest(second), digest, 'Sheets changed during sync; retry with two fresh matching reads');
    scratch = fs.mkdtempSync(path.join(options.stateDir, 'reads-'));
    const files = [path.join(scratch, 'first.json'), path.join(scratch, 'second.json')];
    save(files[0], first); save(files[1], second);
    const history = path.join(options.stateDir, 'history');
    const log = path.join(history, 'changes.jsonl');
    const priorLogLength = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').length : 0;
    const candidate = path.join(scratch, 'dist');
    const args = [path.join(root, 'scripts/prepare-release.cjs'), ...files, '--baseline', path.resolve(baseline), '--output', candidate];
    if (policy) args.push('--include-public-flight-details');
    if (options.approval) args.push('--approval', options.approval);
    execFileSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, SITE_AUDIT_DIR: history },
      stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024 });
    const entries = fs.readFileSync(log, 'utf8').slice(priorLogLength).trim().split('\n').map(JSON.parse);
    const sourceEvent = entries.findLast(entry => entry.status === 'release-staged');
    assert.ok(sourceEvent, 'Missing successful full-source preservation audit');
    const sourceBaseline = path.join(history, sourceEvent.report.afterDigest + '.json');
    assert.ok(fs.existsSync(sourceBaseline), 'Missing full-source baseline');
    const candidateFile = path.join(candidate, 'trips.json');
    const data = read(candidateFile);
    const lastSuccess = { builtAt: new Date().toISOString(), sourceVerifiedAt: data.sourceVerifiedAt,
      sourceDigest: digest, codeDigest: applicationDigest, publicDigest: hash(fs.readFileSync(candidateFile)),
      publicFlightDetails: policy, output: options.output, sourceBaseline };
    const result = { status: 'updated', published: false, trips: data.registry.length,
      scheduledDays: Object.values(data.trips).reduce((n, trip) => n + trip.days.length, 0),
      pendingDecisions: Object.values(data.trips).reduce((n, trip) => n + (trip.sections.planning?.items?.length ?? 0) +
        Object.values(trip.sections.route).reduce((m, route) => m + (route.pendingAlternatives?.length ?? 0), 0), 0) };
    save(pendingStatus, { lastAttempt: { at: lastSuccess.builtAt, status: 'updated' }, lastSuccess });
    if (fs.existsSync(options.output)) { fs.renameSync(options.output, path.join(scratch, 'previous-dist')); movedPrevious = true; }
    fs.renameSync(candidate, options.output); installed = true;
    fs.renameSync(pendingStatus, statusFile);
    return result;
  } catch (error) {
    try {
      if (installed) fs.renameSync(options.output, path.join(scratch, 'failed-dist'));
      if (movedPrevious) fs.renameSync(path.join(scratch, 'previous-dist'), options.output);
    } catch (restoreError) {
      keepScratch = true;
      error = new Error('Preview rollback needs attention; retained files at ' + scratch + '\n' + restoreError.stack);
    }
    // Freeze failed read inputs for an exact digest-bound review/retry. Keep them private.
    let reviewReads;
    if (scratch && ['first.json', 'second.json'].every(name => fs.existsSync(path.join(scratch, name)))) {
      const retained = path.join(options.stateDir, 'blocked-reads', path.basename(scratch));
      fs.mkdirSync(retained, { recursive: true, mode: 0o700 });
      reviewReads = ['first.json', 'second.json'].map(name => {
        const target = path.join(retained, name); fs.copyFileSync(path.join(scratch, name), target); fs.chmodSync(target, 0o600); return target;
      });
    }
    // Errors can contain real source values. Keep diagnostics local, never in stdout/CI.
    fs.writeFileSync(path.join(options.stateDir, 'last-error.txt'), error.stack + '\n' + (error.stderr?.toString() ?? ''), { mode: 0o600 });
    save(statusFile, { ...previous, lastAttempt: { at: new Date().toISOString(), status: 'blocked', ...(reviewReads ? { reviewReads } : {}) } });
    throw new Error('Sheets sync blocked. ' + (keepScratch ? 'Preview rollback needs attention; retained files are recorded in the diagnostic. ' : 'Previous preview and source baseline retained; ') + 'inspect ' + path.join(options.stateDir, 'last-error.txt'));
  } finally {
    if (scratch && !keepScratch) fs.rmSync(scratch, { recursive: true, force: true });
    fs.rmSync(pendingStatus, { force: true });
    fs.closeSync(fd); fs.unlinkSync(lock);
  }
}
function assertFresh(value) {
  assert.match(value ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/, 'Missing ISO UTC retrieval time');
  const age = Date.now() - Date.parse(value);
  assert.ok(Number.isFinite(age) && age >= -60_000 && age <= 15 * 60_000, 'Sheets read is stale');
}
async function main(argv) {
  const options = argumentsFor(argv);
  let stop = false, wake;
  const shutdown = () => { stop = true; wake?.(); };
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  try {
    do {
      try { console.log(JSON.stringify(await syncOnce(options))); }
      catch (error) { console.error(error.message); if (!options.watch) { process.exitCode = 1; break; } }
      if (options.watch && !stop) await new Promise(resolve => {
        const timer = setTimeout(resolve, options.interval * 1000);
        wake = () => { clearTimeout(timer); resolve(); };
      });
    } while (options.watch && !stop);
  } finally { process.off('SIGINT', shutdown); process.off('SIGTERM', shutdown); }
}
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { argumentsFor, assertFresh, syncOnce };
