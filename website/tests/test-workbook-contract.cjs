const assert = require('node:assert/strict');
const {fixture} = require('./test-schedule-source.cjs');
const {inventory, verify, checkCatalog, expectedFields} = require('../scripts/workbook-contract.cjs');
const {importTrip} = require('../scripts/import-website-data.cjs');
const {projectExport} = require('../scripts/export-policy.cjs');
const schema = require('../scripts/website-schema.cjs');
const {sourceFields} = require('../scripts/source-metadata.cjs');
const catalog = require('../scripts/workbook-field-catalog.json');
const clone = value => JSON.parse(JSON.stringify(value));
const rows = fixture();
function config(rows, name, mutate) {
  let row = rows.find(row => row[11] === name);
  if (!row) { row = [...Array(11).fill(''), name, '{}']; rows.push(row); }
  const value = JSON.parse(row[12]);
  mutate(value); row[12] = JSON.stringify(value);
}
config(rows, 'bookings', value => {
  const flight = value.flights[0];
  flight.travellers[0].confirmationEmail = 'synthetic-only@example.invalid';
  flight.travellers[0].fareClass = 'Synthetic fare';
  flight.travellers[0].addOns = [];
  value.paymentReceipts = [{bookingCode: 'SYNTHETIC-RECEIPT', currency: 'SGD', total: 10, baseFare: 8, taxes: 2, status: 'paid', source: 'synthetic-receipt-source'}];
});
config(rows, 'points', value => {
  value['synthetic-private-dictionary-label'] = ['Synthetic entry text', '虚构条目文字'];
  value['synthetic-empty-array'] = [];
  value['synthetic-null'] = null;
});
const original = clone(rows), report = inventory(rows, 'example', {includePublicFlightDetails: true});
assert.deepEqual(rows, original, 'Contract inventory is read-only');
assert.equal(report.cutoverReady, false);
assert.equal(report.status, 'contract-inventory');
assert.ok(report.nodes.length > report.counts.cells);
assert.ok(report.overlaps.every(item => !Object.hasOwn(item, 'date')), 'Diagnostic overlaps do not copy source dates');
assert.equal(new Set(report.nodes.map(node => node.cell + '#' + node.path)).size, report.nodes.length);
assert.ok(report.nodes.some(node => node.type === 'null'));
assert.ok(report.nodes.some(node => node.type === 'array' && node.contract.endsWith('.addOns')));
const metadata = report.nodes.filter(node => node.contract === 'bookings.flights[].travellers[].confirmationEmail');
assert.ok(metadata.length); assert.ok(metadata.every(node => node.role === 'source-only' && node.target === 'Passenger Metadata'));
assert.ok(report.nodes.some(node => node.target === 'Payment Receipts' && node.role === 'source-only'));
assert.ok(report.nodes.some(node => node.target === 'Finance Source' && node.role === 'finance-query'));
const encoded = JSON.stringify(report);
for (const value of ['synthetic-only@example.invalid', 'Synthetic fare', 'SYNTHETIC-RECEIPT', 'synthetic-receipt-source', 'synthetic-private-dictionary-label', 'Synthetic entry text']) assert.ok(!encoded.includes(value), 'Reports cannot contain source values or dictionary labels');
const exported = projectExport({trips: {example: importTrip(rows, 'example')}});
assert.equal(exported.trips.example.sections.bookings.flights[0].travellers[0].confirmationEmail, undefined);
assert.equal(exported.trips.example.sections.bookings.paymentReceipts, undefined);
assert.deepEqual(verify(report, rows, 'example', {includePublicFlightDetails: true}), report);
const stale = clone(rows); stale.find(row => row[0])[9] += ' Edited';
assert.throws(() => verify(report, stale, 'example', {includePublicFlightDetails: true}), /Source changed/);
assert.throws(() => verify(report, rows, 'other', {includePublicFlightDetails: true}), /Wrong contract trip/);
for (const mutate of [r => { r.nodes.pop(); }, r => { r.nodes[0].target = 'Wrong owner'; }, r => { r.cutoverReady = true; }]) {
  const altered = clone(report); mutate(altered);
  assert.throws(() => verify(altered, rows, 'example', {includePublicFlightDetails: true}), /modified/);
}
assert.equal(checkCatalog(catalog).size, Object.keys(catalog.fields).length);
const shapes = {...schema.shapes, overview: schema.shapes.overview + ' futureField'};
assert.throws(() => checkCatalog(catalog, shapes), /review the workbook field contract/);
assert.throws(() => checkCatalog(catalog, schema.shapes, {...sourceFields, bookings: {...sourceFields.bookings, futureMetadata: 'string'}}), /review the workbook field contract/);
for (const mutate of [
  c => { delete c.fields['overview.title']; },
  c => { c.fields.extra = ['Plan', 'content']; },
  c => { c.fields['bookings.flights[].travellers[].confirmationEmail'] = ['Passengers', 'content']; },
  c => { c.fields['finances.currency'] = ['Stays', 'content']; },
]) { const invalid = clone(catalog); mutate(invalid); assert.throws(() => checkCatalog(invalid)); }
const unexpected = clone(rows); config(unexpected, 'bookings', value => { value.unexpected = 'must not disappear'; });
assert.throws(() => inventory(unexpected, 'example', {includePublicFlightDetails: true}), /Unsupported Website Data field/);
assert.equal(expectedFields().size, Object.keys(catalog.fields).length);
console.log('Workbook field contract passed: complete schema/catalog coverage, strict schema drift, single diagnostic ownership, private metadata and finance roles, value-free paths, stale/tampered report rejection and read-only source/public preservation. Column bindings and migration remain separate.');
