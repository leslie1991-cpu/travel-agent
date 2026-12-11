# Complete-day itinerary review

Review the trip as a person travelling through a day, using the latest Website
Data in both languages. A valid schema and a map link do not prove a usable plan.
Google Sheets remains authoritative; keep actual trip reviews and source reads
private. This document defines the reusable review method, not another database.

## Required flow

For an ordinary sightseeing day:

**Previous night's hotel → first activity → lunch → later activities → dinner →
that night's hotel.**

Use the actual prior night's hotel as the starting point on city-change days,
and the new hotel as the endpoint. Account for checkout, luggage storage,
collection and check-in. A station-to-station journey alone is incomplete.
When a meal changes the physical departure location, prepare the onward
connection from that restaurant or area rather than implying a hotel return.
An activity label is not a location: never replace a prepared station with
“Lunch on the train”, or a hotel name with “Hotel bags”. A meal eaten on a train
does not change its arrival station. Keep unresolved restaurant locations
explicit and preserve the actual map anchors.

The first day can start at the destination arrival airport. The last day can end
at the destination departure airport. Preserve recorded flights and exceptional
onward connections, but do not add home ↔ Singapore Changi transfers. Arrival
and departure days still require explicit lunch/dinner coverage review using
the actual local times. A midday arrival is not an exemption from lunch.
Shopping, rest and transfer days need a coherent plan, not invented attractions
to fill a checklist. Day 0 still requires the existing long-haul-red-eye rule.

### China railway station and hotel comparison

Compare the complete hotel-to-hotel journey before recommending a station.
Treat the unsuffixed station and 南/东/北/西 stations as separate destinations;
match the exact Chinese station name and railway identity, not a city label.
Check the actual booked hotel branch and street address at both ends. Never
assume a city-centre hotel is beside the “main” station or that the closest
station has a suitable train.

Inspect the places returned by routing, not just the search terms. Reject a
different hotel branch, station management office, nearby bus/metro stop or
unverified entrance as proof of an exact hotel-door-to-railway-entrance route.
An explicitly labelled station-area comparison can inform an early choice,
but cannot certify the final car drop-off. Distinguish driving distance from
straight-line distance and show current route estimates as estimates, with
their checked date and actual endpoints. Do not reuse present traffic as a
future departure-time prediction.

Compare pickup/access and station entry buffers, driving at both ends, actual
rail duration and useful departure/arrival times. Verify the trip-date service
and sales/seat status separately; an off-date timetable is a reference, not a
confirmed booking. Prefer less car travel where the timetable remains suitable,
and explain a materially slower train or changed morning plan before switching.
Keep the exact branch/address in navigation even when a combined route header
shortens the hotel name. Retain this analysis in the existing private review
receipt; do not invent distances, purchase tickets or silently change a choice.

### Airport arrival and ground transfer

For each international arrival, research the actual airport/terminal's arrival
process and any published arrival-to-exit timing applicable to the travellers.
Separate immigration, baggage and customs from car pickup and the drive to the
exact booked hotel. Scheduled landing time is not the car departure time. A
border-control processing target or fastest clearance story is not an average
from landing to the public arrivals hall. Record the source and its applicability;
if no reliable average is published, say so in the research receipt and use a
clearly identified planning allowance rather than inventing a statistic.

Show immigration and baggage collection as the first post-flight itinerary item,
then the pickup/transfer with its own start and duration. Research the exact
airport-to-hotel road journey, using the booked branch/address. Allow 5–10 minutes
for DiDi/car dispatch separately from driving, or longer if airport pickup access
requires it; do not count the same allowance twice. Keep deplaning, immigration,
baggage/customs, pickup-point access, dispatch and driving coverage clear in the
private calculation. Published drive estimates remain estimates, not live ETAs.
Reconcile hotel arrival, luggage drop, lunch and later activities without silently
shortening chosen visits or meals. Keep delays actionable in the day's advice.

Use short, useful source-owned notes. Do not append generic combined
"immigration, baggage, transfer and luggage drop" paragraphs after those stages
already have times, or generic rest/breakfast advice unrelated to a known need.
Preserve honest map-action labels such as Destination search; do not repeat a
paragraph explaining that every map search is not verified navigation. Add only
a specific entrance, pickup or access instruction that the traveller needs.

## Named evening activities

Do not pad an itinerary with generic “Evening stroll” entries. Use a named,
verified nearby street, waterfront or other useful destination that fits the
actual day's route and effort; otherwise omit the proposed filler. Keep existing
approved stops and scheduling history intact when making the correction. Update
both languages, its map binding and any return-journey origin together. Do not
claim a whole street is pedestrian-only without evidence.

## Daily lunch and dinner

Every day must account for **both lunch and dinner**, including each branch of
a split-party or optional plan. A **sit-down lunch and sit-down dinner are the
default almost every day**. Prefer rearranging optional sightseeing to protect
proper meal breaks; do not silently drop an activity or sacrifice meals to pack
more into the day. A busy day is not permission to silently omit a meal. A
quick/takeaway lunch is a rare exception when an unavoidable day-tour schedule
or genuinely short break prevents a proper sit-down meal. Allow time to obtain
and eat it, connect it to the day's actual route, and preserve the same meaning
in both languages.

### Lunch duration

Use **90 minutes / 1.5 hours** as the default planning allowance for both lunch
and dinner. Users may shorten or lengthen either meal. This is a planning
default, not a minimum or a confirmed restaurant reservation.

- A shorter meal gets a gentle, nonblocking warning beside its duration input.
  No blanket 45-minute floor or special exception evidence is required.
