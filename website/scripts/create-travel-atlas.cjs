// Build an original, offline SVG artwork from a supplied completed-travel list.
// No bookings, trip datasets, geocoding service, runtime dependency or network access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const xml = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[character]));

function parseVisits(tsv, geography) {
  assert.equal(geography.type, 'FeatureCollection', 'Expected Natural Earth GeoJSON');
  const lookup = new Map();
  for (const feature of geography.features) {
    const properties = feature.properties;
    for (const field of ['ADMIN', 'NAME', 'NAME_EN', 'NAME_LONG', 'FORMAL_EN', 'ADM0_A3', 'ISO_A3_EH']) {
      const label = properties[field];
      if (label && label !== '-99') lookup.set(label.toLowerCase(), properties.ADM0_A3);
    }
  }
  const rows = tsv.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = rows.shift().split('\t').map(value => value.trim().toLowerCase());
  const cityIndex = header.indexOf('city'), countryIndex = header.indexOf('country');
  assert.ok(cityIndex >= 0 && countryIndex >= 0, 'List needs City and Country columns');
  const places = new Map();
  let skippedNumeric = 0, duplicates = 0;
  for (let index = 0; index < rows.length; index++) {
    if (!rows[index].trim()) continue;
    const row = rows[index].split('\t');
    const city = row[cityIndex]?.trim(), country = row[countryIndex]?.trim();
    assert.ok(city && country, 'Missing city/country at source row ' + (index + 2));
    // Ignore a spreadsheet's stray numeric summary row; never geocode it.
    if (/^[\d.]+$/.test(city) && /^[\d.]+$/.test(country)) { skippedNumeric++; continue; }
    const code = lookup.get(country.toLowerCase());
    assert.ok(code, 'Unrecognized country at source row ' + (index + 2));
    const identity = code + '/' + city.toLocaleLowerCase('en');
    if (places.has(identity)) duplicates++;
    else places.set(identity, { city, code });
  }
  assert.ok(places.size, 'Completed-travel list is empty');
  const countries = new Map();
  for (const { city, code } of places.values()) {
    if (!countries.has(code)) countries.set(code, []);
    countries.get(code).push(city);
  }
  // Natural Earth draws some territories separately. Highlight an explicitly
  // listed place in one without also marking unvisited sister territories.
  const regions = new Map(countries);
  const features = new Map(geography.features.map(feature => [feature.properties.ADM0_A3, feature.properties]));
  for (const { city, code } of places.values()) {
    const regionCode = lookup.get(city.toLowerCase());
    if (regionCode && regionCode !== code && features.get(regionCode).SOV_A3 &&
      features.get(regionCode).SOV_A3 === features.get(code).SOV_A3) {
      if (!regions.has(regionCode)) regions.set(regionCode, []);
      regions.get(regionCode).push(city);
    }
  }
  return { countries, regions, placeCount: places.size, skippedNumeric, duplicates };
}

// Equal Earth, spherical form. Preserves area, not shape, distance or angles.
// https://proj.org/en/stable/operations/projections/eqearth.html
function equalEarth(longitude, latitude) {
  assert.ok(Number.isFinite(longitude) && Number.isFinite(latitude) &&
    Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90, 'Invalid map coordinate');
  const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796;
  const theta = Math.asin(Math.sqrt(3) / 2 * Math.sin(latitude * Math.PI / 180));
  const t2 = theta * theta, t6 = t2 * t2 * t2;
  return [longitude * Math.PI / 180 * Math.cos(theta) /
    (Math.sqrt(3) / 2 * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))),
  theta * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}

const point = ([longitude, latitude]) => {
  const [x, y] = equalEarth(longitude, latitude);
  return [800 + x * 270, 412 - y * 270];
};

