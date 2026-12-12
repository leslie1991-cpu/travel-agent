const assert = require('node:assert/strict');
const { validateSourceField } = require('./source-metadata.cjs');

const shapes = {
  overview: 'title places image illustratedHeader countryTitle artwork mapProvider compactArtwork timelineTiming dailyTopics participants flightPortraits attractionPhotos quiz scheduleEditor dinnerVoting dataFeed routeMap backupOptions lunchVoting sharedExpenses readingBindings',
  'overview.sharedExpenses': 'currency endpoint',
  'overview.backupOptions[]': 'id placeId name city dates minutes setting note evidence source',
  'overview.routeMap': 'points links',
  'overview.routeMap.points[]': 'id name latitude longitude status kind nights dates',
  'overview.routeMap.links[]': 'from to date mode verified',
  'overview.dinnerVoting': 'endpoint',
  'overview.lunchVoting': 'endpoint',
  'overview.dataFeed': 'endpoint',
  'overview.scheduleEditor': 'endpoint evidenceMode supportedDates',
  'overview.readingBindings[]': 'section path sourceId sourcePart relativePath',
  'overview.quiz': 'id title questions versionIds themes archivedThemes sync resultsEpoch',
  'overview.quiz.sync': 'endpoint',
  'overview.quiz.themes[]': 'id title icon questionIds',
  'overview.quiz.archivedThemes[]': 'id title icon questionIds',
  'overview.quiz.questions[]': 'id prompt options answer explanation source',
  'overview.quiz.questions[].source': 'section path label',
  'quiz.*': 'id title questions',
  'quiz.*.questions[]': 'id prompt options answer explanation source',
  'quiz.*.questions[].source': 'section path label',
  'overview.participants[]': 'id name image',
  'overview.artwork': 'subject place season source',
  'stays.*': 'nameZh address amenities displayName lodgingZh bookingHotel cost checkIn checkOut',
  'stays.*.cost': 'currency totalMinor travellers nights',
  'stays.*.amenities': 'breakfast dryer gym laundry elevator',
  weatherHistory: 'source referenceSeasons hoursByDate',
  estimatedSteps: 'unit method stepsPerAddedAttraction byDate perStopByDate baselineStopCountByDate defaultPerStop roundTo parallelDates aggregationRules',
  'estimatedSteps.aggregationRules': 'parallel splitDisplayStops newStopFallback roundTo',
  'estimatedSteps.perStopByDate.*[]': 'parallelGroup sourceId sourceOrder steps',
  finances: 'currency byCategory',
  bookings: 'hotel flights documents trains',
  'bookings.documents[]': 'name url status category',
  bookingChecklist: 'asOf windowDatesAreEstimates releaseRulesChecked items categoryOrder completionRules recordLinks',
  'bookingChecklist.completionRules': 'exclude separate confirmed',
  'bookingChecklist.items[]': 'id category name date status bookingOpens notes bookingUrl releaseRule releaseTimeZone releaseTime releaseTimeSingapore releaseRuleVerified releaseSource releaseTimeLookup bookingRequired passengerCount travellers deadline paymentStatus confirmationReference documents paymentDue restaurantOptions record',
  'bookingChecklist.items[].record': 'kind date number stay id',
  'bookingChecklist.items[].documents[]': 'name url status',
  'bookings.hotel': 'address addressZh breakfast breakfastZh cancellation cancellationZh checkIn checkInZh checkOut checkOutZh dates name nameZh phone phoneHref voucher',
  'bookings.flights[]': 'date departureTerminal label number route routeZh time travellers scope aircraftLayout checkInUrl',
  'bookings.flights[].aircraftLayout': 'seatGroups',
  'bookings.flights[].travellers[]': 'baggage bookingCode cabin en id seat status ticket zh portrait',
  arrival: 'cityGuide regionGuide topicGuides journey agentRecommendation direction end fallback image illustration illustratedHeader artwork legs map note overviewTitle start title',
  route: 'scheduleAdjusted cityGuide regionGuide topicGuides journey actions agentRecommendation dinner lunch illustration illustratedHeader artwork locations map overviewTitle stops title walkingPlan pendingAlternatives',
  'route.walkingPlan': 'method totalSteps coreSteps distanceKm coreDistanceKm movingMinutes optionalSourceOrders schedule restRule',
  'route.walkingPlan.schedule[]': 'time activity',
  'route.pendingAlternatives[]': 'id name status notes proposedDate sourceId sources',
  'route.lunch': 'meal city directionLabel from origin groups intro suggestedStart id timing',
  'route.lunch.timing': 'start minutes',
  'route.lunch.groups[][][]': 'id dish image name queue rating source',
  'route.dinner': 'city directionLabel from origin groups intro suggestedStart id timing',
  'route.dinner.timing': 'start minutes',
  'route.dinner.groups[][][]': 'id dish image name queue rating source',
  'route.stops[]': 'scheduleState choices estimatedSteps estimatedStepsMethod guide images photo photoRequired leg note parallelGroup sourceOrder sourceId sourcePart suggestions time title type optional walking walkingEstimate timing meal',
  'route.stops[].walkingEstimate': 'distanceKm movingMinutes method',
  'route.stops[].walking': 'steps distanceKm minutes measurement kind start end entrance exit terrain stairs uphill accessibility taxiAlternative transitAlternative rest maps source difficulty',
  'route.stops[].leg': 'from icons mode preview steps title to',
  'route.stops[].suggestions': 'choices title',
  'route.stops[].guide': 'about aboutExtended alternative bookingInfo closureWarnings facts gallery highlights label photoSpots restaurants shops source sources tips verification visitorInfo researchStatus',
  'route.stops[].guide.alternative': 'name reason referenceAdmissionCNY source',
  'route.stops[].guide.shops[]': 'name description source',
  'route.stops[].guide.restaurants[]': 'name address hours priceNote website source maps phone notes dinnerBudgetJPY budgetBasis tabelogUrl reservationPolicy checked tabelogRating tabelogReviewCount reservationUrl',
  'route.stops[].guide.sources[]': 'url label',
  'route.stops[].guide.bookingInfo': 'bookingChannel bookingCheckDate bookingWindowDays checked currency notes referenceAdultReturnFare referenceTotal status travellers',
  'route.stops[].guide.gallery[]': 'image label source kind',
  'route.stops[].guide.highlights[]': 'image imageSearch imageStatus label source description why imageAsset availability',
  'route.stops[].guide.highlights[].imageAsset': 'filePage fileName author license status caption',
  planning: 'items',
  'planning.items[]': 'id name status reason sourceId proposedDate sources',
  itineraryRules: 'dayZero',
  'itineraryRules.dayZero': 'date longHaulRedEye reason source',
  'route.stops[].guide.visitorInfo': 'checked notes referenceAdultAdmissionCNY source status referenceAdultAdmissionJPY referenceTotalJPY hours payment admission closureStart closureEnd affected'
};
Object.assign(shapes,require('./train-bookings.cjs').shapes);
shapes['bookingChecklist.items[].restaurantOptions[]'] = shapes['route.stops[].guide.restaurants[]'];

for (const section of ['arrival', 'route']) {
  shapes[section + '.cityGuide'] = 'id name shortName icon overview history culture significance knownFor facts sources optional';
  shapes[section + '.cityGuide.sources[]'] = 'url label';
  shapes[section + '.regionGuide'] = shapes[section + '.cityGuide'];
  shapes[section + '.regionGuide.sources[]'] = shapes[section + '.cityGuide.sources[]'];
  shapes[section + '.topicGuides[]'] = shapes[section + '.cityGuide'];
  shapes[section + '.topicGuides[].sources[]'] = shapes[section + '.cityGuide.sources[]'];
  shapes[section + '.journey[]'] = 'id placement sourceOrder title note legs sources suggestedStart suggestedArrival meals parallelGroup';
  shapes[section + '.journey[].meals[]'] = 'id kind title note placement timing';
  shapes[section + '.journey[].meals[].timing'] = 'start minutes';
  shapes[section + '.journey[].legs[]'] = 'from to mode duration map note';
  shapes[section + '.map'] = 'fit label loading markers walk walkSummary';
  shapes[section + '.map.walkSummary'] = 'km minutes';
  shapes[section + '.agentRecommendation'] = 'ahead behind next sources timingType';
  shapes[section + '.artwork'] = shapes['overview.artwork'];
}

shapes['route.stops[].scheduleState'] = 'originDate skipped unscheduled';
shapes['route.stops[].timing'] = 'start minutes';

const dictionaries = new Set(['points', 'weather', 'stays', 'quiz', 'finances.byCategory',
  'estimatedSteps.byDate', 'estimatedSteps.perStopByDate', 'estimatedSteps.baselineStopCountByDate',
  'weatherHistory.hoursByDate']);
const names = new Set(['overview', 'points', 'weather', 'weatherHistory', 'estimatedSteps', 'stays', 'bookings', 'bookingChecklist', 'finances', 'arrival', 'route', 'planning', 'itineraryRules', 'quiz']);
const present = value => typeof value === 'string' && Boolean(value.trim());
const simpleDate = /^\d{4}-\d{2}-\d{2}$/;
const supportedCurrencies = new Set(Intl.supportedValuesOf('currency'));

