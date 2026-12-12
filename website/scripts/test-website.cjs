const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const shards = require('./regression-shards.cjs');

const root = path.resolve(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const { importTrip, renderPages } = require('./import-website-data.cjs');
const { snapshot, tripRows, date } = require('../tests/fixtures/site.cjs');

async function checkWeather() {
  const htmlScript = template.match(/<script>\n([\s\S]*?)<\/script>/)[1];
  const weatherSource = htmlScript.slice(htmlScript.indexOf('const weatherCache'), htmlScript.indexOf('function weatherHeadline'));
  const forecastSource = htmlScript.slice(htmlScript.indexOf('function forecastHours'), htmlScript.indexOf('function weatherChart'));
  const conditionSource = htmlScript.match(/^function weatherCondition\(code\)\{[\s\S]*?^\}/m)[0];
  const context = { AbortSignal, URLSearchParams, local: en => en, localDate: date(0), activeTrip: { key: 'example', timezone: 'Asia/Tokyo' },
    discoverAppSync: async () => {}, appManagedEndpoint: () => null, appSyncState: () => ({ legacy404: true }) };
  const readings = Array.from({ length: 24 }, (_, hour) => hour + 2);
  context.tripData = { sections: { weather: { 'Example City': ['Example City', '示例城市', 35, 135] },
    weatherHistory: { hoursByDate: { [date(16)]: readings, [date(1)]: readings } } } };
  let forecastRequests = 0;
  context.fetch = async url => {
    forecastRequests++;
    const forecastDate = new URL(url).searchParams.get('start_date');
    if (forecastDate === date(1)) throw new Error('Test forecast failure');
    return { ok: true, json: async () => ({
      daily: { time: [forecastDate], weather_code: [2] },
      hourly: { time: readings.map((_, i) => forecastDate + 'T' + String(i).padStart(2, '0') + ':00'),
        temperature_2m: readings }
    }) };
  };
  const weather = vm.runInNewContext(weatherSource + forecastSource + conditionSource +
    '\n({ inForecast, weatherReport, weatherCondition })', context);
  const day = offset => ({ date: date(offset), title: 'Example City' });
  assert.equal(weather.inForecast(day(-1)), false);
  assert.equal(weather.inForecast(day(0)), true);
  assert.equal(weather.inForecast(day(15)), true);
  assert.equal(weather.inForecast(day(16)), false);
  assert.equal((await weather.weatherReport(day(15))).forecast.daily.weather_code[0], 2);
  assert.equal(weather.weatherCondition(2)[1], '⛅');
  assert.equal(weather.weatherCondition(undefined)[1], '🌡️');
  assert.equal((await weather.weatherReport(day(16))).hours.length, 24);
  assert.equal((await weather.weatherReport(day(1))).forecast, null);
  assert.equal(forecastRequests, 2);
}

function checkLiveParity(baseline) {
  const data = JSON.parse(fs.readFileSync(path.join(baseline, 'trips.json'), 'utf8'));
  for (const [rendered, html] of renderPages(data, template)) {
    const file = path.relative(path.join(root, 'dist'), rendered);
    assert.ok(Buffer.from(html).equals(fs.readFileSync(path.join(baseline, file))), 'Baseline page differs: ' + file);
  }
  console.log('Both rendered pages match the production baseline byte for byte.');
}

function runRegressionTest(file, { quiet = false, index, total } = {}) {
  if (!quiet) {
    execFileSync(process.execPath, [file], { stdio: 'inherit' });
    return;
  }
  const name = path.basename(file);
  const label = `[regression ${index}/${total}] ${name}`;
  console.log(label + ' starting');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-test-log-'));
  const logFile = path.join(directory, 'output.log');
  const descriptor = fs.openSync(logFile, 'w');
  let result;
  try {
    // A file avoids a new output-buffer limit while keeping successful test
    // chatter out of Wrangler's buffered build-error report.
    result = spawnSync(process.execPath, [file], { stdio: ['ignore', descriptor, descriptor] });
  } finally {
    fs.closeSync(descriptor);
  }
  try {
    if (result.error || result.status !== 0) {
      const size = fs.statSync(logFile).size;
      const length = Math.min(size, 12000);
      const tail = Buffer.alloc(length);
      const reader = fs.openSync(logFile, 'r');
      try { fs.readSync(reader, tail, 0, length, size - length); }
      finally { fs.closeSync(reader); }
      console.error(label + ' FAILED');
      if (length) console.error((size > length ? '[earlier output omitted]\n' : '') + tail.toString('utf8'));
      throw new Error(`${name} failed (${result.error ? result.error.code : result.signal || 'exit ' + result.status})`);
    }
    console.log(label + ' passed');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

async function main({ report } = {}) {
  if (process.argv[2] === '--baseline' && process.argv[3]) return checkLiveParity(process.argv[3]);
  const shard = shards.parseShard(process.argv);
  assert.ok(!shard || !process.argv.includes('--preview'), 'Preview cannot be sharded');
  if (!process.argv.includes('--preview')) {
    const discovered = shards.discover(root), tests = shard ? shards.selectCI(discovered, shard) : shards.select(discovered, null);
    if (report) {
      report.discoveredTests = discovered.length;
      if (shard) Object.assign(report, { shard, discoveredNames: discovered, selectedTests: tests,
        inputContext: shards.inputContext(root, report.codeSha) });
    }
    for (const [index, test] of tests.entries()) {
      const started = performance.now();
      let passed = false;
      try {
        runRegressionTest(path.join(__dirname, '../tests', test), {
          quiet: process.argv.includes('--quiet'), index: index + 1, total: tests.length
        });
        passed = true;
      } finally {
        const timing = { test, passed, elapsedMs: Math.round(performance.now() - started) };
        report?.tests.push(timing);
        console.log(`[timing] ${test} ${passed ? 'passed' : 'FAILED'} in ${timing.elapsedMs} ms`);
      }
    }
  }
  const started = performance.now();
  let passed = false;
  try {
    await checkReleaseWrapper();
    passed = true;
  } finally {
    const timing = { passed, elapsedMs: Math.round(performance.now() - started) };
    if (report) report.releaseWrapper = timing;
    console.log(`[timing] Release-wrapper checks ${passed ? 'passed' : 'FAILED'} in ${timing.elapsedMs} ms`);
  }
  if (report?.shard) assert.deepEqual(shards.inputContext(root, report.codeSha), report.inputContext, 'Shard input context changed during execution');
}

async function checkReleaseWrapper() {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-fixture-'));
  try {
    const fixture = snapshot();
    // Exercise optional paired-empty details through the full release checker.
    fixture.example[1][9] = ''; fixture.example[1][21] = '';
    const wrongDay = tripRows(0);
    wrongDay[1][1] = 0;
    assert.throws(() => importTrip(wrongDay, 'example'), /Day numbering must start at 1/);
    const redEye = tripRows(0);
    redEye.filter(row => row[0] && row[0] !== 'Date').forEach(row => { row[1] -= 1; });
    const dayZero = { date: date(0), longHaulRedEye: true, reason: ['Long-haul overnight flight', '长途过夜航班'], source: 'https://example.org/flight' };
    redEye.push([...Array(11).fill(''), 'itineraryRules', JSON.stringify({ dayZero })]);
    assert.deepEqual(importTrip(redEye, 'example').days.map(day => day.dayNumber), [0, 1]);
    const sameDayArrival = structuredClone(redEye);
    sameDayArrival.at(-1)[12] = JSON.stringify({ dayZero: { ...dayZero, longHaulRedEye: false } });
    assert.throws(() => importTrip(sameDayArrival, 'example'), /long-haul red-eye/);
    if (process.argv.includes('--preview')) {
      assert.ok(!fs.existsSync(path.join(root, 'dist/trips.json')), 'An itinerary snapshot already exists. Move it aside before generating the preview.');
    }
    const first = path.join(scratch, 'first.json');
    const second = path.join(scratch, 'second.json');
    fs.writeFileSync(first, JSON.stringify({ ...fixture, retrievedAt: new Date(Date.now() - 1000).toISOString() }));
    fs.writeFileSync(second, JSON.stringify({ ...fixture, retrievedAt: new Date().toISOString() }));
    if (process.argv.includes('--preview')) {
      execFileSync(process.execPath, [path.join(__dirname, 'import-website-data.cjs'), first], { stdio: 'inherit' });
    } else {
      const app = path.join(scratch, 'website');
      for (const part of ['src', 'scripts', 'dist']) {
        fs.cpSync(path.join(root, part), path.join(app, part), {
          recursive: true,
          filter: source => {
            const relative = path.relative(root, source);
            return !/^dist\/(?:[^/]+\/)?index\.html$/.test(relative) && relative !== 'dist/trips.json';
          }
        });
      }
      fs.copyFileSync(path.join(root, 'app-release.json'), path.join(app, 'app-release.json'));
      fs.mkdirSync(path.join(app,'itinerary-editor'),{recursive:true});
      fs.copyFileSync(path.join(root,'itinerary-editor/runtime.cjs'),path.join(app,'itinerary-editor/runtime.cjs'));
      const sourceData = { registry: fixture.registry.slice(1).map(([key]) => ({ key })),
        trips: Object.fromEntries(['example', 'sample'].map(key => [key, importTrip(fixture[key], key)])) };
      const baselineFile = path.join(scratch, 'source-baseline.json');
      fs.writeFileSync(baselineFile, JSON.stringify(sourceData));
      execFileSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
        '--baseline', baselineFile, '--include-public-flight-details'], { stdio: 'inherit' });
      const exported = JSON.parse(fs.readFileSync(path.join(app, 'dist/trips.json')));
      assert.equal(exported.trips.example.sections.bookings.flights[0].travellers[0].bookingCode, 'TEST01', 'Explicit public flight opt-in preserves synthetic references through the release wrapper');
      const { projectExport } = require('./export-policy.cjs');
      const { checkPrivacy } = require('./privacy-check.cjs');
      const { compareItineraries, enforcePreservation } = require('./itinerary-diff.cjs');
      const projected = projectExport(sourceData);
      enforcePreservation(compareItineraries(projected, exported));
      checkPrivacy(exported, { includePublicFlightDetails: true });
      const files = ['trips.json', 'index.html', 'sample/index.html'];
      for (const file of files) {
        const text = fs.readFileSync(path.join(app, 'dist', file), 'utf8');
        assert.doesNotMatch(text, /confirmationEmail|synthetic-only@example.invalid|private-voucher|private-insurance|fareClass|addOns|cabinBaggage|checkedBaggage|seatSelection|preTrip|paymentReceipts|roomCount|roomType|totalPaid|paymentMethod|specialRequests|private-metadata|PRIVATE-RECEIPT/);
        for (const detail of ['Example Traveller', '示例旅客', '12A', 'TEST01', 'https://drive.google.com/file/d/synthetic-ticket/view']) {
          assert.ok(text.includes(detail), 'Authorized flight detail missing from ' + file);
        }
      }
      assert.ok(fs.readFileSync(first, 'utf8').includes('confirmationEmail'), 'Source snapshot must retain email metadata');
      for (const trip of Object.values(JSON.parse(fs.readFileSync(path.join(app, 'dist/trips.json'), 'utf8')).trips)) {
        assert.equal(Object.hasOwn(trip.sections.bookings.hotel, 'currency'), false, 'Hotel currency remains source-only');
      }
      assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(first)).example), JSON.stringify(fixture.example), 'All source-only metadata must remain intact');
      const outputBefore = files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8'));
      const sourceFile = path.join(app, 'src/index.html');
      const validSource = fs.readFileSync(sourceFile, 'utf8');
      try {
        fs.writeFileSync(sourceFile, validSource.replace('--card-action-inset:12px', '--card-action-inset:0px'));
        const brokenDesign = spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
          '--baseline', baselineFile, '--include-public-flight-details'], { encoding: 'utf8' });
        assert.equal(brokenDesign.status, 1, 'Broken design contracts must block release promotion');
        const diagnostic = fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8');
        assert.match(diagnostic, /Source design contracts failed/);
        assert.deepEqual(files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8')), outputBefore,
          'A design failure must retain the last good generated files');
      } finally { fs.writeFileSync(sourceFile, validSource); }
      try {
        const photoGroups = 'const photoGroups=[...groups.values()].filter(group=>photoPathIdentity(tripData.images[group.key].path)!==primaryIdentity);';
        assert.ok(validSource.includes(photoGroups), 'Gallery mutation must exercise the current renderer');
        fs.writeFileSync(sourceFile, validSource.replace(photoGroups, photoGroups.replace(';', '.slice(1);')));
        const incompleteGallery = spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
          '--baseline', baselineFile, '--include-public-flight-details'], { encoding: 'utf8' });
        assert.equal(incompleteGallery.status, 1, 'A dropped rendered gallery photo must block release promotion');
        const diagnostic = fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8');
        assert.match(diagnostic, /The selected photo pair\/quartet must retain its source images/);
        assert.doesNotMatch(diagnostic, /Synthetic gallery subject|Example Traveller|TEST01|synthetic-ticket|private-metadata/,
          'The photo release gate must report counts without private source content');
        assert.deepEqual(files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8')), outputBefore,
          'An incomplete rendered gallery must retain the last good generated files');
      } finally { fs.writeFileSync(sourceFile, validSource); }
      for (const [change, errorPattern] of [
        [bookings => { delete bookings.hotel.voucher; }, /Unapproved itinerary/],
        [bookings => { bookings.documents.pop(); }, /Unapproved itinerary/],
        [bookings => { delete bookings.flights[0].travellers[0].ticket; }, /Unapproved itinerary/],
        [bookings => { bookings.paymentReceipts.pop(); }, /Unapproved itinerary/],
        [bookings => { delete bookings.hotel.roomCount; }, /Unapproved itinerary/],
        [bookings => { bookings.hotel.specialRequests = [{}]; }, /Invalid source metadata shape/],
        [bookings => { bookings.hotel.unexpected = 'private-metadata-unknown'; }, /Unsupported Website Data field/],
        [bookings => { delete bookings.paymentReceipts[1].includes; }, /Missing source metadata field/],
        [bookings => { bookings.paymentReceipts[0].unexpected = 'private-metadata-unknown'; }, /Unsupported Website Data field/],
        [bookings => { bookings.flights[0].travellers[0].addOns = [{}]; }, /Invalid source metadata shape/],
        [bookings => { bookings.flights[0].scope = 'pre-trip'; }, /Flight date\/scope does not match/],
        [bookings => { bookings.flights[0].travellers[0].unexpectedEmail = 'synthetic@example.invalid'; }, /Unsupported Website Data field/]
      ]) {
        const altered = structuredClone(fixture);
        const row = altered.example.find(row => row[11] === 'bookings');
        const bookings = JSON.parse(row[12]); change(bookings); row[12] = JSON.stringify(bookings);
        fs.writeFileSync(first, JSON.stringify({ ...altered, retrievedAt: new Date(Date.now() - 1000).toISOString() }));
        fs.writeFileSync(second, JSON.stringify({ ...altered, retrievedAt: new Date().toISOString() }));
        const result = spawnSync(process.execPath, [path.join(app, 'scripts/prepare-release.cjs'), first, second,
          '--baseline', baselineFile, '--include-public-flight-details'], { encoding: 'utf8' });
        assert.equal(result.status, 1, 'Source deletion/unknown field must fail the release wrapper');
        const diagnostic = fs.readFileSync(path.join(app, '.private/itinerary-history/last-release-error.txt'), 'utf8');
        assert.match(diagnostic, errorPattern);
        assert.deepEqual(files.map(file => fs.readFileSync(path.join(app, 'dist', file), 'utf8')), outputBefore,
          'A blocked release must retain every previous generated file');
      }
      console.log('Verified explicit --include-public-flight-details release forwarding without restricted-audience evidence.');
      await checkWeather();
      console.log('Verified Day 1 numbering, the 15-day forecast boundary, and historical fallback.');
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const started = performance.now();
  const report = { v: 1, startedAt: new Date().toISOString(), node: process.version,
    codeSha: process.env.GITHUB_SHA || process.env.WORKERS_CI_COMMIT_SHA || null,
    mode: process.argv.includes('--preview') ? 'preview' : process.argv.includes('--baseline') ? 'baseline' : 'regression',
    passed: false, discoveredTests: 0, tests: [], releaseWrapper: null };
  const timingIndex = process.argv.indexOf('--timings');
  const aggregateIndex = process.argv.indexOf('--verify-shards');
  let aggregateReport;
  Promise.resolve().then(() => {
    if (timingIndex !== -1) assert.ok(process.argv[timingIndex + 1] && !process.argv[timingIndex + 1].startsWith('--'), '--timings requires an output file');
    if (aggregateIndex !== -1) {
      assert.equal(process.argv.filter(arg => arg === '--verify-shards').length, 1, 'Duplicate --verify-shards');
      assert.ok(!process.argv.some(arg => ['--shard', '--preview', '--baseline'].includes(arg)), 'Aggregate cannot run another mode');
      assert.ok(timingIndex !== -1, 'Aggregate requires --timings receipt');
      const directory = process.argv[aggregateIndex + 1];
      assert.ok(directory && !directory.startsWith('--'), '--verify-shards requires a report directory');
      const files = fs.readdirSync(directory).sort();
      const expectedFiles = Array.from({ length: shards.CI_SHARD_COUNT }, (_, index) => `website-timings-${index + 1}.json`);
      assert.deepEqual(files, expectedFiles, 'Exactly five named shard reports required');
      aggregateReport = shards.aggregateCI(files.map(file => JSON.parse(fs.readFileSync(path.join(directory, file)))), {
        tests: shards.discover(root), context: shards.inputContext(root, report.codeSha)
      });
      return;
    }
    assert.ok(!process.argv.includes('--shard') || !process.argv.includes('--baseline'), 'Baseline cannot be sharded');
    return main({ report });
  }).then(() => { report.passed = true; }).catch(error => {
    console.error(error.message); process.exitCode = 1;
  }).finally(() => {
    report.elapsedMs = Math.round(performance.now() - started);
    const summary = aggregateReport || report;
    console.log(`[timing] ${aggregateReport ? 'aggregate ' : ''}${summary.mode} ${summary.passed ? 'passed' : 'FAILED'} in ${summary.elapsedMs} ms (${summary.tests.length}/${summary.discoveredTests} regressions completed)`);
    if (timingIndex !== -1 && process.argv[timingIndex + 1] && !process.argv[timingIndex + 1].startsWith('--')) {
      const file = path.resolve(process.argv[timingIndex + 1]);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(aggregateReport || report, null, 2) + '\n');
    }
  }).catch(error => { console.error('Could not write regression timings: ' + error.message); process.exitCode = 1; });
}
module.exports = { snapshot, runRegressionTest, checkReleaseWrapper };
