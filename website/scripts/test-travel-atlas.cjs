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
const header = 'City\tCountry\tLatitude\tLongitude\tCoordinate source\tPlace type\n';
const tsv = header + '1.69\t0.53\nRiver & Hill\tExample A\t1\t0.5\thttps://www.geonames.org/100\tlocality\nriver & hill\tExample A\t1\t0.5\thttps://www.geonames.org/100\tlocality\nExample island\tExample A\t1\t30.5\thttps://www.wikidata.org/wiki/Q100\tregion\nGarden <script>\tExample B\t1\t20.5\thttps://www.geonames.org/200\tlandmark\n';
const before = JSON.stringify(geography);
const visits = parseVisits(tsv, geography);
assert.equal(visits.placeCount, 3);
assert.equal(visits.countries.size, 2);
assert.equal(visits.duplicates, 1);
assert.equal(visits.skippedNumeric, 1);
assert.deepEqual(atlasSummary(geography, visits), { countries: 2, places: 3, continents: 1 });
assert.ok(visits.regions.has('CCC'), 'Explicitly visited territory is visible');
assert.ok(!visits.regions.has('DDD'), 'Unvisited sister territories stay unvisited');
assert.throws(() => parseVisits(header+'Example\tUnknown country', geography), /Unrecognized country/);
assert.throws(() => parseVisits(header+'Example\t', geography), /Missing city\/country/);
assert.throws(() => parseVisits('Destination\nExample', geography), /City and Country/);
assert.throws(() => parseVisits(header+'1.2\t0.3', geography), /empty/);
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
  assert.equal((svg.match(/class="place-pin"/g) ?? []).length, 3, 'Every unique place has a marker');
  assert.doesNotMatch(svg, /class="visited"|country-pin/, 'Visits never shade a whole country or use country pins');
  assert.match(svg, /data-country="DDD" class="land"/);
  assert.match(svg, /aria-labelledby="atlas-title atlas-desc"/);
  assert.match(svg, language === 'en' ? /countries &amp; regions/ : /个国家及地区/);
  assert.ok(svg.includes(dark ? '#292720' : '#f7f3e9'));
  assert.equal(svg, renderAtlas(geography, visits, { language, dark }), 'Artwork is reproducible');
}
// Country label coordinates never supply or suppress place markers.
const labelled = structuredClone(geography);
Object.assign(labelled.features[0].properties, { LABEL_X: 1, LABEL_Y: 1, LABELRANK: 1 });
const labelledSvg = renderAtlas(labelled, visits);
assert.equal((labelledSvg.match(/class="place-pin"/g) ?? []).length, 3);
assert.match(labelledSvg, /Regional reference point/);
assert.doesNotMatch(labelledSvg, /country-pin/);
assert.match(labelledSvg, /class="compass"/);
assert.match(labelledSvg, /pattern id="grain"/);
assert.doesNotMatch(renderAtlas(geography, visits), /class="country-pin"/);
assert.equal(JSON.stringify(geography), before, 'Source geography is not modified');
const moved = parseVisits(tsv.replaceAll('\t1\t0.5\t', '\t1\t1.5\t'), geography);
assert.notEqual(renderAtlas(geography, moved), renderAtlas(geography, visits), 'Moving a place within the same country moves its marker');
for (const row of [
 'Example\tExample A\t\t1\thttps://www.geonames.org/1\tlocality',
 'Example\tExample A\t91\t1\thttps://www.geonames.org/1\tlocality',
 'Example\tExample A\t1\t181\thttps://www.geonames.org/1\tlocality',
 'Example\tExample A\t1\t1\t\tlocality',
 'Example\tExample A\t1\t1\thttps://example.com\tlocality',
 'Example\tExample A\t1\t1\thttps://www.geonames.org/1\tguess'
]) assert.throws(() => parseVisits(header+row, geography));
assert.throws(() => parseVisits('City\tCountry\nExample\tExample A', geography), /Place markers need/);
assert.throws(() => parseVisits(tsv+'River & Hill\tExample A\t1\t5\thttps://www.geonames.org/100\tlocality', geography), /Conflicting duplicate/);

// Actual artwork must remain self-contained and shipped, but tests never embed its visits.
const summary = JSON.parse(fs.readFileSync(path.join(__dirname, '../dist/images/travel-history/summary.json'), 'utf8'));
assert.deepEqual(Object.keys(summary).sort(), ['continents', 'countries', 'places']);
assert.ok(Object.values(summary).every(value => Number.isSafeInteger(value) && value > 0));
assert.ok(summary.places >= summary.countries && summary.continents <= 7);
let markerGeometry;
for (const language of ['en', 'zh']) for (const dark of [false, true]) {
  const file = 'world-visited-' + language + (dark ? '-dark' : '') + '.svg';
  const svg = fs.readFileSync(path.join(__dirname, '../dist/images/travel-history', file), 'utf8');
  assert.match(svg, /^<svg /);
  assert.match(svg, /Natural Earth 5\.1\.2/);
  assert.equal((svg.match(/class="place-pin"/g) ?? []).length, summary.places);
  assert.doesNotMatch(svg, /country-pin|class="visited"/);
  const identities = [...svg.matchAll(/class="place-pin" data-place="([^"]+)" data-region="([^"]+)"/g)].map(match => match[2]+'/'+match[1]);
  assert.equal(new Set(identities).size, summary.places);
  const markers = [...svg.matchAll(/<g class="place-pin"[^>]*><title>[^<]*<\/title><circle cx="([^"]+)" cy="([^"]+)"/g)]
    .map((match, index) => [identities[index], Number(match[1]), Number(match[2])]);
  assert.equal(markers.length, summary.places);
  assert.ok(markers.every(([, x, y]) => Number.isFinite(x) && Number.isFinite(y) && x >= 30 && x <= 1570 && y >= 45 && y <= 740), 'Every marker is on the visible map');
  if (markerGeometry) assert.deepEqual(markers, markerGeometry, 'Both languages and themes preserve identical place locations');
  else markerGeometry = markers;
  assert.match(svg, /GeoNames, CC BY 4\.0/);
  assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|(?:href|src)=|NaN|Infinity/);
  assert.ok(Buffer.byteLength(svg) < 450_000, 'Keep the static atlas small enough for mobile');
}
console.log('Travel atlas passed: deduplication, no invented countries, sourced place coordinates, no country shading, coordinate/conflict guards, projection, escaped offline SVGs and both languages/themes.');
