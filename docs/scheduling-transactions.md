# Coordinated scheduling transactions

This is built code behind a disabled feature gate, not a claim of live sync.
The default editor still queues requests. The optional immediate editor supports
**same-day time/duration changes in existing source order**, including linked
meal/activity changes and the resulting return/hotel-arrival clocks. The optional flexible adapter additionally supports skips, restore, reordering
and day moves when prepared replacement routes and normalized bindings exist;
see [the flexible source contract](scheduling-flexible-source.md). Both remain
disabled for current real trips pending source preparation and activation.

## Source contract and safety boundary

Use the existing registered trip workbook and Website Data. No parallel travel
database is introduced. Every dated stop needs an explicit unique K-column ID;
every primary route stop needs that exact `sourceId` and one matching
`sourceOrder`. Retained split cards additionally use their existing stable
`sourcePart`; their scheduling identity is `<sourceId>-part-<sourcePart>`.
A complete `overview.timelineTiming: "planned"` timeline and current strict
`itineraryRules.scheduling` constraints are mandatory. See
[scheduling constraints](scheduling-constraint-contract.md).

The new optional, source-only `itineraryRules.schedulingJourneys` is an array
of exact `{date,id,from,to}` bindings with optional `through` meal IDs. `id` identifies an existing journey group;
`from` and `to` are prepared stable stop/endpoint IDs. Dates, IDs and uniqueness
are validated strictly; unknown fields fail. Every edge in the current day path needs a verified `scheduling.links` travel
allowance. Each presented journey binds exactly one physical edge. An edge
without a journey requires an explicit zero-minute same-location allowance;
missing or nonzero unrepresented transport blocks the save. Never infer zero
from a missing transport widget. Existing bilingual leg content, maps, sources and unique notes remain
unchanged. This is a source-preparation contract, not inferred routing evidence.
The bindings and constraints are excluded from public JSON/HTML/feed output and
protected by full-source preservation.

The same-day adapter now retains meals inside existing journey groups, including
before/after placement, and treats their existing meal IDs and timings as real
schedule records. Both daily meals remain on their dates and cannot skip.
Meal/group placement must match the physical source path and verified edge
bindings. This does not create new meal widgets or dated rows.

Separate `route.dinner` choices are supported when source preparation supplies
an explicit stable `id`, `timing: {start,minutes}` and matching `suggestedStart`.
Both id and timing are required together; clocks must agree. These optional
fields are public scheduling metadata; private constraints remain source-only.
Restaurant choices, preference IDs and votes are unchanged by a time edit.
The legacy dinner format remains renderable but is not directly editable until
that preparation is present. No live dinner source fields were added by this build.

Split cards retain one primary raw row and separate overlay clocks; the secondary
card updates only its overlay and its own O:R alias. Its time never overwrites
the primary card's G/AC values. Every split part needs an explicit constraint
record and its own plain clock alias; duplicate/ambiguous parts fail. Existing
source-order-only journey anchors cannot express transport between split parts:
that edge needs an explicit verified same-location zero allowance, otherwise
editing stays blocked until a separate transport integration is implemented.

Optional cards retain their optional state without selecting an alternative.
Embedded transfers may remain as immutable fixed/transfer records; moving an
embedded transfer as flexible sightseeing is still blocked. Prepared parallel
branches are checked separately with shared meal and endpoint deadlines; see below.
Arrival-section-only days remain unsupported, as do cross-day moves/skips with
these structured layouts. The separate flexible adapter still requires normalized
source. Preserve unsupported records; do not flatten/delete them to enable editing.
Existing clock aliases must be plain HH:MM or HH:MM–HH:MM in both languages.
Do not discard curated operational timing text to satisfy this assumption.

Inbound departure is the destination start minus the **prepared** link allowance;
the prior stop must finish in time. Return departure is the last stop's end,
and hotel arrival adds the prepared return allowance. Existing clocks must
already agree with these bindings before activation. Only changed source cells
are written: G/AC, relevant route JSON clocks in M and existing Q/R schedule
aliases. Names, prose, guides, photos, maps, bookings, source metadata and finance
are independently checked unchanged, followed by strict importer, privacy and
full-source preservation checks. Fixed flights/bookings/transfers cannot change.

## Authentication and coordination

