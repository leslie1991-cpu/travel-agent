# Private versioned trip source in D1

This is an **inactive owner-tooling primitive**, not a source cutover. It installs
nothing, activates no flag, exposes no HTTP route, and reads no external service.
The sole owner must authenticate the caller and coordinate any eventual import,
source freeze, reader change, publication and live verification separately.

Leslie authorized moving the whole China trip, including its itinerary, to D1 on
10 December 2026. Other trips retain their current authority. New itinerary editor
work is parked; this storage module adds no editor or product UI. Keep the old
workbook as an archive; migration does not authorize deleting it. Preserve existing
results, reset epochs, stable IDs, bookings, pending/deferred plans and history.

## Storage boundary

`website/scripts/trip-source-store.cjs` exports `schema`, `prepare`, `verify`,
`createTripSourceStore` and `projectPublic`. It uses Node's existing owner-side
compiler, schema, privacy policy and digest code. The owner must separately install
the exported additive SQL after review; importing the module does not execute SQL.

Existing `app_state_*` tables cannot be reused: their head scope permits only the
four result scopes, their size limit is 3 MB, and commits delete old chunks. The
managed catalog is a public runtime projection with a two-version retention
policy, so it cannot serve as a lossless private source archive either. The new
`trip_source_heads`, `trip_source_versions`, `trip_source_chunks` and
`trip_source_guards` tables reuse the existing native batch/CAS pattern without
altering those tables or their readers. Source versions are retained indefinitely.

Every stored payload contains the complete serialized normalized compiler input:
manifest, all source tables, shared profiles, evaluated finance input and any
existing scheduling/Registry context accepted by the original entity compiler.
The packet is retained exactly; it is not reconstructed from the public runtime.
Full workbook before-images, original formulas/formatting and source-evidence
files remain separately preserved by the owner. Optional additional provenance
JSON can retain their digests/references; this module does not verify those files
or claim the normalized packet archives all workbook formatting.

The full payload and every store read are **private**. No public API should return
them. `projectPublic(payload, trip)` is the explicit boundary: it reruns the same
entity compiler and export/privacy policy and returns only its approved public
projection. This does not move the PRISM ledger, copy PDFs, change image access,
change booking ownership, or make captured spending replace the live finance API.

## Preparing and saving

Prepare the original serialized JSON packet using the existing compiler:

```js
const sources = require('./trip-source-store.cjs');
const payload = sources.prepare(packet, {
  trip: 'example',
  provenance: {
    v: 1,
    trip: 'example',
    capturedAt: '2026-12-10T14:00:00.000Z',
    sourceBinding: {workbook: 'original-workbook-id', manifestDigest},
    evidenceDigest,
    reviewDigest
  },
  includePublicFlightDetails: true
});
const store = sources.createTripSourceStore(nativeD1);
const saved = await store.commit('example', null, payload, {
  operationId: 'owner-source-import-0001'
});
```

`prepare` verifies the trip, complete compiler input, current source/public
schemas and privacy policy. It retains provenance JSON unchanged, requiring the
trip, ISO capture time, original workbook/manifest binding and evidence/review
SHA-256 digests. A provenance assertion is not authentication, independent review
or proof of source freshness. Those remain owner responsibilities. Non-JSON
objects, getters, custom serializers, sparse/extended arrays, unsafe object keys,
nonfinite numbers and payloads over 16 MiB are rejected before writes.

Semantic packet/manifest/source/public/provenance digests use the existing
canonical digest convention. The source digest includes the established wrapper
`{trips: {[trip]: compiled.source}}`. Stored bytes also have a distinct SHA-256,
byte count and chunk count. UTF-8 chunks are at most 65,536 bytes; no code point
is split, and statements bind at most eight chunks.

The first expected head is `null`. Later writes require exactly
`{revision: current.revision, digest: current.digest}`. The head digest is the
**stored payload byte checksum**, not the inner semantic digest. The native
`db.batch` guards that head and the operation ID, writes immutable version/chunks,
and advances the head atomically. A sequential CLI SQL adapter is not a valid
substitute for native transactional `db.batch`. No writes prune historical source
versions. There is no implicit mode, authority flag or Registry assumption.

`load(trip)` returns a coherent current head/version/chunk snapshot.
`loadVersion(trip, version)` retrieves a retained immutable version. Both verify
all byte/chunk/digest/identity checks and rerun the original compiler and privacy
validation. Dangling or corrupt heads fail closed rather than becoming an absent
source. Neither read performs writes, external fetches, schema setup or fallback.

## Retry and acknowledgement

