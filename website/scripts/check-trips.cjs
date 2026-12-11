const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');
const schema = require('./website-schema.cjs');

const output = path.resolve(__dirname, '../dist');
const data = JSON.parse(fs.readFileSync(path.join(output, 'trips.json'), 'utf8'));
const slugs = data.registry.map(entry => entry.key);
assert.equal(new Set(slugs).size, slugs.length, 'Trip registry slugs must be unique');
assert.deepEqual(Object.keys(data.trips), slugs, 'Registry and rendered trips differ');

const release = process.argv.includes('--release');
if (release) {
  assert.equal(data.sourceVerified, true, 'Release requires matching independent Google Sheets reads');
  assert.match(data.sourceDigest, /^[a-f0-9]{64}$/, 'Missing Google Sheets source digest');
  const elapsed = Date.now() - Date.parse(data.sourceVerifiedAt);
  assert.ok(elapsed >= -60_000 && elapsed <= 15 * 60_000, 'Google Sheets source verification has expired');
}
const warnings = new Set();
require('./attraction-photos.cjs').auditAttractionPhotos(data, output);
let renderer;
const template = fs.readFileSync(path.resolve(__dirname, '../src/index.html'), 'utf8');
const styles = template.match(/<style>([\s\S]*?)<\/style>/)[1];
const design = require('./check-design.cjs').auditSource(template);
assert.equal(design.failures.length, 0, 'Source design contracts failed: ' + design.failures.map(item => item.id + ': ' + item.message).join('; '));
assert.equal([...styles.matchAll(/--font-family\s*:/g)].length, 1, 'Define the shared font stack once');
for (const [, stack] of (styles.replace(/--font-family\s*:[^;}]+/, '').matchAll(/\bfont-family\s*:\s*([^;}]+)/g))) {
  assert.equal(stack.trim(), 'var(--font-family)', 'Use the shared font stack');
}
for (const [, font] of styles.matchAll(/\bfont\s*:\s*([^;}]+)/g)) {
  assert.equal(font.trim(), 'inherit', 'Set font size, weight and line height separately');
}
assert.doesNotMatch(template, /class=["']photo-credit\b/, 'Keep image attribution on the About page');
// Address fields are rendered through the shared, accessible copy control.
for (const renderAddress of [
  'addresses.map(copyableAddress)',
  'address?copyableAddress(address[1])',
  'transferDetail(text(detail))'
]) {
  assert.ok(template.includes(renderAddress), 'Address renderer must use the shared copy button: ' + renderAddress);
}
assert.match(template, /class="copy-address" aria-label=/, 'Address copy button needs an accessible label');
assert.match(template, /clipboard\.writeText\(address\.textContent\)/, 'Copy the displayed address');
assert.doesNotMatch(template.replace('esc(address)', ''), /esc\((?:hotel\.address(?:Zh)?|address(?:\[[01]\])?)\)/, 'Render addresses through copyableAddress');
const amenityKeys = ['breakfast', 'dryer', 'gym', 'laundry'];
const sharedText = [template, ...fs.readdirSync(path.resolve(__dirname, '../src'), { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name !== 'index.html' && /\.(?:js|mjs|cjs|html|css)$/.test(entry.name))
  .map(entry => fs.readFileSync(path.resolve(__dirname, '../src', entry.name), 'utf8'))].join('\n');
function checkSourceLiteral(value, context, minimum = 1, alternatives = [value]) {
  if (!schema.present(value) || value.length < minimum) return;
  assert.ok(!alternatives.some(literal => sharedText.includes(literal)), 'Keep trip content in Google Sheets: ' + context);
}
for (const entry of [...data.registry, ...(data.pastTrips ?? [])]) {
  checkSourceLiteral(entry.code, 'trip code ' + entry.code);
  checkSourceLiteral(entry.filename, 'archive filename');
}
assert.doesNotMatch(sharedText, /\b20\d{2}-\d{2}-\d{2}\b/, 'Keep concrete itinerary dates in Google Sheets');
const normalize = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
function unique(seen, value, label) {
  const id = normalize(value);
  assert.ok(!seen.has(id), 'Duplicate ' + label);
  seen.add(id);
}
for (const [, attributes, body] of template.matchAll(/<summary([^>]*)>([\s\S]*?)<\/summary>/g)) {
  if (/lineIcon\(|\+headline\+/.test(body)) {
    assert.match(attributes, /\bcompact-row\b/, 'Icon-bearing disclosure must use the compact row layout');
  }
}
assert.match(template, /class="action external-route compact-row"/, 'Map actions must use the compact row layout');
for (const { key, href, flag } of data.registry) {
  const { days, sections, images, schedules } = data.trips[key];
  // Empty, unplanned trips have no attraction-photo slots. Any retained source
  // or overlay stop keeps the explicit policy gate, including skipped/deferred
  // records and source attractions whose route overlay is absent.
  const hasRetainedStops=days.some(day=>day.stops?.length)||['route','arrival'].some(section=>Object.values(sections[section]??{}).some(view=>view.stops?.length));
  if (release&&hasRetainedStops) assert.equal(sections.overview?.attractionPhotos, 'required', 'Release requires the attraction photo policy: ' + key + '/overview.attractionPhotos');
  schema.sectionKeys(sections, key);
  schema.timelineTiming(data.trips[key], key);
  schema.bilingualTitles(data.trips[key], key);
  schema.dailyTopics(data.trips[key], key);
  schema.participantImages(data.trips[key], key, { release });
  schema.attractionPhotos(data.trips[key], key);
  schema.bookingRecords(data.trips[key], key, { release });
  const overview = sections.overview;
  if (overview?.mapProvider !== undefined) {
    assert.ok(['google', 'amap'].includes(overview.mapProvider), 'Unexpected map provider: ' + key);
  }
  if (overview?.compactArtwork !== undefined) {
    assert.equal(typeof overview.compactArtwork, 'boolean', 'Use a boolean for compactArtwork: ' + key);
  }
  for (const field of ['title', 'places']) {
    if (overview?.[field] !== undefined) schema.pair(overview[field], key + '/overview.' + field);
  }
  if (overview?.illustratedHeader !== undefined) {
    assert.equal(typeof sections.overview.illustratedHeader, 'boolean', 'Use a boolean for the illustrated header: ' + key);
    if (overview.illustratedHeader) {
      assert.ok(overview.image && overview.artwork, 'Add an image and trip/season reference for the illustrated header: ' + key);
    }
  }
  if (overview?.artwork) {
    schema.artwork(overview.artwork, key + '/overview.artwork');
    const candidates = [...days.flatMap(day => [day.title, day.titleZh]), ...(overview.places ?? [])].filter(schema.present);
    assert.ok(candidates.some(place => normalize(place).includes(normalize(overview.artwork.place[0]))),
      'Illustration place must appear on the itinerary or overview: ' + key);
  }
  if (sections.overview?.countryTitle !== undefined) {
    assert.equal(typeof sections.overview.countryTitle, 'boolean', 'Use a boolean for the country title: ' + key);
    if (sections.overview.countryTitle) assert.ok(flag, 'Add the country flag to the Trip Registry: ' + key);
  }
  if (sections.finances) {
    const { currency, byCategory } = sections.finances;
    assert.match(currency, /^[A-Z]{3}$/, 'Use a three-letter currency code: ' + key);
    assert.ok(byCategory && typeof byCategory === 'object' && !Array.isArray(byCategory),
      'Expected finance amounts by category: ' + key);
    assert.ok(Object.entries(byCategory).every(([label, amount]) => label.trim() && Number.isSafeInteger(amount)),
      'Use integer minor units for all finance amounts: ' + key);
    assert.ok(Number.isSafeInteger(Object.values(byCategory).reduce((sum, amount) => sum + Math.abs(amount), 0)),
      'Finance amounts exceed the supported range: ' + key);
  }
  const stays = sections.stays ?? {};
  const stayNames = new Set(days.filter(day => day.lodging).map(day => day.lodging.split(/ — | · /, 1)[0]));
  // stayFor/bookingStayPeriods use day lodging; hotelCard can additionally
  // render the first bookingHotel-linked record when a standalone hotel exists.
  const linkedStay = sections.bookings?.hotel && Object.entries(stays).find(([, stay]) => stay?.bookingHotel);
  if (linkedStay) stayNames.add(linkedStay[0]);
  for (const name of new Set([...stayNames, ...Object.keys(stays)])) {
    assert.ok(!template.includes(name), 'Keep hotel names in Website Data: ' + name);
    const stay = stays[name];
    assert.ok(stay && typeof stay === 'object' && !Array.isArray(stay), 'Expected stay metadata: ' + name);
    // Retained unresolved stays are preserved even when no active day uses them.
    if (stayNames.has(name)) assert.ok(stay.amenities, 'Add hotel amenities in Website Data: ' + name);
    if (stay.amenities !== undefined) {
      assert.ok(stay.amenities && typeof stay.amenities === 'object' && !Array.isArray(stay.amenities),
        'Expected hotel amenities object: ' + name);
      if (!amenityKeys.every(amenity => Object.hasOwn(stay.amenities, amenity))) {
        warnings.add('Some stay amenities are unconfirmed.');
      }
      assert.ok(Object.values(stay.amenities).every(value => value === null || typeof value === 'boolean'),
        'Use true, false or null for hotel amenities: ' + name);
    }
    for (const field of ['nameZh', 'lodgingZh']) if (stay[field] !== undefined) {
      assert.equal(typeof stay[field], 'string', 'Expected stay text: ' + name + '.' + field);
    }
    if (stay.address !== undefined) assert.ok(Array.isArray(stay.address) && stay.address.every(schema.present),
      'Expected stay address text array: ' + name);
    if (stay.bookingHotel !== undefined) assert.equal(typeof stay.bookingHotel, 'boolean', 'Expected stay bookingHotel boolean: ' + name);
    if (stay.displayName !== undefined) schema.pair(stay.displayName, key + '/stays/' + name + '.displayName');
    const labels = stay.displayName ?? [name, stay.nameZh].filter(Boolean);
    for (const label of labels) {
      if (Array.from(label).length <= 32) continue;
      if (stayNames.has(name)) assert.fail('Give this stay a shorter display name: ' + name);
      warnings.add('Some retained unused stay display names exceed 32 characters.');
    }
  }
  const dates = new Set(days.map(day => day.date));
  schema.planning(sections.planning, key + '/planning');
  if (sections.itineraryRules?.dayZero) {
    const declaration = sections.itineraryRules.dayZero;
    schema.date(declaration.date, key + '/itineraryRules.dayZero.date');
    assert.equal(declaration.date, days[0].date, 'Day 0 declaration must match first date: ' + key);
    assert.equal(declaration.longHaulRedEye, true, 'Day 0 requires an explicitly declared long-haul red-eye: ' + key);
    schema.pair(declaration.reason, key + '/itineraryRules.dayZero.reason');
    schema.url(declaration.source, key + '/itineraryRules.dayZero.source');
  }
  for (const [date, count] of Object.entries(sections.estimatedSteps?.byDate ?? {})) {
    assert.ok(dates.has(date), 'Step estimate date is outside the trip: ' + date);
    assert.ok(Number.isSafeInteger(count) && count >= 0, 'Expected a nonnegative whole step count: ' + date);
  }
  for (const [date, hours] of Object.entries(sections.weatherHistory?.hoursByDate ?? {})) {
    assert.ok(dates.has(date), 'Historical weather date is outside the trip: ' + date);
    assert.ok(Array.isArray(hours) && hours.length === 24 && hours.every(Number.isFinite), 'Historical weather must provide 24 hourly readings: ' + date);
  }
  assert.ok(days.length && dates.size === days.length, key + ' has missing or repeated dates');
  for (const day of days) {
    assert.ok(day.date && day.label && day.title && Array.isArray(day.stops), key + ' has an incomplete day');
    assert.ok(!day.stops.length || day.summary, key + ' has an incomplete day');
    schema.pair([day.title, day.titleZh], key + '/' + day.date + ' day title');
    if (day.stops.length || day.summary || day.summaryZh) schema.pair([day.summary, day.summaryZh], key + '/' + day.date + ' overview');
    if (day.recommendation) schema.pair(day.recommendation, key + '/' + day.date + ' recommendation');
    const stopNames = new Set();
    for (const stop of day.stops) {
      unique(stopNames, stop.title, 'attraction or stop on ' + day.date + ': ' + stop.title);
      for (const field of ['title', 'time', 'type']) {
        schema.pair([stop[field], stop[field + 'Zh']], key + '/' + day.date + ' stop ' + field);
      }
      for (const field of ['note', 'noteZh']) assert.ok(stop[field] === undefined || typeof stop[field] === 'string', 'Invalid stop ' + field);
      if (stop.note || stop.noteZh) schema.pair([stop.note, stop.noteZh], key + '/' + day.date + ' stop note');
      checkSourceLiteral(stop.title, 'stop title for ' + day.date, 18);
      if (stop.note) checkSourceLiteral(stop.note, 'stop details for ' + day.date, 24);
    }
    checkSourceLiteral(day.summary, 'overview for ' + day.date, 24);
    if (schedules[day.date]) {
      assert.equal(schedules[day.date].length, (sections.route[day.date]?.stops ?? day.stops).length, 'Stop schedule mismatch on ' + day.date);
    }
  }

  function checkImage(key) {
    if (!key) return;
    assert.ok(Object.hasOwn(images, key), 'Unknown image key ' + key);
    const { path: imagePath, alt } = images[key];
    if (imagePath.startsWith('https://')) {
      schema.url(imagePath, 'external image ' + key);
      warnings.add('External image URLs require live availability and licensing checks.');
    } else {
      assert.ok(fs.statSync(path.join(output, imagePath), { throwIfNoEntry: false })?.isFile(), 'Missing stored image ' + imagePath);
    }
    assert.ok(alt[0] && alt[1], 'Missing bilingual alt text for ' + key);
  }
  function checkPoint(id) {
    assert.ok(Object.hasOwn(sections.points ?? {}, id), 'Unknown map point ' + id);
    const [latitude, longitude, name] = sections.points[id];
    assert.ok(Number.isFinite(latitude) && Math.abs(latitude) <= 90, 'Invalid latitude for ' + id);
    assert.ok(Number.isFinite(longitude) && Math.abs(longitude) <= 180 && name, 'Invalid map point ' + id);
    schema.pair(sections.points[id].slice(2, 4), key + '/points.' + id);
  }
  function checkDirections([, from, to, , via = []]) {
    [from, to, ...via].forEach(checkPoint);
  }

  function checkMap(map, date) {
    if (!map) return;
    if (map.walkSummary) {
      assert.ok(map.walk?.length && Number.isFinite(map.walkSummary.km) && map.walkSummary.km > 0 &&
        Number.isSafeInteger(map.walkSummary.minutes) && map.walkSummary.minutes > 0, 'Invalid walking route summary on ' + date);
    }
    assert.ok(map.fit.length && map.markers.length, 'Missing map points on ' + date);
    [...map.fit, ...map.markers.map(([id]) => id), ...(map.walk ?? [])].forEach(checkPoint);
  }

  function checkDayArtwork(config, date, section) {
    const location = key + '/' + section + ' ' + date;
    checkImage(config.illustration);
    schema.artwork(config.artwork, location + '.artwork');
    if (config.illustratedHeader !== undefined) {
      assert.equal(typeof config.illustratedHeader, 'boolean', 'Expected illustratedHeader boolean: ' + location);
      if (config.illustratedHeader) {
        assert.ok(config.illustration && config.artwork, 'Add an illustration and trip/season reference: ' + location);
      }
    }
  }

  checkImage(sections.overview?.image);
  for (const person of sections.overview?.participants ?? []) checkImage(person.image);
  for (const [date, arrival] of Object.entries(sections.arrival)) {
    assert.ok(dates.has(date) && arrival.title && arrival.start && arrival.end && arrival.legs.length, 'Incomplete arrival on ' + date);
    if (arrival.direction) checkDirections(arrival.direction);
    checkImage(arrival.image);
    checkDayArtwork(arrival, date, 'arrival');
    checkMap(arrival.map, date);
    schema.journey(arrival.journey, key + '/arrival ' + date + '.journey', 0, sections.overview?.mapProvider);
    schema.recommendation(arrival.agentRecommendation, key + '/arrival ' + date + '.agentRecommendation');
  }
  for (const [date, route] of Object.entries(sections.route)) {
    const sourceDay = days.find(day => day.date === date);
    assert.ok(dates.has(date) && Array.isArray(route.stops) && (route.stops.length > 0 || sourceDay.stops.length === 0), 'Incomplete route on ' + date);
    route.actions?.forEach(checkDirections);
    checkMap(route.map, date);
    checkDayArtwork(route, date, 'route');
    schema.journey(route.journey, key + '/route ' + date + '.journey', sourceDay.stops.length, sections.overview?.mapProvider, {scheduleAdjusted:route.scheduleAdjusted});
    schema.walkingPlan(route.walkingPlan, route.stops, key + '/route ' + date + '.walkingPlan', sourceDay.stops.length);
    const alternativeIds = new Set();
    const alternativeNames = new Set();
    route.pendingAlternatives?.forEach((item, index) => {
      const label = key + '/route ' + date + '.pendingAlternatives[' + index + ']';
      schema.pair(item.name, label + '.name');
      schema.pair(item.notes, label + '.notes');
      if (item.id) unique(alternativeIds, item.id, 'pending alternative ID: ' + label);
      unique(alternativeNames, item.name[0], 'pending alternative name: ' + label);
      assert.ok(schema.present(item.status), 'Missing alternative decision status: ' + label);
      if (item.proposedDate) schema.date(item.proposedDate, label + '.proposedDate');
      item.sources?.forEach(source => schema.url(source, label + '.sources'));
    });
    route.locations?.forEach(([, id]) => checkPoint(id));
    schema.recommendation(route.agentRecommendation, key + '/route ' + date + '.agentRecommendation');
    const routeReferences = new Set();
    const routeStopNames = new Set();
    for (const stop of route.stops) {
      const base = days.find(day => day.date === date);
      const source = stop.sourceId ? base.stops.find(item => item.id === stop.sourceId) : base.stops[stop.sourceOrder - 1];
      assert.ok(stop.sourceId || stop.sourceOrder !== undefined
        ? Boolean(source) : stop.title && stop.time && stop.note, 'Incomplete route stop on ' + date);
      for (const field of ['title', 'time', 'note']) {
        if (stop[field] !== undefined) schema.pair(stop[field], key + '/route ' + date + ' stop ' + field);
      }
      stop.images?.forEach(checkImage);
      if (stop.sourceId || stop.sourceOrder) {
        const reference = String(stop.sourceId ?? stop.sourceOrder) + ':' + (stop.sourcePart ?? '');
        unique(routeReferences, reference, 'route stop reference on ' + date + ': ' + reference);
      }
      const title = Array.isArray(stop.title) ? stop.title[0] : stop.title;
      if (title) unique(routeStopNames, title, 'route attraction on ' + date + ': ' + title);
      if (stop.guide) schema.guide(stop.guide, key + '/route ' + date + '/' + (title ?? stop.sourceOrder), checkImage, warnings);
      if (stop.optional !== undefined) assert.equal(typeof stop.optional, 'boolean', 'Use a boolean for optional stop: ' + date);
      schema.walking(stop.walking, key + '/route ' + date + '.stops.walking');
      if (stop.walkingEstimate) {
        for (const field of ['distanceKm', 'movingMinutes']) {
          assert.ok(Number.isFinite(stop.walkingEstimate[field]) && stop.walkingEstimate[field] >= 0,
            'Invalid walking estimate: ' + key + '/route ' + date + '.stops.walkingEstimate.' + field);
        }
        assert.ok(schema.present(stop.walkingEstimate.method), 'Label the walking estimate method: ' + date);
      }
      if (stop.leg) [stop.leg.from, stop.leg.to].forEach(checkPoint);
    }
    for(const meal of ['lunch','dinner'])if (route[meal]) {
      checkPoint(route[meal].from);
      route[meal].groups.forEach(([, places]) => places.forEach(place => checkImage(place.image)));
    }
  }

  const { hotel, flights = [] } = sections.bookings ?? {};
  const hotelDates = new Set();
  hotel?.dates?.forEach(date => {
    assert.ok(dates.has(date), 'Hotel date is outside the trip: ' + date);
    unique(hotelDates, date, 'hotel booking date: ' + date);
  });
  if (hotel?.voucher) schema.url(hotel.voucher, key + '/bookings.hotel.voucher');
  sections.bookings?.documents?.forEach((document, index) => {
    const label = key + '/bookings.documents[' + index + ']';
    schema.pair(document.name, label + '.name');
    if (document.url) schema.url(document.url, label + '.url');
    assert.ok(!document.status || ['available', 'missing'].includes(document.status), 'Invalid document status: ' + label);
    assert.ok(document.url || document.status === 'missing', 'Provide a document link or mark it missing: ' + label);
  });
  const flightKeys = new Set();
  for (const flight of flights) {
    schema.date(flight.date, key + '/bookings flight ' + flight.number);
    unique(flightKeys, flight.date + ' ' + flight.number, 'flight booking: ' + flight.number + ' on ' + flight.date);
    const matchesTrip = !flight.scope && dates.has(flight.date);
    const preTrip = flight.scope === 'pre-trip' && flight.date < days[0].date;
    const postTrip = flight.scope === 'post-trip' && flight.date > days.at(-1).date;
    assert.ok(matchesTrip || preTrip || postTrip, 'Flight date/scope does not match the trip: ' + flight.number);
    schema.pair([flight.route, flight.routeZh], key + '/bookings flight route ' + flight.number);
    checkSourceLiteral(flight.number, 'flight number ' + flight.number);
    schema.flightRoute(flight.route,key+'/bookings flight route '+flight.number);
    schema.flightRoute(flight.routeZh,key+'/bookings Chinese flight route '+flight.number);
    if (flight.departureTerminal !== undefined) schema.flightTerminal(flight.departureTerminal,flight.number);
    const ids = new Set();
    assert.ok(flight.travellers === undefined || Array.isArray(flight.travellers), 'Flight travellers must be an array: ' + flight.number);
    for (const traveller of flight.travellers ?? []) {
      const { id, en, zh, ticket, bookingCode } = traveller;
      if (bookingCode) {
        assert.match(bookingCode.trim(), /^[A-Z0-9]{6}$/i, 'Invalid booking reference: ' + flight.number);
        checkSourceLiteral(bookingCode.trim(), 'booking reference for ' + flight.number);
      }
      assert.ok(id && en && zh && !ids.has(id), 'Invalid traveller on ' + flight.number);
      ids.add(id);
      if (ticket) {
        const url = new URL(ticket);
        assert.equal(url.origin, 'https://drive.google.com', 'Unexpected ticket host on ' + flight.number);
      }
    }
  }

  if (sections.bookingChecklist) {
    schema.bookingChecklist(sections.bookingChecklist, key + '/bookingChecklist', new Set([...dates, ...flights.map(flight => flight.date)]));
  }

  const html = fs.readFileSync(path.join(output, href, 'index.html'), 'utf8');
  assert.ok(html.includes('data-trip="' + key + '"'), 'Incorrect route default for ' + key);
  const embedded = html.match(/<script id="trip-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.deepEqual(JSON.parse(embedded[1]), data, 'Embedded itinerary is out of sync for ' + key);
  assert.equal((html.match(/<section id="itinerary-fallback">([\s\S]*?)<\/section>/)[1].match(/<details>/g) ?? []).length, days.length);
  const pageScript = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
  if (renderer) assert.equal(pageScript, renderer, 'Page has its own renderer: ' + key);
  else new Script(pageScript);
  renderer = pageScript;
}
const flowReview = require('./audit-itinerary-flow.cjs').auditItineraryFlow(data);
if (release) {
  const attractionReview = require('./audit-attraction-widgets.cjs').auditAttractionWidgets(data, template);
  assert.equal(attractionReview.summary.incomplete, 0,
    'Release requires attraction photo layouts A/B; incomplete cards: ' + attractionReview.summary.incomplete);
  assert.equal(attractionReview.summary.unrenderedSourceAttractions, 0,
    'Release requires every source attraction in the rendered route; omitted cards: ' + attractionReview.summary.unrenderedSourceAttractions);
  console.log('Attraction release review: ' + attractionReview.summary.total + ' cards passed rendered A/B photo coverage and source inclusion.');
}
const bilingual = require('./audit-bilingual.cjs').auditBilingual(data, template);
assert.equal(bilingual.findings.length, 0, 'Bilingual structural mismatch: ' + JSON.stringify(bilingual.findings));
console.log('Bilingual source-render parity: ' + bilingual.checks + ' view/theme toggle round trips passed; browser layout and semantic review remain separate.');
console.log('Itinerary flow: ' + flowReview.daysReviewed + ' days screened; ' + flowReview.days.reduce((sum, day) => sum + day.findings.length, 0) + ' planning observations require semantic review, not a route-completeness pass.');
for (const warning of warnings) console.warn(warning);
console.log('Verified ' + slugs.length + ' trips, shared renderer, fallback pages, assets, map references and booking links.');
