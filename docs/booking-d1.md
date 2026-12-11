# Booking owner packet — preparation contract

`website/scripts/booking-source.cjs` exports pure `prepare(sourcePacket, context)`
and `verify(packet, sourcePacket, context)`. It performs no IO or writes. This is
a reviewable private packet contract, not a D1 store, reader activation or booking
update API. Japan and Penang retain their existing booking authority until their
consumer cutovers. China uses its separately activated whole-trip native D1
source; its prepared typed booking snapshot is an archive, not current authority.

## Native China and scoped reader preparation

The existing `TRIP_RUNTIME_D1` capability selects the accepted native source for
China's booking reads as well as its itinerary. Native public reads never load
private booking/source chunks. The dedicated authenticated private booking read
projects only booking-owned sections from that accepted source and preserves its
actual source root. Neither path falls back to China's typed archive. Final
booking checks join Registry, source and catalog metadata in one native snapshot;
Registry pauses, revision changes and invalid revision ancestry refuse the read.

Per-trip reader selection uses the existing `TABLE_BOOKING_AUTHORITY` property
and Node `bookingSourceMode` option. The bounded representation is
`{v:1,trips:{japan:'d1',china:'native',penang7:'d1'}}` (JSON when stored as a
property). Unknown trips/modes and typed China selection fail closed. Omitted
known trips retain Sheets behavior, so activation must explicitly select China
as native. The Node publishable Sheet importer refuses a native selection before
starting any trip's physical reads; native runtime capture remains separate.
This representation does not itself activate any reader or install a credential.

`prepare-booking-reader-upgrade.cjs` prepares hash-bound local deltas over the
existing reviewed Google role packets. It preserves their physical compiler,
custom files, manifests, identities and RPCs, adds the pure booking overlay to
every reachable compiler map, and rejects archived China reads before physical
source access. Its candidate and static closure report still need exact review,
runtime evidence and coordinated publication. Portable stored-asset options are
explicitly unsupported by these historical Google compiler packets. Do not
regenerate whole role projects or treat a prepared packet as installed code.

`createBookingUpdateOwner` is an unmounted, update-only typed booking adapter.
Its trusted `loadSource` callback must compose current accepted booking sections
with freshly read nonbooking source and supply two independent validated reads;
an obsolete Sheet booking base is rejected. Private-only changes preserve the
catalog and provenance exactly; public changes commit their dependent catalog
atomically. China is excluded both by native capability and actual native-source
presence. Continue its updates through the existing whole-trip source owner.
Unknown saves require explicit read-only reconciliation, never automatic replay.

The input is the complete existing normalized entity packet. The existing reader
and three booking codecs validate full source fields, privacy, stable bindings
and dependent itinerary/checklist references. The packet retains complete private
`bookings`, `bookingChecklist` and `stays` sections and the original flight, stay
and booking-record family bindings/tables. Planning/Deferred tables retain empty
decoder headers only; their records and bindings are excluded. Finance, roster,
itinerary, guide research and other source data are dependency fingerprints,
never booking-owned records. This API does not accept a partial replacement or
invent unsupported records; existing codec source-shape restrictions still apply.

Context has exactly these fields:

- `registry`: `{trip, revision, digest}` supplied by the trusted owner.
- `source`: `{workbook, manifestDigest, capturedAt}`; the manifest digest must
  match the current manifest or its existing scheduling root. Time is canonical
  UTC ISO text. Freshness is an external owner's responsibility.
- `expectedHead`: `null` for an absent booking head, otherwise `{revision,digest}`.
- `provenance`: `{evidenceDigest,reviewDigest}` from the scoped evidence/review.
- `managed`: `{current}` plus existing optional translation provenance/baseline
  options. Current is `null` or the existing `{v,trip,mode,revision,payload}` head.
- `includePublicFlightDetails`: an explicit boolean using the existing privacy
  exception; false rejects a source whose public flight details need it.

