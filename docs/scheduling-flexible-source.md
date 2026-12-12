# Flexible scheduling in the canonical source

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Implemented behind the existing disabled immediate-editor gate. This is not an
activation or live-write report. The legacy same-day adapter remains available;
the service selects the flexible adapter only when the source explicitly supplies
`itineraryRules.schedulingRoutes`. No new trip database or application is created.

## Exact source contract

In the existing itineraryRules JSON cell in Website Data column M, add the
optional source-only `schedulingRoutes` array alongside reviewed `scheduling`.
Each entry has required `{date, from, to, journey}` and optional `through` meal IDs. Stable endpoint/stop IDs and
the date and optional branch identify one unique directed edge. `journey` has
required `id`, `title` and `legs`, optional `note`, `sources`, `parallelGroup` and `meals`.
Titles/notes and leg `from`, `to`,
`mode`, `duration`, optional `note` are English/Chinese pairs. Each leg has a
credential-free HTTPS `map` in verified v1. With fully validated v2 planning
rules, an absent map remains absent for a retained leg; any supplied map must
still be a credential-free HTTPS URL. This does not create navigation evidence.
Sources are bounded HTTPS URLs. Maps follow the
trip provider rule, including Amap for China. Internal legs must connect, and
endpoint labels must agree across alternatives for each dated identity.
Journey IDs are unique across the catalog. Unknown fields fail validation.

Do not include journey placement, source order or journey clocks in a template. Those are derived
from the active plan and its verified numeric link allowances. Every resulting
edge must have both a template and an allowance. Missing routes block the whole
save; original inbound/outbound legs cannot establish an unverified shortcut.
Catalog content stays source-only, including in the runtime feed. Full-source
preservation protects every alternative and its unique notes, maps and sources.

Each bound overlay can have `scheduleState: {originDate, skipped, unscheduled?}`. The first two fields
are required: a real trip date and boolean. This is public presentation state,
not private constraints. Original date survives repeated moves. An untouched stop
may omit the state; its original date is then its present date. `sourceId` and
valid timing are required. Only flexible attractions can have optional `unscheduled:true`, together with
`skipped:false`. They retain reference timing for identity/history and Undo,
but occupy no timetable slot, route edge, map visit or walking total. Meals,
rest, fixed commitments and essential transport cannot become unscheduled. In v2 planning only, already skipped or unscheduled records may retain
their original non-clock display labels. Active records and verified v1 keep
clock-only aliases; malformed numeric clocks remain invalid. Changed days
have public `scheduleAdjusted: true` so the shared renderer distinguishes original
route/map references and suppresses outdated aggregate walking estimates.

## Canonical writes and rendering

