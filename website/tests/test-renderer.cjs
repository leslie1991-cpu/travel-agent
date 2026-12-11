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

{
 const flights=[
  {number:'DAY1',date:'2099-01-02'},
  {number:'PRE',date:'2099-01-01',scope:'pre-trip'},
  {number:'EARLIER',date:'2099-01-01'},
  {number:'POST',date:'2099-01-03',scope:'post-trip'},
  {number:'DAY2',date:'2099-01-03'},
  {number:'SAME',date:'2099-01-02',scope:'pre-trip'}
 ];
 const tripData={sections:{bookings:{flights}}},before=JSON.stringify(tripData);
 const ctx=renderer(['flightCards'],{tripData,flightHeading:f=>f.number,flightTime:f=>f.date});
 for(const language of ['en','zh-Hans']){
  ctx.document.documentElement.lang=language;
  const first=ctx.flightCards('2099-01-02',undefined,'',{includePreTrip:true});
  assert.ok(first.indexOf('>PRE<')<first.indexOf('>DAY1<'),'Pre-trip connection appears before Day 1 flight');
  assert.match(first,/2099-01-01/,'Connection retains its actual date');
  assert.doesNotMatch(first,/>EARLIER<|>POST<|>DAY2</,'Only explicitly pre-trip earlier flights join Day 1');
  assert.equal((first.match(/>SAME</g)??[]).length,1,'Same-day pre-trip flight is not duplicated');
  assert.doesNotMatch(ctx.flightCards('2099-01-03'),/>PRE<|>DAY1</,'Other days retain exact-date filtering');
  const last=ctx.flightCards('2099-01-02',undefined,'',{includePostTrip:true});
  assert.ok(last.indexOf('>DAY1<')<last.indexOf('>POST<'),'Final-day flight is followed by the later post-trip connection');
  assert.doesNotMatch(last,/>DAY2<|>PRE<|>EARLIER</,'Only explicitly post-trip later flights join the final day');
  assert.equal((ctx.flightCards('2099-01-03',undefined,'',{includePostTrip:true}).match(/>POST</g)??[]).length,1,'Same-day post-trip flight is never duplicated');
  assert.equal((ctx.flightCards().match(/flight-summary/g)??[]).length,flights.length,'Bookings retains every flight once');
  assert.doesNotMatch(ctx.flightCards('2099-01-02','DAY1','',{includePreTrip:true}),/>PRE</,'Booking flight-number filter remains exact');
 }
 assert.equal(JSON.stringify(tripData),before,'Day 1 selection preserves source records and order');
 assert.match(sourceForFunction('show'),/flightCards\(current.date,undefined,'',\{includePreTrip:day===trip.findIndex/,'Only Day 1 opts into pre-trip connections');
 assert.match(sourceForFunction('show'),/includePostTrip:day===trip.length-1/,'Only the final day opts into post-trip connections');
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
    registryAuthorityReady: () => true, // This partial-function VM receives prepared renderer data.
    appManagedEndpoint: () => '', // Legacy authority unless a journey explicitly selects native runtime.
    localDate: '2099-01-01',
    activeTrip: { timezone: 'Asia/Tokyo' },
    ...additions
  });
  context.dinnerVoteStates=new Map();
  context.financeViews=new Map();
  context.flightCheckInStates=new Map();
  context.hotelExchangeRates = { date: '2099-01-01', rates: { SGD: 1, JPY: 100, KWD: 0.25 } };
  const helpers = ['local', 'text', 'bilingual', 'esc', 'preferences'].map(sourceForConst).join('\n');
  vm.runInContext(helpers + '\n' + [...new Set(['decodeHotelExchangeRates','hotelNightlySgd','hotelExchangeRateLabel','scheduleEditorUrl','scheduleStopDate','scheduleDateSupported','scheduleStopActions','dayStayForStop','dayStayCardIndex','dayMapKeys','currentDayMap','flightRoute','flightCabinIcon','flightCabinLabel','flightCheckInRecord','flightCheckInLink','flightCheckInContent','flightCheckInDescription','flightCheckInButton','flightCheckInKey','flightCheckInStatus','foodBallotKey','foodFingerprint','flightSeatLayout','travellerIdentity','profileActionAttributes','profileParticipants','profileAvatar','participantStrip','participantImageFallback','dinnerHash','dinnerChoice','dinnerVoteContext','dinnerVoteLabel','dinnerVotingHeader','dinnerVoteButton','dinnerRankedOptions','quizLaunch', 'stayDisplayLabel', 'timelineTime', 'dinnerOptions', 'journeyMeals', 'dayTitle', 'widgetSubtext', 'widgetHeading', 'widgetHeadingHtml', 'widgetAddressDetails', 'stopBookingCaption', 'bookedFlightForStop', 'bookingStayPeriods', 'bookedHotelForStop', 'canonicalStop', 'stopPhoto', 'attractionPhotoGuide', 'photoPathIdentity', 'guideHighlights', 'guideVisitPlan', 'planningReason', ...functions])].map(sourceForFunction).join('\n'), context);
  return context;
}


// Timeline booking captions require explicit metadata, never guessed reservations.
{
 const tripData={days:[],sections:{route:{},arrival:{},bookingChecklist:{items:[]}}};
 const ctx=renderer(['stopBookingCaption','stayFor'],{tripData});
 const before=JSON.stringify(tripData);
 for(const language of ['en','zh-Hans']){
  ctx.document.documentElement.lang=language;
  const expected=language==='en'?['Booked','Booking required','No booking required','Check booking requirements','Cancelled','Partially confirmed','Awaiting confirmation']:['已预订','需要预订','无需预订','确认预订要求','已取消','部分确认','等待确认'];
  for(const [status,index]of [['confirmed',0],['confirmed_paid',0],['booking_required',1],['waiting_window',1],['pending',1],['not_required',2],['cancelled',4],['partial',5],['pending_confirmation',6]]){
   assert.equal(ctx.stopBookingCaption({guide:{bookingInfo:{status}}},'2099-01-02'),expected[index]);
  }
  for(const [status,index]of [[['No booking required','无需预订'],2],[['Booking required','需要预订'],1],[['Confirmed','已确认'],0]]){
   const stop={guide:{bookingInfo:{status}}},original=JSON.stringify(stop);
   assert.equal(ctx.stopBookingCaption(stop,'2099-01-02'),expected[index]);
   assert.equal(JSON.stringify(stop),original,'Bilingual booking metadata remains unchanged');
  }
  for(const stop of [{optional:true},{guide:{visitorInfo:{referenceAdultAdmissionCNY:0}}},{guide:{bookingInfo:{status:'optional'}}}])assert.equal(ctx.stopBookingCaption(stop,'2099-01-02'),expected[3]);
  for(const [status,en,zh]of [['ticket_required','Ticket required','须购票'],['garden_ticket_required','Garden ticket required','花园须购票'],['check_entry_ticket','Check entry ticket','核实入场票'],['check_ticket_coverage','Check ticket coverage','核实门票范围']]){
   for(const value of [status,[en,zh]])assert.equal(ctx.stopBookingCaption({guide:{bookingInfo:{status:value}}},'2099-01-02'),language==='en'?en:zh,'Ticket purchase/check is distinct from an advance booking');
  }
  // Similarly named checklist items are not evidence of a canonical binding.
  tripData.sections.bookingChecklist.items=[{id:'other',name:['Temple','寺庙'],date:'2099-01-02',status:'confirmed'}];
  assert.equal(ctx.stopBookingCaption({title:'Temple'},'2099-01-02'),expected[3]);
  tripData.sections.bookingChecklist.items=[];
 }
 assert.equal(JSON.stringify(tripData),before,'Caption rendering preserves source data');
 const day={date:'2099-01-02',lodging:'Example hotel',stops:[]};
 tripData.days=[day];tripData.sections.stays={'Example hotel':{}};
 const hotel={title:'Example hotel',type:'Accommodation'};
 const flight={title:'SQ123',type:'Flight'};
 tripData.sections.bookings={flights:[{date:day.date,number:'SQ123'}]};
 tripData.sections.bookingChecklist.items=[
  {record:{kind:'stay',date:day.date,stay:'Example hotel'},status:'confirmed_paid'},
  {record:{kind:'flight',date:day.date,number:'SQ123'},status:'confirmed'}
 ];
 ctx.trip=tripData.days;
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  for(const stop of [hotel,flight])assert.equal(ctx.stopBookingCaption(stop,day.date),lang==='en'?'Booked':'已预订');
 }

}

// Missing flight times retain the shared date/time slot in both languages.
{
 const flight={date:'2099-01-02',label:'2 Jan 2099'},original=JSON.stringify(flight);
 for(const language of ['en','zh-Hans']){
  const ctx=renderer(['flightTime','formatTimes'],{panel:{addEventListener(){}}},language),missing=ctx.flightTime(flight);
  assert.match(missing,/ · <span class="flight-missing"/);
  assert.ok(missing.includes(language==='en'?'Time missing':'时间缺失'));
  const recorded=ctx.flightTime({...flight,time:'13:40–18:35'});
  assert.doesNotMatch(recorded,/flight-missing/);
  assert.ok(recorded.includes(language==='en'?'01:40pm–06:35pm':'13:40–18:35'));
 }
 assert.equal(JSON.stringify(flight),original,'Missing display never fills source data');
 // Exercise both real card branches and both view call paths, rather than only
 // the formatter: a newly added incomplete flight must keep the same slots.
 for(const carrier of ['ZZ','YY','XX'])for(const passengers of [[],[{en:'Example passenger',zh:'示例旅客'}]]){
  const flights=[{...flight,number:carrier+'100',route:'Origin → Destination',routeZh:'起点 → 终点',time:'13:40–18:35',travellers:passengers},{...flight,number:carrier+'101',route:'Origin → Destination',routeZh:'起点 → 终点',travellers:passengers}];
  const tripData={sections:{bookings:{flights}}},before=JSON.stringify(tripData);
  for(const language of ['en','zh-Hans']){
   const ctx=renderer(['flightCards','flightPassenger','flightCabin','flightHeading','flightTime','formatTimes','lineIcon','documentLink','externalUrl'],{tripData,panel:{addEventListener(){}}},language);
   for(const date of [undefined,flight.date]){
    const cards=ctx.flightCards(date),times=[...cards.matchAll(/<span class="flight-time">([\s\S]*?)<\/span>/g)].map(m=>m[1]);
    assert.equal(times.length,2,'Both day and Bookings cards retain one date/time line per flight');
    assert.ok(times[0].includes(language==='en'?'01:40pm–06:35pm':'13:40–18:35'));
    assert.match(times[1],/ · <span class="flight-missing"/,'An incomplete flight retains the same time slot');
    assert.ok(times[1].includes(language==='en'?'Time missing':'时间缺失'));
   }
  }
  assert.equal(JSON.stringify(tripData),before,'All-airline card checks leave source untouched');
 }
}

// Photo metadata and gallery-only sources move to one closed About disclosure.
{
 const data={images:{photo:{path:'/images/example/photo.webp',alt:['Photo <one>','照片一'],source:'https://example.org/original',credit:'Creator A · CC BY-SA 4.0 · cropped'},alias:{path:'/images/example/photo.webp',alt:['Alias','别名'],source:'https://example.org/original',credit:'Creator B · CC BY 4.0'},free:{path:'/images/example/free.webp',alt:['Free photo','公共领域照片'],source:'https://example.org/free',credit:'CC0'},bad:{path:'/images/example/bad.webp',alt:['Unsafe','无效'],source:'javascript:alert(1)',credit:'Unsafe'}},sections:{route:{example:{stops:[{guide:{highlights:[{image:'photo',label:['Highlight','亮点'],source:'https://example.org/highlight'}],gallery:[{image:'alias',label:['Gallery','图库'],source:'https://example.org/gallery'},{image:'photo',source:'https://example.org/gallery'},{image:'photo',source:'javascript:alert(1)'}]}}]}}}};
 const original=JSON.stringify(data);
 for(const language of ['en','zh-Hans']){
  const list={innerHTML:''},disclosure={hidden:true,querySelector:()=>list};
  const ctx=renderer(['photoCreditEntries','renderPhotoCredits','externalUrl'],{tripData:data,document:{documentElement:{lang:language},getElementById:()=>disclosure}},language);
  ctx.renderPhotoCredits();assert.equal(disclosure.hidden,false);
  for(const source of ['original','free','highlight','gallery'])assert.equal(list.innerHTML.split('href="https://example.org/'+source+'"').length-1,1,'Photo source is retained once in About');
  for(const value of ['Creator A','Creator B','cropped','CC0','https://creativecommons.org/licenses/by-sa/4.0/','https://creativecommons.org/licenses/by/4.0/'])assert.ok(list.innerHTML.includes(value),'Creator/license/modification metadata is preserved');
  assert.doesNotMatch(list.innerHTML,/javascript:|<one>/);assert.equal(JSON.stringify(data),original);
  ctx.tripData={images:{},sections:{}};ctx.renderPhotoCredits();assert.equal(disclosure.hidden,true);assert.equal(list.innerHTML,'');
 }
 assert.match(html,/<details id="photo-credits"><summary>/,'Credits stay collapsed by default');
 console.log('Photo credits: caption rows removed; all image/gallery/highlight sources, creators, licenses and modification notes retained once in collapsed About disclosure, bilingual and immutable.');
}

function plain(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}