These opaque bindings are not authentication, proof of approval or proof of a
fresh capture. An eventual intake must obtain trusted current context itself,
authenticate the narrow owner, enforce approval/freshness/preservation and CAS,
and reread accepted state. `verify` recomputes the entire packet against explicit
source and context, rejecting stale inputs, unknown fields and altered private,
public, binding, head or provenance data. It does not authorize deletions.

The private payload preserves absent/null/empty values, order, cancelled history,
passenger evidence names, costs, receipts and original document references. It
must never be exposed through a public endpoint/catalog or committed as real
trip evidence. PDF bytes and Drive originals/access remain untouched.

The public section projection uses existing redaction. The dependent full managed
payload is rebuilt through `prepareManagedPayload`, preserving current managed
values and updating the reduced-source digest when bookings change. Its expected
current head digest is bound in the packet. A future store must commit the private
booking head and dependent public snapshot atomically, or bind public reads to the
exact booking revision/digest and fail closed on drift. Two independent saves or
an overlay retaining old catalog hashes do not satisfy this contract.

Targeted synthetic acceptance: `node website/tests/test-booking-source.cjs`.
Historical private source captures may support offline compatibility checks; they
are never fresh import or activation authority.

## Inactive native storage primitive

`worker/booking-records.mjs` and additive `0010_bookings.sql` implement private
immutable snapshots, prepared/active/paused heads and CAS guards. No migration is
installed by this code, and no route, reader flag, token, source overlay or Google
package is activated. `createBookingRecords` requires separate owner, evidence,
fresh-source, complete packet/runtime and activation verifiers. Its internal
`load`/`status`/`reconcile` methods must not be exposed as a public booking API.

`commit(packet,{provenance,ownerContext})` obtains two independent source reads
from trusted `loadSource(trip)`, which returns exactly `{sourcePacket,context}`.
The injected `validatePacket(packet,sourcePacket,context)` must use the complete
pure verifier. Source/root/context drift refuses. The native transaction fences
the current active Registry revision and its source archive digest, the expected
booking head and current catalog head. Google source reads are not a cross-system
transaction: keep the existing coordinated owner source freeze through acceptance.
The Registry digest in this storage contract is `registry_snapshots.source_json`'s
`digest` (the canonical original archive), never a made-up capture identifier.

The expected booking head is `{revision,digest:head.bookingDigest}` or `null` for
an empty initial head. Current managed context uses exactly
`{v,trip,mode,revision,payload}` from the current catalog. Public-changing booking
updates commit private data, the prepared public catalog and correctly signed
catalog provenance in one native `db.batch`. Private-only updates leave catalog
and provenance exact while committing a guarded private batch. Accepted private
versions/chunks are never pruned. Existing catalog retention stays at two versions;
orphan catalog provenance cleanup shares that same transaction.

Initial preparation requires empty private heads, versions and chunks, checked
again inside the native transaction. Existing or racing orphan catalog versions,
chunks or provenance block inherited cleanup and remain preserved. Active current
catalog provenance must verify before a booking update. The stored pure packet
retains original normalized positional flight/stay bindings and Sheet day/lodging/
timing dependency fingerprints; Planning/Deferred remain outside ownership.

The managed store's optional `transactionCompanion` is a trusted server closure,
never request data. It receives frozen validated `{current,next}` heads and
returns `{before,after}` statement arrays around head/pruning operations in the
same native batch. Ordinary callers retain existing behavior; exact catalog
no-ops do not invoke the hook. `prepareCatalogProvenanceInsert` reuses the existing
provenance signature/validation and creates one statement without executing it,
authorizing it or manufacturing source timestamps.

Unknown outcomes throw; do not automatically retry or roll back. Explicit
`reconcile(trip,packetDigest)` checks the accepted private snapshot, current public
booking projection and final private head without writes. Prepared initial
imports reconcile without activating readers. `setMode` requires scoped owner and
evidence checks plus `validateActivation` before active mode. Production activation
still requires the separately reviewed source overlays and consumers.

