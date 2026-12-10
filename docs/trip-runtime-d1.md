# Per-trip public runtime from D1

`website/worker/trip-runtime.mjs` is an inactive read-only primitive for a complete
public trip runtime. It adds no route, environment flag, source import, authority
activation, editor UI or network request. The release owner owns those integrations
and their actual live verification. Leslie authorized the whole China trip to D1;
other trips keep their existing source authority. New editor work is parked.

The reader uses the existing native managed-catalog store and unchanged
Worker-compatible public schema/privacy/extractor validators. It deliberately does
not use `managed-runtime`'s Registry roster composition: this bounded trip reader
does not require global Registry activation or silently replace participant data.
The owner must prepare the intended current public roster in the accepted catalog.

## Explicit selection and reader contract

```js
const reader = createTripRuntime({
  authority: {v: 1, trips: {china: 'active'}},
  readCatalog,          // trusted existing native store.readRuntime
  readBindingSnapshot // ONE metadata-only native query, described below
});
```

Configuration is copied/frozen. Values are exactly `active` or `inactive`, keyed
by a valid generic trip slug. Missing or inactive trips return
`{v:1,trip,mode:'inactive',reason:'not_selected'}` without reading a binding,
catalog, Google, Registry or other data. Selection is an owner capability decision,
not proof that the catalog is ready. A selected trip with missing, prepared,
paused, corrupt or mismatched state fails closed; it never falls back to Sheets
or to a cached/embedded trip. Paused catalogs return `trip_runtime_paused`; other
failures return the generic `trip_runtime_unavailable`, without private errors.

`createNativeTripCatalogReader(db)` supplies `readCatalog` from the existing
`createManagedCatalogStore(db, {validateRuntime: verifyManagedRuntime})` and a
catalog-only `readCatalogSnapshot` diagnostic. That diagnostic is **insufficient**
to activate whole-trip authority: a selected trip requires a nonnull private-source
binding from the separate trusted `readBindingSnapshot` integration.

## Exact native binding snapshot

The injected snapshot function must execute **one native SELECT** joining the
owner-committed source/catalog binding with the current source and catalog heads
and immutable version metadata. It must check all binding reference columns
against those actual heads in that same query. Do not manufacture this object
from independently awaited reads of each head, and do not read private chunks.
The parent release lane owns the binding schema and same-batch source/catalog
companion transaction; this reader does not create that schema.

Return exactly this serialized JSON projection:

```js
{
  v: 1,
  trip: 'china',
  catalog: {
    mode: 'active',
    revision: 4,
    version: '11111111-1111-4111-8111-111111111111',
    checksum: '<raw managed payload SHA-256>',
    runtimeChecksum: '<canonical complete public runtime SHA-256>',
    source: {revision: 2, digest: '<managed reduced-source SHA-256>'},
    managed: {revision: 1, digest: '<managed bundle SHA-256>'}
  },
  source: {
    trip: 'china',
    revision: 0,
    version: '22222222-2222-4222-8222-222222222222',
    digest: '<private source payload byte SHA-256>',
    publicDigest: '<canonical original compiler public-base SHA-256>'
  },
  provenance: {
    feedRevision: '<owner-attested source revision SHA-256>',
    checkedAt: '2026-12-10T14:00:00.000Z',
    changedAt: '2026-12-10T13:00:00.000Z'
  }
}
```

`source` must be nonnull for an active whole-trip read; the internal catalog-only
diagnostic uses `source:null` and is rejected for authority. Provenance may be
`null` when no separately verified public provenance is available. Otherwise its
three fields are exact, valid original timestamps with `changedAt <= checkedAt`.
Reads never manufacture fresh timestamps or relabel forecasts as observations.

The private source `publicDigest` hashes the original compiler base projection
`{trips:{[trip]:runtime}}`. Existing managed-content intake can preserve newer
managed overrides over that base. Consequently this reader must **not** demand
that the base public digest equal the final managed runtime checksum (or the
managed reduced-source digest). The owner validates the accepted overlay before
committing a binding to the exact catalog version/checksums. The single joined
snapshot then pins the current source head to that accepted catalog; it is not
proof of composition when assembled without that reviewed atomic binding.

The reader takes the initial binding, loads/verifies the exact complete catalog,
checks all catalog metadata against the binding, validates the full public schema
and managed extractor/overlay, and independently checks stored payload/runtime
hashes. Its final application await is another single native metadata snapshot.
Any source, catalog, mode or provenance change rejects the response. No async
hash/validator or external read follows that final fence.

## Public response and integration boundary

A successful `load(trip)` returns the complete approved `runtime` with its catalog
revision/version/checksums, `authority:'d1'`, and optional whitelisted source
revision/version/public-base digest and public provenance. It never returns the
private source digest, workbook, raw source packet, evidence, bundle, owner record
or arbitrary fields from an injected snapshot. All input/output JSON is copied;
getters, unsafe keys, non-JSON values and sparse/extended arrays are rejected.
Responses are bounded by the existing 16 MiB managed-catalog limit.

The owner can add a thin GET-only full-runtime route using this `load`, advertise
its per-trip authority capability only after activation, and make the client/build
adopt that complete response. Existing `/content` remains a managed-field overlay
contract and must not be silently reinterpreted. Keep the renderer generic, bind
fresh public metadata in the build, and preserve live PRISM finance separately.
Old China Sheet/editor writers must be fenced before authority moves; retain the
old workbook and history as an archive. This primitive does not perform those
steps, activate global Registry, reset results, or certify browser publication.

## Verification

`node website/tests/test-trip-runtime.mjs` uses synthetic trip content and the
existing native SQLite D1 test adapter. It covers full runtime/no-Registry reads,
unselected trips, missing/paused state, exact catalog/source bindings, public
privacy, corruption, final-fence races, provenance, managed-overlay differences,
immutable outputs and result isolation with network access disabled. No personal
results, live services, source changes, migrations or deployment are used.
