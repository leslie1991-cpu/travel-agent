# Booking tab research and approved design

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Leslie approved **Option B — collapsible sections** on 2 December 2026 for both
trips. The production implementation follows [the booking tab standard](booking-tab-standard.md).
The research and original alternatives below remain as the design rationale;
the synthetic mockups are reference material, not the current trip data.

## Current problems and source review

Code inspection of `bookings()` finds flights, finance, a standalone checklist,
itinerary planning and transport notes before accommodation. Both the standalone
checklist and the flight/hotel components describe the same arrangements. The
checklist can repeat status, dates, passengers, reference and payment information
already held elsewhere. Multiple colourful disclosure wrappers compete for
attention. A category buried inside the checklist does not group the actual
booking cards.

Fresh read-only Website Data configuration reads on 2 December 2026 found:

| Source | Flights | Stays | Checklist entries |
| --- | ---: | ---: | ---: |
| JP3 | 3 | 3 | 28 |
| CN4 | 3 | 3 | 11 |

CN4 has two hotel checklist records with pending status; these are concrete
placeholder use cases, not inferred from missing PDFs. Both trips have transport
records waiting for release windows. JP3 also has dining, optional, on-site and
reservation-check records. The current category normalizer recognises
`restaurant` but routes `dining` to Other reservations; the eventual category
adapter must support both explicitly. No source cell was changed in this review.
The Registry/Schema workbook remains inaccessible from this session; this work
does not claim a fresh release validation or a Schema documentation write.

## Research findings

Primary pages below were retrieved and their text inspected on 2 December 2026.
Search-generated quotations were not treated as evidence. These sources support
the principles; neither they nor this proposal establish that one mockup has been
usability-tested with Leslie.

