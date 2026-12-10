const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined)
    .map(key => [key, canonical(value[key])]));
}

const digest = value => createHash('sha256').update(JSON.stringify(canonical(value)) ?? 'undefined').digest('hex');
const normalize = value => String(Array.isArray(value) ? value[0] : value ?? '').normalize('NFKC')
  .trim().replace(/\s+/g, ' ').toLowerCase();
const populated = value => value !== undefined && value !== null && value !== '' &&
  (!Array.isArray(value) || value.length > 0) &&
  (typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 0);
const nameOf = value => value?.name ?? value?.title ?? value?.number;

function listIdentity(value, allowLabels) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (populated(value.id) && String(value.id).trim()) return 'id:' + value.id;
  const name = nameOf(value);
  if (populated(name)) return 'name:' + normalize(name);
  // Enhanced guides identify highlights/gallery entries by their bilingual label.
  // Require BOTH languages; never infer equivalence from position or fuzzy text.
  if (allowLabels && Array.isArray(value.label) && value.label.length === 2 && value.label.every(item => typeof item === 'string' && item.trim())) {
    return 'label:' + digest(value.label.map(item => normalize(item)));
  }
  return null;
}

function bookingIdentity(category, item) {
  if (category === 'flights' && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
      typeof item.number === 'string' && item.number.trim()) {
    return digest([item.date, normalize(item.number)]).slice(0, 20);
  }
  if (category === 'paymentReceipts' && typeof item.bookingCode === 'string' && item.bookingCode.trim()) {
    return digest(normalize(item.bookingCode)).slice(0, 20);
  }
  return undefined;
}