function keys(value, schemaPath, sheetPath, { source = false } = {}) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => keys(item, schemaPath + '[]', sheetPath + '[' + index + ']', { source }));
    return;
  }
  if (!value || typeof value !== 'object') return;
  const allowed = shapes[schemaPath]?.split(' ');
  assert.ok(allowed || dictionaries.has(schemaPath), 'Unsupported configuration object at ' + sheetPath);
  for (const [key, item] of Object.entries(value)) {
    if (source && validateSourceField(schemaPath, key, item, sheetPath + '.' + key, value)) continue;
    if (allowed && !allowed.includes(key)) {
      throw new Error('Unsupported Website Data field: ' + sheetPath + '.' + key);
    }
    keys(item, schemaPath + '.' + (allowed ? key : '*'), sheetPath + '.' + key, { source });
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

// Flight routes use the same prepared separators as the shared heading renderer.
function flightRoute(value,label){
 assert.ok(typeof value==='string','Expected flight route text: '+label);
 const endpoints=value.split(/\s*(?:→|->|飞往|飞)\s*/);
 assert.ok(endpoints.length===2&&endpoints.every(part=>part.trim()),'Expected exactly two flight endpoints: '+label);
}
function flightTerminal(value,label){
 assert.ok(typeof value==='string'&&value.length<=80&&value===value.trim()&&
  (/^[1-9]\d*[A-Z]?$/.test(value)||/^\p{L}[\p{L}\p{M}\p{N} .()（）&/-]*$/u.test(value)),
  'Invalid departure terminal: '+label);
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
  if (value === undefined) return;
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), label + ' must be an object');
  const supplied = ['ahead', 'behind', 'next'].filter(field => Object.hasOwn(value, field));
  let useful = 0;
  for (const field of supplied) {
    const text = value[field];
    const absent = Array.isArray(text) && text.length === 2 &&
      text.every(part => typeof part === 'string' && !part.trim());
    if (absent) continue;
    pair(text, label + '.' + field);
    useful++;
  }
  assert.ok(useful, label + ' must contain at least one useful recommendation');
  if (Object.hasOwn(value, 'sources')) {
    assert.ok(Array.isArray(value.sources), label + '.sources must be an array');
    value.sources.forEach((source, index) => url(source, label + '.sources[' + index + ']'));
  }
  keys(value, 'route.agentRecommendation', label);
}

