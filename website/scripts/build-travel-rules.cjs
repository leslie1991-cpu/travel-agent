// Derived instruction package. GitHub files remain authoritative; no plugin mutation.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

// Compatibility only: commits before the manifest keep their original package.
const files = ['AGENTS.md', 'GPT_Instructions.txt', 'Travel_Spreadsheet_Operating_Rules.md',
  'website/STYLE-GUIDE.md', 'docs/travel-rules-sync.md'];
const manifestPath = 'docs/instruction-manifest.json';
const hash = value => createHash('sha256').update(value).digest('hex');

function validateManifest(manifest) {
  assert.ok(manifest && typeof manifest === 'object', 'Instruction manifest required');
  assert.deepEqual(Object.keys(manifest).sort(), ['files', 'v'], 'Unexpected instruction manifest fields');
  assert.equal(manifest.v, 1, 'Unsupported instruction manifest version');
  assert.ok(Array.isArray(manifest.files) && manifest.files.length, 'Instruction files required');
  assert.equal(new Set(manifest.files).size, manifest.files.length, 'Duplicate instruction file');
  for (const file of manifest.files) {
    assert.ok(typeof file === 'string' && /^[\w.-]+(?:\/[\w.-]+)*\.(?:md|txt|json)$/.test(file)
      && !file.split('/').some(part => part === '.' || part === '..'), 'Unsafe instruction file path');
  }
  for (const file of files) assert.ok(manifest.files.includes(file), 'Missing canonical entry: ' + file);
  return manifest.files;
}

function build(root, revision) {
  assert.match(revision, /^[a-f0-9]{40}$/, 'Exact reviewed Git commit required');
  const options = { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };
  const read = file => execFileSync('git', ['show', revision + ':' + file], options);
  const hasManifest = execFileSync('git', ['ls-tree', '--name-only', revision, '--', manifestPath], options)
    .trim() === manifestPath;
  const canonicalFiles = hasManifest ? validateManifest(JSON.parse(read(manifestPath))) : files;
  const entries = canonicalFiles.map(file => {
    const text = read(file);
    return { file, text, sha256: hash(text), bytes: Buffer.byteLength(text) };
  });
  const manifest = { v: 1, repository: 'leslie1991-cpu/travel-agent', revision,
    files: entries.map(({ text, ...entry }) => entry), externalPluginSync: 'pending-unverified' };
  const bundle = entries.map(entry => '<!-- canonical: ' + entry.file + '; sha256: '
    + entry.sha256 + ' -->\n' + entry.text).join('\n\n');
  return { manifest, bundle, bundleSha256: hash(bundle), bytes: Buffer.byteLength(bundle) };
}

function verify(pkg, root) {
  assert.deepEqual(pkg, build(root, pkg.manifest.revision),
    'Canonical instruction package drifted; rebuild from the reviewed source');
  return true;
}

module.exports = { build, verify, files, validateManifest, manifestPath };