Active mode also intrinsically requires an active catalog, the accepted booking
projection and valid signed provenance, pinned in the native mode transaction.
An already-active no-op performs a final coherent read after any activation hook
wait and refuses changed Registry, catalog, private head or provenance without
writes. Any failure while verifying an accepted commit/mode write is reported as
`booking_save_unknown`; explicit read-only reconciliation retains precise errors.

`readPublic(trip,loadRuntime)` brackets a frozen managed runtime with private head
metadata and compares its booking-section digest. An unrelated finance/content
catalog version is allowed when those sections remain exact. Missing/prepared/
paused authority, changed projection or a concurrent private head change fails
closed. No private packet or source evidence is returned. This helper is not
mounted. Generic future catalog writers must retain accepted booking sections
under a coordinated guard before authority activation.

Initial three-trip storage preparation can use this API with freshly paired
normalized source packets, current managed heads, current Registry archive digest,
expected absent booking heads and exact source evidence/review. They remain
prepared/inactive; no import is authorized by historical compatibility fixtures.
The release owner handles fresh capture, reviewed native execution and read-back
through the existing private preview workflow; no new execution surface or D1
provisioning/reset is needed. PDFs remain in Drive.

Native synthetic acceptance: `node website/tests/test-booking-records.mjs`, with
the existing managed-catalog, catalog-provenance, bootstrap and finance suites.

## Inactive coherent public runtime reader

`website/worker/booking-runtime.mjs` exports `compose(db,{loadManaged})` returning
`{load(trip)}`. The injected reader is the trusted existing managed runtime
`load`, including public schema/privacy and full catalog/roster validation. This
primitive preserves that public envelope exactly; it never loads private booking
packets/chunks, returns booking evidence or requires mutation-authority callbacks.
No route, flag, source reader, Google package or authority is activated.

The reader captures active booking/version metadata, active catalog/version,
Registry/snapshot and signed provenance in one native SELECT. It compares the
public `bookings`, `bookingChecklist` and `stays` digest with accepted booking
metadata, checks the validated managed envelope against the captured catalog and
roster revision, then reuses `verifyCatalogProvenanceSnapshot` for the existing
provenance signature contract. That exported helper only verifies a captured
trusted row; it performs no IO and cannot establish freshness by itself.

After all asynchronous validation/hashing, one final joint native SELECT compares
the same booking, catalog, Registry and provenance snapshot. No application await
or asynchronous verifier follows that read. Missing/prepared/paused authority,
corrupt metadata/provenance and drift at any awaited boundary fail closed as
`booking_unavailable`, with no writes or Sheet fallback. A later independent call
may accept an unrelated finance/catalog version with new valid provenance when
its public booking projection remains exact; private booking heads need not move
for unrelated content. Registry revisions may advance with the same historical
source provenance, preserving the existing signed-evidence contract.

Native synthetic acceptance: `node website/tests/test-booking-runtime.mjs`, plus
the existing provenance, managed runtime/catalog, booking store and finance
regressions. This inactive primitive does not establish source overlay, browser
refresh, booking intake or activation readiness.

## Opt-in Worker service composition

`BOOKINGS_D1` accepts only absent, `inactive` or `active`; it defaults off.
Active requires both `REGISTRY_D1=active` and `MANAGED_CONTENT_D1=active`.
Invalid values/dependencies fail closed, including requests using the independent
quiz/meal catalog paths. This code does not provision tables, import, activate or
change any owner head, install a source overlay, or set a deployment flag.

When enabled, the exact HTTPS GET
`/api/internal/bookings/trips/:slug/source` mounts the existing private accepted
booking reader. `BOOKING_SOURCE_TOKEN` must be a dedicated random 64-lowercase-hex
bearer, different from every configured Registry credential. Missing/invalid/reused
credentials, browser Origin or `sec-fetch-*` metadata, extra query/body and other
methods are refused before SQL reads. The route retains private/no-store headers
and no CORS permission; it grants no booking mutation or public booking API.

