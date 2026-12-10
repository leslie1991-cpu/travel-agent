# Booking tab standard — Option B

Leslie approved Option B on 2 December 2026 for both current trips. All trips use
one shared layout, not a per-trip alternative application. Four native category
disclosures contain Flights, Accommodation, Transport, and Activities & dining.
Keep item counts and unresolved/release-window counts visible while closed.
Categories with arrangement/review tasks start open; opening and closing remains
under the user's control. Keep categories in their familiar Flights, Accommodation, Transport, then
Activities & dining order. Future-sale records remain in their own category.
Within every category and Other arrangements, display ascending trip date,
with same-date flights ordered by departure time. Undated records follow dated
records. Same-day flights without a departure time follow timed flights;
equal times and other same-date records retain source order. This trip-flow order
also applies to cancelled history and is independent of booking importance,
deadlines and sale-opening dates (Leslie, 10 December 2026).
Authorised documents, actual trip spending, itinerary planning and cancelled
history sit below as quieter disclosures.

Reuse the approved passenger and accommodation components. Render each recorded
arrangement once and put its linked checklist conditions/actions inside that card.
Do not append another full checklist, hotel stack or generic transport warning.
Map dining/restaurant to Activities & dining and rail/train/bus/ferry to Transport.
Do not create missing reservations for walking, taxis or ordinary metro journeys.

## Sheets preparation and identities

The existing Website Data `bookings`, `stays`, overnight itinerary and
`bookingChecklist` remain the source; no duplicate travel database is created.
Checklist records keep their stable IDs, original order and full content.

Set `bookingChecklist.recordLinks: "required"`. Each active flight/hotel checklist
item links to its exact existing record:

```json
{"kind":"flight","date":"2099-01-01","number":"XY101"}
```

```json
{"kind":"stay","date":"2099-01-01","stay":"Example Hotel"}
```

A flight identity uses both date and flight number; a stay identity uses the exact
`stays` dictionary key and first overnight date of that consecutive stay. The item
date must agree. Multiple room requirements can link to the same stay and retain
their separate notes within one card. Returning to the same hotel later creates a
separate period. Never join by translated display name or date alone. Unlinked or
ambiguous requirements need source review, not fuzzy merging or silent omission.

Strict schema validation rejects unknown/incomplete/cross-category references,
unknown records, conflicting dates and duplicate flight identities. For a release,
every trip with active flight/hotel checklist requirements must enable the link
policy. Preservation protects the policy, links, original records and notes.
If Registry/Schema access is unavailable, report it; do not claim shared Sheet
schema documentation was updated. External plugin synchronization stays pending.

## Missing-state contract

- An explicitly pending required stay/flight shows Not booked and a dotted whole
  card. A candidate hotel, booking price or Prepaid text alone does not confirm it.
- Partial booking coverage is one arrangement task on one parent card. Preserve
  each linked requirement and its recorded passenger/room coverage.
- A non-final date without recorded lodging gets an Overnight arrangement source-gap card, not an invented unbooked hotel. Explicit long-haul red-eye Day 0 is exempt; the final departure date needs no invented stay.
- Missing booking state/link is Check status / Check record link, a review task.
  Never assert a reservation is missing solely because its document is absent.
- Confirmed flights retain solid cards with the shared dotted missing seat/cabin
  indicators and disabled dotted E-ticket actions. These fields do not increase
  the number of bookings to arrange.
- Future sale windows show Not on sale yet and are counted separately from tasks
  now requiring action. A verified release clock keeps the window closed until
  that time in its recorded timezone; without a verified clock, the opening date
  triggers an availability check. Reached/undated windows show Check availability,
  retaining the recorded estimated/verified opening wording. Never auto-confirm availability.
- Optional/on-site plans are not missing required bookings. Reservation checks
  and decisions are review tasks, distinct from required arrangements.
  Dining explicitly marked as on-site with bookingRequired=false shows No booking
  required; this does not make the meal optional. Attraction tickets retain the
  On-site purchase label.
- Cancelled records stay in history, outside active counts; an uncovered active
  requirement remains a gap. Never label an existing booking cancelled merely
  because one linked historical room was cancelled.
- Hotel/insurance documents omitted by public export create no fabricated missing
  document reminder. Preserve all existing public privacy and flight opt-in rules.

Use one native button with switch semantics labelled Only show bookings needing
attention (只看待处理预订). Keep the label fixed: off shows all bookings; on
shows arrangement/review tasks. Expose aria-checked, support keyboard activation,
restore focus after filtering, hide categories with no tasks when on, and count
only visible records. Waiting-window counts remain visible in the
overall summary. Keep category, nested-card,
secondary-disclosure and filter state through language/theme changes and tab
navigation. Isolate state between trips. Use the chronological trip-flow order above in both full and attention-only
views; status still controls warnings and filtering, never ranking. Refresh the current
trip-local date whenever Bookings renders. Never reorder the source records.

## Financial and visual rules

Actual Trip spending still comes solely from the existing finance query. Hotel
booking costs remain separate, dynamically rendered through the approved hotel
widget with currency-specific minor units. Do not modify finance formulas or add
booking totals to expenditure. Keep booking/payment/coverage/document states distinct.

The Accommodation category supplies its bed icon; nested stay headings omit the
repeated bed icon. Keep hotel payment labels beside the cost inside the body,
not in headings. Omit only fully redundant standalone payment notes; retain
unique conditions and source records. Keep name/nights/amenities compact on one
line when space allows, with natural wrapping on smaller screens.

Use sentence case, shared line icons, restrained padding, small contextual actions,
neutral dotted unresolved cards and visible keyboard focus. Counts may wrap within
their summary column; never clip or hide content to make a narrow layout pass.
Native disclosure controls remain usable by keyboard. Preserve all current day,
map, weather, hotel-address-copy, flight-seat-popup and ticket functionality.

## Verification

`node website/scripts/test-website.cjs` includes the booking-section contracts,
same-date flight selection, explicit links, repeated stay periods, partial rooms,
missing fields vs missing arrangements, cancelled/history states, future/reached
windows, dining categories, immutable source, bilingual identities, filter/state,
export and preservation. The bilingual renderer audit compares category, record
and requirement IDs as well as existing controls, icons and links.

Review the real shared application locally at `/booking-standard/jp3/` and
`/booking-standard/cn4/`, or choose Bookings in each trip. These private review
pages use live prepared data; do not commit their HTML or raw source snapshots.
Node/VM/HTTP checks do not certify browser geometry. Complete approved mobile
(320/390px) and desktop checks in both languages/themes, including keyboard/focus,
200% text resize, nested disclosures, filtering, seats popup and copy actions,
before publication. A browser policy block remains a blocker; do not bypass it.

Prepared confirmed-flight checklist records may omit optional notes and booking
opening dates; render neither filler nor a new Missing slot for those fields.
A supplied note remains a complete bilingual pair. An absent/null bookingOpens
means no opening window; supplied dates must be valid and no later than the
activity. windowDatesAreEstimates may be absent only when every item has no
booking opening or release schedule. Any prepared opening/release schedule
requires an explicit boolean, and any supplied flag must always be boolean.
