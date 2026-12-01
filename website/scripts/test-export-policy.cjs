const assert = require('node:assert/strict');
const { projectExport } = require('./export-policy.cjs');
const { checkPrivacy } = require('./privacy-check.cjs');
const { compareItineraries, enforcePreservation } = require('./itinerary-diff.cjs');
const schema = require('./website-schema.cjs');

const source = { registry: [{ key: 'example' }], trips: { example: {
  days: [{ date: '2099-01-01', stops: [{ id: 'garden', title: 'Example garden' }] }],
  sections: {
    stays: { 'Example Hotel': { cost: { currency: 'JPY', totalMinor: 123457, travellers: 4, nights: 3 } } },
    finances: { currency: 'SGD', byCategory: { Flights: 12345, Accoms: 6789 } },
    bookings: {
    hotel: { name: 'Example Hotel', voucher: 'https://example.org/private-voucher.pdf',
      roomCount: 2, roomType: 'private-metadata-room', totalPaid: 432.10, currency: 'USD',
      paymentMethod: 'private-metadata-payment', specialRequests: ['private-metadata-request'] },
    paymentReceipts: [{ bookingCode: 'PRIVATE-RECEIPT', currency: 'SGD', total: 123.45,
      baseFare: 100, taxes: 20, processingFee: 3.45, status: 'private-metadata-paid', source: 'private-metadata-source' },
    { bookingCode: 'PRIVATE-CHANGE', currency: 'SGD', total: 110, baseFare: 100, taxes: 5,
      changeFee: 5, approvedPayments: [10.5, 99.5], status: 'private-metadata-change', source: 'private-metadata-change-source' },
    { bookingCode: 'PRIVATE-MILEAGE', currency: 'USD', total: 100, miles: 1000, milesDiscount: 10,
      includes: ['private-metadata-inclusion'], source: 'private-metadata-redemption' },
    { bookingCode: 'PRIVATE-MILEAGE-SECOND', currency: 'USD', total: 80, miles: 0,
      includes: [], source: 'private-metadata-second-redemption' }],
    flights: [{ number: 'ZZ101', date: '2099-01-01', preTrip: false, status: 'private-metadata-flight-status', travellers: [{
      id: 'example', en: 'Example Passenger', zh: '示例旅客', seat: '12A',
      bookingCode: 'TEST01', ticket: 'https://example.org/public-ticket.pdf',
      status: 'confirmed', confirmationEmail: 'synthetic-only@example.invalid', fareClass: 'private-metadata-fare',
      addOns: ['private-metadata-addon'], cabinBaggage: 'private-metadata-baggage', checkedBaggage: 'private-metadata-checked-baggage', seatSelection: 'private-metadata-seat-selection'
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
assert.deepEqual(publicData.trips.example.sections.stays, original.trips.example.sections.stays, 'Only the authorized booking-cost summary is public');
assert.deepEqual(publicData.trips.example.sections.finances, original.trips.example.sections.finances, 'Hotel booking costs never alter actual expenditure');
const changedCost = structuredClone(source);
changedCost.trips.example.sections.stays['Example Hotel'].cost.totalMinor += 1000;
assert.deepEqual(projectExport(changedCost).trips.example.sections.finances, publicData.trips.example.sections.finances,
  'Changing a hotel booking total leaves finance aggregates unchanged');
const json = JSON.stringify(publicData);
assert.doesNotMatch(json, /confirmationEmail|synthetic-only|private-voucher|private-insurance|private-checklist|private-metadata|PRIVATE-RECEIPT|PRIVATE-CHANGE/);
assert.equal(Object.hasOwn(publicData.trips.example.sections.bookings, 'paymentReceipts'), false);
assert.deepEqual(publicData.trips.example.sections.bookings.hotel, { name: 'Example Hotel' });
for (const field of ['preTrip', 'status']) assert.equal(Object.hasOwn(publicData.trips.example.sections.bookings.flights[0], field), false);
assert.deepEqual(publicData.trips.example.sections.bookings.flights[0].travellers[0], {
  id: 'example', en: 'Example Passenger', zh: '示例旅客', seat: '12A',
  bookingCode: 'TEST01', ticket: 'https://example.org/public-ticket.pdf', status: 'confirmed'
});
schema.sectionKeys(publicData.trips.example.sections, 'example');
assert.throws(() => schema.sectionKeys(source.trips.example.sections, 'example'), /Unsupported Website Data field/);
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
  d => delete d.trips.example.sections.bookings.flights[0].travellers[0].fareClass,
  d => delete d.trips.example.sections.bookings.flights[0].travellers[0].checkedBaggage,
  d => d.trips.example.sections.bookings.paymentReceipts.pop(),
  d => d.trips.example.sections.bookingChecklist.items[0].documents.pop()
]) {
  const deleted = structuredClone(source); remove(deleted);
  assert.throws(() => enforcePreservation(compareItineraries(source, deleted)), /Unapproved itinerary/);
}
for (const change of [
  d => d.trips.example.sections.bookings.hotel.roomCount = '2',
  d => d.trips.example.sections.bookings.hotel.roomCount = 1.5,
  d => d.trips.example.sections.bookings.hotel.roomCount = 0,
  d => d.trips.example.sections.bookings.hotel.roomCount = -1,
  d => d.trips.example.sections.bookings.hotel.roomCount = Infinity,
  d => d.trips.example.sections.bookings.hotel.roomType = { nested: 'invalid' },
  d => d.trips.example.sections.bookings.hotel.totalPaid = '432.10',
  d => d.trips.example.sections.bookings.hotel.totalPaid = NaN,
  d => d.trips.example.sections.bookings.hotel.totalPaid = Infinity,
  d => d.trips.example.sections.bookings.hotel.currency = [],
  d => d.trips.example.sections.bookings.hotel.paymentMethod = false,
  d => d.trips.example.sections.bookings.hotel.specialRequests = 'invalid',
  d => d.trips.example.sections.bookings.hotel.specialRequests = [{ unexpected: 'invalid' }],
  d => d.trips.example.sections.bookings.hotel.unexpected = 'must not be filtered',
  d => d.trips.example.sections.bookings.flights[0].roomCount = 2,
  d => d.trips.example.sections.bookings.flights[0].travellers[0].unexpectedEmail = 'synthetic@example.invalid',
  d => d.trips.example.sections.bookings.flights[0].travellers[0].confirmationEmail = { nested: 'invalid' },
  d => d.trips.example.sections.bookings.hotel.confirmationEmail = 'synthetic@example.invalid',
  d => d.trips.example.sections.bookings.documents[0].unexpected = 'must not be filtered',
  d => d.trips.example.sections.bookings.paymentReceipt = [],
  d => d.trips.example.sections.bookings.paymentReceipts[0].unexpected = 'must not be filtered',
  d => d.trips.example.sections.bookings.paymentReceipts[0].source = { nested: 'must not be filtered' },
  d => d.trips.example.sections.bookings.paymentReceipts[0].approvedPayments = ['invalid'],
  d => delete d.trips.example.sections.bookings.paymentReceipts[0].total,
  d => d.trips.example.sections.bookings.paymentReceipts[0].total = Infinity,
  d => d.trips.example.sections.bookings.paymentReceipts[0].processingFee = 'invalid',
  d => d.trips.example.sections.bookings.paymentReceipts[2].miles = '1000',
  d => d.trips.example.sections.bookings.paymentReceipts[2].miles = -1,
  d => d.trips.example.sections.bookings.paymentReceipts[2].miles = 1.5,
  d => d.trips.example.sections.bookings.paymentReceipts[2].miles = Infinity,
  d => d.trips.example.sections.bookings.paymentReceipts[2].milesDiscount = {},
  d => d.trips.example.sections.bookings.paymentReceipts[2].milesDiscount = NaN,
  d => d.trips.example.sections.bookings.paymentReceipts[2].includes = 'invalid',
  d => d.trips.example.sections.bookings.paymentReceipts[2].includes = [{ unexpected: 'invalid' }],
  d => d.trips.example.sections.bookings.paymentReceipts[2].unexpected = 'invalid',
  d => d.trips.example.sections.bookings.paymentReceipts[2].baseFare = 80,
  d => delete d.trips.example.sections.bookings.paymentReceipts[2].miles,
  d => delete d.trips.example.sections.bookings.paymentReceipts[2].includes,
  d => delete d.trips.example.sections.bookings.paymentReceipts[2].source,
  d => d.trips.example.sections.bookings.paymentReceipts = [null],
  d => d.trips.example.sections.bookings.paymentReceipts = {},
  d => d.trips.example.sections.bookings.flights[0].preTrip = 'invalid',
  d => d.trips.example.sections.bookings.flights[0].status = {},
  d => d.trips.example.sections.stays['Example Hotel'].cost.paymentMethod = 'private-metadata-payment',
  d => d.trips.example.sections.bookings.flights[0].travellers[0].fareClass = [],
  d => d.trips.example.sections.bookings.flights[0].travellers[0].addOns = [{ unexpected: 'invalid' }],
  d => d.trips.example.sections.bookings.flights[0].travellers[0].addOns = 'invalid',
  d => d.trips.example.sections.bookings.flights[0].travellers[0].cabinBaggage = 1,
  d => d.trips.example.sections.bookings.flights[0].travellers[0].checkedBaggage = { nested: 'invalid' },
  d => d.trips.example.sections.bookings.hotel.checkedBaggage = 'wrong path',
  d => d.trips.example.sections.bookings.flights[0].travellers[0].seatSelection = null,
  d => d.trips.example.sections.bookings.hotel.fareClass = 'wrong path',
  d => d.trips.example.sections.bookings.flights[0].paymentReceipts = []
]) {
  const invalid = structuredClone(source); change(invalid);
  assert.throws(() => projectExport(invalid), /Unsupported Website Data field|Invalid source metadata shape|Missing source metadata field|Expected source receipt object/);
}
// Every source-only field is forbidden by the export schema independently.
for (const [schemaPath, fields] of [
  ['traveller', ['confirmationEmail', 'fareClass', 'addOns', 'cabinBaggage', 'checkedBaggage', 'seatSelection']],
  ['flight', ['preTrip', 'status']], ['booking', ['paymentReceipts']]
]) {
  for (const field of fields) {
    const value = schemaPath === 'traveller' ? source.trips.example.sections.bookings.flights[0].travellers[0][field] :
      schemaPath === 'flight' ? source.trips.example.sections.bookings.flights[0][field] : source.trips.example.sections.bookings[field];
    const bookings = schemaPath === 'booking' ? { [field]: value } : {
      flights: [schemaPath === 'flight' ? { [field]: value } : { travellers: [{ [field]: value }] }]
    };
    schema.sectionKeys({ bookings }, 'example', { source: true });
    assert.throws(() => schema.sectionKeys({ bookings }, 'example'), /Unsupported Website Data field/);
  }
}
const emptyAddOns = structuredClone(source);
emptyAddOns.trips.example.sections.bookings.flights[0].travellers[0].addOns = [];
emptyAddOns.trips.example.sections.bookings.hotel.specialRequests = [];
projectExport(emptyAddOns);
// Source-only hotel fields are path-scoped, forbidden in exports, and still protected from deletion.
for (const [field, value] of Object.entries(source.trips.example.sections.bookings.hotel)) {
  if (['name', 'voucher'].includes(field)) continue;
  const sections = { bookings: { hotel: { [field]: value } } };
  schema.sectionKeys(sections, 'example', { source: true });
  assert.throws(() => schema.sectionKeys(sections, 'example'), /Unsupported Website Data field/);
  const deleted = structuredClone(source);
  delete deleted.trips.example.sections.bookings.hotel[field];
  assert.throws(() => enforcePreservation(compareItineraries(source, deleted)), /Unapproved itinerary/);
}
for (const field of ['miles', 'milesDiscount', 'includes']) {
  const deleted = structuredClone(source);
  delete deleted.trips.example.sections.bookings.paymentReceipts[2][field];
  assert.throws(() => enforcePreservation(compareItineraries(source, deleted)), /Unapproved itinerary/);
}
const otherPrivate = structuredClone(source);
otherPrivate.trips.example.sections.bookings.documents.push({ category: 'other', url: 'https://example.org/private-other.pdf' });
assert.throws(() => checkPrivacy(projectExport(otherPrivate), { includePublicFlightDetails: true }), /restricted Sites access/);
const restricted = projectExport(source, { restrictedAudience: true });
assert.equal(restricted.trips.example.sections.bookings.hotel.voucher, source.trips.example.sections.bookings.hotel.voucher);
assert.deepEqual(restricted.trips.example.sections.bookings.hotel, {
  name: 'Example Hotel', voucher: source.trips.example.sections.bookings.hotel.voucher
});
assert.equal(restricted.trips.example.sections.bookings.documents.length, 1);
assert.doesNotMatch(JSON.stringify(restricted), /confirmationEmail|synthetic-only|private-metadata|PRIVATE-RECEIPT|PRIVATE-CHANGE/);
assert.throws(() => checkPrivacy(restricted, { includePublicFlightDetails: true }), /restricted Sites access/);
console.log('Export policy passed: strict source/public schemas, narrow privacy projection, immutable source and strict preservation.');
