# Managed reading content for D1

Implementation lane: `/Users/leslielim/travel-agent-managed-content`, branch
`feat/managed-content-d1`, base `3d2956d361d7e6d34e23823a3a1e9777b299075d`.
Main release owner retains sole shared Google/D1 write and publication ownership.
This lane owns exactly `website/scripts/managed-content.cjs`,
`website/tests/test-managed-content.cjs` and this document. Its delivery is a
pure extraction/overlay utility, not a deployed D1 service. The separate backend
lane and release owner own storage/API/runtime/source ingestion and cutover.
No new service is active yet.

## Coordinated ownership inventory

| Data | Existing readers/writers | Proposed owner |
| --- | --- | --- |
| Quiz banks/questions/themes | compact Quiz tables; workbook-quizzes; public feed; Worker catalog; browser quiz | D1 managed catalog |
| Reading articles and attraction guides | Reading/Article Notes/Article Sources and Places guide tables; workbook-reading; reading-bindings; renderer | D1 managed content, preserving IDs, sources and quiz citations |
| Restaurant ballot choices | compact food tables; workbook-food-pool; public feed; Worker catalog | D1 groups/options only; Sheet meal dates/timing/context remain authoritative |
| Generated Chinese text | schema bilingual pairs and explicit Zh fields throughout trip model | D1 derivatives with stable field identity, English digest, generator/version and override provenance |
| Card quotes and requests | rate-sheet Code.gs daily backfill; PublicRates.gs; expense-rates.js fetchSheet | D1 quotes/requests, same-origin GET and daily Worker scheduled collector |
| Expense defaults | shared-expenses-ui.js localStorage by trip+profile | D1 preferences, revision-safe; local cache retained |
| Participants | shared Registry/Participants; public feed | Sheets authority, verified versioned D1 runtime projection |
| Plans/bookings/finance | existing compact readers, scheduler and finance query | Sheets, unchanged |

Existing Chinese has no reliable generated/manual classification. Import it as
preserved/unclassified content; never silently regenerate or overwrite it.
Explicit manual overrides always survive source refresh. New generated derivatives
become stale only when their referenced English field changes. Coordinates and
other numeric pairs are never language pairs. Device drafts/dialog state/current
navigation/profile choice remain local.

## Backend interface proposals (advisory; separate owner lane)

- Additive migration `0003_managed_data.sql`; no alteration to four existing
  result scopes, result resets, epochs, ledger revisions or receipts.
- Managed catalog document per registered trip, stored with version/checksum and
  prepared/active/paused ownership. It contains the validated runtime projection
  required by quiz/votes, plus managed content; runtime requests never refresh
  Google once active. Owner source intake updates verified participant/context
  projections separately and must not overwrite newer D1 content.
- `GET /api/trips/<slug>/content` returns versioned active managed catalog for
  owner frontend merge. Existing result API contracts remain unchanged.
- `GET/POST /api/trips/<slug>/preferences` uses allowlisted expense-default fields,
  registered participant IDs, expected revision and retry-safe request identity.
- `GET /api/rates` reads independently selected Mastercard/Visa dated quotes;
  collector is scheduled internally, not exposed as a public write API.
- Pure extraction/overlay tools preserve complete values, nulls, unknown metadata
  and existing quiz reading bindings; stable stop source IDs/source parts identify
  attraction cards across reordering. Article IDs remain inside day-associated
  collections; cross-day article reassignment is unsupported. Missing/ambiguous identity
  blocks affected migration rather than guessing.

### Independently scoped expense defaults

`PREFERENCES_D1=active` can activate the existing fixed-profile preference API
before public `REGISTRY_D1` consumers switch. Direct preference requests resolve
the registered trip, reviewed website route, membership and expense account graph
from one active native D1 Registry context; they never read Google or the asset
catalog. Missing, paused or changing native authority fails closed. Preference
values and receipts retain their existing validation and revision-safe save
contract. An empty preference record remains absent until an explicit save or
the existing guarded device-default migration; GET does not seed records.

This scoped switch does not activate public Registry discovery/rosters, editors,
managed content, bookings or weather, and does not change result-service routing.
Sync discovery retains its existing trip lookup and advertises preferences
separately; no global Registry authority marker is asserted. Device-only legacy
defaults have no Google writer to freeze. Owner activation still requires verified
native profile/account parity, service modes, exact-commit review and deployed
client/API acceptance. No schema, seed, reset or activation occurs from this code.

## Rate invariants and cutover

