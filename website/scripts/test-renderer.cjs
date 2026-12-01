const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exercise the shipped renderer, without network access, private data, or a browser.
// Visual layout and browser interactions still require a rendered-page check.
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const script = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
new vm.Script(script);

function sourceForFunction(name) {
  const declaration = new RegExp('^(?:async )?function ' + name + '\\(', 'm');
  const match = declaration.exec(script);
  assert.ok(match, 'Renderer function missing: ' + name);
  const rest = script.slice(match.index + match[0].length);
  const next = /^(?:(?:async )?function |const |let )/m.exec(rest);
  return script.slice(match.index, next ? match.index + match[0].length + next.index : script.length);
}

function sourceForConst(name) {
  const match = script.match(new RegExp('^const ' + name + '=[^\\n]+', 'm'));
  assert.ok(match, 'Renderer constant missing: ' + name);
  return match[0];
}

function renderer(functions, additions = {}, language = 'en') {
  const context = vm.createContext({
    document: { documentElement: { lang: language } },
    URL, URLSearchParams, AbortSignal,
    tripData: { sections: { route: {}, arrival: {} }, images: {} },
    localDate: '2099-01-01',
    activeTrip: { timezone: 'Asia/Tokyo' },
    ...additions
  });
  const helpers = ['local', 'text', 'bilingual', 'esc'].map(sourceForConst).join('\n');
  vm.runInContext(helpers + '\n' + functions.map(sourceForFunction).join('\n'), context);
  return context;
}

function plain(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}

function walkingFixture(stops, overlays, extra = {}) {
  const day = { date: '2099-01-01', stops };
  const route = overlays ? { stops: overlays } : undefined;
  const tripData = { sections: { route: route ? { [day.date]: route } : {}, estimatedSteps: {} }, images: {} };
  const context = renderer(['walkingSummaryData', 'walkingDetails', 'dailyWalking', 'updateWalkingSummary'], {
    tripData, sourceLinks: () => '', documentLink: () => '', readableParagraph: () => '', ...extra
  });
  return { day, route, tripData, context };
}

function checkWalking() {
  const fixture = walkingFixture(
    [{ id: 'garden', type: 'Visit', estimatedSteps: 2000 }, { id: 'market', type: 'Visit', estimatedSteps: 1000 }],
    [{ sourceOrder: 1 }, { sourceOrder: 2 }]
  );
  const { context, day, route } = fixture;
  route.walkingPlan = { optionalSourceOrders: [2] };
  const before = JSON.stringify(fixture.tripData);
  assert.deepEqual(plain(context.walkingSummaryData(day)), {
    total: 3000, core: 2000, optional: 1000, complete: true, parallel: false
  });
  route.stops[1].optional = false;
  assert.equal(context.walkingSummaryData(day).core, 3000, 'Explicit core classification takes precedence');
  delete route.stops[1].optional;

  let change;
  const values = { innerHTML: '' };
  const toggle = { checked: true, addEventListener: (event, callback) => {
    assert.equal(event, 'change'); change = callback;
  } };
  const box = { querySelector: selector => selector === '[data-walking-optional]' ? toggle : values };
  context.panel = { querySelector: () => box };
  context.updateWalkingSummary(day);
  assert.match(values.innerHTML, /3,000 estimated steps/);
  assert.match(values.innerHTML, /47 min moving/, 'Moving time uses 0.65 m and 2.5 km/h');
  toggle.checked = false; change();
  assert.match(values.innerHTML, /2,000 estimated steps/);
  assert.match(values.innerHTML, /31 min moving/);
  assert.match(values.innerHTML, /every activity remains in the itinerary/);
  assert.equal(JSON.stringify(fixture.tripData), before, 'Scenario comparison must not mutate itinerary data');

  route.stops = [
    { sourceOrder: 1, estimatedSteps: 2000, parallelGroup: 'family-choice' },
    { sourceOrder: 2, estimatedSteps: 3500, parallelGroup: 'family-choice' }
  ];
  assert.deepEqual(plain(context.walkingSummaryData(day)), {
    total: 3500, core: 2000, optional: 1500, complete: true, parallel: true
  });
  assert.match(context.dailyWalking(day), /Parallel routes use the largest allowance/);

  const split = walkingFixture([{ id: 'garden', type: 'Visit' }], [{ sourceOrder: 1 }, { sourceOrder: 1 }]);
  split.tripData.sections.estimatedSteps.perStopByDate = {
    [split.day.date]: [{ sourceId: 'garden', steps: 1200 }]
  };
  assert.equal(split.context.walkingSummaryData(split.day).total, 1200, 'Split displays must not duplicate a source allowance');

  const zero = walkingFixture([{ type: 'Visit', estimatedSteps: 0 }]);
  assert.deepEqual(plain(zero.context.walkingSummaryData(zero.day)), {
    total: 0, core: 0, optional: 0, complete: true, parallel: false
  });
  const incomplete = walkingFixture([{ type: 'Visit', estimatedSteps: 1000 }, { type: 'Optional' }]);
  assert.equal(incomplete.context.walkingSummaryData(incomplete.day).complete, false);
  assert.doesNotMatch(incomplete.context.dailyWalking(incomplete.day), /data-walking-optional/);
  assert.match(incomplete.context.dailyWalking(incomplete.day), /allowances are missing/);
  const missing = walkingFixture([{ type: 'Visit' }]);
  assert.equal(missing.context.walkingSummaryData(missing.day), null);
  missing.day.estimatedSteps = 0;
  assert.equal(missing.context.walkingSummaryData(missing.day).total, 0, 'Zero legacy allowance is not missing');
  assert.equal(missing.context.walkingSummaryData(missing.day).complete, false);

  const warning = context.walkingDetails({ distanceKm: 1.2, movingMinutes: 30, measurement: 'verified_route',
    stairs: true, uphill: false, terrain: ['Uneven <stone>', '不平石路'], accessibility: ['Check the side entrance', '请核对侧门'] });
  assert.match(warning, /Planning estimate/, 'A measurement without a source is not claimed as verified');
  assert.match(warning, /Stairs/); assert.match(warning, /Uphill sections/);
  assert.match(warning, /Uneven &lt;stone&gt;/); assert.doesNotMatch(warning, /<stone>/);
  assert.match(context.walkingDetails({ distanceKm: 1.2, measurement: 'verified_route', source: 'https://example.org/route' }), /Route measurement/);
  assert.equal(context.walkingDetails(undefined), '');
  console.log('Renderer walking scenarios, incomplete estimates, access notes and non-destructive toggles passed.');
}

