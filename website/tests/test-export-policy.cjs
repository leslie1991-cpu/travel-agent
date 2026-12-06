const assert = require('node:assert/strict');
const { projectExport, projectHistoricalBaseline } = require('../scripts/export-policy.cjs');
const { checkPrivacy } = require('../scripts/privacy-check.cjs');
const { compareItineraries, enforcePreservation } = require('../scripts/itinerary-diff.cjs');
const schema = require('../scripts/website-schema.cjs');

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

// Private evidence does not become public merely because it is a flight or
// other-category document. The standard passenger ticket opt-in stays separate.
{
  const evidence = structuredClone(source), sections = evidence.trips.example.sections;
  const drive = 'https://drive.google.com/file/d/synthetic-private-evidence/view';
  const docs = 'https://docs.google.com/document/d/synthetic-private-evidence/edit';
  const ordinary = { category: 'other', name: ['Public guide', '公开指南'], url: 'https://example.org/public-guide.pdf' };
  sections.bookings.documents.push(
    { category: 'flight', name: ['Private flight evidence', '私人航班凭证'], url: drive },
    { category: 'other', name: ['Private document', '私人文件'], url: docs },
    ordinary
  );
  const checklist = { id: 'flight-evidence', category: 'flight', name: ['Flight', '航班'], status: 'confirmed',
    confirmationReference: 'PRIVATE-CHECKLIST-REFERENCE', documents: [
      { name: ['Private itinerary', '私人行程单'], url: drive },
      { name: ['Private document', '私人文件'], url: docs },
      { name: ['Public guide', '公开指南'], url: ordinary.url },
      { name: ['Awaiting document', '文件待提供'], status: 'missing' }
    ] };
  sections.bookingChecklist.items.push(checklist);
  sections.bookings.flights[0].travellers[0].ticket = drive;
  const before = structuredClone(evidence);
  for (const project of [projectExport, projectHistoricalBaseline]) {
    const projected = project(evidence), out = projected.trips.example.sections;
    assert.deepEqual(out.bookings.documents, [ordinary], 'Only private evidence/category exclusions are projected away');
    assert.deepEqual(out.bookingChecklist.items.at(-1).documents, checklist.documents.slice(2));
    assert.equal(Object.hasOwn(out.bookingChecklist.items.at(-1), 'confirmationReference'), false);
    assert.equal(out.bookings.flights[0].travellers[0].ticket, drive, 'Standard passenger ticket remains opt-in');
    assert.equal(out.bookings.flights[0].travellers[0].bookingCode, 'TEST01');
    const protectedOutput = project(evidence, { restrictedAudience: true }).trips.example.sections;
    assert.deepEqual(protectedOutput.bookings.documents, sections.bookings.documents);
    assert.deepEqual(protectedOutput.bookingChecklist.items, sections.bookingChecklist.items);
    assert.deepEqual(evidence, before, 'Public and restricted projections never mutate source evidence');
  }
  const flightOnly = structuredClone(evidence);
  flightOnly.trips.example.sections.bookings.documents = sections.bookings.documents.slice(0, 3);
  flightOnly.trips.example.sections.bookingChecklist.items.at(-1).documents = checklist.documents.slice(0, 2);
  const projected = projectExport(flightOnly);
  checkPrivacy(projected, { includePublicFlightDetails: true });
  assert.throws(() => checkPrivacy(projected), /restricted Sites access/, 'Passenger opt-in remains required');
  assert.throws(() => enforcePreservation(compareItineraries(evidence, projectExport(evidence))), /Unapproved itinerary/,
    'Privacy filtering never authorizes source evidence deletion');
  const malformed = structuredClone(evidence);
  malformed.trips.example.sections.bookings.documents[1].unexpected = 'Do not silently filter';
  assert.throws(() => projectExport(malformed), /Unsupported Website Data field/, 'Validate private documents before filtering');
}

