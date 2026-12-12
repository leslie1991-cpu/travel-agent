# Full-trip runtime browser client

`website/src/trip-runtime-client.js` adds a read-only browser/Node factory,
`createTripRuntimeClient`. It is not mounted by this change; owner integration
controls explicit per-trip authority discovery, sticky activation across reloads,
existing draft projection, selection, disclosures, scroll and UI status.
It adds no editor or storage migration.

```js
const client = createTripRuntimeClient({
  trip: stableTripKey,
  active: verifiedWholeTripAuthority,
  validateRuntime: existingPublicRuntimeValidator
});
const result = await client.load();
// Inactive: {active:false}; zero requests.
// Active: {active:true, packet, data:packet.runtime} after complete validation.
```

`active` must be an explicit boolean; the default is deliberately absent.
`activate()` irreversibly activates this instance. `cancel()` aborts pending reads
and invalidates their generation; it does not revoke known authority or clear
confirmed data. Create one instance per trip and retain the same instance through
refreshes. Across browser reloads, the owner must preserve its existing verified
activation marker; this module itself never reads or writes localStorage, drafts,
results or the UI. Do not infer deactivation from a failed HTTP request.

The only request is GET `/api/trips/:trip/runtime` at the current origin, with
same-origin credentials, no cache, no referrer and redirect rejection. There is
no Google, deployed-bootstrap or alternative endpoint fallback. The constructor
also accepts trusted `fetchImpl`, `cryptoImpl`, `now`, `timeoutMs` (1–60000ms;
default10000), `endpoint` and test-only `origin` injection. An injected origin
cannot override an existing browser location origin; endpoint must still exactly
match that trip's same-origin runtime path with no query, fragment or credentials.

## Exact success packet

The route wraps the native reader with `ok:true`. HTTP200 JSON is required:

```text
{ok:true,v:1,trip,mode:"active",authority:"d1",revision,version,
 stored:{checksum,runtimeChecksum},
 runtime:{days,images,schedules,sections},
 source:{revision,version,publicDigest},
 provenance?:{feedRevision,checkedAt,changedAt}}
```

Revisions are safe nonnegative integers; versions are UUID strings; digests are
64 lowercase hexadecimal characters. Unknown keys at each metadata level reject.
Optional provenance, when present, must be complete: canonical millisecond UTC
ISO timestamps, changedAt no later than checkedAt, checkedAt at most60seconds
into the injected current time. Old unchanged source provenance is allowed; it
is not presented as a newly observed source edit.

The client recomputes canonical recursively sorted JSON SHA256 of the complete
runtime and compares `stored.runtimeChecksum`. It then invokes the injected
existing runtime validator with frozen `(runtime,{trip})`; throwing or returning
false rejects. That validator owns full schema/privacy/content checks. The
client checks the runtime's exact four top-level fields but does not duplicate
or weaken the application schema. Raw response and canonical runtime sizes are
capped at16MiB, including streamed bodies, before adoption.

`stored.checksum` is opaque server-attested raw catalog payload SHA, not a runtime
hash. `source.publicDigest` is the compiler base wrapper digest, which may differ
from final runtime after approved managed overlays; do not equate them. The server
must establish coherent private-source/catalog/authority binding before emitting
this public packet. The client cannot prove private provenance from public bytes.

## Refresh, failure and race behavior

The page's first successful mount starts finance, results and any verified legacy
itinerary refresh without forcing another discovery/runtime/Registry mount.
The parsed embedded directory is frozen in place before use; display/draft
projections retain their own copy-on-change isolation. Startup does not allocate
a second complete embedded directory just to freeze it.
Normal focus, visibility, periodic and explicit refreshes retain their existing
refresh paths. Overlapping events share one per-trip cycle through completion of
all its child reads. Force/content flags each permit one stronger
follow-up, so staggered upgrades remain bounded; equal events do not queue more cycles. Late old-trip or hidden-page
work cannot start another read, and a failed read releases the cycle for retry. A background refresh waits for successful service discovery before
selecting a legacy itinerary feed: unknown or failed discovery cannot start an
archived Google request while a native trip's authority is being resolved.

On the first native mount, Registry verification starts alongside the runtime
read. Its opaque, one-use prepared handle applies the verified directory only
to the subsequently validated native model. It retains the usual discovery and
roster fences, rejects a newer read generation or an expired/backwards clock,
and observes failures even when native loading prevents consumption. Superseding
mounts share the initial handle. Its cache age starts at preparation, so delayed
consumption cannot extend freshness; later ordinary refresh behavior is unchanged.

Concurrent `load()` calls coalesce into one promise. Each subsequent completed
load makes a fresh request, with a bounded deadline even if a fetch implementation
ignores AbortSignal. A generation check after hashing/async validation prevents
a cancelled or superseded response from confirming data. In-flight requests are
also aborted; a late response cannot replace a newer confirmed revision.

Catalog/source revision rollback, equal-public-revision version/checksum changes,
immutable version/checksum changes, source-version/revision inconsistency and
provenance observation/change-time rollback reject. Source identity advances
independently: a private-only source intake can increase source revision/version
and advance its valid provenance while the public catalog revision/version,
stored checksums and canonical runtime bytes remain unchanged. Equal source
revision still requires identical source version/publicDigest. An unchanged
catalog and unchanged source cannot substitute feedRevision/changedAt evidence;
checkedAt may advance. Previously present provenance cannot disappear. An equal confirmed catalog revision reuses the
already-confirmed runtime object after canonical-byte comparison. All confirmed
packets/data are deeply frozen; a validator cannot mutate bytes after hashing.

Failures always reject with `trip_runtime_unavailable`; no stale packet is returned
as successful `load()`. `status()` returns `{active,state,confirmed}`; state is
inactive/pending/loading/confirmed/unavailable. `confirmed` is the last verified
packet for an explicit last-confirmed UI display, not evidence a failed refresh
succeeded. Owner code must show an honest failure/pending status while preserving
that view and existing local drafts. Inactive server envelopes, HTTP404/503,
malformed responses and network errors never turn an activated client into a
legacy source reader.

## Validation

`node website/tests/test-trip-runtime-client.cjs` uses synthetic data, injected
fetch and actual WebCrypto hashes. It covers explicit activation, same-origin
requests, coalescing, frozen confirmation, repeated revision identity, rollback,
metadata/schema/hash failures, transport errors without stale success, cancellation
during fetch/validation, ignored-abort timeout, streamed size bounds, lawful
private-only source/catalog-no-op refresh and forbidden public/proof replacement. No real
travel records, HTTP writes, storage edits or network requests are used. UI
mounting, draft reconciliation and actual browser geometry remain separate owner
integration/acceptance checks.