Full app managed-runtime reads and public managed-content reads now use the
coherent booking guard when enabled. Content compares the two trusted managed
envelopes and retains the extracted bundle inside the guard, so its final joint
booking/catalog/Registry/provenance snapshot follows both reads. Missing,
prepared, paused, corrupt or drifting booking authority fails closed, without a
Sheets/assets fallback or private packet reads in public consumers. Independent
quiz/meal catalogs and their result routes retain their scoped authority, epochs,
fingerprints and ACK protocols; discovery capability fields remain unchanged.

Synthetic native router acceptance:
`node website/tests/test-booking-service-mount.mjs`, plus app-services,
booking-source/runtime and quiz/meal catalog regressions. These fixtures establish
service composition only; actual source overlay, authority activation and live
publication remain separate checked owner work.

## Current-Registry initial preparation adapter (inactive)

`worker/booking-initial-owner.mjs` separately exports `createInitialBookingOwner`.
The original `managed-bootstrap.mjs` revision-1/snapshot-0 restrictions remain
unchanged. The new adapter supports the actual current active Registry head,
including revisions 2/3 and retained owner-update archive/projection provenance.
It exposes only `prepare` and explicit read-only `reconcile`; no HTTP route,
activation, mode switch, flags, credentials, migration or source write is added.

A strict JSON packet has exactly `{v,operation,trip,pins,booking,provenance}`.
Operations are `booking-initial-prepare` and `booking-initial-reconcile`.
`pins` contains `registry:{head,snapshotDigest,archiveDigest}`, `catalogDigest`
(the complete loaded catalog head) and `provenanceDigest` (the existing verified
public provenance proof). Digests use the existing canonical SHA-256 contract.
The full Registry snapshot is replay-verified, its reviewed route must bind this
trip/workbook/root, the booking head must be absent, and the complete prepared
public managed payload must equal the accepted current catalog. Historical
feed timestamps and signatures remain exact; initial preservation cannot repair
or refresh a stale catalog. The injected owner/evidence callbacks must approve
this exact frozen packet digest under the coordinated source freeze.

Trusted `loadSource(trip)` supplies both independent `{sourcePacket,context}`
reads through the existing full booking verifier. Caller-supplied source reads
are not accepted. Source capture freshness and external source freeze remain the
trusted execution owner's responsibility; packet hashes alone prove neither.
Preparation preserves complete private sections/family bindings while touching
only booking tables. A single native `db.batch` additionally fences every retained
Registry row and every row of this trip's current/retained catalog and provenance.
A final joint native SELECT checks those dependencies and the exact accepted
private head/version/chunk bytes after all awaited validators. Races, orphans,
cross-trip bindings, unknown outcomes and changed evidence fail closed. An unknown
outcome requires explicit read-only reconciliation of the same packet; preparing
again never replays an accepted initial import.

`node website/scripts/prepare-booking-initial.cjs INPUT INPUT_SHA256 PACKET RECEIPT`
materializes inert private files. Its exported pure `prepare(input,{now})` accepts
`{v,trip,registry:{head,snapshot},catalog,provenance,captures,evidenceDigest,reviewDigest}`.
`captures` is exactly two independently obtained `{capturedAt,sourcePacket}`
records, identical complete source packets with ordered canonical UTC capture
times, neither in the future and both within 15 minutes. Existing source capture
and feed provenance times are retained, never generated or refreshed. The
materializer cannot authenticate evidence or confer approval; its receipt says
`executionApproved:false` and `activation:false` and carries both capture times.
The owner must still obtain fresh trusted source reads at execution.

The CLI requires an exact input-byte SHA-256, a private regular input, absolute
paths outside Git and exclusive mode-0600 output writes. It refuses symlinked
parents, existing output files, stale/changed captures and public catalog drift.
No private input, output, booking evidence or PDFs belong in Git. The supplied
D1 binding must support native transactions and JSON aggregation; database size
limits may refuse a large freeze and never authorize a weaker guard.

Synthetic SQLite and pure/filesystem acceptance:
`node website/tests/test-booking-initial-owner.mjs`. This code does not establish
live preparation, Google consent/source intake, broad consumer activation,
active-booking scheduling/Undo integration or publication. Those remain separate
execution and acceptance gates.