// Full corrected-booking metadata stays source-only while the verified layout,
// explicit portrait and four authorized passenger fields survive JSON and HTML.
{
  const expanded = structuredClone(source), trip = expanded.trips.example;
  trip.images = { portrait: { path: '/images/example/portrait.webp', alt: ['Example portrait', '示例头像'] } };
  const flight = trip.sections.bookings.flights[0], person = flight.travellers[0];
  Object.assign(flight, { aircraft: 'private-metadata-aircraft', departureAirport: 'private-metadata-departure-airport',
    arrivalAirport: 'private-metadata-arrival-airport', departureTerminalName: 'private-metadata-departure-terminal',
    arrivalTerminalName: 'private-metadata-arrival-terminal', durationMinutes: 300, connectionMinutes: 120,
    aircraftLayout: { seatGroups: [['A', 'B'], ['C', 'D']] } });
  person.portrait = 'portrait';
  Object.assign(trip.sections.bookings.paymentReceipts[0], { receipt: 'https://drive.google.com/file/d/synthetic-receipt/view',
    bookingDate: '2098-12-01', balanceDue: 0, fare: 'private-metadata-fare-summary', seatFees: 12.34 });
  const frozen = structuredClone(expanded), projected = projectExport(expanded);
  assert.deepEqual(expanded, frozen);
  const publicTrip = projected.trips.example, publicFlight = publicTrip.sections.bookings.flights[0];
  assert.deepEqual(publicFlight.aircraftLayout, flight.aircraftLayout);
  assert.equal(publicFlight.travellers[0].portrait, 'portrait');
  for (const field of ['en', 'zh', 'seat', 'bookingCode', 'ticket']) assert.equal(publicFlight.travellers[0][field], person[field]);
  checkPrivacy(projected, { includePublicFlightDetails: true });
  assert.throws(() => checkPrivacy(projected), /restricted Sites access/);
  const { renderPages } = require('../scripts/import-website-data.cjs'), fs = require('node:fs'), path = require('node:path');
  projected.registry[0].href = 'example'; publicTrip.sections.route = {}; publicTrip.sections.arrival = {};
  const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  const html = [...renderPages(projected, template).values()].join('\n'), json = JSON.stringify(projected);
  for (const output of [html, json]) {
    assert.doesNotMatch(output, /private-metadata|synthetic-only@example|synthetic-receipt|"paymentReceipts"|"confirmationEmail"/);
    assert.doesNotMatch(output, /"(?:aircraft|departureAirport|arrivalAirport|departureTerminalName|arrivalTerminalName|durationMinutes|connectionMinutes)":/);
    for (const field of ['en', 'zh', 'seat', 'bookingCode', 'ticket']) assert.ok(output.includes(person[field]));
    assert.ok(output.includes('"seatGroups"')); assert.ok(output.includes('"portrait":"portrait"'));
  }
  const metadataFields = ['aircraft', 'departureAirport', 'arrivalAirport', 'departureTerminalName', 'arrivalTerminalName', 'durationMinutes', 'connectionMinutes'];
  for (const field of metadataFields) {
    schema.sectionKeys({ bookings: { flights: [{ [field]: flight[field] }] } }, 'synthetic', { source: true });
    assert.throws(() => schema.sectionKeys({ bookings: { flights: [{ [field]: flight[field] }] } }, 'synthetic'), /Unsupported Website Data field/);
    const removed = structuredClone(expanded); delete removed.trips.example.sections.bookings.flights[0][field];
    assert.throws(() => enforcePreservation(compareItineraries(expanded, removed)), /Unapproved itinerary/);
  }
  for (const change of [
    d => d.trips.example.sections.bookings.flights[0].aircraft = {},
    d => d.trips.example.sections.bookings.flights[0].departureAirport = [],
    d => d.trips.example.sections.bookings.flights[0].arrivalAirport = false,
    d => d.trips.example.sections.bookings.flights[0].departureTerminalName = 1,
    d => d.trips.example.sections.bookings.flights[0].arrivalTerminalName = null,
    d => d.trips.example.sections.bookings.flights[0].durationMinutes = 0,
    d => d.trips.example.sections.bookings.flights[0].durationMinutes = 1.5,
    d => d.trips.example.sections.bookings.flights[0].connectionMinutes = -1,
    d => d.trips.example.sections.bookings.flights[0].connectionMinutes = Infinity,
    d => d.trips.example.sections.bookings.flights[0].unexpectedAircraftInfo = {},
    d => d.trips.example.sections.bookings.paymentReceipts[0].receipt = 'http://example.org/private',
    d => d.trips.example.sections.bookings.paymentReceipts[0].receipt = { url: 'https://example.org/private' },
    d => d.trips.example.sections.bookings.paymentReceipts[0].bookingDate = '2098-02-30',
    d => d.trips.example.sections.bookings.paymentReceipts[0].balanceDue = '0',
    d => d.trips.example.sections.bookings.paymentReceipts[0].fare = {},
    d => d.trips.example.sections.bookings.paymentReceipts[0].seatFees = NaN,
    d => d.trips.example.sections.bookings.paymentReceipts[0].unexpectedReceiptInfo = {},
    d => d.trips.example.sections.bookings.paymentReceipts[2].receipt = 'https://example.org/wrong-variant',
    d => d.trips.example.sections.bookings.flights[0].travellers[0].portrait = 'unresolved'
  ]) {
    const invalid = structuredClone(expanded); change(invalid); assert.throws(() => projectExport(invalid));
  }
  for (const field of ['receipt', 'bookingDate', 'balanceDue', 'fare', 'seatFees']) {
    const removed = structuredClone(expanded); delete removed.trips.example.sections.bookings.paymentReceipts[0][field];
    assert.throws(() => enforcePreservation(compareItineraries(expanded, removed)), /Unapproved itinerary/);
  }
}
console.log('Verified all additional flight/receipt metadata stays source-only in JSON and HTML; authorized flight fields, portraits and verified layouts remain public.');