function checkBookings() {
  const dependencies = ['bookingChecklist', 'documentLink', 'externalUrl', 'lineIcon', 'formatTimes',
    'guideRestaurants', 'readableParagraph', 'sourceLinks'];
  const make = (id, status, bookingRequired, extra = {}) => ({ id, category: 'train', name: [id, '示例预订'],
    date: '2099-01-02', status, bookingRequired, bookingOpens: null, notes: ['Example note', '示例备注'], ...extra });
  const items = [
    make('required-future', 'waiting_window', true, { bookingOpens: '2099-01-02', passengerCount: 4 }),
    make('paid', 'confirmed_paid', true), make('unpaid', 'confirmed_unpaid', true),
    make('optional', 'optional', false), make('on-site', 'on_site', false), make('cancelled', 'cancelled', true)
  ];
  const tripData = { sections: { bookingChecklist: { asOf: '2099-01-01', windowDatesAreEstimates: true, items } } };
  const context = renderer(dependencies, { tripData });
  let output = context.bookingChecklist();
  assert.match(output, /3 required bookings · 2 confirmed · 1 optional/);
  assert.match(output, /Booking window not open/); assert.match(output, /Booking required/);
  assert.match(output, /4 passengers/); assert.match(output, /On-site purchase/);
  assert.match(output, /Cancelled/); assert.doesNotMatch(output, /\d+%/);
  const cancelled=output.match(/<li><strong>cancelled<\/strong>[\s\S]*?<\/li>/)?.[0];
  assert.ok(cancelled);
  assert.doesNotMatch(cancelled, /Booking required|is-required/, 'Cancelled reservations must not request a new booking');
  items[0].travellers=4;
  delete items[0].passengerCount;
  assert.match(context.bookingChecklist(), /4 passengers/, 'Legacy passenger-count field remains visible');
  assert.equal((output.match(/class="booking-status is-paid"/g) ?? []).length, 1);
  assert.equal((output.match(/class="booking-status is-unpaid"/g) ?? []).length, 1);
  assert.doesNotMatch(output, /undefined/);
  context.localDate = '2099-01-03';
  output = context.bookingChecklist();
  assert.match(output, /Opening date reached · check availability/);
  assert.doesNotMatch(output, /Booking available/, 'Elapsed expected opening is not verified inventory');
  items[0].notes = ['<img src=x onerror=alert(1)>', '示例备注'];
  assert.doesNotMatch(context.bookingChecklist(), /<img src=x/);
  context.document.documentElement.lang = 'zh-Hans';
  assert.match(context.bookingChecklist(), /需要预订/);
  assert.match(context.bookingChecklist(), /项必要预订/);
  delete tripData.sections.bookingChecklist;
  assert.equal(context.bookingChecklist(), '');
  console.log('Renderer required booking counts, optional/on-site separation, payment status and booking-window caution passed.');
}

