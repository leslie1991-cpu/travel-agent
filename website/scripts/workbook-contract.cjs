// Read-only production-contract inventory. No source conversion or Google writes.
const assert = require('node:assert/strict');
const schema = require('./website-schema.cjs');
const {sourceFields} = require('./source-metadata.cjs');
const {importTrip} = require('./import-website-data.cjs');
const {projectExport} = require('./export-policy.cjs');
const {checkPrivacy} = require('./privacy-check.cjs');
const {digest} = require('./itinerary-diff.cjs');
const {audit: ownership} = require('./audit-content-ownership.cjs');
const dictionaries = new Set(['points', 'weather', 'stays', 'quiz', 'finances.byCategory',
  'estimatedSteps.byDate', 'estimatedSteps.perStopByDate', 'estimatedSteps.baselineStopCountByDate', 'weatherHistory.hoursByDate']);
const column = n => { let text = ''; for (n++; n; n = Math.floor((n - 1) / 26)) text = String.fromCharCode(65 + (n - 1) % 26) + text; return text; };
const pointer = key => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

function expectedFields(shapes = schema.shapes, metadata = sourceFields) {
  const fields = new Map();
  for (let i = 0; i < 32; i++) fields.set('grid.' + column(i), {kind: 'grid', sourceOnly: false});
  const roots = new Set([...Object.keys(shapes), ...dictionaries].map(path => path.split('.')[0]));
  for (const root of roots) fields.set('root.' + root, {kind: 'root', sourceOnly: false});
  for (const [path, names] of Object.entries(shapes)) for (const name of names.split(' ')) fields.set(path + '.' + name, {kind: 'field', sourceOnly: false});
  for (const [path, members] of Object.entries(metadata)) for (const name of Object.keys(members)) {
    assert.ok(!fields.has(path + '.' + name), 'Public/source-only schema field collision');
    fields.set(path + '.' + name, {kind: 'field', sourceOnly: true});
  }
  return fields;
}

function checkCatalog(catalog, shapes = schema.shapes, metadata = sourceFields) {
  assert.ok(catalog && catalog.version === 1 && Object.keys(catalog).sort().join() === 'fields,version', 'Unknown field contract');
  const expected = expectedFields(shapes, metadata);
  assert.deepEqual(Object.keys(catalog.fields).sort(), [...expected.keys()].sort(), 'Source schema changed: review the workbook field contract');
  const roles = new Set(['content', 'structure', 'source-only', 'finance-query']);
  for (const [field, entry] of Object.entries(catalog.fields)) {
    assert.ok(Array.isArray(entry) && entry.length === 2 && /^[A-Za-z][A-Za-z /-]*$/.test(entry[0]) && roles.has(entry[1]), 'Invalid field owner: ' + field);
    assert.equal(entry[1] === 'source-only', expected.get(field).sourceOnly, 'Source-only field cannot acquire a public content owner: ' + field);
    if (field === 'root.finances' || field.startsWith('finances.')) assert.equal(entry[1], 'finance-query', 'Finance query cannot become booking-cost input');
  }
  return expected;
}

