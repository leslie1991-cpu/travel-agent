# Trip result storage in Cloudflare D1

On 8 December 2026 Leslie explicitly declared every existing quiz result,
shared expense and meal vote to be test data, authorized deletion across all
registered Japan/China/Penang trips, and superseded any pending historical
import. The owner completed generation2 across all12scopes, including old fixed
Sheet result bodies, while preserving configuration and all source catalogs.
Earlier snapshots are private audit evidence, never reimport authority. This
explicit one-time reset does not authorize deleting future real results.
D1 is already deployed/active; do not repeat provisioning or migration.
See the newest current-status entry for actual reset/readback completion.

As of 8 December 2026, `emilie-travel-sync` is bound to the live `go` Worker
at current commit `3d2956d361d7e6d34e23823a3a1e9777b299075d`. Expenses, quiz results,
lunch votes and dinner votes are active for Japan, China and Penang. Legacy
writers were fenced and drained before two fresh complete captures; the exact
imported states were read back before activation at 02:12:51 UTC. All twelve
live service GETs and discovery passed. Real phone saves and two-device
acknowledgement remain unverified; no personal results were fabricated.

Private cutover evidence is in
`~/.local/share/emilie-travel-sync/owner-cutover-20261208/`, including
`final-v2-d1-readback.json`, `final-v2-d1-activated.json` and
`final-v2-live-service-verification.json`. Earlier empty/inactive receipts are
historical. Do not repeat provisioning, import, activation or legacy unfreezing.

The existing `go` Worker serves the app and the same-origin result APIs. Google
Sheets remains the source for trip content, participant identities, quiz question
catalogs, restaurant choices, rates and finance. Only selected result scopes
become D1-owned after their exact history is imported and activated:

| Scope | D1 state | Route |
| --- | --- | --- |
| `expenses` | Complete ledger, groups, payments, audit and migration receipts | `/api/trips/<slug>/expenses` |
| `quiz` | All raw Quiz Results rows, including earlier fingerprints | `/api/trips/<slug>/quiz` |
| `votes-lunch` | All raw Lunch Votes rows | `/api/trips/<slug>/votes/lunch` |
| `votes-dinner` | All raw Dinner Votes rows | `/api/trips/<slug>/votes/dinner` |

After cutover, old result tabs stay frozen; their test-result bodies were
explicitly cleared on8December2026, retaining headers. There is no ongoing
D1-to-Sheets export or dual write. Deployed trip assets pin the read-only public feed endpoint. Quiz and meal
catalog checks use that verified live projection through a bounded server
cache, so supported question/choice/participant edits need no deployment.
The runtime never reads raw Sheets or writes trip content. Expense persistence
and discovery remain independent of Google feed availability.
Selected traveller profiles remain self-reported family-link identities.
A source fingerprint mismatch triggers one forced verified catalog refresh
before refusing the request; questions, answer keys and feed URLs never come
from client submissions. Old result rows remain intact across catalog changes.
The cache lasts60seconds, coalesces concurrent reads, bounds the complete
upstream operation to30seconds and16MiB, and retries only exact busy responses.
Missing or expired live catalogs fail closed for quiz/vote operations. A
configured feed reporting validation_blocked requires owner source/service
repair before activation; a published snapshot cannot override that guard.

## Storage and discovery

`website/worker/index.mjs` uses the `TRAVEL_DB` D1 binding and `ASSETS` binding.
Only verified published registered trips are accepted. `app_state_heads` points
to immutable, versioned `app_state_chunks`; reads verify the payload SHA-256.
Chunks are at most 65,536 UTF-8 bytes and a state payload at most 3,000,000 bytes.
Atomic batch guards reject stale revisions without partially replacing state.
Expense engine histories and idempotency receipts survive the storage change.

`app_sync_services` records each trip/scope as `prepared`, `active` or `paused`,
with its exact seed hash, source evidence hash and verified legacy aliases.
An active route also requires a valid imported state head; missing data never
initializes an empty authority. There is no public prepare, activate or reset API.

