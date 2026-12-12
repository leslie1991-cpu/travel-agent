const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { snapshot } = require('./fixtures/site.cjs');
const { importTrip, loadSheets } = require('../scripts/import-website-data.cjs');
const { argumentsFor, assertFresh, syncOnce } = require('../scripts/sync-sheets.cjs');

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-sheets-sync-'));
  try {
    const fixture = snapshot();
    const registry = fixture.registry.slice(1).map(([key, code, name, nameZh, flag, timezone], i) =>
      ({ key, code, name, nameZh, flag, timezone, href: i ? '/' + key + '/' : '/' }));
    const baseline = path.join(dir, 'trusted-source.json');
    const original = { registry, pastTrips: [], trips: Object.fromEntries(registry.map(({ key }) => [key, importTrip(fixture[key], key)])) };
    fs.writeFileSync(baseline, JSON.stringify(original));
    const files = [path.join(dir, 'first.json'), path.join(dir, 'second.json')];
    const write = (source = fixture) => {
      fs.writeFileSync(files[0], JSON.stringify({ ...source, retrievedAt: new Date(Date.now() - 1000).toISOString() }));
      fs.writeFileSync(files[1], JSON.stringify({ ...source, retrievedAt: new Date().toISOString() }));
    };
    const stateDir = path.join(dir, 'state');
    const options = argumentsFor([...files, '--baseline', baseline, '--state-dir', stateDir, '--include-public-flight-details']);
    write();
    const result = await syncOnce(options);
    assert.equal(result.status, 'updated'); assert.equal(result.published, false);
    const statusFile = path.join(stateDir, 'status.json'), publicFile = path.join(options.output, 'trips.json');
    const firstState = JSON.parse(fs.readFileSync(statusFile));
    const fullSource = JSON.parse(fs.readFileSync(firstState.lastSuccess.sourceBaseline));
    assert.equal(fullSource.trips.example.sections.bookings.flights[0].travellers[0].confirmationEmail, 'synthetic-only@example.invalid');
    const json = fs.readFileSync(publicFile, 'utf8');
    assert.ok(!json.includes('confirmationEmail') && !json.includes('private-metadata-fare'));
    assert.ok(json.includes('TEST01') && json.includes('12A') && json.includes('synthetic-ticket'));
    assert.equal(fs.statSync(statusFile).mode & 0o777, 0o600);
    assert.equal(fs.existsSync(path.join(stateDir, 'sync.lock')), false);
    assert.ok(!fs.readdirSync(stateDir).some(name => name.startsWith('reads-')), 'Raw connector reads cleaned after build');
    assert.equal((await syncOnce(options)).status, 'unchanged');
    assert.equal(JSON.parse(fs.readFileSync(statusFile)).lastSuccess.builtAt, firstState.lastSuccess.builtAt,
      'Unchanged check cannot claim a new verified build');
    // A version-only edit invalidates the preview, without editing repository files.
    const releaseFile = path.resolve(__dirname, '../app-release.json');
    const releaseBytes = fs.readFileSync(releaseFile), readFile = fs.readFileSync;
    const changedRelease = Buffer.from(JSON.stringify({ version: JSON.parse(releaseBytes).version === '9.4.0' ? '9.5.0' : '9.4.0' }));
    try {
      fs.readFileSync = function(file, ...args) {
        if (file === releaseFile) return typeof args[0] === 'string' ? changedRelease.toString(args[0]) : changedRelease;
        return readFile.call(this, file, ...args);
      };
      assert.equal((await syncOnce(options)).status, 'updated', 'Version-only changes rebuild unchanged trip data');
    } finally { fs.readFileSync = readFile; }
    assert.deepEqual(fs.readFileSync(releaseFile), releaseBytes, 'Version invalidation leaves the real release source unchanged');
    assert.equal((await syncOnce(options)).status, 'updated', 'Restoring the version source also invalidates the preview');
    // A Sheet-only bilingual edit flows into generated JSON and HTML with no renderer edit.
    const changed = structuredClone(fixture);
    changed.example[1][9] = 'Updated synthetic garden detail.';
    changed.example[1][21] = '更新后的示例花园详情。';
    const routeRow = changed.example.find(r => String(r[11]).startsWith('route '));
    const route = JSON.parse(routeRow[12]);
    route.pendingAlternatives = [{ id: 'island-option', name: ['Synthetic island option', '示例海岛备选'], status: 'decision_required', notes: ['Keep scheduled visits.', '保留已列景点。'] }];
    routeRow[12] = JSON.stringify(route);
    write(changed);
    const updated = await syncOnce(options);
    assert.equal(updated.status, 'updated'); assert.equal(updated.pendingDecisions, 1);
    assert.equal(updated.scheduledDays, result.scheduledDays, 'A pending option does not silently become a scheduled day');
    assert.match(fs.readFileSync(publicFile, 'utf8'), /Updated synthetic garden detail/);
    assert.match(fs.readFileSync(path.join(options.output, 'index.html'), 'utf8'), /更新后的示例花园详情/);
    const goodOutput = fs.readFileSync(publicFile, 'utf8');
    const goodHtml = fs.readFileSync(path.join(options.output, 'index.html'), 'utf8');
    const goodState = JSON.parse(fs.readFileSync(statusFile)).lastSuccess;
    for (const mutate of [
      value => { const row = value.example.find(r => String(r[11]).startsWith('route ')); const route = JSON.parse(row[12]); route.pendingAlternatives = []; row[12] = JSON.stringify(route); },
      value => { const row = value.example.find(r => r[11] === 'bookings'); const booking = JSON.parse(row[12]); delete booking.hotel.voucher; row[12] = JSON.stringify(booking); },
      value => { const row = value.example.find(r => r[11] === 'bookings'); const booking = JSON.parse(row[12]); booking.flights[0].travellers[0].unexpectedEmail = 'secret-synthetic@example.invalid'; row[12] = JSON.stringify(booking); }
    ]) {
      const blocked = structuredClone(changed); mutate(blocked); write(blocked);
      await assert.rejects(syncOnce(options), /Sheets sync blocked/);
      assert.equal(fs.readFileSync(publicFile, 'utf8'), goodOutput);
      assert.equal(fs.readFileSync(path.join(options.output, 'index.html'), 'utf8'), goodHtml);
      assert.deepEqual(JSON.parse(fs.readFileSync(statusFile)).lastSuccess, goodState, 'Failed update cannot advance the full-source baseline');
      assert.equal(fs.existsSync(path.join(stateDir, 'sync.lock')), false);
    }
    write(changed);
    await assert.rejects(syncOnce({ ...options, includePublicFlightDetails: false }), /Sheets sync blocked/);
    assert.equal(fs.readFileSync(publicFile, 'utf8'), goodOutput);
    const mismatched = JSON.parse(fs.readFileSync(files[1])); mismatched.example[1][9] = 'Concurrent synthetic change';
    fs.writeFileSync(files[1], JSON.stringify(mismatched));
    await assert.rejects(syncOnce({ ...options, force: true }), /Sheets sync blocked/);
    assert.equal(fs.readFileSync(publicFile, 'utf8'), goodOutput);
    write(changed);
    const stale = JSON.parse(fs.readFileSync(files[0])); stale.retrievedAt = '2000-01-01T00:00:00Z';
    fs.writeFileSync(files[0], JSON.stringify(stale));
    await assert.rejects(syncOnce(options), /Sheets sync blocked/);
    assert.equal(fs.readFileSync(publicFile, 'utf8'), goodOutput);
    // Explicitly approved removal reuses the exact frozen pair, never a newly stamped live read.
    const approvedRemoval = structuredClone(changed);
    const pendingRow = approvedRemoval.example.find(r => String(r[11]).startsWith('route '));
    const pendingRoute = JSON.parse(pendingRow[12]); pendingRoute.pendingAlternatives = []; pendingRow[12] = JSON.stringify(pendingRoute);
    write(approvedRemoval);
    await assert.rejects(syncOnce(options), /Sheets sync blocked/);
    const blockedStatus = JSON.parse(fs.readFileSync(statusFile));
    const report = JSON.parse(fs.readFileSync(path.join(stateDir, 'history/latest-report.json'))).report;
    const approvalFile = path.join(dir, 'approval.json');
    fs.writeFileSync(approvalFile, JSON.stringify({ beforeDigest: report.beforeDigest, afterDigest: report.afterDigest,
      approvedBy: 'Synthetic reviewer', approvedAt: new Date().toISOString(),
      changes: report.changes.filter(c => c.destructive).map(c => ({ id: c.id, reason: 'Synthetic explicit removal approval.' })) }));
    const approvedOptions = argumentsFor([...blockedStatus.lastAttempt.reviewReads, '--approval', approvalFile,
      '--state-dir', stateDir, '--include-public-flight-details']);
    assert.equal((await syncOnce(approvedOptions)).pendingDecisions, 0);
    fs.writeFileSync(path.join(stateDir, 'sync.lock'), 'synthetic lock');
    await assert.rejects(syncOnce(options), /Another sync/);
    fs.unlinkSync(path.join(stateDir, 'sync.lock'));
    assert.throws(() => argumentsFor([...files, '--watch']), /Watch mode/);
    assert.throws(() => argumentsFor([files[0]]), /two independent/);
    assert.throws(() => argumentsFor(['--watch', '--approval', 'example.json']), /exact two/);
    assert.throws(() => argumentsFor(['--interval', '1']), /interval/);
    assert.throws(() => argumentsFor(['--state-dir', path.join(__dirname, '../dist')]), /tracked/);
    assert.throws(() => argumentsFor(['--state-dir', stateDir, '--output', stateDir]), /direct child/);
    assert.throws(() => assertFresh('2000-01-01T00:00:00Z'), /stale/);
    let calls = 0;
    const live = await loadSheets({ token: 'synthetic-token', fetchImpl: async (url, request) => {
      calls++; assert.equal(request.headers.Authorization, 'Bearer synthetic-token');
      assert.equal(url.searchParams.get('valueRenderOption'), 'UNFORMATTED_VALUE');
      const range = decodeURIComponent(url.pathname);
      const values = range.includes('Trip Registry') ? fixture.registry : range.includes('Past Trips') ? fixture.pastTrips :
        range.includes('fixture-example') ? fixture.example : fixture.sample;
      return { ok: true, json: async () => ({ values }) };
    } });
    assert.equal(calls, 4); assert.equal(live.example.length, fixture.example.length);
    console.log('Sheets sync: Sheet-only bilingual edits render; strict schema/privacy/source preservation, unchanged detection, fresh independent reads, private state and failed-update retention passed. No publication.');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
