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

The first day can start at the destination arrival airport. The last day can end
at the destination departure airport. Preserve recorded flights and exceptional
onward connections, but do not add home ↔ Singapore Changi transfers. Arrival
and departure days still require explicit lunch/dinner coverage review using
the actual local times. A midday arrival is not an exemption from lunch.
Shopping, rest and transfer days need a coherent plan, not invented attractions
to fill a checklist. Day 0 still requires the existing long-haul-red-eye rule.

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

Use **90 minutes / 1.5 hours** as the default planning allowance for lunch.
This is Leslie's planning preference, not a claim about a restaurant booking
or service speed; dinner does not inherit a new fixed duration from this rule.

- **Shorter lunch:** flag the exception and its specific constraint, for example
  a 45-minute lunch before a fixed tour/service starts. Check the full ordering,
  eating and onward-travel allowance. A shorter meal is not automatically a
  takeaway meal, nor permission to assume unusually fast restaurant service.
- **Longer lunch:** suggest a relaxed **2–3 hours** when a useful free window
  exists before the next activity (for example a 15:00 start). Label the longer
  allowance and explain the available gap. Preserve travel, access/check-in
  buffers, kitchen opening hours and fixed commitments; do not consume the
  entire clock gap as dining time or invent a confirmed reservation.

Show meaningful departures from the 90-minute default explicitly in the plan
and review; do not silently shorten/stretch lunch while moving other stops.
Distinguish extra dining time from a separate after-lunch rest/free-time break.
When applying a coordinated schedule change, recompute these lunch tradeoffs
and disclose the resulting duration along with the changed activity/meal times.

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

This is the planning/review requirement. The evidence audit below flags missing
meal context but does not prove a usable meal break. The scheduling prototype
still locks meal anchors in its illustrative fixture; coordinated meal/rest
rescheduling has not yet been implemented or activated in Sheets.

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
node website/scripts/test-itinerary-flow.cjs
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
