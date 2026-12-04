# Staged source workbook migration

Google Sheets remains the only editable trip source. The existing evaluated
finance query remains the only actual-expenditure source. No live source format
has changed. `Website Guide` is an index into existing records, not a trip copy.

Leslie explicitly permits additional tabs for this redesign. Use focused tabs
where they improve editing and navigation; there is no one-tab requirement.
Do not create competing editable copies of the same fields.

The [populated human-editing prototype](workbook-redesign.md) is the next design
baseline. Its normal event/entity columns replace the proposed technical field-row
interface for everyday editing. The lossless typed-row compiler below remains
migration machinery, not the final authoring experience or a live source switch.

## Linked review tabs

`source-review-tabs.cjs` defines `Website Days` and `Website Stops`, with one
live formula at A5 and frozen bilingual headings at row 4. These are navigation
views over the existing Website Data grid, not new sources consumed by the app.
The last column identifies the original source row. Edits still belong there.
The stop view explicitly covers source rows, not all rendered cards: retained
journey meals, split cards and timing overlays remain in their original JSON.
Website Guide locates those records. Booking configuration records stay in their
original cells; the finance query is neither copied nor modified. Source notes
remain inside the same workbook and keep the normal export privacy checks.

Creating these tabs does not complete editable-source migration or activate
website/Sheets scheduling. The source-version cutover requirements below remain.

Verified on 3 December in both existing workbooks: entered cells are
`Website Days!A1:A2`, `A4:J4`, `A5` and `Website Stops!A1:A2`, `A4:L4`, `A5`.
The A5 formulas returned 11 JP3 day rows, eight CN4 day rows and 30 source-stop
rows per trip. Every row has its original source-row reference; all headers
matched and no formula errors were returned. No Website Data, booking, finance
or shared Schema cells changed in this step. This is connector read-back, not
rendered browser QA or a fresh application release validation.

The ownership audit maps imported paths to source cells and identifies base-row
versus display-overlay precedence. Distinct text is not automatically redundant:
preserve it for review. Images remain files in Git/site storage referenced by
Sheets; weather comes from its provider. The travel-history atlas is not currently
managed by the itinerary workbook. Browser preferences are browser state.

## Implemented staging format

`website/scripts/source-workbook.cjs` flattens nested configuration into typed
rows across Trip Settings, Days, Stops, Journeys, Bookings, Guides, Media,
Quizzes, Planning, Schedules and Finance Source. Each scalar/text pair has one
owner; identical repeated day fields use one value with source-cell aliases.
English/Chinese pairs share a row. Source Layout retains original cell positions.
Finance Source links the original evaluated query cell without copying its formula.

The normal strict importer accepts this staged envelope and compiles it back to
the existing source grid. Unknown fields/tables/types, duplicate ownership,
malformed trees, sparse arrays and unsafe pointers fail. Source-only booking
metadata retains the same public export exclusions. This storage representation
is a lossless intermediate, **not a finished user-facing Sheet redesign**; thousands
of technical field rows must not be presented as the new everyday editing UX.

`source-migration.cjs` supplies pure `stage(rows, formulaRows, trip)` and
`verify(packet, currentRows, currentFormulaRows, trip)` functions. Keep packets
under ignored `website/.private/`. It checks every reconstructed cell, complete
source/public digests, strict schema/privacy and preservation. It refuses a stale
source, a changed formula or an unevaluated formula result. It has no Google write
or publication methods. Its report always says staged-only and cutoverReady=false.

## Required cutover sequence

1. Finish human-friendly edit tables/views and compatible live readers, feed,
   authenticated writers, diagnostics and rollback. None may keep writing the old
   authoritative content after cutover. Keep finance linked to its existing query.
2. Freshly read evaluated source twice and formulas separately. Rebuild the private
   packet; do not migrate an old local snapshot over newer changes. Audit conflicting
   display overlays and resolve intent without deleting unique content.
3. Enter a bounded maintenance window for coordinated writes. Prepare replacement
   tables privately; keep the current live source authoritative until exact read-back,
   schema/privacy, per-cell/semantic parity and preservation pass.
4. Switch one explicit source-version selector for all readers/writers together.
   Retain the original grid as a protected rollback archive, not another editable
   source. No single-authority selector or live cutover is implemented yet.
5. Verify both trips, finance, guides/photos, bookings/docs, both languages/themes,
   responsive rendering and Google read-back. Reopen edits only after validation.
   Rollback changes the selector under maintenance; never overwrite newer writes
   with a stale whole-workbook copy.

Do not activate this format merely because a synthetic roundtrip passes. Both
current trips pass private staging parity, but that is not a release/cutover gate.
