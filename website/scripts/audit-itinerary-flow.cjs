// Read-only planning review. Evidence is not verified navigation or restaurant availability.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const pair = value => Array.isArray(value) ? value : [value || '', ''];
const words = value => pair(value).join(' ');
const mealPattern = { lunch: /\blunch\b|午餐|午饭/i, dinner: /\bdinner\b|\bsupper\b|晚餐|晚饭/i };
const optional = stop => /optional|可选/i.test(words(stop.type) + words(stop.typeZh) + words(stop.time) + words(stop.timeZh));
const flight = stop => /flight|航班/i.test(words(stop.type) + words(stop.typeZh));
const pending = value => /not selected|not booked|unbooked|shortlisted|pending|provisional|\btbd\b|\btbc\b|choose|待选|待定|待确认|候选|未订|暂定|择一/i.test(words(value));
const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s.,，。·()（）—–-]/g, '');
const samePair = (left, right) => {
  const a = pair(left), b = pair(right);
  // Both languages must agree. Similar spelling, station platforms and aliases need review.
  return Boolean(a[0] && b[0] && a[1] && b[1]) && a.every((v, i) => normalize(v) === normalize(b[i]));
};

function auditItineraryFlow(data) {
  assert.ok(data && data.trips && typeof data.trips === 'object', 'Expected imported trips dataset');
  const reports = [];
  for (const [key, trip] of Object.entries(data.trips)) {
    assert.ok(Array.isArray(trip.days) && trip.days.length, 'Expected nonempty trip days');
    trip.days.forEach((day, index) => {
      const base = key + '.days[' + index + ']';
      const arrival = trip.sections?.arrival?.[day.date], route = trip.sections?.route?.[day.date];
      const config = arrival || route || {};
      const configPath = key + '.sections.' + (arrival ? 'arrival' : 'route') + '[' + day.date + ']';
      const first = index === 0, last = index === trip.days.length - 1;
      const arrivalDay = first && Boolean(arrival || day.stops.some(flight));
      const departureDay = last && day.stops.some(stop => flight(stop) || /airport|机场/i.test(words(stop.title) + words(stop.titleZh)));
      const previousHotel = trip.days[index - 1]?.lodging;
      const startKind = arrivalDay ? 'arrival-airport' : previousHotel ? 'previous-night-hotel' : 'starting-hotel-needs-review';
      const endKind = departureDay ? 'departure-airport' : 'tonight-hotel';
      const findings = [];
      const add = (code, path) => findings.push({ code, path });
      const groups = (config.journey || []).map((group, i) => ({ ...group, path: configPath + '.journey[' + i + ']' }));
      const anchorOrder = arrivalDay ? day.stops.findIndex(stop => !flight(stop)) + 1 : 1;
      const starts = groups.filter(group => group.placement === 'start' || group.placement === 'before' && group.sourceOrder === anchorOrder);
      const ends = groups.filter(group => group.placement === 'end');
      if (!arrival && !starts.length) add('start-anchor-needs-review', configPath + '.journey');
      if (!departureDay && !arrival && !ends.length) add('hotel-return-needs-review', configPath + '.journey');
      if (!departureDay && !day.lodging) add('overnight-hotel-missing', base + '.lodging');
      if (!arrivalDay && !previousHotel) add('starting-hotel-needs-review', base + '.lodging');
      if (previousHotel && day.lodging && normalize(previousHotel) !== normalize(day.lodging)) add('hotel-change-anchor-review', base + '.lodging');
      if (!departureDay && day.lodging && pending(day.lodging)) add('overnight-hotel-unsettled', base + '.lodging');

      const meals = {};
      for (const kind of ['lunch', 'dinner']) {
        const evidence = [];
        const inspect = (value, path) => { if (mealPattern[kind].test(words(value))) evidence.push(path); };
        day.stops.forEach((stop, i) => {
          if (flight(stop)) return; // A booking/airline note is not a meal plan.
          for (const field of ['time', 'timeZh', 'title', 'titleZh', 'note', 'noteZh']) inspect(stop[field], base + '.stops[' + i + '].' + field);
        });
        (config.stops || []).forEach((stop, i) => {
          if (stop.meal === kind) evidence.push(configPath + '.stops[' + i + '].meal');
          for (const field of ['time', 'title', 'note']) inspect(stop[field], configPath + '.stops[' + i + '].' + field);
        });
        groups.forEach(group => {
          (group.meals || []).forEach((meal, i) => {
            if (meal.kind === kind) evidence.push(group.path + '.meals[' + i + ']');
          });
          inspect(group.title, group.path + '.title');
          inspect(group.note, group.path + '.note');
          (group.legs || []).forEach((leg, i) => {
            inspect(leg.from, group.path + '.legs[' + i + '].from');
            inspect(leg.to, group.path + '.legs[' + i + '].to');
          });
        });
        if (kind === 'dinner' && config.dinner?.groups?.some(([, places]) => places.length)) evidence.push(configPath + '.dinner');
        const status = evidence.length ? 'recorded-context-review-specific-place' : arrivalDay || departureDay ? 'boundary-day-meal-review' : 'missing-explicit-plan';
        meals[kind] = { status, evidence };
        if (!evidence.length) add(kind + (arrivalDay || departureDay ? '-boundary-review' : '-plan-missing'), base + '.stops');
      }

      // Compare sequential legs inside each group only. Activities can legitimately
      // move the traveller between separate groups, so do not invent cross-group edges.
      for (const group of groups) {
        const legs = group.legs || [];
        legs.forEach((leg, i) => {
          const path = group.path + '.legs[' + i + ']';
          if (i && !samePair(legs[i - 1].to, leg.from)) add('leg-junction-needs-review', path + '.from');
          if (pending(leg.from) || pending(leg.to)) add('endpoint-selection-pending', path);
          const link = String(leg.map || '');
          if (/uri\.amap\.com\/search/.test(link) || /google\.[^/]+\/maps\/search/.test(link)) add('destination-search-not-route', path + '.map');
          if (!link) add('leg-map-missing', path + '.map');
          if (/home|住家|家中/i.test(words(leg.from) + words(leg.to)) && /changi|樟宜/i.test(words(leg.from) + words(leg.to))) add('home-airport-transfer-out-of-scope', path);
        });
      }
      day.stops.forEach((stop, i) => { if (optional(stop)) add('optional-branch-continuation-review', base + '.stops[' + i + ']'); });
      // Source hotel aliases and geographic endpoints require semantic review.
      reports.push({ trip: key, date: day.date, dayNumber: day.dayNumber, startKind, endKind,
        startEvidence: arrival ? [configPath + '.start', configPath + '.legs'] : starts.map(group => group.path),
        endEvidence: arrival ? [configPath + '.end'] : departureDay ? groups.map(group => group.path) : ends.map(group => group.path),
        meals, findings });
    });
  }
  return { scope: 'Read-only evidence and review queue; not route, geography, timetable, booking, meal-service or bilingual equivalence verification.',
    daysReviewed: reports.length, days: reports };
}

if (require.main === module) {
  const file = process.argv[2];
  assert.ok(file, 'Usage: node audit-itinerary-flow.cjs PRIVATE_IMPORTED_DATA.json');
  const report = auditItineraryFlow(JSON.parse(fs.readFileSync(file, 'utf8')));
  // Paths and status only: never print booking records, notes, URLs or passenger values.
  console.log(JSON.stringify(report, null, 2));
}
module.exports = { auditItineraryFlow };
