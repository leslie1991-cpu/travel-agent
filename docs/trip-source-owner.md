# Private trip source owner intake

`website/worker/trip-source-owner.mjs` composes the existing private trip source
store, managed catalog and source/runtime binding into one native D1 transaction.
It is inactive library code: it installs no schema, exposes no route, chooses no
authentication transport, activates no authority and changes no result ledger.
A deployment must supply its own narrowly authenticated owner transport and
reviewed source/preservation evidence before using this module.

## Contract

```js
const owner = createTripSourceOwner(db, { authorizeOwner, validateEvidence });
const saved = await owner.commit(request, { context });
```

`db.batch` must provide native transactional execution. A sequential SQL adapter
cannot meet this contract. The source, managed catalog and runtime binding schemas
must already exist; this module never installs or upgrades them.

The request has exactly these fields:

```js
{
  v: 1,
  trip,
  operationId,
  expected: {
    source: null, // or { revision, digest } of the private source bytes
    catalog: null // or { revision, version, checksum, runtimeChecksum,
                  //      sourceRevision, managedRevision, mode }
  },
  packet, // complete existing normalized entity compiler input
  sourceProvenance,
  publicProvenance: { feedRevision, checkedAt, changedAt },
  evidence: { evidenceDigest, reviewDigest /* trusted external references */ },
  managed: { /* optional generatedTranslations, manualTranslations,
                translationBaseline */ },
  includePublicFlightDetails: true
}
```

Both evidence digests must match the corresponding source provenance fields.
Public provenance accepts only a SHA-256 feed revision and canonical UTC ISO
millisecond timestamps, with `changedAt <= checkedAt`. No private references belong
in public provenance. Private packet/provenance remain in the private source
store; only the compiler's validated public projection enters the managed catalog.
The compiler's intentional undefined optional display slots are normalized through
its JSON wire projection before managed intake. Raw request JSON is strictly
validated; getters, custom serializers, unsafe keys, undefined values, nonfinite
numbers, sparse arrays and cycles are rejected. A frozen request snapshot is
created before the first asynchronous operation.

`authorizeOwner(context, { operation, trip, operationId })` must return exactly
`true` for a trusted owner identity. `validateEvidence(evidence, { requestDigest,
request, operation, phase })` must return exactly `true` after consulting external
review/source evidence. Input claims and matching hashes alone do not establish
authorization or review. The callbacks run before reads, immediately before a new
batch and before the final reconciliation read. Replay uses the read and final
reconciliation checks, without a write callback. Operations are `commit` and
`reconcile`; phases are `before-read`, `immediate-pre-batch` and
`before-final-read`.

Retain the complete immutable original request and its external evidence outside
Git for recovery. The full request digest binds the expected heads, packet,
provenance, translation baseline and review references. The service reserves
`sourceProvenance.ownerIntake = { v: 1, requestDigest }`; caller-supplied
`ownerIntake` is rejected. No source field otherwise receives an intake rewrite.

## Atomic save and read-back

A changed catalog save commits the source version/head, catalog version/head and
binding together with strict compare-and-swap guards in one native batch. An
unchanged public catalog, including a private-only source update, instead commits
the source and binding against a strictly guarded existing catalog in one batch;
it does not duplicate the catalog version. Current managed overlays are retained
through the existing overlay contract. Existing catalog mode remains unchanged;
initial catalogs are `prepared`. The intake never changes service flags or
runtime activation.

Success acknowledges metadata only: request/operation IDs, source revision/version/
digest, catalog revision/version/checksums/mode, `replayed`, and
`sourceAndCatalogBound: true`. It loads and validates both current payloads and
checks one coherent native binding snapshot before and after the final external
evidence check. Private source byte digests are private owner metadata and must
not be copied into a public runtime response. The source public-base digest can
differ from the final runtime checksum after managed overlays.

The private source store retains source versions. Existing catalog two-version
retention remains unchanged; this module does not reset results, epochs, trips,
booking history or any unrelated data. Without the explicit catalog-provenance option below it does not read native
Registry. It never activates global Registry authority or fetches Google/provider
sources.

## Unknown acknowledgement and recovery

Errors are sanitized to the `trip_source_owner_*` codes: `invalid`,
`reserved_provenance`, `evidence_required`, `unauthorized`, `stale`,
`idempotency_conflict`, `superseded` and `save_unknown`. They contain no source or
credential detail.

