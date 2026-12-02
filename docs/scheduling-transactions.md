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
every route stop needs that exact `sourceId` and one matching `sourceOrder`.
A complete `overview.timelineTiming: "planned"` timeline and current strict
`itineraryRules.scheduling` constraints are mandatory. See
[scheduling constraints](scheduling-constraint-contract.md).

The new optional, source-only `itineraryRules.schedulingJourneys` is an array
of exact `{date,id,from,to}` bindings. `id` identifies an existing journey group;
`from` and `to` are prepared stable stop/endpoint IDs. Dates, IDs and uniqueness
are validated strictly; unknown fields fail. Every edge in the current day path
must bind exactly one existing journey and a verified `scheduling.links` travel
allowance. Existing bilingual leg content, maps, sources and unique notes remain
unchanged. This is a source-preparation contract, not inferred routing evidence.
The bindings and constraints are excluded from public JSON/HTML/feed output and
protected by full-source preservation.

Normalized days have one bound start journey, one `before` journey per subsequent
stop and one `end` journey. Journeys containing meals, separate dinner widgets,
arrival-section journeys, parallel/optional route branches and split/unbound
stops are deliberately unsupported by this first adapter. Preserve that content;
do not delete it to make the gate pass. Those trips still need source structural integration; the flexible adapter has
the same structural limits. Do not claim current-trip readiness.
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
allowlist for Leslie and Emily (maximum two), registered `EDITOR_TRIPS` and the
existing public-flight-details export policy. A public profile is never identity.
Quiz/dinner projects do not gain itinerary scopes.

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

After source preparation and coordinated-editing review, set
`EDITOR_GRID_POLICY=coordinator-only` privately. The operator-only function
`setupImmediateScheduling_(trip)` validates readiness, refuses an existing
history reset, creates the fixed history headers and applies protections.
Google blocks browser RPC invocation of underscore-suffixed functions. Keep
`EDITOR_IMMEDIATE_ENABLED` unset/false throughout preparation and testing until
authorized activation; true switches the authenticated editor page to the new
source-compatible same-day or flexible controls. Missing protections/readiness cause an explicit error, never
an unnoticed queue fallback. Keep endpoint configuration source-owned in Sheets.

Verify both real Google accounts, unauthorized/blank identities, formulas,
concurrent saves, timeout after commit, restart/retry, cancellation, intervening
Sheet edits, Undo, and real read-back. Verify phone/desktop, English/Chinese and
light/dark in a browser before publication. VM tests verify code and contracts;
they are not browser or Google deployment evidence. The existing browser policy
block was not retried or bypassed during this build.
