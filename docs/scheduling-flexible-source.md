# Flexible scheduling in the canonical source

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Implemented behind the existing disabled immediate-editor gate. This is not an
activation or live-write report. The legacy same-day adapter remains available;
the service selects the flexible adapter only when the source explicitly supplies
`itineraryRules.schedulingRoutes`. No new trip database or application is created.

## Exact source contract

In the existing itineraryRules JSON cell in Website Data column M, add the
optional source-only `schedulingRoutes` array alongside reviewed `scheduling`.
Each entry has exactly `{date, from, to, journey}`. Stable endpoint/stop IDs and
the date identify one unique directed edge. `journey` has required `id`, `title`
and `legs`, optional `note` and `sources`. Titles/notes and leg `from`, `to`,
`mode`, `duration`, optional `note` are English/Chinese pairs. Each leg has a
credential-free HTTPS `map`; sources are bounded HTTPS URLs. Maps follow the
trip provider rule, including Amap for China. Internal legs must connect, and
endpoint labels must agree across alternatives for each dated identity.
Journey IDs are unique across the catalog. Unknown fields fail validation.

Do not include placement, source order or clocks in a template. Those are derived
from the active plan and its verified numeric link allowances. Every resulting
edge must have both a template and an allowance. Missing routes block the whole
save; original inbound/outbound legs cannot establish an unverified shortcut.
Catalog content stays source-only, including in the runtime feed. Full-source
preservation protects every alternative and its unique notes, maps and sources.

Each bound overlay can have `scheduleState: {originDate, skipped}`. Both fields
are required: a real trip date and boolean. This is public presentation state,
not private constraints. Original date survives repeated moves. An untouched stop
may omit the state; its original date is then its present date. `sourceId` and
valid timing are required. Meals and fixed transport cannot skip. Changed days
have public `scheduleAdjusted: true` so the shared renderer distinguishes original
route/map references and suppresses outdated aggregate walking estimates.

## Canonical writes and rendering

- A skip retains the original dated row, ID and full overlay. It applies to the
  whole group. Restore is reversible. The shared renderer uses a dotted collapsed
  disclosure retaining the photo, guide and notes; it is not an active visit.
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
will pass. Restore is saved before further timing edits to the restored stop.
Other linked stop changes can be submitted in the same batch.

## Remaining structural and activation gates

This adapter requires one source row per bound route stop, complete repeated day
metadata, plain bilingual clock aliases and source evidence. Separate arrival
journeys or route.dinner, parallel/split stops and embedded transfer legs are not
yet integrated. It refuses those structures explicitly; do not flatten or delete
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

This is batch preparation only: neither module calls Google or authenticates an
editor. The existing live coordinator accepts v1 time journals; the proposed v2
structural record is not wired into it. Authenticated structural commit/retry,
bounded history/Undo, source-pin transitions accepted by feed/result readers and
real-trip rich-layout support remain Codex work. No structural transaction was
saved to a real trip. Current missing prepared constraints remain separate source
responsibilities. Do not ask a publisher to finish this code or treat the planner's
output as a release approval.