// The comparison-only projection accepts only the explicitly supported legacy scalar
// fields and keeps both the original strings and the normal privacy rules.
{
  const baseline = structuredClone(source);
  const sections = baseline.trips.example.sections;
  const date = '2099-01-01';
  sections.arrival = { [date]: { overviewTitle: 'Arrival overview' } };
  sections.route = { [date]: { overviewTitle: 'Route overview', stops: [{
    sourceId: 'garden', guide: {
      researchStatus: 'Check seasonal opening hours',
      visitorInfo: { status: '  Open for the winter season  ' }
    }
  }] } };
  const originalBaseline = structuredClone(baseline);
  const projectedBaseline = projectHistoricalBaseline(baseline);
  const projectedSections = projectedBaseline.trips.example.sections;
  assert.deepEqual(projectedSections.arrival, originalBaseline.trips.example.sections.arrival);
  assert.deepEqual(projectedSections.route, originalBaseline.trips.example.sections.route);
  assert.equal(projectedSections.bookings.hotel.voucher, undefined);
  assert.equal(projectedSections.bookings.paymentReceipts, undefined);

  const current = structuredClone(baseline);
  const currentSections = current.trips.example.sections;
  currentSections.arrival[date].overviewTitle = ['Arrival overview', '抵达概览'];
  currentSections.route[date].overviewTitle = ['Route overview', '路线概览'];
  currentSections.route[date].stops[0].guide.researchStatus = ['Check seasonal opening hours', '请核实季节性开放时间'];
  currentSections.route[date].stops[0].guide.visitorInfo.status = ['Open for the winter season', '冬季开放'];
  const currentExport = projectExport(current);
  enforcePreservation(compareItineraries(baseline, current));
  enforcePreservation(compareItineraries(projectedBaseline, currentExport));

  for (const [edit, error] of [
    [sections => { sections.arrival[date].overviewTitle = 'Arrival overview'; }, /overviewTitle/],
    [sections => { sections.route[date].overviewTitle = 'Route overview'; }, /overviewTitle/],
    [sections => { sections.route[date].stops[0].guide.researchStatus = 'Check seasonal opening hours'; }, /researchStatus/],
    [sections => { sections.route[date].stops[0].guide.visitorInfo.status = 'Legacy visitor prose'; }, /visitorInfo\.status/]
  ]) {
    const invalid = structuredClone(current);
    edit(invalid.trips.example.sections);
    assert.throws(() => schema.sectionKeys(invalid.trips.example.sections, 'example', { source: true }), error);
    assert.throws(() => projectExport(invalid, { historicalBaseline: true }), error);
  }
  for (const [edit, error] of [
    [sections => { sections.arrival[date].unexpected = 'unknown'; }, /Unsupported Website Data field/],
    [sections => { sections.arrival[date].title = 'Still invalid'; }, /title/],
    [sections => { sections.arrival[date].overviewTitle = ' '; }, /overviewTitle/],
    [sections => { sections.route[date].stops[0].guide.visitorInfo.notes = 'Still invalid'; }, /visitorInfo\.notes/],
    [sections => { sections.route[date].stops[0].guide.visitorInfo.status = ' '; }, /visitorInfo\.status/],
    [sections => { sections.route[date].stops[0].guide.bookingInfo = { status: 'Unrelated booking prose' }; }, /bookingInfo\.status/]
  ]) {
    const invalid = structuredClone(baseline);
    edit(invalid.trips.example.sections);
    assert.throws(() => projectHistoricalBaseline(invalid), error);
  }

  const removal = structuredClone(current);
  removal.trips.example.sections.route[date].stops.pop();
  const destructive = structuredClone(current);
  delete destructive.trips.example.sections.route[date].stops[0].guide.researchStatus;
  for (const [candidate, kind] of [[removal, 'removed'], [destructive, 'modified']]) {
    const report = compareItineraries(projectedBaseline, projectExport(candidate));
    assert.ok(report.changes.some(change => change.kind === kind && change.destructive));
    assert.throws(() => enforcePreservation(report), /Unapproved itinerary/);
    assert.throws(() => enforcePreservation(report, {
      beforeDigest: report.beforeDigest, afterDigest: report.afterDigest,
      approvedBy: 'Synthetic reviewer', approvedAt: '2098-01-01', changes: []
    }), /Missing explicit approval/);
  }
  assert.deepEqual(baseline, originalBaseline);
}
console.log('Trusted historical text is preserved for comparison; current schemas, privacy and removal approvals remain strict.');

