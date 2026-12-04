const assert = require('node:assert/strict');
const {importTrip, readRegistry} = require('./import-website-data.cjs');
const {projectExport, projectHistoricalBaseline} = require('./export-policy.cjs');
const {checkPrivacy} = require('./privacy-check.cjs');
const {digest, compareItineraries, enforcePreservation} = require('./itinerary-diff.cjs');

// Pure server boundary. Raw rows and full source never enter a feed response.
// The baseline must be supplied by the trusted release evidence, not synthesized
// from the current source merely to make the first comparison pass.
function prepare(rows, trip, baseline, policy = false) {
  assert.match(trip, /^[a-z][a-z0-9-]{0,79}$/);
  assert.ok(baseline?.trips?.[trip], 'Trusted full-source baseline required');
  const before = {trips:{[trip]:baseline.trips[trip]}};
  projectHistoricalBaseline(before);
  const source = {trips:{[trip]:importTrip(rows, trip)}};
  const publicData = projectExport(source);
  checkPrivacy(publicData, {includePublicFlightDetails:policy === true});
  const report = enforcePreservation(compareItineraries(before, source));
  return {source, data:publicData.trips[trip], revision:digest(publicData.trips[trip]),
    sourceRevision:digest(source), changes:report.counts};
}
function response(state, trip, revision) {
  assert.equal(state.v, 1, 'Unknown feed state');
  assert.equal(state.trip, trip, 'Wrong feed state');
  assert.equal(digest(state.data), state.revision, 'Feed state content mismatch');
  for(const time of [state.checkedAt,state.changedAt]) {
    assert.match(time ?? '', /^\d{4}-\d\d-\d\dT.*Z$/, 'Invalid feed timestamp');
    assert.ok(Number.isFinite(Date.parse(time)), 'Invalid feed timestamp');
  }
  assert.ok(Date.parse(state.changedAt)<=Date.parse(state.checkedAt) && Date.parse(state.checkedAt)<=Date.now()+60000, 'Invalid feed timestamp order');
  // Revalidate the stored public projection too; corrupt caches fail closed.
  const projected = projectExport({trips:{[trip]:state.data}});
  checkPrivacy(projected, {includePublicFlightDetails:state.publicFlightDetails === true});
  return {v:1, ok:true, contract:1, trip, revision:state.revision,
    checkedAt:state.checkedAt, changedAt:state.changedAt,
    ...(revision === state.revision ? {unchanged:true} : {data:projected.trips[trip]})};
}
function mapping(rows, trip, workbook) {
  assert.equal(readRegistry(rows).find(entry=>entry.key===trip)?.spreadsheet, workbook, 'Trip Registry mapping changed');
}
module.exports = {prepare, response, mapping};
