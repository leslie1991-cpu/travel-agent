const assert = require('node:assert/strict');

// These fields are recognized only in source Sheets, never in export schemas.
// Keep one path-scoped definition for validation and export omission.
const sourceFields = {
  'bookings.flights[].travellers[]': {
    confirmationEmail: 'string', fareClass: 'string', addOns: 'strings',
    cabinBaggage: 'string', seatSelection: 'string'
  },
  'bookings.flights[]': { preTrip: 'boolean', status: 'string' },
  bookings: { paymentReceipts: 'receipts' }
};
const receiptFields = {
  bookingCode: 'string', currency: 'string', total: 'number', baseFare: 'number',
  taxes: 'number', processingFee: 'number', changeFee: 'number', status: 'string',
  approvedPayments: 'numbers', source: 'string'
};
const requiredReceiptFields = ['bookingCode', 'currency', 'total', 'baseFare', 'taxes', 'status', 'source'];

function validate(value, type, location) {
  const expected = 'Invalid source metadata shape: ' + location + ' (expected ' + type + ')';
  if (type === 'string' || type === 'boolean') return assert.ok(typeof value === type, expected);
  if (type === 'number') return assert.ok(typeof value === 'number' && Number.isFinite(value), expected);
  assert.ok(Array.isArray(value), expected);
  if (type === 'strings' || type === 'numbers') {
    value.forEach((item, index) => validate(item, type === 'strings' ? 'string' : 'number', location + '[' + index + ']'));
    return;
  }
  assert.equal(type, 'receipts');
  value.forEach((receipt, index) => {
    const where = location + '[' + index + ']';
    assert.ok(receipt && typeof receipt === 'object' && !Array.isArray(receipt), 'Expected source receipt object: ' + where);
    for (const [key, item] of Object.entries(receipt)) {
      assert.ok(Object.hasOwn(receiptFields, key), 'Unsupported Website Data field: ' + where + '.' + key);
      validate(item, receiptFields[key], where + '.' + key);
    }
    for (const key of requiredReceiptFields) {
      assert.ok(Object.hasOwn(receipt, key), 'Missing source metadata field: ' + where + '.' + key);
    }
  });
}

function validateSourceField(schemaPath, key, value, location) {
  const fields = sourceFields[schemaPath];
  if (!fields || !Object.hasOwn(fields, key)) return false;
  validate(value, fields[key], location);
  return true;
}

function omitSourceFields(value, schemaPath) {
  if (!value) return;
  for (const key of Object.keys(sourceFields[schemaPath] ?? {})) delete value[key];
}

module.exports = { omitSourceFields, sourceFields, validateSourceField };