After `save_unknown`, do not invent a new operation ID or automatically repeat the
write. Reconcile the exact retained request. An existing operation is looked up
by immutable source operation ID and full request digest. A replay only reads:
it never repairs/rebinds an incomplete or superseded record. It acknowledges only
when that source version is still current and both current source and catalog
agree with their binding and original public provenance. A prior source-only
write or a superseded source returns `superseded`; changed contents under the
same operation ID return `idempotency_conflict`. The release owner must resolve
those states from actual receipts and live metadata.

## Verification and limits

Run `node website/tests/test-trip-source-owner.mjs` with Node 24. Synthetic native
SQLite journeys cover atomic bootstrap/update, private-only no-op catalog saves,
existing managed overlays, strict auth/evidence, stale heads, request-bound
idempotency, changed/no-op lost acknowledgements, no-rebinding replay,
supersession, concurrent CAS, rollback at every bootstrap batch stage, evidence
revocation, input mutation, invalid JSON/privacy fields and absence of network,
Registry, activation and result mutations.

These checks do not establish a deployed owner transport, installed schemas,
real-source preservation, live D1 parity or runtime cutover. Those remain release
owner responsibilities and require fresh source/review and live read-back.

## Bound activation and pause

Use `owner.setMode(request, { context })` instead of calling catalog `setMode`
then rebinding. A standalone head mode/revision update invalidates the binding.
The exact mode request is:

```js
{
  v: 1, trip, operationId,
  expected: {
    source: { revision, version, digest, publicDigest },
    catalog: { revision, version, checksum, runtimeChecksum,
               sourceRevision, managedRevision, mode },
    provenance: { feedRevision, checkedAt, changedAt }
  },
  mode: 'active', // or 'paused'; must differ from expected current mode
  evidence: { evidenceDigest, reviewDigest /* trusted owner proof */ },
  includePublicFlightDetails: true
}
```

Expected source, catalog and provenance must describe the same current bound
snapshot. This operation never changes source versions, public content, catalog
payload versions, result ledgers or deployment flags. It validates the existing
source/catalog payloads and atomically guards the exact original binding, both
heads and approved provenance, increments the catalog head revision by one,
changes its mode, and updates the binding in one native batch. Initial
`prepared -> active` and subsequent `active <-> paused` changes use this path.
There is no transition back to `prepared`.

Callbacks use operation `set-mode` with the same three evidence phases. The full
mode request digest binds external approval, including source/catalog versions,
provenance, target mode and operation ID. Keep immutable approval, intent and ACK
receipts outside Git. **No D1 mode-operation ledger is created:** operation-ID
uniqueness and evidence-digest approval are responsibilities of the external owner
proof validator. This differs from source commit's persisted operation lookup.

If a mode batch loses its acknowledgement, exact-request reconciliation only
acknowledges the exact next state: original catalog revision plus one, same
version/checksums, requested mode, same current bound source and original approved
provenance. It performs no write. Any later/superseding revision or different proof
fails rather than rewinding or repairing the binding. A final native snapshot
runs after external evidence validation to reject concurrent changes. A successful
mode result uses the same metadata-only shape as commit, with the updated catalog
mode/revision and `replayed` flag.

The 27 synthetic journeys also cover activation/pause coherence without payload
rewrites, exact-next-state lost-ACK reconciliation, authorization and stale proof,
rollback at every mode batch stage, superseded retry, prebatch revocation,
mutation during final authorization, and a same-version mode race before a
private-only source commit. These remain local checks, not activation evidence.

## Preserving existing native catalog provenance

An owner commit may include one optional request field:

```js
catalogProvenance: { registryRevision: 4 } // exact reviewed native Registry head
```

This option is part of the full immutable request digest and external evidence.
It is required when replacing an active catalog used by native weather or another
existing signed-provenance consumer. It does not activate global Registry flags,
change Registry contents, or require other trips to change authority. Without the
option the prior inactive library contract remains unchanged, including no native
Registry reads.

For a new catalog version, the companion uses the existing
`prepareCatalogProvenanceInsert` with the exact next catalog fingerprints,
reviewed native Registry revision and original approved `publicProvenance`.
It inserts the signed provenance in the same native transaction as source,
catalog and runtime binding. A guard requires the native Registry head to remain
`active` at the exact reviewed revision before payload writes; a revision or
mode race rolls back the entire transaction. Orphan provenance is pruned only
for this trip according to existing two-version catalog retention. Private source
history retention is unchanged.

