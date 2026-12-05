# Scheduling constraint contract — source preparation and remaining adapter

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


The pure engine in `website/scripts/schedule-constraints.cjs` is implemented and
tested. It is **not itself an applied Sheet transaction or live itinerary editor**.
The default Google service still writes Schedule Requests only. A subsequently
built optional same-day source/transaction/editor path is documented in
[scheduling transactions](scheduling-transactions.md); it is disabled and does
supports a source-prepared flexible adapter as well; see
[the flexible source contract](scheduling-flexible-source.md). Real-trip structural
integration and activation remain blocked. Current editor models
include `scheduling` readiness with exact missing-ID cells and explicit remaining
transaction work; `writesEnabled` stays false.

Normal Chat prepares evidence; Codex implements validation and source adapters.
Do not infer opening hours, city windows, route durations or reservations from
the synthetic tests. Expired constraints block application. Verified v1 requires
prepared numeric travel allowances; the explicitly approved planning v2 below
allows unknown evidence with visible warnings.

## Source-only configuration

Optional `itineraryRules.scheduling` lives in the existing Website Data config
row keyed `itineraryRules` in L, with its JSON in M. Strict source validation
accepts only this exact contract; the entire object is omitted from public JSON,
HTML and the data feed. Full-source preservation protects it from silent removal.
It is absent from both current trips. Do not enable direct writes just because
the object parses.

The object has these required fields:

| Field | Contract |
| --- | --- |
| `v` | `1` |
| `verifiedAt`, `validUntil` | UTC ISO timestamps; evidence window must be current when planning/applying |
| `sources` | Nonempty bounded HTTPS evidence URL array, without credentials |
| `days` | Exact `{date,city,start,end,startPoint,endPoint}` records, one per day; dates and opaque city/endpoint IDs, HH:MM bounds |
| `stops` | Exact `{id,city,kind,minimumMinutes,windows,mealException}` records, one per retained stop |
| `links` | Exact `{date,from,to,minutes}` verified travel allowances between source IDs/endpoints, unique per dated pair |

Each stop `id` must be the explicit K-column Stop ID, with a unique route overlay
bound by `sourceId`. `kind` is `flexible`, `fixed`, `transfer`, `lunch` or `dinner`.
`minimumMinutes` is a positive integer. `windows` contains exact
`{date,start,end}` availability intervals inside that stop's verified city stay.
`mealException` is an empty array, or a meaningful English/Chinese pair for a
sourced meal context. It is optional at every meal duration. Both meals default
to 90 minutes but users may change either; do not impose an arbitrary 45-minute
floor or require exception evidence. Prepared minima must reflect genuine
constraints, not the planning default.

Links use nonnegative integer minutes, including access/wait buffers established
by the source preparation. They are not inferred from map-search URLs. A move or
skip needs the resulting predecessor → successor connection prepared; having the
original two legs is insufficient. Hotel/departure endpoints must have verified
return links and deadlines. On boundary days use destination arrival/departure
points; do not introduce home–Changi transfers.

The engine retains an exact plan of `{id,date,start,minutes,skipped}` records.
Skipping changes state for the whole group and retains the record. Only flexible
sightseeing can skip or move dates. Fixed bookings/essential transfers cannot
change; lunch and dinner remain on their own day. Every day retains both meals.
All active visits must fit availability, duration, travel and endpoint bounds.
Linked time changes validate together, allowing later dinner and sightseeing
when the entire day still works. Short and relaxed lunches return explicit
warnings. No meal, activity, booking or content is silently dropped to make room.

Requests contain a version, expected digest of the plan plus constraints and
bounded exact operations. Invalid/unknown fields fail. Another edit invalidates
the digest. Undo validates a recorded inverse against the current constraints
and refuses to overwrite an intervening change. The service must read
history itself; never accept a browser-supplied history record as trusted evidence.

## Explicit planning mode — approved 5 December 2026

Leslie approved adding retained optional attractions when an earlier visit ends
early or is skipped. Exact v2 constraints use `v: 2`, `mode: "planning"` and
`preparedAt` instead of `verifiedAt`; `validUntil`, `sources`, days, stops and
links remain required. A planning timestamp never claims verification.

Each stop additionally declares `availability` as `unknown`, `estimated` or
`verified`. Each link declares `certainty` using the same values. An unknown
link requires `minutes: null`; it is never zero. Estimated numeric allowances
remain enforced and produce warnings. Planning days may declare explicit
`allowedCities` for genuine intercity or excursion presence; every stop still
needs its own dated window. That list does not imply all-day availability.

The editor and public page distinguish planning from verified timing. Unknown
hours/travel remain visible, including next to proposed slots and saves. A slot
is a possible plan, not a claim that transport or opening hours have been
verified. Missing unknown-route templates cannot generate fabricated journey
widgets. Original route notes remain retained in the source catalog.

Day endpoints, windows, real activity overlaps, meals, fixed bookings and
essential transfers remain protected. Retained skips/restores/moves keep one
identity and server-side Undo. Strict v1 behavior and schema are unchanged.
This contract does not itself activate Google writes or satisfy browser checks.