`GET /api/sync/config?trip=<slug>` selects services independently. Installed
schemas with no service rows advertise inactive scopes. Missing D1 binding or
service table fails with 503 rather than presenting an empty configuration.
Prepared scopes remain unavailable; paused scopes remain advertised as D1-owned
and their routes return 503 independently of other scopes. The client may use
legacy configured endpoints only for scopes that have not been activated.
Once a browser observes a scope active, it remembers that ownership and does
not fall back to old Sheets on later errors. Uncertain discovery fails closed.

The browser polls every second while visible: expenses when its view is
open, quiz when its dialog is open, and lunch/dinner for the displayed day.
Polling skips hidden documents and overlapping polls. This is not server push
or a guaranteed one-second delivery time. The separate source-content refresh
continues at approximately 60 seconds. Expense refresh retains open drafts and the production device-first queue.
Queued expense writes keep their original IDs and retries across activation;
server revisions and local projected revisions remain distinct.
Quiz/vote acknowledgement and durable outbox rules remain in force.

## Owner cutover preserving histories

Perform each selected trip/scope as an authority change, not a source reset.

The owner may first publish the reviewed Worker with the exact `TRAVEL_DB`
binding while the verified database has no active service rows. Verify live
discovery returns inactive scopes and existing legacy saves remain selected.
This staging step does not import or activate histories; it keeps the source
freeze window short. A missing binding must never be staged with the new client,
because discovery deliberately fails closed. Continue with the complete writer
inventory, freeze, drain and fresh final snapshot below before activation.

1. Inventory every legacy write deployment, URL and routing alias, including
   separate and combined meal deployments and older still-accessible versions.
   Preserve raw backups and provenance outside Git. Inspect actual canonical
   expense state and every result row; an empty public summary does not prove
   that historical rows are absent.
2. Freeze writes at the old server or retire **every** write deployment. Hiding
   controls, removing an endpoint from source or updating only the latest
   deployment is insufficient. Preserve old browser outboxes and backups.
3. Drain running and queued old-version executions and verify they completed.
   Deploying new code does not cancel requests already running or queued against
   old code. Recheck that old results are stable. Keep every old write route
   disabled so delayed browser retries cannot fork the history later.
4. Only after freeze and drain, obtain a fresh complete final snapshot and the
   current verified published roster/catalog. Replace any pre-freeze staged
   snapshot. Retain raw rows, old Trip IDs, historical fingerprints, unknown
   source rows and timestamps. Do not reset epochs, recalculate old scores or
   discard rows merely because they do not affect current summaries.
5. Convert the final observation, verify source evidence and seed hashes, then
   prepare the selected scopes. Compare the complete D1 read-back with the exact
   final state and hashes. Prepare validates every raw row and binds decoded
   expense evidence to the imported state before any writes. Conflicting heads
   or chunks are not overwritten as a repair.
6. Build the freeze proof from the prepared manifests and matching final source
   hashes. Activate the selected scopes for each trip and verify modes and heads.
   Selected scopes for one trip activate atomically; different trips are separate
   transactions. A hash match binds evidence to state, but does not itself prove
   that writers were frozen: the owner must actually complete steps 2–4.
7. Add and verify `TRAVEL_DB` against the exact `emilie-travel-sync` database on
   the existing `go` Worker using the approved deployment flow. The management
   CLI neither binds nor deploys. Publish through the existing native Git route,
   then verify the actual served receipt, routes and discovery response.
   When the inactive Worker was staged first, verify its existing exact binding
   and active discovery instead; do not trigger a second build for activation.
8. Verify intended real saves and exact read-back, including two devices,
   retries and pending outboxes. Do not fabricate personal scores, votes or
   expenses to claim a working migration. Retain before-images and receipts.

Retain existing Google-compatible endpoint source fields after activation.
They identify the existing on-device expense queue namespace, including pending
and unknown requests; clearing or replacing them can strand those entries.
Same-origin discovery selects D1 routes at transport time. Any later endpoint
cleanup requires an explicit verified queue-namespace migration.

## Private commands and formats

