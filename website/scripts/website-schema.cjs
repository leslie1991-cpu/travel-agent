const assert = require('node:assert/strict');

const shapes = {
  overview: 'title places image illustratedHeader countryTitle artwork mapProvider compactArtwork',
  'overview.artwork': 'subject place season source',
  'stays.*': 'nameZh address amenities displayName lodgingZh bookingHotel',
  'stays.*.amenities': 'breakfast dryer gym laundry elevator',
  weatherHistory: 'source referenceSeasons hoursByDate',
  estimatedSteps: 'unit method stepsPerAddedAttraction byDate perStopByDate baselineStopCountByDate defaultPerStop roundTo parallelDates aggregationRules',
  'estimatedSteps.aggregationRules': 'parallel splitDisplayStops newStopFallback roundTo',
  'estimatedSteps.perStopByDate.*[]': 'parallelGroup sourceId sourceOrder steps',
  finances: 'currency byCategory',
  bookings: 'hotel flights',
  bookingChecklist: 'asOf windowDatesAreEstimates releaseRulesChecked items',
  'bookingChecklist.items[]': 'id category name date status bookingOpens notes bookingUrl releaseRule releaseTimeZone releaseTime releaseTimeSingapore releaseRuleVerified releaseSource releaseTimeLookup',
  'bookings.hotel': 'address addressZh breakfast breakfastZh cancellation cancellationZh checkIn checkInZh checkOut checkOutZh dates name nameZh phone phoneHref voucher',
  'bookings.flights[]': 'date departureTerminal label number route routeZh time travellers scope',
  'bookings.flights[].travellers[]': 'baggage bookingCode cabin en id seat status ticket zh',
  arrival: 'agentRecommendation direction end fallback image illustration illustratedHeader artwork legs map note overviewTitle start title',
  route: 'actions agentRecommendation dinner illustration illustratedHeader artwork locations map overviewTitle stops title',
  'route.dinner': 'city directionLabel from groups intro',
  'route.dinner.groups[][][]': 'dish image name queue rating source',
  'route.stops[]': 'choices estimatedSteps estimatedStepsMethod guide images leg note parallelGroup sourceOrder sourceId sourcePart suggestions time title type',
  'route.stops[].leg': 'from icons mode preview steps title to',
  'route.stops[].suggestions': 'choices title',
  'route.stops[].guide': 'about aboutExtended alternative bookingInfo closureWarnings facts gallery highlights label photoSpots restaurants shops source sources tips verification visitorInfo',
  'route.stops[].guide.alternative': 'name reason referenceAdmissionCNY source',
  'route.stops[].guide.shops[]': 'name description source',
  'route.stops[].guide.restaurants[]': 'name address hours priceNote website source maps phone notes',
  'route.stops[].guide.sources[]': 'url label',
  'route.stops[].guide.bookingInfo': 'bookingChannel bookingCheckDate bookingWindowDays checked currency notes referenceAdultReturnFare referenceTotal status travellers',
  'route.stops[].guide.gallery[]': 'image label source',
  'route.stops[].guide.highlights[]': 'image imageSearch imageStatus label source',
  'route.stops[].guide.visitorInfo': 'checked notes referenceAdultAdmissionCNY source status'
};

for (const section of ['arrival', 'route']) {
  shapes[section + '.map'] = 'fit label loading markers walk walkSummary';
  shapes[section + '.map.walkSummary'] = 'km minutes';
  shapes[section + '.agentRecommendation'] = 'ahead behind next sources timingType';
  shapes[section + '.artwork'] = shapes['overview.artwork'];
}

const dictionaries = new Set(['points', 'weather', 'stays', 'finances.byCategory',
  'estimatedSteps.byDate', 'estimatedSteps.perStopByDate', 'estimatedSteps.baselineStopCountByDate',
  'weatherHistory.hoursByDate']);
const names = new Set(['overview', 'points', 'weather', 'weatherHistory', 'estimatedSteps', 'stays', 'bookings', 'bookingChecklist', 'finances', 'arrival', 'route']);
const present = value => typeof value === 'string' && Boolean(value.trim());
const simpleDate = /^\d{4}-\d{2}-\d{2}$/;

function keys(value, schemaPath, sheetPath) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => keys(item, schemaPath + '[]', sheetPath + '[' + index + ']'));
    return;
  }
  if (!value || typeof value !== 'object') return;
  const allowed = shapes[schemaPath]?.split(' ');
  assert.ok(allowed || dictionaries.has(schemaPath), 'Unsupported configuration object at ' + sheetPath);
  for (const [key, item] of Object.entries(value)) {
    if (allowed && !allowed.includes(key)) {
      throw new Error('Unsupported Website Data field: ' + sheetPath + '.' + key);
    }
    keys(item, schemaPath + '.' + (allowed ? key : '*'), sheetPath + '.' + key);
  }
}

function pair(value, label) {
  assert.ok(Array.isArray(value) && value.length === 2 && value.every(present), 'Add English and Chinese text: ' + label);
}

function url(value, label) {
  let protocol;
  try {
    protocol = new URL(value).protocol;
  } catch {}
  assert.ok(present(value) && protocol === 'https:', 'Expected HTTPS link: ' + label);
}

function date(value, label) {
  assert.ok(present(value) && simpleDate.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value, 'Expected valid YYYY-MM-DD date: ' + label);
}

function artwork(value, label) {
  if (!value) return;
  for (const field of ['subject', 'place', 'season']) pair(value[field], label + '.' + field);
  url(value.source, label + '.source');
}