function inventory(rows, trip, options = {}) {
  const catalog = options.catalog ?? require('./workbook-field-catalog.json');
  checkCatalog(catalog);
  assert.match(trip, /^[a-z][a-z0-9-]{0,79}$/);
  // Validate the entire source before considering target ownership or filtering.
  const imported = importTrip(rows, trip, {storedAssetPaths:options.storedAssetPaths}), source = {trips: {[trip]: imported}};
  checkPrivacy(projectExport(source), {includePublicFlightDetails: options.includePublicFlightDetails === true});
  const nodes = [], used = new Map();
  function emit(value, cell, path, contract) {
    const identity = cell + '#' + path;
    assert.ok(!used.has(identity), 'Duplicate source-field identity');
    const entry = catalog.fields[contract]; assert.ok(entry, 'Unmapped source field: ' + contract);
    const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    assert.ok(['null', 'array', 'object', 'string', 'number', 'boolean'].includes(type), 'Unsupported source node');
    const item = {cell, path, contract, target: entry[0], role: entry[1], type};
    used.set(identity, item); nodes.push(item);
  }
  function opaque(value, cell, path, contract) {
    emit(value, cell, path, contract);
    if (value && typeof value === 'object') Object.values(value).forEach((child, index) => opaque(child, cell, path + '/@' + index, contract));
  }
  function walk(value, cell, path, schemaPath, owner) {
    emit(value, cell, path, owner);
    if (Array.isArray(value)) {
      value.forEach((child, index) => walk(child, cell, path + '/' + index, schemaPath + '[]', owner));
    } else if (value && typeof value === 'object') {
      const allowed = schema.shapes[schemaPath]?.split(' ');
      assert.ok(allowed || dictionaries.has(schemaPath), 'Unmapped configuration object');
      for (const [index, [key, child]] of Object.entries(value).entries()) {
        // Dictionary keys can themselves be hotel names or other trip content.
        // Use ordinal diagnostics, not those labels, in the value-free inventory.
        const childPath = path + '/' + (allowed ? pointer(key) : '@' + index), sourceOnly = Object.hasOwn(sourceFields[schemaPath] ?? {}, key);
        if (sourceOnly) opaque(child, cell, childPath, schemaPath + '.' + key);
        else if (allowed) walk(child, cell, childPath, schemaPath + '.' + key, schemaPath + '.' + key);
        else walk(child, cell, childPath, schemaPath + '.*', owner);
      }
    }
  }
  let cells = 0;
  for (const [r, row] of rows.entries()) for (const [c, value] of row.entries()) {
    assert.ok(c < 32, 'Unmapped source column');
    if (value === '' || value === undefined) continue;
    cells++;
    const cell = 'Website Data!' + column(c) + (r + 1);
    if (r && c === 12 && row[11]) {
      const root = String(row[11]).split(' ')[0];
      walk(JSON.parse(value), cell, '', root === 'quiz' ? 'quiz.*' : root, 'root.' + root);
    } else emit(value, cell, '', 'grid.' + column(c));
  }
  const overlaps = ownership(rows, trip, {storedAssetPaths:options.storedAssetPaths}).overlaps.map(({date, ...item}) => ({...item,
    resolution: item.status === 'distinct-display-override' ? 'preserve-separate-meaning-or-review' : 'candidate-derived-alias'}));
  return {
    version: 1, trip, sourceRevision: digest(rows), catalogRevision: digest(catalog),
    nodes, overlaps,
    counts: {cells, nodes: nodes.length, terminals: nodes.filter(node => !['array', 'object'].includes(node.type)).length,
      targets: nodes.reduce((out, node) => { out[node.target] = (out[node.target] ?? 0) + 1; return out; }, {}),
      sourceOnly: nodes.filter(node => node.role === 'source-only').length,
      financeQuery: nodes.filter(node => node.role === 'finance-query').length,
      distinctOverrides: overlaps.filter(item => item.status === 'distinct-display-override').length},
    status: 'contract-inventory', cutoverReady: false,
    remaining: ['column-bindings-and-entity-identities', 'alias-and-distinct-override-resolution',
      'full-production-table-reader', 'coordinated-table-writer', 'fresh-paired-source-and-formulas',
      'lossless-parity-and-single-authority-cutover', 'google-and-browser-verification'],
    scope: 'Field ownership only. Contains no source values. No conversion, alias merging, source writes or activation.',
  };
}

function verify(report, rows, trip, options = {}) {
  assert.equal(report.trip, trip, 'Wrong contract trip');
  assert.equal(report.sourceRevision, digest(rows), 'Source changed since contract inventory');
  const candidate = inventory(rows, trip, options);
  assert.equal(digest(report), digest(candidate), 'Field coverage or ownership was modified');
  return candidate;
}
module.exports = {expectedFields, checkCatalog, inventory, verify};
