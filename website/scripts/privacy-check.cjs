const assert = require('node:assert/strict');
const fs = require('node:fs');

// Report field paths only. Never put references, document URLs or passenger data in logs.
function privateFields(data, { includePublicFlightDetails = false } = {}) {
  const fields = new Set();
  function visit(value, location) {
    if (Array.isArray(value)) return value.forEach((entry, i) => visit(entry, location + '[' + i + ']'));
    if (!value || typeof value !== 'object') return;
    for (const [key, entry] of Object.entries(value)) {
      const path = location + '.' + key;
      // Booking prose is not a loophole for payment details. Keep the source
      // intact and require its owner to prepare safe website-facing notes.
      const hotelStop = /\.days\[\d+\]\.stops\[\d+\]$/.test(location) &&
        /accom{1,2}odation|hotel|住宿/i.test([value.type, value.typeZh].flat().join(' '));
      const hotelTask = /\.sections\.bookingChecklist\.items\[\d+\]$/.test(location) && value.category === 'hotel';
      const paymentDetail = /gift[ -]?card|trip coins|礼品卡|赠币/i;
      if (hotelStop && /^(note|noteZh)$/.test(key) && typeof entry === 'string' && paymentDetail.test(entry)) fields.add(path);
      if (hotelTask && key === 'notes' && Array.isArray(entry)) entry.forEach((note, index) => {
        if (typeof note === 'string' && paymentDetail.test(note)) fields.add(path + '[' + index + ']');
      });
      const flightParty = /^dataset\.trips\.[^.]+\.sections\.bookings\.flights\[\d+\]\.travellers$/.test(path);
      const flightPerson = /^dataset\.trips\.[^.]+\.sections\.bookings\.flights\[\d+\]\.travellers\[\d+\]$/.test(location);
      const trainParty = /^dataset\.trips\.[^.]+\.sections\.bookings\.trains\[\d+\]\.travellers$/.test(path);
      const trainPerson = /^dataset\.trips\.[^.]+\.sections\.bookings\.trains\[\d+\]\.travellers\[\d+\]$/.test(location);
      if(includePublicFlightDetails&&trainPerson){
        if(!['id','en','zh','seat','carriage','bookingCode','ticket','cabin','status','portrait'].includes(key)||(entry!==null&&typeof entry==='object'))fields.add(path);
        if(typeof entry==='string'&&['en','zh','seat','carriage','bookingCode','ticket'].includes(key))continue;
      }
      // This opt-in exempts exactly the public flight fields. Other fields still recurse.
      if (includePublicFlightDetails && flightPerson) {
        if (!['id', 'en', 'zh', 'seat', 'bookingCode', 'ticket', 'cabin', 'baggage', 'status', 'portrait'].includes(key) ||
            (entry !== null && typeof entry === 'object')) fields.add(path);
        if (typeof entry === 'string' && ['en', 'zh', 'seat', 'bookingCode', 'ticket'].includes(key)) continue;
      }
      // Names and assigned seats are private even when a reference or document is absent.
      if (/^(?:travellers|passengers)$/i.test(key) && Array.isArray(entry) && entry.length && !(includePublicFlightDetails && (flightParty||trainParty))) fields.add(path);
      if (typeof entry === 'string' && entry.trim()) {
        if (/^(?:bookingCode|confirmationReference|passportNumber|policyNumber|ticket|voucher|insuranceDocument)$/i.test(key)) fields.add(path);
        if (/^https?:\/\//i.test(entry)) {
          let host;
          try { host = new URL(entry).hostname; } catch {}
          if (['drive.google.com', 'docs.google.com'].includes(host) || /\.documents\[\d+\]\.url$/.test(path)) fields.add(path);
        }
      }
      visit(entry, path);
    }
  }
  visit(data, 'dataset');
  return [...fields].sort();
}

function checkPrivacy(data, { restrictedAudience, expectedProjectId, includePublicFlightDetails = false } = {}) {
  const fields = privateFields(data, { includePublicFlightDetails });
  if (!fields.length) return { privateFieldCount: 0, restrictedAudienceRequired: false };
  assert.ok(restrictedAudience,
    'Private booking/document fields require verified restricted Sites access before release (' + fields.length + ' fields). Supply --audience-evidence; these fields are not authorized for public export.');
  assert.equal(restrictedAudience.audience, 'restricted', 'Sites audience must be verified as restricted for private travel data');
  assert.ok(expectedProjectId, 'Bind restricted audience verification to --site-project-id before releasing private travel data');
  assert.match(restrictedAudience.projectId ?? '', /^appgprj_[a-zA-Z0-9]+$/, 'Audience evidence needs the existing Sites project ID');
  if (expectedProjectId) assert.equal(restrictedAudience.projectId, expectedProjectId, 'Audience evidence belongs to another Sites project');
  const site = new URL(restrictedAudience.siteUrl);
  assert.equal(site.protocol, 'https:', 'Audience verification needs the HTTPS live site URL');
  assert.ok(!site.username && !site.password, 'Do not embed credentials in audience evidence');
  assert.ok(typeof restrictedAudience.verifiedBy === 'string' && restrictedAudience.verifiedBy.trim(), 'Record who verified the Sites access controls');
  const age = Date.now() - Date.parse(restrictedAudience.checkedAt);
  assert.ok(Number.isFinite(age) && age >= -60000 && age <= 15 * 60000,
    'Sites audience verification is missing or older than 15 minutes');
  return { privateFieldCount: fields.length, restrictedAudienceRequired: true, projectId: restrictedAudience.projectId };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const includePublicFlightDetails = args.includes('--include-public-flight-details');
    const [datasetPath, evidencePath, expectedProjectId] = args.filter(arg => arg !== '--include-public-flight-details');
    assert.ok(datasetPath, 'Usage: node privacy-check.cjs DATASET [PRIVATE_AUDIENCE_EVIDENCE] [SITE_PROJECT_ID] [--include-public-flight-details]');
    const result = checkPrivacy(JSON.parse(fs.readFileSync(datasetPath, 'utf8')), {
      restrictedAudience: evidencePath ? JSON.parse(fs.readFileSync(evidencePath, 'utf8')) : undefined,
      expectedProjectId, includePublicFlightDetails
    });
    console.log('Privacy release check passed (' + result.privateFieldCount + ' restricted fields).');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkPrivacy, privateFields };
