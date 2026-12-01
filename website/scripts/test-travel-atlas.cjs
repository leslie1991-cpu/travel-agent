const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { equalEarth, parseVisits, renderAtlas, atlasSummary } = require('./create-travel-atlas.cjs');

// Invented places and simple geometry; no personal travel records in fixtures.
function country(code, name, longitude, sovereign = code) {
  return { type: 'Feature', properties: { ADM0_A3: code, ADMIN: name, NAME_ZH: '示例地区', SOV_A3: sovereign, CONTINENT: 'Example continent' },
    geometry: { type: 'Polygon', coordinates: [[[longitude, 0], [longitude + 2, 0], [longitude + 2, 2], [longitude, 2], [longitude, 0]]] } };
}
const geography = { type: 'FeatureCollection', features: [country('AAA', 'Example A', 0),
  country('BBB', 'Example B', 20), country('CCC', 'Example island', 30, 'AAA'),
  country('DDD', 'Other island', 40, 'AAA')] };
const tsv = 'City\tCountry\n1.69\t0.53\nRiver & Hill\tExample A\nriver & hill\tExample A\nExample island\tExample A\nGarden <script>\tExample B\n';
const before = JSON.stringify(geography);
const visits = parseVisits(tsv, geography);
assert.equal(visits.placeCount, 3);
assert.equal(visits.countries.size, 2);
assert.equal(visits.duplicates, 1);
assert.equal(visits.skippedNumeric, 1);
assert.deepEqual(atlasSummary(geography, visits), { countries: 2, places: 3, continents: 1 });
assert.ok(visits.regions.has('CCC'), 'Explicitly visited territory is visible');
assert.ok(!visits.regions.has('DDD'), 'Unvisited sister territories stay unvisited');
assert.throws(() => parseVisits('City\tCountry\nExample\tUnknown country', geography), /Unrecognized country/);
assert.throws(() => parseVisits('City\tCountry\nExample\t', geography), /Missing city\/country/);
assert.throws(() => parseVisits('Destination\nExample', geography), /City and Country/);
assert.throws(() => parseVisits('City\tCountry\n1.2\t0.3', geography), /empty/);
assert.deepEqual(equalEarth(0, 0), [0, 0]);
const [east, north] = equalEarth(90, 45), [west, south] = equalEarth(-90, -45);
assert.ok(Math.abs(east + west) < 1e-12 && Math.abs(north + south) < 1e-12, 'Projection is symmetric');
assert.ok(Math.abs(equalEarth(180, 0)[0] - 2.706629983696074) < 1e-12, 'Equal Earth equatorial extent');
assert.throws(() => equalEarth(181, 0), /coordinate/);
assert.throws(() => equalEarth(0, NaN), /coordinate/);
for (const language of ['en', 'zh']) for (const dark of [false, true]) {
  const svg = renderAtlas(geography, visits, { language, dark });
  assert.match(svg, /River &amp; Hill/);
  assert.match(svg, /Garden &lt;script&gt;/);
  assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|(?:href|src)=|NaN|Infinity/);
  assert.equal((svg.match(/class="visited"/g) ?? []).length, 3);
  assert.match(svg, /data-country="DDD" class="unvisited"/);
  assert.match(svg, /aria-labelledby="atlas-title atlas-desc"/);
  assert.match(svg, language === 'en' ? /countries &amp; regions/ : /个国家及地区/);
  assert.ok(svg.includes(dark ? '#292720' : '#f7f3e9'));
  assert.equal(svg, renderAtlas(geography, visits, { language, dark }), 'Artwork is reproducible');
}
// Label coordinates are optional: never guess pins for features lacking them.
const labelled = structuredClone(geography);
Object.assign(labelled.features[0].properties, { LABEL_X: 1, LABEL_Y: 1, LABELRANK: 1 });
const labelledSvg = renderAtlas(labelled, visits);
assert.equal((labelledSvg.match(/class="country-pin"/g) ?? []).length, 1);
assert.match(labelledSvg, /not a city coordinate/);
assert.match(labelledSvg, /class="compass"/);
assert.match(labelledSvg, /pattern id="grain"/);
assert.doesNotMatch(renderAtlas(geography, visits), /class="country-pin"/);
assert.equal(JSON.stringify(geography), before, 'Source geography is not modified');

// Actual artwork must remain self-contained and shipped, but tests never embed its visits.
const summary = JSON.parse(fs.readFileSync(path.join(__dirname, '../dist/images/travel-history/summary.json'), 'utf8'));
assert.deepEqual(Object.keys(summary).sort(), ['continents', 'countries', 'places']);
assert.ok(Object.values(summary).every(value => Number.isSafeInteger(value) && value > 0));
assert.ok(summary.places >= summary.countries && summary.continents <= 7);
for (const language of ['en', 'zh']) for (const dark of [false, true]) {
  const file = 'world-visited-' + language + (dark ? '-dark' : '') + '.svg';
  const svg = fs.readFileSync(path.join(__dirname, '../dist/images/travel-history', file), 'utf8');
  assert.match(svg, /^<svg /);
  assert.match(svg, /Natural Earth 5\.1\.2/);
  assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|(?:href|src)=|NaN|Infinity/);
  assert.ok(Buffer.byteLength(svg) < 450_000, 'Keep the static atlas small enough for mobile');
}
console.log('Travel atlas passed: deduplication, no invented countries, explicit territories, projection, escaped offline SVGs and both languages/themes.');