Keep credentials, snapshots, proofs and receipts outside the repository, with
private directory/file permissions. Never commit tokens or raw histories. The
CLI enforces outside-repository file locations and pins account, database ID
and database name. The credential file contains `{accountId,apiToken}`; the token
needs D1 management permission. The generated config contains
`{v:1,accountId,databaseId,databaseName:"emilie-travel-sync"}`.

```sh
task_private="$HOME/.local/share/emilie-travel/d1"

node website/scripts/travel-d1.mjs connect \
  --credentials "$task_private/credentials.json" \
  --config "$task_private/config.json"

node website/scripts/travel-d1.mjs status \
  --credentials "$task_private/credentials.json" \
  --config "$task_private/config.json"

node website/scripts/prepare-travel-sync.mjs \
  "$task_private/final-observation.json" "$task_private/final-seeds.json"

node website/scripts/travel-d1.mjs prepare \
  --credentials "$task_private/credentials.json" \
  --config "$task_private/config.json" \
  --snapshot "$task_private/final-seeds.json" \
  --receipt "$task_private/prepared-receipt.json"

node website/scripts/travel-d1.mjs activate \
  --credentials "$task_private/credentials.json" \
  --config "$task_private/config.json" \
  --proof "$task_private/freeze-proof.json" \
  --receipt "$task_private/activated-receipt.json"
```

`connect --create` is optional provisioning when the named database is absent;
it is not a routine cutover step. `connect` installs schemas without binding or
activation. The offline converter does not fetch source, freeze writers or
activate services. Its observation is:

```js
{
  v: 1,
  readAt: "<UTC timestamp after freeze and drain>",
  publicData: { sourceVerified: true, registry: [], trips: {} },
  snapshots: [{
    trip: "<registered-slug>",
    tables: {
      "Shared Expenses": [/* complete header and canonical rows */],
      "Quiz Results": [/* complete header and all raw rows */],
      "Lunch Votes": [/* complete header and all raw rows */],
      "Dinner Votes": [/* complete header and all raw rows */]
    }
  }]
}
```

The expense tab must exist with valid checksummed canonical state; no empty
expense seed is invented. A result tab may be `null` only when the verified
source leaves that service unconfigured. A configured-but-missing tab fails.
The converter accepts an optional third positional private aliases JSON file
with `{trip:{scope:[verifiedAliases]}}`, taken from verified actual legacy
routing. Without it the converter defaults to no aliases. Where old Trip IDs
remain, provide that file or use exported `prepareSnapshot(observation,{aliases})`.
Names and portraits do not establish aliases.

Each prepared receipt manifest has `{trip,scope,seedHash,sourceHash,aliases}`.
Construct the proof using those exact manifests and selected scope/hash pairs:

```js
{
  v: 1,
  trips: [{
    trip: "<registered-slug>",
    seeds: [/* exact selected manifests from prepared receipt */],
    freezeReceipt: {
      trip: "<registered-slug>",
      sources: { expenses: "<sourceHash>", quiz: "<sourceHash>" }
    }
  }]
}
```

Preparation is resumable after management-response loss. Exact already-active
manifest retries are read-only and preserve later D1 writes. A mixed
active/prepared selection refuses; select only the intended prepared scopes.

## Recovery and verification

Before any D1 write, an aborted cutover may return to the unchanged old source
only after deliberately unfreezing it and verifying no D1-only writes exist.
After D1 accepts writes, stale Sheets cannot become rollback authority. Pause
the affected service and fail closed; preserve a fresh D1 snapshot and reconcile
every newer write through explicit owner recovery before switching authority.
Rolling back static code, removing a binding or changing an endpoint is not a
data rollback. Keep the frozen tabs as archives, not a second live store.

Implementation checks are `test-d1-state-store.mjs`, `test-d1-expenses.mjs`,
`test-d1-results.cjs`, `test-d1-runtime.cjs`, `test-d1-migration.cjs`,
`test-d1-management.cjs`, `test-prepare-travel-sync.cjs` and
`test-app-sync-discovery.cjs` under `website/tests/`. They do not establish a
live binding, completed freeze, migrated real histories or real-device saves.