function walkingFixture(stops, overlays, extra = {}) {
  const day = { date: '2099-01-01', stops };
  const route = overlays ? { stops: overlays } : undefined;
  const tripData = { sections: { route: route ? { [day.date]: route } : {}, estimatedSteps: {} }, images: {} };
  const context = renderer(['walkingSummaryData', 'walkingDetails', 'dailyWalking', 'mapPanel'], {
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

  const walking = context.dailyWalking(day);
  assert.match(walking, /~2 km · 3,000 steps · ~47 min/, 'Daily distance, steps and moving time stay in one compact row');
  const mappedDay = context.mapPanel({ walkSummary: { km: 2.3, minutes: 27 }, walk: ['hotel', 'garden'] }) + walking;
  assert.equal((mappedDay.match(/<p\b/g) ?? []).length, 1, 'Mapped segments must not add a second metrics line');
  assert.doesNotMatch(mappedDay, /Mapped segment|map-walking-metrics|2\.3 km|27 min/);
  assert.doesNotMatch(walking, /<section|<h3|<input|Core|Optional|caveat/);
  assert.equal(JSON.stringify(fixture.tripData), before, 'Rendering must not mutate itinerary data');
  context.document.documentElement.lang = 'zh-Hans';
  assert.match(context.dailyWalking(day), /~2 公里 · 3,000 步 · ~47 分钟/);
  context.document.documentElement.lang = 'en';

  route.stops = [
    { sourceOrder: 1, estimatedSteps: 2000, parallelGroup: 'family-choice' },
    { sourceOrder: 2, estimatedSteps: 3500, parallelGroup: 'family-choice' }
  ];
  assert.deepEqual(plain(context.walkingSummaryData(day)), {
    total: 3500, core: 2000, optional: 1500, complete: true, parallel: true
  });
  assert.match(context.dailyWalking(day), /3,500 steps/);

  const screenshotDay = walkingFixture([{ type: 'Visit', estimatedSteps: 10000 }]);
  assert.match(screenshotDay.context.dailyWalking(screenshotDay.day), /~6\.5 km · 10,000 steps · ~156 min/);
  assert.ok(html.includes('white-space:nowrap;overflow-x:auto'), 'Keep the summary on one line without clipping');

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
  assert.match(incomplete.context.dailyWalking(incomplete.day), /1,000 steps/);
  assert.match(incomplete.context.dailyWalking(incomplete.day), /title="Recorded walking allowances only; unrecorded walking is excluded\./, 'Incomplete coverage remains explained in the tooltip');
  assert.match(incomplete.context.dailyWalking(incomplete.day), / min<\/p>$/, 'Walking figures have no appended estimate label');
  const missing = walkingFixture([{ type: 'Visit' }]);
  assert.equal(missing.context.walkingSummaryData(missing.day), null);
  for (const language of ['en', 'zh-Hans']) {
    missing.context.document.documentElement.lang = language;
    const label = language === 'en' ? 'Walking estimate missing' : '步行估算缺失';
    assert.ok(missing.context.dailyWalking(missing.day).includes(label), 'Every day retains its walking-summary slot when data is absent');
    assert.doesNotMatch(missing.context.dailyWalking(missing.day), /~0|0 steps|0 步/, 'Missing estimates must not become zero');
    missing.tripData.sections.route[missing.day.date] = { scheduleAdjusted: true };
    assert.ok(missing.context.dailyWalking(missing.day).includes(label), 'Changed schedules keep the row without reusing stale totals');
    delete missing.tripData.sections.route[missing.day.date];
  }
  missing.context.document.documentElement.lang = 'en';
  missing.day.estimatedSteps = 0;
  assert.equal(missing.context.walkingSummaryData(missing.day).total, 0, 'Zero legacy allowance is not missing');
  assert.equal(missing.context.walkingSummaryData(missing.day).complete, false);
  assert.match(zero.context.dailyWalking(zero.day), /~0 km · 0 steps · ~0 min/, 'Recorded zero remains distinct from missing');

  const revised = walkingFixture([
    {id:'garden',estimatedSteps:9000},{id:'shopping',estimatedSteps:1000},
    {id:'skipped',estimatedSteps:4000},{id:'unknown',estimatedSteps:1000}
  ],[{sourceOrder:1},{sourceOrder:1},{sourceOrder:2,optional:true},
     {sourceOrder:3,scheduleState:{skipped:true}},{sourceOrder:4}]);
  revised.route.scheduleAdjusted=true;
  revised.tripData.sections.estimatedSteps={defaultPerStop:1000,byDate:{[revised.day.date]:99000},perStopByDate:{
    [revised.day.date]:[{sourceId:'garden',steps:1800},{sourceId:'shopping',steps:2200},
      {sourceId:'skipped',steps:4000},{sourceOrder:4,steps:1000}],
    '2098-12-31':[{sourceId:'shopping',steps:8800}]
  }};
  const revisedBefore=JSON.stringify(revised.tripData);
  assert.deepEqual(plain(revised.context.walkingSummaryData(revised.day)),{
    total:4000,core:1800,optional:2200,complete:false,parallel:false
  },'Revised plans use current-date stable allowances once, excluding skipped stops, defaults and old-date totals');
  for(const language of ['en','zh-Hans']){
    revised.context.document.documentElement.lang=language;
    const summary=revised.context.dailyWalking(revised.day);
    assert.match(summary,language==='en'?/4,000 steps · ~62 min<\/p>$/:/4,000 步 · ~62 分钟<\/p>$/);
    assert.match(summary,language==='en'?/revised transfers and unrecorded stops are excluded/:/不含调整后的接驳及未记录的停留点/);
  }
  assert.equal(JSON.stringify(revised.tripData),revisedBefore,'Partial display never changes source allowances or schedule flags');
  revised.route.stops=[{sourceOrder:1},{sourceOrder:2,parallelGroup:'choice'}];
  revised.tripData.sections.estimatedSteps.perStopByDate[revised.day.date][0].parallelGroup='choice';
  assert.equal(revised.context.walkingSummaryData(revised.day).total,2200,'Revised alternatives retain parallel maximum aggregation');
  revised.tripData.sections.estimatedSteps.perStopByDate[revised.day.date]=[{sourceId:'garden',steps:1800}];
  revised.route.stops=[{sourceOrder:1}];
  assert.equal(revised.context.walkingSummaryData(revised.day).complete,false,'All matched stops still do not verify revised connectors');
  revised.tripData.sections.estimatedSteps.perStopByDate[revised.day.date].push({sourceId:'garden',steps:2800});
  assert.equal(revised.context.walkingSummaryData(revised.day),null,'Ambiguous duplicate allowances are not silently selected');
  revised.tripData.sections.estimatedSteps.perStopByDate[revised.day.date]=[{sourceOrder:1,steps:1000}];
  assert.equal(revised.context.walkingSummaryData(revised.day),null,'Revised days never fall back to row order, injected steps or stale day totals');

  const warning = context.walkingDetails({ distanceKm: 1.2, movingMinutes: 30, measurement: 'verified_route',
    stairs: true, uphill: false, terrain: ['Uneven <stone>', '不平石路'], accessibility: ['Check the side entrance', '请核对侧门'] });
  assert.match(warning, /Planning estimate/, 'A measurement without a source is not claimed as verified');
  assert.match(warning, /Stairs/); assert.match(warning, /Uphill sections/);
  assert.match(warning, /Uneven &lt;stone&gt;/); assert.doesNotMatch(warning, /<stone>/);
  assert.match(context.walkingDetails({ distanceKm: 1.2, measurement: 'verified_route', source: 'https://example.org/route' }), /Route measurement/);
  assert.equal(context.walkingDetails(undefined), '');
  console.log('Renderer walking scenarios, incomplete estimates, access notes and standalone bilingual totals passed.');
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
  const references=['https://example.org/one','https://example.org/two','https://example.org/one',{url:'https://other.example/three',label:['Official hours','官方开放时间']}];
  const links=context.sourceLinks(references);
  assert.match(links,/example.org · Reference 1/);assert.match(links,/example.org · Reference 2/);
  assert.match(links,/>Official hours<\/a>/);assert.equal((links.match(/target="_blank"/g)??[]).length,3,'Reference URLs remain exact and deduplicated');
  context.document.documentElement.lang='zh-Hans';assert.match(context.sourceLinks(references),/example.org · 参考资料 2/);context.document.documentElement.lang='en';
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
  assert.equal((output.match(/class="highlight-card(?: text-only)?"/g) ?? []).length, 3);
  assert.equal((output.match(/class="highlight-card text-only"/g) ?? []).length, 2);
  assert.equal((output.match(/<img /g) ?? []).length, 1);
  assert.doesNotMatch(output, /Photo pending|Photo unavailable|Sources|资料来源/);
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
  const deferredOnly=context.planningItems('2099-01-03');
  assert.match(deferredOnly, /^<details class="planning-list"><summary>Itinerary history/);
  assert.doesNotMatch(deferredOnly, /Pending itinerary decisions|<details[^>]* open/);
  assert.match(deferredOnly, /<summary>Previous plan and notes<\/summary><p>Keep the scheduled activities/);
  const duplicate={id:'second-record',sourceId:'same-place',name:['Shared option','同一备选'],status:'deferred',notes:['Distinct route note','不同路线备注']};
  tripData.sections.planning.items.push({id:'first-record',sourceId:'same-place',name:duplicate.name,status:'deferred',proposedDate:'2099-01-02',reason:['Distinct planning note','不同安排备注']});
  tripData.sections.route['2099-01-02'].pendingAlternatives.push(duplicate);
  const duplicateBefore=JSON.stringify(tripData),deduplicated=context.planningItems('2099-01-02');
  assert.equal((deduplicated.match(/<strong>Shared option<\/strong>/g)??[]).length,1,'One stable source appears once across planning and route records');
  assert.match(deduplicated,/Distinct planning note/);assert.match(deduplicated,/Distinct route note/);
  assert.equal(JSON.stringify(tripData),duplicateBefore,'Deduplication combines display details without modifying either source record');
  tripData.sections.planning.items.pop();tripData.sections.route['2099-01-02'].pendingAlternatives.pop();
  context.document.documentElement.lang = 'zh-Hans';
  assert.match(context.planningItems(), /海岛备选/);
  tripData.sections.route['2099-01-02'].pendingAlternatives[0].status = 'selected_pending_planning';
  for (const language of ['en', 'zh-Hans']) {
    context.document.documentElement.lang = language;
    const selected = context.planningItems('2099-01-02');
    assert.match(selected, language === 'en' ? /Selected · Planning pending/ : /已选择 · 待安排行程/);
    assert.doesNotMatch(selected, /Decision required|需要决定|Confirmed|已确认/,
      'A chosen but unprepared option is neither an undecided choice nor a confirmed booking');
    assert.match(selected, language === 'en' ? /Approval required/ : /替换前需要批准/,
      'Selection must preserve unresolved constraints and the scheduled itinerary');
  }
  console.log('Renderer photo-only tiles, text-only highlights, bilingual descriptions, closure warnings and preserved pending alternatives passed.');
}

async function checkForecastFailure() {
  const functions = ['weatherPlace', 'inForecast', 'getWeather', 'bundledHours', 'daytimeRange',
    'weatherReport', 'forecastHours', 'weatherCondition'];
  let requests = 0, mode = 'failure';
  const temperatures = Array.from({ length: 24 }, (_, i) => i);
  const day = { date: '2099-01-02', title: 'Example City' };
  const context = renderer(functions, {
    discoverAppSync:async()=>{},appManagedEndpoint:()=>'',appSyncState:()=>({verified:new Set(),error:false}),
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
  context.tripData.sections.weather['Home']=['Singapore','新加坡',1.36,103.82];
  context.tripData.sections.weatherHistory.hoursByDate['2099-01-02']=temperatures;
  const beforeHomeRequests=requests;
  const home=await context.weatherReport({date:'2099-01-02',title:'Home'});
  assert.equal(home.hours.length,0,'Home temperatures never enter a report, even when bundled readings exist');
  assert.equal(requests,beforeHomeRequests,'Never request home forecasts or historical weather');
  console.log('Renderer forecast outage, incomplete forecast, historical icon and forecast-window behavior passed.');
}

function checkTripWeatherRange() {
 const ctx=renderer(['tripWeatherRange']);
 assert.equal(ctx.tripWeatherRange([{low:9,high:18},{low:12,high:23}]),'9–23 °C');
 assert.equal(ctx.tripWeatherRange([{low:-5,high:0},{low:-2,high:3}]),'-5–3 °C');
 for(const ranges of [[],[null],[{low:9,high:18},null],[{low:NaN,high:18}]])assert.equal(ctx.tripWeatherRange(ranges),'','Never present a partial trip as the full weather range');
 assert.match(sourceForFunction('overview'), /lineIcon\('pin'\)[\s\S]*overview-weather[\s\S]*lineIcon\('thermometer'\)/);
 assert.doesNotMatch(sourceForFunction('overview'), /Weather: |天气：/, 'Trip weather shows only the icon and temperature range');
 const todayPanel={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null};
 const overview=renderer(['overview','overviewRouteConfig','overviewMapPoints','overviewTransportMode','overviewPreparedMode','overviewRouteMap','mountOverviewRouteMap','tripWeatherRange','daytimeRange'],{
  map:null,panel:{},todayPanel,dateNav:{},dayHeading:{},selectView:()=>{},window:{scrollTo:()=>{}},
  activeTrip:{name:'Example',nameZh:'示例'},tripData:{sections:{overview:{places:['River · Coast','河畔 · 海岸']},route:{},arrival:{}}},
  trip:[{date:'2099-01-01',title:'Example',label:'Thu 1 Jan',summary:'Walk'}],localDate:'2098-01-01',
  translatedDay:day=>day,overnightLabel:()=>'',lineIcon:icon=>'<svg data-icon="'+icon+'"></svg>',image:()=>'',formatTimes:value=>value,
  weatherPlace:()=>['Example','示例',35,135],
  bundledHours:()=>Array.from({length:24},(_,hour)=>({time:String(hour).padStart(2,'0')+':00',temperature:hour}))
 });
 for(const language of ['en','zh-Hans']){
  overview.document.documentElement.lang=language;
  overview.overview();
  assert.match(todayPanel.innerHTML,/class="overview-meta overview-weather" hidden/,'Weather stays hidden before authority discovery and all destination days resolve');
  assert.doesNotMatch(todayPanel.innerHTML,/Weather: |天气：/);
  assert.match(todayPanel.innerHTML, /data-icon="pin"[\s\S]*overview-weather[\s\S]*data-icon="thermometer"/);
 }
 overview.bundledHours=()=>[];
 const savedSummary=overview.trip[0].summary;
 overview.trip[0].summary='  ';
 for(const language of ['en','zh-Hans']){
  overview.document.documentElement.lang=language;overview.overview();
  assert.match(todayPanel.innerHTML,language==='en'?/<span class="flight-missing">Day summary · Missing<\/span>/:/<span class="flight-missing">每日概要 · 缺失<\/span>/,'Blank overview summaries explicitly identify the missing field');
  assert.equal(overview.trip[0].summary,'  ','A missing display marker never populates the source field');
 }
 overview.trip[0].summary=savedSummary;
 overview.overview();
 assert.match(todayPanel.innerHTML, /class="overview-meta overview-weather" hidden/);
 const places={Singapore:['Singapore','新加坡',1.36,103.82],Changi:['Changi Airport','樟宜机场',1.36,103.99],
  Destination:['Example destination','示例目的地',35,135],'2099-01-01':['Destination airport','目的地机场',35,135]};
 const weather=renderer(['weatherPlace'],{tripData:{sections:{weather:places}}});
 const before=JSON.stringify(places);
 assert.equal(weather.weatherPlace({date:'2099-01-02',title:'Singapore'}),undefined);
 assert.equal(weather.weatherPlace({date:'2099-01-02',title:'Changi'}),undefined);
 assert.equal(weather.weatherPlace({date:'2099-01-01',title:'Singapore'})[0],'Destination airport','A destination-specific date override still takes priority');
 assert.equal(weather.weatherPlace({date:'2099-01-02',title:'Destination'})[0],'Example destination');
 assert.equal(JSON.stringify(places),before,'Home-weather exclusion never changes Sheets data');
 overview.trip.push({date:'2099-01-02',title:'Singapore',label:'Fri 2 Jan',summary:'Return home'});
 overview.weatherPlace=day=>day.title==='Singapore'?undefined:['Example','示例',35,135];
 overview.bundledHours=day=>Array.from({length:24},(_,hour)=>({time:String(hour).padStart(2,'0')+':00',temperature:day.title==='Singapore'?35:12}));
 overview.overview();
 assert.match(todayPanel.innerHTML,/class="overview-meta overview-weather" hidden/,'Bundled temperatures cannot bypass the authority check');
 overview.weatherPlace=()=>undefined;
 overview.overview();
 assert.match(todayPanel.innerHTML,/class="overview-meta overview-weather" hidden/,'No destination weather produces no misleading range');
 console.log('Trip weather range covers every day, preserves Celsius and negative values, and omits incomplete data.');
}
checkTripWeatherRange();

function checkHotelWidgetStandard() {
  const missingDays=[{date:'2099-01-01',lodging:null},{date:'2099-01-02',lodging:null}];
  const missingContext=renderer(['overnightLabel'],{trip:missingDays,tripData:{sections:{}},lineIcon:()=>'<svg></svg>'});
  for(const language of ['en','zh-Hans']){
    missingContext.document.documentElement.lang=language;
    assert.match(missingContext.overnightLabel(0,{overview:true}),language==='en'?/Accommodation · Missing/:/住宿 · 缺失/);
    assert.equal(missingContext.overnightLabel(1,{overview:true}),'','Final departure date does not invent an overnight requirement');
    assert.equal(missingDays[0].lodging,null,'Missing accommodation stays absent in source');
    missingContext.tripData.sections.itineraryRules={dayZero:{date:missingDays[0].date,longHaulRedEye:true}};
    assert.equal(missingContext.overnightLabel(0,{overview:true}),'','Explicit red-eye exception is retained');
    delete missingContext.tripData.sections.itineraryRules;
  }
  const day = { date: '2099-01-01', lodging: 'Example Hotel — PREPAID' };
  const hotel = { name: 'Example Hotel', nameZh: '示例酒店', address: 'Example street', addressZh: '示例街',
    phone: '+6500000000', checkIn: '15:00', checkOut: '11:00', breakfast: 'Included', cancellation: 'Refundable until deadline' };
  const stay = { nameZh: '示例酒店', address: ['Example street', '示例街'], bookingHotel: true,
    amenities: { laundry: true, dryer: false, gym: null, breakfast: true },
    cost: { currency: 'SGD', totalMinor: 200000, travellers: 2, nights: 4 } };
  const tripData = { sections: { stays: { 'Example Hotel': stay }, bookings: { hotel } } };
  const before = JSON.stringify(tripData);
  const ctx = renderer(['stayFor', 'stayName', 'stayDisplayLabel', 'stayCost', 'stayDetails', 'compactStayAddress', 'stayWidget', 'accommodationWidget', 'stayAmenities', 'overnightLabel',
    'accommodationCards', 'bookingStayCard', 'hotelCard', 'hotelBookingDetails', 'copyableAddress', 'documentLink', 'externalUrl', 'lineIcon', 'formatTimes',
    'usesAmap', 'amapUrl', 'mapSearch', 'mapsDirections', 'mapsButton'], { trip: [day], tripData, bookingStateLabel:state=>state==='arrange'?'Not booked':'' });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    ctx.tripData.sections.weather={Example:['Example City','示例市',1,2]};
    assert.equal(ctx.compactStayAddress('4th Floor, Example Plaza, 158 Example Road, Central District, Example City, Example Province 123456'),'Example Plaza, 158 Example Road, Example City');
    assert.equal(ctx.compactStayAddress('示例省示例市中心区示例路158号示例广场4楼'),'示例市中心区示例路158号示例广场');
    assert.equal(ctx.compactStayAddress('Unrecognized full address'),'Unrecognized full address','Unknown addresses remain intact');
    delete ctx.tripData.sections.weather;
    const overviewLabel=ctx.overnightLabel(0,{overview:true});
    assert.ok(overviewLabel.includes(language==='en'?'(1/1 night)':'(1/1晚)'));
    assert.doesNotMatch(overviewLabel,/Prepaid|已预付|stay-payment|stay-amenities/,'Overview only shows the hotel name and night count');
    const unknown=ctx.stayAmenities({laundry:true,dryer:null,gym:false,breakfast:true});
    assert.equal((unknown.match(/class="amenity-unconfirmed"/g)??[]).length,1,'Unknown amenities have their own visible marker');
    assert.match(unknown,language==='en'?/Dryer · Missing · availability unconfirmed/:/烘干机 · 缺失 · 是否提供未确认/);
    assert.match(unknown,language==='en'?/Gym · Unavailable/:/健身房 · 无/);
    const currentStay = ctx.stayFor(day);
    for (const context of ['day', 'bookings', 'standalone']) {
      const widget = ctx.accommodationWidget(currentStay, '<strong>Example Hotel</strong>', { context });
      const summaryEnd = widget.indexOf('</summary>');
      assert.match(widget, /^<details class="[^"]*stay-widget[^\"]*"><summary class="compact-row">/);
      assert.doesNotMatch(widget.slice(0, summaryEnd), /Prepaid|已预付|stay-cost|address-line|doc-actions/, 'Summary never expands into costs, addresses or buttons');
      assert.doesNotMatch(widget, /<details[^>]*\bopen/);
      assert.equal((widget.match(/class="stay-cost"/g) ?? []).length, 1, 'Exactly one cost line in every context');
      assert.ok(widget.indexOf('class="stay-cost"') > summaryEnd);
      assert.match(widget,language==='en'?/\/pp\/night\) <span class="stay-payment">· Prepaid/:/\/人\/晚\) <span class="stay-payment">· 已预付/);
      assert.equal((widget.match(language==='en'?/Prepaid/g:/已预付/g)??[]).length,1,'Payment appears exactly once');
      assert.ok(widget.indexOf('class="stay-cost"') < widget.indexOf('class="address-line"'));
      assert.equal((widget.match(/class="address-line"/g) ?? []).length, 2, 'Both copyable addresses are retained');
      assert.equal((widget.match(/class="action external-route compact-row"/g) ?? []).length, 1, 'One compact map action');
      assert.ok(widget.includes(language==='en'?'Find stay':'查找住宿'),'Hotel map action uses the same label in every context');
      assert.doesNotMatch(widget, /tel:|Call hotel|致电酒店/);
    }
    const output = ctx.stayWidget(day, ctx.overnightLabel(0, { showAmenities: true }));
    assert.doesNotMatch(output, /<details[^>]*\bopen/);
    const summaryEnd = output.indexOf('</summary>');
    assert.ok(summaryEnd < output.indexOf('class="stay-cost"'), 'Cost stays inside the collapsed body');
    assert.ok(output.indexOf('class="stay-cost"') < output.indexOf('class="address-line"'), 'One cost line comes before addresses');
    assert.equal((output.match(/class="stay-cost"/g) ?? []).length, 1);
    assert.ok(output.replace(/<[^>]+>/g,'').includes(language === 'en' ? 'SGD$2,000.00 (SGD$250.00/pp/night)' : 'SGD$2,000.00 (SGD$250.00/人/晚)'));
    assert.match(output, /Example street/); assert.match(output, /示例街/);
    assert.match(output, /15:00|03:00pm/); assert.match(output, /Included/); assert.doesNotMatch(output, /Refundable until deadline|Cancellation|取消政策/);
    assert.doesNotMatch(output, /tel:/);
    assert.doesNotMatch(output, /voucher|undefined/);
    const bookings = ctx.accommodationCards();
    const modern=ctx.bookingStayCard({period:{first:day,last:day},state:'booked'},'');
    for(const card of [output,bookings,modern,ctx.hotelCard(hotel)]){
      assert.doesNotMatch(card.slice(0,card.indexOf('</summary>')), /Prepaid|已预付/,'Every hotel headline is payment-free');
      assert.match(card,language==='en'?/class="stay-payment">· Prepaid/:/class="stay-payment">· 已预付/);
    }
    assert.match(ctx.bookingStayCard({period:{first:day,last:day},state:'arrange'},'').split('</summary>')[0],/Not booked/,'Unsettled booking warning stays visible');
    assert.equal((bookings.match(/class="stay-cost"/g) ?? []).length, 1);
    assert.match(bookings, /stay-amenities/);
    assert.doesNotMatch(bookings, /Confirmed|已确认|Jan|2099|1月/, 'Hotel card omits confirmed label and repeated date range');
    assert.match(output, /class="stay-timing">[^<]+ · [^<]+<\/p>/, 'Check-in and checkout share one line');
    assert.doesNotMatch(bookings, /<h3>Example Hotel/, 'Expanded body does not repeat its hotel heading');
    assert.match(ctx.hotelCard(hotel), language === 'en' ? /Example Hotel/ : /示例酒店/);
    assert.match(ctx.hotelCard(hotel), /stay-cost/, 'Standalone checkout-day cards retain the prepared booking cost');
    assert.match(ctx.hotelCard(hotel), /stay-amenities/, 'Standalone cards retain the shared hotel amenities');
    assert.equal(ctx.hotelBookingDetails({}), '', 'Missing booking fields produce no empty rows');
    const details={checkIn:'1 Jan 2099 · from 14:00',checkOut:'5 Jan 2099 · by 12:00',checkInZh:'2099年1月1日 · 14:00起',checkOutZh:'2099年1月5日 · 12:00前',
      breakfast:'Breakfast not included. Optional buffet listed 07:00–10:00. Ask the hotel for price and availability.',breakfastZh:'房费不含早餐。自助早餐时间为07:00–10:00，价格及供应请向酒店确认。',cancellation:'Source policy preserved'};
    const originalDetails=JSON.stringify(details),compact=ctx.hotelBookingDetails(details);
    assert.doesNotMatch(compact,/2099|Jan|<br>|Source policy|Ask the hotel|价格及供应/);
    assert.ok(compact.includes(language==='en'?'Check-in from 02:00pm · Check-out by 12:00pm':'入住 14:00 · 退房 12:00'));
    assert.ok(compact.includes(language==='en'?'07:00am–10:00am':'07:00–10:00'));
    assert.equal(JSON.stringify(details),originalDetails,'Compact presentation preserves booking terms and source fields');

    assert.equal(ctx.stayCost(), '', 'Missing cost is never invented');
    const withoutCost=ctx.accommodationWidget({...currentStay,cost:undefined},'Example Hotel');
    assert.doesNotMatch(withoutCost,/stay-cost|SGD|N\/A|TBC|\$0/);
    assert.ok(withoutCost.includes(language==='en'?'Prepaid':'已预付'),'Recorded payment remains without an invented cost');
    assert.match(ctx.stayCost(stay.cost,language==='en'?'Pay at hotel':'到店付款'),language==='en'?/· Pay at hotel/:/· 到店付款/);
    assert.equal(ctx.stayCost({ ...stay.cost, travellers: 0 }), '');
    for (const [cost, expected] of [
      [{ currency: 'SGD', totalMinor: 123457, travellers: 4, nights: 3 }, 'SGD$1,234.57 (SGD$102.88'],
      [{ currency: 'JPY', totalMinor: 123457, travellers: 4, nights: 3 }, 'JPY¥123,457 (~SGD$102.88'],
      [{ currency: 'JPY', totalMinor: 901, travellers: 2, nights: 1 }, 'JPY¥901 (~SGD$4.51'],
      [{ currency: 'KWD', totalMinor: 1001, travellers: 2, nights: 1 }, 'KWD']
    ]) {
      const result = ctx.stayCost(cost);
      assert.ok(result.replace(/<[^>]+>/g,'').includes(expected), 'Keep original-currency totals and convert only the nightly comparison to SGD');
      assert.ok(result.includes(language === 'en' ? '/pp/night)' : '/人/晚)'));
      if (cost.currency === 'KWD') { assert.match(result, /1\.001/, 'Original total retains three-decimal currency precision'); assert.match(result, /~SGD\$2\.00/, 'SGD comparison always rounds to two decimals'); }
    }
    const fxBefore=JSON.stringify(stay.cost);
    const previousFx=ctx.hotelExchangeRates;
    const jpyCost={currency:'JPY',totalMinor:901,travellers:2,nights:1};
    ctx.hotelExchangeRates=null;
    assert.match(ctx.stayCost(jpyCost), language==='en'?/SGD estimate missing/:/新币估算缺失/, 'Missing FX must never show yen as the nightly SGD amount');
    assert.match(ctx.stayCost(stay.cost), /SGD\$250\.00/, 'SGD source needs no exchange service');
    ctx.hotelExchangeRates=ctx.decodeHotelExchangeRates({amount:1,base:'SGD',date:'2099-01-01',rates:{JPY:100}});
    assert.match(ctx.stayCost(jpyCost), /1 SGD = 100 JPY/, 'Approximate conversion retains its dated rate in the cost field tooltip');
    for(const rate of [0,-1,NaN,Infinity,'100'])assert.throws(()=>ctx.decodeHotelExchangeRates({amount:1,base:'SGD',date:'2099-01-01',rates:{JPY:rate}}));
    assert.equal(JSON.stringify(stay.cost),fxBefore,'Display conversion does not rewrite source costs or expenditure');
    ctx.hotelExchangeRates=previousFx;
    assert.equal(ctx.stayCost({ ...stay.cost, currency: 'ZZZ' }), '', 'Never render an unsupported currency');
    assert.equal(ctx.stayFor({ ...day, lodging: '示例酒店 — 已预付' }).name, 'Example Hotel', 'Translated display names retain the original stay identity');
  }
  ctx.document.documentElement.lang = 'en';
  assert.doesNotMatch(html, /text-transform\s*:\s*uppercase/i, 'Ordinary UI must never force uppercase typography');
  assert.doesNotMatch(html,/\.overview-row\s+span\s*\{[^}]*display\s*:\s*block/,'Overview block layout must not leak into nested hotel statuses and separator dots');
  assert.match(html,/\.overview-row>span\{display:block/,'Only outer overview columns receive the block reset');
  assert.match(html,/\.overview-row \.overnight-meta \.stay-status\{display:inline-flex;[^}]*align-items:center/,'Night count and payment status stay aligned together');
  assert.match(html,/\.overnight-meta \.stay-status,\.overnight-meta \.stay-count,\.overnight-meta \.weather-summary\{[^}]*white-space:nowrap/,'Temperature and hotel state never split across lines');
  assert.match(html,/\.overview-row \.overnight-meta \.stay-name\{flex:0 1 auto;white-space:nowrap/,'Hotel name never expands away from its adjacent night count, and can shrink for weather');
  assert.match(html,/\.overnight-meta \.night-label\{[^}]*flex:0 1 auto;/,'Hotel, night count and temperature form one left-aligned group without flexible empty space');

  for (const [status, label] of [['NOT BOOKED', 'Not booked'], ['SHORTLISTED', 'Shortlisted'], ['CONFIRMED · PREPAID', 'Prepaid']]) {
    day.lodging = 'Example Hotel — ' + status;
    const original = JSON.stringify(day);
    const markup = ctx.accommodationCards();
    assert.ok(markup.includes(label), 'Recorded booking state remains visible in sentence case');
    assert.doesNotMatch(markup, /NOT BOOKED|SHORTLISTED|CONFIRMED|PREPAID/);
    assert.match(markup, /1 night/);
    assert.equal(JSON.stringify(day), original, 'Presentation never rewrites the source state');
  }
  for(const [source,label] of [['PAY AT PROPERTY','Pay at hotel'],['PAY AT CHECKOUT','Pay at checkout'],['POST-PAID','Pay at hotel']]){
    day.lodging='Example Hotel — '+source;
    for(const markup of [ctx.stayWidget(day,ctx.overnightLabel(0,{showAmenities:true})),ctx.accommodationCards(),ctx.hotelCard(hotel)]){
      assert.doesNotMatch(markup.slice(0,markup.indexOf('</summary>')),/Pay at hotel|Pay at checkout/);
      assert.ok(markup.includes('· '+label),'Other recorded payment states follow the same cost-line rule');
    }
  }
  day.lodging='Example Hotel — PREPAID';
  assert.match(html,/\.stay-cost\{[^}]*white-space:normal/,'Longer cost/payment lines wrap naturally instead of scrolling');
  assert.match(html,/\.stay-cost \.stay-payment\{[^}]*white-space:nowrap/,'Payment label stays together when it wraps');
  assert.equal(ctx.stayName({ displayName: 'JI Hotel · TBC' }), 'JI Hotel · To confirm');
  stay.displayName=['Example Hotel · TBC','示例酒店 · 待确认'];
  for(const language of ['en','zh-Hans']){
    ctx.document.documentElement.lang=language;
    const label=ctx.overnightLabel(0,{overview:true});
    assert.doesNotMatch(label,/To confirm|待确认|TBC|Prepaid|Shortlisted/);
    assert.ok(label.includes(language==='en'?'Example Hotel':'示例酒店'));
  }
  delete stay.displayName;

  assert.equal(ctx.stayDisplayLabel('JI Hotel · SGD · ZZ101 · CONFIRMED'), 'JI Hotel · SGD · ZZ101 · Confirmed');
  ctx.document.documentElement.lang = 'zh-Hans';
  assert.equal(ctx.stayDisplayLabel('已确认 · 已预付'), '已确认 · 已预付');
  day.lodging = 'Example Hotel — PREPAID';
  // Replacing the shared component must affect every public accommodation entry
  // point. A bespoke template in any of these paths fails this regression.
  const calls = [];
  ctx.accommodationWidget = (record, headline, options = {}) => {
    calls.push({ record, headline, context: options.context ?? 'day' });
    return 'SHARED-ACCOMMODATION-COMPONENT';
  };
  assert.equal(ctx.stayWidget(day, 'Daily heading'), 'SHARED-ACCOMMODATION-COMPONENT');
  assert.equal(ctx.hotelCard(hotel), 'SHARED-ACCOMMODATION-COMPONENT');
  assert.match(ctx.accommodationCards(), /SHARED-ACCOMMODATION-COMPONENT/);
  assert.deepEqual(calls.map(call => call.context), ['day', 'standalone', 'bookings']);
  assert.ok(calls.every(call => call.record.name === 'Example Hotel' && call.headline), 'Every entry point passes its stay and summary to the shared component');
  assert.equal(JSON.stringify(tripData), before, 'Hotel display preserves source data');
  console.log('Shared collapsed hotel details, bilingual names, one cost line above addresses, amenities and useful booking conditions passed.');
}

function checkAirlinePassengerStandard() {
  const travellers = [
    { en: 'Example <A>', zh: '示例<甲>', bookingCode: 'SYNTHETIC', seat: '19D', cabin: 'Business Class (X)', ticket: 'https://example.org/ticket?a=1&b=2' },
    { en: 'Example B', zh: '示例乙', bookingCode: 'synthetic', seat: '12 A', cabin: 'Economy H' },
    { en: 'Example C', zh: '示例丙', bookingCode: 'SYNTHETIC', cabin: 'Premium Economy' },
    { en: 'Example D', zh: '示例丁', bookingCode: 'SYNTHETIC', seat: '3F' },
    { en: 'Example E', zh: '示例戊', bookingCode: 'SYNTHETIC', cabin: 'Unconfirmed' }
  ].map(person => Object.freeze({ ...person, baggage: 'PRIVATE BAGGAGE', status: 'PRIVATE STATUS', fareClass: 'PRIVATE FARE' }));
  const flights = ['ZZ101', 'YY202', 'XX303'].map((number, index) => Object.freeze({
    number, date: '2099-01-0' + (index + 1), route: 'Origin → Destination', routeZh: '起点 → 终点',
    time: '07:00–11:40', travellers: Object.freeze([...travellers])
  }));
  const tripData = { sections: { bookings: { flights: Object.freeze(flights) } } };
  const before = JSON.stringify(tripData);
  const ctx = renderer(['flightCards', 'flightPassenger', 'flightCabin', 'flightHeading', 'flightTime', 'formatTimes', 'lineIcon', 'documentLink', 'externalUrl'], { tripData, panel: { addEventListener: () => {} } });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    assert.notEqual(ctx.lineIcon('seat'), ctx.lineIcon('cabin'), 'Seat and class must have distinct icons');
    const cabinIcons=[['Economy H','cabin-economy'],['经济舱','cabin-economy'],['Premium Economy','cabin-premium'],['豪华经济舱','cabin-premium'],['Business Class (X)','cabin-business'],['商务舱','cabin-business'],['First','cabin-first'],['头等舱','cabin-first'],['Suites','cabin-suite'],['套房','cabin-suite'],['','cabin'],['Unconfirmed','cabin']];
    for(const [value,icon]of cabinIcons){assert.equal(ctx.flightCabinIcon(value),icon);assert.doesNotMatch(ctx.lineIcon(icon),/undefined/);}
    const glyphs=['cabin-economy','cabin-premium','cabin-business','cabin-first','cabin-suite','cabin','seat'].map(icon=>ctx.lineIcon(icon));
    assert.equal(new Set(glyphs).size,glyphs.length,'Cabin tiers and seat numbers use distinct shapes, independent of color');
    for (const date of [undefined, ...flights.map(flight => flight.date)]) {
      const output = ctx.flightCards(date);
      const count = date ? 1 : flights.length;
      const rows = [...output.matchAll(/<div class="flight-passenger">([\s\S]*?)<\/div>/g)].map(match => match[1]);
      assert.equal(rows.length, count * travellers.length, 'Every carrier uses passenger rows in both views');
      assert.equal((output.match(/<strong aria-label=/g) ?? []).length, count, 'Reference appears once per booking group');
      assert.doesNotMatch(output, /flight-seat-note|Seats not on file|Some seats not on file|尚未收录座位|部分座位尚未收录/, 'Per-passenger missing indicators replace the redundant flight-wide notice');
      for (let index = 0; index < rows.length; index++) {
        const row = rows[index], person = travellers[index % travellers.length];
        const name = language === 'en' ? person.en : person.zh;
        assert.ok(row.startsWith('<strong>' + name.replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</strong>'), 'Name comes first and is escaped');
        const slots = [...row.matchAll(/class="(flight-seat|flight-cabin|action)"/g)].map(match => match[1]);
        const expected = ['flight-seat','flight-cabin','action'];
        if (person.seat) {
          assert.ok(row.includes(ctx.lineIcon('seat') + person.seat.replace(/^(\d+)\s*([A-Z])$/i, '$1 $2') + '</button>'), 'Recorded seat has its icon, readable spacing and consistent button');
        }
        if (index % travellers.length < 3) {
          const label = (language === 'en' ? ['Biz', 'Eco', 'Prem'] : ['商务舱', '经济舱', '豪华经济舱'])[index % travellers.length];
          assert.ok(row.includes(ctx.lineIcon(['cabin-business','cabin-economy','cabin-premium'][index % travellers.length]) + label + '</span>'), 'Each recorded class has its own icon and short label');
        }
        if (person.ticket) {
          assert.match(row, /href="https:\/\/example.org\/ticket\?a=1&amp;b=2"/);
          assert.ok(row.includes((language === 'en' ? 'E-ticket' : '电子机票') + '</a>'), 'Ticket remains a working action');
          assert.ok(row.indexOf('class="action"')<row.indexOf('class="flight-checkin-control"'),'E-ticket precedes Check in');
        }
        assert.deepEqual(slots, expected, 'Name, seat, class, ticket slots remain present and ordered for every passenger');
        const missingFields=Number(!person.seat)+Number(index%travellers.length>=3);
        assert.equal((row.match(/class="flight-missing"/g)??[]).length,missingFields);
        assert.ok(row.includes(ctx.lineIcon('seat'))&&row.includes(ctx.lineIcon(index%travellers.length<3?['cabin-business','cabin-economy','cabin-premium'][index%travellers.length]:'cabin')),'Both distinct icons remain when fields are missing');
        if(missingFields)assert.ok(row.includes(language==='en'?'Missing':'缺失'));
        if(!person.ticket){
          assert.match(row,/<button type="button" class="action" data-missing="true" disabled aria-label=/);
          assert.doesNotMatch(row, /href=/, 'Missing ticket is never a fake or empty link');
          assert.ok(row.includes((language==='en'?'E-ticket':'电子机票')+'</button>'));
          assert.ok(row.indexOf('class="action"')<row.indexOf('class="flight-checkin-control"'));
        }else assert.doesNotMatch(row,/data-missing="true"/);

      }
      assert.doesNotMatch(output, /PRIVATE|\(X\)|Economy H|Business Class|Unconfirmed/, 'Source-only metadata and fare codes never leak');
      for (const flight of flights) assert.equal(output.includes(flight.number), !date || flight.date === date, 'Day view only shows its own flights');
    }
  }
  assert.equal(JSON.stringify(tripData), before, 'Rendering preserves the complete immutable source');
  // A future trip must inherit the same row without destination/carrier setup.
  const combinations=Array.from({length:8},(_,mask)=>Object.freeze({
    id:'future-'+mask,en:'Future traveller '+mask,zh:'未来旅客'+mask,
    ...(mask&1?{seat:'7C'}:{}),...(mask&2?{cabin:'Business'}:{}),
    ...(mask&4?{ticket:'https://example.org/future-ticket-'+mask}: {})
  }));
  const futureTrip={sections:{bookings:{flights:[{number:'ZZ909',date:'2199-06-12',route:'New origin → New destination',routeZh:'新起点 → 新目的地',time:'08:00–10:00',travellers:combinations}]}}};
  const untouched=JSON.stringify(futureTrip);
  ctx.tripData=futureTrip;
  for(const language of ['en','zh-Hans']){
    ctx.document.documentElement.lang=language;
    for(const date of [undefined,'2199-06-12']){
      const cards=ctx.flightCards(date);
      assert.equal((cards.match(/class="flight-passengers"/g)??[]).length,1,'Passenger columns share one alignment grid per flight');
      const rows=[...cards.matchAll(/<div class="flight-passenger">([\s\S]*?)<\/div>/g)].map(match=>match[1]);
      assert.equal(rows.length,8);
      rows.forEach((row,mask)=>{
        assert.deepEqual([...row.matchAll(/class="(flight-seat|flight-cabin|action)"/g)].map(match=>match[1]),['flight-seat','flight-cabin','action']);
        assert.equal((row.match(/class="flight-missing"/g)??[]).length,Number(!(mask&1))+Number(!(mask&2)));
        assert.equal((row.match(/data-missing="true" disabled/g)??[]).length,Number(!(mask&4)));
      });
      assert.doesNotMatch(cards,/Seats not on file|Some seats not on file|尚未收录座位|部分座位尚未收录/);
    }
  }
  assert.equal(JSON.stringify(futureTrip),untouched);
  const calls=[];
  ctx.flightPassenger=person=>{calls.push(person.id);return 'SHARED-FLIGHT-PASSENGER';};
  assert.equal((ctx.flightCards().match(/SHARED-FLIGHT-PASSENGER/g)??[]).length,8,'Future trips delegate every passenger to the approved component');
  assert.deepEqual(calls,combinations.map(person=>person.id));
  assert.match(html,/\.flight-missing\{[^}]*border:1px dotted[^}]*border-radius:999px/,'Missing values retain the dotted capsule');
  assert.match(html,/\.flight-passenger \.action\[data-missing\]\{[^}]*border:1px dotted/,'Missing tickets retain the dotted button outline');
  assert.match(html,/\.flight-passengers\{[^}]*grid-template-columns:minmax\(0,1fr\) repeat\(4,max-content\)/,'Names can wrap while seat, cabin, ticket and Check in columns stay aligned');
  assert.match(html,/\.flight-passengers \.flight-party\{[^}]*grid-template-columns:subgrid/,'Booking groups share the same passenger column widths');
  assert.match(html,/\.flight-passengers \.flight-passenger\{[^}]*grid-template-columns:subgrid/,'Passenger rows inherit the flight-wide columns');
  console.log('All-airline passenger standard passed in day and Bookings views, both languages, with missing and mixed classes.');
}

function checkFlightSeatPopup() {
 const flight={number:'ZZ404',date:'2199-03-05',route:'Origin → Destination',routeZh:'起点 → 终点',aircraftLayout:{seatGroups:[['A','B','C'],['D','E','F']]},travellers:[
  {id:'unmatched-id',portrait:'prepared-face',en:'Example A',zh:'示例甲',seat:'17D',cabin:'Business'},
  {en:'Example B',zh:'示例乙',seat:'17A',cabin:'Business'},
  {en:'Example C',zh:'示例丙',seat:'18D',cabin:'Business'},
  {en:'Example <D>',zh:'示例<丁>',cabin:'Business'}
 ]};
 const tripData={images:{'prepared-face':{path:'/images/example/portrait.webp',alt:['Prepared portrait','已准备头像']}},sections:{overview:{participants:[]},bookings:{flights:[flight]}}},before=JSON.stringify(tripData);
 const dialogs=[];let focusCount=0;
 const doc={documentElement:{lang:'en'},activeElement:{focus(){focusCount++;}},body:{append(dialog){dialogs.push(dialog);}},createElement(tag){
  assert.equal(tag,'dialog');const events={},closeButton={};
  return {events,closeButton,attributes:{},setAttribute(name,value){this.attributes[name]=value;},
   querySelector(){return {addEventListener(type,fn){closeButton[type]=fn;}};},
   addEventListener(type,fn){events[type]=fn;},showModal(){this.open=true;},close(){this.open=false;events.close();},remove(){this.removed=true;},
   getBoundingClientRect(){return {left:10,right:200,top:10,bottom:200};}};
 }};
 const ctx=renderer(['flightSeatContent','openFlightSeats','flightCabin'],{tripData,document:doc});
 for(const language of ['en','zh-Hans']){
  doc.documentElement.lang=language;
  const content=ctx.flightSeatContent(flight,0);
  const routeFixture={...flight,route:'Origin (T1) -> Destination (T2)',routeZh:'起点（T1）飞往终点（T2）',departureTerminal:'1'};
  const routeBefore=JSON.stringify(routeFixture),normalized=ctx.flightSeatContent(routeFixture,0);
  assert.ok(normalized.includes(language==='en'?'Origin (T1) → Destination (T2)':'起点 (T1) → 终点 (T2)'),'Seat popup uses the same route/terminal format as flight cards');
  const addedTerminal=ctx.flightSeatContent({...flight,route:'Origin → Destination',routeZh:'起点飞终点',departureTerminal:'3'},0);
  assert.ok(addedTerminal.includes(language==='en'?'Origin (T3) → Destination':'起点 (T3) → 终点'),'Recorded departure terminal is shown consistently in seat popup');
  assert.equal(JSON.stringify(routeFixture),routeBefore,'Seat popup route formatting never changes the flight record');
  assert.ok(content.indexOf('data-seat="17A"')<content.indexOf('data-seat="17D"'),'Source groups determine seat order');
  assert.ok(content.indexOf('data-seat="17F"')<content.indexOf('data-seat="18A"'),'Only assigned row numbers are expanded');
  assert.equal((content.match(/class="seat-person is-assigned"/g)??[]).length,3);
  assert.equal((content.match(/class="seat-person is-unassigned"/g)??[]).length,9);
  assert.equal((content.match(/class="seat-aisle"/g)??[]).length,2,'Each recorded row has its supplied aisle');
  assert.ok(content.includes('/images/example/portrait.webp'),'Explicit portrait survives unmatched participant ID');
  const reordered=ctx.flightSeatContent({...flight,aircraftLayout:{seatGroups:[['F','D','E'],['C','A','B']]}},0);
  const positions=['17F','17D','17E','17C','17A','17B'].map(seat=>reordered.indexOf('data-seat="'+seat+'"'));
  assert.ok(positions.every((position,index)=>position>=0&&(!index||position>positions[index-1])),'Preserve exact group and letter order; never alphabetically infer a layout');
  assert.doesNotMatch(content,/Boeing|Airbus|1-2-1|bookingCode|href=|aisle positions unverified|Available|空座/,'No inferred aircraft, availability, booking or ticket data');
  assert.ok(content.includes(language==='en'?'Aisle':'过道'));
  ctx.openFlightSeats(0,0);let dialog=dialogs.at(-1);
  assert.equal(dialog.open,true);assert.equal(dialog.attributes['aria-labelledby'],'flight-seats-title');
  dialog.closeButton.click();assert.equal(dialog.removed,true);assert.equal(dialog.open,false);
  ctx.openFlightSeats(0,0);dialog=dialogs.at(-1);
  dialog.events.click({target:dialog,clientX:50,clientY:50});assert.equal(dialog.open,true,'Clicking dialog padding does not dismiss it');
  dialog.events.click({target:dialog,clientX:0,clientY:0});assert.equal(dialog.removed,true,'Backdrop closes the popup');
 }
 const previousCount=dialogs.length;ctx.openFlightSeats(999);assert.equal(dialogs.length,previousCount);
 assert.equal(focusCount,4,'Closing returns focus to the trigger');
 assert.equal(JSON.stringify(tripData),before,'Seat popup never changes source assignments');
 // Leslie's reusable Scoot SIN–PEN rule applies across trips/dates and connections.
 for(const route of ['Singapore → Penang','Penang → Singapore (T1)','SIN -> PEN','PEN → SIN'])for(const scope of [undefined,'pre-trip','post-trip']){
  const scoot={...flight,number:'TR424',route,scope,aircraftLayout:undefined},original=JSON.stringify(scoot);
  for(const language of ['en','zh-Hans']){
   doc.documentElement.lang=language;const content=ctx.flightSeatContent(scoot,0);
   for(const seat of ['17A','17B','17C','17D','17E','17F'])assert.ok(content.includes('data-seat="'+seat+'"'));
   assert.equal((content.match(/class="seat-aisle"/g)??[]).length,2);
   assert.ok(content.indexOf('data-seat="17C"')<content.indexOf('class="seat-aisle"')&&content.indexOf('class="seat-aisle"')<content.indexOf('data-seat="17D"'),'Aisle separates C and D');
  }
  assert.equal(JSON.stringify(scoot),original,'Reusable layout leaves source assignments and metadata untouched');
 }
 for(const flightOverride of [{number:'SQ138',route:'Singapore → Penang'},{number:'TR174',route:'Singapore → Fuzhou'},{number:'TR424',route:'Singapore → Penang → Bangkok'}]){
  assert.doesNotMatch(ctx.flightSeatContent({...flight,...flightOverride,aircraftLayout:undefined},0),/class="seat-layout"/,'Route rule never leaks to other airlines or routes');
 }
 const explicitScoot=ctx.flightSeatContent({...flight,number:'TR424',route:'Singapore → Penang',aircraftLayout:{seatGroups:[['F','D','E'],['C','A','B']]}},0);
 assert.ok(explicitScoot.indexOf('data-seat="17F"')<explicitScoot.indexOf('data-seat="17D"'),'Explicit prepared layout takes precedence over route default');
 assert.doesNotMatch(ctx.flightSeatContent({...flight,number:'TR424',route:'Singapore → Penang',aircraftLayout:undefined,travellers:[{en:'Example',seat:'17K'}]},0),/class="seat-layout"/,'Conflicting recorded letters cannot produce a misleading default diagram');
 const pending=ctx.flightSeatContent({...flight,travellers:[{en:'Example',cabin:'Business'}]},0);assert.equal(pending,'');
 for(const invalid of [{...flight,aircraftLayout:undefined},{...flight,scope:'pre-trip'},{...flight,aircraftLayout:{seatGroups:[['A'],['A']]}},{...flight,aircraftLayout:{...flight.aircraftLayout,unexpected:true}},{...flight,travellers:[{seat:'17D'},{seat:'17D'}]},{...flight,travellers:[{seat:'17K'}]}]){
  for(const language of ['en','zh-Hans']){
   doc.documentElement.lang=language;const fallback=ctx.flightSeatContent(invalid,0);
   assert.match(fallback,/class="seat-assignment-list"/,'Unknown layouts still show recorded assignments');
   assert.ok(fallback.includes(language==='en'?'layout not verified':'布局尚未核实'));
   assert.doesNotMatch(fallback,/class="seat-layout"|class="seat-aisle"|data-assigned=|data-seat=|href=/,'Fallback never invents geometry or exposes document links');
   for(const person of invalid.travellers.filter(person=>person.seat))assert.ok(fallback.includes(person.seat.replace(/^(\d+)([A-Z])$/,'$1 $2')));
  }
  tripData.sections.bookings.flights.push(invalid);const count=dialogs.length;ctx.openFlightSeats(tripData.sections.bookings.flights.length-1,0);assert.equal(dialogs.length,count+1);dialogs.at(-1).close();
 }
 tripData.sections.bookings.flights.splice(1);assert.equal(JSON.stringify(tripData),before);
 const mixed={...flight,travellers:[
  {en:'Business one',zh:'商务甲',seat:'3A',cabin:'Business Class (D)',bookingCode:'GROUP-A'},
  {en:'Economy one',zh:'经济甲',seat:'17A',cabin:'Economy (X)',bookingCode:'GROUP-B'},
  {en:'Business two',zh:'商务乙',seat:'3D',cabin:'商务舱',bookingCode:'GROUP-B'},
  {en:'Economy two',zh:'经济乙',seat:'17D',cabin:'Economy Y',bookingCode:'GROUP-A'},
  {en:'Unknown one',zh:'未知甲',seat:'18A',cabin:'Unverified fare'},
  {en:'Unknown two',zh:'未知乙',seat:'18D'}
 ]},mixedBefore=JSON.stringify(mixed);
 for(const language of ['en','zh-Hans']){
  doc.documentElement.lang=language;
  const business=ctx.flightSeatContent(mixed,0),economy=ctx.flightSeatContent(mixed,1),unknown=ctx.flightSeatContent(mixed,4);
  assert.equal(ctx.flightSeatContent(mixed,2),business,'Either Business seat opens the identical cabin summary across booking groups');
  assert.equal(ctx.flightSeatContent(mixed,3),economy,'Either Economy seat opens the identical cabin summary across booking groups');
  assert.equal(ctx.flightSeatContent(mixed,5),unknown,'Unknown labels remain together without borrowing a known cabin');
  for(const [content,names,otherNames]of [[business,['Business one','Business two'],['Economy one','Unknown one']],[economy,['Economy one','Economy two'],['Business one','Unknown one']],[unknown,['Unknown one','Unknown two'],['Business one','Economy one']]]){
   const localNames=name=>language==='en'?name:({'Business one':'商务甲','Business two':'商务乙','Economy one':'经济甲','Economy two':'经济乙','Unknown one':'未知甲','Unknown two':'未知乙'})[name];
   for(const name of names)assert.ok(content.includes(localNames(name)),'Selected cabin keeps its recorded passengers');
   for(const name of otherNames)assert.ok(!content.includes(localNames(name)),'Other cabin assignments stay outside this summary');
   assert.match(content,/class="seat-assignment-list"/);
   assert.doesNotMatch(content,/class="seat-layout"|class="seat-aisle"|data-seat=|data-assigned=/,'A flight-wide layout cannot claim cabin-specific geometry');
  }
  assert.ok(business.includes(language==='en'?' · Business':' · 商务舱'));assert.ok(economy.includes(language==='en'?' · Economy':' · 经济舱'));
  assert.doesNotMatch(business,/Class|\(D\)|GROUP-A|GROUP-B/);assert.doesNotMatch(economy,/\(X\)|Economy Y|GROUP-A|GROUP-B/);
  for(const invalidIndex of [-1,99,undefined,1.5])assert.equal(ctx.flightSeatContent(mixed,invalidIndex),'','Invalid passenger scope never falls back to another cabin');
 }
 assert.equal(JSON.stringify(mixed),mixedBefore,'Cabin grouping never mutates recorded cabins, passengers, layouts or booking groups');
 const mixedData={sections:{bookings:{flights:[{...flight,number:'ZZ403',travellers:[]},mixed]}}};
 const cardContext=renderer(['flightCards','flightPassenger','flightCabin','flightHeading','flightTime','formatTimes','lineIcon','documentLink','externalUrl'],{tripData:mixedData,panel:{addEventListener(){}}});
 for(const language of ['en','zh-Hans']){
  cardContext.document.documentElement.lang=language;
  for(const args of [[],[mixed.date],[mixed.date,mixed.number]]){
   const card=cardContext.flightCards(...args),indexes=[...card.matchAll(/data-seat-flight="1" data-seat-passenger="(\d+)"/g)].map(match=>Number(match[1]));
   assert.deepEqual(indexes,[0,3,1,2,4,5],'Day, filtered flight and Bookings views keep original passenger indexes after grouping by reference');
  }
 }
 tripData.sections.bookings.flights.push(mixed);ctx.openFlightSeats(1,1);assert.ok(dialogs.at(-1).innerHTML.includes('经济舱'));assert.ok(!dialogs.at(-1).innerHTML.includes('商务甲'));dialogs.at(-1).close();tripData.sections.bookings.flights.splice(1);
 const unknownAndKnown={...flight,travellers:[mixed.travellers[0],mixed.travellers[5]]};assert.equal(ctx.flightSeatLayout(unknownAndKnown),null,'An unknown cabin cannot inherit the known cabin layout');
 // Shared spacing now has token bounds and component bindings in check-design.cjs;
 // test-design.cjs proves both cramped and oversized regressions fail those contracts.
 console.log('Seat popups retain verified same-cabin geometry and source order, filter mixed cabins across booking groups, isolate unknown cabins, strip fare labels and preserve sources; unverified cabin/pre-trip diagrams stay hidden.');
}

function checkFlightFinanceAndJourneys() {
  const flight = { date: '2099-01-01', label: '1 January', number: 'SQ622', departureTerminal: '2',
    route: 'Singapore → Osaka Kansai', routeZh: '新加坡 → 大阪关西', time: '14:25–21:25',
    travellers: [
      { en: 'Synthetic Person A', zh: '示例甲', bookingCode: 'TEST-A', seat: '12A', ticket: 'https://example.org/synthetic-ticket' },
      { en: 'Synthetic Person B', zh: '示例乙', bookingCode: 'test-a', seat: '12B' },
      { en: 'Synthetic Person C', zh: '示例丙', bookingCode: 'TEST-B' }
    ] };
  const tripData = { sections: { bookings: { flights: [flight] }, finances: { currency: 'SGD', byCategory: { Flights: 300000, Activities: 15194 } } }, images: {} };
  const ctx = renderer(['flightCards', 'flightPassenger', 'flightCabin', 'flightHeading', 'flightTime', 'formatTimes', 'bookingFinances', 'journeyGroups', 'timelineMarker', 'timelineIcon', 'lineIcon', 'journeyMap', 'journeyReferenceLabel', 'readableParagraph', 'externalUrl'], {
    tripData, panel: { addEventListener: () => {} }, lineIcon: () => '', documentLink: (label, url) => url ? '<a href="'+url+'">'+label+'</a>' : '',
    mapsButton: (label, url) => '<a href="'+url+'">'+label+'</a>'
  });
  for (const lang of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = lang;
    const cards = ctx.flightCards();
    const headingFixture={number:'XY101',route:'Origin (T1) -> Destination (T2)',routeZh:'起点（T1）飞往终点（T2）',departureTerminal:'1'};
    const headingBefore=JSON.stringify(headingFixture);
    assert.equal(ctx.flightHeading(headingFixture),lang==='en'?'XY101 · Origin (T1) → Destination (T2)':'XY101 · 起点 (T1) → 终点 (T2)');
    assert.equal(ctx.flightHeading({...headingFixture,route:'Origin → Destination',routeZh:'起点飞终点',departureTerminal:'3'}),lang==='en'?'XY101 · Origin (T3) → Destination':'XY101 · 起点 (T3) → 终点');
    for(const departureTerminal of ['1A','International Terminal','国际航站楼']){
     const named={number:'XY101',route:'Origin -> Destination (T2)',routeZh:'起点飞往终点（T2）',departureTerminal},before=JSON.stringify(named),label=departureTerminal==='1A'?'T1A':departureTerminal;
     assert.equal(ctx.flightHeading(named),lang==='en'?'XY101 · Origin'+(departureTerminal==='1A'?' (T1A)':'')+' → Destination (T2)':'XY101 · 起点'+(departureTerminal==='1A'?' (T1A)':'')+' → 终点 (T2)');
     assert.doesNotMatch(ctx.flightHeading(named),/TInternational|T国际/);assert.equal(JSON.stringify(named),before);
     const headingContext=renderer(['flightCards','flightPassenger','flightCabin','flightHeading','flightTime','formatTimes','lineIcon','externalUrl'],{tripData:{sections:{bookings:{flights:[{...flight,...named}]}}},panel:{addEventListener(){}},documentLink:()=>''},lang);
     const headingMarkup=headingContext.flightCards();assert.ok(headingMarkup.includes(ctx.flightHeading(named)),'Shared flight disclosure uses the compact heading and preserves the full terminal in details');assert.doesNotMatch(headingMarkup,/TInternational|T国际/);assert.ok(headingMarkup.includes(label),'Full terminal information remains in the widget');

     const existing={...named,route:'Origin ('+label+') -> Destination',routeZh:'起点（'+label+'）飞往终点'};
     assert.equal(ctx.flightRoute(existing).split(label).length-1,1,'Recorded terminal already beside origin appears once');
    }
    for(const terminal of ['2','T2','Terminal 2'])assert.equal(ctx.flightHeading({...headingFixture,route:'Origin → Destination',routeZh:'起点飞往终点',departureTerminal:terminal}),lang==='en'?'XY101 · Origin (T2) → Destination':'XY101 · 起点 (T2) → 终点','Recorded numbered terminal formats share one compact label');
    const genericTerminal={...flight,number:'XY202',route:'Origin (International Terminal) → Destination (International Terminal)',routeZh:'起点（国际航站楼）飞往终点（国际航站楼）',departureTerminal:'International Terminal'};
    const genericContext=renderer(['flightCards','flightPassenger','flightCabin','flightHeading','flightTime','formatTimes','lineIcon','externalUrl'],{tripData:{sections:{bookings:{flights:[genericTerminal]}}},panel:{addEventListener(){}},documentLink:()=>''},lang),genericMarkup=genericContext.flightCards();
    assert.equal(genericContext.flightHeading(genericTerminal),lang==='en'?'XY202 · Origin → Destination':'XY202 · 起点 → 终点');
    assert.match(genericMarkup,lang==='en'?/Departure terminal: International Terminal/:/出发航站楼: 国际航站楼/);assert.match(genericMarkup,lang==='en'?/Arrival terminal: International Terminal/:/抵达航站楼: 国际航站楼/);
    assert.equal(ctx.flightHeading({...headingFixture,route:'Origin → Destination',routeZh:'起点飞往终点',departureTerminal:undefined}),lang==='en'?'XY101 · Origin → Destination':'XY101 · 起点 → 终点','Never infer a missing terminal');
    assert.equal(JSON.stringify(headingFixture),headingBefore,'Heading formatting preserves prepared flight data');
    assert.match(cards, /<details class="travel-doc flight-card">/);
    assert.doesNotMatch(cards, /<details[^>]*\bopen/);
    assert.equal((cards.match(/class="flight-party"/g) ?? []).length, 2, 'Case-insensitive references group once');
    assert.match(cards, /12A/); assert.match(cards, /synthetic-ticket/);
    assert.match(cards, /T2/); assert.match(cards, lang === 'en' ? /02:25pm/ : /14:25/);
    const finance = ctx.bookingFinances();
    assert.match(finance, /S\$\s?3,151\.94/);
    assert.ok(finance.indexOf('finance-total') < finance.indexOf('finance-body'));
    assert.match(finance, /class="finance-ring"[^>]*><\/div>/, 'Donut has no center label');
    const financeSource=JSON.stringify(tripData.sections.finances);
    ctx.financeViews.set(undefined,{data:{currency:'SGD',byCategory:{Flights:10000,Activities:-2500}},revision:5,error:true});
    const directFinance=ctx.bookingFinances();
    assert.match(directFinance,/S\$\s?75\.00/,'Direct PRISM projection replaces stale source totals with signed refunds');
    assert.match(directFinance,lang==='en'?/refresh unavailable/:/刷新暂不可用/,'Retained totals disclose failed refresh in both languages');
    assert.equal(JSON.stringify(tripData.sections.finances),financeSource,'Direct projection never rewrites the itinerary source snapshot');
    ctx.financeViews.clear();
    const group = { id: 'outbound', placement: 'before', sourceOrder: 1, title: ['Hotel to garden', '酒店到花园'],
      legs: [{ from: ['Hotel', '酒店'], to: ['Station', '车站'], mode: ['Walk', '步行'], duration: ['~10 min', '约10分钟'], map: 'https://www.google.com/maps/' }] };
    assert.match(ctx.journeyGroups({ journey: [group] }, 'before', 1), /https:\/\/www.google.com\/maps\//);
    assert.match(ctx.journeyGroups({ journey: [group] }, 'before', 1), /class="journey-stop"/);
    assert.doesNotMatch(ctx.journeyGroups({ journey: [group] }, 'before', 1), /journey-time|Suggested start|建议出发/, 'Never invent a departure time when the Sheet has none');
    assert.equal(ctx.journeyGroups({ journey: [group] }, 'before', 2), '', 'Journey belongs only before its source stop');
    assert.equal(ctx.journeyGroups({}, 'start'), '');
  }
  ctx.document.documentElement.lang = 'en';
  assert.match(ctx.flightCards(), /SQ622 · Singapore \(T2\) → Osaka Kansai/);
  flight.travellers.forEach(person => { person.cabin = 'Economy (X)'; person.baggage = '30 kg'; person.status = 'Confirmed'; });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const output = ctx.flightCards();
    assert.equal((output.match(language === 'en' ? />Eco<\/span>/g : />经济舱<\/span>/g) ?? []).length, 3, 'Cabin appears in each passenger row');
    assert.equal((output.match(/class="flight-cabin"[^>]*><svg/g) ?? []).length, 3, 'Each cabin label has its own class icon');
    for (const reference of output.matchAll(/<div class="flight-party"><p>([\s\S]*?)<\/p>/g)) {
      assert.doesNotMatch(reference[1], /flight-cabin/, 'Booking reference line contains no shared class label');
    }
    assert.match(output, /<\/svg>12 A<\/button>/, 'Seat number and letter have readable display spacing');
    assert.doesNotMatch(output, /\(X\)|30 kg|Confirmed|Baggage|行李|Status|状态/, 'Fare code, baggage and status remain hidden');
    assert.equal((output.match(/class="flight-missing"/g) ?? []).length, 1, 'Missing seat stays beside its passenger with its icon');
    assert.doesNotMatch(output,/flight-seat-note/);
    assert.match(output, /12A/); assert.match(output, /12B/); assert.match(output, /synthetic-ticket/);
  }
  flight.travellers[1].cabin = 'Business';
  const sourceMetadata = JSON.stringify(flight);
  ctx.document.documentElement.lang = 'en';
  const mixed = ctx.flightCards();
  assert.match(mixed, /Business/); assert.match(mixed, /Economy/);
  assert.doesNotMatch(mixed, /\(X\)|30 kg|Confirmed/, 'Mixed cabins retain only the generic class label');
  flight.travellers[1].cabin = undefined;
  assert.equal(ctx.flightCabin(undefined), '', 'Never infer an unrecorded cabin');
  assert.doesNotMatch(ctx.flightCards(), /Business/, 'A passenger without a recorded class does not inherit it from the group');
  flight.travellers[1].cabin = 'Business';
  assert.equal(JSON.stringify(flight), sourceMetadata, 'Display filtering preserves complete source records');
  flight.travellers = [{ cabin: 'Economy', baggage: '30 kg', status: 'Confirmed' }];
  assert.match(ctx.flightCards(), /flight-summary/, 'Hidden metadata alone must not create a blank passenger row');
  flight.travellers = [{}];
  const summary = ctx.flightCards();
  assert.match(summary, /flight-summary/); assert.doesNotMatch(summary, /<details|<summary/);
  delete flight.travellers;
  assert.doesNotMatch(ctx.flightCards(), /<details/);
  assert.match(html, /\.overview-row \.row-copy\{min-width:0;overflow:hidden\}/);
  assert.match(html, /\.day-summary\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/);
  assert.match(html, /\.finance-total\{[^}]*white-space:nowrap/);
  console.log('Synthetic SQ622 disclosure, empty flight summary, bilingual finance, overview ellipsis and journey anchoring passed.');
}

function checkJourneyTimelineAndGuideSources() {
  const day = { date: '2099-01-01', stops: [{ title: ['Temple', '寺庙'] }, { title: ['Lunch', '午餐'] }] };
  const group = { id: 'outbound', placement: 'before', sourceOrder: 1, title: ['Hotel to temple', '酒店到寺庙'], suggestedStart: '07:00',
    legs: [{ from: ['Hotel', '酒店'], to: ['Temple', '寺庙'], mode: ['Walk', '步行'], duration: ['~10 min', '约10分钟'], map: 'https://www.google.com/maps/' }] };
  const route = { journey: [group], stops: [{ sourceOrder: 1 }, { sourceOrder: 1, title: ['Museum', '博物馆'], leg: {} }, { sourceOrder: 2 }] };
  const tripData = { sections: { route: { [day.date]: route } }, schedules: {}, images: {} };
  const ctx = renderer(['routeStop', 'timelineMarker', 'timelineIcon', 'lineIcon', 'bookedFlightForStop', 'bookedHotelForStop', 'journeyGroups', 'timelineMarker', 'timelineIcon', 'lineIcon', 'journeyMap', 'journeyReferenceLabel', 'readableParagraph', 'externalUrl', 'formatTimes',
    'attractionGuide', 'guideSection', 'highlightCards', 'guideList', 'guideGallery', 'guideShops', 'guideRestaurants',
    'practicalInfo', 'guideAlternative', 'guidePrice'], {
    tripData, walkingDetails: () => '', routeLeg: leg => leg ? '<div>INTRA-ATTRACTION-LEG</div>' : '',
    timedStop: (title, time, content) => '<article>'+title+content+'</article>', mapsButton: (label, url) => '<a class="test-map-action" href="'+url+'">'+label+'</a>', documentLink: () => '<a>Action</a>',
    sourceLinks: () => { throw Error('Attraction guide must not render source lists'); }
  });
  for (const lang of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = lang;
    const out = route.stops.map((stop, index) => ctx.routeStop(stop, index, day)).join('');
    assert.equal((out.match(/class="journey-group"/g) ?? []).length, 1, 'Split source cards show the transport once');
    assert.equal((out.match(/class="journey-stop has-suggested-start"/g) ?? []).length, 1, 'Travel gets a single timeline anchor before its activity');
    assert.match(out, lang === 'en' ? /07:00am/ : /07:00/);
    assert.doesNotMatch(out, /Suggested start|建议出发/);
    assert.ok(out.indexOf('journey-time') < out.indexOf('journey-group'), 'Suggested departure precedes the travel disclosure');
    assert.ok(out.indexOf('journey-group') < out.indexOf('<article>'));
    assert.match(out, /INTRA-ATTRACTION-LEG/, 'Keep the existing walk between split attraction cards');
    const guide = ctx.attractionGuide({ about: ['Temple', '寺庙'], sources: ['https://example.org/guide'],
      source: 'https://example.org/temple',
      highlights: [{ label: ['Museum originals', '馆内原件'], description: ['Original bronze phoenixes', '铜凤凰原件'], source: 'https://example.org/museum' }],
      visitorInfo: { source: 'https://example.org/access', notes: ['Check hours', '核对时间'] },
      bookingInfo: { source: 'https://example.org/booking' },
      alternative: { name: ['Alternative house', '备选民居'], reason: ['Closed Wednesday', '周三关闭'], source: 'https://example.org/house' },
      restaurants: [{ name: ['Dinner', '晚餐'], website: 'https://example.org/dinner', maps: 'https://www.google.com/maps/' }]
    });
    assert.doesNotMatch(guide, /Sources|资料来源|Photo pending|Photo unavailable/);
    assert.match(guide, lang === 'en' ? /Original bronze phoenixes/ : /铜凤凰原件/);
  }
  console.log('Split-source journey chronology retains internal legs; all nested guide source lists are hidden in both languages.');
}

function checkContinuousJourney() {
  const direction = (origin, destination, mode) => {
    const url = new URL('https://www.google.com/maps/dir/');
    for (const [key, value] of Object.entries({ api: '1', origin, destination, travelmode: mode })) url.searchParams.set(key, value);
    return url.href;
  };
  const group = { id: 'outbound', placement: 'before', sourceOrder: 1, title: ['Hotel to garden', '酒店到花园'],
    note: ['Check the timetable.', '请核对时刻表。'], legs: [
      { from: ['Example Hotel', '示例酒店'], to: ['First Station', '第一站'], mode: ['Walk', '步行'], duration: ['~10 min', '约10分钟'], map: direction('Example Hotel', 'First Station', 'walking') },
      { from: ['First Station', '第一站'], to: ['Last Station', '末站'], mode: ['Train', '列车'], duration: ['~30 min + wait', '约30分钟，另加候车'], map: direction('First Station', 'Last Station', 'transit') },
      { from: ['Last Station', '末站'], to: ['Example Garden', '示例花园'], mode: ['Walk', '步行'], duration: ['~10 min', '约10分钟'], map: direction('Last Station', 'Example Garden', 'walking'), note: ['Use the north exit.', '请从北出口出站。'] }
    ] };
  const original = JSON.stringify(group);
  const ctx = renderer(['journeyGroups', 'timedStop', 'activityIcon', 'timelineMarker', 'timelineIcon', 'lineIcon', 'journeyMap', 'journeyReferenceLabel', 'readableParagraph', 'externalUrl', 'formatTimes'], {
    image:()=>'',mapsButton: (label, href) => '<a class="primary-journey-map" href="'+href+'">'+label+'</a>'
  });
  const url = new URL(ctx.journeyMap(group));
  assert.equal(url.searchParams.get('origin'), 'Example Hotel');
  assert.equal(url.searchParams.get('destination'), 'Example Garden');
  assert.equal(url.searchParams.get('travelmode'), 'transit');
  assert.equal(url.searchParams.has('waypoints'), false, 'Google Maps transit directions do not support forcing intermediate waypoints');
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const rendered = ctx.journeyGroups({ journey: [group] }, 'before', 1);
    const extra='<p>'+ (language==='en'?'Drop bags and rest.':'寄存行李并休息。')+'</p>';
    const withNote=ctx.journeyGroups({journey:[group,{...group,id:'second'}]},'before',1,extra);
    assert.equal(withNote.split(extra).length-1,1,'Supplemental transfer instructions appear once even with several journey groups');
    assert.ok(withNote.indexOf(extra)>withNote.indexOf('<details class="journey-group">'));
    assert.ok(withNote.indexOf(extra)<withNote.indexOf('data-journey-stage="second"'),'Instructions stay inside the first source journey before the next journey begins');
    assert.equal((rendered.match(/class="primary-journey-map"/g) ?? []).length, 1, 'One primary map action for a continuous journey');
    assert.equal((rendered.match(/data-journey-stage="outbound"/g) ?? []).length, 3, 'Every actual transfer has its own location header');
    assert.match(rendered, /<details class="journey-map-references"><summary>/, 'Individual maps are secondary and closed by default');
    assert.doesNotMatch(rendered, /Map for this leg|这一段地图/);
    for (const leg of group.legs) assert.ok(rendered.includes(leg.map.replaceAll('&', '&amp;')), 'Preserve every original map reference');
    assert.doesNotMatch(rendered, /Google Maps may suggest different services|Google 地图可能推荐不同班次/);
    assert.match(rendered, language === 'en' ? /Use the north exit/ : /请从北出口出站/);
  }
  const single={id:'single',placement:'before',sourceOrder:1,suggestedStart:'12:25',title:['Airport T2 → Example Hotel','机场T2 → 示例酒店'],legs:[{from:['Example Airport T2','示例机场T2'],to:['Example Hotel','示例酒店'],mode:['DiDi / private car','滴滴／专车'],duration:['~20 min','约20分钟'],note:['Exit 30 → P2 pickup','30号出口 → P2上车区'],map:'https://uri.amap.com/search?keyword=example'}]};
  const singleBefore=JSON.stringify(single);
  for(const language of ['en','zh-Hans']){
    ctx.document.documentElement.lang=language;
    const out=ctx.journeyGroups({journey:[single]},'before',1);
    assert.match(out,/<ul class="journey-steps single-journey-leg">/);
    assert.doesNotMatch(out,/Suggested start|建议出发|private car|专车/);
    assert.doesNotMatch(out,/class="journey-path"/,'Identifying endpoints shown in the header are not repeated as a loose line');
    assert.match(out,/datetime="12:25"/);
    assert.match(out,/30.*P2/);
    assert.ok(out.includes(single.legs[0].map));
    const distinct={...single,title:['Lunch → Garden','午餐 → 花园']};
    assert.ok(ctx.journeyGroups({journey:[distinct]},'before',1).includes('>'+ctx.widgetHeading(single.legs[0].from[language==='en'?0:1]+' → '+single.legs[0].to[language==='en'?0:1])+'</summary>'),'Actual endpoints replace unrelated activity labels');
  }
  assert.equal(JSON.stringify(single),singleBefore);
  assert.equal(JSON.stringify(group), original, 'Presentation must not rewrite the saved journey');
  const staged={...group,suggestedStart:'10:15',title:['Hill → hotel bags → station → train boarding','山丘 → 酒店取行李 → 车站 → 列车上车']};
  const stagedBefore=JSON.stringify(staged);
  for(const language of ['en','zh-Hans']){
    ctx.document.documentElement.lang=language;
    const extra='<p>Retained transfer instruction</p>',rendered=ctx.journeyGroups({journey:[staged]},'before',1,extra);
    assert.equal((rendered.match(/data-journey-stage="outbound"/g)??[]).length,3,'Named stages have separate cards');
    assert.equal((rendered.match(/<details class="journey-group">/g)??[]).length,3);
    for(const leg of staged.legs){const label=ctx.widgetHeading(leg.from[language==='en'?0:1]+' → '+leg.to[language==='en'?0:1]);assert.ok(rendered.includes('>'+label.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</summary>'),'Actual prepared route endpoints replace activity stage labels');}
    assert.ok(!rendered.includes('<summary>'+staged.title[language==='en'?0:1]+'</summary>'),'No combined chain card remains');
    assert.equal((rendered.match(/datetime="10:15"/g)??[]).length,1,'Only the existing departure time is displayed');
    assert.equal((rendered.match(/class="primary-journey-map"/g)??[]).length,1,'Combined directions remain one action');
    assert.equal((rendered.match(/class="journey-path"/g)??[]).length,0,'Full source endpoints in the heading are not repeated as loose body lines');
    for(const leg of staged.legs)assert.ok(rendered.includes((leg.to[language==='en'?0:1]||leg.to).replaceAll('&','&amp;')),'Complete source endpoints remain accessible');
    assert.equal(rendered.split(extra).length-1,1,'Supplemental instructions remain once');
    assert.equal(rendered.split(staged.note[language==='en'?0:1]).length-1,1,'Original journey notes remain once');
    for(const leg of staged.legs)assert.ok(rendered.includes(leg.map.replaceAll('&','&amp;')),'Stage cards preserve every map reference');
    const unmatched={...staged,title:['Hill → station','山丘 → 车站']};
    assert.equal((ctx.journeyGroups({journey:[unmatched]},'before',1).match(/<details class="journey-group">/g)??[]).length,3,'Incomplete aggregate titles never hide actual transfer locations');
  }
  assert.equal(JSON.stringify(staged),stagedBefore,'Stage cards preserve the scheduling journey and source');
  assert.equal(new URL(ctx.journeyMap({ legs: [group.legs[0]] })).searchParams.get('travelmode'), 'walking');
  const search = { ...group, legs: [{ ...group.legs[0], map: 'https://uri.amap.com/search?keyword=example' }] };
  assert.equal(ctx.journeyMap(search), null, 'Never manufacture a combined verified route from an Amap search');
  ctx.document.documentElement.lang = 'en';
  assert.match(ctx.journeyGroups({ journey: [search] }, 'before', 1), /class="primary-journey-map"[^>]*>Destination search/);
  ctx.document.documentElement.lang = 'zh-Hans';
  assert.match(ctx.journeyGroups({ journey: [search] }, 'before', 1), /class="primary-journey-map"[^>]*>目的地搜索/);
  assert.equal(ctx.journeyMap({ legs: [{ ...group.legs[0], map: 'https://www.google.com/maps/' }] }), null);
  const afterLunch={...group,meals:[{id:'meal-before',kind:'lunch',placement:'before',title:['Lunch near the hotel','酒店附近午餐'],timing:{start:'13:00',minutes:60}}]};
  const retained=JSON.stringify(afterLunch);
  for(const language of ['en','zh-Hans']){
    ctx.document.documentElement.lang=language;
    const rendered=ctx.journeyGroups({journey:[afterLunch]},'before',1);
    const heading=language==='en'?'Example Hotel → First Station':'示例酒店 → 第一站';
    assert.ok(rendered.includes('>'+heading+'</summary>'),'Meal activity never replaces the actual transport origin');
    assert.ok(rendered.includes(language==='en'?'Example Hotel → First Station':'示例酒店 → 第一站'),'The first displayed leg keeps the real prepared origin');
    const mealHeading='<h3>'+(language==='en'?'Lunch near the hotel':'酒店附近午餐')+'</h3>';
    assert.ok(rendered.indexOf(mealHeading)>=0&&rendered.indexOf(mealHeading)<rendered.indexOf('>'+heading+'</summary>'),'Named lunch renders before the onward journey');
    assert.doesNotMatch(rendered,/>Route<|>全程</,'Do not claim hotel-based directions are from an unselected restaurant');
    assert.equal((rendered.match(/class="primary-journey-map"/g)??[]).length,3,'Each retained reference uses the shared directions action');
    assert.ok(rendered.includes(language==='en'?'Map from Example Hotel':'地图起点：示例酒店'),'Retained directions disclose their actual prepared origin');
    assert.ok(rendered.includes(language==='en'?'Last Station → Example Garden':'末站 → 示例花园'),'Later legs keep their prepared origins');
  }
  assert.equal(JSON.stringify(afterLunch),retained,'Meal-aware labels preserve source records and map references');
  console.log('Continuous journeys use one end-to-end map action, retain transfer references, and keep Amap destination searches labelled.');
}

// Optional confirmed-flight checklist notes and booking windows have no empty slot.
for(const language of ['en','zh-Hans']){
 const ctx=renderer(['bookingRequirementDetails','bookingDate','readableParagraph','formatTimes'],{tripData:{sections:{bookingChecklist:{}}},documentLink:()=>'',guideRestaurants:()=>''},language);
 const item={id:'confirmed-flight',name:['Flight','航班'],status:'confirmed'},before=JSON.stringify(item);
 const out=ctx.bookingRequirementDetails(item,{kind:'flight',flight:{travellers:[]},items:[item]});assert.doesNotMatch(out,/Missing|缺失|undefined|null|Expected opening|Booking opens|预计开售|开售时间|<p>\s*<\/p>/);assert.equal(JSON.stringify(item),before);
}

// Missing prepared journey maps use one compact, noninteractive shared indicator.
for(const missingMap of [undefined,'']){
 const leg={map:missingMap,from:['Hotel','酒店'],to:['Garden','花园'],mode:['Walking','步行'],duration:['10 min','10分钟']};
 const single={id:'missing-map',placement:'start',title:['Hotel → Garden','酒店 → 花园'],legs:[leg]};
 const staged={...single,title:['Hotel → Garden → Station','酒店 → 花园 → 车站'],legs:[leg,{from:['Garden','花园'],to:['Station','车站'],mode:leg.mode,duration:leg.duration,map:'https://www.google.com/maps/dir/?api=1&origin=Garden&destination=Station&travelmode=walking'}]};
 const ordinary={...staged,title:['Transfer','接驳']},source=JSON.stringify([single,staged,ordinary]);
 const functions=['mapsButton','journeyGroups','journeyMap','journeyReferenceLabel','lineIcon','timelineMarker','timelineIcon','readableParagraph','externalUrl','formatTimes'];
 for(const language of ['en','zh-Hans'])for(const trip of ['japan','china','penang7']){
  const ctx=renderer(functions,{activeTrip:{key:trip}},language),marker=language==='en'?'Map · Missing':'地图 · 缺失';
  for(const group of [single,staged,ordinary]){
   const out=ctx.journeyGroups({journey:[group]},'start');assert.match(out,/class="flight-missing"/);assert.equal(out.split(marker).length-1,1,'One marker per missing leg');assert.doesNotMatch(out,/href=["'](?:#|undefined|null)["']|<a[^>]*>[^<]*Missing/,'Missing maps never become links');
   if(group!==single)assert(out.includes('origin=Garden&amp;destination=Station'),'Known leg maps retain their exact URL');
  }
  assert.equal(ctx.mapsButton('Unused missing label',undefined),'<span class="flight-missing">'+marker+'</span>');
  // The reference path is defensive even if an aggregate map is supplied later.
  ctx.journeyMap=()=> 'https://www.google.com/maps/dir/?api=1&origin=Hotel&destination=Station&travelmode=walking';
  const refs=ctx.journeyGroups({journey:[ordinary]},'start');assert.match(refs,/journey-map-references/);assert.equal(refs.split(marker).length-1,1);assert.doesNotMatch(refs,/href=["'](?:#|undefined|null)["']/);
  const valid=ctx.mapsButton('Directions','https://uri.amap.com/search?keyword=Garden');assert.match(valid,/<a class="action external-route compact-row"/);assert.match(valid,/href="https:\/\/uri.amap.com\/search\?keyword=Garden"/);assert.doesNotMatch(valid,/flight-missing/);
 }
 assert.equal(JSON.stringify([single,staged,ordinary]),source,'Map rendering preserves absent/blank source values and all existing legs');
 console.log('Absent/blank journey maps render compact bilingual missing markers across trips, stages and references, without placeholder links.');
}

// Unknown prepared travel keeps genuine source absence and explicit shared markers.
for(const missingKeys of [['mode'],['duration'],['mode','duration']]){
 const leg={from:['Example Temple','示例寺庙'],to:['Example Waterfront','示例海滨'],mode:['Walk','步行'],duration:['~10 min','约10分钟'],note:['The connecting route needs checking.','接驳路线待核实。']};
 for(const key of missingKeys)delete leg[key];
 const known={from:leg.to,to:['Example Hotel','示例酒店'],mode:['Taxi','出租车'],duration:['~15 min','约15分钟'],map:'https://uri.amap.com/search?keyword=ExampleHotel'};
 const single={id:'unknown-travel',placement:'start',title:['Example Temple → Example Waterfront','示例寺庙 → 示例海滨'],legs:[leg]};
 const staged={...single,title:['Example Temple → Example Waterfront → Example Hotel','示例寺庙 → 示例海滨 → 示例酒店'],legs:[leg,known]};
 const grouped={...staged,title:['Return journey','返程']},before=JSON.stringify([single,staged,grouped]);
 const functions=['mapsButton','journeyGroups','journeyMap','journeyReferenceLabel','lineIcon','timelineMarker','timelineIcon','readableParagraph','externalUrl','formatTimes'];
 for(const language of ['en','zh-Hans'])for(const trip of ['japan','china','penang7']){
  const ctx=renderer(functions,{activeTrip:{key:trip}},language);
  for(const group of [single,staged,grouped]){
   const out=ctx.journeyGroups({journey:[group],scheduleAdjusted:true},'start');
   for(const [key,label]of [['mode',language==='en'?'Transport · Missing':'交通方式 · 缺失'],['duration',language==='en'?'Duration · Missing':'用时 · 缺失']])assert.equal(out.split(label).length-1,missingKeys.includes(key)?1:0,'Every genuinely absent field has one labelled marker');
   assert.equal(out.split(language==='en'?'Map · Missing':'地图 · 缺失').length-1,1);
   assert.match(out,/class="flight-missing"/);assert.doesNotMatch(out,/<strong>\s*<\/strong>|href=["'](?:#|undefined|null)["']/);
   assert.ok(out.includes(leg.note[language==='en'?0:1]),'The concrete source explanation remains visible in the disclosure');
   if(group!==single){assert.ok(out.includes(known.map),'Known map references survive');assert.ok(out.includes(known.duration[language==='en'?0:1]),'Known travel details stay intact');}
  }
 }
 assert.equal(JSON.stringify([single,staged,grouped]),before,'Missing UI markers never populate the source');
}

function checkDatePaging() {
  for (const language of ['en', 'zh-Hans']) {
    const buttons = [];
    let focused, selected;
    const controls = {
      children: buttons,
      replaceChildren: () => { buttons.length = 0; },
      append: button => buttons.push(button),
      get firstElementChild() { return buttons[0]; },
      get lastElementChild() { return buttons.at(-1); },
      get childElementCount() { return buttons.length; },
      querySelector: () => buttons.find(button => button.attributes['aria-current'] === 'date')
    };
    const ctx = renderer(['updateDayNavigation'], {
      controls, dateNav: { hidden: true }, datePageSize: 5,
      trip: Array.from({ length: 23 }, (_, index) => ({ index })),
      dayDate: day => ({ weekday: 'Example', date: String(day.index + 1) }),
      show: index => { selected = index; ctx.updateDayNavigation(index); }
    }, language);
    ctx.document.createElement = () => ({
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(event, callback) { this[event] = callback; },
      focus() { focused = this; }
    });
    const dates = () => buttons.slice(1, -1).map(button => Number(button.innerHTML.match(/<strong>(\d+)<\/strong>/)[1]));
    ctx.updateDayNavigation(0);
    assert.deepEqual(dates(), [1, 2, 3, 4, 5]);
    assert.equal(buttons[0].disabled, true);
    assert.equal(buttons.at(-1).attributes['aria-label'], language === 'en' ? 'Next page of dates' : '下一页日期');
    for (let page = 1; page <= 4; page++) buttons.at(-1).click();
    assert.deepEqual(dates(), [19, 20, 21, 22, 23], 'The final page fills all five slots and ends beside the next arrow');
    assert.equal(selected, undefined, 'Paging dates must not change the open itinerary');
    assert.equal(buttons.at(-1).disabled, true);
    assert.equal(focused, buttons[1], 'At the last page, focus moves from the disabled arrow to a date');
    buttons[1].click();
    assert.equal(selected,18,'An overlapping date opens its exact itinerary');
    assert.deepEqual(dates(),[19,20,21,22,23],'Selecting an overlapping date retains the visible page');
    assert.equal(focused.attributes['aria-current'],'date');
    buttons[0].click();
    assert.deepEqual(dates(), [16, 17, 18, 19, 20], 'Left arrow moves back one full page');
    assert.equal(buttons[0].attributes['aria-label'], language === 'en' ? 'Previous page of dates' : '上一页日期');
    buttons[3].click();
    assert.equal(selected, 17, 'Tapping a visible date opens that exact itinerary');
    assert.equal(focused.attributes['aria-current'], 'date');
    ctx.updateDayNavigation(0);
    assert.equal(buttons[1].attributes['aria-current'], 'date');
    for(const length of [1,3,5,6,8,10,11,23]) {
      ctx.trip=Array.from({length},(_,index)=>({index}));
      ctx.updateDayNavigation(length-1);
      const expected=Array.from({length:Math.min(5,length)},(_,index)=>Math.max(1,length-4)+index);
      assert.deepEqual(dates(),expected,'Final window stays full for trip length '+length);
      assert.equal(buttons.at(-1).disabled,true);
      assert.equal(buttons[0].disabled,length<=5);
      assert.equal(buttons.at(-2).attributes['aria-current'],'date');
      const lastPage=Math.ceil(length/5)-1;
      for(let page=0;page<=lastPage;page++) {
        ctx.updateDayNavigation(0,page);
        assert.equal(dates().length,Math.min(5,length));
        assert.ok(dates().every(date=>date>=1&&date<=length));
        if(page===lastPage)assert.deepEqual(dates(),expected);
      }
    }
  }
  console.log('Date arrows page five dates without changing the itinerary; long-trip boundaries, date selection, focus and bilingual labels passed.');
}

function checkBrokenHighlightPhoto() {
  const handler = script.match(/panel\.addEventListener\('error',[\s\S]*?^\},true\);/m)?.[0];
  assert.ok(handler);
  let errorHandler, removed = false, textOnly = false;
  const card = { classList: { add: name => { assert.equal(name, 'text-only'); textOnly = true; } } };
  const img = { tagName: 'IMG', closest: selector => selector === '.highlight-card' ? card : null, remove: () => { removed = true; } };
  vm.runInNewContext(handler, { panel: { addEventListener: (type, callback, capture) => { assert.equal(type, 'error'); assert.equal(capture, true); errorHandler = callback; } } });
  errorHandler({ target: img });
  assert.ok(removed && textOnly, 'Broken highlight images become compact text; the label and description remain in the card');
  console.log('Broken highlight photographs fall back to text without a pending/unavailable box.');
}

function checkSingleFlightWidget() {
  const day = { date: '2099-01-01', stops: [{ title: ['ZZ101 Airport A → Airport B', 'ZZ101 机场甲 → 机场乙'],
    type: ['Flight', '航班'], time: '07:00–11:40', note: ['Parents connect the previous day.', '父母于前一天接驳。'] }] };
  const route = { stops: [{ sourceOrder: 1 }], journey: [] };
  const tripData = { days:[day], sections: { route: { [day.date]: route }, arrival:{}, bookings: { flights: [{ date: day.date, number: 'ZZ101' }] } }, schedules: {}, images: {} };
  const ctx = renderer(['flightCards','flightStopNotes','flightTimelineStop','routeStop', 'timelineMarker', 'timelineIcon', 'lineIcon', 'bookedFlightForStop', 'bookedHotelForStop', 'readableParagraph', 'formatTimes'], {
    tripData, translatedDay:day=>day,flightHeading:f=>f.number,flightTime:f=>f.date,journeyGroups: () => '', routeLeg: () => '', walkingDetails: () => '', attractionGuide: () => '',
    timedStop: title => '<details class="test-flight-stop">'+title+'</details>'
  });
  const before = JSON.stringify({ day, tripData });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const result = ctx.routeStop(route.stops[0], 0, day);
    assert.doesNotMatch(result, /test-flight-stop/);
    assert.match(result,/data-timeline-icon="flight"/);assert.equal((result.match(/flight-summary/g)??[]).length,1,'The canonical timeline position reuses the standard booked flight widget');
    assert.equal(ctx.flightCards(day.date,undefined,'',{excludeTimelineBound:true}),'','The top fallback omits flights already represented in the timeline');
    const card=ctx.flightCards(day.date,undefined,'',{includeStopNotes:true}),note=day.stops[0].note[language==='en'?0:1];
    assert.ok(card.includes('<p>'+note+'</p></article>'),'Unique supplementary notes belong inside the matching shared flight card');
    assert.equal(card.split(note).length-1,1,'Each supplementary note is displayed once');
    assert.doesNotMatch(ctx.flightCards(day.date),/Parents connect|父母于/,'Standalone booking rendering adds no day notes by default');
  }
  assert.equal(JSON.stringify({ day, tripData }), before, 'Display deduplication preserves source records');
  route.stops.push({sourceOrder:1});assert.equal(ctx.routeStop(route.stops[1],1,day),'','Repeated bindings never duplicate the flight');route.stops.pop();
  tripData.sections.arrival[day.date]={};assert.equal(ctx.routeStop(route.stops[0],0,day),'');assert.match(ctx.flightCards(day.date,undefined,'',{excludeTimelineBound:true}),/ZZ101/,'Dedicated arrival layouts retain their standard top flight fallback');delete tripData.sections.arrival[day.date];
  for (const change of [{ number: 'ZZ10' }, { number: 'ZZ101', date: '2099-01-02' }]) {
    Object.assign(tripData.sections.bookings.flights[0], { date: day.date, number: 'ZZ101' }, change);
    assert.match(ctx.routeStop(route.stops[0], 0, day), /test-flight-stop/, 'Different flights and dates keep their timeline cards');
  }
  tripData.sections.bookings.flights = [];
  assert.match(ctx.routeStop(route.stops[0], 0, day), /test-flight-stop/, 'Without a booking widget, keep the flight stop');
  console.log('Booked flights retain their chronological timeline position once; unique bilingual notes and source data retained; arrival/unmatched flights keep standard fallbacks.');
}

function checkTransferThenCheckIn() {
  const day = { date: '2099-01-01', stops: [
    { type: ['Transit (On Demand)', '交通'], title: ['Airport → hotel', '机场 → 酒店'], note: ['Drop bags and rest.', '寄存行李并休息。'] },
    { type: ['Accommodation', '住宿'], title: ['Hotel check-in', '酒店入住'], note: ['Hotel not booked.', '酒店尚未预订。'] }
  ] };
  const route = { stops: [{ sourceOrder: 1, estimatedSteps: 300, walkingEstimate: {} }, { sourceOrder: 2 }], journey: [{ placement: 'before', sourceOrder: 1 }] };
  const tripData = { sections: { route: { [day.date]: route } }, schedules: {}, images: {} };
  let hasJourney = true;
  const ctx = renderer(['routeStop', 'timelineMarker', 'timelineIcon', 'lineIcon', 'bookedFlightForStop', 'bookedHotelForStop', 'readableParagraph', 'formatTimes'], {
    tripData, journeyGroups: (_route, _placement, order, body) => hasJourney && order === 1 ? '<details>Taxi · ~50–75 min'+body+'</details>' : '',
    routeLeg: () => '', walkingDetails: info => info ? '<details>Walking and access</details>' : '', attractionGuide: () => '',
    timedStop: title => '<details class="test-stop">'+title+'</details>'
  });
  const before = JSON.stringify({ day, tripData });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const output = route.stops.map((stop, index) => ctx.routeStop(stop, index, day)).join('');
    assert.equal((output.match(/<details/g) ?? []).length, 2, 'Journey followed directly by check-in; no duplicate transfer or walking-estimate widget');
    assert.match(output, /Taxi · ~50–75 min/);
    assert.match(output, /Taxi · ~50–75 min<p>[\s\S]*?<\/p><\/details>/, 'Routine transfer instructions belong inside the journey disclosure');
    assert.doesNotMatch(output, /timeline-note/, 'Routine instructions never float between cards');
    assert.match(output, language === 'en' ? /Hotel check-in/ : /酒店入住/);
    assert.match(output, language === 'en' ? /Drop bags and rest/ : /寄存行李并休息/);
  }
  assert.equal(JSON.stringify({ day, tripData }), before);
  hasJourney = false;
  route.journey = [];
  assert.match(ctx.routeStop(route.stops[0], 0, day), /test-stop/, 'Transfers without a journey retain their card');
  console.log('Hotel arrival renders journey then check-in, retaining unique notes and source data; transfers without journeys remain visible.');
}

function checkBookingStateProse() {
  const source = { date: '2099-01-01', stops: [{ title: ['Example Hotel', '示例酒店'],
    type: ['Accommodation', '住宿'], time: ['Check-in', '入住'],
    note: ['NOT BOOKED · one night; elevator and two rooms. JI Hotel · SGD · ZZ101 · REF8Q', '尚未预订 · 一晚；需电梯及两间房。'] }] };
  const tripData = { sections: { route: {} }, schedules: {}, images: {} };
  const ctx = renderer(['routeStop', 'readableParagraph', 'formatTimes', 'bookedFlightForStop', 'bookedHotelForStop'], {
    tripData, journeyGroups: () => '', routeLeg: () => '', walkingDetails: () => '', attractionGuide: () => '',
    timedStop: (title, time, body) => '<details><summary>'+title+'</summary>'+body+'</details>'
  });
  const before = JSON.stringify(source);
  for (const lang of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = lang;
    const output = ctx.routeStop(source.stops[0], 0, source);
    assert.match(output, lang === 'en' ? /Not booked · one night; elevator and two rooms/ : /尚未预订 · 一晚/);
    assert.doesNotMatch(output, /NOT BOOKED/);
    if (lang === 'en') assert.match(output, /JI Hotel · SGD · ZZ101 · REF8Q/, 'Brands, currencies, flight numbers and references stay intact');
    for (const [raw, display] of [['NOT BOOKED','Not booked'], ['SHORTLISTED','Shortlisted'],
      ['PENDING','Pending'], ['CONFIRMED','Confirmed'], ['PREPAID','Prepaid']]) {
      assert.equal(ctx.readableParagraph([raw, '待确认']), '<p>'+(lang === 'en' ? display : '待确认')+'</p>');
    }
  }
  assert.equal(JSON.stringify(source), before, 'Sentence case is a display rule, never a source rewrite');
}

function checkSharedHotelArrival(){
 for(const variant of [
  {key:'Example Hotel Luggage Branch',title:'Hotel luggage drop'},
  {key:'Historic-area stay',title:'Example Hotel East Street',displayName:['Example Hotel East Street','示例东街酒店']},
  {key:'Example Hotel West Street',title:'Example Hotel West Street'},
  {key:'Example Station Hotel',title:'Example Station Hotel',bookingHotel:true}
 ]){
  const date='2099-01-01',stop={id:'example-checkin',title:variant.title,titleZh:'示例酒店抵达',type:'Accomodation',typeZh:'住宿',time:'13:20–13:30',note:'Store luggage; early access unconfirmed.',noteZh:'寄存行李；提前入住待确认。'};
  const day={date,lodging:variant.key+' · PREPAID',stops:[stop]},overlay={sourceId:stop.id,sourceOrder:1,timing:{start:'13:20',minutes:10}};
  const data={days:[day],sections:{stays:{[variant.key]:{displayName:variant.displayName,bookingHotel:variant.bookingHotel}},route:{[date]:{stops:[overlay],journey:[{placement:'end',suggestedArrival:'20:00'}]}}},images:{},schedules:{}};
  const ctx=renderer(['routeStop','timedStop','accommodationWidget','stayFor','stayName','overnightLabel','hotelEndpoint','stayWidget','timelineTime','timelineMarker','timelineIcon','lineIcon','formatTimes','readableParagraph','bookedFlightForStop','bookedHotelForStop'],{
   tripData:data,trip:[day],stayDetails:()=>'<p>Shared hotel details</p>',stayAmenities:()=>'',journeyGroups:()=>'',routeLeg:()=>'',walkingDetails:()=>'',attractionGuide:()=>'',image:()=>''
  });
  const before=JSON.stringify(data);
  for(const language of ['en','zh-Hans']){
   ctx.document.documentElement.lang=language;
   const localized=language==='en'?day:{...day,stops:[{...stop,title:stop.titleZh,type:stop.typeZh,note:stop.noteZh}]};
   const arrival=ctx.routeStop(overlay,0,localized),endpoint=ctx.hotelEndpoint(localized);
   assert.match(arrival,/class="day-overnight stay-widget"/,'All prepared hotel formats use the shared stay widget at arrival');
   assert.doesNotMatch(arrival,/class="timed-stop-card"/);
   assert.match(arrival,/datetime="13:20"/);
   assert.doesNotMatch(arrival,/stay-notes|stop-duration|10m|10分钟/,'Standard hotel arrival omits generic activity duration and notes controls');
   assert.doesNotMatch(arrival,/Store luggage; early access unconfirmed|寄存行李；提前入住待确认/,'Generic activity prose is not appended to the standard hotel widget');
   assert.match(endpoint,/class="day-overnight stay-widget"/,'Hotel return repeats the full standard hotel widget');
   assert.match(endpoint,/Shared hotel details/);assert.doesNotMatch(endpoint,/hotel-return-link/);
   assert.equal(ctx.dayStayForStop({...stop,title:'Unrelated Hotel',titleZh:'另一酒店',sourceOrder:undefined,id:undefined},day),null,'Do not guess a hotel from its type alone');
  }
  assert.equal(JSON.stringify(data),before,'Hotel presentation never rewrites prepared source');
  const noNotes=ctx.accommodationWidget(ctx.stayFor(day),'Example Hotel');
  assert.doesNotMatch(noNotes,/stay-notes/,'No empty note control or extra spacing for a hotel without activity guidance');
  data.sections.route[date].stops.push({...overlay,timing:{start:'14:00',minutes:10}});
  const repeat=ctx.routeStop(data.sections.route[date].stops[1],1,day);
  assert.match(repeat,/class="day-overnight stay-widget"/,'Repeated hotel visits reuse the full shared widget');
  assert.match(repeat,/Shared hotel details/);
  assert.doesNotMatch(repeat,/hotel-activity-reference|timed-stop-card|stay-notes|stop-duration/,'Repeated hotel visits keep the same standard presentation');

  data.sections.route[date].stops=[{...overlay,scheduleState:{skipped:true}}];
  assert.match(ctx.hotelEndpoint(day),/stay-widget/,'A skipped check-in leaves full hotel details available at the endpoint');
 }
}
checkSharedHotelArrival();

function checkIncrementalHotelAndWalking() {
  const day = { date: '2099-01-01', stops: [
    { title: ['Example Hotel / Station', '示例车站酒店'], type: ['Accommodation', '住宿'], time: ['Check-in', '入住'], note: ['Adjoining rooms pending.', '相邻房间待确认。'] },
    { title: ['Garden', '花园'], type: ['Visit', '游览'], time: '15:00', note: ['Quiet garden.', '安静的花园。'] }
  ] };
  const route = { stops: [{ sourceOrder: 1 }, { sourceOrder: 2, estimatedSteps: 2000, walkingEstimate: { distanceKm: 1.3, movingMinutes: 31 } }] };
  const hotel = { name: 'Example Hotel · Station', nameZh: '示例车站酒店', dates: [day.date] };
  const tripData = { sections: { route: { [day.date]: route }, bookings: { hotel } }, schedules: {}, images: {} };
  const ctx = renderer(['routeStop', 'timelineMarker', 'timelineIcon', 'lineIcon', 'bookedFlightForStop', 'bookedHotelForStop', 'readableParagraph', 'formatTimes'], {
    tripData, journeyGroups: () => '', routeLeg: () => '', walkingDetails: value => value ? '<details>Step-free entrance</details>' : '', attractionGuide: () => '',
    hotelCard: () => '<article class="test-hotel">Booking details</article>', stayFor: () => ({ name:'Example Hotel / Station', bookingHotel: true }),trip:[day],overnightLabel:()=> 'Example Hotel (1/1)',
    timedStop: (title, time, body,options) => '<details class="'+(options?.accommodation?'test-shared-stay':'test-stop')+'">'+title+body+'</details>'
  });
  const before = JSON.stringify({ day, tripData });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const hotelOutput = ctx.routeStop(route.stops[0], 0, day);
    assert.equal((hotelOutput.match(/test-hotel/g) ?? []).length, 1);
    assert.match(hotelOutput, /class="timed-stop stop"/, 'Hotel check-in uses the same timeline column as other stops');
    assert.doesNotMatch(hotelOutput, /test-stop/);
    assert.match(hotelOutput, language === 'en' ? /Adjoining rooms pending/ : /相邻房间待确认/);
    const garden = ctx.routeStop(route.stops[1], 1, day);
    assert.doesNotMatch(garden, /Step-free entrance|stop-steps/);
    route.stops[1].walking = { accessibility: ['Step-free entrance', '无台阶入口'] };
    assert.match(ctx.routeStop(route.stops[1], 1, day), /Step-free entrance/, 'Retain useful access details');
    delete route.stops[1].walking;
    assert.equal(ctx.bookedHotelForStop({ ...day.stops[0], title: ['Different Hotel', '另一酒店'] }, day.date), null);
    assert.equal(ctx.bookedHotelForStop(day.stops[0], '2099-01-02'), null);
    day.lodging = 'Example Hotel — PREPAID';
    const checkIn = ctx.routeStop(route.stops[0], 0, day);
    assert.doesNotMatch(checkIn, /test-hotel/, 'Linked booking details belong once at the overnight endpoint');
    assert.match(checkIn, /test-shared-stay/, 'First hotel arrival uses the shared stay component');
    assert.match(checkIn, language === 'en' ? /Adjoining rooms pending/ : /相邻房间待确认/);
    delete day.lodging;
  }
  assert.equal(JSON.stringify({ day, tripData }), before, 'Presentation keeps booking and walking records intact');
  console.log('Hotel check-in uses one booking card with incremental notes; repeated estimate-only disclosures omitted, practical access details preserved.');
}

function checkNaturalRecommendations() {
  const ctx = renderer(['dayRecommendation', 'formatTimes'], { sourceLinks: sources => sources?.length ? '<a href="https://example.org/operator">Operator</a>' : '' });
  const plan = { ahead: ['Take the short riverside loop.', '沿河短逛即可。'], behind: ['Rest if arrival runs late.', '抵达晚则休息。'],
    next: ['Confirm tomorrow’s departure station.', '确认明天的出发车站。'], sources: ['https://example.org/operator'] };
  const before = JSON.stringify(plan);
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const output = ctx.dayRecommendation({}, plan);
    assert.equal((output.match(/<li>/g) ?? []).length, 3);
    assert.doesNotMatch(output, /<dt>|<dd>|If you’re ahead|If you’re behind|Looking ahead|如果进度|下一步安排/);
    assert.match(output, language === 'en' ? /short riverside loop/ : /沿河短逛/);
    assert.match(output, /https:\/\/example.org\/operator/);
    assert.equal((ctx.dayRecommendation({}, { ahead: plan.ahead, behind: plan.ahead }).match(/<li>/g) ?? []).length, 1, 'Repeat advice once; do not fill a quota');
    assert.equal(ctx.dayRecommendation({}, {}), '');
    assert.equal((ctx.dayRecommendation({ recommendation: plan.ahead }).match(/<li>/g) ?? []).length, 1, 'Legacy bilingual notes also use natural bullets');
  }
  assert.equal(JSON.stringify(plan), before);
  console.log('Recommendations use natural bilingual bullets, preserve useful advice and sources, omit empty/repeated items and retain source fields.');
}

function checkCityGuide() {
  const ctx = renderer(['renderCityGuide', 'renderPlaceGuides', 'togglePlaceGuide', 'lineIcon', 'readableParagraph', 'guideList', 'sourceLinks', 'externalUrl', 'formatTimes']);
  const guide = { id: 'example-city', name: ['Example City', '示例城市'], overview: ['A river city.', '河畔城市。'],
    history: ['A trading port.', '贸易港口。'], culture: ['Local crafts.', '地方工艺。'], significance: ['Regional links.', '区域联系。'],
    knownFor: [['Markets', '市场']], facts: [['An old river port.', '古老河港。']],
    sources: [{url:'https://example.org/source',label:['City archive','城市档案']}] };
  const region = { ...guide, id:'example-region', name:['Example Region','示例地区'], icon:'overview' };
  const topic = { ...guide, id:'example-craft', name:['Local craft','本地工艺'], shortName:['Craft','工艺'], icon:'pottery' };
  const config = { cityGuide:guide, regionGuide:region, topicGuides:[topic] }, before=JSON.stringify(config);
  const extra = { ...guide, id:'example-food', name:['Local food','本地饮食'], icon:'food',
    overview:['A fourth prepared article.','第四篇已准备文章。'], history:['The recipe has a regional history.','食谱具有地方历史。'],
    culture:['Families share this dish.','家人共享这道菜。'], significance:['Its ingredients reflect the region.','食材体现当地特色。'],
    knownFor:[['A local recipe','当地食谱']], facts:[['Traditions vary between towns.','各城镇传统有所不同。']],
    sources:[{url:'https://example.org/food-history',label:['Food history','饮食历史']}] };
  const extraConfig={...config,topicGuides:[topic,extra]},extraBefore=JSON.stringify(extraConfig);
  assert.equal(ctx.renderPlaceGuides(undefined),''); assert.equal(ctx.renderCityGuide(undefined),'');
  for(const language of ['en','zh-Hans']) {
    ctx.document.documentElement.lang=language;
    const markup=ctx.renderPlaceGuides(config);
    assert.equal((markup.match(/class="place-guide-trigger"/g)??[]).length,3);
    assert.match(markup,/data-topic-icon="book"/,'Legacy topics retain a safe fallback');
    for(const icon of ['overview','pottery'])assert.ok(markup.includes('data-topic-icon="'+icon+'"'));
    for(const icon of ['globe','city','overview','flight','food','cup','train','boat','shopping','attraction','waves','landscape','flower','people','music','pottery','gear','loom','gift','house','mask']){
      const specific=ctx.renderPlaceGuides({cityGuide:{...guide,icon}});
      assert.ok(specific.includes(ctx.lineIcon(icon)),'Topic renders its chosen shared icon: '+icon);
      assert.doesNotMatch(specific,/undefined/);
    }
    assert.equal((markup.match(/class="city-guide-body"/g)??[]).length,3);
    assert.equal((markup.match(/aria-expanded="false"/g)??[]).length,3);
    assert.equal((markup.match(/role="region"[^>]* hidden/g)??[]).length,3);
    assert.ok(markup.lastIndexOf('</button>')<markup.indexOf('<section'), 'All controls precede every panel; expanding cannot insert text between buttons');
    assert.match(markup,language==='en'?/data-short-label="Craft">Craft<\/span>/:/data-short-label="工艺">工艺<\/span>/);
    assert.match(markup,language==='en'?/aria-label="Craft · Local craft"/:/aria-label="工艺 · 本地工艺"/);
    assert.doesNotMatch(markup,/>About |>认识/,'Topic buttons show the source topic name without a repeated prefix');
    for (const field of ['overview', 'history', 'culture', 'significance']) assert.ok(markup.includes(guide[field][language === 'en' ? 0 : 1]));
    for (const field of ['knownFor', 'facts']) assert.ok(markup.includes(guide[field][0][language === 'en' ? 0 : 1]));
    assert.match(markup,language==='en'?/<h4[^>]*>Local craft<\/h4>/:/<h4[^>]*>本地工艺<\/h4>/,'Expanded panel retains the complete topic title');
    assert.match(markup,/https:\/\/example.org\/source/);
    assert.match(ctx.renderPlaceGuides({cityGuide:{...guide,optional:true}}),language==='en'?/optional visit/:/可选行程/);
    assert.equal((ctx.renderPlaceGuides({regionGuide:region}).match(/class="place-guide-trigger"/g)??[]).length,1);
    ctx.tripData.sections.overview={quiz:{id:'example-quiz'}};
    const firstDay=ctx.renderPlaceGuides(config,{firstDay:true});
    assert.equal((firstDay.match(/data-launch-quiz/g)??[]).length,1);
    assert.equal(ctx.renderPlaceGuides(config,{lastDay:true}),firstDay,'Last day reuses the first-day quiz and two-reading row');
    assert.equal(ctx.renderPlaceGuides(config,{firstDay:true,lastDay:true}),firstDay,'A one-day trip has only one quiz button');
    assert.equal((firstDay.match(/ data-place-guide /g)??[]).length,2,'First day has two reading buttons');
    assert.ok(firstDay.indexOf('data-launch-quiz')<firstDay.indexOf(' data-place-guide '),'Quiz is the first button');
    assert.doesNotMatch(firstDay,/class="quiz-launch"/,'First day has no separate quiz widget');
    assert.match(firstDay,language==='en'?/>Start quiz<\/span>/:/>开始测验<\/span>/);
    assert.match(firstDay,/class="city-guide-extra"[^>]*aria-labelledby="place-guide-title-example-craft"/,'The third source article remains inside the second reading panel');
    for(const item of [guide,region,topic])assert.ok(firstDay.includes(item.name[language==='en'?0:1]),'All prepared reading content is retained');
    assert.equal((ctx.renderPlaceGuides(config).match(/ data-place-guide /g)??[]).length,3,'Later days keep three reading buttons');
    const assertExtraContent=output=>{
      const index=language==='en'?0:1;
      assert.match(output,/class="city-guide-extra"[^>]*id="place-guide-panel-example-food"/,'A fourth article remains an accessible inline region, not a fourth button');
      for(const field of ['name','overview','history','culture','significance'])assert.ok(output.includes(extra[field][index]),'Extra reading retains '+field+' in '+language);
      for(const field of ['knownFor','facts'])assert.ok(output.includes(extra[field][0][index]),'Extra reading retains '+field+' in '+language);
      assert.match(output,/https:\/\/example.org\/food-history/,'The additional article retains its own evidence link');
      assert.ok(output.lastIndexOf('</button>')<output.indexOf('<section'),'Extra readings never interrupt the controls');
      assert.doesNotMatch(output,/id="place-guide-trigger-example-food"/,'The fourth article does not create an unmatched or overflowing control');
    };
    const middleWithExtra=ctx.renderPlaceGuides(extraConfig);
    assert.equal((middleWithExtra.match(/ data-place-guide /g)??[]).length,3,'A normal day with four source articles still has exactly three reading buttons');
    assert.ok(middleWithExtra.indexOf('id="place-guide-panel-example-food"')>middleWithExtra.indexOf('id="place-guide-panel-example-craft"'),'Extra content follows the third article inside its panel');
    assertExtraContent(middleWithExtra);
    for(const boundary of [{firstDay:true},{lastDay:true}]){
      const boundaryWithExtra=ctx.renderPlaceGuides(extraConfig,boundary);
      assert.equal((boundaryWithExtra.match(/ data-place-guide /g)??[]).length,2,'A boundary day keeps two reading controls even with four source articles');
      assert.equal((boundaryWithExtra.match(/data-launch-quiz/g)??[]).length,1,'The boundary quiz retains its first control');
      for(const retained of [topic,extra])assert.ok(boundaryWithExtra.includes('class="city-guide-extra" id="place-guide-panel-'+retained.id+'"'),'Both additional boundary articles remain inline');
      assertExtraContent(boundaryWithExtra);
    }
    delete ctx.tripData.sections.overview.quiz;
    assert.equal((ctx.renderPlaceGuides(config,{firstDay:true}).match(/ data-place-guide /g)??[]).length,3,'Trips without a quiz retain every reading button');
    assert.equal((ctx.renderPlaceGuides(config,{lastDay:true}).match(/ data-place-guide /g)??[]).length,3,'Last-day no-quiz fallback retains the full reading row');
    for(const boundary of [{},{firstDay:true},{lastDay:true}]){
      const withoutQuiz=ctx.renderPlaceGuides(extraConfig,boundary);
      assert.equal((withoutQuiz.match(/ data-place-guide /g)??[]).length,3,'No-quiz fallback has three buttons and retains additional source articles');
      assert.doesNotMatch(withoutQuiz,/data-launch-quiz/);
      assertExtraContent(withoutQuiz);
    }
    assert.match(markup,/aria-controls="place-guide-panel-example-craft"/);
    assert.match(markup,/aria-labelledby="place-guide-trigger-example-craft"/);
    assert.doesNotMatch(markup,/<details class="city-guide"/, 'Expanded native details must not resize a button in the shared row');
    const panels=[guide,region,topic].map(item=>({id:'place-guide-panel-'+item.id,hidden:true}));
    const buttons=panels.map(item=>({attrs:{'aria-expanded':'false','aria-controls':item.id},
      getAttribute(key){return this.attrs[key]},setAttribute(key,value){this.attrs[key]=value},closest(){return root}}));
    const root={querySelectorAll:selector=>selector==='[data-place-guide]'?buttons:panels};
    ctx.togglePlaceGuide(buttons[1]); assert.equal(panels[1].hidden,false); assert.equal(buttons[1].attrs['aria-expanded'],'true');
    ctx.togglePlaceGuide(buttons[2]); assert.equal(panels[1].hidden,true); assert.equal(panels[2].hidden,false);
    assert.equal(buttons[1].attrs['aria-expanded'],'false');
    ctx.togglePlaceGuide(buttons[2]); assert.ok(panels.every(item=>item.hidden));
  }
  assert.equal(JSON.stringify(config),before);
  assert.equal(JSON.stringify(extraConfig),extraBefore,'Grouping additional reading articles never changes source content or ordering');
  ctx.document.documentElement.lang='en';
  assert.match(ctx.renderPlaceGuides({cityGuide:{...guide,name:['City <script>','示例城市']}}),/City &lt;script&gt;/);
  assert.match(sourceForFunction('show'), /renderPlaceGuides\(header,\{firstDay:/);
  assert.match(sourceForFunction('show'), /lastDay:day===trip\.length-1/,'The final itinerary day enables the shared quiz row');
  assert.match(sourceForFunction('show'), /fitPlaceGuideLabels\(panel\.querySelector/);
  assert.match(sourceForFunction('init'), /ResizeObserver/);
  checkFittingTopicLabels();
  assert.match(html,/\.place-guide-actions\{display:grid;grid-template-columns:repeat\(3,auto\)/);
  assert.match(html,/\.place-guide-trigger\{[^}]*min-width:0;[^}]*white-space:nowrap/);
  assert.doesNotMatch(html,/\.place-guide-actions\{[^}]*overflow/,'Topic rows cannot scroll or clip their contents');
  assert.doesNotMatch(html,/\.place-guides>\.city-guide\[open\]\{flex-basis:100%/);
  assert.match(script,/event.target.closest\('\[data-place-guide\]'\)/);
  console.log('Daily topics keep a stable button group before hidden full-width panels, one active panel, bilingual labels and source content; actual browser geometry remains separate.');
}


function checkFittingTopicLabels() {
  const ctx=renderer(['fitPlaceGuideLabels']);
  for(const pairs of [
    [['City','Example city'],['Food','Local food'],['Craft','Local craft']],
    [['城市','示例城市'],['美食','地方美食'],['工艺','本地工艺']]
  ]) {
    let available=60;
    const labels=pairs.map(([shortLabel,fullLabel])=>({dataset:{shortLabel,fullLabel},textContent:shortLabel}));
    const total=()=>labels.reduce((n,label)=>n+[...label.textContent].length*5+12,0);
    const row={get clientWidth(){return available},get scrollWidth(){return Math.max(available,total())},querySelectorAll:selector=>selector==='[data-topic-label]'?labels:buttons};
    const buttons=labels.map(label=>({get clientWidth(){return [...label.textContent].length*5+12},get scrollWidth(){return this.clientWidth}}));
    const compact=pairs.map(pair=>pair[0]),full=pairs.map(pair=>pair[1]);
    available=compact.reduce((n,label)=>n+[...label].length*5+12,0);
    ctx.fitPlaceGuideLabels(row);assert.deepEqual(labels.map(label=>label.textContent),compact);
    available=total()+1000;ctx.fitPlaceGuideLabels(row);assert.deepEqual(labels.map(label=>label.textContent),full,'Restore full source names when there is room');
    available=compact.reduce((n,label)=>n+[...label].length*5+12,0);
    ctx.fitPlaceGuideLabels(row);assert.deepEqual(labels.map(label=>label.textContent),compact,'Return to short source labels after narrowing');
    assert.ok(row.scrollWidth<=row.clientWidth,'Never retain an expansion that overflows the row');
    available+=([...(full[1])].length-[...(compact[1])].length)*5;
    ctx.fitPlaceGuideLabels(row);assert.ok(labels.some(label=>label.textContent===label.dataset.fullLabel),'Use spare room for a fuller label even if all full names cannot fit');
    assert.ok(row.scrollWidth<=row.clientWidth);
    available=1000;
    Object.defineProperty(buttons[0],'scrollWidth',{get(){return labels[0].textContent===full[0]?this.clientWidth+10:this.clientWidth}});
    ctx.fitPlaceGuideLabels(row);assert.equal(labels[0].textContent,compact[0],'Check individual button overflow as well as row overflow');
    available=0;ctx.fitPlaceGuideLabels(row);ctx.fitPlaceGuideLabels(null);
    assert.deepEqual(labels.map(label=>[label.dataset.shortLabel,label.dataset.fullLabel]),pairs,'Responsive fitting does not rewrite source labels');
  }
}

function checkAllDayTimelines() {
  const day = { date: '2099-01-01', summary: 'Example day', stops: [
    { title: ['Example garden', '示例花园'], type: ['Attraction', '景点'], time: '09:00', note: ['Garden visit.', '参观花园。'] }
  ] };
  const dinner = { intro: ['Choose one restaurant.', '选择一家餐厅。'], city: 'Example City', from: 'hotel',
    directionLabel: ['Directions', '路线'], groups: [[['Local food', '当地美食'], [
      { name: 'Example Restaurant', dish: ['Regional dish', '地方菜'], queue: ['Walk-in', '现场候位'], source: 'https://example.org/restaurant' }
    ]]] };
  const helpers = ['timedStop', 'timelineMarker', 'timelineIcon', 'activityIcon', 'lineIcon', 'formatTimes'];
  const ctx = renderer(['routePanel', 'dinnerOptions', ...helpers], {
    trip: [day], mapPanel: () => '', dailyWalking: () => '', image: () => '',
    routeStop: () => '<article data-stop="garden"></article>',
    hotelEndpoint: () => '<div class="hotel-endpoint">Example Hotel</div>',
    journeyGroups: (_route, placement) => '<div data-placement="'+placement+'"></div>',
    mapsDirections: () => 'https://example.org/map', point: () => [0, 0, 'Example Hotel'], externalUrl: url => url
  });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const out = ctx.routePanel({ stops: [{}], dinner }, day);
    const rail = out.match(/^<section class="day-timeline">([\s\S]*)<\/section>$/)?.[1];
    assert.ok(rail, 'One timeline encloses all start/activity/dinner/end content');
    assert.ok(rail.indexOf('data-placement="start"') < rail.indexOf('data-stop="garden"'));
    assert.ok(rail.indexOf('data-stop="garden"') < rail.indexOf('data-placement="dinner"'));
    assert.ok(rail.indexOf('data-placement="dinner"') < rail.indexOf('Example Restaurant'));
    assert.ok(rail.indexOf('Example Restaurant') < rail.indexOf('data-placement="end"'));
    assert.ok(rail.indexOf('data-placement="end"') < rail.indexOf('hotel-endpoint'), 'The final return leads to the hotel on the same rail');
    assert.match(rail, /class="timed-stop-card"/);
    assert.match(rail, /data-timeline-icon="food"/);
    assert.match(rail, /https:\/\/example.org\/restaurant/);
    assert.doesNotMatch(out, /Suggested dinner|建议晚餐时间|datetime=/, 'Do not invent a dinner time');
    const timed = ctx.routePanel({ stops: [{}], dinner: { ...dinner, suggestedStart: '18:30' } }, day);
    assert.equal((timed.match(/datetime="18:30"/g) ?? []).length, 1);
    assert.match(timed, language === 'en' ? /06:30pm/ : />18:30</);
    assert.match(timed, language === 'en' ? /Suggested dinner/ : /建议晚餐时间/);
    assert.match(timed, /data-timeline-icon="food"/);
  }
  const fallback = renderer(['simpleDay', 'routeStop', 'bookedFlightForStop', 'bookedHotelForStop', 'airportTransfer', 'transferDetail', 'readableParagraph', ...helpers], {
    trip: [day], tripData: { sections: { route: {}, arrival: {} }, schedules: {} }, translatedDay: value => value,
    image: () => '', mapPanel: () => '', dailyWalking: () => '', journeyGroups: () => '',
    hotelEndpoint: () => '<div class="hotel-endpoint">Example Hotel</div>',
    routeLeg: () => '', walkingDetails: () => '', attractionGuide: () => ''
  });
  for (const language of ['en', 'zh-Hans']) {
    fallback.document.documentElement.lang = language;
    const out = fallback.simpleDay(0);
    assert.match(out, /class="plain-timeline"/);
    assert.match(out, /class="timed-stop-card"/);
    assert.match(out, /data-timeline-icon="attraction"/);
    assert.match(out, /datetime="09:00"/);
    assert.match(out, /hotel-endpoint/);
    const arrival = fallback.airportTransfer({ start: ['Airport', '机场'], end: ['Example Hotel', '示例酒店'],
      note: ['Collect bags.', '领取行李。'], legs: [['train', ['Airport train', '机场列车'], ['To city', '前往市区'], ['Board here.', '在此上车。']]] });
    for (const icon of ['flight', 'train', 'bed']) assert.match(arrival, new RegExp('data-timeline-icon="'+icon+'"'));
  }
  console.log('All-day timeline covers start/dinner/end journeys, grouped meals, arrival transfers and days without route overlays.');
}

function checkHotelTimelineEndpoint() {
  const day = { date: '2099-01-01', lodging: 'Example Hotel' };
  let hasStay = true;
  const ctx = renderer(['hotelEndpoint', 'stayWidget', 'accommodationWidget', 'timelineMarker', 'lineIcon', 'airportTransfer', 'transferDetail', 'formatTimes'], {
    trip: [day], overnightLabel: () => hasStay ? 'Example Hotel (1/2)' : '',
    stayFor: () => ({ name: 'Example Hotel' }), stayDetails: () => '<a href="https://example.org/hotel">Hotel map</a>'
  });
  const before = JSON.stringify(day);
  assert.match(html, /\.hotel-endpoint>\.stay-widget>summary\{font-size:var\(--text-stop\)/, 'Hotel endpoint uses the shared activity heading scale');
  const endpoint = ctx.hotelEndpoint({ ...day });
  assert.equal((endpoint.match(/class="hotel-endpoint"/g) ?? []).length, 1);
  assert.match(endpoint, /data-timeline-icon="bed"/);
  assert.equal((endpoint.match(/class="day-overnight stay-widget"/g) ?? []).length, 1);
  assert.match(endpoint, /https:\/\/example.org\/hotel/);
  assert.doesNotMatch(endpoint, /Estimated hotel arrival|预计抵达酒店|datetime=/, 'Missing source times stay missing');
  ctx.tripData.sections.route[day.date] = { journey: [{ placement: 'end', suggestedArrival: '21:00' }] };
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    const timed = ctx.hotelEndpoint(day);
    assert.equal((timed.match(/datetime="21:00"/g) ?? []).length, 1);
    assert.match(timed, language === 'en' ? /09:00pm/ : />21:00</);
    assert.match(timed, language === 'en' ? /Estimated hotel arrival/ : /预计抵达酒店/);
    assert.match(timed, /data-timeline-icon="bed"/);
    assert.equal((timed.match(/class="day-overnight stay-widget"/g) ?? []).length, 1);
  }
  ctx.tripData.sections.route[day.date]={scheduleAdjusted:true,journey:[{placement:'end',suggestedStart:'20:30',note:['Arrival unverified.','抵达时间未核实。']}]};
  for(const language of ['en','zh-Hans']){
    ctx.document.documentElement.lang=language;
    const unknown=ctx.hotelEndpoint(day);
    assert.match(unknown,language==='en'?/Hotel arrival time missing/:/抵达酒店时间缺失/);
    assert.doesNotMatch(unknown,/datetime=|20:30/,'A departure clock never becomes a hotel arrival');
    assert.equal((unknown.match(/class="day-overnight stay-widget"/g)??[]).length,1,'Unknown arrival keeps the full hotel endpoint');
    ctx.tripData.sections.route[day.date].localDraft=true;
    assert.doesNotMatch(ctx.hotelEndpoint(day),/arrival time missing|抵达酒店时间缺失/,'Local drafts do not expose retained source timing as current');
    delete ctx.tripData.sections.route[day.date].localDraft;
  }
  ctx.document.documentElement.lang = 'en';
  const arrival = ctx.airportTransfer({ start: 'Airport', end: 'Example Hotel', legs: [], note: 'Arrival note.' }, day);
  assert.equal((arrival.match(/Example Hotel/g) ?? []).length, 1, 'Move the existing stay widget to the arrival endpoint without a duplicate hotel label');
  hasStay = false;
  assert.equal(ctx.hotelEndpoint(day), '', 'Do not invent an overnight stay on a departure day');
  assert.equal(ctx.hotelEndpoint({ date: '2099-01-02' }), '');
  assert.equal(JSON.stringify(day), before);
  console.log('The existing stay widget ends the timeline once, with a bed marker and preserved hotel links; no invented stays.');
}

function checkTimelineIcons() {
  const ctx = renderer(['timelineIcon', 'activityIcon', 'timelineMarker', 'lineIcon', 'timedStop', 'routeLeg', 'formatTimes'], {
    image: () => '', transportSteps: () => '', mapsButton: () => '', directions: () => '',
    point: () => [0, 0, 'Example', '示例']
  });
  for (const language of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = language;
    for (const [modes, expected] of [
      [[['Walk', '步行'], ['JR train', 'JR列车']], 'train'],
      [[['Walk', '步行'], ['Flight', '航班']], 'flight'],
      [[['Walk', '步行'], ['Ferry', '轮渡']], 'boat'],
      [[['Walk', '步行'], ['Bus', '巴士']], 'bus'],
      [[['Taxi', '出租车'], ['Walk', '步行']], 'car'],
      [[['Walk', '步行']], 'walk'], [[['Transport pending', '交通待定']], 'pin']
    ]) assert.equal(ctx.timelineIcon(modes), expected, 'Choose one main transport consistently in either language');
    for (const [category, expected] of [
      [['Attraction - Must do', '必游景点'], 'attraction'], [['Food', '美食'], 'food'],
      [['Shopping', '购物'], 'shopping'], [['Accomodation', '住宿'], 'bed'], [['Flight', '航班'], 'flight']
    ]) {
      const out = ctx.timedStop('Example stop', '09:00', '<p>Useful note.</p>', { type: category });
      assert.equal((out.match(/class="timeline-marker"/g) ?? []).length, 1);
      assert.match(out, new RegExp('data-timeline-icon="'+expected+'"'));
      assert.match(out, /<time class="rail-time" datetime="09:00">/);
    }
    const leg = ctx.routeLeg({ icons: ['walk', 'train'], title: ['Transfer', '接驳'], from: 'a', to: 'b' });
    assert.equal((leg.match(/<svg /g) ?? []).length, 1, 'Mixed transfer marker contains one symbol');
    assert.ok(leg.includes(ctx.lineIcon('train')));
  }
  console.log('Timeline markers show activity icons and one main transport; existing scheduled time pills remain intact.');
}

// Prepared endpoints expose only conservative per-stop navigation to the real
// scheduling editor. Public controls never write source or create a mock save.
{
 const endpoint='https://script.google.com/macros/s/synthetic-owner-editor-deployment/exec',date='2099-01-01';
 const stop={sourceId:'stable-stop-1',sourceOrder:1,type:['Attraction','景点'],title:['Retained garden','保留花园'],time:['15:00','15:00'],timing:{start:'15:00',minutes:30},photo:'photo',note:['Original note','原始备注']};
 const day={date,stops:[{id:stop.sourceId,type:'Attraction',title:'Retained garden'}]},data={days:[day],sections:{overview:{scheduleEditor:{endpoint}},route:{[date]:{stops:[stop]}}},images:{photo:{path:'/images/example.jpg'}},schedules:{}};
 for(const language of ['en','zh-Hans']){
  const ctx=renderer(['routeStop','timedStop','scheduleStopActions','activityIcon','lineIcon','timelineMarker','timelineIcon','formatTimes','readableParagraph','bookedFlightForStop','bookedHotelForStop'],{activeTrip:{key:'sample'},tripData:data,trip:[day],image:()=>'<img src="/images/example.jpg">',walkingDetails:()=>'',attractionGuide:(_guide,options)=>options.contextNote?'<p>'+options.contextNote[language==='en'?0:1]+'</p>':'',journeyGroups:()=>'',routeLeg:()=>''},language),before=JSON.stringify(data);
  const actions=ctx.scheduleStopActions(stop),links=['time','skip'].map(intent=>new URL(ctx.scheduleEditorUrl(stop.sourceId,intent)));
  assert.deepEqual(links.map(url=>url.searchParams.get('intent')),['time','skip']);
  for(const url of links){assert.equal(url.origin,'https://script.google.com');assert.equal(url.searchParams.get('trip'),'sample');assert.equal(url.searchParams.get('stop'),stop.sourceId);assert.equal(url.searchParams.get('lang'),language==='en'?'en':'zh');assert.equal(url.searchParams.has('date'),false);}
  assert.doesNotMatch(actions,/<a |target=|href=/);assert.match(actions,/aria-haspopup="dialog"/);assert.match(actions,/data-schedule-stop="stable-stop-1"/);assert.match(actions,language==='en'?/Change day or time/:/调整日期或时间/);assert.match(actions,language==='en'?/Skip for everyone/:/全组跳过/);
  assert.equal((actions.match(/<svg /g)||[]).length,2,'Editable attraction uses exactly pencil and X');assert.doesNotMatch(actions,/<\/svg>[^<]+<\/a>/,'Action labels stay accessible without visible text');
  const active=ctx.routeStop(stop,0,day);assert.match(active,/class="schedule-card(?: attraction-style)?"/);assert.ok(active.indexOf('schedule-stop-tools')<active.indexOf('<details class="timed-stop-card">'),'Inset controls are siblings before the disclosure, not nested in its summary');assert.match(active,/Original note|原始备注/);
  const staticCard=ctx.routeStop({...stop,note:['','']},0,day);assert.match(staticCard,/<div class="timed-stop-card"><div class="timed-stop-header compact-row">/);assert.ok(staticCard.indexOf('schedule-stop-tools')<staticCard.indexOf('<div class="timed-stop-card">'));assert.match(staticCard,/data-schedule-intent="time"/);assert.match(staticCard,/data-schedule-intent="skip"/);assert.doesNotMatch(staticCard,/<details|<summary/);
  const skipped=ctx.routeStop({...stop,scheduleState:{originDate:date,skipped:true}},0,day);assert.match(skipped,/schedule-card(?: attraction-style)? schedule-skipped-card/);assert.match(skipped,language==='en'?/aria-label="Revert skip/:/aria-label="撤销跳过/);assert.match(skipped,/<button[^>]*schedule-revert[^>]*><svg/);assert.match(skipped,/data-schedule-intent="restore"/);assert.match(skipped,/data-schedule-intent="time"/);assert.doesNotMatch(skipped,/data-schedule-intent="skip"/);assert.match(skipped,/images\/example.jpg/);assert.match(skipped,/Original note|原始备注/);assert.doesNotMatch(skipped,/rail-time|stop-card-time|<h3>[^<]*(?:Skipped|已跳过)/);const unscheduled=ctx.routeStop({...stop,scheduleState:{originDate:date,skipped:false,unscheduled:true}},0,day);assert.match(unscheduled,/timed-stop-card/);assert.doesNotMatch(unscheduled,/rail-time|stop-card-time|schedule-skipped-card/);assert.match(unscheduled,/data-schedule-intent="time"/);assert.ok(skipped.indexOf('schedule-stop-tools')<skipped.indexOf('<details class="timed-stop-card">'));
  for(const meal of ['lunch','dinner']){const tools=ctx.scheduleStopActions({...stop,type:'Food',meal});assert.match(tools,/data-schedule-intent="time"/);assert.doesNotMatch(tools,/data-schedule-intent="skip"|data-schedule-intent="restore"/);assert.match(tools,language==='en'?/Change time/:/调整时间/);}
  for(const invalid of [{...stop,sourceId:undefined},{...stop,sourceId:'bad&data-schedule-intent="skip"'},{...stop,timing:undefined},{...stop,type:'Unknown'},{...stop,type:'Flight'},{...stop,type:'Transit'},{...stop,type:'Transfer'},{...stop,type:'Accommodation'},{...stop,type:'Hotel'},{...stop,sourcePart:1},{...stop,leg:{}},{...stop,guide:{bookingInfo:{status:'confirmed'}}},{...stop,type:'Food',meal:'lunch',scheduleState:{skipped:true}}])assert.equal(ctx.scheduleStopActions(invalid),'','Missing identities, unknown/fixed/booked activities and skipped meals never get false enabled tools');
  const alternative={...stop,type:['Optional alternative','备选方案'],optional:true,photo:undefined,note:['',''],scheduleState:{skipped:true}};
  const sparse=ctx.routeStop(alternative,0,day);assert.match(sparse,/attraction-style/);assert.match(sparse,/data-schedule-intent="restore"/);assert.match(sparse,/data-schedule-intent="time"/);assert.doesNotMatch(sparse,/data-attraction-expand|<details/,'An incomplete alternative keeps restore/edit without an empty disclosure');
  assert.equal(ctx.scheduleStopActions({...alternative,timing:undefined}),'');assert.equal(ctx.scheduleStopActions({...alternative,guide:{bookingInfo:{status:'confirmed'}}}),'','Optional classification never bypasses timing or booking protection');
  delete data.sections.overview.scheduleEditor;assert.match(ctx.scheduleStopActions(stop),/disabled data-schedule-unavailable/);const readOnly=ctx.routeStop(stop,0,day);assert.match(readOnly,/disabled data-schedule-unavailable/);assert.match(readOnly,/data-attraction-expand/);data.sections.overview.scheduleEditor={endpoint};
  assert.equal(JSON.stringify(data),before,'Rendering controls never rewrites source data');
 }
 assert.match(html,/\.schedule-stop-tools\{[^}]*top:8px;right:8px/);assert.match(html,/\.schedule-stop-action\{[^}]*min-width:32px;min-height:32px/);assert.match(html,/\.schedule-stop-action svg\{width:16px;height:16px/);assert.match(html,/\.schedule-stop-action:focus-visible\{outline-offset:-3px/);
 assert.match(sourceForFunction('dinnerOptions'),/editorStop:\{sourceId:dinner.id,type:'Food',meal:dinner.meal\?\?'dinner',timing:dinner.timing\}/,'Both full and missing-choice meal cards reuse time-only editor controls');
 assert.doesNotMatch(sourceForFunction('scheduleStopActions'),/fetch\(|iframe|postMessage|localStorage|saveImmediateEditor/);
 console.log('Prepared per-stop editor links passed: stable identities, bilingual time/skip/Add to day, inset sibling controls, source-only endpoint gate, meal time-only rules and conservative fixed/booked/unknown exclusions. Browser layout remains unverified.');
}

// Public edit actions have no repeated blanket disclaimer. A known supported-date
// boundary hides all edit links on frozen days, including meals and add-back.
{
 const endpoint='https://script.google.com/macros/s/synthetic-owner-editor-deployment/exec',date='2099-01-01',frozen='2099-01-02';
 for(const language of ['en','zh-Hans']){
  const stop={sourceId:'stable-visit',type:['Visit','游览'],title:['Garden','花园'],timing:{start:'15:00',minutes:30}},meal={id:'journey-lunch',type:'Food',meal:'lunch',timing:{start:'12:00',minutes:90}},data={days:[{date,stops:[{id:stop.sourceId}]}],sections:{overview:{scheduleEditor:{endpoint,evidenceMode:'planning',supportedDates:[date]}},route:{[date]:{stops:[stop],journey:[{meals:[meal]}]}}}};
  const ctx=renderer(['scheduleStopActions','lineIcon'],{activeTrip:{key:'sample'},tripData:data},language),before=JSON.stringify(data);
  assert.match(ctx.scheduleStopActions(stop),/data-schedule-intent="time"/,'Stable canonical identity resolves its supported date');assert.match(ctx.scheduleStopActions(meal),/data-schedule-intent="time"/,'Journey meal identity resolves its supported date');
  assert.match(ctx.scheduleStopActions(stop,frozen),/disabled data-schedule-unavailable/);assert.match(ctx.scheduleStopActions({...stop,scheduleState:{skipped:true}},frozen),/disabled data-schedule-unavailable/);assert.equal(ctx.scheduleStopActions({...meal,id:'missing-meal'}),'','Unknown date does not bypass a declared date boundary');
  data.sections.overview.scheduleEditor.supportedDates=[frozen];assert.match(ctx.scheduleStopActions(stop),/disabled data-schedule-unavailable/);assert.equal(ctx.scheduleStopActions(meal),'');data.sections.overview.scheduleEditor.supportedDates=[date];
  data.sections.overview.scheduleEditor.evidenceMode='verified';assert.match(ctx.scheduleStopActions(stop),/data-schedule-intent="time"/);data.sections.overview.scheduleEditor.evidenceMode='planning';assert.equal(JSON.stringify(data),before);
 }
 assert.doesNotMatch(sourceForFunction('show'),/scheduleEditorAction|Adjust schedule|调整时间与日期/,'Day view exposes only per-widget edit icons');
 assert.doesNotMatch(sourceForFunction('about'),/scheduleEditorAction|Adjust schedule|调整时间与日期/,'About has no separate editing button');
}

function checkTravelAtlasAbout() {
  for (const language of ['en', 'zh-Hans']) for (const appearanceChoice of ['system', 'dark', 'light']) {
    const panel = { innerHTML: '', addEventListener() {} }, menu = { open: true }, visibility = {};
    let selected, credits = 0;
    const ctx = renderer(['travelAtlas', 'appearanceControls', 'about', 'snapshotAge', 'snapshotAgeMarkup'], {
      document: { documentElement: { lang: language }, getElementById: () => menu },
      panel, appearanceChoice, todayPanel: visibility, dateNav: {}, dayHeading: {}, map: null,
      snapshotDate: '2099-01-01', snapshotVersion: 'synthetic-preview', sourceVerifiedAt: null,
      activeTrip: { timezone: 'UTC' }, window: { scrollTo() {} },
      feedStatus: () => '', selectView: value => { selected = value; }, renderPhotoCredits: () => { credits++; }, renderAtlasStats() {}, mountAtlasExplore() {}
    }, language);
    ctx.about();
    assert.equal(selected, 'about');
    assert.equal(menu.open, false);
    assert.equal(visibility.hidden, true);
    assert.equal(credits, 1, 'Existing image credits remain available');
    assert.match(panel.innerHTML, /role="group" aria-labelledby="appearance-label"/, 'About retains its accessible appearance selector');
    assert.equal((panel.innerHTML.match(/data-appearance-choice=/g) ?? []).length, 3, 'Render the actual three-choice helper');
    assert.match(panel.innerHTML, new RegExp('data-appearance-choice="' + appearanceChoice + '" aria-pressed="true"'), 'Retain the selected appearance');
    assert.equal((panel.innerHTML.match(/aria-pressed="false"/g) ?? []).length, 2);
    assert.match(panel.innerHTML, language === 'en' ? />System<.*>Dark<.*>Light</ : />跟随系统<.*>深色<.*>浅色</, 'All choices use the current language');
    assert.match(panel.innerHTML, /id="snapshot-date"/, 'Source refresh status remains available');
    assert.match(panel.innerHTML, /id="photo-credits"/, 'Existing license disclosure remains');
    const code = language === 'en' ? 'en' : 'zh';
    for (const dark of [false, true]) {
      const asset = '/images/travel-history/world-overview-' + code + (dark ? '-dark' : '') + '.svg?v=alaska-point-20261202';
      assert.ok(panel.innerHTML.includes('src="' + asset + '"'));
      assert.equal(panel.innerHTML.split('href="' + asset + '"').length - 1, 1, 'Full size uses the same ocean-trimmed artwork as the interactive overview');
    }
    assert.equal((panel.innerHTML.match(/class="travel-atlas"/g) ?? []).length, 1);
    assert.match(panel.innerHTML, language === 'en' ? /Where I’ve been/ : /去过的地方/);
    assert.doesNotMatch(panel.innerHTML, /travel-passport|passport-stamps|Emilie passport|Emilie 旅行护照/, 'About uses the restored atlas layout');
    assert.match(panel.innerHTML, /<img[^>]*loading="lazy"[^>]*alt="[^"]+"/);
    assert.doesNotMatch(panel.innerHTML, /<iframe|<object|maps\.google|tile\.openstreetmap|api[_-]?key/i, 'Atlas does not need a map API or embedded service');
  }
  assert.match(html, /\[data-theme=dark\] \.atlas-light\{display:none\}/);
  assert.match(html, /\[data-theme=dark\] \.atlas-dark\{display:block\}/);
  console.log('About travel atlas preserves refresh status and credits, offers bilingual self-hosted full-size artwork and follows the selected theme.');
}

async function checkAtlasSummary() {
  for (const language of ['en', 'zh-Hans']) {
    for (const [data, ok, valid] of [
      [{ countries: 2, places: 3, continents: 1 }, true, true],
      [{ countries: 2, places: 1, continents: 1 }, true, false],
      [{ countries: 2, places: 3, continents: 8 }, true, false],
      [{ countries: 2, places: 3, continents: 1, unexpected: 'ignored?' }, true, false],
      [null, true, false], [{}, false, false]
    ]) {
      const target = { isConnected: true, innerHTML: '', hidden: false };
      const ctx = renderer(['renderAtlasStats'], { panel: { querySelector: () => target },
        fetch: async url => { assert.equal(url, '/images/travel-history/summary.json'); return { ok, json: async () => data }; }
      }, language);
      await ctx.renderAtlasStats();
      assert.equal(target.hidden, false, 'Unavailable totals keep a visible honest state');
      if (valid) {
        assert.equal((target.innerHTML.match(/<strong>/g) ?? []).length, 3);
        assert.match(target.innerHTML, language === 'en' ? /countries &amp; regions/ : /个国家及地区/);
      } else {assert.doesNotMatch(target.innerHTML, /<strong>/, 'No invented or invalid counters');assert.match(target.innerHTML, language === 'en' ? /Travel totals unavailable/ : /旅行统计暂不可用/);}
    }
  }
  const target = { isConnected: false, innerHTML: '' };
  const ctx = renderer(['renderAtlasStats'], { panel: { querySelector: () => target },
    fetch: async () => ({ ok: true, json: async () => ({ countries: 2, places: 3, continents: 1 }) }) });
  await ctx.renderAtlasStats();
  assert.equal(target.innerHTML, '', 'Late responses cannot update a departed About view');
}

async function checkHotelExchangeRates(){
 const snapshot=JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/data/hotel-exchange-rates.json'),'utf8'));
 const node={dataset:{hotelCurrency:'JPY',hotelNightly:'1234'},textContent:'Missing',title:''};
 const ctx=renderer(['loadHotelExchangeRates'],{fetch:async url=>{
  assert.equal(url,'/data/hotel-exchange-rates.json','The browser reads a shared same-origin snapshot, not live third-party rates');
  return {ok:true,json:async()=>snapshot};
 }});
 const source=JSON.stringify(snapshot);
 ctx.document.querySelectorAll=()=>[node];
 await ctx.loadHotelExchangeRates();
 const sgd=(1234/snapshot.rates.JPY).toFixed(2);
 assert.equal(node.textContent,'~SGD$'+sgd);
 assert.ok(node.title.includes(snapshot.date));
 assert.equal(JSON.stringify(snapshot),source,'Reference snapshot is not mutated');
 ctx.fetch=async()=>{throw Error('offline');};
 const before=JSON.stringify(node);await ctx.loadHotelExchangeRates();
 assert.equal(JSON.stringify(node),before,'Failed loading never destroys the existing displayed conversion');
 assert.match(sourceForFunction('init'),/loadHotelExchangeRates\(\)/,'Normal page startup loads the reference snapshot');
 assert.match(snapshot.source,/^https:\/\/api\.frankfurter\.dev\//);
 assert.ok(Number.isFinite(Date.parse(snapshot.retrievedAt)));
}

async function main() {
  checkParticipantStrip();
  checkTravelAtlasAbout();
  await checkAtlasSummary();
  checkHotelWidgetStandard();
  await checkHotelExchangeRates();
  checkAirlinePassengerStandard();
  checkFlightSeatPopup();
  checkHotelTimelineEndpoint();
  checkAllDayTimelines();
  checkTimelineIcons();
  checkCityGuide();
  checkNaturalRecommendations();
  checkIncrementalHotelAndWalking();
  checkBookingStateProse();
  checkSingleFlightWidget();
  checkTransferThenCheckIn();
  checkWalking(); checkDatePaging(); checkBrokenHighlightPhoto(); checkJourneyTimelineAndGuideSources(); checkContinuousJourney(); checkFlightFinanceAndJourneys(); checkBookings(); checkHighlightsAndPlanning(); await checkForecastFailure();
  console.log('Renderer regression checks passed. Browser layout remains a separate verification.');
}

function checkParticipantStrip() {
  const ctx=renderer(['participantStrip','participantImageFallback','tripMenuDate']);
  for(const [date,full,compact,label] of [
    ['2099-12-25',"Dec '99",'Dec99','Dec 2099'],
    ['2100-03',"Mar '00",'Mar00','Mar 2100']
  ]) {
    const markup=ctx.tripMenuDate(date);
    assert.ok(markup.includes('>'+full.replaceAll("'",'&#39;')+'</span>'));
    assert.ok(markup.includes('>'+compact+'</span>'));
    assert.ok(markup.includes('aria-label="'+label+'"'));
    assert.ok(markup.includes('datetime="'+date.slice(0,7)+'"'));
  }
  assert.match(html, /container-type:inline-size/);
  assert.match(html, /@container \(max-width:280px\)\{\s*#trip-menu \.trip-date-full\{display:none\}\s*#trip-menu \.trip-date-compact\{display:inline\}/);
  assert.match(sourceForFunction('renderRegistryMenu'), /tripMenuDate\(start\)/);
  assert.match(sourceForFunction('renderRegistryMenu'), /tripMenuDate\(entry.month\)/);
  const people=[{id:'one',name:['Alex','小艾'],image:'alex'},{id:'two',name:['Sam','小森'],image:'sam'},
    {id:'three',name:['Robin','小林']},{id:'four',name:['Taylor','小陶']}];
  const images={alex:{path:'/images/example/alex.webp'},sam:{path:'/images/example/sam.webp'}},before=JSON.stringify({people,images});
  assert.equal(ctx.participantStrip(undefined,images),'');
  assert.equal(ctx.participantStrip([],images),'');
  for(const language of ['en','zh-Hans']) {
    ctx.document.documentElement.lang=language;
    const markup=ctx.participantStrip(people,images);
    assert.equal((markup.match(/class="trip-avatar/g)??[]).length,4);
    assert.equal((markup.match(/<img /g)??[]).length,2);
    assert.equal((markup.match(/is-empty/g)??[]).length,2);
    assert.match(markup,language==='en'?/Travellers: Alex, Sam, Robin, Taylor/:/旅伴：小艾、小森、小林、小陶/);
    assert.doesNotMatch(markup,/<button|<a /,'Avatar dots belong to the trip link, not tiny separate controls');
    assert.match(markup,/alt=""/,'The group provides the accessible name without repeated image labels');
    const missing=ctx.participantStrip([{id:'one',name:['Alex','小艾'],image:'unknown'}],images);
    assert.doesNotMatch(missing,/<img|src=/);assert.match(missing,/is-empty/);
    const extra=ctx.participantStrip([...people,{id:'five',name:['Fifth','第五位']}],images);
    assert.match(extra,/is-more/);assert.match(extra,/>\+1</);
  }
  ctx.document.documentElement.lang='en';
  assert.match(ctx.participantStrip([{id:'one',name:['Name <script>','姓名']}],{}),/Name &lt;script&gt;/);
  const classes=[],image={tagName:'IMG',closest:()=>true,parentElement:{classList:{add:value=>classes.push(value)}},remove(){this.removed=true;}};
  ctx.participantImageFallback({target:image});assert.deepEqual(classes,['is-empty']);assert.equal(image.removed,true);
  assert.equal(JSON.stringify({people,images}),before);
  assert.match(html,/\.trip-avatar\+\.trip-avatar\{margin-inline-start:-6px/);
  assert.match(html,/width:min\(280px,calc\(100vw - 30px\)\)/);
  assert.match(html,/#trip-menu \.trip-menu-row:has\(\[aria-current=page\]\)\{background:#e4e9d9/,'The current trip keeps its green highlight');
  assert.doesNotMatch(html,/#trip-menu[^{}]*:after\{[^}]*content:"✓"/,'The selected trip has no redundant checkmark or trailing tick column');
  assert.match(sourceForFunction('renderRegistryMenu'),/participantStrip\(data\.trips\[entry\.key\]/);
  console.log('Participant strips use source-ordered portraits/blank circles, bilingual accessible names, extra-person counts, missing-image fallback and immutable data. Browser geometry remains separate.');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });

// Planned stop times and added meals reuse the approved card, duration and food marker.
{
  const ctx = renderer(['routeStop', 'bookedFlightForStop', 'bookedHotelForStop', 'journeyMeals',
    'timedStop', 'timelineMarker', 'timelineIcon', 'activityIcon', 'lineIcon', 'formatTimes', 'readableParagraph'], {
    tripData: { sections: { route: {}, arrival: {} }, schedules: {} },
    image: () => '', journeyGroups: () => '', routeLeg: () => '', walkingDetails: () => '', attractionGuide: () => ''
  });
  const stop = { title: ['Optional garden', '可选花园'], type: ['Attraction', '景点'], time: ['Afternoon', '下午'],
    note: ['Keep the original details.', '保留原有详情。'], optional: true, timing: { start: '14:00', minutes: 90 } };
  const group = { meals: [{ id:'example-lunch',kind:'lunch',title: ['Lunch nearby', '附近午餐'], note: ['Restaurant pending.', '餐厅待选。'],
    placement: 'after', timing: { start: '12:00', minutes: 45 } }] };
  for (const lang of ['en', 'zh-Hans']) {
    ctx.document.documentElement.lang = lang;
    const html = ctx.routeStop(stop, 0, { date: '2099-01-01', stops: [stop] });
    assert.match(html, /datetime="14:00"/); assert.match(html, /stop-duration/);
    assert.match(html, lang === 'en' ? /02:00pm/ : />14:00</);
    assert.match(html, lang === 'en' ? /Check booking requirements · Optional/ : /确认预订要求 · 可选/);
    assert.doesNotMatch(html, /Afternoon|下午/);
    const meal = ctx.journeyMeals(group, 'after');
    assert.match(meal, /datetime="12:00"/); assert.match(meal, /data-timeline-icon="food"/);
    assert.match(meal, /45/); assert.match(meal,lang==='en'?/<h3>Lunch nearby<\/h3>/:/<h3>附近午餐<\/h3>/);assert.match(meal,lang==='en'?/Restaurant pending/:/餐厅待选/);assert.doesNotMatch(meal,/Food choices|美食选择|Restaurant choices missing|餐厅选项缺失|data-dinner-choice|data-dinner-ballot/,'A standalone journey meal keeps its own title and pending note without inventing a restaurant poll');assert.doesNotMatch(meal, /<details[^>]*\bopen/);
    assert.equal(ctx.journeyMeals(group, 'before'), '');
    const date='2099-01-01',poll={id:'example-lunch',meal:'lunch',intro:['Pick lunch.','选择午餐。'],origin:['Example hotel','示例酒店'],directionLabel:['Directions','路线'],suggestedStart:'12:00',timing:{start:'12:00',minutes:45},groups:[[['Local','本地菜'],Array.from({length:3},(_,i)=>({id:'example-option-'+i,name:['Restaurant '+i,'餐厅 '+i],dish:['Lunch dish','午餐菜式'],queue:['Queue unverified','排队待核实'],source:'https://example.org/restaurant-'+i}))]]};
    ctx.tripData.sections.route[date]={lunch:poll,journey:[group]};ctx.externalUrl=value=>value;ctx.mapsDirections=()=> 'https://example.org/directions';
    const withOptions=ctx.journeyMeals(group,'after',date);
    assert.equal((withOptions.match(/class="dinner-option"/g)??[]).length,3,'Journey lunch uses all three prepared food choices');
    assert.doesNotMatch(withOptions,/Restaurant choices missing|餐厅选项缺失/);
    assert.match(withOptions,/data-dinner-disclosure="lunch:2099-01-01"/,'Journey lunch keeps its separate meal ballot identity');
    ctx.tripData.sections.route[date].lunch={...poll,groups:[]};
    const missingOptions=ctx.journeyMeals(group,'after',date);
    assert.match(missingOptions,lang==='en'?/Restaurant choices missing/:/餐厅选项缺失/,'A matched restaurant-options record still flags genuinely missing choices');
    delete ctx.tripData.sections.route[date];
    const breakfast={meals:[{id:'example-breakfast',kind:'breakfast',title:['Breakfast at the station','车站早餐'],note:['Before the train.','乘车前用餐。'],placement:'after',timing:{start:'08:00',minutes:30}}]};
    const breakfastMarkup=ctx.journeyMeals(breakfast,'after',date);assert.match(breakfastMarkup,lang==='en'?/Breakfast at the station/:/车站早餐/);assert.doesNotMatch(breakfastMarkup,/Restaurant choices missing|餐厅选项缺失|>Dinner</,'Breakfast is not turned into a dinner poll');


  }
}

// Expanded guides expose named sections without a second wrapper/Read More gate.
{
 const ctx=renderer(['attractionGuide','guideSection','highlightCards','guideList','guideGallery','guideShops','guideRestaurants','practicalInfo','guideAlternative','guidePrice','readableParagraph','image','externalUrl','formatTimes'],{
  mapsButton:()=>'',documentLink:()=>''
 });
 const pair=(en,zh)=>[en,zh];
 const guide={about:pair('Short introduction','简介'),aboutExtended:pair('Long history preserved in full.','完整保留的历史。'),
  facts:[pair('Distinct fact','独特事实')],photoSpots:[pair('River viewpoint','河边拍照点')],
  highlights:[{label:pair('Historic theatre','历史戏台'),description:pair('Original stage','原有舞台')}],
  shops:[{name:pair('Local shop','本地店铺'),description:pair('Local craft','本地手艺')}],
  restaurants:[{name:pair('Local restaurant','本地餐厅'),notes:pair('Unique dining condition','独特用餐条件')}],
  tips:[pair('Practical tip','实用建议')],visitorInfo:{notes:pair('Access condition','入场条件')},
  bookingInfo:{notes:pair('Booking condition','预订条件')},alternative:{name:pair('Optional house','可选民居'),reason:pair('Closed Wednesday','周三关闭')},
  verification:pair('Historical details sourced; current vendor and venue hours not verified.','历史资料已有来源；现有商户及场所开放时间尚未核实。'),researchStatus:pair('Additional facts checked against linked tourism source; other existing fields not fully audited.','补充资料已对照所附旅游来源核实；其他现有内容尚未全面审核。')};
 const before=JSON.stringify(guide);
 for(const language of ['en','zh-Hans']){
  ctx.document.documentElement.lang=language;
  const rendered=ctx.attractionGuide(guide);
  assert.equal((rendered.match(/class="guide-section"/g)||[]).length,4,'Four meaningful guide entry points');
  assert.equal((rendered.match(/class="guide-section-body"/g)||[]).length,4);
  assert.doesNotMatch(rendered,/<details class="attraction-guide"|Read More|阅读更多|class="read-more"|<details[^>]* open/,'No redundant disclosure gate or automatic wall of text');
  for(const text of [guide.about,guide.aboutExtended,...guide.facts,...guide.photoSpots,guide.highlights[0].label,guide.highlights[0].description,
   guide.shops[0].name,guide.shops[0].description,guide.restaurants[0].name,guide.restaurants[0].notes,...guide.tips,
   guide.visitorInfo.notes,guide.bookingInfo.notes,guide.alternative.name,guide.alternative.reason]){
   const value=text[language==='en'?0:1];
   assert.equal(rendered.split(value).length-1,1,'Every prepared content field remains available exactly once: '+value);
  }
  for(const field of [guide.verification,guide.researchStatus])assert.ok(!rendered.includes(field[language==='en'?0:1]),'Internal audit prose stays out of visitor guides');
  assert.doesNotMatch(rendered,/Research status|资料核实状态/);
  assert.equal(ctx.attractionGuide({verification:guide.verification,researchStatus:guide.researchStatus}),'','Audit-only guides create no empty disclosures');
  assert.equal(ctx.attractionGuide({}), '','Empty guides add no controls');
  const bookingOnly={status:pair('No booking required','无需预订'),checked:'2099-01-01',source:'https://example.org/admission'};
  const bookingOnlyBefore=JSON.stringify(bookingOnly);
  assert.equal(ctx.attractionGuide({bookingInfo:bookingOnly}),'','Status/check-date-only booking metadata adds no disclosure because the timeline already shows status');
  const distinctStatus=pair('Passport verification at the ticket counter','须在售票处核验护照');
  assert.match(ctx.attractionGuide({bookingInfo:{status:distinctStatus,checked:'2099-01-01'}}),language==='en'?/Passport verification at the ticket counter/:/须在售票处核验护照/,'Unrecognized status prose retains distinct visitor information');
  assert.match(ctx.attractionGuide({bookingInfo:{status:'partial_closure',checked:'2099-01-01'}}),language==='en'?/Partial closure/:/部分关闭/,'Closure status is not mistaken for a repeated booking caption');
  assert.equal(ctx.practicalInfo('Check',{checked:'2099-01-01'}),'','A check date alone is not visitor content');
  const usefulBooking={...bookingOnly,notes:pair('Collect tickets at the east entrance','到东门取票'),referenceTotal:30,currency:'CNY',bookingCheckDate:'2099-01-02',bookingChannel:pair('Official ticket office','官方售票处')};
  const usefulBefore=JSON.stringify(usefulBooking),useful=ctx.attractionGuide({bookingInfo:usefulBooking});
  assert.match(useful,language==='en'?/Collect tickets at the east entrance/:/到东门取票/);
  assert.match(useful,language==='en'?/Official ticket office/:/官方售票处/);assert.match(useful,/2099-01-02/);assert.match(useful,/30\.00/);
  assert.doesNotMatch(useful,/No booking required|无需预订/,'Useful booking details do not repeat the timeline status');
  assert.match(useful,/2099-01-01/,'Check date remains attached to useful booking details');
  assert.equal(JSON.stringify(bookingOnly),bookingOnlyBefore);assert.equal(JSON.stringify(usefulBooking),usefulBefore,'All booking metadata and source URLs remain unchanged');
  const partial=ctx.attractionGuide({facts:guide.facts});
  assert.equal((partial.match(/class="guide-section"/g)||[]).length,1,'Only populated sections appear');
 }
 assert.equal(JSON.stringify(guide),before,'Guide redesign never mutates source content');
}

// Approved photo grids use exact source links and never fabricate missing photos.
{
 const images={};for(let i=1;i<=6;i++)images['image'+i]={path:'/images/example/photo'+i+'.webp',alt:['Subject '+i,'主题 '+i]};
 images.alias={path:images.image1.path,alt:['Same first subject','同一主题']};
 const ctx=renderer(['attractionGuide','guideSection','highlightCards','guideList','guideGallery','guideShops','guideRestaurants','practicalInfo','guideAlternative','guidePrice','readableParagraph','image','externalUrl','formatTimes'],{tripData:{images},mapsButton:()=>'',documentLink:()=>''});
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  for(const count of [1,2,3,4,5,6]){
   const guide={highlights:Array.from({length:count},(_,i)=>({image:'image'+(i+1),label:['Highlight '+(i+1),'亮点 '+(i+1)],description:['Description '+(i+1),'说明 '+(i+1)]}))};
   const before=JSON.stringify(guide),out=ctx.attractionGuide(guide);
   const displayed=count>=4?4:count>=2?2:count;
   assert.equal((out.match(/class="guide-photo"/g)??[]).length,displayed,'Photo grids have two or four images, with an honest single-photo fallback');
   assert.match(out,new RegExp('class="guide-photo-grid '+(displayed===1?'is-single':'is-pair')+'" data-photo-count="'+displayed+'"'));
   for(let i=displayed+1;i<=count;i++)assert.doesNotMatch(out,new RegExp('(?:href|src)="/images/example/photo'+i+'\\.webp"'),'Surplus photos never become extra image links');
   assert.doesNotMatch(out,/View photo|查看照片/,'No third-photo link beneath the selected photo grid');
   assert.equal((out.match(/<img /g)??[]).length,displayed);assert.doesNotMatch(out,/<details[^>]* open/,'Photo and reading sections stay collapsed');
   for(const highlight of guide.highlights){const index=lang==='en'?0:1;assert.equal(out.split(highlight.label[index]).length-1,1);assert.equal(out.split(highlight.description[index]).length-1,1);}
   assert.equal(JSON.stringify(guide),before);
  }
  const mixed={aboutExtended:['Story remains','保留故事'],visitorInfo:{notes:['Visit remains','保留参观信息']},highlights:[
   {image:'image1',label:['Original <object>','原件 <展品>'],description:['Fine <details>','细致 <说明>'],why:['Unique reason','独特理由'],availability:'closed',source:'https://example.org/highlight-source'},
   {image:'unavailable',label:['Unpictured object','尚无照片的展品'],description:['Unpictured description','无照片说明']}],
   gallery:[{image:'alias',label:['Alternate caption','另一说明'],source:'https://example.org/photo-source'},{image:'image2',label:['Second caption','第二说明'],source:'javascript:alert(1)'},{image:'missing',label:['Missing gallery','缺失图库']}],photoSpots:[['Courtyard viewpoint','庭院机位']]};
  const frozen=JSON.stringify(mixed),out=ctx.attractionGuide(mixed);
  assert.equal((out.match(/class="guide-photo"/g)??[]).length,2,'Same asset aliases share one photo while both caption records survive');
  assert.equal((out.match(/photo1.webp/g)??[]).length,1);assert.equal((out.match(/class="highlight-card text-only"/g)??[]).length,1);
  assert.ok(out.indexOf('guide-photo-grid')<out.indexOf('highlight-card text-only'),'Verified images precede preserved unpictured highlights');
  assert.doesNotMatch(out,/guide-photo-sources|Photo source|照片来源|javascript:|<object>|<details[^>]* open|photo-strip|Photo pending/);
  for(const field of [mixed.aboutExtended,mixed.visitorInfo.notes,mixed.highlights[0].label,mixed.highlights[0].description,mixed.highlights[0].why,mixed.highlights[1].label,mixed.highlights[1].description,mixed.gallery[0].label,mixed.gallery[1].label,...mixed.photoSpots])assert.ok(out.includes(field[lang==='en'?0:1].replaceAll('<','&lt;').replaceAll('>','&gt;')));
  assert.equal(JSON.stringify(mixed),frozen);
  const withoutPrimary=ctx.attractionGuide(mixed,{primaryPhotoPath:images.image1.path});
  assert.equal((withoutPrimary.match(/class="guide-photo"/g)??[]).length,1,'An explicitly referenced primary asset and its alias do not repeat in the grid');
  assert.doesNotMatch(withoutPrimary,/photo1.webp/);
  assert.equal((withoutPrimary.match(/class="highlight-card text-only"/g)??[]).length,2,'Primary-photo context and unpictured highlights remain readable');
  for(const field of [mixed.aboutExtended,mixed.visitorInfo.notes,mixed.highlights[0].label,mixed.highlights[0].description,mixed.highlights[0].why,mixed.gallery[0].label,...mixed.photoSpots])assert.ok(withoutPrimary.includes(field[lang==='en'?0:1].replaceAll('<','&lt;').replaceAll('>','&gt;')),'Excluding a repeated primary photo preserves its reading content');
  assert.doesNotMatch(withoutPrimary,/guide-photo-sources|Photo source|照片来源/);
  assert.match(withoutPrimary,lang==='en'?/Closed · check visitor information/:/已关闭 · 请查看参观信息/);
  assert.equal(JSON.stringify(mixed),frozen,'Primary exclusion never mutates source highlights or gallery entries');
  const bare={highlights:[{label:['Pending subject','待补主题'],imageStatus:'pending verified reusable photo',imageSearch:'Example search'}]},bareBefore=JSON.stringify(bare);
  assert.equal(ctx.guideHighlights(bare),'','Label-only photo research placeholders do not become empty public rows');
  assert.doesNotMatch(ctx.attractionGuide(bare),/Highlights & photos|亮点与拍照|highlight-grid/,'No empty disclosure when only label placeholders exist');
  assert.equal(JSON.stringify(bare),bareBefore,'Suppression does not delete pending source evidence');
  const illustrated={aboutExtended:['Archive context','历史背景'],gallery:[{image:'image4',kind:'illustration',label:['Earlier illustration','原有插画'],source:'https://example.org/art'},...[1,2,3].map(i=>({image:'image'+i,label:['Photo '+i,'照片 '+i]}))]};
  const saved=JSON.stringify(illustrated),illustratedMarkup=ctx.attractionGuide(illustrated);
  assert.equal((illustratedMarkup.match(/class="guide-photo"/g)??[]).length,2,'Three verified photographs show a complete pair; artwork cannot fill a fourth slot');
  assert.match(illustratedMarkup,/is-pair" data-photo-count="2"/);
  assert.doesNotMatch(illustratedMarkup,/photo3\.webp|View photo|查看照片/,'Third gallery photo stays in the source without a fallback link');
  assert.ok(!illustratedMarkup.includes(lang==='en'?'Photo 3':'照片 3'),'Do not leave the omitted photo caption floating below the grid');
  assert.equal((illustratedMarkup.match(/photo4.webp/g)??[]).length,1,'Earlier illustration remains accessible once');
  assert.ok(illustratedMarkup.indexOf('photo4.webp')<illustratedMarkup.indexOf('guide-photo-grid'),'Illustrations belong to the closed story section');
  assert.match(illustratedMarkup,/https:\/\/example.org\/art/);assert.doesNotMatch(illustratedMarkup,/<details[^>]* open/);
  assert.equal(JSON.stringify(illustrated),saved);
 }
 assert.doesNotMatch(html,/guide-photo-grid\.is-three/,'No three-column layout that collapses into an orphan image on phones');
 assert.match(html,/\.guide-photo-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,'Four images use two columns at every width');
 assert.match(html,/\.guide-photo figcaption p\{[^}]*font-size:var\(--text-caption\)/,'Photo descriptions use the shared smaller caption typography');
 assert.match(html,/if\(guidePhoto\)\{guidePhoto.classList.add\('is-missing-photo'\);img.remove\(\);return;\}/,'A failed image retains its caption and source links');
 console.log('Attraction photo grids: 2/4-photo grids, single-photo fallback, no surplus-photo links or orphan captions, retained meaningful highlight text/warnings, caption typography, aliases and bilingual source immutability passed.');
}

// Different derivatives of one declared Commons file remain one photograph.
// Shared article URLs do not establish image identity.
{
 const images={original:{path:'/images/example/original.jpg',alt:['Original','原图'],source:'https://commons.wikimedia.org/wiki/File:Example_courtyard.jpg'},
  derivative:{path:'/images/example/detail.webp',alt:['Detail','细节'],source:'https://commons.wikimedia.org/wiki/File:Example%20courtyard.jpg?uselang=en#file'},
  first:{path:'/images/example/first.jpg',alt:['First','第一张'],source:'https://example.org/article'},
  second:{path:'/images/example/second.jpg',alt:['Second','第二张'],source:'https://example.org/article'}};
 const ctx=renderer(['highlightCards','guideList','image','externalUrl'],{tripData:{images}});
 const guide={gallery:Object.keys(images).map(image=>({image,label:images[image].alt,source:images[image].source}))},before=JSON.stringify({images,guide});
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const all=ctx.guideHighlights(guide);assert.equal((all.match(/class="guide-photo"/g)??[]).length,2);
  assert.doesNotMatch(all,/second\.jpg|View photo|查看照片/,'Third distinct image stays in source without an extra-photo link after alias grouping');
  const expanded=ctx.guideHighlights(guide,{primaryPhotoPath:images.original.path});
  assert.equal((expanded.match(/class="guide-photo"/g)??[]).length,2,'A resized version of the hero cannot fill a grid slot');
  assert.doesNotMatch(expanded,/detail.webp|original.jpg/);
  for(const label of Object.values(images).map(a=>a.alt[lang==='en'?0:1]))assert.ok(expanded.includes(label),'All captions survive alias grouping');
  const augmented=ctx.attractionPhotoGuide({photo:'original',guide:{gallery:[]},images:['derivative','first','second']});
  assert.deepEqual(Array.from(augmented.gallery,item=>item.image),['first','second']);
 }
 assert.equal(JSON.stringify({images,guide}),before,'Photo identity never modifies source evidence');
}

// An activity expands only when its body adds information or a useful action.
{
 const ctx=renderer(['timedStop','timelineTime','timelineMarker','timelineIcon','activityIcon','lineIcon','formatTimes'],{image:key=>key?'<img src="/images/example.jpg" alt="">':''});
 for(const language of ['en','zh-Hans'])for(const photo of [undefined,'photo']){
  ctx.document.documentElement.lang=language;
  const title=language==='en'?'Immigration and baggage collection':'入境与领取行李',duration=language==='en'?'45m':'45分钟';
  for(const body of ['', '  ', '<p> &nbsp; </p><!-- empty -->', '<p>'+title+'</p>', '<p>'+duration+'</p>']){
   const out=ctx.timedStop(title,'12:00–12:45',body,{photo,sourceId:'arrival-bags'});
   assert.match(out,/<div class="timed-stop-card"><div class="timed-stop-header compact-row">/);
   assert.doesNotMatch(out,/<details|<summary|timed-stop-body|tabindex=|role="button"/);
   assert.match(out,/data-event-id="arrival-bags"/);assert.match(out,/datetime="12:00"/);assert.ok(out.includes(title));assert.ok(out.includes(duration));
   assert.equal(out.includes('/images/example.jpg'),Boolean(photo),'Static card keeps its prepared image');
  }
  for(const body of ['<p>Keep your arrival slip.</p>','<a href="https://example.org/">'+title+'</a>','<img src="/images/extra.jpg" alt="Extra view">','<p>Meeting point missing</p>']){
   const out=ctx.timedStop(title,'12:00–12:45',body,{photo});assert.match(out,/<details class="timed-stop-card"><summary/);assert.ok(out.includes(body),'Additional details and actions are retained');
  }
 }
 assert.match(html,/\.schedule-card \.stop-heading\{padding-inline-end:78px;min-height:32px\}/,'Only the heading reserves edit-control space, including static cards');
 assert.doesNotMatch(html,/\.schedule-card>\.timed-stop-card>[^{}]+\{padding-inline-end:/,'Subtitles reclaim the width below edit controls');
}

// Edited cards keep the arrow below tools without inventing an empty subtitle row.
{
 const ctx=renderer(['timedStop','timelineTime','timelineMarker','timelineIcon','activityIcon','lineIcon','formatTimes'],{image:()=>''});
 ctx.scheduleStopActions=()=>'<div class="schedule-stop-tools"><a href="https://example.org/edit">Edit</a></div>';
 for(const description of [undefined,'A short subtitle'])for(const editorStop of [undefined,{}])for(const body of ['', '<p>Useful extra detail</p>']){
  const out=ctx.timedStop('Stop','12:00–12:45',body,{description,editorStop,editorDate:'2099-01-01'});
  const arrows=out.match(/class="stop-chevron"/g)??[];
  assert.equal(arrows.length,body?1:0,'Only expandable cards have a single arrow');
  if(body){
   const lowerRow=Boolean(description);
   assert.equal(out.includes('class="stop-caption"'),lowerRow,'Only actual supporting copy requires a lower row');
   assert.equal(out.includes('schedule-compact-card'),Boolean(editorStop&&!description),'Title-only editable cards share the compact control layout');
   if(lowerRow)assert.ok(out.indexOf('class="stop-chevron"')>out.indexOf('class="stop-caption"'),'Arrow follows the subtitle below the controls');
   assert.equal(out.includes('data-heading-only'),Boolean(editorStop&&!description),'Edited title-only cards position the arrow beside the heading instead of adding a row');
  }
  if(editorStop)assert.ok(out.indexOf('class="schedule-stop-tools"')<out.indexOf('class="timed-stop-card"'),'Edit controls stay outside the disclosure or static card');
 }
}

// Primary photography stays visible before expansion in either language.
{
 const tripData={sections:{route:{}},schedules:{},images:{actual:{path:'/images/example/photo.webp',alt:['Garden pond','花园池塘']},alias:{path:'/images/example/photo.webp',alt:['Same pond','同一池塘']},art:{path:'/images/example/art.webp',alt:['Illustration','插画']},photo2:{path:'/images/example/second.webp',alt:['Second view','第二景观']},photo3:{path:'/images/example/third.webp',alt:['Third view','第三景观']}}};
 const ctx=renderer(['routeStop','image','timedStop','timelineMarker','timelineIcon','activityIcon','lineIcon','formatTimes','readableParagraph'],{
  tripData,journeyGroups:()=>'',routeLeg:()=>'',walkingDetails:()=>'',attractionGuide:(guide,options)=>ctx.readableParagraph(options?.compactAbout?null:guide?.about)+ctx.readableParagraph(options?.contextNote)+ctx.readableParagraph(guide?.aboutExtended)+(guide?.gallery??[]).map(item=>ctx.image(item.image)).join(''),bookedFlightForStop:()=>null,bookedHotelForStop:()=>null
 });
 const stop={title:['Garden','花园'],type:['Attraction','景点'],time:['10:00','10:00'],photo:'actual',guide:{about:['A historic garden beside the river.','河边的历史园林。'],aboutExtended:['More garden history.','更多园林历史。'],gallery:[{image:'art'}]},timing:{start:'10:00',minutes:60}};
 const original=JSON.stringify({tripData,stop});
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const rendered=ctx.routeStop(stop,0,{date:'2099-01-01',stops:[]});
  const summary=rendered.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)[1];
  assert.match(summary,/src="\/images\/example\/photo.webp"/);
  assert.match(summary,lang==='en'?/alt="Garden pond"/:/alt="花园池塘"/);
  assert.doesNotMatch(summary,/art.webp/);
  const description=lang==='en'?'A historic garden beside the river':'河边的历史园林';
  assert.ok(summary.indexOf('</h3>')<summary.indexOf('class="stop-description"'));
  assert.ok(summary.indexOf('class="stop-duration"')>summary.indexOf('class="stop-description"'),'Compact attraction duration follows the one-line subtitle');
  assert.match(summary,/<span class="stop-heading"><h3 title="[^"]+">[^<]+<\/h3><\/span>/,'Single-line attraction name retains its full accessible title');
  assert.match(html,/\.stop-copy\{flex:1;min-width:0\}/,'Summary copy fills the card so the chevron reaches its trailing edge');
  assert.match(html,/\.stop-chevron\{flex:none;margin-inline-start:auto;/,'The chevron stays at the trailing edge');
  assert.match(summary,/<span class="stop-caption"><span class="stop-description" title="[^"]+">[^<]+<\/span><\/span>/,'Subtitle retains its full text without a redundant chevron');assert.match(rendered,/data-attraction-expand/,'Green expansion control is independent of editing access');
  assert.match(html,/\.timed-stop-card \.stop-duration\{[^}]*flex:none;white-space:nowrap/,'The clock and duration stay together without shrinking');
  assert.equal(rendered.replace(/ title="[^"]*"/g,'').split(description).length-1,1,'The introduction moves to the summary without duplication');
  const repeatedNote={...stop,note:[stop.guide.about[0]+' Keep the optional visit flexible.',stop.guide.about[1]+'可选参观保持灵活。']};
  const repeatedBefore=JSON.stringify(repeatedNote),withNote=ctx.routeStop(repeatedNote,0,{date:'2099-01-01',stops:[]});
  assert.equal(withNote.replace(/ title="[^"]*"/g,'').split(description).length-1,1,'An exact introduction copied from a note must appear only once');
  assert.ok(withNote.includes(lang==='en'?'Keep the optional visit flexible.':'可选参观保持灵活。'),'The rest of the original operational note is retained');
  assert.equal(JSON.stringify(repeatedNote),repeatedBefore,'Display deduplication preserves the full source note');
  assert.ok(rendered.includes(lang==='en'?'More garden history.':'更多园林历史。'),'Extended guide remains inside the card');
  const duplicateStop={...stop,images:['actual','alias','art']},duplicateBefore=JSON.stringify(duplicateStop);
  const deduplicated=ctx.routeStop(duplicateStop,0,{date:'2099-01-01',stops:[]});
  assert.equal((deduplicated.match(/src="\/images\/example\/photo.webp"/g)??[]).length,1,'The summary photo is not repeated at the bottom, including aliases of the same asset');
  assert.match(deduplicated.split('</summary>')[1],/src="\/images\/example\/art.webp"/,'Distinct additional images remain available');
  assert.equal(JSON.stringify(duplicateStop),duplicateBefore,'Deduplication never removes source image references');
  const onlyDuplicate=ctx.routeStop({...stop,images:['actual','alias']},0,{date:'2099-01-01',stops:[]});
  assert.doesNotMatch(onlyDuplicate,/class="photo-strip"/,'No empty trailing strip when all images repeat the thumbnail');
  const noDescription=ctx.routeStop({...stop,guide:{gallery:stop.guide.gallery}},0,{date:'2099-01-01',stops:[]});
  assert.doesNotMatch(noDescription,/stop-description|undefined/,'Missing text creates no row or placeholder');
  const textOnly=ctx.routeStop({...stop,photo:undefined,guide:{...stop.guide,gallery:[]}},0,{date:'2099-01-01',stops:[]});
  assert.match(textOnly.split('</summary>')[0],/stop-description/,'Text-only attraction cards share the same introduction placement');
  assert.equal(textOnly.replace(/ title="[^"]*"/g,'').split(description).length-1,1,'Text-only cards do not repeat the introduction');
  assert.ok(textOnly.includes(lang==='en'?'More garden history.':'更多园林历史。'),'Text-only cards retain extended information');
  const optional=ctx.routeStop({...stop,photo:undefined,optional:true,guide:{...stop.guide,gallery:[]}},0,{date:'2099-01-01',stops:[]});
  assert.match(optional.split('</summary>')[0],/stop-description/,'Optional attractions share the same template');
  const noTextNoPhoto=ctx.routeStop({...stop,photo:undefined,guide:undefined},0,{date:'2099-01-01',stops:[]});
  assert.doesNotMatch(noTextNoPhoto,/stop-description|undefined/,'Cards without a prepared description never invent one');
  const food={...stop,type:['Food','餐饮'],photo:undefined,guide:{about:['A meal guide.','用餐指南。'],gallery:['actual','photo2','photo3'].map(image=>({image,label:tripData.images[image].alt}))}};
  const foodBefore=JSON.stringify(food),foodMarkup=ctx.routeStop(food,0,{date:'2099-01-01',stops:[]});
  assert.doesNotMatch(foodMarkup.split('</summary>')[0],/<img /,'A gallery alone cannot add a plain food thumbnail');
  assert.equal((foodMarkup.match(/<img /g)??[]).length,3,'All three meal-gallery images remain inside the disclosure');
  assert.equal(JSON.stringify(food),foodBefore);
  assert.doesNotMatch(ctx.routeStop({...food,photo:'actual'},0,{date:'2099-01-01',stops:[]}),/attraction-style|data-attraction-expand/,'A food photograph never changes meal controls or layout');
  for(const prepared of [{photoRequired:true},{photo:'actual'},{images:['actual']}]){
   const configured=ctx.routeStop({...food,...prepared},0,{date:'2099-01-01',stops:[]});
   assert.match(configured.split('</summary>')[0],/<img /,'Prepared/required food photos stay visible');
  }
  const typedArt={...stop,photo:undefined,guide:{gallery:[{image:'actual',kind:'illustration',label:['Earlier view','旧景观']},{image:'photo2',label:['Photograph','照片']}]}};
  assert.equal(ctx.stopPhoto(typedArt),'photo2','Typed artwork cannot become the fallback thumbnail');
  assert.equal(ctx.stopPhoto({...typedArt,photo:'actual'}),undefined,'Explicit known artwork is not a primary photo');
  assert.equal(ctx.stopPhoto({...typedArt,photo:'alias'}),undefined,'An alias cannot disguise typed artwork');
  const {primaryPhoto}=require('../scripts/attraction-photos.cjs');
  for(const candidate of [food,{...food,photoRequired:true},{...food,photo:'actual'},{...food,images:['actual']},typedArt,{...typedArt,photo:'alias'}])assert.equal(ctx.stopPhoto(candidate),primaryPhoto(candidate,tripData.images),'Renderer and coverage checker share primary rules');
  const unsafe=ctx.routeStop({...stop,guide:{about:['<script>alert(1)</script>','<b>文字</b>']}},0,{date:'2099-01-01',stops:[]});
  assert.doesNotMatch(unsafe,/<script>|<b>文字/,'Description is escaped plain text');
 }
 assert.equal(JSON.stringify({tripData,stop}),original);
}

// Every attraction photo entry point shares the captioned A/B grid.
{
 const images={};for(let i=0;i<5;i++)images['photo'+i]={path:'/images/example/subject-'+i+'.webp',alt:['Subject '+i,'主题 '+i],source:'https://example.org/photo-'+i};
 images.alias={...images.photo1};
 const ctx=renderer(['attractionPhotoGuide'],{tripData:{images}});
 const stop={photo:'photo0',images:['photo0','photo1','alias','photo2','unknown'],guide:{about:['Introduction','简介'],gallery:[{image:'photo1',label:['Original caption','原始说明']}],highlights:[{image:'photo2',label:['Highlight','亮点']}]}};
 const before=JSON.stringify(stop);assert.equal(ctx.attractionPhotoGuide(stop),stop.guide,'Existing gallery/highlight assets do not gain duplicate captions');
 const extended={...stop,images:[...stop.images,'photo3','photo4']},snapshot=JSON.stringify(extended),result=ctx.attractionPhotoGuide(extended);
 assert.deepEqual(plain(result.gallery),[stop.guide.gallery[0],{image:'photo3',label:images.photo3.alt,source:images.photo3.source},{image:'photo4',label:images.photo4.alt,source:images.photo4.source}]);
 assert.equal(JSON.stringify(extended),snapshot);assert.equal(JSON.stringify(stop),before);
 assert.deepEqual(plain(ctx.attractionPhotoGuide({photo:'photo0',images:['photo0','photo1','alias']})),{gallery:[{image:'photo1',label:images.photo1.alt,source:images.photo1.source}]},'Photo-only attractions gain the same named disclosure, not a trailing strip');
 const {auditAttractionWidgets,attractionReviewPage}=require('../scripts/audit-attraction-widgets.cjs');
 const date='2099-01-01',day={date,dayNumber:1,stops:[]};
 const card=(name,extra={})=>({title:[name,'示例 '+name],type:['Attraction','景点'],time:['10:00','10:00'],guide:{about:['A short introduction.','简短介绍。'],facts:[['A fact.','一条知识。']]},...extra});
 const data={registry:[{key:'example',timezone:'Asia/Singapore'}],trips:{example:{days:[day],schedules:{},images,sections:{route:{[date]:{stops:[
  card('Three',{photo:'photo0',guide:{about:['Introduction','简介'],gallery:[1,2,3].map(i=>({image:'photo'+i,label:images['photo'+i].alt}))}}),
  card('Four',{photo:'photo0',images:[0,1,2,3,4].map(i=>'photo'+i),optional:true}),card('Missing')
 ]}},bookings:{secret:'PRIVATE_BOOKING_SENTINEL'},finances:{secret:'PRIVATE_FINANCE_SENTINEL'}}}}};
 const original=JSON.stringify(data),audit=auditAttractionWidgets(data,html);
 assert.deepEqual([audit.summary.total,audit.summary.layoutA,audit.summary.layoutB,audit.summary.incomplete],[3,1,1,1]);
 assert.equal(JSON.stringify(data),original);assert.equal(audit.records[2].layout,null,'Missing source photos cannot masquerade as A/B');
 const fallbackPrimary=structuredClone(data);delete fallbackPrimary.trips.example.sections.route[date].stops[0].photo;
 const fallbackBefore=JSON.stringify(fallbackPrimary),fallbackPrimaryAudit=auditAttractionWidgets(fallbackPrimary,html);
 assert.equal(fallbackPrimaryAudit.records[0].photoCount,2,'A fallback gallery thumbnail is excluded from grid coverage just like an explicit primary');
 assert.equal(fallbackPrimaryAudit.records[0].layout,'A','Two distinct photos satisfy the current pair layout without counting the summary thumbnail');
 assert.equal(fallbackPrimaryAudit.summary.incomplete,1);
 for(const language of ['en','zh-Hans']){
  const rendered=fallbackPrimaryAudit.records[0].cards[language];
  assert.equal((rendered.match(/subject-1.webp/g)??[]).length,1);
  for(const entry of fallbackPrimary.trips.example.sections.route[date].stops[0].guide.gallery)assert.ok(rendered.includes(entry.label[language==='en'?0:1]),'Fallback exclusion retains every prepared caption');
 }
 assert.equal(JSON.stringify(fallbackPrimary),fallbackBefore);
 const repeatsPrimary=structuredClone(data),repeated=repeatsPrimary.trips.example.sections.route[date].stops[0];
 repeated.photo='alias';repeated.guide.highlights=[{image:'photo1',label:['Primary context','首图背景'],description:['Retained description','保留说明'],why:['Retained reason','保留理由'],availability:'closed',source:'https://example.org/primary-source'}];
 repeated.guide.gallery[0].source='https://example.org/gallery-source';
 const repeatedBefore=JSON.stringify(repeatsPrimary),repeatedAudit=auditAttractionWidgets(repeatsPrimary,html);
 assert.equal(repeatedAudit.records[0].photoCount,2,'Strict audit counts grid photos after actual summary-thumbnail asset aliases are excluded');
 assert.equal(repeatedAudit.records[0].layout,'A');assert.ok(!repeatedAudit.records[0].issues.includes('needs-verified-photos'));
 for(const language of ['en','zh-Hans']){
  const rendered=repeatedAudit.records[0].cards[language];
  assert.equal((rendered.match(/subject-1.webp/g)??[]).length,1,'The primary image appears only in the summary');
  for(const field of [repeated.guide.highlights[0].label,repeated.guide.highlights[0].description,repeated.guide.highlights[0].why,repeated.guide.gallery[0].label])assert.ok(rendered.includes(field[language==='en'?0:1]));
  assert.doesNotMatch(rendered,/guide-photo-sources|Photo source|照片来源/);
  const credits=renderer(['photoCreditEntries','externalUrl'],{tripData:repeatsPrimary.trips.example},language).photoCreditEntries();
  for(const source of ['https://example.org/primary-source','https://example.org/gallery-source'])assert.ok(credits.some(entry=>entry.source===source),'Removed inline sources remain available in About credits');
  assert.match(rendered,language==='en'?/Closed · check visitor information/:/已关闭 · 请查看参观信息/);
 }
 assert.equal(JSON.stringify(repeatsPrimary),repeatedBefore);
 const withArt=structuredClone(data);withArt.trips.example.sections.route[date].stops[2].guide.gallery=[{image:'photo1',kind:'illustration',label:['Old drawing','旧插画']}];
 const artAudit=auditAttractionWidgets(withArt,html);assert.equal(artAudit.records[2].photoCount,0,'Illustration cannot fill a missing-photo slot');
 assert.equal(artAudit.records[2].layout,null);assert.match(artAudit.records[2].cards.en,/Old drawing/);
 const guideSchema=require('../scripts/website-schema.cjs'),validArt={gallery:[{image:'photo1',kind:'illustration',label:['Old drawing','旧插画']}]};
 assert.doesNotThrow(()=>guideSchema.guide(validArt,'synthetic.guide',()=>{},new Set()));
 assert.throws(()=>guideSchema.guide({gallery:[{...validArt.gallery[0],kind:'guessed'}]},'synthetic.guide',()=>{},new Set()),/Invalid gallery kind/);
 assert.throws(()=>guideSchema.sectionKeys({route:{[date]:{stops:[{guide:{gallery:[{...validArt.gallery[0],unexpected:true}]}}]}}},'synthetic'),/unexpected/);
 const page=attractionReviewPage(audit,html);assert.doesNotMatch(page,/PRIVATE_BOOKING_SENTINEL|PRIVATE_FINANCE_SENTINEL/);
 assert.doesNotThrow(()=>new vm.Script(page.match(/<script>\n([\s\S]*?)<\/script>/)[1]));
 const future=structuredClone(data);future.trips.example.days.push({date:'2099-01-02',dayNumber:2,stops:[{title:'Future garden',titleZh:'未来花园',type:'Visit',typeZh:'景点',time:'11:00',timeZh:'11:00',note:'Future visit note',noteZh:'未来参观说明'}]});
 const fallbackAudit=auditAttractionWidgets(future,html);assert.equal(fallbackAudit.summary.total,4);assert.match(fallbackAudit.records[3].cards['zh-Hans'],/未来花园/);assert.match(fallbackAudit.records[3].cards['zh-Hans'],/未来参观说明/);
 future.trips.example.sections.route['2099-01-02']={stops:[card('Different stop')]};
 const omitted=auditAttractionWidgets(future,html);assert.equal(omitted.summary.unrenderedSourceAttractions,1,'Omitting a future source attraction from overlays cannot hide it from review');
 console.log('All-attraction review: A/B completeness, optional cards, source-only image lists, caption/source retention, alias deduplication, private-data exclusion and immutable sources passed.');
}

// The grouped tab selects one flight by source identity, including same-date services.
{
 const flights=['XY101','XY102'].map((number,index)=>({number,date:'2099-01-01',time:'09:00',route:'A → B',routeZh:'甲 → 乙',aircraftLayout:{seatGroups:[['A','B'],['C','D']]},travellers:[{en:'Example '+index,zh:'示例'+index,bookingCode:'TEST'+index,seat:'12A'}]}));
 const ctx=renderer(['flightCards','flightHeading','flightTime','flightPassenger','flightCabin','formatTimes','lineIcon','externalUrl'],{tripData:{sections:{bookings:{flights}}},panel:{addEventListener(){}},documentLink:()=>''});
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const card=ctx.flightCards('2099-01-01','XY102','<p data-booking-requirement="test">Unique condition</p>');
  assert.equal((card.match(/class="travel-doc flight-card"/g)??[]).length,1);
  assert.match(card,/XY102/);assert.doesNotMatch(card,/XY101|TEST0/);assert.match(card,/TEST1/);
  assert.match(card,/data-seat-flight="1"/,'Seat popup retains the original flight index');
  assert.match(card,/data-booking-requirement="test"/);assert.match(card,/flight-missing/);assert.match(card,/data-missing="true" disabled/);
  const saved=JSON.stringify(flights[1]);for(const extra of [{scope:'pre-trip'},{aircraftLayout:undefined},{travellers:[{en:'Example',seat:undefined}]}]){
   Object.assign(flights[1],extra);const hidden=ctx.flightCards('2099-01-01','XY102');if(extra.travellers)assert.doesNotMatch(hidden,/data-seat-flight/);else assert.match(hidden,/data-seat-flight="1"/,'Known seats stay clickable without a verified layout');assert.match(hidden,/flight-card/);for(const key of Object.keys(flights[1]))delete flights[1][key];Object.assign(flights[1],JSON.parse(saved));
  }
 }
}

// A verified passenger seat is the popup action; it must not add a separate row.
{
 const travellers=['12A','12B','12C','12D'].map((seat,index)=>({en:'Traveller '+index,zh:'旅客'+index,seat,cabin:'Economy',bookingCode:index<2?'PARTY-A':'PARTY-B',ticket:'https://example.org/ticket-'+index}));
 travellers.push({en:'Pending traveller',zh:'待定旅客',bookingCode:'PARTY-B'});
 const flight={number:'XY202',date:'2099-01-02',time:'09:00',route:'A → B',routeZh:'甲 → 乙',aircraftLayout:{seatGroups:[['A','B'],['C','D']]},travellers};
 const flights=[{...flight,number:'XY101',date:'2099-01-01',travellers:[]},flight];
 const tripData={sections:{bookings:{flights}}},before=JSON.stringify(tripData);
 const ctx=renderer(['flightCards','flightHeading','flightTime','flightPassenger','flightCabin','formatTimes','lineIcon','externalUrl','documentLink'],{tripData,panel:{addEventListener(){}}});
 for(const language of ['en','zh-Hans']){
  ctx.document.documentElement.lang=language;
  for(const args of [[],[flight.date],[flight.date,flight.number]]){
   const card=ctx.flightCards(...args);
   assert.doesNotMatch(card,/flight-seat-actions|Our seats|我们的座位/,'The seat popup never adds a standalone action');
   const rows=[...card.matchAll(/<div class="flight-passenger">([\s\S]*?)<\/div>/g)].map(match=>match[1]);
   assert.equal(rows.length,travellers.length);
   assert.equal((card.match(/data-seat-flight="1"/g)??[]).length,4,'All assigned passengers target the original source flight index');
   rows.forEach((row,index)=>{
    assert.deepEqual([...row.matchAll(/class="(flight-seat|flight-cabin|action)"/g)].map(match=>match[1]),['flight-seat','flight-cabin','action'],'Inline action retains the existing passenger grid columns');
    const original=ctx.flightPassenger(travellers[index],{flightIndex:1});
    assert.equal(row.slice(row.indexOf('<span class="flight-cabin"')),original.slice(original.indexOf('<span class="flight-cabin"')).replace(/<\/div>$/,''),'Cabin and ticket rendering stays unchanged');
    if(index<4){
     const button=row.match(/<button\b[^>]*class="flight-seat"[^>]*>([\s\S]*?)<\/button>/);
     assert.ok(button,'Recorded seat is a native button');
     assert.match(button[0],/type="button"/);assert.match(button[0],/data-seat-flight="1"/);assert.match(button[0],/aria-haspopup="dialog"/);
     assert.ok(button[0].includes('data-seat-passenger="'+index+'"'),'Seat action carries the original passenger index');
     assert.match(button[0],/aria-label="[^"]+"/);assert.doesNotMatch(button[0],/role="img"|disabled|tabindex="-1"/,'Native button supports keyboard focus and activation');
     assert.ok(button[1].includes(ctx.lineIcon('seat')));assert.ok(button[1].includes(travellers[index].seat.replace(/^(\d+)([A-Z])$/,'$1 $2')));
    }else{
     assert.match(row,/<span class="flight-seat"/);assert.doesNotMatch(row,/data-seat-flight/);assert.match(row,/class="flight-missing"/,'Missing seat retains its dotted noninteractive indicator');
    }
   });
  }
  const saved=JSON.stringify(flight);
  for(const changes of [{scope:'pre-trip'},{aircraftLayout:undefined},{aircraftLayout:{seatGroups:[['A','A']]}},{travellers:[{en:'Missing seat',zh:'缺失座位'}]}]){
   Object.assign(flight,changes);const card=ctx.flightCards(flight.date,flight.number);
   if(changes.travellers){assert.doesNotMatch(card,/data-seat-flight/);assert.match(card,/<span class="flight-seat"/);}
   else assert.equal((card.match(/data-seat-flight="1"/g)??[]).length,4,'Known seats retain the same buttons without a verified diagram');
   for(const key of Object.keys(flight))delete flight[key];Object.assign(flight,JSON.parse(saved));
  }
 }
 assert.equal(JSON.stringify(tripData),before,'Seat actions preserve all source records');
 const handlers=[],opened=[];
 ctx.panel={addEventListener(type,handler){if(type==='click')handlers.push(handler);}};
 ctx.openFlightSeats=(index,passengerIndex)=>opened.push([index,passengerIndex]);
 const listenerStart=script.indexOf("panel.addEventListener('click',async event=>{\n const seatButton=");
 assert.ok(listenerStart>=0,'Seat action uses the shared delegated click handler');
 vm.runInContext(script.slice(listenerStart,script.indexOf('\nfunction flightCabin(',listenerStart)),ctx);
 assert.equal(handlers.length,1);
 for(let index=0;index<4;index++)handlers[0]({target:{closest(selector){assert.equal(selector,'[data-seat-flight]');return {dataset:{seatFlight:'1',seatPassenger:String(index)}};}}});
 assert.deepEqual(opened,[[1,0],[1,1],[1,2],[1,3]],'Every seat click routes the original flight and passenger indexes');
 console.log('Inline seat buttons passed: original source index, grouped passengers, native accessible actions, delegated routing, unchanged columns and consistent unknown/pre-trip seat actions in both languages and views.');
}

// Snapshot age is elapsed time from the displayed snapshot, never a fresh Sheets read.
{
 const target={textContent:'',hidden:false},stamp='2099-01-01T00:00:00Z',start=Date.parse(stamp);
 const ctx=renderer(['snapshotAge','snapshotAgeMarkup','updateSnapshotAge'],{snapshotDate:stamp,view:'about',document:{documentElement:{lang:'en'},getElementById:()=>target}});
 assert.equal(ctx.snapshotAge(stamp,start+((1440+120+3)*60000)),'1 day 2 hours 3 mins ago');
 assert.equal(ctx.snapshotAge('2099-01-01T08:00:00+08:00',start+60000),'1 min ago','Timezone offsets refer to the same instant');
 assert.equal(ctx.snapshotAge(stamp,start+((2*1440+60+1)*60000)),'2 days 1 hour 1 min ago');
 assert.equal(ctx.snapshotAge(stamp,start+86400000),'1 day 0 hours 0 mins ago');
 assert.equal(ctx.snapshotAge(stamp,start+59999),'Just now');
 assert.equal(ctx.snapshotAge(stamp,start-1),'','Future times never claim a negative age');
 assert.equal(ctx.snapshotAge('invalid',start),'','Invalid timestamps never become NaN age labels');
 ctx.updateSnapshotAge(start+60000);assert.equal(target.textContent,' · 1 min ago');
 ctx.updateSnapshotAge(start+120000);assert.equal(target.textContent,' · 2 mins ago','The visible age can update without reloading the page');
 ctx.document.documentElement.lang='zh-Hans';ctx.updateSnapshotAge(start+((1440+120+3)*60000));assert.equal(target.textContent,' · 1 天 2 小时 3 分钟前');
 ctx.updateSnapshotAge(start-1);assert.equal(target.hidden,true);
 assert.match(html,/setInterval\(\(\)=>updateSnapshotAge\(\),60000\)/);
 assert.match(html,/visibilitychange[^\n]+updateSnapshotAge/,'Returning to the page refreshes an age after background timer throttling');
 console.log('Snapshot age passed: elapsed day/hour/minute arithmetic, bilingual labels, offsets, minute updates and future/invalid guards.');
}

{
 const fixture=walkingFixture([{id:'retained',estimatedSteps:5000}], [{sourceOrder:1,scheduleState:{originDate:'2099-01-01',skipped:true}}]);
 fixture.tripData.sections.route[fixture.day.date].scheduleAdjusted=true;
 assert.equal(fixture.context.walkingSummaryData(fixture.day),null,'Revised plans cannot reuse stale aggregate walking totals');
 const ctx=renderer(['movedStopReferences','routeStop','timedStop','lineIcon','activityIcon','timelineMarker','timelineIcon','timelineTime','readableParagraph','formatTimes'],{
  canonicalStop:()=>({}),bookedFlightForStop:()=>null,bookedHotelForStop:()=>null,stopPhoto:()=>null,image:()=>'',
  walkingDetails:()=>'',routeLeg:()=>{throw Error('Inactive attraction cannot show a timed inbound leg');},attractionGuide:()=>'<p>Retained guide</p>',journeyGroups:()=>{throw Error('Skipped activity cannot have active inbound journey');}
 });
 const date='2099-01-01',later='2099-01-02',stop={title:['Example stop','示例景点'],note:['Unique original note','独特原注释'],scheduleState:{originDate:date,skipped:true}};
 ctx.tripData.sections.route[later]={stops:[stop]};const before=JSON.stringify(ctx.tripData);
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const output=ctx.routeStop(stop,0,{date:later,stops:[]});
  assert.match(output,/timed-stop-card/);assert.match(output,/schedule-skipped-card/);assert.match(output,/Retained guide/);assert.doesNotMatch(output,/<details[^>]* open|rail-time|stop-card-time|Skipped<|已跳过</);
  const untimed=ctx.routeStop({...stop,leg:{},scheduleState:{originDate:date,skipped:false,unscheduled:true}},0,{date:later,stops:[]});assert.match(untimed,/timed-stop-card/);assert.doesNotMatch(untimed,/rail-time|stop-card-time|schedule-skipped-card/);
  assert.match(ctx.movedStopReferences({date}),/2099-01-02/);assert.equal(ctx.movedStopReferences({date:later}),'');
 }
 assert.equal(JSON.stringify(ctx.tripData),before,'Skipped rendering and moved reference never mutate source');
 const panel=renderer(['routePanel','movedStopReferences'],{trip:[{date}],mapPanel:()=>'<div>Saved map</div>',dailyWalking:()=>'',link:()=>'',routeStop:()=>'',journeyGroups:()=>'',dinnerOptions:()=>'',hotelEndpoint:()=>''});
 const output=panel.routePanel({scheduleAdjusted:true,map:{},stops:[]},{date});assert.doesNotMatch(output,/original-route|Original route reference|journey maps/);assert.match(output,/Saved map/,'Adjusted days keep the active daily map visible');
 console.log('Flexible renderer states passed: retained dotted skipped disclosure, immutable original-day references, stale aggregate suppression and visible current-day map context in both languages. Browser geometry remains unverified.');
}

{
 let calls=0;
 const ctx=renderer(['mountDayMap'],{showMap:()=>{calls++;}});
 ctx.mountDayMap({markers:[['a','1'],['b','2']]},'2099-01-01',true);assert.equal(calls,1,'Adjusted current map mounts immediately, without a hidden reference disclosure');
 ctx.mountDayMap({markers:[['a','1']]},'2099-01-01',false);assert.equal(calls,2,'One prepared location still mounts a full map');
 ctx.mountDayMap({markers:[]},'2099-01-01',false);assert.equal(calls,2,'Missing coordinates keep the empty state instead of initializing invalid bounds');
}


{
 const first='2099-01-01',second='2099-01-02';
 const original={date:first,stops:[{id:'source-a'},{id:'source-b'},{id:'source-c'}]};
 const current={date:second,stops:[{id:'source-c'},{id:'source-a'},{id:'source-d'}]};
 const points={a:[35,135,'A place','甲地'],b:[35.1,135.1,'B place','乙地'],c:[36,136,'C place','丙地'],invalid:[NaN,1,'Invalid','无效']};
 const stale={fit:['b'],markers:[['b','1']],walk:['b','a'],walkSummary:{km:9,minutes:99}};
 const route={scheduleAdjusted:true,map:stale,stops:[
  {sourceId:'source-c',sourceOrder:1},{sourceId:'source-a',sourceOrder:2},
  {sourceId:'source-d',sourceOrder:3,scheduleState:{skipped:true}}
 ]};
 const tripData={days:[original,current],sections:{points,arrival:{[first]:{map:{fit:['a'],markers:[['a','source-a']]}}},route:{
  [first]:{stops:[{sourceId:'source-b'}],map:{fit:['b','c'],markers:[['b','source-b'],['c','source-c'],['invalid','source-d']]}},[second]:route
 }}};
 const before=JSON.stringify(tripData),ctx=renderer(['currentDayMap','mapPanel','routePanel','movedStopReferences'],{
  tripData,trip:[original,current],point:key=>points[key],mapPoint:key=>'https://example.com/'+key,mapsButton:(label,url)=>'<a href="'+url+'">'+label+'</a>',dailyWalking:()=>'',link:()=>'',routeStop:()=>'',journeyGroups:()=>'',dinnerOptions:()=>'',hotelEndpoint:()=>''
 });
 const config=ctx.currentDayMap(route,current);
 assert.deepEqual(JSON.parse(JSON.stringify(config.markers)),[['c','1'],['a','2']],'Current stop IDs select transferred/reordered positions and numeric current labels');
 assert.deepEqual(JSON.parse(JSON.stringify(config.fit)),['c','a'],'Current pins determine bounds, excluding the stale original fit');
 assert.equal(config.walk,undefined);assert.equal(config.walkSummary,undefined,'Adjusted route does not borrow original walking geometry or totals');
 for(const language of ['en','zh-Hans']){
  ctx.document.documentElement.lang=language;const markup=ctx.routePanel(route,current,config);
  assert.match(markup,/id="day-map"/,'Stable-source current map is expanded');
  assert.doesNotMatch(markup,/original-route|Original route reference|原行程路线参考|journey maps|source-a|source-c/,'Current map does not expose technical IDs or stale-route warnings');
 }
 assert.equal(JSON.stringify(tripData),before,'Current map selection preserves original, moved and skipped source records');
 const retained={...route,stops:[{sourceId:'source-a',sourceOrder:2,scheduleState:{skipped:true}}]};
 assert.equal(ctx.currentDayMap({...retained,stops:[{sourceId:'source-a',sourceOrder:2,scheduleState:{skipped:false,unscheduled:true}}]},current).markers.length,0,'Restored untimed attractions do not add active map pins');
 const empty=ctx.currentDayMap(retained,current);assert.equal(empty.markers.length,0);assert.match(ctx.mapPanel(empty),/id="day-map"/,'All-skipped days retain an honest empty map rather than stale pins');
 assert.deepEqual(plain(ctx.currentDayMap({stops:[],map:stale},{date:first,stops:[]}).markers),[['b','1']],'Unchanged legacy map retains its explicitly prepared locations');
 const canonical=ctx.currentDayMap({stops:[{sourceOrder:2}]},current);assert.equal(canonical.markers[0][0],'a','Canonical day stop ID is a valid binding without a sourceId overlay');
 const single=ctx.mapPanel(canonical);assert.match(single,/id="day-map"/,'Single location keeps a full daily map');
 const invalid=ctx.currentDayMap({stops:[{sourceId:'source-d'}]},current);assert.deepEqual(plain(invalid.markers),[],'Malformed coordinates never become current-map positions');
 const multiple=structuredClone(tripData);multiple.sections.arrival.extra={map:{markers:[['b','source-a'],['a','source-a']]}};ctx.tripData=multiple;
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.currentDayMap({stops:[{sourceId:'source-a'}]},current).markers)),[['a','1'],['b','1']],'A bound ferry activity retains both prepared terminal points without duplicating identical bindings');
 let mounted;const mount=renderer(['mountDayMap'],{panel:{querySelector:()=>assert.fail('Current map does not use original disclosure')},showMap:value=>mounted=value});
 mount.mountDayMap(config,second,true);assert.equal(mounted,config,'Expanded panel and Leaflet mount share the computed current config');
 mounted=null;mount.mountDayMap(canonical,second,true);assert.equal(mounted,canonical,'Single-location map initializes Leaflet');mounted=null;mount.mountDayMap(empty,second,true);assert.equal(mounted,null,'An all-skipped current map never calls Leaflet with empty bounds');
 assert.match(sourceForFunction('show'),/const mapConfig=currentDayMap\(header,current\)/);
 assert.match(sourceForFunction('show'),/routePanel\(route,current,mapConfig\)/);
 assert.match(sourceForFunction('show'),/mountDayMap\(mapConfig,current.date/,'Panel and mount use one current-map selection');
}

{
 // Ground-only day maps follow source-bound arrival, intercity and departure
 // events. A flight's two airport points must never pull its overseas endpoint
 // into the ground route, including separately recorded pre/post-trip flights.
 const dates=['2099-02-01','2099-02-02','2099-02-03'];
 const points={home:[1,100,'Home airport','出发地机场'],arrive:[25,120,'Arrival airport','抵达机场'],hotelA:[25.1,120.1,'First hotel','第一家酒店'],oldTown:[25.2,120.2,'Old town','古城'],stationA:[25.3,120.3,'City A station','甲城站'],stationB:[26,121,'City B station','乙城站'],hotelB:[26.1,121.1,'Second hotel','第二家酒店'],depart:[26.3,121.3,'Departure airport','离境机场'],optional:[26.2,121.2,'Optional garden','备选花园']};
 const arrivalDay={date:dates[0],stops:[{id:'inbound',type:'Flight'},{id:'arrival-transfer',title:'Airport transfer',type:'Transit'},{id:'town',title:'Old town',type:'Attraction'}]};
 const transferDay={date:dates[1],stops:[{id:'rail',title:'City A to City B',type:'Transit'},{id:'garden',title:'Optional garden',type:'Attraction',scheduleState:{skipped:true}}]};
 const departureDay={date:dates[2],stops:[{id:'departure-transfer',title:'Airport transfer',type:'Transit'},{id:'outbound',type:'Flight'}]};
 const arrival={stops:[{sourceOrder:1},{sourceOrder:2},{sourceOrder:3}],map:{markers:[['home','inbound'],['arrive','inbound'],['arrive','arrival-transfer'],['hotelA','arrival-transfer'],['oldTown','town']]}};
 const transfer={scheduleAdjusted:true,stops:[{sourceOrder:1},{sourceOrder:2}],map:{markers:[['hotelA','rail'],['stationA','rail'],['stationB','rail'],['hotelB','rail'],['optional','garden']],walk:['optional','hotelB'],walkSummary:{minutes:15,km:1}}};
 const departure={stops:[{sourceOrder:1},{sourceOrder:2}],map:{markers:[['hotelB','departure-transfer'],['depart','departure-transfer'],['depart','outbound'],['home','outbound']]}};
 const tripData={days:[arrivalDay,transferDay,departureDay],sections:{points,arrival:{[dates[0]]:arrival},route:{[dates[1]]:transfer,[dates[2]]:departure},bookings:{flights:[{scope:'pre-trip',date:'2099-01-31',route:'Home → Connection'},{scope:'post-trip',date:'2099-02-04',route:'Connection → Home'}]}}};
 const ctx=renderer(['currentDayMap','mapPanel'],{tripData});const before=JSON.stringify(tripData);
 const first=ctx.currentDayMap(arrival,arrivalDay);assert.deepEqual(plain(first.markers),[['arrive','1'],['hotelA','1'],['oldTown','2']]);assert.equal(first.fit[0],'arrive','First map starts at destination arrival airport');assert.ok(!first.fit.includes('home'),'Inbound overseas flight endpoint is excluded');
 const between=ctx.currentDayMap(transfer,transferDay);assert.deepEqual(plain(between.fit),['hotelA','stationA','stationB','hotelB'],'Internal transfer map retains both cities and intermediate ground stations in source order');assert.ok(!between.fit.includes('optional'));assert.equal(between.walk,undefined,'Adjusted intercity plan cannot borrow the old optional walking route');
 const last=ctx.currentDayMap(departure,departureDay);assert.deepEqual(plain(last.fit),['hotelB','depart']);assert.equal(last.fit.at(-1),'depart','Final map ends at destination departure airport');assert.ok(!last.fit.includes('home'),'Outbound flight and later connection do not appear');
 const mixed=ctx.currentDayMap({...arrival,map:{markers:[['arrive','A'],['oldTown','town'],['hotelA','H']]},stops:[{sourceOrder:3}]},arrivalDay);assert.deepEqual(plain(mixed.markers),[['oldTown','1'],['hotelA','•']],'Prepared legacy hotel pins survive without reordering active events; an unbound airport needs ground-reference evidence');
 const reordered=ctx.currentDayMap({...arrival,map:{markers:[['oldTown','town'],['hotelA','arrival-transfer'],['arrive','arrival-transfer']]}},arrivalDay);assert.deepEqual(plain(reordered.fit),['arrive','hotelA','oldTown'],'Old marker order cannot reorder the current active itinerary');
 const legacyDay={date:dates[0],stops:[{id:'f',type:'Flight'},{id:'g',title:'Airport ground transfer',type:'Transit'}]};const legacy={direction:[['Ground transfer','地面接驳'],'arrive','hotelA','transit'],map:{fit:['home','arrive','hotelA'],markers:[['home','1'],['arrive','2'],['hotelA','3']]}};
 const legacyData={days:[legacyDay],sections:{points,arrival:{[dates[0]]:legacy},route:{}}};const legacyCtx=renderer(['currentDayMap'],{tripData:legacyData});const legacyMap=legacyCtx.currentDayMap(legacy,legacyDay);assert.deepEqual(plain(legacyMap.fit),['arrive','hotelA'],'Numeric legacy flight-origin airport is excluded while explicit ground arrival is retained');assert.equal(legacyMap.orderedStops,false,'Unbound numeric pins do not certify a sequential or parallel-group route');
 const typedRoute={scheduleAdjusted:true,stops:[{sourceId:'typed',sourceOrder:1,title:['Museum','博物馆'],leg:{from:'hotelA',to:'oldTown',mode:'walking'}}],journey:[{placement:'start',legs:[{from:'arrive',to:'hotelA',mode:'transit'}]}]};
 const typedMap=ctx.currentDayMap(typedRoute,{date:dates[0],stops:[{id:'typed',title:'Museum',type:'Attraction'}]});assert.deepEqual(plain(typedMap.fit),['arrive','hotelA','oldTown'],'A source start journey and typed active leg map correctly even without saved map markers');assert.equal(typedMap.missingLocations.length,0,'A known typed ground destination is not falsely reported missing');
 const unmatched=ctx.currentDayMap({stops:[{id:'unknown',title:'Unlocated gallery',type:'Attraction'}],map:{markers:[['oldTown','1']]}},{date:dates[0],stops:[]});assert.deepEqual(plain(unmatched.missingLocations),['Unlocated gallery'],'A numeric legacy marker does not silently certify an unmatched event');
 const pairedDay={date:dates[0],stops:[{id:'paired-unmapped',title:'Unlocated gallery',titleZh:'未定位画廊',type:'Attraction'}]};const pairedMap=ctx.currentDayMap({stops:[{sourceOrder:1}]},pairedDay);ctx.document.documentElement.lang='zh-Hans';assert.deepEqual(plain(pairedMap.missingLocations),[['Unlocated gallery','未定位画廊']],'Internal coverage retains canonical bilingual titles');assert.doesNotMatch(ctx.mapPanel(pairedMap),/未定位画廊|Unlocated gallery|day-map-missing/,'Unlocated stops stay out of the public map widget');ctx.document.documentElement.lang='en';
 const coarseRoute={stops:[{sourceId:'rail-loop',sourceOrder:1,leg:{from:'oldTown',to:'stationA',mode:'walking'}}],journey:[{placement:'before',sourceOrder:1,legs:[{from:'oldTown',to:'stationA',mode:'walking'},{from:'stationA',to:'stationB',mode:'transit'}]}]};const coarseDay={date:dates[1],stops:[{id:'rail-loop',title:'Rail to City B',type:'Transit'}]};const detailedMap=ctx.currentDayMap(coarseRoute,coarseDay);assert.deepEqual(plain(detailedMap.fit),['oldTown','stationA','stationB'],'A shorter typed prefix never sends the map back to the origin after the detailed train arrives');
 const loopRoute={...coarseRoute,journey:[{placement:'before',sourceOrder:1,legs:[{from:'oldTown',to:'stationA',mode:'walking'},{from:'stationA',to:'oldTown',mode:'walking'}]}],stops:[{sourceId:'rail-loop',sourceOrder:1}]};assert.deepEqual(plain(ctx.currentDayMap(loopRoute,coarseDay).markers.map(([key])=>key)),['oldTown','stationA','oldTown'],'A true prepared A→B→A return loop remains intact');
 const missing=ctx.currentDayMap({stops:[{title:['Museum','博物馆'],sourceId:'missing'}]}, {date:dates[2],stops:[]});assert.equal(missing.markers.length,0);
 for(const lang of ['en','zh-Hans']){ctx.document.documentElement.lang=lang;const output=ctx.mapPanel(missing);assert.match(output,/id="day-map"/);assert.match(output,lang==='en'?/Map locations missing/:/地图位置缺失/,'An empty map retains its bilingual empty state');assert.doesNotMatch(output,/Museum|博物馆|day-map-missing|<details/,'Maps never list unlocated stops');assert.doesNotMatch(ctx.mapPanel({...first,missingLocations:missing.missingLocations}),/Map locations missing|地图位置缺失|Museum|博物馆|<details/,'Located maps render without missing-stop diagnostics');}
 const mapTarget={innerHTML:'',hidden:false},drawn=[],pinCalls=[],bounds=[];
 const mapCtx=renderer(['showMap'],{tripData,document:{documentElement:{lang:'en'},getElementById:()=>mapTarget},window:{L:true},point:key=>points[key],L:{map:target=>{assert.equal(target,mapTarget);return {fitBounds:(positions,options)=>bounds.push({positions,options})};},tileLayer:()=>({addTo(){}}),polyline:(positions,options)=>{drawn.push({positions,options});return {addTo(){}};}},addRoutePins:(_,markers)=>pinCalls.push(markers),drawWalkingRoute:()=>assert.fail('No unverified walking route should be requested')});
 mapCtx.showMap(first,dates[0]);assert.deepEqual(plain(drawn[0].positions),plain(first.markers.map(([key])=>points[key].slice(0,2))));assert.equal(drawn[0].options.interactive,false);assert.equal(drawn[0].options.dashArray,'4 6','Ordered connections remain visually schematic');
 mapCtx.showMap({fit:['depart'],markers:[['depart','1']]},dates[2]);assert.equal(pinCalls.length,2);assert.equal(bounds.at(-1).options.maxZoom,15,'A single airport pin has bounded usable zoom');assert.equal(drawn.length,1,'Single-location map does not fabricate a connection');
 mapCtx.window.L=false;mapCtx.showMap(first,dates[0]);assert.equal(mapTarget.hidden,false);assert.match(mapTarget.innerHTML,/Map unavailable/,'Tile-library failure is visible rather than hiding the map slot');
 assert.equal(JSON.stringify(tripData),before,'Day map projection never writes flight, stay, source or skipped-option data');
 const blank=ctx.currentDayMap(undefined,{date:dates[0],stops:[]});assert.match(ctx.mapPanel(blank),/id="day-map"/,'Blank prepared trips retain the map empty state');
 assert.match(sourceForFunction('simpleDay'),/dailyWalking/);assert.doesNotMatch(sourceForFunction('simpleDay'),/mapPanel\(null\)/,'Simple-day map is supplied by show rather than duplicated inside the timeline');
 assert.match(sourceForFunction('show'),/mapPanel\(mapConfig\)\+simpleDay\(day\)/,'Days without route overlays still receive a daily map');
 console.log('Ground itinerary maps passed: arrival airport first, both-city station order, departure airport last, excluded overseas flights/connections, singleton/empty maps, retained endpoints, skipped options and internal bilingual coverage without public missing-stop lists.');
}

// Accepted attraction controls and detail ownership stay independent of source editing.
{
 const ctx=renderer(['attractionGuide','guideSection','guideList','readableParagraph','formatTimes','guideGallery','guideShops','guideRestaurants','guideAlternative','guidePrice','practicalInfo'],{highlightCards:()=>''});
 const guide={about:['Short intro','简短介绍'],aboutExtended:['Full history','完整历史'],visitorInfo:{notes:['Entry is through the east gate.','从东门进入。']},tips:['Entry is through the east gate.','从东门进入。']};
 const before=JSON.stringify(guide);
 for(const lang of ['en','zh-Hans']){ctx.document.documentElement.lang=lang;const out=ctx.attractionGuide(guide,{compactAbout:true,contextNote:['Bring cash.','携带现金。'],fullTitle:'Example Garden and Historic Museum Complex'});const note=lang==='en'?'Entry is through the east gate.':'从东门进入。';assert.equal(out.split(note).length-1,1,'Identical visitor notes/tips appear once');assert.ok(out.includes(lang==='en'?'Bring cash.':'携带现金。'));assert.ok(out.indexOf(lang==='en'?'Visit plan & practical information':'游览安排与实用信息')<out.indexOf(lang==='en'?'Bring cash.':'携带现金。'));assert.doesNotMatch(out,/Example Garden and Historic Museum Complex/,'The card title is never manufactured into story content');assert.ok(!out.startsWith('<p>'),'No loose introduction before the reading sections');}
 assert.equal(JSON.stringify(guide),before);
}

// Compact widget headers preserve venue/branch identifiers and full detail text.
{
 const ctx=renderer(['widgetHeading','widgetHeadingHtml']);
 assert.equal(ctx.widgetHeading('Lunch near the hotel → Yantai Hill Park, 14 Meiwu Road (烟台山公园，梅坞路14号)'), 'Lunch near the hotel → Yantai Hill Park');
 for(const name of ['JI Hotel Dongjiekou','East Street Shopping Lane','No. 2 Aiguo Road','South Putuo Temple East Gate','Terminal 2'])assert.equal(ctx.widgetHeading(name),name);
 assert.equal(ctx.widgetHeading('JI Hotel (Dongjiekou)'), 'JI Hotel (Dongjiekou)');
 assert.equal(ctx.widgetHeading('JI Hotel Dongjiekou (全季酒店东街口店)'), 'JI Hotel Dongjiekou');
 assert.equal(ctx.widgetHeading('Yantai Hill Park (烟台山公园)'), 'Yantai Hill Park');
 assert.equal(ctx.widgetHeading('JI Hotel, 39 Yanzhi Lane'), 'JI Hotel');
 assert.equal(ctx.widgetHeading('南普陀寺'), '南普陀寺');
 assert.equal(ctx.widgetHeading(''), '');
 ctx.document.documentElement.lang='zh-Hans';
 assert.equal(ctx.widgetHeading('烟台山公园，梅坞路14号'), '烟台山公园');
 assert.equal(ctx.widgetHeading('烟台山公园（梅坞路14号）'), '烟台山公园');
 assert.equal(ctx.widgetHeading('烟台山公园(梅坞路14号)'), '烟台山公园');
 assert.equal(ctx.widgetHeading('全季酒店（东街口店）'), '全季酒店（东街口店）');
 assert.equal(ctx.widgetHeadingHtml('<strong>烟台山公园，梅坞路14号</strong>'), '<strong>烟台山公园</strong>');
}

// Expanded attraction content must add substance instead of manufacturing a story from its name.
{
 const ctx=renderer(['attractionGuide','guideSection','guideList','highlightCards','readableParagraph','formatTimes','guideGallery','guideShops','guideRestaurants','guideAlternative','guidePrice','practicalInfo','timedStop','lineIcon','timelineMarker','activityIcon','timelineIcon','image']);
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const name=lang==='en'?'Nanhou lantern stroll (南后街)':'南后街灯笼漫步';
  const note=['Optional stroll; arrival remains unverified.','可选漫步；抵达时间仍未核实。'];
  const guide={};const before=JSON.stringify({guide,note});
  const details=ctx.attractionGuide(guide,{compactAbout:true,fullTitle:name,contextNote:note});
  assert.doesNotMatch(details,/Story & context|历史与背景|<h4>/,'A title alone never creates a story section');
  const card=ctx.timedStop(name,'21:15',details,{type:'Visit',schedule:['21:15',20]});
  assert.doesNotMatch(card,/widget-location-details/,'Translated name alone creates no stray detail paragraph');
  assert.match(card,lang==='en'?/arrival remains unverified/:/抵达时间仍未核实/);
  const address=ctx.timedStop(lang==='en'?'Park, 14 Example Road (公园，示例路14号)':'公园（示例路14号）','15:00','<p>Distinct note</p>',{type:'Visit'});
  assert.match(address,/widget-location-details/,'A real full address stays in expanded details');
  assert.match(address,/示例路14号/);
  assert.equal(JSON.stringify({guide,note}),before);
 }
 const copy='15:00–15:40 Park → pavilion; leave downhill. 15:40–16:40 Church; booking still unverified. 16:40–17:30 Riverside; sunset is a planning target.';
 const plan=ctx.guideVisitPlan(copy);
 assert.equal((plan.match(/<li>/g)||[]).length,3,'Explicit route stages become three readable steps');
 for(const part of ['leave downhill','booking still unverified','sunset is a planning target'])assert.match(plan,new RegExp(part),'Preserve qualifications');
 assert.doesNotMatch(ctx.guideVisitPlan('20 minutes strolling; return time unknown.'),/<ol/,'No invented clock or stage');
 ctx.document.documentElement.lang='en';
 assert.equal(ctx.widgetHeading('Clock Tower → West Street (钟楼→西街)'), 'Clock Tower → West Street');
 assert.equal(ctx.widgetHeading('Clock Tower → West Street (钟楼→'), 'Clock Tower → West Street');
 assert.equal(ctx.widgetHeading('Gong Lane → hotel bags'),'Gong Lane → Hotel bags');
 assert.equal(ctx.widgetHeading('hotel bags → Fuzhou Station'),'Hotel bags → Fuzhou Station');
 assert.equal(ctx.widgetHeading('JI Hotel Dongjiekou → No. 2 Aiguo Road'),'JI Hotel Dongjiekou → No. 2 Aiguo Road');
 assert.match(html,/\.overview-row \.row-copy>strong\{[^}]*white-space:nowrap;[^}]*text-overflow:ellipsis/,'Overview titles stay on one line without shrinking text');
 assert.match(sourceForFunction('updateScheduleDraftStatus'),/button\.hasAttribute\('data-schedule-unavailable'\)/,'Status updates preserve disabled reasons');
 for(const native of [false,true]){
  ctx.appManagedEndpoint=()=>native?'/native-runtime':'';
  ctx.activeTrip={key:'sample'};
  const stop={sourceId:'stable-visit',title:['Garden','花园'],type:'Visit',timing:{start:'15:00',minutes:30}};
  const tools=ctx.scheduleStopActions(stop,'2099-01-01',{traffic:true});
  assert.equal((tools.match(/disabled data-schedule-unavailable/g)||[]).length,2,'Unavailable edit and skip remain visible and disabled');
  const card=ctx.timedStop('Garden','15:00','<p>Useful visitor note</p>',{type:'Visit',editorStop:stop,editorDate:'2099-01-01'});
  assert.match(card,/data-attraction-expand aria-expanded="false"/,'Expansion remains independently enabled');
  assert.doesNotMatch(card,/<button[^>]*disabled[^>]*data-attraction-expand/);
 }
}

// Archive and route copy stays readable without rewriting source records.
{
 const date='2099-01-02',image='example-retained-gallery';
 const data={images:{[image]:{path:'/images/example.webp'}},sections:{route:{},planning:{items:[
  {id:'older-a',name:['Example University','示例大学'],status:'deferred',proposedDate:date,reason:['Replaced by the current plan. ['+image+']','已由当前安排替代。 ['+image+']']},
  {id:'older-b',name:['Example University','示例大学'],status:'deferred',proposedDate:date,reason:['Retained primary image: '+image+' Reservation remains unverified.','保留主图引用：'+image+' 预约仍未核实。']}
 ]}}};
 const before=JSON.stringify(data);
 const ctx=renderer(['planningItems','planningReason','readableParagraph','formatTimes','sourceLinks','externalUrl','timelineIcon'],{tripData:data});
 for(const lang of ['en','zh-Hans']){
  ctx.document.documentElement.lang=lang;
  const out=ctx.planningItems(date);
  assert.equal((out.match(/<li><strong>/g)||[]).length,1,'Same named deferred option/day renders once across distinct historical IDs');
  assert.doesNotMatch(out,/Pending itinerary decisions|待决定的行程|example-retained-gallery|Retained primary image:/);
  assert.match(out,lang==='en'?/Itinerary history/:/行程历史/);
  assert.match(out,lang==='en'?/Reservation remains unverified/:/预约仍未核实/);
  assert.equal(JSON.stringify(data),before,'All historical source identities/captions remain intact');
  const links=ctx.sourceLinks([{url:'https://example.org/a',label:['example.org','example.org']},{url:'https://example.org/b',label:['example.org','example.org']}]);
  assert.match(links,lang==='en'?/Reference 1/:/参考资料 1/);
  assert.match(links,lang==='en'?/Reference 2/:/参考资料 2/);
 }
 assert.equal(ctx.timelineIcon(['HSR target']),'train','HSR uses train icon without inferring a route from station names');
}


// Journey headings describe actual locations, never preceding meal activities or bags.
{
 const hotel=['JI Hotel Riverside Branch','全季酒店（江滨店）'],hotelKey='JI Hotel Riverside Branch';
 const stays={[hotelKey]:{displayName:hotel,nameZh:hotel[1]},'Earlier hotel alias':{displayName:hotel,nameZh:hotel[1]}};
 const points={district:[1,2,'Historic Quarter (district centre)','历史街区（街区中心）']};
 const functions=['mapsButton','journeyGroups','journeyMap','journeyReferenceLabel','lineIcon','timelineMarker','timelineIcon','readableParagraph','externalUrl','formatTimes','stayName','timedStop','activityIcon'];
 const station=['Example Railway Station','示例火车站'],leg={from:station,to:hotel,mode:['DiDi','滴滴'],duration:['~20 min','约20分钟'],map:'https://uri.amap.com/search?keyword=exact-hotel'};
 const meal={id:'train-lunch',kind:'lunch',placement:'before',title:['Lunch on the train','列车上午餐'],timing:{start:'12:35',minutes:40},note:['Buy food before boarding.','上车前购买餐食。']};
 const afterTrain={id:'train-hotel',placement:'before',sourceOrder:1,suggestedStart:'13:29',title:['Station → hotel','车站 → 酒店'],legs:[leg],meals:[meal]};
 const districtLeg={from:['Side Lane, Historic Quarter (历史街区小巷)','历史街区小巷'],to:hotel,mode:['Walk','步行'],duration:['~10 min','约10分钟'],map:'https://uri.amap.com/search?keyword=hotel-pickup'};
 const secondLeg={from:hotel,to:station,mode:['DiDi','滴滴'],duration:['~30 min','约30分钟'],map:'https://uri.amap.com/search?keyword=exact-station'};
 const staged={id:'bags-chain',placement:'before',sourceOrder:1,title:['Side Lane → hotel bags → station','小巷 → 酒店取行李 → 车站'],legs:[districtLeg,secondLeg]};
 const restaurant=['Chosen Noodle House','已选面馆'],restaurantMap='https://www.google.com/maps/dir/?api=1&origin=Chosen+Noodle+House&destination=Example+Garden&travelmode=walking';
 const selected={id:'restaurant-garden',placement:'before',sourceOrder:1,title:['After lunch','午餐后'],meals:[{...meal,id:'restaurant-lunch',title:['Lunch at Chosen Noodle House','在已选面馆午餐']}],legs:[{from:restaurant,to:['Example Garden','示例花园'],mode:['Walk','步行'],duration:['~15 min','约15分钟'],map:restaurantMap}]};
 const source={sections:{route:{},arrival:{},stays,points}},before=JSON.stringify([source,afterTrain,staged,selected]);
 for(const trip of ['china','japan','penang7'])for(const language of ['en','zh-Hans']){
  const ctx=renderer(functions,{tripData:source,activeTrip:{key:trip},image:()=>''},language),zh=language!=='en';
  const out=ctx.journeyGroups({journey:[afterTrain]},'before',1),header=zh?'示例火车站 → 全季酒店':'Example Railway Station → JI Hotel';
  assert.ok(out.includes('>'+header+'</summary>'),'Station remains origin after the train meal in every trip/language');
  assert.ok(out.includes(zh?'全季酒店（江滨店）':'JI Hotel Riverside Branch'),'Full prepared branch remains inside expanded details');
  assert.ok(out.includes('<strong>'+(zh?'滴滴':'DiDi')+'</strong>'),'Transport mode is explicit in the disclosure');
  assert.ok(out.includes(meal.title[zh?1:0])&&out.includes(meal.note[zh?1:0]),'Meal context remains in its own chronological widget');
  assert.ok(out.includes(leg.map));assert.match(out,/datetime="13:29"/);
  const stages=ctx.journeyGroups({journey:[staged]},'before',1);
  for(const header of zh?['历史街区 → 全季酒店','全季酒店 → 示例火车站']:['Historic Quarter → JI Hotel','JI Hotel → Example Railway Station'])assert.ok(stages.includes('>'+header+'</summary>'),'Stage activity labels use source district/hotel/station locations: '+header+' actual '+(stages.match(/<summary[^>]*>[^<]*<\/summary>/g)||[]).join('|'));
  assert.ok(stages.includes(districtLeg.from[zh?1:0]),'Specific street/exit remains in expanded details');
  for(const item of staged.legs)assert.ok(stages.includes(item.map),'Exact original maps remain unchanged');
  assert.doesNotMatch(stages,/<summary[^>]*>[^<]*(?:hotel bags|酒店取行李)/i);
  const conditional=['JI Hotel Dongjiekou, or Nanhou entrance if choosing the stroll','东街口全季酒店；选赏灯则到南后街入口'];
  const branch=ctx.journeyGroups({journey:[{...afterTrain,meals:[],legs:[{...leg,to:conditional}]}]},'before',1);
  assert.ok(branch.includes('>'+ctx.widgetHeading(station[zh?1:0]+' → '+conditional[zh?1:0])+'</summary>'),'Actual hotel/Nanhou choice remains explicit in both language headers');
  for(const alternative of [conditional,['JI Hotel Riverside Branch unless the alternate entrance is chosen','若选其他入口则改到该处'],['JI Hotel Riverside Branch or ferry terminal','全季酒店或客运码头']]){
   const choice=ctx.journeyGroups({journey:[{...afterTrain,meals:[],legs:[{...leg,to:alternative}]}]},'before',1);
   assert.ok(choice.includes('>'+ctx.widgetHeading(station[zh?1:0]+' → '+alternative[zh?1:0])+'</summary>'),'Conditional endpoint suffixes never disappear under brand formatting');
  }
  const legacy=['JI Hotel Harbour Road Metro Branch','全季海港路地铁站酒店'];
  const legacyOut=ctx.journeyGroups({journey:[{...afterTrain,meals:[],legs:[{...leg,to:legacy}]}]},'before',1);
  assert.ok(legacyOut.includes('>'+(zh?'示例火车站 → 全季酒店':'Example Railway Station → JI Hotel')+'</summary>'),'Explicit legacy JI brand labels shorten without a stay binding');
  assert.ok(legacyOut.includes(legacy[zh?1:0]),'Legacy full branch remains in expanded details');
  const unboundTransfer=ctx.journeyGroups({journey:[{...afterTrain,meals:[],legs:[{...leg,from:legacy,to:hotel}]}]},'before',1);
  assert.ok(unboundTransfer.includes('>'+ctx.widgetHeading(legacy[zh?1:0]+' → '+hotel[zh?1:0])+'</summary>'),'Legacy same-brand transfers still retain distinct branch identities');
  const unknown=['Unbound Hotel Branch','未绑定酒店分店'],unknownLeg={...leg,to:unknown};
  const unknownOut=ctx.journeyGroups({journey:[{...afterTrain,meals:[],legs:[unknownLeg]}]},'before',1);
  assert.ok(unknownOut.includes(unknown[zh?1:0]),'Unbound hotel names retain their identifying branch');
  const other=['JI Hotel Station Branch','全季酒店（车站店）'];
  source.sections.stays[other[0]]={displayName:other};
  const transfer=ctx.journeyGroups({journey:[{...afterTrain,meals:[],legs:[{...leg,from:hotel,to:other}]}]},'before',1);
  assert.ok(transfer.includes('>'+ctx.widgetHeading(hotel[zh?1:0]+' → '+other[zh?1:0])+'</summary>'),'Same-brand hotel transfers retain both branches to distinguish endpoints');
  delete source.sections.stays[other[0]];
  const chosen=ctx.journeyGroups({journey:[selected]},'before',1);
  assert.ok(chosen.includes('>'+(zh?'已选面馆 → 示例花园':'Chosen Noodle House → Example Garden')+'</summary>'),'Selected restaurant stays the actual route origin');
  assert.ok(chosen.includes(restaurantMap.replaceAll('&','&amp;')),'Restaurant map is never replaced with a generic hotel map');
  assert.equal(ctx.stayName({displayName:hotel}),hotel[zh?1:0],'Standalone hotel heading preserves the identifying branch');
 }
 const modeCtx=renderer(['timelineIcon','activityIcon']);
 for(const mode of ['DiDi','滴滴'])assert.equal(modeCtx.timelineIcon(mode,'pin',true),'car');
 for(const mode of ['D9627 · UNCONFIRMED reference','D9627 · 未确认参考车次','G255','K123'])assert.equal(modeCtx.timelineIcon(mode,'pin',true),'train');
 for(const label of ['D9627 Gallery','Booking D9627','Room D9627'])assert.equal(modeCtx.activityIcon('Other',label),'attraction','Rail service IDs are interpreted only in prepared transport modes');
 const incomplete={...staged,title:['Hotel → ferry → museum','酒店 → 渡轮 → 博物馆'],legs:[districtLeg,{...secondLeg,from:hotel,to:['Departure Terminal','出发码头'],mode:['Ferry','渡轮']},{...secondLeg,from:['Arrival Terminal','到达码头'],to:station,mode:['Walk','步行']}]};
 const incompleteCtx=renderer(functions,{tripData:source,image:()=>''});
 const transfers=incompleteCtx.journeyGroups({journey:[incomplete]},'before',1);
 assert.equal((transfers.match(/data-journey-stage=/g)||[]).length,3,'All actual legs split even when aggregate title stage count is stale');
 assert.match(transfers,/Departure Terminal/);assert.match(transfers,/Arrival Terminal/);
 assert.equal((transfers.match(/datetime=/g)||[]).length,0,'Splitting actual legs never invents departure clocks');
 assert.equal(JSON.stringify([source,afterTrain,staged,selected]),before,'Header formatting never rewrites source, meal, time or map data');
 console.log('Journey locations: train meals, hotel bags, prepared district aliases, compact route hotel brands, full branch details and selected restaurant maps passed across three trips/two languages.');
}