// Every remaining historical field is evaluated together, then independently
// rejected by the strict source or public validator at the same location.
{
  const baseline = structuredClone(source);
  const trip = baseline.trips.example;
  const date = trip.days[0].date;
  const title = ['Visit the garden', '示例城市'];
  const guide = {
    verification: '  Verify opening on arrival  ',
    visitorInfo: { payment: 'Cash only', admission: 'Ask at the door', hours: 'Seasonal hours', affected: 'Main building only' },
    bookingInfo: { bookingChannel: 'Book at the counter' }
  };
  trip.sections.weather = { [date]: ['Example City', '示例城市', 12, 34] };
  trip.sections.route = { [date]: { title, stops: [{ sourceId: 'garden', guide }] } };
  const originalBaseline = structuredClone(baseline);
  const projected = projectHistoricalBaseline(baseline);
  assert.deepEqual(projected.trips.example.sections.route, trip.sections.route);
  assert.deepEqual(baseline, originalBaseline);

  const current = structuredClone(baseline);
  const route = current.trips.example.sections.route[date];
  const currentGuide = route.stops[0].guide;
  route.title = ['Visit the garden', '参观花园'];
  const cases = [
    [['verification'], ['Verify opening on arrival', '到达时确认开放']],
    [['visitorInfo', 'payment'], ['Cash only', '仅收现金']],
    [['visitorInfo', 'admission'], ['Ask at the door', '到门口咨询']],
    [['visitorInfo', 'hours'], ['Seasonal hours', '季节性开放时间']],
    [['visitorInfo', 'affected'], ['Main building only', '仅限主楼']],
    [['bookingInfo', 'bookingChannel'], ['Book at the counter', '柜台预订']]
  ];
  const locate = (root, keys) => keys.slice(0, -1).reduce((item, key) => item[key], root);
  for (const [keys, pair] of cases) locate(currentGuide, keys)[keys.at(-1)] = pair;
  enforcePreservation(compareItineraries(baseline, current));
  enforcePreservation(compareItineraries(projected, projectExport(current)));

  for (const [keys] of cases) {
    const invalid = structuredClone(current);
    const altered = invalid.trips.example.sections.route[date].stops[0].guide;
    const field = keys.at(-1);
    locate(altered, keys)[field] = locate(guide, keys)[field];
    assert.throws(() => schema.sectionKeys(invalid.trips.example.sections, 'example', { source: true }),
      error => error.message.endsWith('.' + keys.join('.')));
    assert.throws(() => projectExport(invalid), error => error.message.endsWith('.' + keys.join('.')));
  }

  const cityOnly = structuredClone(current);
  cityOnly.trips.example.sections.route[date].title = title;
  assert.throws(() => projectExport(cityOnly), /Detailed heading has city-only Chinese/);
  assert.doesNotThrow(() => projectHistoricalBaseline(cityOnly));
  for (const change of [
    route => { route.overviewTitle = title; },
    route => { route.title = 'An invalid scalar title'; },
    route => { route.stops[0].guide.bookingInfo.payment = 'Unrelated booking prose'; },
    route => { route.stops[0].guide.visitorInfo.bookingChannel = 'Unrelated visitor prose'; },
    route => { route.stops[0].guide.visitorInfo.unknownField = 'Unrecognized field'; }
  ]) {
    const invalid = structuredClone(baseline);
    change(invalid.trips.example.sections.route[date]);
    assert.throws(() => projectHistoricalBaseline(invalid));
  }
  const removed = structuredClone(current);
  delete removed.trips.example.sections.route[date].stops[0].guide.verification;
  assert.throws(() => enforcePreservation(compareItineraries(projected, projectExport(removed))), /Unapproved itinerary/);
  assert.deepEqual(baseline, originalBaseline);
}