function recommendation(value, label) {
  if (!value) return;
  for (const field of ['ahead', 'behind', 'next']) pair(value[field], label + '.' + field);
  value.sources?.forEach((source, index) => url(source, label + '.sources[' + index + ']'));
}

function bookingChecklist(value, label, allowedDates) {
  date(value.asOf, label + '.asOf');
  if (value.releaseRulesChecked) date(value.releaseRulesChecked, label + '.releaseRulesChecked');
  assert.equal(typeof value.windowDatesAreEstimates, 'boolean', label + '.windowDatesAreEstimates must be a boolean');
  assert.ok(Array.isArray(value.items), label + '.items must be an array');
  const seen = new Set();
  for (const item of value.items) {
    const location = label + '/' + item.id;
    assert.match(item.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid checklist ID: ' + location);
    assert.ok(!seen.has(item.id), 'Duplicate checklist ID: ' + location);
    seen.add(item.id);
    pair(item.name, location + '.name');
    pair(item.notes, location + '.notes');
    assert.ok(['confirmed', 'confirmed_paid', 'partial', 'pending', 'optional', 'waiting_window'].includes(item.status),
      'Invalid checklist status: ' + location);
    assert.ok(present(item.category), 'Missing checklist category: ' + location);
    if (item.date !== null) assert.ok(allowedDates.has(item.date), 'Checklist date outside trip and related flights: ' + location);
    if (item.bookingOpens !== null) {
      date(item.bookingOpens, location + '.bookingOpens');
      assert.ok(!item.date || item.bookingOpens <= item.date, 'Booking opens after activity: ' + location);
    }
    for (const field of ['bookingUrl', 'releaseSource', 'releaseTimeLookup']) {
      if (item[field]) url(item[field], location + '.' + field);
    }
    for (const field of ['releaseTime', 'releaseTimeSingapore']) {
      if (item[field] != null) assert.match(item[field], /^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM in ' + location + '.' + field);
    }
    if (item.releaseTimeZone) new Intl.DateTimeFormat('en', { timeZone: item.releaseTimeZone });
    if (item.releaseRuleVerified !== undefined) assert.equal(typeof item.releaseRuleVerified, 'boolean', location + '.releaseRuleVerified must be a boolean');
    if (item.releaseRuleVerified || item.releaseRule) url(item.releaseSource, location + '.releaseSource');
  }
}

function guide(value, label, checkImage, warnings) {
  for (const field of ['about', 'aboutExtended', 'label']) {
    if (value[field] !== undefined) pair(value[field], label + '.' + field);
  }
  if (value.tips !== undefined) {
    if (Array.isArray(value.tips[0])) value.tips.forEach((tip, index) => pair(tip, label + '.tips[' + index + ']'));
    else pair(value.tips, label + '.tips');
  }
  for (const field of ['facts', 'photoSpots', 'closureWarnings']) {
    value[field]?.forEach((item, index) => pair(item, label + '.' + field + '[' + index + ']'));
  }
  if (value.source) url(value.source, label + '.source');
  value.sources?.forEach((source, index) => {
    const location = label + '.sources[' + index + ']';
    url(typeof source === 'string' ? source : source.url, location);
    if (typeof source === 'object' && source.label) pair(source.label, location + '.label');
  });
  value.shops?.forEach((shop, index) => {
    const location = label + '.shops[' + index + ']';
    pair(shop.name, location + '.name');
    pair(shop.description, location + '.description');
    if (shop.source) url(shop.source, location + '.source');
  });
  value.restaurants?.forEach((restaurant, index) => {
    const location = label + '.restaurants[' + index + ']';
    pair(restaurant.name, location + '.name');
    if (restaurant.notes) pair(restaurant.notes, location + '.notes');
    for (const field of ['website', 'source', 'maps']) {
      if (restaurant[field]) url(restaurant[field], location + '.' + field);
    }
  });
  if (value.alternative) {
    pair(value.alternative.name, label + '.alternative.name');
    pair(value.alternative.reason, label + '.alternative.reason');
    if (value.alternative.source) url(value.alternative.source, label + '.alternative.source');
  }
  value.highlights?.forEach((highlight, index) => {
    const location = label + '.highlights[' + index + ']';
    pair(highlight.label, location + '.label');
    if (highlight.image) checkImage(highlight.image);
    else if (highlight.imageSearch) warnings.add('Photo references remain pending for some highlights.');
    if (highlight.source) url(highlight.source, location + '.source');
  });
  value.gallery?.forEach((photo, index) => {
    const location = label + '.gallery[' + index + ']';
    assert.ok(present(photo.image), 'Provide an image key for ' + location);
    checkImage(photo.image);
    pair(photo.label, location + '.label');
    if (photo.source) url(photo.source, location + '.source');
  });
  for (const field of ['visitorInfo', 'bookingInfo']) {
    const info = value[field];
    if (!info) continue;
    if (info.notes) pair(info.notes, label + '.' + field + '.notes');
    if (info.source) url(info.source, label + '.' + field + '.source');
    for (const key of ['checked', 'bookingCheckDate']) {
      if (info[key]) date(info[key], label + '.' + field + '.' + key);
    }
  }
}

function sectionKeys(sections, trip) {
  for (const [name, value] of Object.entries(sections)) {
    assert.ok(names.has(name), 'Unsupported Website Data configuration: ' + trip + '/' + name);
    if (name === 'arrival' || name === 'route') {
      Object.entries(value).forEach(([day, config]) => keys(config, name, trip + '/' + name + ' ' + day));
    } else {
      keys(value, name, trip + '/' + name);
    }
  }
}

module.exports = { artwork, bookingChecklist, date, guide, pair, present, recommendation, sectionKeys, shapes, url };