MYR/SGD collection starts 2026-12-05 and runs daily with missed-day catchup.
JPY/CNY collect trip start minus one day through trip end plus one day inclusive,
never future dates. Explicit requests and overlapping trip windows deduplicate.
Both networks are separate. Resolve one archive Git revision per batch and fetch
history+metadata from that exact commit. Verify zero-fee official source URL,
requested/effective dates and unique direction/pair; preserve raw decimal precision
alongside rounded rate1e8 for existing expense snapshots. Third-party archive
provenance remains explicit. ECB estimates never become network quotes.
Bound work and retries per run. Stop all automatic trip-specific collection and
pending retries once a trip is complete; retain its saved history and requests.
Standing global MYR daily collection is separate from completed-trip jobs.
Rate jobs require `RATE_JOBS_D1` and `RATES_D1`, plus the active internal D1
Registry and its reviewed website source routes. They do not require or activate
public `REGISTRY_D1` consumers. Each lifecycle read brackets native discovery,
trip and route reads with one active Registry revision; paused, changed or invalid
pins stop the run before provider work. The existing sixteen-trip bound and
collector limits/retry rules remain. Weather has the independently scoped gates
described below. No cron or job switch is enabled by this code.
Manual/final quotes and expense FX snapshots stay fixed. Collector never writes
expense ledgers; existing audited resolution action handles provisional estimates.

Owner captures complete Rates and Requests privately (public feed omits manual
and estimate rows), imports/readbacks exact data, activates same-origin API and
observes real scheduled execution before retiring only the old rate trigger.
Freeze old authoritative content writers before switching ownership; preserve
archives and unrelated source/trigger state. No dual authoritative writers and
no silent fallback to Google after activation.

## Scoped weather composition

`WEATHER_D1` can read the existing active weather services without enabling public
`REGISTRY_D1`, `MANAGED_CONTENT_D1` or booking consumers. Its private D1 context
requires the active native Registry, an active managed catalog, the reviewed
website source route and verified signed catalog provenance. It validates the
runtime and prepares locations before a final joint native snapshot check. A
changed, missing, paused, corrupt or unsigned authority fails closed. No quiz
configuration is required. Cold weather reads and sync capability discovery use
native D1 trip context, with no Google or ASSETS fallback and no provider fetch
on GET. Saved climate records retain their “Climate averages” label; retained
forecasts remain forecasts.

`WEATHER_JOBS_D1` requires `WEATHER_D1` independently of the public Registry and
content flags. Application composition sets a 24-hour successful forecast refresh
interval. Hourly shared scheduler checks retain the existing rate cadence and
skip weather providers until that forecast is due; weather GETs remain read-only.
Existing completed-trip checks, per-run bounds, unchanged-content handling and
exhausted-retry limits remain in force. Retained forecasts remain forecasts, not
actual observations; failures preserve the last good saved data.
This composition does not install schema, import records, change service modes,
reset results, configure a cron or enable either switch. Code readiness is
separate from owner activation and deployed API/client/provider verification;
existing active services and retained records must be preserved.

## Acceptance

Cold/warm quiz catalogue, answer save, standings and refresh work when all Google
network access fails. Current results, fingerprints and their active generation stay intact. Reading and
Chinese text roundtrip without loss, and unrelated itinerary edits still refresh.
Moved stops retain citations. Translation stale detection is field-specific and
manual overrides survive regeneration. Rate samples retain original provenance,
unavailable/future dates and ECB are labelled honestly; daily schedule must be
observed by owner. Preference conflicts/retries/profile switches/offline cache
must not overwrite another profile or newer shared values. All new features stay
inactive until owner integration, exact-commit review and actual cutover receipts.

## Follow-up scope

Leslie also explicitly identifies walking estimates as data they will never edit
by hand. Walking times/distances/step estimates should become managed derived
data, retaining route/evidence/method/source identities; itinerary changes must
invalidate affected derived estimates. Preserve manually sourced exceptions.
Weather proposal: hourly cached live forecast near trip dates, D1 historical
climate, labelled climate averages beyond forecast horizon, stale fetched-at
indicators on provider failure. Neither collector is implemented by this content
lane. Budget estimate: ordinary four-person use should fit Workers Paid included
usage, but USD5 is a minimum and account-wide traffic/CPU/D1/API usage can add
charges; no actual billing metrics have been inspected.

## Pure extraction API

`extractManagedContent(model, {trip, generatedTranslations?, manualTranslations?})`
returns `{source, bundle}` without mutating input. `model` is the existing imported
trip `{days, sections, images, schedules}`. Use the serialized JSON projection of the imported trip; importer-internal
undefined properties are not JSON data and are rejected, as are cycles,
accessors and nonfinite numbers. `source` omits the explicitly managed
fields; it is an intermediate representation, not independently renderable or
valid as a complete legacy trip. Owner must overlay before applying the existing
trip/schema/privacy/reading-reference validation. Never publish reduced source.

`overlayManagedContent(source, bundle, {trip})` restores exact stored values into
a clone after checking version, trip, manifest/value digests, locators, protected
source fingerprints and absence of conflicting already-populated fields.
These checks detect accidental corruption and conflicts, not authorization:
only the owner-controlled ingestion path may supply authoritative bundles.
The manifest is deterministic and excludes timestamps to avoid fingerprint churn.

Quiz extraction keeps bank IDs, `sync` and `resultsEpoch` in retained source.
Meal extraction moves only `groups`, preserving timing/origin/context. Reading
extracts whole guide/article objects, including unknown metadata and citations.
Stop guides use sourceId/sourcePart, with a strict legacy day-stop ID fallback;
missing/ambiguous matches block preparation. Article collections remain associated
with their prepared day and field; this utility does not move articles between
days or invent stable IDs for missing records.

