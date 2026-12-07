# Day timeline standard

Use the approved Uji layout in the shared renderer: one continuous rail, an icon
inside every circle, common clock pills, compact activity cards with durations,
expandable transfer details, meals and one final overnight hotel endpoint.
Keep the existing flight and hotel components and all original trip content.
The first exactly matched hotel activity uses the shared hotel disclosure; the
final return links back to it. If no activity matches, keep that disclosure at
the endpoint. Follow hotel-widget-standard.md; never substitute a generic
sightseeing card for a resolved stay.
Use sentence case, restrained padding and bilingual labels.

## Prepared timing data

Google Sheets remains the source. `overview.timelineTiming: "planned"` opts the
**whole trip** into complete timing validation. New days and inserted source
stops must then have timing data too; do not remove this flag to evade a failure.
An activity overlay has `timing: {start: "14:00", minutes: 90}`. Times are local
`HH:MM`; durations are positive safe-integer minutes within the same date.
The renderer shows a common time pill. Activity cards keep the title and compact
clock/duration together in one row, with the disclosure arrow at the trailing
edge. Long titles may wrap; the clock and duration stay together. Supporting
descriptions follow underneath. Apply this shared layout across trips, languages
and themes, preserving edit-control space and existing photos. Replace
repeated Planned / 计划时间 captions with source-backed booking status: Booked /
已预订, Booking required / 需要预订, or No booking required / 无需预订.
Optional / 可选 follows the status. Preserve meaningful partial, cancelled and
awaiting-confirmation states. Unresolved booking metadata displays Check booking
requirements / 确认预订要求 instead of a missing-status label. Free admission,
optionality and missing checklist rows
never imply that no reservation is needed. Use explicit guide booking metadata
or existing canonical flight/stay links, never fuzzy name/date joins. Meal
captions retain their meal labels. Status captions do not confirm planned times.
Keep times, durations, source records and the standard hotel widget unchanged.
Retain fixed flight times; validation rejects a conflicting planning overlay.

Journeys retain `suggestedStart`, their existing per-leg duration ranges, maps,
notes and sources. Their final `placement: "end"` group records
`suggestedArrival` for the hotel endpoint. That value is prepared explicitly;
never calculate it from uncertain durations or hotel check-in hours.

When a journey title explicitly names a chain of stages separated by arrows,
with one stage transition per prepared leg, show each transition as a separate
compact card. Keep the original departure time on the first card; do not invent
intermediate clock times from duration ranges. Retain leg details and maps, shared
journey notes once in the final card, and meals before/after the whole chain.
This is a presentation split: preserve the canonical journey, scheduling graph
and history. Ordinary end-to-end journey titles keep their continuous card.

For existing meal activities, add `meal: "breakfast" | "lunch" | "dinner"` to
the original stop. Do not create another meal card for the same activity.
A meal previously present only in a combined journey, or a newly prepared meal
break, can be recorded on that journey:

```json
{
  "meals": [{
    "id": "example-lunch",
    "kind": "lunch",
    "placement": "after",
    "title": ["Lunch near the station", "车站附近午餐"],
    "note": ["Restaurant pending; choose after booking the train.", "餐厅待选；订好车次后再定。"],
    "timing": {"start": "12:00", "minutes": 45}
  }]
}
```

`placement` is `before` or `after` that journey's rail card, preserving visual
chronology. The journey's expandable legs remain intact, including the return
leg when dinner and return share one group. The meal uses the shared activity
card and food marker. A standalone journey meal uses its source title, such as
Lunch on the train, and retains its notes and time-only edit control. Use Food
choices and restaurant voting only when a matching prepared restaurant-options
record exists; do not invent a missing-restaurant warning for an onboard meal.
Retain actual pending restaurant notes and missing fields on prepared food polls.
A lunch during a long transfer is a planned pause within
that block; it does not establish a booked train, restaurant or route.

Keep unsettled hotels, branches, stations and services explicitly pending.
Optional timings apply only if taking that option; times do not select a branch.
Keep skipped-option fallback instructions and all deferred plans. On departure
days, end at the destination airport/flight without inventing dinner, another
hotel or a home–Changi transfer.

## Mechanical checks

The importer, public export and generated-trip validator all run the trip-wide
check. It requires a timed overlay for each reconciled activity, a start for each
rendered journey, lunch, dinner on overnight days and a final hotel arrival.
It rejects backward or overlapping activity/meal windows, invalid clocks and
durations, unrendered journey anchors and movement of fixed flights. Departure
days retain lunch but may omit dinner and hotel return. Source-only transfer
cards remain covered by their journey rather than appearing twice.

Strict unknown-field validation applies inside timing and meal objects.
Preservation protects the policy, timings and meal records, along with every
existing itinerary requirement. An explicit timing revision may need an exact,
digest-bound approval; it does not authorize activity removals. The flow audit
recognizes structured meals as evidence and still requires review of their
actual locations. These checks do not verify services, route geography, travel
buffers, opening hours or every optional/parallel branch's feasibility.

Run `node website/scripts/test-website.cjs` using Node 24. Synthetic regressions
cover missing times/durations/meals/endpoints/new days, fixed flights, export
validation, strict fields, preservation and bilingual shared-card rendering.

## Review template

Generate a local gallery from a verified private dataset using the actual app:

```sh
node website/scripts/preview-day-standard.cjs \
  /private/public-trips.json trip-slug \
  website/.private/preview/dist/day-standard
```

Serve the private parent directory on `127.0.0.1`. `/day-standard/` provides a
selector for every day plus the application's language/theme, date navigation
and expandable cards. Never commit its trip data or generated HTML. The helper
projects source metadata away and checks public privacy before embedding data.
It does not mark a release fresh or perform publication.

Check both languages and themes at phone and desktop widths in an approved
browser before publishing. Source and DOM-stub checks are not visual QA; stop
browser interaction after a policy block and report that review as pending.

## Attraction photographs

Every major attraction on this timeline has a relevant photograph on the closed activity card. Follow [the attraction photo standard](attraction-photo-standard.md) for source fields, optional attractions, food-market coverage, release enforcement and the same day-review galleries.

Skipped attractions retain the full standard attraction card, with a dotted
frame, faded content and an icon-only Revert with an accessible label. × keeps
an assigned stop in its effective position with its visible time/duration as an
available gap; neighboring stops remain unchanged. Revert restores its held slot,
solid frame and full opacity. Source-skipped backups without an assigned slot
remain untimed; the pencil assigns their time explicitly. Preserve the title,
photo, duration, guide and details. Device-local held-slot persistence and explicit
Refresh follow [the local-draft contract](schedule-editor.md#local-drafts-and-explicit-batch-sync--7-december-2026).
Unscheduled attractions contribute no active journey, map pin or walking total.
