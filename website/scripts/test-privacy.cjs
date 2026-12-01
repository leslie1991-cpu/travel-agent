const assert = require('node:assert/strict');
const { checkPrivacy, privateFields } = require('./privacy-check.cjs');

const publicData = { title: 'Example', source: 'https://example.org/guide', documents: [{ status: 'missing' }] };
assert.equal(checkPrivacy(publicData).restrictedAudienceRequired, false);
assert.throws(() => checkPrivacy({ flights: [{ travellers: [{ en: 'Synthetic traveller', seat: '1A' }] }] }), /verified restricted Sites access/);
assert.equal(checkPrivacy({ passengerCount: 4, travellers: 4 }).restrictedAudienceRequired, false);
const data = { trips: { sample: { bookings: { bookingCode: 'SYNTHETIC', ticket: 'https://example.org/private.pdf' } } } };
assert.equal(privateFields(data).length, 2);
assert.ok(privateFields(data).every(field => !field.includes('SYNTHETIC') && !field.includes('https:')));
assert.throws(() => checkPrivacy(data), /verified restricted Sites access/);
const evidence = { audience: 'restricted', projectId: 'appgprj_example', siteUrl: 'https://example.chatgpt.site/',
  checkedAt: new Date().toISOString(), verifiedBy: 'synthetic test' };
assert.equal(checkPrivacy(data, { restrictedAudience: evidence, expectedProjectId: 'appgprj_example' }).privateFieldCount, 2);
assert.throws(() => checkPrivacy(data, { restrictedAudience: { ...evidence, audience: 'public' } }), /restricted/);
assert.throws(() => checkPrivacy(data, { restrictedAudience: evidence }), /site-project-id/);
assert.throws(() => checkPrivacy(data, { restrictedAudience: evidence, expectedProjectId: 'appgprj_other' }), /another Sites project/);
assert.throws(() => checkPrivacy(data, { restrictedAudience: { ...evidence, checkedAt: new Date(Date.now() - 16 * 60_000).toISOString() }, expectedProjectId: 'appgprj_example' }), /older than 15 minutes/);
assert.deepEqual(data.trips.sample.bookings, { bookingCode: 'SYNTHETIC', ticket: 'https://example.org/private.pdf' });
console.log('Verified privacy release blocks, audience binding, expiration, safe diagnostics and record preservation.');
