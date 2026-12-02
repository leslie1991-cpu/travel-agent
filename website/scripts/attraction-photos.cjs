const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Keep this selection order identical to stopPhoto() in the shared renderer.
function primaryPhoto(stop, images = {}) {
  const artwork = (stop.guide?.gallery ?? []).filter(item => item.kind === 'illustration');
  const artKeys = new Set(artwork.map(item => item.image));
  const artPaths = new Set(artwork.map(item => images[item.image]?.path).filter(Boolean));
  const photographic = key => key && !artKeys.has(key) && !artPaths.has(images[key]?.path);
  if (stop.photo !== undefined) return photographic(stop.photo) ? stop.photo : undefined;
  const types = [stop.type, stop.typeZh].flat().join(' ').toLowerCase();
  const foodOnly = /\bfood\b|餐饮|餐飲|用餐/.test(types) &&
    !/attraction|sightseeing|\bvisit\b|shopping|景点|景點|观光|觀光|购物|購物/.test(types);
  if (foodOnly && !stop.photoRequired && !stop.images?.length) return undefined;
  return stop.guide?.gallery?.find(item => item.kind !== 'illustration' && photographic(item.image))?.image ??
    stop.images?.find(photographic);
}
const attraction = type => /attraction|sightseeing|\bvisit\b|shopping|景点|景點|观光|觀光|购物|購物/.test(
  (Array.isArray(type) ? type.join(' ') : String(type ?? '')).toLowerCase());

function attractionPhotos(trip, label) {
  const required = trip.sections.overview?.attractionPhotos === 'required';
  const records = [];
  for (const day of trip.days) {
    const overlays = trip.sections.route?.[day.date]?.stops ?? [];
    // An omitted overlay must not exempt a source attraction from the contract.
    const stops = overlays.concat(day.stops.flatMap((stop, i) =>
      overlays.some(item => item.sourceOrder === i + 1) ? [] : [{ ...stop, sourceOrder: i + 1 }]));
    for (const [index, overlay] of stops.entries()) {
      const source = day.stops[(overlay.sourceOrder ?? 0) - 1];
      const stop = { ...source, ...overlay };
      const location = label + '/route ' + day.date + '.stops[' + index + ']';
      if (stop.photoRequired !== undefined) assert.equal(stop.photoRequired, true, 'photoRequired can only add coverage: ' + location);
      if (stop.photo !== undefined) assert.match(stop.photo, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected photo image key: ' + location);
      const isAttraction = attraction(source?.type) || attraction(stop.type) || stop.photoRequired === true;
      const key = primaryPhoto(stop, trip.images);
      if (!required && stop.photo === undefined && !stop.photoRequired) continue;
      if (!isAttraction && stop.photo === undefined) continue;
      if (stop.photo !== undefined) assert.ok(key, 'Artwork cannot fulfil attraction photography: ' + location);
      assert.ok(key, 'Missing attraction photo: ' + location);
      const asset = trip.images?.[key];
      assert.ok(asset, 'Unknown attraction photo key: ' + location);
      assert.ok(/^\/images\/[a-z0-9/_-]+\.(?:webp|jpe?g|png|avif)$/i.test(asset.path ?? ''),
        'Attraction photo must be a stored raster image: ' + location);
      assert.ok(Array.isArray(asset.alt) && asset.alt.length === 2 && asset.alt.every(value => typeof value === 'string' && value.trim()),
        'Missing bilingual attraction photo alt text: ' + location);
      const overview = trip.sections.overview;
      const headerKeys = [overview?.illustratedHeader ? overview.image : undefined,
        trip.sections.route?.[day.date]?.illustration, trip.sections.arrival?.[day.date]?.illustration].filter(Boolean);
      assert.ok(!headerKeys.includes(key) && !/watercolou?r|illustration|水彩|插画|插畫/i.test(asset.alt.join(' ')),
        'Artwork cannot fulfil attraction photography: ' + location);
      records.push({ trip: label, date: day.date, stopIndex: index, sourceOrder: stop.sourceOrder,
        key, path: asset.path, optional: stop.optional === true || /optional|可选/.test(String(stop.type).toLowerCase()) });
    }
  }
  return records;
}

function auditAttractionPhotos(data, directory) {
  const root = path.resolve(directory);
  const records = Object.entries(data.trips).flatMap(([slug, trip]) => attractionPhotos(trip, slug));
  for (const record of records) {
    const file = path.resolve(root, '.' + record.path);
    const location = record.trip + '/route ' + record.date + '.stops[' + record.stopIndex + ']';
    assert.ok(file.startsWith(root + path.sep) && fs.statSync(file, { throwIfNoEntry: false })?.isFile(),
      'Missing stored attraction photo: ' + location);
    assert.ok(fs.realpathSync(file).startsWith(fs.realpathSync(root) + path.sep), 'Attraction photo escapes asset directory: ' + location);
    const bytes = fs.readFileSync(file).subarray(0, 16);
    const raster = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
      bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') ||
      (bytes.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(bytes.toString('ascii', 8, 16)));
    assert.ok(raster, 'Invalid stored attraction photo bytes: ' + location);
  }
  // File signatures prove format, not photographic subject or licensing.
  return { total: records.length, records, subjectAndRightsReviewRequired: true };
}

module.exports = { primaryPhoto, attractionPhotos, auditAttractionPhotos };

if (require.main === module) {
  try {
    const file = path.resolve(process.argv[2] ?? path.join(__dirname, '../dist/trips.json'));
    const report = auditAttractionPhotos(JSON.parse(fs.readFileSync(file, 'utf8')), path.dirname(file));
    console.log(JSON.stringify({ total: report.total, subjectAndRightsReviewRequired: true }));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
