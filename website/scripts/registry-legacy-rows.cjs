// Pure legacy Registry rows shared by source intake and the website importer.
const assert = require('node:assert/strict');
const registryColumns = ['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Time zone', 'Spreadsheet ID'];
const archiveColumns = ['Slug', 'Trip code', 'Name (EN)', 'Name (中文)', 'Flag', 'Month', 'Planner filename'];
const reservedSlugs = new Set(['images', 'assets', 'constructor', 'prototype', 'registry', 'pastTrips', 'sourceRouting', 'retrievedAt', 'updated']);
const slugPattern = /^[a-z][a-z0-9-]*$/;

function readRegistry(rows) {
  assert.ok(Array.isArray(rows) && rows.length, 'Missing Trip Registry data');
  assert.deepEqual(rows[0], registryColumns, 'Unexpected Trip Registry headers');
  const registered = new Set();
  const codes = new Set();
  const spreadsheets = new Set();
  const trips = rows.slice(1).filter(row => row.some(Boolean)).map(([key, code, name, nameZh, flag, timezone, spreadsheet]) => {
    assert.ok(typeof key === 'string' && slugPattern.test(key), 'Invalid trip slug');
    assert.ok(!reservedSlugs.has(key) && !registered.has(key), 'Reserved or duplicate trip slug: ' + key);
    assert.ok(code && name && nameZh && timezone && spreadsheet, 'Incomplete bilingual registry row for ' + key);
    assert.ok(!codes.has(code), 'Duplicate trip code: ' + code);
    assert.match(spreadsheet, /^[A-Za-z0-9_-]+$/, 'Invalid spreadsheet ID for ' + key);
    assert.ok(!spreadsheets.has(spreadsheet), 'A trip spreadsheet is registered more than once: ' + key);
    new Intl.DateTimeFormat('en', { timeZone: timezone });
    registered.add(key);
    codes.add(code);
    spreadsheets.add(spreadsheet);
    return { key, code, name, nameZh, flag: flag || '', timezone, spreadsheet };
  });
  assert.ok(trips.length, 'Trip Registry is empty');
  return trips;
}

function readArchive(rows, entries) {
  if (rows === undefined) return [];
  assert.deepEqual(rows[0], archiveColumns, 'Unexpected Past Trips headers');
  const slugs = new Set(entries.map(entry => entry.key));
  const codes = new Set(entries.map(entry => entry.code));
  return rows.slice(1).filter(row => row.some(Boolean)).map(([key, code, name, nameZh, flag, month, filename]) => {
    assert.match(key, slugPattern, 'Invalid Past Trips slug');
    assert.ok(!reservedSlugs.has(key) && !slugs.has(key), 'Reserved or duplicate Past Trips slug: ' + key);
    assert.ok(code && name && nameZh && filename, 'Incomplete bilingual Past Trips row for ' + key);
    assert.ok(!codes.has(code), 'Duplicate trip code: ' + code);
    assert.match(month, /^\d{4}-(?:0[1-9]|1[0-2])$/, 'Invalid Past Trips month for ' + key);
    slugs.add(key);
    codes.add(code);
    return { key, code, name, nameZh, flag: flag || '', month, filename };
  });
}

module.exports = { readRegistry, readArchive };
