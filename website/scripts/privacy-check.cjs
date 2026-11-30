const assert = require('node:assert/strict');
const fs = require('node:fs');

// Report field paths only. Never put references, document URLs or passenger data in logs.
function privateFields(data) {
  const fields = new Set();
  function visit(value, location) {
    if (Array.isArray(value)) return value.forEach((entry, i) => visit(entry, location + '[' + i + ']'));
    if (!value || typeof value !== 'object') return;
    for (const [key, entry] of Object.entries(value)) {
      const path = location + '.' + key;
      // Names and assigned seats are private even when a reference or document is absent.
      if (/^(?:travellers|passengers)$/i.test(key) && Array.isArray(entry) && entry.length) fields.add(path);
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

function checkPrivacy(data, { restrictedAudience, expectedProjectId } = {}) {
  const fields = privateFields(data);
  if (!fields.length) return { privateFieldCount: 0, restrictedAudienceRequired: false };
  assert.ok(restrictedAudience,
    'Private booking/document fields require verified restricted Sites access before release (' + fields.length + ' fields). Supply --audience-evidence; no records have been stripped.');
  assert.equal(restrictedAudience.audience, 'restricted', 'Sites audience must be verified as restricted for private travel data');
  assert.ok(expectedProjectId, 'Bind restricted audience verification to --site-project-id before releasing private travel data');
  assert.match(restrictedAudience.projectId ?? '', /^appgprj_[a-zA-Z0-9]+$/, 'Audience evidence needs the existing Sites project ID');
  if (expectedProjectId) assert.equal(restrictedAudience.projectId, expectedProjectId, 'Audience evidence belongs to another Sites project');
  const site = new URL(restrictedAudience.siteUrl);
  assert.equal(site.protocol, 'https:', 'Audience verification needs the HTTPS live site URL');
  assert.ok(!site.username && !site.password, 'Do not embed credentials in audience evidence');
  assert.ok(typeof restrictedAudience.verifiedBy === 'string' && restrictedAudience.verifiedBy.trim(), 'Record who verified the Sites access controls');
  const age = Date.now() - Date.parse(restrictedAudience.checkedAt);
  assert.ok(Number.isFinite(age) && age >= -60_000 && age <= 15 * 60_000,
    'Sites audience verification is missing or older than 15 minutes');
  return { privateFieldCount: fields.length, restrictedAudienceRequired: true, projectId: restrictedAudience.projectId };
}

if (require.main === module) {
  try {
    const [datasetPath, evidencePath, expectedProjectId] = process.argv.slice(2);
    assert.ok(datasetPath, 'Usage: node privacy-check.cjs DATASET [PRIVATE_AUDIENCE_EVIDENCE] [SITE_PROJECT_ID]');
    const result = checkPrivacy(JSON.parse(fs.readFileSync(datasetPath, 'utf8')), {
      restrictedAudience: evidencePath ? JSON.parse(fs.readFileSync(evidencePath, 'utf8')) : undefined,
      expectedProjectId
    });
    console.log('Privacy release check passed (' + result.privateFieldCount + ' restricted fields).');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkPrivacy, privateFields };
