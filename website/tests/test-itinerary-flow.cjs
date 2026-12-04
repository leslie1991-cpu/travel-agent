const assert = require('node:assert/strict');
const { auditItineraryFlow } = require('../scripts/audit-itinerary-flow.cjs');
const hotel = 'Example hotel';
const stop = (title, time = 'Morning', type = 'Attraction', extra = {}) => ({ title, time, type, ...extra });
const leg = (from, to, map = 'https://www.google.com/maps/dir/?api=1') => ({ from, to, map });
const group = (placement, legs, extra = {}) => ({ placement, legs, ...extra });
const fixture = () => ({ trips: { example: { days: [
  { date: '2030-06-01', dayNumber: 1, lodging: hotel, stops: [stop('Inbound', 'Evening', 'Flight')] },
  { date: '2030-06-02', dayNumber: 2, lodging: hotel, stops: [stop('Garden'), stop('Market lunch', 'Lunch', 'Food'), stop('Riverside dinner', 'Evening', 'Food')] },
  { date: '2030-06-03', dayNumber: 3, lodging: null, stops: [stop('Outbound', 'Morning', 'Flight')] }
], sections: { arrival: { '2030-06-01': { start: ['Arrival airport', '抵达机场'], end: [hotel, '示例酒店'], legs: [] } }, route: {
  '2030-06-02': { journey: [group('before', [leg([hotel, '示例酒店'], ['Garden', '花园'])], { sourceOrder: 1 }),
    group('end', [leg(['Riverside dinner', '河边晚餐'], [hotel, '示例酒店'])])] },
  '2030-06-03': { journey: [group('before', [leg([hotel, '示例酒店'], ['Departure airport', '出发机场'])], { sourceOrder: 1 })] }
} } } } });
let input = fixture(), before = JSON.stringify(input), report = auditItineraryFlow(input);
assert.equal(JSON.stringify(input), before, 'Audit must not mutate trip data');
assert.equal(report.daysReviewed, 3);
assert.equal(report.days[0].startKind, 'arrival-airport');
assert.equal(report.days[0].meals.dinner.status, 'boundary-day-meal-review', 'Late arrival needs judgment, not a fabricated dinner');
assert.equal(report.days[1].startKind, 'previous-night-hotel');
assert.equal(report.days[1].endKind, 'tonight-hotel');
assert.equal(report.days[1].meals.lunch.status, 'recorded-context-review-specific-place');
assert.equal(report.days[2].endKind, 'departure-airport');
assert.ok(!report.days[2].findings.some(f => f.code === 'overnight-hotel-missing'), 'Departure needs no invented hotel');
assert.doesNotMatch(JSON.stringify(report), /Example hotel|Riverside dinner|https:/, 'Diagnostics contain paths and status, not itinerary values');
const arrivalRoute = fixture();
delete arrivalRoute.trips.example.sections.arrival['2030-06-01'];
arrivalRoute.trips.example.days[0].stops.push(stop('Airport transfer', 'After arrival', 'Transit'));
arrivalRoute.trips.example.sections.route['2030-06-01'] = { journey: [group('before', [leg(['Arrival airport', '抵达机场'], [hotel, '示例酒店'])], { sourceOrder: 2 }), group('end', [leg(['Dinner', '晚餐'], [hotel, '示例酒店'])])] };
assert.ok(!auditItineraryFlow(arrivalRoute).days[0].findings.some(f => f.code === 'start-anchor-needs-review'), 'Arrival transfer follows its recorded flight, not source order 1');

input = fixture();
input.trips.example.days[1].stops = [stop('Garden')];
input.trips.example.sections.route['2030-06-02'] = {};
report = auditItineraryFlow(input);
for (const code of ['lunch-plan-missing', 'dinner-plan-missing', 'start-anchor-needs-review', 'hotel-return-needs-review'])
  assert.ok(report.days[1].findings.some(f => f.code === code), code);
input.trips.example.days[1].stops = [stop('Early meal', '上午', '餐饮', { noteZh: '先在附近吃午餐，再参观。' })];
assert.equal(auditItineraryFlow(input).days[1].meals.lunch.status, 'recorded-context-review-specific-place', 'Bilingual source notes are meal evidence');
input.trips.example.days[1].stops = [stop('Airline', 'Afternoon', 'Flight', { note: 'Lunch and dinner mentioned in airline notes' })];
assert.equal(auditItineraryFlow(input).days[1].meals.lunch.status, 'missing-explicit-plan', 'Flight notes do not satisfy a ground meal plan');
input.trips.example.sections.route['2030-06-02'] = { journey: [group('before', [leg(['Hotel', '酒店'], ['Museum', '博物馆'])], { sourceOrder: 1, note: ['Lunch on the island; restaurant not selected.', '在岛上吃午餐；餐厅待选。'] })] };
const journeyMeal = auditItineraryFlow(input).days[1].meals.lunch;
assert.equal(journeyMeal.status, 'recorded-context-review-specific-place', 'Journey notes can hold an existing meal intention; do not flag it as absent');
assert.ok(journeyMeal.evidence.some(path => path.endsWith('.journey[0].note')));

input = fixture();
const route = input.trips.example.sections.route['2030-06-02'];
route.journey[0].legs.push(leg(['Other place', '另一地点'], ['Lunch', '午餐']));
assert.ok(auditItineraryFlow(input).days[1].findings.some(f => f.code === 'leg-junction-needs-review'));
route.journey[0].legs[1].from = ['Garden', '另一地点'];
assert.ok(auditItineraryFlow(input).days[1].findings.some(f => f.code === 'leg-junction-needs-review'), 'Matching English must not hide a Chinese mismatch');
route.journey[0].legs[1].from = ['Garden', '花园'];
assert.ok(!auditItineraryFlow(input).days[1].findings.some(f => f.code === 'leg-junction-needs-review'));
route.journey[0].legs[1].map = 'https://uri.amap.com/search?keyword=example';
assert.ok(auditItineraryFlow(input).days[1].findings.some(f => f.code === 'destination-search-not-route'), 'Search links do not prove routing');
input.trips.example.days[1].stops[0].type = 'Attraction - Optional';
assert.ok(auditItineraryFlow(input).days[1].findings.some(f => f.code === 'optional-branch-continuation-review'));
input.trips.example.days[1].lodging = 'Another hotel · NOT BOOKED';
report = auditItineraryFlow(input);
assert.ok(report.days[1].findings.some(f => f.code === 'hotel-change-anchor-review'));
assert.ok(report.days[1].findings.some(f => f.code === 'overnight-hotel-unsettled'));
assert.equal(report.days[2].startKind, 'previous-night-hotel');
input.trips.example.days[1].lodging = null;
assert.ok(auditItineraryFlow(input).days[1].findings.some(f => f.code === 'overnight-hotel-missing'));
route.journey[0].legs[0] = leg(['Home', '住家'], ['Changi Airport', '樟宜机场']);
assert.ok(auditItineraryFlow(input).days[1].findings.some(f => f.code === 'home-airport-transfer-out-of-scope'));
console.log('Itinerary-flow evidence audit passed: hotel changes, meals in both languages, airport boundaries, optional branches, junctions and search links; immutable data and safe diagnostics. Semantic review remains required.');
