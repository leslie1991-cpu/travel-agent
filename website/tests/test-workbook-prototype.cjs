const assert = require('node:assert/strict');
const {prototype, read, toMinor, presentation, operations, title} = require('../scripts/workbook-prototype.cjs');
const clone = value => JSON.parse(JSON.stringify(value));
const workbook = prototype(), original = clone(workbook), result = read(workbook);
assert.equal(result.events.length, 25);
assert.equal(result.status, 'prototype-only'); assert.equal(result.readyForCutover, false);
assert.deepEqual(workbook, original);
const formatted = clone(workbook);
for (const rows of Object.values(formatted.tables)) for (const row of rows.slice(1)) for (let i = 0; i < row.length; i++) {
  if (typeof row[i] === 'number') row[i] = String(row[i]);
  if (typeof row[i] === 'boolean') row[i] = row[i] ? 'TRUE' : 'FALSE';
}
assert.deepEqual(read(formatted), result, 'Formatted Google connector values preserve the same typed model');
function change(table, row, column, value) { const copy = clone(workbook); copy.tables[table][row][column] = value; return copy; }
const changed = read(change('Plan', 5, 6, '15:00'));
assert.equal(changed.events.find(event => event['Event ID'] === 'event-1-5-all').start, '15:00');
assert.equal(changed.events.filter((event, i) => JSON.stringify(event) !== JSON.stringify(result.events[i])).length, 1, 'One Plan edit changes one event; there are no timing aliases');
const booked = read(change('Flights', 1, 4, '2099-04-01T09:30:00+08:00'));
assert.equal(booked.events[0].start, '09:30'); assert.equal(booked.events[0].minutes, 90);
assert.equal(workbook.tables.Plan[1][6], '', 'Flight time stays owned by Flights');
assert.throws(() => read(change('Plan', 1, 6, '09:00')), /belong to Flights/);
assert.throws(() => read(change('Plan', 4, 9, 'skipped')), /cannot skip/);
assert.throws(() => read(change('Plan', 4, 6, '10:00')), /Overlapping/);
assert.throws(() => read(change('Plan', 5, 4, 'unknown-place')), /Unresolved/);
assert.throws(() => read(change('Plan', 5, 1, 'unknown-day')), /Unresolved/);
for (const value of ['1.5', '1x', '1e2', 'Infinity', '01', ' 1 ']) assert.throws(() => read(change('Plan', 5, 2, value)), /order/);
assert.throws(() => read(change('Days', 2, 1, workbook.tables.Days[1][1])), /Duplicate/);
assert.throws(() => read(change('Stays', 1, 9, -1)), /booking amount/i);
assert.equal(result.costs[0].cost.totalMinor, 96000);
assert.equal(result.costs[0].cost.nights, 3);
assert.equal(toMinor('911.62', 'SGD'), 91162);
assert.equal(toMinor('115868', 'JPY'), 115868);
assert.equal(toMinor('1.234', 'KWD'), 1234);
for (const [value, currency] of [['1.1', 'JPY'], ['1.234', 'SGD'], ['1e2', 'SGD'], ['1,000', 'SGD'], ['9007199254740992', 'JPY']]) assert.throws(() => toMinor(value, currency));
assert.throws(() => read(change('Reading', 1, 6, '')), /bilingual/);
assert.throws(() => read(change('Media', 1, 1, 'http://example.org/image.jpg')), /HTTPS/);
assert.throws(() => read(change('Photos', 1, 1, 'unknown-asset')), /Unresolved/);
assert.throws(() => read(change('Quiz Questions', 1, 12, 'E')), /quiz answer/);
assert.throws(() => read(change('Passengers', 1, 3, 'Unverified cabin')), /cabin/);
for (const mutate of [
  w => { w.extra = true; },
  w => { w.tables.Unknown = []; },
  w => { w.tables.Plan[0].push('Unexpected'); },
  w => { w.tables.Plan[1].push('Unexpected value'); },
  w => { w.tables.Plan[2][0] = w.tables.Plan[1][0]; },
  w => { w.tables.Passengers.push(clone(w.tables.Passengers[1])); },
  w => { w.tables.Plan = w.tables.Plan.filter(row => row[0] !== 'event-3-4-all'); },
]) { const bad = clone(workbook); mutate(bad); assert.throws(() => read(bad)); }
assert.equal(result.events.find(event => event.State === 'skipped').Kind, 'attraction');
assert.equal(result.events.filter(event => event.Party !== 'all').length, 2);
const views = presentation(workbook), names = [...Object.keys(views), ...Object.keys(workbook.tables)];
assert.equal(new Set(names).size, names.length);
for (const name of names) {
  const rows = views[name] ?? workbook.tables[name];
  for (const operation of operations(name, rows)) assert.equal(operation.sheet_title, title(name), 'Prototype mutations cannot target live tabs');
}
assert.ok(views.Summary[1][0].formula.includes("'Prototype Plan'"));
assert.deepEqual(workbook, original);
console.log('Synthetic workbook prototype passed: single-owner event/booking clocks, linked references, bilingual content, unknown-column/type/ID rejection, branch meals/chronology, retained skips, currency validation and isolated prototype-only tab writes. No live integration implied.');
