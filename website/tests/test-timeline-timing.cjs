const assert = require('node:assert/strict');
const schema = require('../scripts/website-schema.cjs');
const { projectExport } = require('../scripts/export-policy.cjs');
const { compareItineraries, enforcePreservation } = require('../scripts/itinerary-diff.cjs');
const pair = ['Example', '示例'], date = '2099-01-01';
function fixture() {
  return { days: [{ date, lodging: 'Example Hotel', stops: [
    { title: 'Example visit', type: 'Attraction' }, { title: 'Example dinner', type: 'Food' }
  ] }], sections: { overview: { timelineTiming: 'planned' }, route: { [date]: {
    stops: [{ sourceOrder: 1, timing: { start: '10:00', minutes: 60 } },
      { sourceOrder: 2, meal: 'dinner', timing: { start: '18:00', minutes: 60 } }],
    journey: [
      { id: 'outbound', placement: 'before', sourceOrder: 1, title: pair,
        suggestedStart: '09:30', legs: [], meals: [] },
      { id: 'dinner', placement: 'before', sourceOrder: 2, title: pair,
        suggestedStart: '17:30', legs: [], meals: [{ id: 'lunch', kind: 'lunch', title: pair, note: pair,
          placement: 'before', timing: { start: '12:00', minutes: 60 } }] },
      { id: 'return', placement: 'end', title: pair, suggestedStart: '19:00', suggestedArrival: '19:30', legs: [] }
    ]
  } } } };
}
function validate(trip) { schema.sectionKeys(trip.sections, 'example'); schema.timelineTiming(trip, 'example'); }
validate(fixture());
{
 const trip=fixture(),route=trip.sections.route[date],meal=route.journey[1].meals[0];
 route.lunch={id:meal.id,meal:'lunch',origin:pair,intro:pair,directionLabel:pair,timing:{...meal.timing},suggestedStart:meal.timing.start,
  groups:[[pair,Array.from({length:3},(_,i)=>({id:'option-'+i,name:['Example restaurant '+i,'示例餐厅 '+i],dish:pair,queue:pair,source:'https://example.org/restaurant-'+i}))]]};
 validate(trip);
 for(const mutate of [
  r=>r.lunch.id='unknown-lunch',
  r=>r.lunch.timing.minutes=1,
  r=>r.journey[1].meals[0].kind='dinner',
  r=>r.stops.push({sourceId:'lunch',meal:'lunch',timing:{start:'12:00',minutes:60}})
 ]){const changed=structuredClone(trip);mutate(changed.sections.route[date]);assert.throws(()=>validate(changed),'Journey-bound lunch must match exactly one meal and its timing');}
}

