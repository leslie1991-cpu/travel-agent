#!/usr/bin/env node
'use strict';

// Read-only running-agent checkpoint. No Google access and no automatic approval.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const defaultFile = '/Users/leslielim/travel-agent-watercolors/website/.private/cn4-entire-review-20261205/fz-train-timetable/approved-placeholder-pending.json';
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
const digest = value => crypto.createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
function patches(input) {
  if (!input || Array.isArray(input) || typeof input !== 'object') throw Error('Invalid producer object');
  const out = [];
  // Legacy top-level packet; future requests use the two request arrays.
  if (input.bookingId) out.push({id: 'legacy-train-placeholder', value: Object.fromEntries(['spreadsheetId', 'userDecisions', 'bookingId', 'eventId', 'bookingRange', 'proposedBookingValues', 'preserve', 'integrationRequired', 'arrivalStationPlanningDecision'].filter(key => key in input).map(key => [key, input[key]]))});
  if (input.tulouComparison) out.push({id: 'legacy-tulou-comparison', value: input.tulouComparison});
  for (const key of ['itineraryRequests', 'uiRequests']) {
    if (input[key] !== undefined && !Array.isArray(input[key])) throw Error('Invalid request array');
    for (const value of input[key] || []) {
      if (!value || typeof value.id !== 'string' || !value.id.trim()) throw Error('Missing patch ID');
      out.push({id: value.id, value});
    }
  }
  if (new Set(out.map(item => item.id)).size !== out.length) throw Error('Duplicate patch ID');
  if (!out.length) throw Error('Empty or incomplete producer');
  return out.map(({id, value}) => ({id, digest: digest({
    workbook: value.spreadsheetId || value.workbook || input.spreadsheetId || null,
    trip: value.trip || input.trip || null,
    value,
  }), producerStatus: value.status || 'LEGACY_PACKET_REVIEW_REQUIRED'}));
}
function check(file = defaultFile, receiptFile = path.join(path.dirname(file), 'main-owner-integration-status.json')) {
  const bytes = fs.readFileSync(file), input = JSON.parse(bytes);
  const receipt = JSON.parse(fs.readFileSync(receiptFile));
  const records = receipt.pickup?.records || [];
  const items = patches(input).map(item => {
    const prior = records.filter(record => record.id === item.id);
    const exact = prior.findLast(record => record.digest === item.digest);
    const known = ['APPLIED_VERIFIED', 'ALREADY_APPLIED_VERIFIED', 'PENDING_FEASIBILITY', 'PENDING_WEBSITE_INTEGRATION', 'CONFLICT_NEWER_VALUES', 'BLOCKED_MISSING_EVIDENCE'];
    const disposition = exact ? (known.includes(exact.disposition) ? exact.disposition : 'RECEIPT_REQUIRES_REVIEW') : (prior.length ? 'CHANGED_REQUIRES_REVIEW' : 'NEW_REQUIRES_REVIEW');
    if (['APPLIED_VERIFIED', 'ALREADY_APPLIED_VERIFIED'].includes(disposition) && (!Array.isArray(exact.receiptPaths) || !exact.receiptPaths.length || exact.receiptPaths.some(p => !fs.existsSync(p)))) throw Error('Completed patch is missing its exact receipt');
    return {...item, disposition, receiptPaths: exact?.receiptPaths || []};
  });
  return {checkedAt: new Date().toISOString(), source: file, sourceSha256: crypto.createHash('sha256').update(bytes).digest('hex'), readOnly: true, monitoringWhileStopped: false, coordinationAcknowledged: input.coordinationAck?.threadId === '01a24320-2a6c-7b40-a6b4-a3c31020a049', items, needsReview: items.filter(item => ['NEW_REQUIRES_REVIEW', 'CHANGED_REQUIRES_REVIEW', 'RECEIPT_REQUIRES_REVIEW'].includes(item.disposition)).map(item => item.id)};
}
if (require.main === module) {
  try { console.log(JSON.stringify(check(process.argv[2], process.argv[3]), null, 2)); }
  catch { console.error('Chat 2 checkpoint failed: inspect private handoff/receipt JSON, IDs and receipt paths. No write is authorized.'); process.exitCode = 1; }
}
module.exports = {check, patches, digest};