// No names, passenger details, references, or document URLs are emitted in reports.
// Full versions are retained only in the private history directory.
function inventory(data) {
  const entities = [];
  const explicitIds = new Set();
  const add = (trip, type, value, { id, name = nameOf(value), date, position, alias } = {}) => {
    const match = alias ?? normalize(name);
    const identity = id ? String(id) : 'legacy-' + digest(match || value).slice(0, 20);
    const key = trip + '/' + type + '/' + identity;
    if (id) {
      assert.ok(!explicitIds.has(key), 'Duplicate stable itinerary identifier: ' + key);
      explicitIds.add(key);
    }
    entities.push({ trip, type, key, id: id ? String(id) : null, match, date, position,
      fingerprint: digest(value), value });
  };
  for (const entry of data?.registry ?? []) add(entry.key, 'trip', entry, { id: entry.key });
  for (const entry of data?.pastTrips ?? []) add(entry.key, 'archived-trip', entry, { id: entry.key });
  for (const [trip, value] of Object.entries(data?.trips ?? {})) {
    for (const day of value.days ?? []) {
      add(trip, 'destination', { title: day.title, titleZh: day.titleZh }, { name: day.title, date: day.date });
      if (day.lodging) add(trip, 'overnight', { lodging: day.lodging }, { name: day.lodging, date: day.date });
      for (const [position, stop] of (day.stops ?? []).entries()) {
        add(trip, 'stop', stop, { id: stop.id, date: day.date, position });
      }
    }
    const sections = value.sections ?? {};
    if (sections.itineraryRules?.schedulingRoutes) add(trip, 'scheduling-routes', sections.itineraryRules.schedulingRoutes, {id:'source-scheduling-routes'});
    if (sections.itineraryRules?.schedulingJourneys) add(trip, 'scheduling-journeys', sections.itineraryRules.schedulingJourneys, {id:'source-scheduling-journeys'});
    if (sections.itineraryRules?.scheduling) add(trip, 'scheduling-constraints', sections.itineraryRules.scheduling, {id:'source-scheduling'});
    for (const [order, person] of (sections.overview?.participants ?? []).entries()) {
      add(trip, 'participant', { ...person, order }, { id: person.id });
    }
    if (sections.overview?.quiz) {
      const {questions,versionIds,themes,archivedThemes,...header}=sections.overview.quiz;
      add(trip, 'quiz', header, {id:header.id});
      for(const [order,question]of questions.entries()) add(trip,'quiz-question',{...question,order},{id:header.id+':'+question.id});
      for(const [order,id]of (versionIds ?? []).entries()) add(trip,'quiz-version-link',{id,order},{id:header.id+':'+id});
      for(const [order,theme]of [...(themes??[]),...(archivedThemes??[])].entries()) {
        const {questionIds,...content}=theme;
        add(trip,'quiz-theme',{...content,order},{id:theme.id});
        for(const [order,id]of questionIds.entries()) add(trip,'quiz-theme-question',{id,order},{id:theme.id+':'+id});
      }
      for(const version of Object.values(sections.quiz ?? {})) {
        const {questions,...header}=version;
        add(trip,'quiz',header,{id:header.id});
        for(const [order,question]of questions.entries()) add(trip,'quiz-question',{...question,order},{id:header.id+':'+question.id});
      }
    }
    if (sections.overview?.attractionPhotos !== undefined) {
      add(trip, 'photo-policy', { attractionPhotos: sections.overview.attractionPhotos }, { id: 'attraction-photos' });
    }
    if (sections.overview?.flightPortraits !== undefined) {
      add(trip, 'flight-portrait-policy', { flightPortraits: sections.overview.flightPortraits }, { id: 'flight-portraits' });
    }
    if (sections.overview?.dailyTopics !== undefined) {
      add(trip, 'topic-policy', { dailyTopics: sections.overview.dailyTopics }, { id: 'daily-topics' });
    }
    if (sections.overview?.timelineTiming !== undefined) {
      add(trip, 'timing-policy', { timelineTiming: sections.overview.timelineTiming }, { id: 'timeline-timing' });
    }
    if (sections.bookingChecklist?.recordLinks !== undefined) {
      add(trip, 'booking-link-policy', { recordLinks: sections.bookingChecklist.recordLinks }, { id: 'booking-record-links' });
    }
    for (const [name, stay] of Object.entries(sections.stays ?? {})) {
      add(trip, 'accommodation', stay, { name, alias: normalize(name) });
    }
    for (const [section, configurations] of Object.entries(sections)) {
      if (!['arrival', 'route'].includes(section)) continue;
      for (const [date, config] of Object.entries(configurations ?? {})) {
        const { stops, pendingAlternatives, journey, scheduleAdjusted, ...rest } = config;
        add(trip, section, rest, { name: config.title, date });
        for (const [position, group] of (journey ?? []).entries()) {
          add(trip, 'journey', group, { id: group.id, date, position });
          if(sections.itineraryRules?.schedulingRoutes)for(const meal of group.meals??[])add(trip,'journey-meal',meal,{id:meal.id,date});
        }
        const day = value.days?.find(item => item.date === date);
        for (const [position, stop] of (stops ?? []).entries()) {
          const source = stop.sourceId ? day?.stops?.find(item => item.id === stop.sourceId) :
            day?.stops?.[stop.sourceOrder - 1];
          const { sourceOrder, sourceId, scheduleState, ...content } = stop;
          if(source?.id&&(scheduleState||sections.itineraryRules?.schedulingRoutes))add(trip,'schedule-state',scheduleState??{originDate:date,skipped:false},{id:source.id+(stop.sourcePart?':'+stop.sourcePart:'')});
          // A source-only overlay adds no independent requirement.
          if (!Object.keys(content).length) continue;
          add(trip, 'route-stop', content, {
            id: source?.id ? source.id + (stop.sourcePart ? ':' + stop.sourcePart : '') : undefined,
            name: stop.title ?? source?.title, date, position,
            alias: normalize(stop.title ?? source?.title) + ':' + (stop.sourcePart ?? '')
          });
        }
        for (const [position, item] of (pendingAlternatives ?? []).entries()) {
          add(trip, 'alternative', item, { id: item.id, date, position });
        }
      }
    }
    for (const [category, items] of Object.entries(sections.bookings ?? {})) {
      for (const [position, item] of (Array.isArray(items) ? items : [items]).entries()) {
        if (!item || typeof item !== 'object') continue;
        add(trip, 'booking-' + category, item, { id: bookingIdentity(category, item) ?? item.id, date: item.date, position,
          name: nameOf(item) ?? category,
          alias: normalize(item.number ? [item.number, item.route].join(' ') : nameOf(item) ?? category) });
      }
    }
    for (const item of sections.bookingChecklist?.items ?? []) {
      add(trip, 'booking-requirement', item, { id: item.id, date: item.date });
    }
    for (const item of sections.planning?.items ?? []) {
      add(trip, 'planning', item, { id: item.id, date: item.proposedDate });
    }
    const urls = new Set();
    function documents(object, field = '') {
      if (typeof object === 'string' && /^https:\/\//.test(object) &&
          (/ticket|voucher|document|insurance|policy|pdf/i.test(field) || /\.pdf(?:[?#]|$)/i.test(object))) {
        urls.add(object);
      } else if (Array.isArray(object)) object.forEach(item => documents(item, field));
      else if (object && typeof object === 'object') {
        Object.entries(object).forEach(([key, item]) => documents(item, field ? field + '.' + key : key));
      }
    }
    documents(sections);
    for (const url of urls) add(trip, 'document', { url }, { id: digest(url) });
  }
  return entities;
}

function removedFields(before, after, prefix = '') {
  if (!populated(before)) return [];
  if (!populated(after)) return [prefix || '$'];
  if (/(?:^|\.)status$/.test(prefix) && normalize(after) === 'cancelled' && normalize(before) !== 'cancelled') {
    return [prefix];
  }
  if (Array.isArray(before)) {
    if (!Array.isArray(after)) return [prefix || '$'];
    // A bilingual pair is one editorial value, not a list of two activities.
    if (before.length === 2 && before.every(item => typeof item === 'string' && !/^https:\/\//.test(item))) {
      return before.flatMap((item, index) => populated(item) && !populated(after[index]) ? [prefix + '[' + index + ']'] : []);
    }
    const missing = [];
    const used = new Set();
    const allowLabels = /^guide\.(?:highlights|gallery)$/.test(prefix);
    for (const [index, item] of before.entries()) {
      const identity = listIdentity(item, allowLabels);
      let next = after.findIndex((candidate, position) => !used.has(position) && digest(candidate) === digest(item));
      // Duplicate label-only identities need exact matches or explicit review.
      const unambiguousLabel = !identity?.startsWith('label:') ||
        (before.filter(candidate => listIdentity(candidate, allowLabels) === identity).length === 1 &&
         after.filter(candidate => listIdentity(candidate, allowLabels) === identity).length === 1);
      if (next < 0 && identity && unambiguousLabel) next = after.findIndex((candidate, position) => !used.has(position) &&
        listIdentity(candidate, allowLabels) === identity);
      if (next < 0) missing.push(prefix + '[' + index + ']');
      else {
        used.add(next);
        missing.push(...removedFields(item, after[next], prefix + '[' + index + ']'));
      }
    }
    return missing;
  }
  if (before && typeof before === 'object') {
    if (!after || typeof after !== 'object' || Array.isArray(after)) return [prefix || '$'];
    return Object.keys(before).flatMap(key => removedFields(before[key], after[key], prefix ? prefix + '.' + key : key));
  }
  return [];
}

function changedFields(before, after, prefix = '') {
  if (digest(before) === digest(after)) return [];
  if (before && after && typeof before === 'object' && typeof after === 'object' &&
      !Array.isArray(before) && !Array.isArray(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(key =>
      changedFields(before[key], after[key], prefix ? prefix + '.' + key : key));
  }
  return [prefix || '$'];
}

function compareItineraries(before, after) {
  const previous = inventory(before);
  const next = inventory(after);
  const remainingBefore = new Set(previous);
  const remainingAfter = new Set(next);
  const changes = [];
  const conflicts = [];
  const event = (kind, old, current, extra = {}) => {
    const item = old ?? current;
    const value = { kind, trip: item.trip, entityType: item.type, entityId: item.key,
      fromDate: old?.date ?? null, toDate: current?.date ?? null,
      beforeFingerprint: old?.fingerprint ?? null, afterFingerprint: current?.fingerprint ?? null,
      ...extra };
    value.id = digest(value);
    changes.push(value);
  };
  function match(old, current) {
    remainingBefore.delete(old); remainingAfter.delete(current);
    if (old.date !== current.date) event('rescheduled', old, current, { destructive: false });
    if (old.fingerprint !== current.fingerprint) {
      let missing = removedFields(old.value, current.value);
      // Assigning or skipping a retained untimed attraction clears its optional
      // state flag. This does not authorize removal of its identity or content.
      if(old.type==='schedule-state'&&old.value.unscheduled===true&&old.value.skipped===false&&
        !Object.hasOwn(current.value,'unscheduled')&&typeof current.value.skipped==='boolean'&&
        old.value.originDate===current.value.originDate)missing=missing.filter(field=>field!=='unscheduled');
      if(old.type==='schedule-state'&&old.value.originDate!==current.value.originDate)missing.push('originDate');
      event('modified', old, current, { destructive: missing.length > 0,
        fields: changedFields(old.value, current.value), removedFields: missing });
    }
  }
  // Explicit IDs are authoritative across date changes and text edits.
  for (const old of previous.filter(item => item.id)) {
    const current = [...remainingAfter].find(item => item.id && item.key === old.key);
    if (current) match(old, current);
  }
  // Legacy sheets remain compatible, but ambiguous names cannot authorize a loss.
  const groups = new Set([...remainingBefore].map(item => item.trip + '\0' + item.type + '\0' + item.match));
  for (const group of groups) {
    const belongs = item => item.trip + '\0' + item.type + '\0' + item.match === group;
    let oldItems = [...remainingBefore].filter(belongs);
    let newItems = [...remainingAfter].filter(belongs);
    for (const old of oldItems) {
      const exact = newItems.find(item => item.fingerprint === old.fingerprint && item.date === old.date &&
        (!old.id || !item.id));
      if (exact) { match(old, exact); newItems = newItems.filter(item => item !== exact); }
    }
    oldItems = oldItems.filter(item => remainingBefore.has(item));
    for (const old of oldItems) {
      const sameDay = newItems.filter(item => item.date === old.date && (!old.id || !item.id));
      if (sameDay.length === 1 && oldItems.filter(item => item.date === old.date).length === 1) {
        match(old, sameDay[0]); newItems = newItems.filter(item => item !== sameDay[0]);
      }
    }
    oldItems = oldItems.filter(item => remainingBefore.has(item));
    if (oldItems.length === 1 && newItems.length === 1 && (!oldItems[0].id || !newItems[0].id)) {
      match(oldItems[0], newItems[0]);
    } else if (oldItems.length > 1 && newItems.length &&
        (oldItems.some(item => !item.id) || newItems.some(item => !item.id))) {
      // Distinct explicit IDs are replacements, not an ambiguous legacy match.
      conflicts.push({ trip: oldItems[0].trip, entityType: oldItems[0].type,
        identity: digest(group), reason: 'Ambiguous legacy identity; add stable IDs before changing these records.' });
    }
  }
  for (const old of remainingBefore) {
    // A routed journey may become inactive after an authorized skip/move.
    // Its unique content must survive EXACTLY in the strict source route catalog.
    const archivedJourney=old.type==='journey'&&(after.trips?.[old.trip]?.sections?.itineraryRules?.schedulingRoutes??[]).find(item=>{
      if(item.date!==old.date||item.journey.id!==old.id)return false;
      const {placement,sourceOrder,suggestedStart,suggestedArrival,...content}=old.value;
      if(before.trips?.[old.trip]?.sections?.itineraryRules?.schedulingRoutes)return digest(require('./schedule-routes.cjs').content(old.value))===digest(require('./schedule-routes.cjs').content(item.journey));
      return digest(content)===digest(item.journey);
    });
    const deferred = archivedJourney || ['stop', 'route-stop', 'alternative'].includes(old.type) &&
      (after.trips?.[old.trip]?.sections?.planning?.items ?? []).find(item =>
        ['pending', 'deferred'].includes(item.status) && [old.id, old.key].filter(Boolean).includes(item.sourceId) &&
        normalize(item.name) === normalize(nameOf(old.value)));
    event(deferred ? 'deferred' : 'removed', old, null, { destructive: !deferred,
      ...(deferred ? { deferredTo: archivedJourney?'prepared-route:'+old.id:deferred.id } : {}) });
  }
  for (const item of remainingAfter) event('added', null, item, { destructive: false });
  return { version: 1, beforeDigest: before ? digest(before) : null, afterDigest: digest(after),
    changes, conflicts, counts: Object.fromEntries(['added', 'removed', 'rescheduled', 'modified', 'deferred']
      .map(kind => [kind, changes.filter(item => item.kind === kind).length])) };
}

function enforcePreservation(report, approval) {
  assert.equal(report.conflicts.length, 0, 'Itinerary changes have ambiguous legacy identities; add stable IDs before updating.');
  const destructive = report.changes.filter(change => change.destructive);
  if (!destructive.length) return report;
  assert.ok(approval && approval.beforeDigest === report.beforeDigest && approval.afterDigest === report.afterDigest,
    'Unapproved itinerary removals or destructive modifications: ' + destructive.length + '. Review the private change report and supply a digest-bound approval.');
  assert.ok(typeof approval.approvedBy === 'string' && approval.approvedBy.trim() &&
    typeof approval.approvedAt === 'string' && Number.isFinite(Date.parse(approval.approvedAt)),
  'Removal approval requires approvedBy and approvedAt.');
  const approvals = new Map((approval.changes ?? []).map(item => [item.id, item]));
  for (const change of destructive) {
    const decision = approvals.get(change.id);
    assert.ok(decision && typeof decision.reason === 'string' && decision.reason.trim(),
      'Missing explicit approval for itinerary change ' + change.id);
  }
  return report;
}

function recordAudit(directory, before, after, report, status, approval) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  for (const data of [before, after].filter(Boolean)) {
    const file = path.join(directory, digest(data) + '.json');
    if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(data) + '\n', { flag: 'wx', mode: 0o600 });
  }
  const entry = { at: new Date().toISOString(), status, report,
    ...(approval ? { approval: { approvedBy: approval.approvedBy, approvedAt: approval.approvedAt,
      changes: approval.changes } } : {}) };
  fs.appendFileSync(path.join(directory, 'changes.jsonl'), JSON.stringify(entry) + '\n', { mode: 0o600 });
  fs.writeFileSync(path.join(directory, 'latest-report.json'), JSON.stringify(entry, null, 2) + '\n', { mode: 0o600 });
}

module.exports = { canonical, compareItineraries, digest, enforcePreservation, inventory, recordAudit, removedFields };