for (const mutate of [
  t => { delete t.sections.route[date].stops[0].timing; },
  t => { t.sections.route[date].stops[0].timing.start = 'Afternoon'; },
  t => { t.sections.route[date].stops[0].timing.minutes = 0; },
  t => { t.sections.route[date].stops[0].timing.minutes = 1.5; },
  t => { t.sections.route[date].stops[0].timing.minutes = 1500; },
  t => { t.sections.route[date].stops[0].timing.unknown = 'no'; },
  t => { delete t.sections.route[date].journey[0].suggestedStart; },
  t => { delete t.sections.route[date].journey[2].suggestedArrival; },
  t => { delete t.sections.route[date].stops[1].meal; },
  t => { t.sections.route[date].journey[1].meals = []; },
  t => { t.sections.route[date].journey[1].meals[0].timing.start = '10:30'; },
  t => { t.sections.route[date].journey[1].meals[0].unknown = 'no'; },
  t => { t.sections.route[date].journey[1].meals[0].placement = 'anywhere'; },
  t => { t.sections.route[date].journey[0].sourceOrder = 99; },
  t => { t.sections.overview.timelineTiming = 'maybe'; },
  t => { t.days[0].stops[0].time = '10:15'; },
  t => { t.sections.route[date].stops[0].time = ['10:00–12:00', '10:00–12:00']; },
  t => { t.schedules = { [date]: [['10:15', 60]] }; },
  t => { t.schedules = { [date]: [['10:00', 90]] }; },
  t => { t.days.push({ date: '2099-01-02', lodging: 'Example', stops: [{}] }); }
]) {
  const trip = fixture(); mutate(trip); assert.throws(() => validate(trip));
  assert.throws(() => projectExport({ trips: { example: trip } }), 'Export also enforces completeness before filtering');
}
// Revised travel plans may explain an unknown hotel arrival instead of inventing a clock.
{
 const trip=fixture(),route=trip.sections.route[date],end=route.journey.at(-1);
 route.scheduleAdjusted=true;delete end.suggestedArrival;
 assert.throws(()=>validate(trip),/unknownArrivalNote/,'Adjusted plans need a bilingual explanation');
 end.note=['Departure follows dinner; hotel arrival depends on the unverified return journey.','晚餐后出发；酒店抵达时间取决于未核实的返程交通。'];
 const before=JSON.stringify(trip);validate(trip);assert.equal(JSON.stringify(trip),before);
 for(const invalid of [null,'','late','25:00']){end.suggestedArrival=invalid;assert.throws(()=>validate(trip),'Supplied arrival clocks remain strict');}
 delete end.suggestedArrival;delete end.suggestedStart;assert.throws(()=>validate(trip),'Unknown arrival never removes the departure anchor');
}
// Final departure needs lunch but no invented dinner, hotel or home transfer.
const departure = fixture(); departure.days[0].lodging = '';
departure.sections.route[date].stops[1].meal = 'lunch';
delete departure.sections.route[date].journey[1].meals;
departure.sections.route[date].journey.pop(); validate(departure);
const flight = fixture(); flight.days[0].stops[0] = { type: 'Flight', time: '10:00–11:00' }; validate(flight);
flight.sections.route[date].stops[0].timing.start = '10:10'; assert.throws(() => validate(flight), /fixed flight/);
const optional = fixture(); optional.sections.route[date].stops[0].optional = true; validate(optional);
assert.equal(optional.sections.route[date].stops[0].optional, true, 'Timing never selects an optional visit');
const before = { trips: { example: fixture() } };
for (const remove of [
  t => { delete t.sections.overview.timelineTiming; },
  t => { delete t.sections.route[date].stops[0].timing; },
  t => { delete t.sections.route[date].stops[1].meal; },
  t => { t.sections.route[date].journey[1].meals = []; }
]) {
  const after = structuredClone(before); remove(after.trips.example);
  assert.throws(() => enforcePreservation(compareItineraries(before, after)), /Unapproved itinerary/);
}
console.log('Trip-wide timing: missing fields, new days, durations, meals, hotel return, chronology, fixed flights, strict unknown fields and preservation enforced.');

// The review gallery is a real app page with every day selectable; its source stays private.
{
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const { previewDayStandard } = require('../scripts/preview-day-standard.cjs');
  const trip = fixture(); trip.images = {}; trip.schedules = {}; trip.sections.arrival = {};
  Object.assign(trip.days[0], { label: 'Day 1', title: 'Example day', summary: 'Example itinerary' });
  const data = { registry: [{ key: 'example', href: '/', flag: '', name: 'Example' }], trips: { example: trip } };
  const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  const page = previewDayStandard(data, 'example', template);
  assert.match(page, /id="day-review-select"/); assert.match(page, /<option value="0">/);
  assert.match(page, /reviewSelect\.value=String\(day\)/);
  new vm.Script(page.match(/<script>\n([\s\S]*?)<\/script>/)[1]);
  assert.throws(() => previewDayStandard(data, 'missing', template), /Unknown review trip/);
}
{
  const { auditItineraryFlow } = require('../scripts/audit-itinerary-flow.cjs');
  const report = auditItineraryFlow({ trips: { example: fixture() } });
  assert.ok(report.days[0].meals.lunch.evidence.some(p => p.endsWith('.meals[0]')));
  assert.ok(report.days[0].meals.dinner.evidence.some(p => p.endsWith('.meal')));
  assert.equal(report.days[0].meals.lunch.status, 'recorded-context-review-specific-place', 'A time does not verify the meal location');
}