Existing Chinese outside managed whole objects remains in source unless an
explicit provenance list identifies a supported generated translation. Exact
manual exclusion wins over generated opt-in. Current support is the mapped
bilingual heading fields and scalar day/stop `*Zh` fields, not every Chinese
field in the app. A future owner-controlled generation pipeline must retain
field IDs, source hashes, generator/version, provenance and override revision;
this pure extraction utility does not create translations or claim that pipeline
exists. Existing unclassified Chinese must not be guessed to be generated.

## Delivery and integration boundary

This delivery prepares content for a later coordinated authority change. It does
not install a database schema, update the renderer/compiler, seed D1, stop Google
writers, configure cron, generate forecasts/translations or deploy the app.
The owner must ingest a fresh verified complete source snapshot, compare exact
reconstructed content and all citations, merge current participants/schedule
without reverting newer managed values, and run final schema/privacy validation
before activation. Real results/epoch2 and expense snapshots must remain intact.
Source-only booking/payment fields never become public just because a managed
object preserves them internally; keep the existing export policy at the final
projection boundary.

Cost boundary: migrating existing Chinese/reading text to D1 needs no paid
translation service. No new paid weather or translation provider is configured
or authorized by this delivery. Source refresh/generation and storage are distinct.

Walking extraction preserves prepared `sections.estimatedSteps`, per-day
`walkingPlan` and per-card `estimatedSteps`, `estimatedStepsMethod`,
`walkingEstimate` and `walking`, including evidence and explicit exceptions.
Route/source order, clocks, English destination names, endpoints/actions and
point coordinates guard reuse. The current guard conservatively includes the
whole point catalogue; a changed unrelated point can therefore require preparing
a fresh bundle. This utility reports conflict; it does not calculate replacements.
Null guide fields remain in retained source exactly.

Validation on this lane: ten focused synthetic journeys; existing reading,
reading-binding, quiz and guide preservation suites; exact extraction/overlay
roundtrip of a read-only published snapshot for Japan (124 records), China
(172 records) and Penang (6 records). No private/full Sheet source snapshot,
Google-unavailable runtime, cross-device save, live content activation or
scheduled collection is certified by those checks. Public snapshot and receipts
stay outside Git in ~/.local/share/emilie-travel-sync/managed-content-20261208/.

## Owner-only current-source catalog refresh

`worker/source-catalog-refresh.mjs` is an unmounted owner operation for an active
managed catalog whose retained managed records are unchanged while its current
normalized source has moved. It does not weaken the initial booking adapter's
full-source equality check. Finance changes remain with the separate finance
refresh; every results epoch and managed/manual record must remain exact.

`createSourceCatalogRefresh(db, {authorizeOwner, validateEvidence, loadSource,
now})` exposes `execute(packet, {context})` and SELECT-only
`reconcile(packet, {context})`. Both require owner and exact-packet evidence
checks. Execution replays two trusted normalized-source captures, including each
actual normal-feed reply and its exact compiled runtime fingerprint. Source and
feed clocks remain independently recorded and must each be within fifteen
minutes; timestamps are never aligned or regenerated to make evidence fresh.
The exact runtime delta is limited to 128 reviewed JSON-pointer changes.

Preparation uses `scripts/prepare-source-catalog-refresh.cjs`. Its pure `prepare`
helper binds the current Registry archive, reviewed route, catalog, signed public
provenance, full retained inventory, translation baseline, paired captures and
review. Its CLI takes `INPUT INPUT_SHA256 PACKET RECEIPT`, with absolute private
paths outside Git, a pinned regular private input, no symlink parents and
exclusive mode-0600 outputs. Preparation is inert: it creates no approval, SQL,
HTTP endpoint, source write, schema migration or activation.

The native commit fences the complete Registry state, target catalog's retained
physical rows and absence of target booking heads/versions/chunks and global
booking guards in the same atomic batch as the new catalog and signed provenance.
Prepared or active booking authority blocks refresh. Results tables are neither
written nor locked. The prior current version, chunks and signed proof remain
byte exact; only the pinned discarded retained version/proof is pruned under the
existing two-version policy. An exact payload no-op performs no mutation batch
and preserves the original version and provenance timestamps.

An ambiguous acknowledgement requires explicit SELECT-only reconciliation of
the exact packet; reconciliation never reloads source, retries the commit or
creates a version. The caller must retain the packet and raw outcome and prevent
transport retries. A successful receipt binds its packet digest, trip, accepted
head and verified public provenance; it does not establish publication or
booking activation.

The focused synthetic suite covers Registry revisions two and three, atomic
rollback at every native statement, catalog/Registry/booking races, paired source
and feed freshness, manual/Chinese preservation, concurrent results, retained
proof cleanup, ambiguous outcomes and the unchanged initial booking adapter
after refresh. These are implementation checks, not fresh real-source review,
D1 execution, activation or production evidence. The release owner must supply
and independently review current private source and native receipts separately.