## Historical data readiness — before 3 December

Fresh configuration inspection found:

- JP3 and CN4: `Website Data!K2:K31` lack explicit Stop IDs.
- Both: no `itineraryRules` configuration row and no scheduling constraint object.
- Neither overview at `M2` configures `scheduleEditor.endpoint`.
- JP3 lacks the fully prepared `timelineTiming: planned` policy.
- Prepared route overlays still require complete unique-ID binding and a review
  of split/unbound entries and separate meal widgets before a source adapter can
  apply cross-day changes safely.

This inspection used raw formula reads; it is not complete evaluated-source
release validation. The shared Registry/Schema workbook remains inaccessible
here. Normal Chat should preserve every source item, guide/photo/document,
optional branch and unique note while preparing IDs and constraints, reread
writes and report the exact cells. Do not resolve pending hotels/services by
inventing them. Existing finance formulas and booking data are outside scope.

## Original remaining implementation checklist

The subsequent build implements the conservative same-day adapter, atomic
source/history batches, preparation recovery, exact retry, compensating Undo and
bilingual immediate-mode controls. The normalized flexible adapter now completes source-prepared cross-day/skip
routing and shared rendering. Same-day meals, separate dinner, split cards,
prepared parallel branches and immutable embedded transfers are now supported.
Arrival layouts, movable embedded transfers and structured cross-day moves/skips
still need integration, and live activation is unverified. The broader checklist below remains applicable to
those unsupported operations; see the transaction contract for precise scope.


1. Normalize real route/meal bindings and implement the strict source adapter:
   update dated rows, both language clock aliases, overlay timing, schedules and
   affected journeys together, preserving all immutable content and original-day
   references. The pure plan alone does not perform any of these writes.
2. Add the production reversible skip/moved-reference representation to shared
   rendering and timing/preservation checks; do not treat the prototype as live.
3. Route app and Sheet scheduling controls through one coordinator. Script locks
   do not exclude direct human grid edits. Review/protect canonical scheduling
   cells and establish a maintenance path before claiming conflict-safe saves.
4. Implement bounded idempotent source transactions, durable prepared/committed
   history, exact read-back, recovery and a scoped compensating Undo. No success
   from an append or a speculative plan result.
5. Verify both actual Google identities, transport, permissions and all
   [acceptance scenarios](sync-acceptance-matrix.md), then enable direct UI actions.

These are explicit remaining code/data gates, not tasks silently delegated to
Work Chat as “just publish”. Work Chat should activate only independently ready
services and keep direct itinerary writes disabled until the implementation and
source evidence pass.


Current preparation: both trips now have verified stable IDs and display-card
source bindings. No verified constraints, journey bindings or Google activation
have been added. For same-day structured sources, scheduling IDs additionally
include existing journey meal IDs, prepared route.dinner.id and deterministic
`<sourceId>-part-<sourcePart>` split IDs. All require explicit corresponding
constraint records and travel links. See scheduling-transactions.md for the exact
current contract; the earlier missing-ID list is historical.


Same-day parallel source preparation may add the exact optional
`scheduling.stops[].parallelGroup`, matching the source card or its containing
journey. Each path includes shared records and must retain both meals and the
hotel/airport endpoint. Source journey groups can explicitly declare their lane
where a before-stop anchor cannot determine it. No branch label grants edit
permission. Flexible cross-day route generation still rejects parallel rules.

## Compact-source representation

The context family can now map an existing, schema-valid itineraryRules object
into the optional **Schedule fields** section in the compact **Planning** tab.
Each row has its stable ID, itineraryRules context, order, immutable Field path
(JSON pointer) and typed Value. The source layout holds paths, scalar types and
null shapes only; URLs, operational values and prose live in current cells.
Array membership/shape changes require a reviewed source migration. Unknown fields
still fail the current source schema, and scheduling evidence remains excluded
from public output under the existing export rules.

The section is emitted only when itineraryRules exists. Older 104-section
manifests with no such root remain accepted without adding a blank table, changing
their digest or weakening unknown-field validation. New scheduling evidence must
be prepared and reviewed before migrating a real source; its mere support in the
codec is not evidence that the live trips have constraints.

The compact same-day adapter and its Google transport are documented in
[scheduling transactions](scheduling-transactions.md#optional-compact-entity-time-adapter).
It retains the existing conservative shape gates. The separate optional compact
structural coordinator now supports prepared simple-layout moves/skips under
[its activation contract](scheduling-transactions.md#optional-compact-structural-coordinator);
arrival/rich-layout structural integration remains unfinished. No real opening hours, ferry services,
transport buffers or endpoints have been inferred from planning allowances.

Run the read-only `entity-schedule-readiness.cjs --source <private-envelope.json>`
against a current complete entity envelope to consolidate data/code gaps. It
reports logical record/field locations when no physical Sheet cell exists and
never invents an A1 address for a missing section. Its capabilities describe the
source/adapter check only; writesEnabled remains false because Google identity,
coordination, deployment and browser evidence must be established separately.
Cached captures may be used for codec diagnosis, never labelled fresh live reads.
