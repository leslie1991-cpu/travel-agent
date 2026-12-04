const assert = require('node:assert/strict');
const { checkPrivacy, privateFields } = require('../scripts/privacy-check.cjs');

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

const flightExport = { trips: { sample: { sections: { bookings: { flights: [{ travellers: [{
  en: 'Synthetic Person', zh: '示例旅客', seat: '12A', bookingCode: 'SYNTHETIC', ticket: 'https://drive.google.com/file/d/synthetic/view'
}] }] } } } } };
const publicFlightOption = { includePublicFlightDetails: true };
assert.throws(() => checkPrivacy(flightExport), /verified restricted Sites access/);
assert.equal(checkPrivacy(flightExport, publicFlightOption).privateFieldCount, 0);
for (const otherPrivate of [
  value => { value.trips.sample.sections.bookings.hotel = { voucher: 'https://example.org/voucher' }; },
  value => { value.trips.sample.sections.bookings.documents = [{ category: 'insurance', url: 'https://example.org/policy' }]; },
  value => { value.trips.sample.sections.bookings.flights[0].travellers[0].passportNumber = 'SYNTHETIC'; },
  value => { value.trips.sample.sections.bookings.flights[0].travellers[0].en = { privateNote: 'Synthetic secret' }; },
  value => { value.trips.sample.sections.bookings.flights[0].travellers[0].notes = 'Synthetic private note'; },
  value => { value.trips.sample.sections.bookings.flights[0].confirmationReference = 'SYNTHETIC'; },
  value => { value.trips.sample.sections.bookings.hotel = { travellers: [{ en: 'Synthetic Person', seat: '12A' }] }; },
  value => { value.trips.sample.sections.bookings.flights[0].travellers[0].documents = [{ url: 'https://example.org/private' }]; }
]) {
  const candidate = structuredClone(flightExport); otherPrivate(candidate);
  assert.throws(() => checkPrivacy(candidate, publicFlightOption), /verified restricted Sites access/, 'Public-flight opt-in cannot exempt other private data');
}
const { importArguments } = require('../scripts/import-website-data.cjs');
assert.equal(importArguments(['--include-public-flight-details']).includePublicFlightDetails, true);
assert.equal(importArguments([]).includePublicFlightDetails, undefined);
console.log('Explicit public flight export permits only names, seats, bookingCode and ticket at the flight traveller path.');

const paymentNotes = { trips: { sample: {
  days: [{ stops: [{ type: 'Accommodation', note: 'Paid by gift card; adjacent rooms requested.', noteZh: '礼品卡付款；已申请相邻房间。' }] }],
  sections: { bookingChecklist: { items: [{ category: 'hotel', notes: ['Gift card payment recorded.', '礼品卡付款已记录。'] }] } }
} } };
const paymentPaths = privateFields(paymentNotes, publicFlightOption);
assert.equal(paymentPaths.length, 4, 'Both raw hotel notes and bilingual checklist notes are checked');
assert.ok(paymentPaths.every(path => /note|notes/.test(path)), 'Diagnostics contain paths only');
assert.throws(() => checkPrivacy(paymentNotes, publicFlightOption), /verified restricted Sites access/);
const safeNotes = structuredClone(paymentNotes);
safeNotes.trips.sample.days[0].stops[0] = { type: 'Accommodation', note: 'Adjacent rooms requested.' };
safeNotes.trips.sample.sections.bookingChecklist.items[0].notes = ['Free cancellation until deadline.', '可在截止时间前免费取消。'];
assert.equal(privateFields(safeNotes).length, 0, 'Useful hotel conditions are preserved without payment details');
assert.equal(paymentNotes.trips.sample.days[0].stops[0].note, 'Paid by gift card; adjacent rooms requested.', 'Privacy checks never rewrite source notes');
console.log('Hotel gift-card/reward payment details in raw notes and checklist translations block public release with safe field-path diagnostics.');

// Prepared image keys share the already-authorized public flight presentation;
// neither nested objects nor new private fields gain an exemption.
{
  const portraitFlight = structuredClone(flightExport);
  portraitFlight.trips.sample.sections.bookings.flights[0].travellers[0].portrait = 'example-portrait';
  assert.equal(checkPrivacy(portraitFlight, publicFlightOption).privateFieldCount, 0);
  for (const invalid of [{ image: 'private' }, ['private'], 'https://drive.google.com/file/d/private-portrait/view']) {
    const candidate = structuredClone(portraitFlight);
    candidate.trips.sample.sections.bookings.flights[0].travellers[0].portrait = invalid;
    assert.throws(() => checkPrivacy(candidate, publicFlightOption), /restricted Sites access/);
  }
}
