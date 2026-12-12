// A fresh CLI process must publish its exports before normalized snapshot
// compilation circularly requires the importer. Warm require() tests miss this.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tripRows } = require('./fixtures/site.cjs');
const reader = require('../scripts/workbook-normalized-reader.cjs');
const entity = require('../scripts/entity-sheet-source.cjs');
const users = require('../scripts/registry-users.cjs');

const root = path.resolve(__dirname, '..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'emilie-importer-cli-'));
try {
  const rows = tripRows(0);
  const families = reader.defaultFamilies();
  const stages = Object.fromEntries(['plan', 'flights', 'stays', 'reading', 'journeys', 'guides', 'cards', 'context', 'bookingRecords']
    .map(name => [name, families[name].prepare(rows, 'example')]));
  const prepared = reader.prepare(rows, 'example', stages);
  prepared.manifest.finance.sourceTab = 'Finance export';
  prepared.manifest.finance.sourceCell = 'B2';
  const snapshot = {
    registry: [
      ['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Time zone', 'Spreadsheet ID'],
      ['example', 'EX', 'Example', '示例', '🇯🇵', 'Asia/Tokyo', 'synthetic-trip-workbook-123456']
    ],
    pastTrips: [['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Month', 'Planner filename']],
    example: {
      sourceFormat: entity.format, manifest: prepared.manifest, tables: prepared.tables,
      sharedProfiles: { Users: [users.headers.Users], 'Profile media': [users.headers['Profile media']] },
      linkedFinance: JSON.parse(rows.find(row => row[11] === 'finances')[12])
    }
  };
  const app = path.join(scratch, 'website');
  fs.cpSync(path.join(root, 'scripts'), path.join(app, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(root, 'app-release.json'), path.join(app, 'app-release.json'));
  fs.mkdirSync(path.join(app, 'src'), { recursive: true });
  fs.copyFileSync(path.join(root, 'src/index.html'), path.join(app, 'src/index.html'));
  for (const image of rows.slice(1).map(row => row[25]).filter(Boolean)) {
    const target = path.join(app, 'dist', image);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(root, 'dist', image), target);
  }
  const first = path.join(scratch, 'first.json');
  const second = path.join(scratch, 'second.json');
  const now = Date.now();
  fs.writeFileSync(first, JSON.stringify({ ...snapshot, retrievedAt: new Date(now - 1000).toISOString() }));
  const confirmation = { ...structuredClone(snapshot), retrievedAt: new Date(now).toISOString() };
  const run = expected => {
    fs.writeFileSync(second, JSON.stringify(confirmation));
    const result = spawnSync(process.execPath, [path.join(app, 'scripts/import-website-data.cjs'), first, second,
      '--release', '--baseline', path.join(scratch, 'missing-baseline.json')], {
      cwd: scratch, encoding: 'utf8', timeout: 30000
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, expected);
    assert.doesNotMatch(result.stderr, /is not a function|circular dependency/);
    assert.equal(fs.existsSync(path.join(app, 'dist/trips.json')), false, 'Validation refusal must not generate output');
  };
  // Matching normalized reads compile and reach the ordinary baseline gate.
  run(/The requested itinerary baseline does not exist/);
  // A second fresh child must still reject changed data after compiling both reads.
  confirmation.example.tables.Days[1][4] = 'Changed synthetic day summary';
  run(/Google Sheets changed during import/);
  console.log('Importer CLI normalized snapshot pair: fresh-process compilation reaches baseline validation; changed reads are rejected; no generated output.');
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