1. **Keep categories visible when comparison matters.** [GOV.UK Tabs](https://design-system.service.gov.uk/components/tabs/)
   warns that tabs hide content and make comparing information across tabs harder.
   Its suggested alternatives include headings on one page and a table of contents.
   This supports trying visible booking sections first. Tabs are not inherently
   prohibited: a focused category view could suit larger collections, but it
   would need persistent visibility of unresolved categories.
2. **Separate task state from the recorded answer.** [GOV.UK Task list](https://design-system.service.gov.uk/components/task-list/)
   applies to tasks users complete in their own order over multiple sessions;
   it says not to use task lists to show users their answers. The booking card is
   the recorded arrangement; its pending state belongs alongside it. A second
   full checklist repeats the arrangement. The same source documents why statuses
   changed to sentence case, and why completed tasks received quieter styling
   so incomplete tasks are easier to scan. Avoid status labels shaped like buttons.
3. **Group like records and use contextual actions.** [GOV.UK Summary list/cards](https://design-system.service.gov.uk/components/summary-list/)
   describes grouping repeated entities and actions belonging to a whole record.
   This informs consistent cards, not a requirement to turn all travel prose into
   key/value tables. [Wanderlog's official FAQ](https://wanderlog.com/blog/faq/)
   documents flight/accommodation reservation details, supporting travel-specific
   record types rather than a generic unordered document dump. Its email
   integration is unrelated to this proposal and changes no agent responsibilities.
4. **Show essentials; disclose secondary detail.** [NN/g Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
   recommends putting frequently needed information first and secondary features
   behind an accessible next step. Here the summary needs identity, date/route or
   nights, and meaningful unresolved state; passenger details, addresses and
   instructions remain inside the approved expandable cards. Do not hide the
   fact that an overnight stay is still unarranged.
5. **Design missing states intentionally.** [Carbon Empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/)
   recommends a concise explanation and useful next step, and asks designers to
   consider useful information already available. A required Fuzhou stay is not
   an empty page: retain its dates/night count and state what is missing. A large
   illustration and generic “nothing here” card would conceal useful context.
6. **Shape plus text, not colour alone.** [WCAG use of colour](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
   requires an additional way to communicate information. Pair the local dotted
   style with “Not booked”, “Check status”, or the existing Missing label. The
   dotted treatment is Leslie's visual convention, not a WCAG-prescribed style.
   [WCAG target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
   informs compact controls and adequate target spacing. The source's 24 CSS-pixel
   rule has exceptions; it does not mean every control must become an oversized
   44px button. Actual geometry, focus and contrast still need browser QA.

## Mockups

Both are generated from `website/src/index.html` and reuse its exact flight and
hotel rendering functions, system font, warm palette and dark theme. Names,
amounts, schedules, reservations and release dates are clearly labelled examples,
not the current trip's bookings. The mockups do not read or write live Sheets.
They are review routes on the existing local preview, not another application or
deployment destination.

**A — visible sections (recommended).** Four headings, a compact wrapping jump
row, chronological cards, and an understated “3 to arrange” filter. Every missing
stay remains in the Accommodation section alongside booked hotels. Waiting-window
cards show useful dates rather than shouting that the trip is incomplete. Full
cards are not duplicated in a separate reminder dashboard.

**B — collapsible sections.** Four native category disclosures with item counts
and visible unresolved counts. Categories containing immediate arrangement tasks
start open. This reduces the initial scroll while retaining category-level gap
visibility, but opening a category and then its flight/hotel card adds a step.
Compare it on mobile before choosing; it is not automatically better because it
is shorter.

Both include: language/theme controls, real shared flight/hotel disclosures,
per-passenger dotted missing indicators, the existing seats popup, a working
attention-only filter and clearly inert sample booking/document actions.
The first E-ticket row contains a mixture of present/missing values for inspection.

```sh
node website/design/booking-review/check.cjs
node website/design/booking-review/build.cjs \
  website/.private/compact-maps/city-preview/dist/booking-review
```

With the existing loopback server running:

- A: http://127.0.0.1:8080/booking-review/grouped/
- B: http://127.0.0.1:8080/booking-review/compact/

Runtime/source tests cover both layouts in English/Chinese and light/dark, unique
record identity, expected counts, filtering, category order, missing vs waiting,
shared passenger indicators and source immutability. They do not establish
rendered geometry. This session's earlier laptop browser policy block remains in
force; no retry or alternative browser was used. Mobile/desktop visual and
keyboard review remain pending in an approved browser.

## The missing-state contract

| Source meaning | Proposed display | Count as booking still needed? |
| --- | --- | --- |
| Required accommodation/experience explicitly unbooked | Dotted card in its section, dates/nights, Not booked | Yes |
| No reliable booking state or stay coverage recorded | Dotted card, Check status / Stay not recorded | Review separately; do not assert unbooked |
| Sale window has not opened | Dotted card, Not on sale yet; known opening date, estimated if applicable | Upcoming task, separate from action-now count |
| Estimated opening has passed without a fresh availability check | Check availability; retain estimated-source caveat | Needs checking; never auto-confirm or call it available |
| Confirmed booking with seat/cabin/ticket missing | Solid parent card; existing dotted Missing or disabled E-ticket within its passenger row | No second missing booking |
| Partially confirmed rooms or travellers | One card, Partial; preserve precise source coverage and missing part | One arrangement task, not a task per repeated widget |
| Optional, on-site purchase or walk-in | Quiet optional/on-site state | No required-booking warning |
| Cancelled or superseded record | Exclude from active counts; preserve source/history | No; flag an uncovered requirement separately |
| Document withheld by public privacy policy | No public URL or fabricated missing-file reminder | No; unavailable publicly is not proof of a missing source file |

Never label a required hotel night booked because a candidate hotel name exists.
Never label a recorded booking unbooked solely because a document link is absent.
Payment state, booking state, requiredness, document availability and planning
readiness are separate facts. “Prepaid” is not universal proof of confirmation.
Opening dates and prices must come from prepared supported source fields.

Use two deliberately different visual treatments: a dotted **whole card** for
an unresolved arrangement and the existing dotted **field/action** for a missing
piece of an existing booking. State text carries the meaning, not line style alone.
Waiting cards stay neutral; meaningful immediate gaps use restrained accent text.
Keep confirmed cards visually quiet and avoid a coloured badge on every row.

## Source-to-rendering implementation proposal

Sheets remains the only source of trip/booking truth. Do not implement this by
hardcoding a second itinerary or converting source notes into invented bookings.

1. Read the live Registry, Schema and each trip's Website Data. Build one canonical
   reservation view model keyed by stable source identities. Merge checklist
   requirements into their matching flight/stay records; preserve all source
   records. Never join by translated display name or date alone: there can be
   multiple flights, rooms, passengers or options on a date. If a relationship is
   ambiguous, report the exact source fields and prepare/verify explicit links in
   Sheets before merging presentation records.
2. Determine overnight coverage from prepared dates, stays and booking requirements,
   with arrival/departure and overnight-travel exceptions. Show pending stay cards
   from known source requirements. Treat absent coverage as a source gap, not a
   made-up hotel or a claim no booking exists. Preserve intended dates, room and
   traveller coverage; keep source-only/private metadata out of public output.
3. Categorise flights; accommodation; rail, bus, ferry and other reservable transport;
   attractions and reservable dining. Regular walking, taxis and normal metro rides
   are not missing bookings unless source explicitly requires a reservation.
   Keep selected-but-unplanned Kinmen in itinerary planning, not as a booked ferry
   or an invented reservation requirement. Do not silently remove deferred plans.
4. Render each booking once in its category, with the same shared flight/hotel
   components used in day views. Keep useful conditions, release information,
   restaurant choices, unique notes and authorised actions inside that record.
   A summary count/filter may reference it; no second full checklist card.
5. Keep other authorised documents accessible and preserve every finance query,
   category and aggregate. The placement of Trip spending can change; its data
   source and calculation cannot. Hotel planning totals never feed spending.
6. If new identity/coverage fields are necessary, document and validate them
   strictly in the shared Website Schema before source writes. Inspect current
   cells, merge only approved prepared additions, reread and run preservation.
   Do not weaken unknown-field or privacy validation to support the redesign.

## Acceptance criteria after a design is chosen

- Same trip arrangements and counts in EN/ZH; language/theme changes preserve
  view, open cards and current filter. Missing means the same in both languages.
- Every required stay and reservable journey is represented exactly once. Tests
  include two same-date flights, split booking references, multiple room bookings,
  missing identity links, cancelled/superseded records, partial coverage, future
  windows, elapsed estimated windows, optional/on-site plans and privacy-filtered
  documents. Ambiguous links produce review findings rather than disappearing.
- No repeated booking details or lost unique notes/documents. No duplicate
  itinerary/finance source; no source content removed to simplify a screen.
- Counts distinguish arrangement tasks from missing fields and future openings.
  A missing PDF never becomes “hotel not booked”. Filters retain a clear way back.
- 320/390px phone and desktop review in both languages/themes; 200% text resize,
  no page clipping, restrained padding, consistent type and visible keyboard focus.
  Jump targets are not obscured by sticky controls; native disclosures work by
  keyboard. No all-caps emphasis or oversized call-to-action grid.
- Node 24, schema, privacy, preservation and rendered browser checks pass before
  any release. Option B is approved; production release remains subject to the standard checks.
