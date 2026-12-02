const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { renderPages } = require('./import-website-data.cjs');
const { checkPrivacy } = require('./privacy-check.cjs');
const { projectExport } = require('./export-policy.cjs');
const schema = require('./website-schema.cjs');

// Generate a local review page from the real shared app, not a separate card mockup.
function previewDayStandard(source, slug, template) {
  const data = projectExport(source);
  checkPrivacy(data, { includePublicFlightDetails: true });
  assert.ok(data.trips[slug], 'Unknown review trip');
  schema.timelineTiming(data.trips[slug], slug);
  const page = [...renderPages(data, template).values()].find(html => html.includes('data-trip="' + slug + '"'));
  assert.ok(page, 'Trip page missing');
  const options = data.trips[slug].days.map((day, index) => '<option value="' + index + '">' +
    escapeHtml(day.label + ' · ' + day.date) + '</option>').join('');
  const controls = '<aside class="day-review-controls" aria-label="Day layout review">' +
    '<label for="day-review-select">Review day</label><select id="day-review-select">' + options + '</select>' +
    '<small>Local review · planning times are estimates</small></aside>';
  const css = '.day-review-controls{max-width:520px;margin:12px auto;padding:8px 16px;display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:.85rem}' +
    '.day-review-controls select{font:inherit;background:var(--paper);color:var(--ink);padding:6px 8px;border:1px solid var(--border);border-radius:8px}' +
    '.day-review-controls small{color:var(--muted)}';
  const init = 'init();\nconst reviewSelect=document.getElementById("day-review-select");\nconst reviewShow=show;show=function(day){reviewShow(day);if(day>=0)reviewSelect.value=String(day);};\nreviewSelect.addEventListener("change",()=>show(Number(reviewSelect.value)));\nshow(0);';
  assert.ok(page.includes('init();\n</script>'), 'Review init anchor missing');
  return page.replace('</style>', css + '\n</style>').replace(/(<body[^>]*>)/, '$1' + controls)
    .replace('init();\n</script>', init + '\n</script>');
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
if (require.main === module) {
  try {
    const [input, slug, output] = process.argv.slice(2);
    assert.ok(input && slug && output, 'Usage: node scripts/preview-day-standard.cjs /private/public-trips.json trip /private/preview/day-standard');
    const target = path.resolve(output), repo = path.resolve(__dirname, '../..');
    assert.ok(!target.startsWith(repo + path.sep) || target.startsWith(path.join(repo, 'website/.private/')), 'Keep real-data reviews outside tracked output');
    const page = previewDayStandard(JSON.parse(fs.readFileSync(input, 'utf8')), slug,
      fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8'));
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(target, 'index.html'), page, { mode: 0o600 });
    console.log('Local day review generated. Serve its private parent directory on 127.0.0.1; browser QA remains separate.');
  } catch (error) { console.error(error.message.split('\n')[0]); process.exitCode = 1; }
}
module.exports = { previewDayStandard };