The separate Google-authenticated editor project checks the actual active and
effective identities on every RPC. Configure the private `EDITOR_EDITORS` JSON
allowlist for the configured authorized editors (one or two), registered
`EDITOR_TRIPS` and the
existing public-flight-details export policy. A public profile is never identity.
Leslie alone is configured for now. Emily needs her supplied Google address and
her own verified allowed-account login before addition; her absence does not block
a Leslie-only rollout. Quiz/dinner projects do not gain itinerary scopes.

All scheduling controls, including any future Sheets sidebar/menu, must call
**this same project/coordinator**. Separate script projects have separate locks.
Canonical Website Data and Schedule History require whole-sheet protection with
description `Emilie Travel coordinated scheduling`, no unprotected ranges,
no warning-only mode, no domain editing and no unexpected explicit editors.

**Protection cannot exclude a Sheet owner, and ScriptLock does not lock the raw
Google grid.** This is a cooperative coordinated-writer contract, not compare-and-
swap against arbitrary concurrent human grid edits. Before direct grid edits,
enter maintenance (`EDITOR_IMMEDIATE_ENABLED=false`), drain/recover in-flight
saves and use fresh source checks before re-enabling. Never advertise arbitrary
raw-grid edits as race-free. Raw-grid changes detected during/after validation
block or invalidate the save; no automatic rollback overwrites newer source.

## Journal, atomic save and retry

`Schedule History` is an access-controlled tab in the same existing workbook,
not a new travel database. Its access is the workbook's access; hiding a tab
would not make it private. History is never exported. Records contain narrow
before/after cell patches, full-source revisions, request hashes and a trip-bound
actor hash; authenticated emails are not sent to the client/history. The stored
patch may include a route JSON cell, so maintain the workbook's existing access
controls and never copy history into public release artifacts or GitHub.

1. Read and validate source; require the exact loaded source revision.
2. Prepare the complete typed time operation batch and its narrow cell patch.
3. Append a bounded `prepared` record and reread it. No source write yet.
4. Revalidate current evidence, coordination guard, source revision and formulas.
5. Use **one Sheets `spreadsheets.batchUpdate`** for all source cell changes and
   the `committed` history marker. Use literal `userEnteredValue`; no formulas.
6. Reread both journal and source. Only the exact persisted result is acknowledged.

Timeouts retain the exact browser request in a per-authenticated-editor local
outbox. Retrying the same ID/body recognizes a committed record without applying
again, or resumes an unchanged preparation. Reusing an ID with different content
or another identity fails. A changed source aborts an uncommitted preparation;
expired/invalid constraints also retire the preparation. Another unresolved
preparation blocks new transactions. Read-back mismatch reports uncertainty;
it never overwrites new data to manufacture a success.

The editor's discard control calls authenticated cancellation before clearing
the outbox. Cancellation retires only an uncommitted preparation. If the save
already committed, it reports that fact and reloads; cancellation is not Undo.
If local storage is unavailable, immediate saving is disabled. Losing/corrupting
an outbox with a prepared server record requires operator recovery from the
access-controlled journal; do not reset history or fabricate a new baseline.

## Undo

Undo reads server history, never a browser-provided inverse or JSON path. Each
originally affected cell must still equal the committed value. The inverse patch
is validated against **current** source constraints and immutable content checks,
then committed as a new atomic transaction. Unrelated later edits outside those
cells survive. A later edit within a shared route M cell blocks Undo even if it
only changes a guide; this conservative behavior avoids replacing newer prose.
An already-undone record cannot be undone again through another request.

## Build and activation

Build with Node 24 and the pinned editor dependency lock:

```sh
npm --prefix website/itinerary-editor ci --ignore-scripts --no-fund --no-audit
node website/itinerary-editor/build.cjs
node website/scripts/test-website.cjs
```

Deploy the complete generated editor package (including `Schedule.gs` and
`ImmediateEditor.html`) to the existing separate editor Google project. Do not
run setup or enable it against current JP3/CN4: they are not ready.

