const assert = require('node:assert/strict');

// These fields are recognized only in source Sheets, never in export schemas.
// Keep one path-scoped definition for validation and export omission.
const sourceFields = {
  itineraryRules: {scheduling:'scheduling',schedulingJourneys:'schedulingJourneys',schedulingRoutes:'schedulingRoutes',schedulingScope:'schedulingScope',foodPool:'foodPool'},
  'bookings.hotel': {
    roomCount: 'positiveInteger', roomType: 'string', totalPaid: 'number',
    currency: 'string', paymentMethod: 'string', specialRequests: 'strings'
  },
  'bookings.flights[].travellers[]': {
    confirmationEmail: 'string', fareClass: 'string', addOns: 'strings',
    cabinBaggage: 'string', checkedBaggage: 'string', seatSelection: 'string'
  },
  'bookings.flights[]': {
    preTrip: 'boolean', status: 'string', aircraft: 'string',
    departureAirport: 'string', arrivalAirport: 'string',
    departureTerminalName: 'string', arrivalTerminalName: 'string',
    durationMinutes: 'positiveInteger', connectionMinutes: 'nonnegativeInteger'
  },
  bookings: { paymentReceipts: 'receipts' }
};
const receiptFields = {
  bookingCode: 'string', currency: 'string', total: 'number', baseFare: 'number',
  taxes: 'number', processingFee: 'number', changeFee: 'number', status: 'string',
  approvedPayments: 'numbers', source: 'string', receipt: 'httpsUrl',
  bookingDate: 'date', balanceDue: 'number', fare: 'string', seatFees: 'number'
};
const requiredReceiptFields = ['bookingCode', 'currency', 'total', 'baseFare', 'taxes', 'status', 'source'];
const mileageReceiptFields = {
  bookingCode: 'string', currency: 'string', total: 'number', source: 'string',
  miles: 'nonnegativeInteger', milesDiscount: 'number', includes: 'strings'
};
const requiredMileageReceiptFields = ['bookingCode', 'currency', 'total', 'source', 'miles', 'includes'];

function validate(value, type, location) {
  const expected = 'Invalid source metadata shape: ' + location + ' (expected ' + type + ')';
  if (type === 'foodPool') return require('./workbook-food-pool.cjs').validate(value);
  if (type === 'schedulingScope') return require('./schedule-scope.cjs').validate(value);
  if (type === 'schedulingRoutes') return require('./schedule-routes.cjs').validate(value);
  if (type === 'schedulingJourneys') return require('./schedule-constraints.cjs').validateJourneys(value);
  if (type === 'scheduling') return require('./schedule-constraints.cjs').validate(value);
  if (type === 'string' || type === 'boolean') return assert.ok(typeof value === type, expected);
  if (type === 'number') return assert.ok(typeof value === 'number' && Number.isFinite(value), expected);
  if (type === 'positiveInteger') return assert.ok(Number.isSafeInteger(value) && value > 0, expected);
  if (type === 'nonnegativeInteger') return assert.ok(Number.isSafeInteger(value) && value >= 0, expected);
  if (type === 'date') return assert.ok(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, expected);
  if (type === 'httpsUrl') {
    let parsed; try { parsed = new URL(value); } catch {}
    return assert.ok(typeof value === 'string' && parsed?.protocol === 'https:' && !parsed.username && !parsed.password, expected);
  }
  assert.ok(Array.isArray(value), expected);
  if (type === 'strings' || type === 'numbers') {
    value.forEach((item, index) => validate(item, type === 'strings' ? 'string' : 'number', location + '[' + index + ']'));
    return;
  }
  assert.equal(type, 'receipts');
  value.forEach((receipt, index) => {
    const where = location + '[' + index + ']';
    assert.ok(receipt && typeof receipt === 'object' && !Array.isArray(receipt), 'Expected source receipt object: ' + where);
    const mileage = ['miles', 'milesDiscount', 'includes'].some(key => Object.hasOwn(receipt, key));
    const fields = mileage ? mileageReceiptFields : receiptFields;
    const required = mileage ? requiredMileageReceiptFields : requiredReceiptFields;
    for (const [key, item] of Object.entries(receipt)) {
      assert.ok(Object.hasOwn(fields, key), 'Unsupported Website Data field: ' + where + '.' + key);
      validate(item, fields[key], where + '.' + key);
    }
    for (const key of required) {
      assert.ok(Object.hasOwn(receipt, key), 'Missing source metadata field: ' + where + '.' + key);
    }
  });
}

function validateSourceField(schemaPath, key, value, location, parent) {
  const fields = sourceFields[schemaPath];
  if (!fields || !Object.hasOwn(fields, key)) return false;
  if (fields[key] === 'schedulingRoutes') require('./schedule-routes.cjs').validate(value, {rules:parent?.scheduling});
  else validate(value, fields[key], location);
  return true;
}

function omitSourceFields(value, schemaPath) {
  if (!value) return;
  for (const key of Object.keys(sourceFields[schemaPath] ?? {})) delete value[key];
}

module.exports = { omitSourceFields, sourceFields, validateSourceField };
