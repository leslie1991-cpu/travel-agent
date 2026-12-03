const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateManifest, manifestPath } = require('../website/scripts/build-travel-rules.cjs');

function check(root) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const exists = file => fs.existsSync(path.join(root, file));
  const files = validateManifest(JSON.parse(read(manifestPath)));
  for (const required of ['docs/instruction-authority.md', 'docs/website-design-rules.md',
    'docs/low-friction-operations.md', manifestPath]) {
    assert.ok(files.includes(required), 'Rule package omits required rules: ' + required);
  }
  for (const file of files) assert.ok(exists(file), 'Missing instruction file: ' + file);

  const docs = fs.readdirSync(path.join(root, 'docs')).filter(file => file.endsWith('.md'));
  const reached = new Set();
  function visit(file) {
    if (reached.has(file)) return;
    reached.add(file);
    for (const match of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (!target || /^[a-z][a-z\d+.-]*:/i.test(target)) continue;
      const next = path.posix.normalize(path.posix.join(path.posix.dirname(file), target));
      if (next.startsWith('docs/') && next.endsWith('.md') && exists(next)) visit(next);
    }
  }
  visit('docs/README.md');
  for (const file of docs) assert.ok(reached.has('docs/' + file), 'Unindexed document: docs/' + file);
  const markdown = [...fs.readdirSync(root).filter(file => file.endsWith('.md')),
    ...docs.map(file => 'docs/' + file), 'website/README.md', 'website/STYLE-GUIDE.md', 'website/AGENTS.md'];
  let links = 0;
  for (const file of markdown) {
    // Ignore fenced examples; only actual Markdown links define navigation.
    const body = read(file).replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '');
    for (const match of body.matchAll(/\]\((<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1].replace(/^<|>$/g, '').split('#')[0];
      if (!target || /^[a-z][a-z\d+.-]*:/i.test(target) || target.startsWith('/')) continue;
      const absolute = path.resolve(root, path.dirname(file), decodeURIComponent(target));
      assert.ok(absolute.startsWith(path.resolve(root) + path.sep), 'Link escapes repository: ' + file);
      assert.ok(fs.existsSync(absolute), 'Broken local link: ' + file + ' -> ' + target);
      links++;
    }
  }
  for (const [source, mirror] of [
    ['Leslie_Emily_Travel_Profile.md', 'memory/profile/README.md'],
    ['Travel_History_and_Experience_Memory.md', 'memory/history/README.md']
  ]) assert.ok(read(mirror) === read(source), 'Generated memory mirror drift: ' + mirror);
  const scripts = path.join(root, 'website/scripts');
  const testCases = fs.readdirSync(path.join(root, 'website/tests')).filter(file => /^test-.*\.cjs$/.test(file));
  assert.ok(testCases.length, 'Missing regression tests');
  for (const file of fs.readdirSync(scripts).filter(file => file.endsWith('.cjs'))) {
    assert.ok(!file.startsWith('test-') || file === 'test-website.cjs', 'Regression case belongs in website/tests: ' + file);
    assert.doesNotMatch(read('website/scripts/' + file), /require\(['"][^'"]*test-[^'"]*\.cjs['"]\)/,
      'Tool imports a test case instead of a data-only fixture: ' + file);
  }
  return { documents: markdown.length, links, instructionFiles: files.length };
}

if (require.main === module) {
  try { console.log('Repository documentation checks passed:', check(path.resolve(__dirname, '..'))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { check };