For an unchanged public catalog, the current signed provenance must already be
valid. The service verifies its signature/fingerprints and pins every existing
row field in the batch guard. It preserves the immutable row and its original
feed revision/timestamps byte-for-byte, even if a private-only source update has
newer source-capture provenance. It never fills a missing row, refreshes its
clock, or repairs invalid proof as part of a no-op.

Exact request reconciliation validates the existing provenance as well as both
bound heads. A later unrelated native Registry revision can be accepted when
active, with the original signed bound Registry revision no newer than the
current head, following the existing provenance verifier rule. It does not
rewrite the original row or repeat the batch. The final native snapshot jointly
pins the Registry, provenance, catalog, private source and runtime binding after
all asynchronous checks; drift rejects the acknowledgement. Mode-only changes
create no catalog version and leave its provenance row unchanged.

Focused synthetic SQLite checks additionally cover active native weather context
before/after a new catalog version, private-only no-op immutable timestamps,
missing/invalid proof, exact Registry CAS races, signed-row drift, rollback at
every opted-in bootstrap stage, lost acknowledgement/replay without repair,
Registry advance, provenance pruning and final snapshot drift. A real-source
replay and live native weather checks remain separate release evidence.

## Explicit reviewed managed-source reconciliation

Ordinary intake continues to preserve existing managed fields through its guard
checks. When an approved source change also changes a managed value or its route
context, the owner may instead supply exactly:

```js
managed: { reconciliation: { review } }
```

This option cannot be combined with translation options. `review` is the exact
`describeManagedReconciliation(beforeRuntime, afterRuntime, currentCatalog,
{trip})` description plus `evidenceDigest` and `reviewDigest`. Both digests must
match the request's externally validated evidence. Matching input hashes do not
establish approval: the owner validator must check the independently reviewed
full request and exact live heads. This bounded option has no checklist override.

Both expected source and catalog must be non-null, and `catalogProvenance` must
pin the active native Registry revision. The service derives the before runtime
from the exact expected current private source, and the after runtime from the
candidate packet. Callers cannot supply either runtime or grant asset authority.
The existing reconciler binds the exact before/after/current payload digests and
source/managed deltas, preserves unrelated current manual values, rejects
concurrent conflicting changes, retains generated-translation provenance, and
protects result epochs, bookings, stays, finance and weather. Context guard
regeneration does not fabricate or recompute walking evidence.

The resulting payload uses the same native source/catalog/binding/provenance
transaction, strict source/catalog/Registry guards, current mode, immutable
request digest, unknown-save handling and read-only exact retry. No preliminary
catalog write, detached reconciliation, reset or activation occurs. The actual
post-import source/catalog heads must be captured and reviewed before preparing a
later request; a locally predicted version is not an actual-head approval.

## Optional immutable D1 request approvals

The private owner HTTP transport may explicitly select
`TRIP_SOURCE_OWNER_APPROVALS_D1=active`. In this mode it reads only the
`trip_source_approvals` table installed separately from
`0012_trip_source_approvals.sql`; it never falls back to
`TRIP_SOURCE_OWNER_APPROVALS`. An absent switch retains the existing environment
allowlist unchanged. Any other switch value fails closed.

This removes a Worker configuration upload for each later reviewed correction.
It does not remove independent review, authorize a source edit or activate any
trip. The release owner must review the exact request and current source/catalog
heads, then use the existing authenticated management SQL path to INSERT one
row binding trip, operation ID, operation (`commit` or `setMode`) and the exact
request/evidence/review SHA-256 digests. Never use INSERT OR REPLACE, update or
delete. Approval identities are permanent: prepare a new independently reviewed
operation ID for a different request. Native SQLite triggers reject updates,
deletes and same-identity replacement, including REPLACE with recursive triggers
disabled. Retain approval history and private review evidence.

HTTP still performs its existing constant-time bearer check and browser-origin
rejection before any approval query. GET permits only an exact bounded
trip/operation-ID inspection; POST hashes the full request before the bound
lookup and requires operation and all three digests to match. Missing, malformed
or unavailable rows fail closed before catalog/source access. There is no
approval insertion, listing, generic SQL, new editor or public evidence route.
The same owner authorization, evidence checks, trusted stored-asset resolver,
source/catalog/binding CAS and exact idempotent retry apply after approval.

Code and synthetic tests do not install the schema, insert approval rows, set
this switch or publish a Worker. Those remain separate reviewed owner actions.