function checkHighlightsAndPlanning() {
  const dependencies = ['highlightCards', 'image', 'readableParagraph', 'sourceLinks', 'externalUrl',
    'formatTimes', 'planningItems'];
  const tripData = { sections: { route: {}, planning: { items: [] } },
    images: { reviewed: { path: '/images/example/reviewed.webp', alt: ['Actual object <detail>', '真实展品'] } } };
  const context = renderer(dependencies, { tripData });
  const output = context.highlightCards([
    { label: ['Reviewed object', '已核实展品'], image: 'reviewed', description: ['Fine <detail>', '细节'], why: ['A distinctive object', '特色展品'] },
    { label: ['Pending object', '待补照片'], imageAsset: { filePage: 'https://example.org/reference', status: 'download pending' },
      imageSearch: 'actual object', description: ['Not a photograph yet', '尚未有照片'] },
    { label: ['Closed object', '已关闭展品'], availability: 'closed' }
  ]);
  assert.equal((output.match(/class="highlight-card"/g) ?? []).length, 3);
  assert.equal((output.match(/class="highlight-placeholder"/g) ?? []).length, 2);
  assert.match(output, /Actual object &lt;detail&gt;/); assert.match(output, /Fine &lt;detail&gt;/);
  assert.match(output, /A distinctive object/); assert.match(output, /Closed · check visitor information/);
  assert.doesNotMatch(output, /<img[^>]+example.org\/reference/, 'A reference page is not a licensed local photograph');
  assert.equal(context.highlightCards([]), '');

  tripData.sections.planning.items = [{ id: 'future-option', name: ['Future option', '未来备选'], status: 'deferred',
    reason: ['Keep the scheduled activities', '保留已列活动'], proposedDate: '2099-01-03' }];
  tripData.sections.route['2099-01-02'] = { pendingAlternatives: [{ name: ['Island option', '海岛备选'],
    status: 'pending', notes: ['Approval required <before> replacement', '替换前需要批准'] }] };
  const before = JSON.stringify(tripData);
  assert.match(context.planningItems(), /Future option/); assert.match(context.planningItems(), /Island option/);
  assert.match(context.planningItems(), /do not replace the scheduled activities/);
  assert.match(context.planningItems(), /&lt;before&gt;/);
  assert.doesNotMatch(context.planningItems('2099-01-02'), /Future option/);
  assert.match(context.planningItems('2099-01-02'), /Island option/);
  assert.equal(JSON.stringify(tripData), before, 'Rendering pending decisions must preserve their data');
  context.document.documentElement.lang = 'zh-Hans';
  assert.match(context.planningItems(), /海岛备选/);
  console.log('Renderer highlight placeholders, bilingual descriptions, closure warnings and preserved pending alternatives passed.');
}

async function checkForecastFailure() {
  const functions = ['weatherPlace', 'inForecast', 'getWeather', 'bundledHours', 'daytimeRange',
    'weatherReport', 'forecastHours', 'weatherCondition'];
  let requests = 0, mode = 'failure';
  const temperatures = Array.from({ length: 24 }, (_, i) => i);
  const day = { date: '2099-01-02', title: 'Example City' };
  const context = renderer(functions, {
    tripData: { sections: { weather: { 'Example City': ['Example City', '示例城市', 35, 135] },
      weatherHistory: { hoursByDate: { [day.date]: temperatures } } } },
    historicalHours: async () => [],
    fetch: async () => {
      requests++;
      if (mode === 'failure') throw new Error('Synthetic forecast outage');
      return { ok: true, json: async () => ({ daily: { time: [day.date], weather_code: [2] },
        hourly: mode === 'incomplete' ? { time: [day.date + 'T09:00'], temperature_2m: [12] } :
          { time: temperatures.map((_, i) => day.date + 'T' + String(i).padStart(2, '0') + ':00'), temperature_2m: temperatures } }) };
    }
  });
  vm.runInContext('const weatherCache=new Map();', context);
  let report = await context.weatherReport(day);
  assert.equal(report.forecast, null); assert.equal(report.hours.length, 24);
  assert.equal(context.weatherCondition(undefined)[1], '🌡️');
  mode = 'incomplete';
  report = await context.weatherReport(day);
  assert.equal(report.forecast, null, 'Partial hourly forecast must not label historical temperatures as live');
  assert.equal(report.hours[12].temperature, temperatures[12]);
  vm.runInContext('weatherCache.clear()', context);
  mode = 'valid';
  report = await context.weatherReport(day);
  assert.equal(report.forecast.daily.weather_code[0], 2);
  assert.equal(context.weatherCondition(2)[1], '⛅');
  const previous = requests;
  context.localDate = '2098-12-01';
  report = await context.weatherReport(day);
  assert.equal(report.forecast, null); assert.equal(requests, previous, 'Do not query forecasts outside the 15-day window');
  console.log('Renderer forecast outage, incomplete forecast, historical icon and forecast-window behavior passed.');
}

async function main() {
  checkWalking(); checkBookings(); checkHighlightsAndPlanning(); await checkForecastFailure();
  console.log('Renderer regression checks passed. Browser layout remains a separate verification.');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
