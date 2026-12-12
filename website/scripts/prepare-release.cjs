const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { importArguments } = require('./import-website-data.cjs');
const { compareItineraries, recordAudit } = require('./itinerary-diff.cjs');
const { projectHistoricalBaseline } = require('./export-policy.cjs');

const inputs = process.argv.slice(2);
const outputFlag = inputs.indexOf('--output');
let requestedOutput;
if (outputFlag >= 0) {
  assert.ok(inputs[outputFlag + 1] && !inputs[outputFlag + 1].startsWith('--'), 'Missing --output directory');
  requestedOutput = path.resolve(inputs[outputFlag + 1]);
  inputs.splice(outputFlag, 2);
}
const options = importArguments(inputs);
assert.ok(options.snapshots.length === 0 || options.snapshots.length === 2,
  'Provide two independent, fresh connector snapshots or use direct Google Sheets access');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'dist');
const output = requestedOutput ?? assets;
assert.ok(output !== root && !root.startsWith(output + path.sep), 'Output cannot contain the application source');
assert.ok(!requestedOutput || !output.startsWith(path.resolve(root, '..') + path.sep) || output.startsWith(path.join(root, '.private') + path.sep), 'Custom previews must stay private');
fs.mkdirSync(path.dirname(output), { recursive: true });
const privateRoot = path.join(root, '.private');
const history = path.resolve(process.env.SITE_AUDIT_DIR || path.join(privateRoot, 'itinerary-history'));
fs.mkdirSync(privateRoot, { recursive: true, mode: 0o700 });
const scratch = fs.mkdtempSync(path.join(privateRoot, 'release-stage-'));
const candidate = path.join(scratch, 'website');
const baseline = options.baseline ? path.resolve(options.baseline) : path.join(output, 'trips.json');
const backup = path.join(scratch, 'previous-dist');
let swapped = false;
let previousData;
let candidateData;
let exportBaseline;
let currentStep = 'prepare';

function run(script, args = []) {
  currentStep = script;
  const result = execFileSync(process.execPath, [path.join(candidate, 'scripts', script), ...args], {
    encoding: 'utf8', env: { ...process.env, SITE_AUDIT_DIR: history }, maxBuffer: 4 * 1024 * 1024
  });
  // Only the checker's aggregate success and non-sensitive warnings are printed.
  if (result) process.stdout.write(result);
}

try {
  previousData = fs.existsSync(baseline) ? JSON.parse(fs.readFileSync(baseline, 'utf8')) : null;
  if (options.baseline) assert.ok(previousData, 'The requested itinerary baseline does not exist');
  exportBaseline = projectHistoricalBaseline(previousData, { restrictedAudience: Boolean(options.audienceEvidence) });
  for (const directory of ['scripts', 'src', 'dist']) {
    fs.cpSync(path.join(root, directory), path.join(candidate, directory), {
      recursive: true,
      filter: source => {
        const relative = path.relative(assets, source);
        return directory !== 'dist' || (!/^(?:[^/]+\/)?index\.html$/.test(relative) && relative !== 'trips.json');
      }
    });
  }
  fs.copyFileSync(path.join(root, 'app-release.json'), path.join(candidate, 'app-release.json'));
  // The browser bundle reuses the assertion adapter from this pure build-time
  // module. Stage that dependency without copying owner settings/packages.
  fs.mkdirSync(path.join(candidate,'itinerary-editor'),{recursive:true});
  fs.copyFileSync(path.join(root,'itinerary-editor/runtime.cjs'),path.join(candidate,'itinerary-editor/runtime.cjs'));
  const importInputs = [...options.snapshots.map(file => path.resolve(file)), '--release'];
  if (previousData) importInputs.push('--baseline', baseline);
  if (options.includePublicFlightDetails) importInputs.push('--include-public-flight-details');
  if (options.initializeBaseline) importInputs.push('--initialize-baseline');
  if (options.approval) importInputs.push('--approval', path.resolve(options.approval));
  if (options.audienceEvidence) importInputs.push('--audience-evidence', path.resolve(options.audienceEvidence));
  if (options.siteProjectId) importInputs.push('--site-project-id', options.siteProjectId);
  run('import-website-data.cjs', importInputs);
  candidateData = JSON.parse(fs.readFileSync(path.join(candidate, 'dist', 'trips.json'), 'utf8'));
  run('check-trips.cjs', ['--release']);
  currentStep = 'publish-validated-files';
  if (fs.existsSync(output)) fs.renameSync(output, backup);
  try {
    fs.renameSync(path.join(candidate, 'dist'), output);
    swapped = true;
  } catch (error) {
    if (fs.existsSync(backup)) fs.renameSync(backup, output);
    throw error;
  }
  recordAudit(history, exportBaseline, candidateData, compareItineraries(exportBaseline, candidateData),
    'release-validated-local', options.approval ? JSON.parse(fs.readFileSync(path.resolve(options.approval), 'utf8')) : undefined);
} catch (error) {
  if (swapped) {
    fs.renameSync(output, path.join(candidate, 'dist'));
    if (fs.existsSync(backup)) fs.renameSync(backup, output);
    swapped = false;
  }
  fs.mkdirSync(history, { recursive: true, mode: 0o700 });
  const diagnostic = [currentStep, error.stderr?.toString() || error.message].join('\n');
  fs.writeFileSync(path.join(history, 'last-release-error.txt'), diagnostic + '\n', { mode: 0o600 });
  if (candidateData) recordAudit(history, exportBaseline, candidateData,
    compareItineraries(exportBaseline, candidateData), 'validation-failed');
  console.error('Release failed during ' + currentStep + '; the previous dataset was retained.' +
    ' Details: ' + path.join(history, 'last-release-error.txt'));
  process.exitCode = 1;
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