- A skip retains the original dated row, ID and full overlay. It applies to the
  whole group. The shared renderer uses the normal attraction card with its
  photo, duration, subtitle, guide and notes, a dotted frame, faded content and
  icon-only Revert. In the local-draft client, × retains its effective slot and
  position as a visible gap; Revert uses a narrow timed operation to restore that
  held slot. Device-local presentation metadata never widens the source schema.
  Source-skipped backups without an assigned slot remain untimed; their Revert
  applies `{id, kind:"unschedule"}` and the pencil assigns a checked time.
  The [local-draft contract](schedule-editor.md#local-drafts-and-explicit-batch-sync--7-december-2026)
  owns persistence and explicit Refresh semantics. No Skipped suffix is appended
  to the title. Historical `restore` operations keep their timed semantics.
- A move transfers one existing source record and overlay within verified city
  and availability windows. Its home day retains a moved-date reference derived
  from that same record. There is exactly one active visit, never a copied visit.
- Reorder and linked time changes rebuild inbound, between-stop and endpoint
  journeys on both affected days. Meals remain on their own dates. Fixed bookings
  and essential transfers remain unchanged. No flights/home-airport legs are added.
- Only dated itinerary fields move between physical source slots. Co-located
  L/M configuration, Y:AB image metadata and AE:AF credits stay at their cells.
  Day metadata and recommendations stay with their dates; existing O:R schedule
  aliases are rebuilt together. Curated immutable prose is compared separately.
- The existing authenticated coordinator, atomic source/history batch, bounded
  patch, revision checks, durable retry/cancellation, read-back and compensating
  Undo apply unchanged. Formula cells are never overwritten. A profile is not auth.

The bilingual Google editor exposes candidate dates only for flexible stops,
meal time inputs without date/skip controls, and compact accessible skip/restore
icons. Dates are candidate source windows, not a promise that travel/time checks
will pass. Restore can include a complete target day, start and duration in the
same transaction, so an unusable original slot need not be restored first.
Other linked stop changes can be submitted in the same batch.

## Remaining structural and activation gates

This adapter requires one source row per bound route stop, complete repeated day
metadata, plain bilingual clock aliases and source evidence. Separate arrival
journeys, flexible split/parallel stops and movable embedded transfer legs
are not yet integrated. Separate dinner and fixed split/parallel/transfer cards follow
the narrower contracts below. It refuses unsupported structures; do not flatten or delete
unique content to enable it. Current JP3/CN4 are not ready for immediate writes.
Source structural integration remains Codex work after exact bindings/evidence
are available, not a task disguised as publication.

Historical configuration reads on 2 December 2026 reconfirmed absent explicit IDs in
Website Data!K2:K31, absent scheduling/templates and editor/feed endpoints in both
trips, and incomplete planned-timeline preparation in JP3. The shared Schema
workbook still returns notFound. These formula reads are not evaluated-source
release validation. No cells were written. Shared documentation cells changed:
none. Append the new contract only when access is restored, preserving old rules.

Synthetic Node 24 tests exercise actual source adapters, generated Google service,
client retry controls, feed acceptance, strict schemas, source privacy and
preservation, archived-route retention, immutable original dates, both-direction
moves, skip/restore, fixed/meal locks and narrow Undo. They do not certify source
travel evidence, real Google identities/write-back, browser geometry or release
readiness. Keep direct saving disabled until those separate gates pass.


Update, 3 December: stable IDs are now verified in both trips at
`Website Data!K2:K31`; the derived Website Guide tabs explain source ownership.
The historical paragraph above is not current ID status. Explicit overlay/journey
bindings, verified constraints/routes, endpoint activation and real structural
integration remain outstanding. Run `audit-sync-readiness.cjs` against current
evaluated rows to consolidate these prerequisites without printing source values.

## Compact structural candidate planner

`entity-structural-schedule.cjs` now prepares moves, reordering and reversible
skips/restores from supported, evidence-prepared compact sources. It uses the
existing constrained flexible engine, rebuilds every owned typed family and
physical section, and checks the complete reconstructed result against the
independently computed canonical change. Guides/photos follow the original
stable stop identity; bookings, stays, checklist, finance, quizzes, overview,
Registry dependencies and media remain protected. Unsupported rich/arrival
layouts fail explicitly rather than being flattened.

The result is a private source-migration candidate, not a transaction: it returns
no source-cell writes or approval, and always reports writesEnabled false. The
exact before/after source revisions, layout/content digests and changed tables
support the next authenticated structural-writer integration. `verify` recomputes
the exact operations from a trusted prior envelope and rejects a forged candidate
or a different operation; a caller's digest cannot authorize itself. Synthetic
tests cover both-direction moves, reordering, skips/restores, original-day
references, complete physical reconstruction, preserved details and tampering.

`entity-structural-write-plan.cjs` prepares the corresponding single Google Sheets
batch. It resolves current section markers, checks physical values and complete
formula reads, resizes changed section rows from the bottom upwards and updates
the manifest. The exact prepared structural journal record must match the request,
actor hash and independently verified transition; its committed marker shares
the source/layout batch. Synthetic transport tests apply these actual requests
and reconstruct the exact candidate after read-back, including blank-row insertion,
section growth/shrink and failure without partial changes.

The planners remain pure. The optional `entity-structural-transactions.cjs`
coordinator now supplies bounded v2 preparations, exact actor/request-bound retry,
cancellation, atomic commit/read-back and compensating Undo. Reverse operations
come from server history; affected-table guards refuse intervening edits, while
unrelated table/dependency changes survive. The generated authenticated Google
editor connects this coordinator to the physical source/layout/history batch.
It never updates the reviewed root or clears old history.

Downstream code follows [structural transaction activation](scheduling-transactions.md#optional-compact-structural-coordinator).
The feed independently replays committed operations from its trusted stored
layout/full-source baseline. Import/result readers check protected history and
private authority before accepting derived layout pins. These are implemented
and tested paths, not actual Google activation. Separate dinner widgets now join
the constrained plan without becoming duplicate dated stops. Their choices and
content remain immutable, their clocks and hotel return update together, and
dinner cannot skip or change dates. A separate dinner follows the day's active
cards; changes that would put a card after it require a supported presentation
and currently fail. Synthetic coverage includes actual generated authenticated
RPCs, atomic physical writes, journal acceptance and Undo for this shape.
Rich arrival/flexible-split/flexible-parallel structural layouts remain Codex work, and both real trips still
lack prepared verified constraints. No structural transaction was saved to a
real trip. Do not flatten source content or treat these tests as release approval.

Fixed embedded-transfer cards are supported when their explicit constraint kind
is `fixed` or `transfer`. Their original date, clock, duration and complete leg
content remain immutable while neighbouring activities move or skip through
prepared replacement routes. A leg on a flexible card remains unsupported;
its presence never establishes a verified connection. Synthetic full compact
reconstruction and tampering tests cover this narrower supported shape.

Fixed parallel cards are supported when their explicit constraints use `fixed`
or `transfer` and the card and constraint agree on `parallelGroup`. Their dates,
clocks, durations and complete source content remain immutable. Whole-group
flexible visits around them can move or skip through prepared replacement routes.
The planner checks each branch separately, including its hotel return. A branch
recipe must name a branch present on that date; a fixed branch endpoint requires
the matching tag. Unknown, cross-branch and unlabelled branch evidence fails.

Recipes are unique by date, endpoints and optional branch; journey IDs remain
globally unique. An explicit branch recipe takes precedence over a neutral one.
Neutral shared travel is emitted once only when every branch uses it with the
same placement and clocks. A shortcut used by only some branches needs explicit
branch recipes instead of being presented as whole-group travel. Synthetic
coverage includes complete compact reconstruction and actual generated
authenticated RPCs, atomic source/layout/journal writes, downstream replay,
retry and server Undo. Real source preparation, Google activation and browser
verification remain separate requirements.

Fixed split cards sharing one source row are supported only as an immutable,
contiguous, nonparallel cluster. The primary uses its existing source ID; each
following part uses the established `sourceId-part-sourcePart` scheduling ID and
its own fixed constraint. Primary and parts retain their original date, clocks,
duration, content and shared physical source row. An explicit zero-minute link
between adjacent parts is required; nonzero interior travel needs a richer
presentation adapter and is refused. Neighboring flexible visits can move or
skip around the cluster, but cannot split it. Physical source order counts
primary rows; optional timing aliases count all displayed cards and rebind
atomically. Preservation uses a distinct schedule-state identity for each part,
leaving unsplit historical identities unchanged. Synthetic compact and generated
coordinator tests cover these paths without changing real source or activation.

Arrival remains a distinct presentation gate: the current arrival renderer
replaces the route panel rather than extending it. Retaining arrival metadata
alone would therefore hide neighboring edits. An explicit source-owned boundary
binding and a renderer that presents both the fixed arrival and the editable
route are required before enabling this shape; no boundary is inferred from
prose or coincident clock values.

## Retained journey meals

A prepared composite recipe can retain one existing meal inside its journey.
The optional `through: [mealId]` names its explicit path between `from` and `to`;
`journey.meals` keeps the original meal ID, kind, bilingual title/note, before/after
placement and baseline timing. The active constrained plan supplies only revised
meal clocks and duration. All path segments need their own numeric source travel
allowance; a shortcut between the outer endpoints is never inferred.

Before-journey meals require explicit zero-minute incoming same-location travel.
An after-journey meal needs zero-minute travel to a nonterminal destination;
otherwise prepare a separate journey rather than hiding transport. A terminal
source-owned dinner/return composite may retain its explicit hotel-return leg and
allowance. Multiple meals in one recipe remain unsupported: this narrow contract
preserves current single-meal compositions without inventing an interleaved view.

Neighboring visits can move or skip only when a prepared contiguous path still
covers every retained meal. Lunch/dinner cannot skip or leave their original day;
fixed breakfast and transport keep their fixed locks. No meal becomes a dated
source row or duplicate card. Meal text and placement must agree across every
prepared alternative. Independent active meal identities protect against losses
even when the containing journey is archived. Archive comparison derives only
meal timing for source-scheduled records; unscheduled historical comparisons keep
their exact prior behavior. Missing recipes are source preparation gaps, not an
unfinished generic transaction engine. Synthetic compact and generated coordinator
coverage exercise before/after meals, one-minute durations, composite hotel
returns, scoped immutable arrivals, retries and Undo; actual source evidence and
Google/browser activation remain separate.

## Immutable arrival scope

An optional source-only `itineraryRules.schedulingScope` contains exactly
`{v: 1, supportedDates: [...]}`. It can exclude whole arrival dates from editing
while allowing prepared later days to use the normal time/move/skip workflow.
Every other trip date must remain supported; unknown/duplicate dates and making
an arrival presentation editable are rejected. Without this policy, the existing
complete-trip rules and arrival refusal remain unchanged.

Version 2 uses the same exact shape, `{v: 2, supportedDates: [...]}`, and may
freeze any unprepared whole date. Constraints must cover exactly the supported
dates; windows, route templates, journey bindings and travel edges cannot point
into a frozen date or its stop IDs. Arrival presentations remain read-only.
This allows preparing a complete single-city day without inventing constraints
for an unrelated train/flight day. Both reader and editor bundles must support
v2 before adopting it in a real Sheet. It does not solve a multi-city editable
day: the current kernel still requires one verified city per supported date.

Both adapters retain the full original rules, source rows, arrival/route
configuration, artwork and timing aliases. Only their independent planning view
filters the protected dates, IDs, windows and connections. The editor receives
supported dates/stops only. Server checks reject operations on protected IDs or
targeting protected dates, even when a client forges the request. Final validation
compares protected source and presentation without including their values in
error messages. Scope and evidence stay private and grant no authentication or
permission; the ordinary two-editor, source, preservation and transaction checks
still apply.

This supports later days without flattening or hiding the arrival layout. It
does not enable arrival-day rescheduling. Source-owned scope preparation and
real Google/read-back/browser activation remain separate from the synthetic
adapter, compact reconstruction and generated coordinator checks.


## Explicit planning mode

Leslie approved the finish-early / skip / Add to day behavior on 5 December.
Verified constraints v1 keep their original strict behavior. Planning constraints
v2 use `mode: "planning"`, `preparedAt` (source preparation provenance, never
travel verification), `validUntil`, `sources`, `days`, `stops` and `links`. No
synthetic `verifiedAt` is accepted. Source preparation still needs fresh reads,
independent preservation checks and the existing authenticated activation gates.

A planning stop adds `availability: "unknown" | "estimated" | "verified"`.
Its windows remain explicit source-authored city/day presence bounds; unknown
opening hours are not converted into verified opening windows. Known closures
and real sourced windows must remain enforced. A day may list `allowedCities`
for real intercity travel/excursions while retaining each stop's actual city.
This list does not create implicit all-day availability: stop windows still bind
its proposed date/time, and meals remain on their original date.

A planning link adds `certainty: "unknown" | "estimated" | "verified"`.
Unknown travel requires `minutes: null`, not zero. Known estimated allowances
come from the prepared plan and are enforced while warning that actual travel
is unverified. Activity and endpoint overlap always fail, including when the
intervening travel time is unknown. Fixed commitments and essential transfer
records remain immutable. Names, notes, photos and all source-only records retain
the existing preservation and conflict-safe transaction/Undo checks.

Editor models and choices carry derived `evidenceMode` and `warnings`. Planning
slots say “Possible times · estimates”; the save action says “Save plan”. A Sheet
acknowledgement proves source read-back, not verified opening/travel facts.
Source-owned route alternatives still retain unique original guidance and must
represent changed connections honestly; missing travel is never silently removed.

## Private contained-meal binding

The native structural adapter supports the optional planning-v2 binding documented in scheduling-transactions.md. Its declared meal must occur exactly once in the existing journey, before its transfer to the next destination. A prepared route from the transport to that destination retains this meal as display-owned content, excluding it from sequential `through` and departure arithmetic. The immutable transport end governs departure for known, estimated and unknown travel, even when the next destination starts later. Retained `sourceTiming` for this contained owner must equal that end; ordinary retained-clock behavior is unchanged. No `coversStops`, split-card or parallel-party exemption is permitted. Unknown ordinary travel remains explicit `certainty:"unknown", minutes:null`; it does not permit undeclared overlaps. The legacy same-day adapter rejects this new metadata.