- A longer meal is allowed when the day has room. Preserve travel/access buffers,
  actual service windows, fixed bookings and the day's hotel/airport endpoint.
- Recompute linked return timing from the meal's end plus the prepared gap.
  Show changed durations explicitly and retain reversible history.

Both meals remain required and normally sit-down. A chosen short duration does
not certify unusually fast restaurant service. Real conflicts still block; the
90-minute default alone never does. Do not silently stretch or shorten a meal
while moving other stops. The heading retains its existing link anchor; this
rule covers dinner as well as lunch.


Use the prepared Sheets data. A tour or flight does not automatically include
a meal; an actual included/onboard meal or a specific break needs source
evidence. If the meal arrangement, pickup opportunity or available time is
unknown, report the exact source gap rather than inventing a venue, inclusion,
duration or booking. Boundary-day review must explain meal coverage within the
travel day without adding home/Changi errands or duplicate airline widgets.

Meal presence and meal timing are separate constraints. Unbooked lunch/dinner
times are flexible by default, especially dinner: a later dinner can allow
later sightseeing and more hotel rest. Propose the connected rest/activity/
meal/return-time changes together, preserve both meals and the hotel's identity,
and allow the hotel-arrival estimate to move with the final journey. Respect
actual fixed reservations, verified food-service/venue hours, booked transport
and feasible journeys. Do not freeze an unbooked meal simply to make validation
easier, or silently skip an activity/meal to make a shifted plan fit.

The normalized dummy rehearses meal duration changes locally; Google activation
and real-trip scheduling remain pending. The evidence audit does not prove a
usable meal break.

## Review every day and branch

1. Read dates, day numbers, hotels, original stops, route/arrival overlays,
   schedules, dinner choices and relevant booking constraints. Review the
   rendered ordering conceptually as well as the source: arrival configurations
   can take precedence over routes. Do not mistake a source-only note for a
   visible itinerary card.
2. Identify the real starting point, first activity and door-to-door transfer.
   On a hotel-change day, confirm the route starts at yesterday's hotel.
3. Identify lunch's location or a specific existing candidate. Record whether it
   is a booked meal, a proposal, an area-only plan or missing. A cafe mention,
   generic food recommendation or an airline's meal note is not a verified lunch.
4. Follow activities in chronological order through dinner and the final hotel
   or airport. Check branch, entrance, station, platform changes and last service
   where relevant. Distinguish a harmless place-name alias from a missing leg.
5. Exercise optional stops as both visited and skipped. For a choose-one pair,
   exercise each choice. Each branch must have an onward journey; do not make a
   supposedly optional attraction mandatory through the next leg's origin.
6. Follow split-party days separately until a real regroup point/time. Confirm
   that both groups have meals and a way back, without inventing pickup details.
7. Check lunch/dinner against travel duration, opening/service hours, reservations,
   closures, rest and luggage. Use prepared source evidence; flag unresolved
   research or booking data to Normal Chat. Do not guess services or prices.
8. Compare English and Chinese meaning, endpoints, optionality and uncertainty.
   Preserve newer descriptions, photos, sources, deferred plans and bookings.
9. Use Google Maps or Amap according to the trip. A destination search is still
   a search; retain its label until its route is verified. A URL or identical
   endpoint string does not establish route validity.
10. Report exact Sheet cells/configuration paths, proposed corrections and
    remaining decisions. Keep additions minimal: use existing meal choices and
    shared components; do not add repeated flight, hotel or boilerplate widgets.

## Mechanical evidence audit

```sh
node website/scripts/audit-itinerary-flow.cjs /private/path/imported-trips.json
node website/tests/test-itinerary-flow.cjs
node website/scripts/test-website.cjs
```

The read-only auditor accepts the existing imported `{trips: ...}` shape. It
emits dates, day numbers, field paths, evidence status and a review queue, without
booking values, notes, passenger names or URLs. Keep real-data reports private.
It examines arrival/route precedence, previous/current hotel roles, meal context
in both languages, start/return groups, unsettled endpoints, optional branches,
within-group junction differences and destination searches. Meals in source,
overlay and journey notes count as evidence to inspect, not proof of a selected
dining venue or verified service.

Missing explicit full-day meal context and missing return/start anchors are
surfaced. Boundary days require judgment. All optional branches are queued for
review, even if a fallback is already described. Different station/platform
labels are queued, not automatically merged. It deliberately does not guess
aliases, check current venue hours, prove geography or link validity, certify
bilingual equivalence, or invent missing stops. The report is **not a pass/fail
certificate of trip quality** and is not a substitute for the ten-step review.

The Node 24 suite tests missing meals and hotels, city-change days, airport
boundaries, bilingual notes/junctions, optional branches, source immutability and
safe diagnostics. The existing trip validator runs the evidence audit and
summarizes outstanding review counts. Planning observations do not become schema
errors: keep strict schema/privacy/preservation gates separate and unchanged.

## Required review artifact

Save one private matrix with a row for **every** date and these columns:

| Date/day | Start → activities | Lunch | Dinner | Endpoint | Branches, gaps and exact cells |
| --- | --- | --- | --- | --- | --- |
| Synthetic example | Previous hotel → museum → riverside | Existing cafe, proposed | Existing restaurant, unbooked | Tonight's hotel | Optional garden skipped: direct restaurant connection still needs checking. |

Also list candidate corrections, unresolved research/booking decisions, freshness
of reads, data changes (including none), and privacy/preservation outcomes.
Reread source before an authorized write; retain newer edits and verify every
write. Source itinerary preparation remains Normal Chat's responsibility under
the existing division of work. Codex handles application checks and reports
data gaps. No merge, publication or external-plugin synchronization is implied.