// Douglas-Peucker in projected pixels retains small islands while keeping SVGs compact.
function simplify(points, tolerance = 0.28) {
  if (points.length <= 2) return points;
  const first = points[0], last = points.at(-1);
  const dx = last[0] - first[0], dy = last[1] - first[1], length = dx * dx + dy * dy;
  let distance = tolerance * tolerance, furthest = 0;
  for (let index = 1; index < points.length - 1; index++) {
    const t = length ? Math.max(0, Math.min(1, ((points[index][0] - first[0]) * dx + (points[index][1] - first[1]) * dy) / length)) : 0;
    const d = (points[index][0] - first[0] - t * dx) ** 2 + (points[index][1] - first[1] - t * dy) ** 2;
    if (d > distance) { distance = d; furthest = index; }
  }
  return furthest ? [...simplify(points.slice(0, furthest + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(furthest), tolerance)] : [first, last];
}

const line = points => simplify(points).map(([x, y], index) =>
  (index ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1)).join('');

function featurePath(feature) {
  const geometry = feature.geometry;
  assert.ok(['Polygon', 'MultiPolygon'].includes(geometry.type), 'Expected country polygons');
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.flatMap(polygon => polygon.map(ring => line(ring.map(point)) + 'Z')).join('');
}

function atlasSummary(geography, visits) {
  const continents = new Set(geography.features.filter(feature => visits.countries.has(feature.properties.ADM0_A3)).map(feature => feature.properties.CONTINENT));
  return { countries: visits.countries.size, places: visits.placeCount, continents: continents.size };
}

function renderAtlas(geography, visits, { language = 'en', dark = false } = {}) {
  const zh = language === 'zh', local = (english, chinese) => zh ? chinese : english;
  const palette = dark
    ? { paper: '#16221c', ocean: '#1b2c24', land: '#35483c', visited: '#9bae91', ink: '#f4eee3', muted: '#b7c3b0', grid: '#405447', border: '#1d3026', accent: '#f0b391' }
    : { paper: '#f7f3e9', ocean: '#f1f0e4', land: '#dddFcf', visited: '#54745e', ink: '#233e30', muted: '#67735f', grid: '#d8dbce', border: '#f7f3e9', accent: '#a65d3d' };
  const features = geography.features.filter(feature => feature.properties.ADM0_A3 !== 'ATA');
  const codes = new Set(features.map(feature => feature.properties.ADM0_A3));
  for (const code of visits.regions.keys()) assert.ok(codes.has(code), 'Visited region missing from map geometry');
  const continents = new Set(features.filter(feature => visits.countries.has(feature.properties.ADM0_A3)).map(feature => feature.properties.CONTINENT));
  const countryName = feature => zh ? (feature.properties.ADM0_A3 === 'TWN' ? '台湾' : feature.properties.NAME_ZH || feature.properties.ADMIN) : feature.properties.ADMIN;
  const inventory = features.filter(feature => visits.countries.has(feature.properties.ADM0_A3)).map(feature =>
    countryName(feature) + ': ' + visits.countries.get(feature.properties.ADM0_A3).join(', ')).join('; ');
  let graticule = '';
  for (let latitude = -60; latitude <= 80; latitude += 20) graticule += '<path d="' + line(Array.from({ length: 181 }, (_, i) => point([-180 + i * 2, latitude]))) + '"/>';
  for (let longitude = -180; longitude <= 180; longitude += 30) graticule += '<path d="' + line(Array.from({ length: 146 }, (_, i) => point([longitude, -60 + i]))) + '"/>';
  const shapes = features.map(feature => {
    const visited = visits.regions.get(feature.properties.ADM0_A3);
    const title = countryName(feature) + (visited ? ' · ' + visited.join(', ') : '');
    return '<path data-country="' + xml(feature.properties.ADM0_A3) + '" class="' + (visited ? 'visited' : 'unvisited') + '" d="' + featurePath(feature) + '"><title>' + xml(title) + '</title></path>';
  }).join('');
  // Natural Earth's label position makes this island visible at world scale.
  // It is a country marker, not an inferred hotel/city coordinate.
  const singapore = features.find(feature => feature.properties.ADM0_A3 === 'SGP');
  let home = '';
  if (singapore && visits.countries.has('SGP')) {
    const [x, y] = point([singapore.properties.LABEL_X, singapore.properties.LABEL_Y]);
    home = '<g class="home"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="8" fill="' + palette.paper + '"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.5" fill="' + palette.accent + '"/><path d="M' + (x - 7).toFixed(1) + ',' + (y + 7).toFixed(1) + 'l-35,75h-105" fill="none" stroke="' + palette.accent + '" stroke-width="1.3"/><text x="' + (x - 47).toFixed(1) + '" y="' + (y + 74).toFixed(1) + '" text-anchor="end" fill="' + palette.accent + '" font-size="19">' + local('Singapore', '新加坡') + '</text></g>';
  }
  const stats = [[visits.countries.size, local('countries & regions', '个国家及地区')],
    [visits.placeCount, local('places visited', '处足迹')], [continents.size, local('continents', '大洲')]];
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="940" viewBox="0 0 1600 940" role="img" aria-labelledby="atlas-title atlas-desc" lang="' + (zh ? 'zh-Hans' : 'en') + '">' +
    '<title id="atlas-title">' + local('Places I have been', '去过的地方') + '</title><desc id="atlas-desc">' + xml(inventory) + '</desc>' +
    '<metadata>Original Emilie Travel artwork. Natural Earth 5.1.2, 1:50m Admin 0 countries, public domain. Equal Earth projection. Completed visits supplied by the owner; no planned trips included.</metadata>' +
    '<style>text{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.visited{fill:' + palette.visited + '}.unvisited{fill:' + palette.land + '}path.visited:hover{fill:' + palette.accent + '}</style>' +
    '<defs><radialGradient id="paper"><stop stop-color="' + palette.ocean + '"/><stop offset="1" stop-color="' + palette.paper + '"/></radialGradient><clipPath id="world-clip"><rect x="30" y="45" width="1540" height="695" rx="18"/></clipPath></defs>' +
    '<rect width="1600" height="940" fill="' + palette.paper + '"/><rect x="30" y="45" width="1540" height="695" rx="18" fill="url(#paper)"/>' +
    '<g clip-path="url(#world-clip)"><g fill="none" stroke="' + palette.grid + '" stroke-width="0.7" opacity="0.7">' + graticule + '</g>' +
    '<g stroke="' + palette.border + '" stroke-width="0.7" stroke-linejoin="round" fill-rule="evenodd">' + shapes + '</g>' + home + '</g>' +
    '<g fill="' + palette.muted + '" font-size="19" font-style="italic" text-anchor="middle"><text x="295" y="478">' + local('Pacific Ocean', '太平洋') + '</text><text x="708" y="412">' + local('Atlantic Ocean', '大西洋') + '</text><text x="1054" y="593">' + local('Indian Ocean', '印度洋') + '</text></g>' +
    '<path d="M96 773H1504" stroke="' + palette.grid + '"/>' +
    stats.map(([count, label], index) => '<g transform="translate(' + (290 + index * 510) + ' 846)" text-anchor="middle"><text fill="' + palette.ink + '" font-size="57" font-weight="500" style="font-variant-numeric:tabular-nums">' + count + '</text><text y="36" fill="' + palette.muted + '" font-size="23">' + xml(label) + '</text></g>').join('') + '</svg>\n';
}

if (require.main === module) {
  const [listFile, geographyFile, output] = process.argv.slice(2);
  assert.ok(listFile && geographyFile && output, 'Usage: node create-travel-atlas.cjs /private/visits.tsv /private/countries.geojson output-directory');
  const geography = JSON.parse(fs.readFileSync(geographyFile, 'utf8'));
  const visits = parseVisits(fs.readFileSync(listFile, 'utf8'), geography);
  const assets = [];
  for (const language of ['en', 'zh']) for (const dark of [false, true]) {
    assets.push(['world-visited-' + language + (dark ? '-dark' : '') + '.svg', renderAtlas(geography, visits, { language, dark })]);
  }
  fs.mkdirSync(output, { recursive: true });
  for (const [file, svg] of assets) fs.writeFileSync(path.join(output, file), svg);
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(atlasSummary(geography, visits)) + '\n');
  console.log('Created four atlas assets: ' + visits.countries.size + ' countries/regions, ' + visits.placeCount + ' places; ' + visits.duplicates + ' duplicates and ' + visits.skippedNumeric + ' numeric rows excluded.');
}

module.exports = { parseVisits, equalEarth, renderAtlas, atlasSummary };
