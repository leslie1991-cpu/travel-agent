const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const inputs = process.argv.slice(2);
assert.ok(inputs.length === 0 || inputs.length === 2,
  'Provide two independent, fresh connector snapshots or use direct Google Sheets access');

function run(script, args) {
  execFileSync(process.execPath, [path.join(__dirname, script), ...args], { stdio: 'inherit' });
}

run('import-website-data.cjs', inputs);
run('check-trips.cjs', ['--release']);
