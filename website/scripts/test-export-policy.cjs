const assert = require('node:assert/strict');
const { projectExport } = require('./export-policy.cjs');
const { checkPrivacy } = require('./privacy-check.cjs');
const { compareItineraries, enforcePreservation } = require('./itinerary-diff.cjs');
const schema = require('./website-schema.cjs');

const source = { registry: [{ key: 'example' }], trips: { example: {
  days: [{ date: '2099-01-01', stops: [{ id: 'garden', title: 'Example garden' }] }],
  sections: { bookings: {
    hotel: { name: 'Example Hotel', voucher: 'https://example.org/private-voucher.pdf' },
    flights: [{ number: 'ZZ101', date: '2099-01-01', travellers: [{
      id: 'example', en: 'Example Passenger', zh: '示例旅客', seat: '12A',
      bookingCode: 'TEST01', ticket: 'https://example.org/public-ticket.pdf',
      confirmationEmail: 'synthetic-only@example.invalid'
    }] }],
    documents: [{ category: 'insurance', name: ['Insurance', '保险'], url: 'https://example.org/private-insurance.pdf' }]
  }, bookingChecklist: { items: ['hotel', 'insurance'].map(category => ({
    id: category, category, name: ['Example', '示例'], status: 'confirmed',
    documents: [{ name: ['Document', '文件'], url: 'https://example.org/private-checklist.pdf' }]
  })) } }
} } };
const original = structuredClone(source);
const publicData = projectExport(source);
assert.deepEqual(source, original, 'Projection must never mutate source records');
const json = JSON.stringify(publicData);
assert.doesNotMatch(json, /confirmationEmail|synthetic-only|private-voucher|private-insurance|private-checklist/);
assert.deepEqual(publicData.trips.example.sections.bookings.flights[0].travellers[0], {
  id: 'example', en: 'Example Passenger', zh: '示例旅客', seat: '12A',
  bookingCode: 'TEST01', ticket: 'https://example.org/public-ticket.pdf'
});
schema.sectionKeys(publicData.trips.example.sections, 'example');
assert.throws(() => schema.sectionKeys(source.trips.example.sections, 'example'), /confirmationEmail/);
checkPrivacy(publicData, { includePublicFlightDetails: true });
assert.throws(() => checkPrivacy(publicData), /restricted Sites access/);
enforcePreservation(compareItineraries(source, structuredClone(source)));
enforcePreservation(compareItineraries(projectExport(source), publicData));
// The generic comparator is deliberately unchanged: output omissions are not
// permission to delete the corresponding source documents or itinerary stops.
assert.throws(() => enforcePreservation(compareItineraries(source, publicData)), /Unapproved itinerary/);
for (const remove of [
  d => d.trips.example.days[0].stops.pop(),
  d => delete d.trips.example.sections.bookings.hotel.voucher,
  d => d.trips.example.sections.bookings.documents.pop(),
  d => delete d.trips.example.sections.bookings.flights[0].travellers[0].ticket,
  d => d.trips.example.sections.bookingChecklist.items[0].documents.pop()
]) {
  const deleted = structuredClone(source); remove(deleted);
  assert.throws(() => enforcePreservation(compareItineraries(source, deleted)), /Unapproved itinerary/);
}
for (const change of [
  d => d.trips.example.sections.bookings.flights[0].travellers[0].unexpectedEmail = 'synthetic@example.invalid',
  d => d.trips.example.sections.bookings.flights[0].travellers[0].confirmationEmail = { nested: 'invalid' },
  d => d.trips.example.sections.bookings.hotel.confirmationEmail = 'synthetic@example.invalid',
  d => d.trips.example.sections.bookings.documents[0].unexpected = 'must not be filtered',
  d => d.trips.example.sections.bookings.paymentReceipts = []
]) {
  const invalid = structuredClone(source); change(invalid);
  assert.throws(() => projectExport(invalid), /Unsupported Website Data field|Expected source metadata string/);
}
const otherPrivate = structuredClone(source);
otherPrivate.trips.example.sections.bookings.documents.push({ category: 'other', url: 'https://example.org/private-other.pdf' });
assert.throws(() => checkPrivacy(projectExport(otherPrivate), { includePublicFlightDetails: true }), /restricted Sites access/);
const restricted = projectExport(source, { restrictedAudience: true });
assert.equal(restricted.trips.example.sections.bookings.hotel.voucher, source.trips.example.sections.bookings.hotel.voucher);
assert.equal(restricted.trips.example.sections.bookings.documents.length, 1);
assert.doesNotMatch(JSON.stringify(restricted), /confirmationEmail|synthetic-only/);
assert.throws(() => checkPrivacy(restricted, { includePublicFlightDetails: true }), /restricted Sites access/);
console.log('Export policy passed: strict source/public schemas, narrow privacy projection, immutable source and strict preservation.');
