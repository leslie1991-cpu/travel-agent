const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { check } = require('../../scripts/check-repository-docs.cjs');
const rules = require('../scripts/build-travel-rules.cjs');
const root = path.resolve(__dirname, '../..');
assert.ok(check(root).instructionFiles > rules.files.length);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'travel-doc-contract-'));
function write(file, text) {
  const target = path.join(temp, file);
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, text);
}
function rejectsMutation(file, content, pattern) {
  const before = fs.readFileSync(path.join(temp, file), 'utf8');
  write(file, content); assert.throws(() => check(temp), pattern); write(file, before);
}
try {
  for (const dir of ['docs', 'memory']) fs.cpSync(path.join(root, dir), path.join(temp, dir), { recursive: true });
  for (const file of ['README.md', 'AGENTS.md', 'GPT_Instructions.txt', 'Travel_Spreadsheet_Operating_Rules.md',
    'Leslie_Emily_Travel_Profile.md', 'Travel_History_and_Experience_Memory.md', 'Trip_Registry.md',
    'website/README.md', 'website/STYLE-GUIDE.md']) write(file, fs.readFileSync(path.join(root, file), 'utf8'));
  // Navigation needs file existence, not application code or private captures.
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const file of tracked) if (!fs.existsSync(path.join(temp, file))) write(file, 'fixture');
  assert.ok(check(temp));
  rejectsMutation('AGENTS.md', '[Missing](docs/nonexistent.md)', /Broken local link/);
  const agentRules = fs.readFileSync(path.join(temp, 'AGENTS.md'), 'utf8');
  rejectsMutation('AGENTS.md', agentRules + '\n[Missing section](docs/shared-trip-data-architecture.md#missing-section)', /Broken local section/);
  rejectsMutation('AGENTS.md', agentRules + '\n[Missing same-page section](#missing-section)', /Broken local section/);
  rejectsMutation('docs/README.md', '# Empty index\n', /Unindexed document/);
  rejectsMutation('memory/profile/README.md', '# Independently edited copy\n', /mirror drift/);
  write('website/scripts/test-unregistered.cjs', '// misplaced regression');
  assert.throws(() => check(temp), /belongs in website\/tests/);
  fs.unlinkSync(path.join(temp, 'website/scripts/test-unregistered.cjs'));
  const toolBefore = fs.readFileSync(path.join(temp, 'website/scripts/preview-schedule-editor.cjs'), 'utf8');
  rejectsMutation('website/scripts/preview-schedule-editor.cjs', toolBefore + "\nrequire('../tests/test-itinerary-editor.cjs');", /imports a test case/);

  const manifest = JSON.parse(fs.readFileSync(path.join(temp, rules.manifestPath)));
  rejectsMutation(rules.manifestPath, JSON.stringify({ ...manifest, files: manifest.files.filter(f => f !== 'docs/website-design-rules.md') }), /omits required/);
  assert.throws(() => rules.validateManifest({ ...manifest, files: [...manifest.files, manifest.files[0]] }), /Duplicate/);
  assert.throws(() => rules.validateManifest({ ...manifest, files: [...manifest.files, '../private.md'] }), /Unsafe/);
  assert.throws(() => rules.validateManifest({ ...manifest, extra: true }), /Unexpected/);

  // Exact-revision packaging must remain reproducible for both legacy and new commits.
  const repo = path.join(temp, 'version-fixture'); fs.mkdirSync(repo);
  const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git(['init', '-q']); git(['config', 'user.name', 'Synthetic fixture']); git(['config', 'user.email', 'fixture@example.invalid']);
  for (const file of rules.files) { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), 'Legacy ' + file); }
  git(['add', '.']); git(['commit', '-qm', 'Legacy package']); const legacy = git(['rev-parse', 'HEAD']);
  for (const file of manifest.files) { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), file === rules.manifestPath ? JSON.stringify(manifest) : 'Current ' + file); }
  git(['add', '.']); git(['commit', '-qm', 'Manifest package']); const current = git(['rev-parse', 'HEAD']);
  const pkg = rules.build(repo, current);
  assert.equal(pkg.manifest.files.length, manifest.files.length);
  assert.ok(pkg.bundle.includes('Current docs/website-design-rules.md'));
  fs.writeFileSync(path.join(repo, 'docs/website-design-rules.md'), 'Uncommitted drift');
  assert.equal(rules.verify(pkg, repo), true);
  assert.equal(rules.build(repo, legacy).manifest.files.length, rules.files.length);
  assert.throws(() => rules.verify({ ...pkg, bundle: pkg.bundle + ' changed' }, repo), /drifted/);
  // A malformed committed manifest must fail, never silently fall back to legacy.
  fs.writeFileSync(path.join(repo, rules.manifestPath), '{'); git(['add', '.']); git(['commit', '-qm', 'Malformed manifest']);
  assert.throws(() => rules.build(repo, git(['rev-parse', 'HEAD'])), SyntaxError);
  console.log('Repository docs regressions passed: navigation/index, memory mirrors, required rule coverage, strict manifest and exact-SHA legacy/current packages.');
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
