const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function auditImages(data, directory) {
  const root = path.resolve(directory);
  const highlights = [];
  for (const [trip, itinerary] of Object.entries(data.trips)) {
    for (const [date, route] of Object.entries(itinerary.sections.route ?? {})) {
      route.stops.forEach((stop, stopIndex) => (stop.guide?.highlights ?? []).forEach((highlight, index) => {
        const asset = highlight.image && itinerary.images[highlight.image];
        const record = { trip, date, stopIndex, index, imageKey: highlight.image ?? null,
          stored: false, localBytes: null, attributionRecorded: Boolean(asset?.credit && asset?.source),
          proposalOnly: Boolean(highlight.imageAsset && !asset) };
        if (asset?.path?.startsWith('/')) {
          const file = path.resolve(root, '.' + asset.path);
          assert.ok(file.startsWith(root + path.sep), 'Image path escapes the static output directory');
          assert.ok(fs.statSync(file, { throwIfNoEntry: false })?.isFile(), 'Missing stored highlight image at ' + trip + '/route ' + date + '/stops[' + stopIndex + ']/highlights[' + index + ']');
          const bytes = fs.readFileSync(file);
          const format = bytes.subarray(0, 16);
          const supported = format.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
            format.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
            (format.toString('ascii', 0, 4) === 'RIFF' && format.toString('ascii', 8, 12) === 'WEBP') ||
            /^GIF8[79]a/.test(format.toString('ascii')) ||
            (format.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(format.toString('ascii', 8, 16))) ||
            /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/.test(bytes.subarray(0, 1024).toString('utf8'));
          assert.ok(supported, 'Stored highlight does not contain a supported image: ' + highlight.image);
          record.stored = true;
          record.localBytes = bytes.length;
        }
        // A source page, proposed image search, or a file on disk does not prove visual fidelity or usage rights.
        record.visualReviewRequired = true;
        record.licenseReviewRequired = true;
        highlights.push(record);
      }));
    }
  }
  return { total: highlights.length, stored: highlights.filter(item => item.stored).length,
    pending: highlights.filter(item => !item.stored).length, highlights };
}

if (require.main === module) {
  try {
    const file = process.argv[2] || path.resolve(__dirname, '../dist/trips.json');
    const report = auditImages(JSON.parse(fs.readFileSync(file, 'utf8')), path.dirname(file));
    if (process.argv.includes('--require-complete')) assert.equal(report.pending, 0, 'Highlight photography is incomplete: ' + report.pending + ' image mappings remain pending');
    console.log(JSON.stringify(report, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { auditImages };