function bookingChecklist(value, label, allowedDates) {
  date(value.asOf, label + '.asOf');
  if (value.releaseRulesChecked) date(value.releaseRulesChecked, label + '.releaseRulesChecked');
  assert.ok(Array.isArray(value.items), label + '.items must be an array');
  const hasReleaseSchedule=value.items.some(item=>['bookingOpens','releaseTime','releaseTimeSingapore','releaseTimeZone','releaseRule','releaseTimeLookup'].some(field=>item[field]!=null)||item.releaseRuleVerified===true);
  if(value.windowDatesAreEstimates!==undefined||hasReleaseSchedule)assert.equal(typeof value.windowDatesAreEstimates,'boolean',label+'.windowDatesAreEstimates must be a boolean for prepared booking/release windows');
  if (value.categoryOrder) assert.ok(Array.isArray(value.categoryOrder) && value.categoryOrder.every(present), label + '.categoryOrder must contain category names');
  if (value.completionRules) {
    for (const [key, statuses] of Object.entries(value.completionRules)) {
      assert.ok(Array.isArray(statuses) && statuses.every(present), label + '.completionRules.' + key + ' must contain statuses');
    }
  }
  const seen = new Set();
  for (const item of value.items) {
    const location = label + '/' + item.id;
    assert.match(item.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid checklist ID: ' + location);
    assert.ok(!seen.has(item.id), 'Duplicate checklist ID: ' + location);
    seen.add(item.id);
    pair(item.name, location + '.name');
    if(item.notes!==undefined)pair(item.notes, location + '.notes');
    assert.ok(['confirmed', 'confirmed_paid', 'confirmed_unpaid', 'partial', 'pending', 'optional', 'waiting_window',
      'booking_required', 'booking_available', 'pending_confirmation', 'onsite', 'on_site', 'decision_required',
      'decision_pending', 'reservation_check', 'cancelled'].includes(item.status),
      'Invalid checklist status: ' + location);
    if (item.bookingRequired !== undefined) assert.equal(typeof item.bookingRequired, 'boolean', location + '.bookingRequired must be a boolean');
    for (const field of ['passengerCount', 'travellers']) {
      if (item[field] !== undefined) assert.ok(Number.isSafeInteger(item[field]) && item[field] > 0, location + '.' + field + ' must be a positive passenger count');
    }
    if (item.passengerCount !== undefined && item.travellers !== undefined) assert.equal(item.passengerCount, item.travellers, 'Passenger counts disagree: ' + location);
    if (item.paymentStatus !== undefined) {
      assert.ok(['paid', 'unpaid', 'partial', 'unknown', 'not_required'].includes(item.paymentStatus), 'Invalid payment status: ' + location);
      if (item.status === 'confirmed_paid') assert.equal(item.paymentStatus, 'paid', 'Paid booking contradicts payment status: ' + location);
      if (item.status === 'confirmed_unpaid') assert.ok(['unpaid', 'partial'].includes(item.paymentStatus), 'Unpaid booking contradicts payment status: ' + location);
    }
    if (item.deadline != null) {
      date(item.deadline, location + '.deadline');
      assert.ok(!item.date || item.deadline <= item.date, 'Booking deadline follows activity: ' + location);
    }
    item.documents?.forEach((document, index) => {
      const label = location + '.documents[' + index + ']';
      pair(document.name, label + '.name');
      if (document.url) url(document.url, label + '.url');
      assert.ok(!document.status || ['missing', 'available'].includes(document.status), 'Invalid document status: ' + label);
      assert.ok(document.url || document.status === 'missing', 'Provide a document link or mark it missing: ' + label);
    });
    item.restaurantOptions?.forEach((item, index) => restaurant(item, location + '.restaurantOptions[' + index + ']'));
    assert.ok(present(item.category), 'Missing checklist category: ' + location);
    if (item.date != null) assert.ok(allowedDates.has(item.date), 'Checklist date outside trip and related flights: ' + location);
    if (item.bookingOpens != null) {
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

function restaurant(value, label) {
  pair(value.name, label + '.name');
  for (const field of ['notes', 'reservationPolicy']) if (value[field]) pair(value[field], label + '.' + field);
  for (const field of ['website', 'source', 'maps', 'tabelogUrl', 'reservationUrl']) if (value[field]) url(value[field], label + '.' + field);
  if (value.checked) date(value.checked, label + '.checked');
  if (value.dinnerBudgetJPY) assert.ok(Array.isArray(value.dinnerBudgetJPY) && value.dinnerBudgetJPY.length === 2 &&
    value.dinnerBudgetJPY.every(amount => Number.isFinite(amount) && amount >= 0) && value.dinnerBudgetJPY[1] >= value.dinnerBudgetJPY[0], 'Invalid dinner budget: ' + label);
  if (value.tabelogRating !== undefined) assert.ok(Number.isFinite(value.tabelogRating) && value.tabelogRating >= 0 && value.tabelogRating <= 5, 'Invalid restaurant rating: ' + label);
  if (value.tabelogReviewCount !== undefined) assert.ok(Number.isSafeInteger(value.tabelogReviewCount) && value.tabelogReviewCount >= 0, 'Invalid restaurant review count: ' + label);
}

function guide(value, label, checkImage, warnings) {
  for (const field of ['about', 'aboutExtended', 'label']) {
    const text = value[field];
    const absent = Array.isArray(text) && text.length === 2 &&
      text.every(part => typeof part === 'string' && !part.trim());
    if (text !== undefined && !absent) pair(text, label + '.' + field);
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
  value.restaurants?.forEach((item, index) => restaurant(item, label + '.restaurants[' + index + ']'));
  if (value.alternative) {
    pair(value.alternative.name, label + '.alternative.name');
    pair(value.alternative.reason, label + '.alternative.reason');
    if (value.alternative.source) url(value.alternative.source, label + '.alternative.source');
  }
  value.highlights?.forEach((highlight, index) => {
    const location = label + '.highlights[' + index + ']';
    pair(highlight.label, location + '.label');
    if (highlight.availability) assert.ok(['closed', 'unavailable', 'unverified', 'available'].includes(highlight.availability), 'Invalid highlight availability: ' + location);
    for (const field of ['description', 'why']) {
      if (highlight[field]) pair(highlight[field], location + '.' + field);
    }
    if (highlight.imageAsset) {
      if (highlight.imageAsset.filePage) url(highlight.imageAsset.filePage, location + '.imageAsset.filePage');
      if (highlight.imageAsset.caption) pair(highlight.imageAsset.caption, location + '.imageAsset.caption');
      if (!highlight.image) warnings.add('Proposed image assets are not verified stored photographs.');
    }
    if (highlight.image) checkImage(highlight.image);
    else if (highlight.imageSearch) warnings.add('Photo references remain pending for some highlights.');
    if (highlight.source) url(highlight.source, location + '.source');
  });
  value.gallery?.forEach((photo, index) => {
    const location = label + '.gallery[' + index + ']';
    if (photo.kind !== undefined) assert.ok(['photo', 'illustration'].includes(photo.kind), 'Invalid gallery kind: ' + location);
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
    for (const key of ['closureStart', 'closureEnd']) if (info[key]) date(info[key], label + '.' + field + '.' + key);
    if (info.closureStart && info.closureEnd) assert.ok(info.closureStart <= info.closureEnd, 'Closure ends before it starts: ' + label);
  }
}

function historicalText(value, historicalBaseline) {
  return historicalBaseline === true && typeof value === 'string' && Boolean(value.trim());
}

function sectionKeys(sections, trip, options) {
  const historicalBaseline = options?.historicalBaseline;
  require('./train-bookings.cjs').validate(sections.bookings?.trains,sections,trip+'/bookings.trains');
  require('./reading-bindings.cjs').validate(sections.overview?.readingBindings,sections);
  quizVersions(sections, trip);
  for (const [index, flight] of (sections.bookings?.flights ?? []).entries()) {
    const at = trip + '/bookings.flights[' + index + ']';
    if (flight.checkInUrl !== undefined) {
      url(flight.checkInUrl, at + '.checkInUrl');
      const target = new URL(flight.checkInUrl);
      assert.ok(!target.username && !target.password, 'Check-in link must not contain credentials: ' + at);
    }
    if (flight.aircraftLayout !== undefined) {
      flightLayout(flight.aircraftLayout, at + '.aircraftLayout');
      const letters = new Set(flight.aircraftLayout.seatGroups.flat()), assigned = new Set();
      for (const [personIndex, person] of (flight.travellers ?? []).entries()) {
        if (person.seat === undefined || person.seat === null || person.seat === '') continue;
        const seat = typeof person.seat === 'string' ? person.seat.replace(/\s+/g, '').toUpperCase() : '';
        assert.match(seat, /^[1-9]\d{0,2}[A-Z]$/, 'Invalid assigned seat: ' + at + '.travellers[' + personIndex + '].seat');
        assert.ok(letters.has(seat.at(-1)), 'Assigned seat outside prepared layout: ' + at + '.travellers[' + personIndex + '].seat');
        assert.ok(!assigned.has(seat), 'Duplicate assigned seat: ' + at + '.travellers[' + personIndex + '].seat');
        assigned.add(seat);
      }
    }
    for (const [personIndex, person] of (flight.travellers ?? []).entries()) if (person.portrait !== undefined) {
      assert.ok(typeof person.portrait === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(person.portrait),
        'Expected portrait image key: ' + at + '.travellers[' + personIndex + '].portrait');
    }
  }
  if(options?.source&&sections.itineraryRules?.schedulingRoutes){
    require('./schedule-routes.cjs').validate(sections.itineraryRules.schedulingRoutes,{rules:sections.itineraryRules.scheduling});
    let rules=sections.itineraryRules.scheduling;assert.ok(rules,'Prepared route alternatives need scheduling constraints');
    const provider=sections.overview?.mapProvider??'google';
    for(const item of sections.itineraryRules.schedulingRoutes){
      assert.ok(require('./schedule-routes.cjs').path(item).slice(1).every((to,i)=>rules.links.some(link=>link.date===item.date&&link.from===require('./schedule-routes.cjs').path(item)[i]&&link.to===to)),'Prepared route lacks a verified travel allowance: '+trip);
      keys({...item.journey,placement:'start'},'route.journey[]',trip+'/prepared-route');
      // Source templates already passed the direct unknown-link planning gate.
      journey([{...item.journey,placement:'start'}],trip+'/prepared-route',0,provider,{scheduleAdjusted:rules.v===2&&rules.mode==='planning'});
    }
    let plan=Object.entries(sections.route??{}).flatMap(([day,route])=>[
      ...(route.stops??[]).map(stop=>({id:stop.sourcePart?stop.sourceId+'-part-'+stop.sourcePart:stop.sourceId,date:day,start:stop.timing?.start,minutes:stop.timing?.minutes,skipped:stop.scheduleState?.skipped??false,...(stop.scheduleState?.unscheduled?{unscheduled:true}:{})})),
      ...(route.journey??[]).flatMap(group=>(group.meals??[]).map(meal=>({id:meal.id,date:day,start:meal.timing?.start,minutes:meal.timing?.minutes,skipped:false}))),
      ...(route.dinner?[{id:route.dinner.id,date:day,start:route.dinner.timing?.start,minutes:route.dinner.timing?.minutes,skipped:false}]:[])
    ]);
    for(const route of Object.values(sections.route??{}))for(const stop of route.stops??[])assert.equal(stop.parallelGroup,rules.stops.find(rule=>rule.id===(stop.sourcePart?stop.sourceId+'-part-'+stop.sourcePart:stop.sourceId))?.parallelGroup,'Parallel card and constraint groups disagree: '+trip);
    const scopeTrip={days:[...new Set([...Object.keys(sections.route??{}),...Object.keys(sections.arrival??{})])].map(date=>({date,stops:[]})),sections};
    const scoped=require('./schedule-scope.cjs').derive(scopeTrip,{rules,plan,templates:sections.itineraryRules.schedulingRoutes});({rules,plan}=scoped);
    assert.ok(!rules.stops.some(stop=>stop.parallelGroup!==undefined&&!['fixed','transfer'].includes(stop.kind)),'Flexible parallel routes need explicit integration: '+trip);
    // Historical/source feasibility is checked at its recorded evidence time;
    // actual edit application separately requires unexpired evidence now.
    require('./schedule-constraints.cjs').validatePlan(plan,rules,Date.parse(require('./schedule-constraints.cjs').referenceAt(rules)));
    const separateDinners=Object.entries(sections.route??{}).filter(([date,route])=>scoped.scope.supportedDates.includes(date)&&route.dinner).map(([,route])=>route).map(route=>route.dinner.id);
    const fixedParts=Object.fromEntries(Object.entries(sections.route??{}).filter(([date])=>scoped.scope.supportedDates.includes(date)).flatMap(([,route])=>(route.stops??[]).filter(stop=>stop.sourcePart).map(stop=>[stop.sourceId+'-part-'+stop.sourcePart,stop.sourceId])));
    const journeyMeals=Object.entries(sections.route??{}).filter(([date])=>scoped.scope.supportedDates.includes(date)).flatMap(([,route])=>(route.journey??[]).flatMap(group=>(group.meals??[]).map(meal=>meal.id)));
    const expected=require('./schedule-routes.cjs').journeys(plan,rules,scoped.templates,{separateDinners,fixedParts,journeyMeals});
    for(const [day,route]of Object.entries(sections.route??{}))if(scoped.scope.supportedDates.includes(day))assert.ok(require('./itinerary-diff.cjs').digest(route.journey)===require('./itinerary-diff.cjs').digest(expected.get(day)),'Active journeys do not follow the prepared schedule: '+trip);
    for(const [day,route]of Object.entries(sections.route??{}))if(scoped.scope.supportedDates.includes(day))for(const group of route.journey??[]){
      const prepared=sections.itineraryRules.schedulingRoutes.find(item=>item.date===day&&item.journey.id===group.id);
      assert.ok(prepared,'Active journey is absent from the retained source route catalog: '+trip);
      assert.ok(require('./itinerary-diff.cjs').digest(require('./schedule-routes.cjs').content(group))===require('./itinerary-diff.cjs').digest(require('./schedule-routes.cjs').content(prepared.journey)),'Active journey differs from its prepared route content: '+trip);
    }
  }
  const cities = new Set();
  const topicNames = [new Set(), new Set()];
  for (const [name, value] of Object.entries(sections)) {
    assert.ok(names.has(name), 'Unsupported Website Data configuration: ' + trip + '/' + name);
    if (name === 'arrival' || name === 'route') {
      Object.entries(value).forEach(([day, config]) => {
        const label = trip + '/' + name + ' ' + day;
        keys(config, name, label, options);
        if (config.scheduleAdjusted !== undefined) assert.equal(typeof config.scheduleAdjusted,'boolean','Expected scheduling adjustment flag: '+label);
        if (config.title !== undefined) pair(config.title, label + '.title');
        if (config.overviewTitle !== undefined && !historicalText(config.overviewTitle, historicalBaseline)) {
          pair(config.overviewTitle, label + '.overviewTitle');
        }
        if (config.dinner?.suggestedStart !== undefined) clock(config.dinner.suggestedStart, label + '.dinner.suggestedStart');
        if(config.dinner?.origin!==undefined)pair(config.dinner.origin,label+'.dinner.origin');
        const dinnerChoiceIds=new Set();
        for(const [,places]of config.dinner?.groups??[])for(const place of places)if(place.id!==undefined){assert.match(place.id,/^[a-z][a-z0-9-]{0,79}$/,'Expected stable restaurant choice ID');assert.ok(!dinnerChoiceIds.has(place.id),'Duplicate restaurant choice ID');dinnerChoiceIds.add(place.id);}
        if(config.dinner&&(config.dinner.id!==undefined||config.dinner.timing!==undefined)){
          assert.match(config.dinner.id??'',/^[a-z][a-z0-9-]{0,79}$/,'Expected stable dinner ID: '+label);
          timing(config.dinner.timing,label+'.dinner.timing');
          assert.equal(config.dinner.suggestedStart,config.dinner.timing.start,'Dinner clocks conflict: '+label);
          const bound=(config.journey??[]).flatMap(group=>group.meals??[]).filter(meal=>meal.id===config.dinner.id);
          if(bound.length){assert.equal(bound.length,1,'Dinner poll binds multiple journey meals');assert.equal(bound[0].kind,'dinner','Dinner poll cannot replace another meal');assert.deepEqual(bound[0].timing,config.dinner.timing,'Dinner poll and journey clocks differ');}
        }
        if(config.lunch!==undefined){
          const lunch=config.lunch;
          assert.equal(lunch.meal,'lunch','Lunch poll needs its meal identity: '+label);
          assert.match(lunch.id??'',/^[a-z][a-z0-9-]{0,79}$/,'Expected stable lunch ID');
          timing(lunch.timing,label+'.lunch.timing');assert.equal(lunch.suggestedStart,lunch.timing.start,'Lunch clocks conflict');
          pair(lunch.origin,label+'.lunch.origin');pair(lunch.intro,label+'.lunch.intro');pair(lunch.directionLabel,label+'.lunch.directionLabel');
          const bound=[...(config.stops??[]).filter(stop=>stop.sourceId===lunch.id).map(stop=>({kind:stop.meal,timing:stop.timing})),...(config.journey??[]).flatMap(group=>group.meals??[]).filter(meal=>meal.id===lunch.id)];
          assert.equal(bound.length,1,'Lunch poll must bind one retained timeline stop or journey meal');assert.equal(bound[0].kind,'lunch','Lunch poll cannot replace another activity');
          assert.deepEqual(bound[0].timing,lunch.timing,'Lunch poll and stop clocks differ');
          assert.ok(Array.isArray(lunch.groups)&&lunch.groups.length>0,'Lunch options are missing');const ids=new Set();
          for(const group of lunch.groups){assert.ok(Array.isArray(group)&&group.length===2&&Array.isArray(group[1])&&group[1].length>0,'Invalid lunch cuisine group');pair(group[0],'Lunch cuisine');
            for(const choice of group[1]){assert.match(choice.id??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(!ids.has(choice.id),'Duplicate lunch choice');ids.add(choice.id);pair(choice.name,'Lunch restaurant');for(const field of ['dish','queue'])assert.ok(Array.isArray(choice[field])&&choice[field].length===2&&choice[field].every(value=>typeof value==='string'),'Invalid bilingual lunch detail');url(choice.source,'Lunch source');}
          }
        }
        for (const group of config.journey ?? []) {
          if (group.suggestedArrival === undefined) continue;
          assert.equal(group.placement, 'end', 'Suggested arrival belongs to an end journey: ' + label);
          clock(group.suggestedArrival, label + '.journey.suggestedArrival');
        }
        for (const [index, stop] of (config.stops ?? []).entries()) {
          if(stop.parallelGroup!==undefined)assert.match(stop.parallelGroup,/^[a-z][a-z0-9-]{0,79}$/,'Expected stable parallel card group: '+label);
          if(stop.scheduleState!==undefined){date(stop.scheduleState.originDate,label+'.scheduleState.originDate');assert.equal(typeof stop.scheduleState.skipped,'boolean','Expected group skip state: '+label);assert.ok(stop.sourceId,'Scheduling state requires explicit source ID: '+label);timing(stop.timing,label+'.scheduleState.timing');if(stop.scheduleState.unscheduled!==undefined){assert.equal(stop.scheduleState.unscheduled,true,'Unscheduled flag must be true when present');assert.equal(stop.scheduleState.skipped,false,'An attraction cannot be both skipped and unscheduled');if(stop.type!==undefined)assert.ok(/attraction|visit|sightseeing|shopping|景点|景點|参观|參觀|游览|遊覽|购物|購物/i.test([stop.type].flat().join(' ')),'Only attractions may be unscheduled');}if(stop.scheduleState.skipped||stop.scheduleState.unscheduled)assert.ok(!stop.meal&&!/flight|food|meal|transit|transfer|航班|用餐|交通|接送/i.test([stop.type].flat().join(' ')),'Meals and fixed transport cannot be skipped: '+label);}
          if (stop.guide) guideBilingualText(stop.guide, label + '.stops[' + index + '].guide', historicalBaseline);
          if (stop.timing !== undefined) timing(stop.timing, label + '.stops[' + index + '].timing');
          if (stop.meal !== undefined) assert.ok(['breakfast', 'lunch', 'dinner'].includes(stop.meal), 'Invalid meal kind: ' + label);
        }
        for (const group of config.journey ?? []) for (const meal of group.meals ?? []) {
          assert.match(meal.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable meal ID: ' + label);
          assert.ok(['breakfast', 'lunch', 'dinner'].includes(meal.kind), 'Invalid meal kind: ' + label);
          assert.ok(['before', 'after'].includes(meal.placement), 'Invalid meal placement: ' + label);
          pair(meal.title, label + '.meals.title'); pair(meal.note, label + '.meals.note');
          timing(meal.timing, label + '.meals.timing');
        }
        if (config.topicGuides !== undefined) assert.ok(Array.isArray(config.topicGuides), 'Expected topic guides array: ' + label);
        const guides = [config.cityGuide, config.regionGuide, ...(config.topicGuides ?? [])].filter(value => value !== undefined);
        for (const guide of guides) {
          cityGuide(guide, label + '.placeGuides');
          assert.ok(!cities.has(guide.id), 'Place/topic guide must appear once per trip: ' + label);
          cities.add(guide.id);
          guide.name.forEach((name, language) => {
            const normalized = name.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
            assert.ok(!topicNames[language].has(normalized), 'Duplicate topic name across days: ' + label);
            topicNames[language].add(normalized);
          });
        }
      });
    } else {
      keys(value, name, trip + '/' + name, options);
      if (name === 'overview' && value.timelineTiming !== undefined) assert.equal(value.timelineTiming, 'planned', 'Unsupported timeline timing policy');
      if (name === 'overview' && value.dailyTopics !== undefined) assert.equal(value.dailyTopics, 'required', 'Unsupported daily topic policy');
      if (name === 'overview' && value.attractionPhotos !== undefined) assert.equal(value.attractionPhotos, 'required', 'Unsupported attraction photo policy');
      if (name === 'overview' && value.flightPortraits !== undefined) assert.equal(value.flightPortraits, 'required', 'Unsupported flight portrait policy');
      if(name==='overview'&&value.backupOptions!==undefined){
        assert.ok(Array.isArray(value.backupOptions)&&value.backupOptions.length<=100,'Invalid backup options');
        const ids=new Set(),places=new Set(),days=new Set(Object.keys(sections.route??{}));
        for(const option of value.backupOptions){
          for(const id of [option.id,option.placeId])assert.match(id??'',/^[a-z][a-z0-9-]{0,79}$/,'Invalid backup identity');
          assert.ok(!ids.has(option.id)&&!places.has(option.placeId),'Duplicate backup identity/place');ids.add(option.id);places.add(option.placeId);
          pair(option.name,'Backup name');pair(option.city,'Backup city');pair(option.note,'Backup note');
          assert.ok(Array.isArray(option.dates)&&option.dates.length>0&&new Set(option.dates).size===option.dates.length,'Invalid backup candidate dates');
          for(const d of option.dates){date(d,'Backup candidate date');assert.ok(days.has(d),'Backup date outside itinerary');}
          assert.ok(Number.isSafeInteger(option.minutes)&&option.minutes>0&&option.minutes<=1440,'Invalid backup duration');
          assert.ok(['indoor','outdoor','mixed'].includes(option.setting)&&['synthetic','unverified','verified'].includes(option.evidence),'Invalid backup setting/evidence');
          assert.equal(typeof option.source,'string','Invalid backup evidence URL');
          const source=new URL(option.source);assert.ok(source.protocol==='https:'&&!source.username&&!source.password,'Invalid backup evidence URL');
        }
      }
      if(name==='overview'&&value.routeMap!==undefined){
        const map=value.routeMap,ids=new Set();
        assert.ok(map&&Array.isArray(map.points)&&map.points.length>0&&map.points.length<=100&&Array.isArray(map.links)&&map.links.length<=500,'Invalid overview route map');
        for(const p of map.points){
          assert.match(p.id??'',/^[a-z][a-z0-9-]{0,79}$/);assert.ok(!ids.has(p.id),'Duplicate overview place');ids.add(p.id);pair(p.name,'Overview map name');
          assert.ok(Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=85&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180,'Invalid overview coordinates');
          assert.ok(['synthetic','verified'].includes(p.status)&&['hotel','attraction','airport'].includes(p.kind),'Invalid overview place status');
          assert.ok(Number.isSafeInteger(p.nights)&&p.nights>=0&&(p.kind==='hotel'||p.nights===0),'Invalid overview nights');
          assert.ok(Array.isArray(p.dates)&&p.dates.length>0&&new Set(p.dates).size===p.dates.length,'Invalid overview dates');p.dates.forEach(d=>date(d,'Overview map date'));
        }
        for(const link of map.links){assert.ok(ids.has(link.from)&&ids.has(link.to)&&link.from!==link.to,'Invalid overview link');date(link.date,'Overview link date');assert.ok(typeof link.mode==='string'&&link.mode.length>0&&link.mode.length<=40&&typeof link.verified==='boolean','Invalid overview link mode');}
      }
      if (name === 'overview' && value.scheduleEditor !== undefined) {
        assert.ok(value.scheduleEditor && typeof value.scheduleEditor === 'object' && !Array.isArray(value.scheduleEditor), 'Expected schedule editor configuration: '+trip);
        assert.match(value.scheduleEditor.endpoint ?? '', /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/, 'Expected deployed owner schedule editor endpoint: '+trip);
        if(value.scheduleEditor.evidenceMode!==undefined)assert.ok(['planning','verified'].includes(value.scheduleEditor.evidenceMode),'Unknown editor evidence mode: '+trip);
        if(value.scheduleEditor.supportedDates!==undefined){const dates=value.scheduleEditor.supportedDates;assert.ok(Array.isArray(dates)&&dates.length>0&&dates.length<=2000&&new Set(dates).size===dates.length,'Invalid editor supported dates: '+trip);for(const date of dates){assert.match(date??'',/^\d{4}-\d\d-\d\d$/,'Invalid editor date');assert.equal(new Date(date).toISOString().slice(0,10),date,'Invalid editor calendar date');assert.ok(sections.route?.[date]||sections.arrival?.[date],'Editor date outside trip: '+trip);}}
        if(value.scheduleEditor.evidenceMode==='planning')assert.ok(value.scheduleEditor.supportedDates?.length,'Planning editor needs explicit supported dates: '+trip);
      }
      if(name==='overview'&&value.sharedExpenses!==undefined){
        const policy=value.sharedExpenses;
        assert.ok(policy&&typeof policy==='object'&&!Array.isArray(policy),'Expected shared expense configuration: '+trip);
        assert.ok(typeof policy.currency==='string'&&supportedCurrencies.has(policy.currency),'Expected supported shared expense currency: '+trip);
        if(policy.endpoint!==undefined)assert.match(policy.endpoint,/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Expected deployed shared expense endpoint: '+trip);
      }
      if(name==='overview'&&value.dataFeed!==undefined){
        assert.ok(value.dataFeed&&typeof value.dataFeed==='object'&&!Array.isArray(value.dataFeed),'Expected data feed configuration: '+trip);
        assert.match(value.dataFeed.endpoint??'',/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Expected deployed read-only data feed endpoint: '+trip);
      }
      for(const kind of ['lunch','dinner'])if(name==='overview'&&value[kind+'Voting']!==undefined){
        const policy=value[kind+'Voting'];
        assert.ok(policy&&typeof policy==='object'&&!Array.isArray(policy),'Expected '+kind+' voting configuration: '+trip);
        assert.match(policy.endpoint??'',/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/,'Expected deployed '+kind+' voting endpoint: '+trip);
        assert.ok(value.participants?.length>0&&value.participants.every(person=>typeof person.id==='string'&&person.id.length<=80&&person.id!=='device'),kind+' voting requires prepared participant IDs: '+trip);
      }
      // A combined Food Votes deployment keeps its meal contracts isolated in
      // the request/result protocol; distinct URLs are not a privacy boundary.
      if (name === 'overview' && value.participants !== undefined) {
        assert.ok(Array.isArray(value.participants), 'Expected participants array: ' + trip + '/overview.participants');
        const ids = new Set();
        for (const person of value.participants) {
          assert.match(person.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable participant ID: ' + trip);
          assert.ok(!ids.has(person.id), 'Duplicate participant ID: ' + trip);
          ids.add(person.id); pair(person.name, trip + '/overview.participants.name');
          if (person.image !== undefined) assert.match(person.image, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected participant image key: ' + trip);
        }
      }
      if (name === 'stays') for (const [stay, details] of Object.entries(value)) {
        for(const key of ['checkIn','checkOut'])if(details[key]!==undefined)clock(details[key],trip+'/stays/'+stay+'.'+key);
        if (details.cost === undefined) continue;
        const cost = details.cost, label = trip + '/stays/' + stay + '.cost';
        assert.ok(cost && typeof cost === 'object' && !Array.isArray(cost), 'Expected hotel cost object: ' + label);
        assert.ok(typeof cost.currency === 'string' && supportedCurrencies.has(cost.currency), 'Expected supported ISO 4217 currency: ' + label + '.currency');
        assert.ok(Number.isSafeInteger(cost.totalMinor) && cost.totalMinor >= 0, 'Expected nonnegative minor units: ' + label + '.totalMinor');
        for (const key of ['travellers', 'nights']) assert.ok(Number.isSafeInteger(cost[key]) && cost[key] > 0, 'Expected positive integer: ' + label + '.' + key);
      }
    }
  }
}

function cityGuide(guide, label) {
  assert.ok(guide && typeof guide === 'object' && !Array.isArray(guide), 'Expected city guide object: ' + label);
  assert.match(guide.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable city guide ID: ' + label);
  for (const field of ['name', 'overview', 'history', 'culture', 'significance']) pair(guide[field], label + '.' + field);
  if (guide.icon !== undefined) assert.ok(['book','globe','city','overview','flight','food','cup','train','boat','shopping','attraction','waves','landscape','flower','people','music','pottery','gear','loom','gift','house','mask'].includes(guide.icon), 'Unsupported topic icon: ' + label + '.icon');
  if (guide.shortName !== undefined) {
    pair(guide.shortName, label + '.shortName');
    for (const [index,limit] of [[0,16],[1,4]]) assert.ok([...guide.shortName[index]].length <= limit, 'Short topic label too long: ' + label + '.shortName[' + index + ']');
  }
  for (const field of ['knownFor', 'facts']) {
    assert.ok(Array.isArray(guide[field]) && guide[field].length > 0, 'Add city guide ' + field + ': ' + label);
    guide[field].forEach((item, index) => pair(item, label + '.' + field + '[' + index + ']'));
  }
  assert.ok(Array.isArray(guide.sources) && guide.sources.length > 0, 'Add city guide sources: ' + label);
  guide.sources.forEach((source, index) => {
    url(source.url, label + '.sources[' + index + '].url');
    pair(source.label, label + '.sources[' + index + '].label');
  });
  if (guide.optional !== undefined) assert.equal(typeof guide.optional, 'boolean', 'Expected optional city visit flag: ' + label);
}

function clock(value, label) {
  assert.ok(typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value), 'Expected planning time HH:MM: ' + label);
}

function walking(value, label) {
  if (!value) return;
  for (const field of ['steps', 'distanceKm', 'minutes']) {
    if (value[field] !== undefined) assert.ok(Number.isFinite(value[field]) && value[field] >= 0,
      'Expected nonnegative walking measurement: ' + label + '.' + field);
  }
  if (value.steps !== undefined) assert.ok(Number.isSafeInteger(value.steps), label + '.steps must be an integer');
  if (value.measurement) assert.ok(['verified_route', 'estimate'].includes(value.measurement), 'Invalid walking measurement type: ' + label);
  if (value.kind) assert.ok(['within_attraction', 'between_attractions', 'station', 'airport'].includes(value.kind), 'Invalid walking category: ' + label);
  for (const field of ['start', 'end', 'entrance', 'exit', 'terrain', 'stairs', 'uphill', 'accessibility', 'taxiAlternative', 'transitAlternative', 'rest', 'difficulty']) {
    if (value[field] !== undefined) pair(value[field], label + '.' + field);
  }
  for (const field of ['maps', 'source']) if (value[field]) url(value[field], label + '.' + field);
  if (value.measurement === 'verified_route') url(value.source, label + '.source');
}

function walkingPlan(value, stops, label, sourceCount) {
  if (!value) return;
  for (const field of ['totalSteps', 'coreSteps', 'distanceKm', 'coreDistanceKm', 'movingMinutes']) {
    if (value[field] !== undefined) assert.ok(Number.isFinite(value[field]) && value[field] >= 0, 'Expected nonnegative walking value: ' + label + '.' + field);
  }
  if (value.totalSteps !== undefined) assert.ok(Number.isSafeInteger(value.totalSteps), label + '.totalSteps must be an integer');
  if (value.coreSteps !== undefined) assert.ok(Number.isSafeInteger(value.coreSteps), label + '.coreSteps must be an integer');
  if (value.coreSteps !== undefined && value.totalSteps !== undefined) assert.ok(value.coreSteps <= value.totalSteps, 'Core steps exceed total steps: ' + label);
  if (value.coreDistanceKm !== undefined && value.distanceKm !== undefined) assert.ok(value.coreDistanceKm <= value.distanceKm, 'Core distance exceeds total distance: ' + label);
  const optionalOrders = value.optionalSourceOrders ?? [];
  assert.ok(Array.isArray(optionalOrders) && optionalOrders.every(order => Number.isInteger(order) && order > 0 && order <= sourceCount),
    'Invalid optional source stop: ' + label + '.optionalSourceOrders');
  assert.equal(new Set(optionalOrders).size, optionalOrders.length, 'Duplicate optional source stop: ' + label);
  if (value.restRule) pair(value.restRule, label + '.restRule');
  value.schedule?.forEach((entry, index) => {
    assert.ok(present(entry.time), 'Missing planning time: ' + label + '.schedule[' + index + ']');
    pair(entry.activity, label + '.schedule[' + index + '].activity');
  });
  // Only check stored totals when every allowance is known. Never count unknown as zero.
  if (stops.length && stops.every(stop => Number.isSafeInteger(stop.estimatedSteps))) {
    const groups = new Map();
    for (const [index, stop] of stops.entries()) {
      const id = stop.parallelGroup ? 'parallel:' + stop.parallelGroup : 'stop:' + index;
      const previous = groups.get(id) ?? { total: 0, core: 0 };
      const optional = stop.optional === true || optionalOrders.includes(stop.sourceOrder);
      previous.total = Math.max(previous.total, stop.estimatedSteps);
      if (!optional) previous.core = Math.max(previous.core, stop.estimatedSteps);
      groups.set(id, previous);
    }
    const total = [...groups.values()].reduce((sum, group) => sum + group.total, 0);
    const core = [...groups.values()].reduce((sum, group) => sum + group.core, 0);
    if (value.totalSteps !== undefined) assert.equal(value.totalSteps, total, 'Walking total differs from stop allowances: ' + label + '.totalSteps');
    if (value.coreSteps !== undefined) assert.equal(value.coreSteps, core, 'Core walking total differs from stop allowances: ' + label + '.coreSteps');
  }
}

function planning(value, label) {
  if (!value) return;
  assert.ok(Array.isArray(value.items), 'Expected planning items: ' + label);
  const ids = new Set();
  for (const item of value.items) {
    assert.match(item.id, /^[a-z][a-z0-9-]*$/, 'Expected stable planning ID: ' + label);
    assert.ok(!ids.has(item.id), 'Duplicate planning ID: ' + label);
    ids.add(item.id);
    pair(item.name, label + '/' + item.id + '.name');
    pair(item.reason, label + '/' + item.id + '.reason');
    assert.ok(['pending', 'deferred'].includes(item.status), 'Invalid planning status: ' + label);
    if (item.proposedDate) date(item.proposedDate, label + '/' + item.id + '.proposedDate');
    item.sources?.forEach(source => url(source, label + '/' + item.id + '.sources'));
  }
}

module.exports = { artwork, bookingChecklist, cityGuide, date, flightRoute, flightTerminal, guide, pair, present, planning, recommendation, sectionKeys, shapes, url, walking, walkingPlan };

// Additive transport groups are anchored to original source orders, never new stop indices.
function journey(groups, label, sourceCount, provider = 'google', {scheduleAdjusted=false} = {}) {
  if (groups === undefined) return;
  assert.ok(Array.isArray(groups), 'Expected journey array: ' + label);
  const ids = new Set();
  for (const group of groups) {
    const where = label + '/' + group.id;
    assert.match(group.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable journey ID: ' + where);
    assert.ok(!ids.has(group.id), 'Duplicate journey ID: ' + where); ids.add(group.id);
    assert.ok(['start', 'before', 'dinner', 'end'].includes(group.placement), 'Invalid journey placement: ' + where);
    if (group.placement === 'before') assert.ok(Number.isInteger(group.sourceOrder) && group.sourceOrder > 0 && group.sourceOrder <= sourceCount, 'Invalid journey source order: ' + where);
    else assert.equal(group.sourceOrder, undefined, 'Only before groups take sourceOrder: ' + where);
    pair(group.title, where + '.title');
    if(group.parallelGroup!==undefined)assert.match(group.parallelGroup,/^[a-z][a-z0-9-]{0,79}$/,'Expected stable parallel journey group: '+where);
    if (group.suggestedStart !== undefined) assert.ok(typeof group.suggestedStart === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(group.suggestedStart), 'Expected suggested start HH:MM: ' + where + '.suggestedStart');
    if (group.suggestedArrival !== undefined) {
      assert.equal(group.placement, 'end', 'Suggested arrival belongs to an end journey: ' + where);
      clock(group.suggestedArrival, where + '.suggestedArrival');
    }
    if (group.note) pair(group.note, where + '.note');
    group.sources?.forEach(link => url(link, where + '.sources'));
    assert.ok(Array.isArray(group.legs) && group.legs.length, 'Journey needs legs: ' + where);
    for (const [i, leg] of group.legs.entries()) {
      const at = where + '.legs[' + i + ']';
      // Public callers must pass the actual route's revised flag; no default relaxation.
      const missing=['mode','duration'].filter(key=>!Object.hasOwn(leg,key));
      if(missing.length){
        assert.equal(scheduleAdjusted,true,'Absent travel fields require an explicitly revised planning route: '+at);
        pair(leg.note,at+'.unknownTravelNote');
      }
      for (const key of ['from', 'to', 'mode', 'duration'].filter(key=>!missing.includes(key))) pair(leg[key], at + '.' + key);
      if (leg.note) pair(leg.note, at + '.note');
      // Absent or blank prepared maps are missing; nonempty supplied values
      // still require the complete HTTPS/provider contract below.
      if (leg.map === undefined || leg.map === '') continue;
      url(leg.map, at + '.map');
      const host = new URL(leg.map).hostname;
      assert.ok(provider === 'amap' ? ['uri.amap.com', 'www.amap.com', 'ditu.amap.com'].includes(host) : ['www.google.com', 'maps.google.com'].includes(host), 'Journey map provider differs from trip: ' + at);
    }
  }
}
module.exports.journey = journey;

// A trip-wide opt-in prevents new days/cards from silently losing their timetable.
function timing(value, label) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), 'Missing timing: ' + label);
  clock(value.start, label + '.start');
  assert.ok(Number.isSafeInteger(value.minutes) && value.minutes > 0, 'Expected positive duration: ' + label + '.minutes');
  assert.ok(clockMinutes(value.start) + value.minutes <= 1440, 'Timing crosses the day boundary: ' + label);
}
function clockMinutes(value) { return Number(value.slice(0, 2)) * 60 + Number(value.slice(3)); }
function timelineTiming(trip, label) {
  require('./schedule-constraints.cjs').containedSource(trip);
  if (trip.sections.overview?.timelineTiming !== 'planned') return;
  for (const [dayIndex, day] of trip.days.entries()) {
    const at = label + '/route ' + day.date, route = trip.sections.route[day.date];
    assert.ok(route?.stops?.length, 'Timed day needs route stops: ' + at);
    const events = [], meals = new Set(), mealPaths=[],ids = new Set();let activeLane=null;
    const add = (start, where, minutes = 0) => { clock(start, where); events.push([clockMinutes(start), where, minutes,activeLane]); };
    const groups = placement => (route.journey ?? []).filter(g => g.placement === placement);
    const hotelArrival = (end, where) => {
      // Revised plans may retain an untimed return, with an explicit bilingual explanation.
      // Missing clocks on ordinary planned days still fail, as do malformed supplied clocks.
      if (end.suggestedArrival === undefined && route.scheduleAdjusted === true) {
        pair(end.note, where + '.unknownArrivalNote');
        clock(end.suggestedStart, where + '.departure');
      } else clock(end.suggestedArrival, where);
    };
    const addMeal = meal => {
      assert.ok(!ids.has(meal.id), 'Duplicate meal ID: ' + at + '/' + meal.id); ids.add(meal.id);
      timing(meal.timing, at + '/' + meal.id); meals.add(meal.kind);mealPaths.push([meal.kind,activeLane]); add(meal.timing.start, at + '/' + meal.id, meal.timing.minutes);
    };
    const journeyIds = new Set();
    const addGroup = group => {
      const previousLane=activeLane;activeLane=group.parallelGroup??activeLane;
      assert.ok(!journeyIds.has(group.id), 'Duplicate journey ID: ' + at); journeyIds.add(group.id);
      for (const meal of group.meals ?? []) if (meal.placement === 'before') addMeal(meal);
      add(group.suggestedStart, at + '/' + group.id + '.suggestedStart');
      for (const meal of group.meals ?? []) if (meal.placement === 'after') addMeal(meal);
      if(group.placement==='end'&&group.suggestedArrival!==undefined)add(group.suggestedArrival,at+'/'+group.id+'.hotelArrival');
      activeLane=previousLane;
    };
    groups('start').forEach(addGroup);
    for (const [index, stop] of route.stops.entries()) {
      const where = at + '.stops[' + index + ']';
      if(stop.scheduleState?.unscheduled)assert.ok(/attraction|visit|sightseeing|shopping|景点|景點|参观|參觀|游览|遊覽|购物|購物/i.test([stop.type??day.stops[stop.sourceOrder-1]?.type].flat().join(' ')),'Only attractions may be unscheduled: '+where);if(stop.scheduleState?.skipped||stop.scheduleState?.unscheduled){assert.ok(!stop.meal&&!/flight|food|meal|transit|transfer|航班|用餐|交通|接送/i.test([day.stops[stop.sourceOrder-1]?.type].flat().join(' ')),'Meals and fixed transport cannot be skipped: '+where);continue;}
      timing(stop.timing, where + '.timing');
      assert.ok(Number.isInteger(stop.sourceOrder) && stop.sourceOrder >= 1 && stop.sourceOrder <= day.stops.length, 'Unknown timing source: ' + where);
      const first = !route.stops.slice(0, index).some(s => s.sourceOrder === stop.sourceOrder);
      activeLane=stop.parallelGroup??null;
      if(!first){
        assert.match(stop.sourcePart??'',/^[a-z][a-z0-9-]*$/,'Repeated timing source needs a stable split part: '+where);
        assert.ok(!route.stops.slice(0,index).some(s=>s.sourceOrder===stop.sourceOrder&&s.sourcePart===stop.sourcePart),'Duplicate timing source part: '+where);
      }
      if (first) groups('before').filter(g => g.sourceOrder === stop.sourceOrder).forEach(addGroup);
      const source = day.stops[stop.sourceOrder - 1];
      // Never silently hide a clock edit behind a second timing representation.
      const schedule = trip.schedules?.[day.date]?.[index];
      if (schedule) {
        assert.equal(schedule[0], stop.timing.start, 'Schedule and activity timing conflict: ' + where);
        assert.equal(schedule[1], stop.timing.minutes, 'Schedule and activity duration conflict: ' + where);
      }
      for (const [field, raw] of [...(first?[['source.time', source.time]]:[]), ['time', stop.time]]) {
        const value = Array.isArray(raw) ? raw[0] : raw;
        const clock = typeof value === 'string' && value.match(/^(\d{2}:\d{2})(?:[–-](\d{2}:\d{2}))?$/);
        if (clock && !/flight|航班/i.test(String(source.type))) {
          assert.equal(clock[1], stop.timing.start, 'Source clock and activity timing conflict: ' + where + '.' + field);
          if (clock[2]) assert.equal(clockMinutes(clock[2]) - clockMinutes(clock[1]), stop.timing.minutes,
            'Source duration and activity timing conflict: ' + where + '.' + field);
        }
      }
      const hiddenTransfer = /transit|transfer|交通|接送/i.test(Array.isArray(source.type) ? source.type.join(' ') : source.type) &&
        groups('before').some(g => g.sourceOrder === stop.sourceOrder);
      if (/flight|航班/i.test(Array.isArray(source.type) ? source.type.join(' ') : source.type)) {
        const fixed = String(source.time).match(/^(\d{2}:\d{2})[–-](\d{2}:\d{2})$/);
        if (fixed) {
          assert.equal(stop.timing.start, fixed[1], 'Planning cannot move a fixed flight: ' + where);
          assert.equal(stop.timing.minutes, clockMinutes(fixed[2]) - clockMinutes(fixed[1]), 'Planning cannot change a fixed flight duration: ' + where);
        }
      }
      if (!hiddenTransfer) add(stop.timing.start, where, stop.timing.minutes);
      if (stop.meal){meals.add(stop.meal);mealPaths.push([stop.meal,activeLane]);}
    }
    activeLane=null;
    groups('dinner').forEach(addGroup);
    if (route.dinner&&!(route.journey??[]).some(group=>(group.meals??[]).some(meal=>meal.kind==='dinner'&&meal.id===route.dinner.id))) { add(route.dinner.suggestedStart, at + '.dinner',route.dinner.timing?.minutes??0); meals.add('dinner');mealPaths.push(['dinner',null]); }
    groups('end').forEach(addGroup);
    assert.ok(meals.has('lunch'), 'Missing planned lunch: ' + at);
    if (day.lodging) {
      assert.ok(meals.has('dinner'), 'Missing planned dinner: ' + at);
      const end = groups('end').at(-1);
      assert.ok(end, 'Missing hotel return: ' + at);
      hotelArrival(end,at+'.hotelArrival');
    } else assert.equal(dayIndex, trip.days.length - 1, 'Only the departure day may omit the hotel endpoint: ' + at);
    assert.ok((route.journey ?? []).length, 'Missing start journey: ' + at);
    assert.equal(journeyIds.size, route.journey.length, 'Unrendered journey anchor: ' + at);
    const lanes=[...new Set(events.map(event=>event[3]).filter(Boolean))];
    for(const lane of lanes.length?lanes:[null]){
      for(const kind of day.lodging?['lunch','dinner']:['lunch'])assert.ok(mealPaths.some(([meal,group])=>meal===kind&&(!group||group===lane)),'Missing parallel-branch meal: '+at);
      if(day.lodging){const end=groups('end').filter(g=>!g.parallelGroup||g.parallelGroup===lane).at(-1);assert.ok(end,'Missing parallel-branch hotel return: '+at);hotelArrival(end,at+'.branchHotelArrival');}
      const path=events.filter(event=>!event[3]||event[3]===lane);
      for(let i=1;i<path.length;i++)assert.ok(path[i][0]>=path[i-1][0]+path[i-1][2],'Timeline overlaps or is out of order: '+path[i][1]);
    }
  }
}
module.exports.timing = timing;
module.exports.timelineTiming = timelineTiming;

function guideBilingualText(value, label, historicalBaseline) {
  if (value.researchStatus !== undefined && !historicalText(value.researchStatus, historicalBaseline)) {
    pair(value.researchStatus, label + '.researchStatus');
  }
  if (value.verification !== undefined && !historicalText(value.verification, historicalBaseline)) {
    pair(value.verification, label + '.verification');
  }
  for (const field of ['visitorInfo', 'bookingInfo']) {
    const info = value[field]; if (!info) continue;
    const legacyFields = field === 'visitorInfo'
      ? ['affected', 'payment', 'admission', 'hours', 'status']
      : ['bookingChannel'];
    const legacy = key => legacyFields.includes(key) && historicalText(info[key], historicalBaseline);
    for (const key of ['notes', 'affected', 'bookingChannel', 'payment', 'admission']) {
      if (info[key] !== undefined && !legacy(key)) pair(info[key], label + '.' + field + '.' + key);
    }
    if (info.hours !== undefined && !legacy('hours') &&
        !(typeof info.hours === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d[–-](?:[01]\d|2[0-3]):[0-5]\d$/.test(info.hours))) {
      pair(info.hours, label + '.' + field + '.hours');
    }
    if (info.status !== undefined && !['pending', 'partial_closure'].includes(info.status) && !legacy('status')) {
      pair(info.status, label + '.' + field + '.status');
    }
  }
}
function bilingualTitles(trip, label, { historicalBaseline = false } = {}) {
  for (const day of trip.days) {
    const config = trip.sections.arrival?.[day.date] ?? trip.sections.route?.[day.date];
    if (!config) continue;
    const place = trip.sections.weather?.[day.date] ?? trip.sections.weather?.[day.title];
    for (const field of ['title', 'overviewTitle']) {
      if (!config[field] || (field === 'overviewTitle' && historicalText(config[field], historicalBaseline))) continue;
      pair(config[field], label + '/' + day.date + '.' + field);
      if (place?.[1] && config[field][0].trim().toLowerCase() !== String(place[0]).trim().toLowerCase()) {
        if (historicalBaseline && field === 'title') continue;
        assert.notEqual(config[field][1].trim(), place[1].trim(), 'Detailed heading has city-only Chinese: ' + label + '/' + day.date + '.' + field);
      }
    }
  }
}
module.exports.bilingualTitles = bilingualTitles;

function dailyTopics(trip, label) {
  if (trip.sections.overview?.dailyTopics !== 'required') return;
  for (const day of trip.days) {
    const config = trip.sections.arrival?.[day.date] ?? trip.sections.route?.[day.date];
    const guides = [config?.cityGuide, config?.regionGuide, ...(config?.topicGuides ?? [])].filter(Boolean);
    assert.ok(guides.length >= 3, 'Provide at least three distinct daily topics: ' + label + '/' + day.date);
  }
}
module.exports.dailyTopics = dailyTopics;

function participantImages(trip, label, { release = false } = {}) {
  const participants = trip.sections.overview?.participants ?? [];
  const required = trip.sections.overview?.flightPortraits === 'required';
  if (release && participants.length) assert.ok(required,
    'Release requires the flight portrait policy: ' + label + '/overview.flightPortraits');
  const participantIds = new Set(participants.map(person => person.id));
  for (const person of participants) {
    if (person.image !== undefined) assert.ok(Object.hasOwn(trip.images ?? {}, person.image), 'Unknown participant image key: ' + label + '/' + person.id);
  }
  for (const [flightIndex, flight] of (trip.sections.bookings?.flights ?? []).entries()) {
    for (const [personIndex, person] of (flight.travellers ?? []).entries()) {
      const at = label + '/bookings.flights[' + flightIndex + '].travellers[' + personIndex + ']';
      if (person.portrait !== undefined) {
        assert.ok(Object.hasOwn(trip.images ?? {}, person.portrait), 'Unknown flight portrait image key: ' + at + '.portrait');
      }
      // Stable IDs or a prepared explicit image key link identities; names never do.
      // A matching participant without a photo intentionally keeps its blank ring.
      if (required && participants.length) assert.ok(participantIds.has(person.id) || person.portrait !== undefined,
        'Unlinked flight traveller: ' + at + ' requires an exact overview participant ID or explicit portrait image key');
    }
  }
  for(const train of trip.sections.bookings?.trains??[])for(const person of train.travellers){
    if(person.portrait!==undefined)assert.ok(Object.hasOwn(trip.images??{},person.portrait),'Unknown train portrait image key: '+label+'/'+train.id);
    if(required&&participants.length)assert.ok(participantIds.has(person.id)||person.portrait!==undefined,'Unlinked train traveller: '+label+'/'+train.id);
  }
}
module.exports.participantImages = participantImages;

// Prepared seat groups explicitly define adjacency; never derive them from seat letters.
function flightLayout(value, label) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), 'Expected aircraft layout: ' + label);
  assert.deepEqual(Object.keys(value), ['seatGroups'], 'Unexpected/incomplete aircraft layout fields: ' + label);
  const groups = value.seatGroups;
  assert.ok(Array.isArray(groups) && groups.length > 0, 'Expected nonempty seat groups: ' + label);
  const seen = new Set();
  for (const [groupIndex, group] of groups.entries()) {
    assert.ok(Array.isArray(group) && group.length > 0, 'Expected nonempty seat group: ' + label + '.seatGroups[' + groupIndex + ']');
    for (const letter of group) {
      assert.ok(typeof letter === 'string' && /^[A-Z]$/.test(letter), 'Expected seat letter: ' + label + '.seatGroups[' + groupIndex + ']');
      assert.ok(!seen.has(letter), 'Duplicate layout seat letter: ' + label + '.seatGroups[' + groupIndex + ']');
      seen.add(letter);
    }
  }
}
module.exports.flightLayout = flightLayout;

module.exports.attractionPhotos = require('./attraction-photos.cjs').attractionPhotos;

// Explicit source identities join requirements to cards; labels/date alone never do.
function bookingRecords(trip, label, { release = false } = {}) {
  const config=trip.sections.bookingChecklist;
  if(!config)return;
  if(release&&(config.items??[]).some(item=>item.status!=='cancelled'&&/^(?:flights?|hotels?|stays?|accom.*)$/i.test(item.category)))assert.equal(config.recordLinks,'required','Release requires explicit booking record links: '+label);
  if(config.recordLinks!==undefined)assert.equal(config.recordLinks,'required','Unsupported booking record-link policy: '+label);
  const flights=trip.sections.bookings?.flights??[],trains=trip.sections.bookings?.trains??[],stays=trip.sections.stays??{};
  const periods=[];
  for(const day of trip.days){
    if(!day.lodging)continue;
    const key=day.lodging.split(/ — | · /,1)[0],prior=periods.at(-1);
    if(prior&&prior.stay===key&&Date.parse(day.date)-Date.parse(prior.last)===86400000)prior.last=day.date;
    else periods.push({stay:key,date:day.date,last:day.date});
  }
  const seen=new Set();
  for(const flight of flights){const id=flight.date+'/'+flight.number;assert.ok(!seen.has(id),'Ambiguous flight identity: '+label);seen.add(id);}
  for(const item of config.items??[]){
    const at=label+'/bookingChecklist.items/'+item.id;
    const category=String(item.category).toLowerCase();
    const kind=/^flights?$/.test(category)?'flight':/^(?:trains?|rail)$/.test(category)?'train':/^(?:hotels?|stays?|accom.*)$/.test(category)?'stay':null;
    if(!item.record){assert.ok(config.recordLinks!=='required'||!kind||kind==='train'||item.status==='cancelled','Missing booking record link: '+at);continue;}
    const record=item.record;
    assert.ok(record&&typeof record==='object'&&!Array.isArray(record),'Expected booking record link: '+at);
    assert.ok(['flight','stay','train'].includes(record.kind)&&record.kind===kind,'Booking record category mismatch: '+at);
    date(record.date,at+'.record.date');
    assert.ok(!item.date||item.date===record.date,'Booking requirement/link dates disagree: '+at);
    assert.deepEqual(Object.keys(record).sort(),(record.kind==='flight'?['kind','date','number']:record.kind==='train'?['kind','date','id']:['kind','date','stay']).sort(),'Unexpected/incomplete booking record fields: '+at);
    if(record.kind==='flight')assert.equal(flights.filter(f=>f.date===record.date&&f.number===record.number).length,1,'Unknown/ambiguous linked flight: '+at);
    else if(record.kind==='train')assert.equal(trains.filter(t=>t.date===record.date&&t.id===record.id).length,1,'Unknown/ambiguous linked train: '+at);
    else assert.ok(Object.hasOwn(stays,record.stay)&&periods.some(p=>p.stay===record.stay&&p.date===record.date),'Unknown linked stay period: '+at);
  }
}
module.exports.bookingRecords=bookingRecords;

// Casual knowledge quizzes are public content; references must resolve to prepared reading text.
function quizVersions(sections, trip) {
  if (sections.quiz !== undefined) assert.ok(sections.quiz && typeof sections.quiz === 'object' && !Array.isArray(sections.quiz), 'Expected quiz version dictionary: ' + trip);
  const primary = sections.overview?.quiz, extra = sections.quiz ?? {};
  if (primary === undefined) {
    assert.equal(Object.keys(extra).length, 0, 'Quiz versions require overview.quiz: ' + trip);
    return;
  }
  tripQuiz(primary, sections, trip + '/overview.quiz');
  if(primary.resultsEpoch!==undefined)assert.ok(Number.isSafeInteger(primary.resultsEpoch)&&primary.resultsEpoch>0,'Expected positive quiz results epoch: '+trip);
  if (primary.sync !== undefined) {
    assert.ok(primary.sync && typeof primary.sync === 'object' && !Array.isArray(primary.sync), 'Expected quiz sync configuration: ' + trip);
    assert.match(primary.sync.endpoint ?? '', /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/, 'Expected deployed Google Apps Script quiz endpoint: ' + trip);
    assert.ok((sections.overview.participants ?? []).length > 0, 'Quiz sync requires prepared participants: ' + trip);
    const syncIds = [...sections.overview.participants.map(person => person.id), primary.id, ...(primary.versionIds ?? []), ...[...(primary.themes ?? []),...(primary.archivedThemes ?? [])].map(theme => theme.id), ...[primary, ...Object.values(extra)].flatMap(quiz => quiz.questions.map(question => question.id))];
    assert.ok(syncIds.every(id => typeof id === 'string' && id.length <= 80), 'Quiz sync IDs must have at most 80 characters: ' + trip);
    assert.ok(sections.overview.participants.every(person => person.id !== 'device'), 'The device ID is reserved for local quiz attempts: ' + trip);
  }
  const ids = primary.versionIds ?? [];
  assert.ok(Array.isArray(ids) && (primary.versionIds === undefined || ids.length >= 1 && ids.length <= 9), 'Expected one to nine additional question-bank versions: ' + trip);
  assert.equal(new Set([primary.id, ...ids]).size, ids.length + 1, 'Duplicate quiz version ID: ' + trip);
  assert.deepEqual(Object.keys(extra).sort(), [...ids].sort(), 'Missing or unreferenced quiz version: ' + trip);
  const seenIds = new Set(), prompts = [new Set(), new Set()];
  for (const quiz of [primary, ...ids.map(id => {
    assert.match(id, /^[a-z][a-z0-9-]*$/, 'Expected stable quiz version ID: ' + trip);
    assert.equal(extra[id]?.id, id, 'Quiz version key must match its ID: ' + trip);
    tripQuiz(extra[id], sections, trip + '/quiz.' + id);
    return extra[id];
  })]) for (const question of quiz.questions) {
    assert.ok(!seenIds.has(question.id), 'Duplicate question ID across quiz versions: ' + trip); seenIds.add(question.id);
    question.prompt.forEach((prompt, language) => {
      const normalized = prompt.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
      assert.ok(!prompts[language].has(normalized), 'Repeated question across quiz versions: ' + trip); prompts[language].add(normalized);
    });
  }
  assert.ok(primary.archivedThemes===undefined||primary.themes!==undefined,'Archived quizzes require active themes: '+trip);
  if (primary.themes !== undefined) {
    assert.ok(Array.isArray(primary.themes) && primary.themes.length >= 5 && primary.themes.length <= 6, 'Expected five or six quiz themes: ' + trip);
    const themeIds = new Set([primary.id, ...ids]), used = new Set(), titles = [new Set(), new Set()];
    assert.ok(primary.archivedThemes===undefined||Array.isArray(primary.archivedThemes)&&primary.archivedThemes.length<=10,'Expected bounded archived quiz themes: '+trip);
    for (const theme of [...primary.themes,...(primary.archivedThemes??[])]) {
      assert.ok(theme && typeof theme === 'object' && !Array.isArray(theme), 'Expected quiz theme object: ' + trip);
      assert.match(theme.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable quiz theme ID: ' + trip);
      assert.ok(!themeIds.has(theme.id), 'Duplicate quiz theme ID: ' + trip); themeIds.add(theme.id);
      pair(theme.title, trip + '/overview.quiz.themes.title');
      theme.title.forEach((title, language) => {
        const name = title.normalize('NFKC').trim().toLocaleLowerCase();
        assert.ok(!titles[language].has(name), 'Duplicate quiz theme title: ' + trip); titles[language].add(name);
      });
      assert.ok(['food', 'globe', 'book', 'attraction', 'quiz'].includes(theme.icon), 'Unsupported quiz theme icon: ' + trip);
      assert.ok(Array.isArray(theme.questionIds) && theme.questionIds.length === 10, 'Expected ten questions per theme: ' + trip);
      for (const id of theme.questionIds) {
        assert.ok(typeof id === 'string' && seenIds.has(id), 'Quiz theme references a missing question: ' + trip);
        if(primary.themes.includes(theme)){assert.ok(!used.has(id), 'Repeated question across quiz themes: ' + trip); used.add(id);}
        assert.equal(theme.questionIds.filter(other=>other===id).length,1,'Repeated question within quiz theme: '+trip);
      }
    }
  }
}
function tripQuiz(quiz, sections, label) {
  assert.ok(quiz && typeof quiz === 'object' && !Array.isArray(quiz), 'Expected quiz object: ' + label);
  assert.match(quiz.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable quiz ID: ' + label);
  pair(quiz.title, label + '.title');
  assert.ok(Array.isArray(quiz.questions) && quiz.questions.length === 10, 'Expected exactly ten quiz questions: ' + label);
  const ids = new Set(), prompts = [new Set(), new Set()];
  for (const [index, question] of quiz.questions.entries()) {
    const field = label + '.questions[' + index + ']';
    assert.match(question.id ?? '', /^[a-z][a-z0-9-]*$/, 'Expected stable question ID: ' + field);
    assert.ok(!ids.has(question.id), 'Duplicate quiz question ID: ' + field); ids.add(question.id);
    pair(question.prompt, field + '.prompt'); pair(question.explanation, field + '.explanation');
    assert.ok(Array.isArray(question.options) && question.options.length === 4, 'Expected exactly four quiz options: ' + field);
    for (const option of question.options) pair(option, field + '.options');
    for (const language of [0, 1]) {
      const normalized = question.prompt[language].normalize('NFKC').trim().toLocaleLowerCase();
      assert.ok(!prompts[language].has(normalized), 'Duplicate quiz question text: ' + field); prompts[language].add(normalized);
      const options = question.options.map(option => option[language].normalize('NFKC').trim().toLocaleLowerCase());
      assert.equal(new Set(options).size, 4, 'Duplicate quiz options: ' + field);
    }
    assert.ok(Number.isSafeInteger(question.answer) && question.answer >= 0 && question.answer < 4, 'Expected zero-based answer index 0–3: ' + field);
    const ref = question.source;
    assert.ok(ref && typeof ref === 'object' && !Array.isArray(ref), 'Expected quiz reading reference: ' + field);
    pair(ref.label, field + '.source.label');
    require('./reading-bindings.cjs').resolve(sections,ref);
  }
}
module.exports.tripQuiz = tripQuiz;