After source preparation and coordinated-editing review, retain the private
`EDITOR_GRID_POLICY=coordinator-only` contract. New demo setup uses the separately
reviewed authenticated `configureDemo` → `prepareDemo` → `activateDemo` sequence in
[the owner editor](schedule-editor.md#normalized-dummy-editor--3-december-2026).
`setupImmediateScheduling_(trip)` remains a legacy internal helper; do not use it
to bypass the reviewed demo enrollment, receipt or retry checks.

The trusted private enrollment binding fixes the administrator, configured editors,
existing synthetic workbook/Registry, source revision, review identity and demo-only
public-flight policy. HTTP callers cannot replace these. Preparation remains
inactive: it records pending intent, atomically creates recognized history headers
and protections, then verifies exact artifacts and unchanged source. Existing
unrecognized history or protection is a conflict, never permission to reset.
Configuration property updates preserve unrelated values; failure recovery restores
only values still owned by that operation.

Activation holds the same lock, verifies readiness twice and requires a committed
activation receipt alongside `EDITOR_IMMEDIATE_ENABLED=true` and the exact
`EDITOR_IMMEDIATE_TRIPS` map with demo enabled. The receipt is necessary because
property writes are not a Sheets transaction: pending or split updates fail closed.
An identical interrupted attempt can resume or acknowledge an already active setup;
changed identities, source, bindings or artifacts fail. The demo activator refuses
other enabled trips and cannot enable JP3/CN4. Its explicit
`EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS` property does not change their export policy.
Existing reviewed legacy installations without the per-trip map retain their old
master-switch behavior; this compatibility path is not authorization for a new
activation without the reviewed map and receipt.

The authenticated `doPost` transport exposes bounded immediate reads/choices,
apply and Undo plus those three isolated administrator actions. It authenticates
before caller input and reuses the normal coordinator for all itinerary writes.
See [the HTTP contract](schedule-editor.md#authenticated-structured-http-transport)
for exact envelopes, limits, safe errors and redirect handling. No generic property
setter, caller-selected source, anonymous setup or body-selected actor is allowed.
Keep endpoint configuration source-owned in Sheets.

The normalized demo additionally exposes authenticated read-only
`getImmediateChoices` and `getDemoSnapshot` calls. Slot checks bind to the loaded
source revision, validate the whole plan and reread actual source under the same
lock. The snapshot repeats identity/protection checks and source digest after
compiling the public projection; it never returns private journal/actor/source
tables. Neither read path writes history or substitutes for release evidence.
See [signed per-stop links and demo refresh](schedule-editor.md#signed-per-stop-links-and-read-only-demo-refresh)
for the Sheet-owned endpoint, explicit-save popup and loopback-only read bridge.
The bridge has no browser OAuth credentials or itinerary write proxy. Link GETs,
slot changes and cancelling cannot commit a transaction. The existing outbox,
atomic save, acknowledgement, retry and compensating Undo contracts remain intact.

Verify every configured Google account, unauthorized/blank identities, formulas,
concurrent saves, timeout after commit, restart/retry, cancellation, intervening
Sheet edits, Undo and real read-back. Future Emily access requires her own verified
login before enabling her access. Verify phone/desktop, English/Chinese and light/dark in a
browser before publication. VM tests establish code contracts; authenticated HTTP
checks can establish backend behavior only. Neither alone establishes browser
interaction, host refresh or publication. See current status for actual deployment
and Google-save evidence; these instructions claim none. The existing browser
policy block is not bypassed by adding this transport.


## Prepared parallel branches in same-day mode

A source stop's existing `parallelGroup` must match the optional exact
`scheduling.stops[].parallelGroup`. Its availability, travel links and fixed
commitments still need verified evidence. Before-stop journeys inherit their
source card's branch; optional explicit `journey.parallelGroup` is required when
a journey has no such unique anchor, including branch departures and separate
inbound journeys to a shared meal. Journey meals inherit that same branch and
must have matching constraints. Other stops/meals/journeys are shared.

Each branch is checked as its own path with the shared records included. Both
branches must fit lunch, dinner, travel and hotel/airport bounds; overlapping
visits in different branches are valid. Missing branch meals, unknown travel,
ambiguous shared journey edges or differing clocks for a shared journey block
the complete transaction. A change to one branch leaves the other branch's
source clocks/content unchanged. No participant identity or permission is inferred
from a branch label. A fixed anchor cannot be changed by declaring it parallel.

Public timeline validation checks chronology, meals and hotel returns per branch.
This support does not enable cross-day parallel route generation: the flexible
route-catalog path explicitly rejects parallel constraints. Actual source
preparation, Google identity/write/read-back and browser verification remain gates.


## Composite journeys containing a meal

A final journey may include dinner before the final hotel arrival. Preserve that
single continuous journey instead of adding a duplicate transport or meal widget.
Its binding can declare `through: [<existing meal IDs in source order>]` between
`from` and `to`. This optional source-only array must contain exactly the meals
owned by that group, form a contiguous segment of the actual branch path and
have verified numeric links on every segment. Empty, repeated, foreign or missing
meal identities and overlapping journey coverage fail. Unknown fields still fail.

The group departure uses the explicit link immediately after its before-meals
and before its after-meals. Its final hotel arrival is after the last retained
meal plus the verified return allowance. All segments, meals and endpoint bounds
are checked together. Before-journey meals need explicit zero-minute same-location
links unless separate transport is represented; those zeros are never invented.
This contract supports the existing composite CN4 shape without changing Sheet
records. Actual bindings/evidence still need source preparation and read-back.

## Optional compact entity time adapter

`entity-time-schedule.cjs` adds a same-day time-only adapter for prepared compact
sources. It reads the current typed tables, shared Registry and original finance
export through the entity reader; it never reads legacy itinerary JSON. It
reconstructs the source in memory for the existing constrained same-day engine,
then translates only approved clock columns back into typed cells. The source
layout, stable identities, names, notes, guides, media, bookings and finance stay
unchanged. Base display clocks, Event Times, card timing, meal timing and journey/
hotel-return clocks must reproduce exactly the independently validated candidate.

The transaction journal uses a deterministic virtual table matrix, including all
source dependencies in its revision. The Google transport resolves those narrow
virtual cells against fresh physical section markers; inserted blank rows do not
reuse cached offsets. Formula checks cover the actual physical targets, including
another check immediately before commit. All touched domain cells and the history
commit marker share one Sheets batchUpdate. Existing authentication, retry,
prepared-recovery, history and compensating Undo rules remain in force.
ScriptLock and protection still do not provide compare-and-swap against an owner
making unsupported concurrent raw grid edits; the maintenance policy remains.

The editor build now includes a distinct compact reader and bundle. Explicit
normalized entity configuration in TABLE_TRIPS selects it; demo/legacy source
paths remain separate, and a failed compact read cannot fall back to Website Data.
The compact path cannot enter the legacy pending-request writer. Guard/protection
covers its domain tabs, Source layout and Schedule History. Every configured
authorized Google identity must pass every RPC. A selected traveller profile
grants no access; Leslie-only activation does not require an unconfigured Emily.

This adapter does **not** enable cross-day moves, reorder, skip/restore or arrival
layouts. These require further structural/journey integration. It deliberately
rejects unsupported shapes instead of flattening them. Both real trips still need
prepared valid constraints and complete bindings; the saved CN4 revision capture
has no scheduling constraint object. Do not activate direct writes merely because
the code/package exists or synthetic tests pass. Unknown availability/route/endpoint
evidence remains a source-preparation blocker.

An optional consolidated editor package can be prepared after the build:

```sh
node website/itinerary-editor/build.cjs
node website/itinerary-editor/package.cjs --output website/.private/deployment/owner-editor
```

It contains one Code.gs, both unchanged HTML files, manifest and license, executing
as USER_ACCESSING. Keep it in the separate authenticated editor project; never paste
it into a public feed/result deployment. Do not retain duplicate generated .gs
modules when using the combined file. Existing properties/history remain intact.
Google deployment, real read-back, owner-protection behavior, configured accounts and
browser/host verification remain distinct activation requirements.

## Optional compact structural coordinator

The compact time adapter above remains separate. A second, explicitly gated path
uses `entity-structural-transactions.cjs` and `entity-structural-write-plan.cjs`
for supported evidence-prepared flexible sources. It retains the shared editor
RPC request shape, real Google identity checks, coordinator lock, protection and
maintenance policy. Its v2 journal records exact operations, inverse operations,
source/layout transitions and affected-table guards. It prepares/read-backs the
journal, then commits all physical resizing, typed source cells, Source layout
and the committed marker in one Sheets batch. Timeouts retain the same request;
cancellation cannot undo a committed save. Undo is a new constrained transaction,
never a browser-provided inverse, and conservatively blocks any changed affected
table. Unrelated changes outside those tables survive.

The card Revert action uses `{id, kind:"unschedule"}` to retain an attraction
without an active time. An explicit `time` operation clears that state after
normal constraints pass. Undo preserves the exact skipped, unscheduled or timed
state. Public unschedule commands accept only ID and kind; targeted unschedule
operations exist solely as server-generated structural Undo inverses. Compact
Card State tables add an Unscheduled column only when the state is present;
legacy three-column tables and their trusted manifests stay unchanged.

Retained optional attractions may use `{id, kind: "restore", date, start,
minutes}` atomically. All three target fields are required together; legacy
`{id, kind: "restore"}` remains supported. Undo of a restore that also changed
position must restore the original skipped date, time and duration. Only the
server-generated inverse may carry a complete targeted skip; external Apply
commands and HTTP handlers reject targeted skips. Journal validation and
independent downstream replay retain that boundary.

The reviewed Registry/private root pin stays unchanged during a schedule edit.
Optional reader authority is the private `TABLE_SCHEDULING_EDITORS` JSON allowlist
(maximum two actual Google emails), not a public profile or Sheet-provided name.
New public-service activations additionally set `TABLE_SCHEDULING_TRIPS` to an
explicit JSON array of reviewed trip slugs, initially `["china"]`. Excluded trips
retain their normal reader and need no scheduling journal or protections. An
absent scope retains legacy installed behavior; malformed scopes fail closed.
The separately gated authenticated coordinator supplies its own explicit authority.
`ScheduleTransitions.gs` checks the fixed history and whole-sheet coordinator
protections, including no extra editors/groups/domain exceptions. It derives a
connected committed journal suffix from that reviewed root. Older prefixes stay
intact when a later root is independently reviewed; history is never reset.
The authenticated editor uses its existing independently configured EDITOR_EDITORS.

The feed additionally requires a stored trusted manifest/full-source baseline
and independently recomputes the exact operations, inverse guards and resulting
source revisions. It accepts only fresh matching paired reads equal to that
replay. A changed checksum, matching layout or declared actor cannot authorize
unrelated data. Refresh the unchanged source once with the new reader to retain
its manifest in private state before structural activation; never reconstruct a
missing historical manifest from current data. Public output remains unchanged.
The optional importer uses private `EMILIE_SCHEDULING_EDITORS` for the same
authority/protection checks and binds the reviewed root/history into its private
snapshot. Result catalogs recheck both root and derived configuration across
their paired scoped reads. None of these readers edits the source or Registry.

Only after the coordinated downstream review, set `EDITOR_COMPACT_MODE=structural`
and the explicit operator receipt `EDITOR_STRUCTURAL_READER_READY=true`, alongside
the existing reviewed immediate-enable/protection settings. This receipt records
an operator check; setting it is not evidence that downstream deployment worked.
Real-trip activation uses the strict paired `EDITOR_STRUCTURAL_TRIPS` array and
`EDITOR_STRUCTURAL_IMMEDIATE_TRIPS` boolean map. They add reviewed structural
trips without changing the legacy `EDITOR_TRIPS` / `EDITOR_IMMEDIATE_TRIPS` raw
values, which remain bound to the existing demo activation receipt. The master
immediate gate is still required; malformed scopes fail closed and cannot include
`demo`. An explicit false structural entry cannot fall back to a legacy true.
The scoped `EDITOR_PUBLIC_FLIGHT_DETAILS_TRIPS` boolean map changes only named
trips; other trips retain their original branch-specific policy. None of these
settings supplies constraints, identity, source acceptance or browser evidence.

The normal default stays time-only. Do not activate against current JP3/CN4:
fresh Planning reads have no Schedule fields, and arrival/split/parallel source layouts still need
integration. Complete actual configured-account writes/read-back, expiry/conflict/retry/
Undo, host refresh and browser checks before enabling users. These configuration
names and code tests do not establish a completed integration release.

## Contained meals in fixed transport

An optional private planning-v2 `scheduling.containedMeals` array binds exact `{v:1,date,transport,meal,journey}` identities. On a day without parallel branches, one lunch/dinner may remain wholly inside one immutable primary transport (`transfer` constraint). Its source card type must match the bounded transport aliases; titles, prose and overlapping clocks never establish containment. Both records remain in the complete plan, with unchanged dates, clocks, duration, source nesting and meal protection. Only the outer chronology omits the validated child; the parent occupies its full interval against every other activity. Ordinary meals keep their existing time flexibility. Verified-v1 rules reject this field.