An operation ID binds the trip, exact expected head and complete payload checksum.
A successful commit returns the immutable saved version after exact readback.
Its `revision` identifies that version; another writer may subsequently advance
the current head. Reusing the same ID with different inputs fails with
`trip_source_idempotency_conflict`.

A failed or missing batch acknowledgement yields `trip_source_save_unknown`.
There is no automatic mutation retry. The owner can read current/history and
explicitly retry the **same** operation with the **same** inputs. If it committed,
the matching immutable operation receipt returns with `replayed: true` and no new
batch. If a newer version already exists, this returns the original saved version
without rewinding the current head. Changing the ID or expected head to bypass an
uncertain write is not recovery. Genuine stale heads fail with
`trip_source_stale`; competing writes cannot overwrite one another.

This module does not by itself make a browser or build read D1, fence old Sheet
writers, preserve external authority bindings, perform an atomic cross-service
cutover, or certify a deployed app. Those integrations require separate reviewed
code and fresh owner receipts. No source/result reset or deployment was performed
by this implementation.

## Atomic public-catalog composition

`store.prepareCommit(trip, expected, payload, {operationId})` performs the same
validation, request freeze, operation lookup and expected-head read as `commit`,
but executes **no batch**. It returns a private trusted-owner plan:

- New operation: `{replayed:false, next, before, after, headIndex, readback}`.
  `next` and its complete source/provenance payload are deeply frozen. `before`
  contains the source CAS guard, immutable versions/chunks and head write;
  `after` removes that guard. `headIndex` is relative to `before`, for the
  standalone commit acknowledgement check. `readback()` checks the exact
  immutable source version without writing or requiring it still be current.
- Previously saved exact operation: `{replayed:true, saved, before:[], after:[]}`.
  This is reconciliation evidence, **not** permission to create a new catalog
  version or change a binding. Conflicting request identity still fails.

The existing `commit` API delegates to this plan and executes its own native
`db.batch`; its return shape and error contract are preserved. A new plan is
single-attempt transaction material; rebuilding or retrying a transaction after
an uncertain acknowledgement requires read-only outcome reconciliation first.

To compose with `createManagedCatalogStore`, the owner prepares the plan using
**the same native database/session instance**, then uses its existing
`transactionCompanion({current,next})` callback to return
`{before:[...plan.before, ...bindingAndProvenanceStatements], after:plan.after}`.
The owning catalog guard and source guard then protect both expected heads in
one native transaction. A failed guard or any later statement rolls back both
heads, their chunks/versions and the caller's provenance/binding statements.
Native prepared statements must never be transported, serialized, accepted from
an HTTP request, executed individually, or executed by a sequential SQL facade.
The owner must not splice only part of a plan or omit its cleanup.

The callback is trusted application code. It must verify that catalog `next`
represents this plan's approved public projection after preserving existing
managed fields through `prepareManagedPayload`, and write the exact source
version/digest, catalog version/runtime checksum and immutable provenance binding
in the same transaction. This generic source primitive does not validate custom
binding SQL, introduce a binding schema, authenticate the caller, activate an
application authority, or impose a Registry/roster/trip-routing choice. Readers
must separately verify that binding; co-location of two heads is insufficient.
The source payload retains its original provenance unchanged.

**Catalog no-op:** the current catalog store returns early for unchanged public
content and does not invoke its companion. A private-only source/provenance
change therefore cannot use that path. The owner must detect this case and use a
separately reviewed joint binding/head transaction (or extend the catalog API),
then verify both immutable versions and binding. Do not claim that catalog return
success implies source-plan execution. Similarly, an already replayed source
operation must be reconciled with its original catalog/binding before doing more.

After an owning catalog batch throws or returns an uncertain acknowledgement,
read the source operation via `prepareCommit` with the exact original request,
the catalog immutable receipt/head and their binding. `readback()` proves source
bytes only; it does not certify the public catalog or custom provenance rows.
Do not automatically rerun the catalog commit or replace the operation ID.

## Verification

`node website/tests/test-trip-source-store.cjs` uses synthetic normalized trip
inputs and real local SQLite transactions through the existing D1 test adapter.
It covers exact source/compiler/public roundtrip, private/public separation,
version retention, head CAS/races, operation replay and unknown acknowledgements,
rollback at each batch stage, UTF-8 bounds, input immutability, corruption and
trip/result isolation. Additional journeys compose the actual managed catalog
with source plans, exercise each transactional failure stage and both CAS races,
reconcile a lost acknowledgement, and demonstrate the unchanged-public no-op
limitation. Binding rows in these tests are explicitly synthetic owner-authored
examples, not an installed production binding contract. No real personal source, credentials, network requests or
live D1 writes are used.
