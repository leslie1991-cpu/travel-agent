const assert = require('node:assert/strict');
const { importTrip } = require('./import-website-data.cjs');
const { digest, compareItineraries, enforcePreservation } = require('./itinerary-diff.cjs');
const { projectExport } = require('./export-policy.cjs');
const { checkPrivacy } = require('./privacy-check.cjs');

// Pure preparation only. The authenticated Google service owns workbook selection,
// formula checks, final reread, atomic write and read-back. No client JSON paths.
const clone = value => JSON.parse(JSON.stringify(value));
const fields = ['timing'];
function exact(value, keys) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), 'Expected editor object');
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), 'Unexpected editor fields');
}
function cell(row, column) {
  let name = ''; for (let n = column + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name + (row + 1);
}
function source(rows, trip, policy) {
  assert.match(trip, /^[a-z][a-z0-9-]{0,79}$/);
  const data = { trips: { [trip]: importTrip(rows, trip) } };
  const exported = projectExport(data);
  checkPrivacy(exported, { includePublicFlightDetails: policy === true });
  return data;
}
function targets(rows) {
  const result = [];
  for (const [index, row] of rows.entries()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row[0]))) continue;
    // Legacy sheets have no K IDs yet. Use an exact immutable-content key for
    // review requests only; never write an inferred ID back to the itinerary.
    // Changed source prose invalidates the key; duplicates are read-only.
    const id = row[10] || 'derived-'+digest([row[7],row[8],row[9],row[20],row[21],row[29]]).slice(0,32), date = row[0];
    const routeRows = rows.map((r,i) => r[11] === 'route '+date ? i : -1).filter(i => i >= 0);
    assert.ok(routeRows.length <= 1, 'Duplicate route on '+date);
    const routeRow = routeRows[0], route = routeRow === undefined ? null : JSON.parse(rows[routeRow][12]);
    const matches = (route?.stops ?? []).map((stop,i) => stop.sourceId === id && id || !stop.sourceId && Number(stop.sourceOrder) === Number(row[5]) ? i : -1).filter(i => i >= 0);
    const overlayIndex = matches[0], overlay = matches.length === 1 ? route.stops[overlayIndex] : null;
    const locked = matches.length > 1 ? 'Split stop needs source review' : '';
    const values = { timing: overlay?.timing ?? null };
    // Fixed flight records are never editable through the itinerary shortcut.
    const flight = /flight|航班/i.test([row[8], row[29], overlay?.type].flat().join(' '));
    const locations = {};
    for (const field of fields) {
      const columns = field === 'title' ? [7,20] : field === 'note' ? [9,21] : [6,28];
      const related = [[index,columns[0]], [index,columns[1]]];
      if (overlay) related.push([routeRow,12]);
      if (field === 'timing') for (const [i,r] of rows.entries()) if (r[14] === date && Number(r[15]) === overlayIndex + 1) related.push([i,16],[i,17]);
      locations[field] = [...new Set(related.map(([r,c]) => cell(r,c)))];
    }
    result.push({ date, id: id || '', index, routeRow, route, overlayIndex, overlay, values, locked, flight, locations,
      title:overlay?.title ?? [row[7],row[20]], note:overlay?.note ?? [row[9],row[21]] });
  }
  for(const target of result) if(result.filter(item=>item.id===target.id).length !== 1) target.locked='Duplicate stop identity needs source review';
  return result;
}
function fingerprint(target, field, rows) {
  const {date,id,index,overlay,overlayIndex} = target;
  const columns = field === 'title' ? [7,20] : field === 'note' ? [9,21] : [6,28];
  // Changes to independent notes/guide/photo fields rebase; rebinding/reordering,
  // splitting and edits to any same-field alias invalidate the loaded token.
  return digest({date,id,order:rows[index][5],type:rows[index][8],overlayIndex,
    binding:overlay ? [overlay.sourceId ?? null,overlay.sourceOrder ?? null,overlay.sourcePart ?? null] : null,
    value: target.values[field], aliases: columns.map(c => rows[index][c] ?? ''),
    overlayClock: field === 'timing' ? overlay?.time ?? null : null,
    schedules:field === 'timing' ? rows.filter(r=>r[14] === date && Number(r[15]) === overlayIndex+1).map(r=>r.slice(14,18)) : [] });
}
function model(rows, trip, policy = false) {
  const imported=source(rows,trip,policy);
  return {v:1,trip,scheduling:readiness(rows,imported.trips[trip]),dates:[...new Set(targets(rows).map(t=>t.date))],stops:targets(rows).map(target => ({date:target.date,id:target.id,
    title:target.title,note:target.note,values:target.values, locked:target.locked, timingLocked:target.flight || !target.overlay?.timing || imported.trips[trip].sections.overview?.timelineTiming !== 'planned',
    tokens:Object.fromEntries(fields.map(field=>[field,fingerprint(target,field,rows)])), cells:target.locations}))};
}
function readiness(rows, imported) {
  const items=targets(rows),rules=imported.sections.itineraryRules?.scheduling;
  const reasons=[];
  if(!rules)reasons.push({code:'missing_constraints',section:'itineraryRules.scheduling'});
  const missing=items.filter(item=>!rows[item.index][10]);
  if(missing.length)reasons.push({code:'missing_stop_ids',cells:missing.map(item=>cell(item.index,10))});
  const bindings=items.filter(item=>!item.overlay||item.locked||item.overlay.sourceId!==item.id);
  if(bindings.length)reasons.push({code:'missing_unique_route_bindings',cells:[...new Set(bindings.flatMap(item=>item.routeRow===undefined?[]:[cell(item.routeRow,12)]))]});
  if(rules&&!missing.length&&!bindings.length){
    try{
      const plan=items.map(item=>({id:item.id,date:item.date,start:item.overlay.timing?.start,minutes:item.overlay.timing?.minutes,skipped:false}));
      require('./schedule-constraints.cjs').validatePlan(plan,rules);
    }catch(_){reasons.push({code:'constraints_incomplete_or_expired',section:'itineraryRules.scheduling'});}
  }
  // A constraint engine is not an applied source transaction. Never present
  // preparation as a successful edit or silently fall back to queue-only saves.
  return {writesEnabled:false,constraintsPrepared:reasons.length===0,reasons,
    implemented:['normalized_same_day_adapter','atomic_source_and_history_batch','idempotent_recovery','compensating_undo','authenticated_bilingual_time_editor'],
    remaining:['replacement_route_adapter_for_skip_and_move','skip_and_moved_reference_rendering','real_trip_source_preparation','google_activation_and_browser_checks']};
}
function prepare(rows, request, policy = false) {
  exact(request,['v','trip','changes']); assert.equal(request.v,1,'Unsupported editor version');
  assert.ok(Array.isArray(request.changes) && request.changes.length > 0 && request.changes.length <= 100,'Expected 1–100 changes');
  const before = source(rows,request.trip,policy), updated = clone(rows), conflicts = [], seen = new Set();
  // Resolve every operation anew against the evolving candidate. A previous
  // update of another field in the same M cell must never be overwritten.
  for (const change of request.changes) {
    exact(change,['date','id','field','before','value']);
    assert.ok(fields.includes(change.field),'Unsupported editable field');
    assert.match(change.before,/^[a-f0-9]{64}$/,'Invalid field revision');
    const key = [change.date,change.id,change.field].join('/'); assert.ok(!seen.has(key),'Duplicate field change'); seen.add(key);
    const original = targets(rows).filter(t=>t.id === change.id && t.date === change.date);
    assert.equal(original.length,1,'Stop identity changed; reload the editor');
    const old = original[0]; assert.ok(!old.locked,old.locked);
    if (fingerprint(old,change.field,rows) !== change.before) { conflicts.push({date:change.date,id:change.id,field:change.field,cells:old.locations[change.field]}); continue; }
    const target = targets(updated).find(t=>t.id === change.id && t.date === change.date), row = updated[target.index];
    if (change.field === 'timing') {
      assert.ok(!target.flight && target.overlay?.timing,'Flight/unprepared timing requires source review');
      exact(change.value,['start','minutes']);
      assert.match(change.value.start,/^(?:[01]\d|2[0-3]):[0-5]\d$/,'Expected HH:MM');
      assert.ok(Number.isSafeInteger(change.value.minutes) && change.value.minutes > 0 && change.value.minutes < 1440,'Invalid duration');
      const [h,m] = change.value.start.split(':').map(Number), end = h*60+m+change.value.minutes;
      assert.ok(end < 1440,'Cross-midnight allocation requires source review');
      const range = change.value.start+'–'+String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0');
      row[6] = range; row[28] = range;
      target.overlay.timing = clone(change.value);
      // A curated textual label is not silently discarded; only clock labels
      // can be updated automatically. Non-clock overlays need source review.
      if (target.overlay.time !== undefined) {
        const labels = Array.isArray(target.overlay.time) ? target.overlay.time : [target.overlay.time];
        assert.ok(labels.every(label=>/^\d{2}:\d{2}(?:[–-]\d{2}:\d{2})?$/.test(label)),'Curated time label requires source review');
        target.overlay.time = Array.isArray(target.overlay.time) ? [range,range] : range;
      }
      for (const r of updated) if (r[14] === target.date && Number(r[15]) === target.overlayIndex+1) { r[16]=change.value.start; r[17]=change.value.minutes; }
    }
    if (target.overlay) updated[target.routeRow][12] = JSON.stringify(target.route);
  }
  const after = source(updated,request.trip,policy);
  const preservation = enforcePreservation(compareItineraries(before,after));
  const writes = [];
  for (let r=0;r<rows.length;r++) for(let c=0;c<Math.max(rows[r].length,updated[r].length);c++) {
    if (digest(rows[r][c] ?? '') !== digest(updated[r][c] ?? '')) writes.push({row:r,column:c,cell:cell(r,c),before:rows[r][c] ?? '',value:updated[r][c] ?? ''});
  }
  return {rows:updated,writes,conflicts,preservation:{counts:preservation.counts,destructive:preservation.changes.filter(c=>c.destructive).length}};
}
// Owner-authenticated scheduling intent. Date changes are held for route review:
// chronology alone cannot certify opening hours, fixed reservations, transport
// connections or compatibility with the next night's hotel.
function proposal(rows, request, policy = false) {
  exact(request,['v','trip','attempt','changes']);
  assert.equal(request.v,1,'Unsupported editor version');
  assert.match(request.attempt,/^[a-zA-Z0-9-]{16,80}$/,'Invalid request identity');
  assert.ok(Array.isArray(request.changes) && request.changes.length > 0 && request.changes.length <= 100,'Expected 1–100 schedule changes');
  const current = model(rows,request.trip,policy), conflicts = [], entries = [], seen = new Set();
  for (const change of request.changes) {
    exact(change,['date','id','before','value']);exact(change.value,['date','start','minutes']);
    const matches = current.stops.filter(t=>t.date === change.date && t.id === change.id);
    if(matches.length !== 1){conflicts.push({date:change.date,id:change.id,field:'schedule',cells:[],reason:'identity_changed'});continue;}const target = matches[0];
    assert.ok(!seen.has(target.id),'Duplicate stop request');seen.add(target.id);
    assert.ok(!target.locked && !target.timingLocked,'Fixed flight, split stop or unprepared timing requires source review');
    assert.match(change.before,/^[a-f0-9]{64}$/,'Invalid revision');
    assert.ok(current.dates.includes(change.value.date),'Target must be an existing trip day');
    assert.match(change.value.start,/^(?:[01]\d|2[0-3]):[0-5]\d$/,'Expected HH:MM');
    assert.ok(Number.isSafeInteger(change.value.minutes) && change.value.minutes > 0 && change.value.minutes < 1440,'Invalid duration');
    const [h,m] = change.value.start.split(':').map(Number);
    assert.ok(h*60+m+change.value.minutes < 1440,'Cross-midnight allocation requires source review');
    if(target.tokens.timing !== change.before){conflicts.push({date:change.date,id:change.id,field:'schedule',cells:target.cells.timing});continue;}
    if (change.value.date === change.date) {
      entries.push({...change,checks:['opening-hours','fixed-bookings','journey-connections'],status:'pending_review'});
    } else entries.push({...change,checks:['opening-hours','fixed-bookings','journey-connections','meals','hotel-endpoints','day-context'],status:'pending_review'});
  }
  // Validate all same-day edits together. None can bypass the existing strict
  // chronology/preservation checks just because it is submitted as a proposal.
  const timings = entries.filter(e=>e.value.date === e.date).map(e=>({date:e.date,id:e.id,field:'timing',before:e.before,value:{start:e.value.start,minutes:e.value.minutes}}));
  if(timings.length) prepare(rows,{v:1,trip:request.trip,changes:timings},policy);
  return {v:1,trip:request.trip,attempt:request.attempt,entries,conflicts,
    payloadHash:digest({trip:request.trip,changes:request.changes}),sourceRevision:digest(rows)};
}
module.exports = {model, prepare, proposal};
