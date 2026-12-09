# Shared routing for new trips

The Registry owns workbook mappings in Trips and reviewed source connections in
Service routes. Trip content, questions, restaurant options and media references
stay in each trip workbook. This is shared connection metadata in the existing
Registry, not another itinerary source. Image files remain GitHub assets.

## Draft creation before service enrollment

The existing authenticated editor can provision a blank trip with `createTrip`;
the complete [new-trip lifecycle](shared-trip-data-architecture.md#blank-new-trip-lifecycle)
owns that contract. It creates a reserved draft in Trips and an authoring workbook,
not a Service routes row, source pin, feed baseline or result tab. Drafts are
excluded from public menus and feed/quiz/food discovery while their identities
remain reserved. Verify this compatibility in every installed public Registry
reader before appending the first draft; rebuilding local code is not proof.

After content preparation, enroll the trip through the reviewed source and
service workflow below. The normal shared triggers can then discover it without
per-trip code or another Google project. Draft creation must never auto-mark a
route Reviewed, reset existing histories, enable scheduling or publish Sites.

## Service routes

| Column | Meaning |
| --- | --- |
| Trip slug | Exact stable Trips slug; workbook ID is joined from Trips |
| Source format | `normalized-entity-tables-v1` |
| Manifest sheet | Normally Source layout |
| Table prefix | Empty for the compact template |
| Manifest digest | Independently reviewed structural pin |
| Finance sheet, Finance cell | Original evaluated finance binding, both present or both empty |
| Quiz, Dinner, Lunch | Explicit Enabled or Disabled for each logical result service |
| Review state | Prepared, Reviewed or Paused |

Only Reviewed rows can be used. Prepared preserves an unactivated candidate;
Paused stops that source without restoring legacy content. Duplicate/unknown
slugs, incomplete finance references, unknown columns and malformed pins fail.
Changing a service flag never changes its result-table ownership or moves votes.
State is an operator review outcome, never derived from a matching current Sheet.
Protect these operational rows from casual trip-content editing. The authorized
operator verifies independent source/baseline evidence before changing a pin or
marking a row Reviewed. This does not replace the feed's private full-source
baseline or the release preservation/approval checks.

## Website importer

`EMILIE_SOURCE_MODE=registry` makes `loadSheets` read canonical Trips and Service
routes, derive the menu/archive views and load every active registered trip through
its reviewed entity route. Reserved drafts do not enter this discovery. It does
not read Trip Registry, Past Trips or Website Data
as itinerary fallback. A missing/unreviewed route blocks the refresh, retaining
the existing last-good output. Routing is read again after all trips load; source
snapshots retain and hash the exact Registry metadata. Snapshot validation checks
the canonical list projection and the selected manifest pins.

Static routing remains the default until the coordinated Google/source cutover.
An explicit Registry-mode build needs no per-trip entry in
sheet-source-routing.json. Legacy snapshots retain their existing digest behavior.

On 4 December, Service routes!A1:K3 was created in the existing shared Registry
and reread exactly. Japan/China pins and finance bindings matched complete,
paginated live Source layout reads. Both rows are Prepared; no consumer has been
switched to this table. Trips!A1:P20 still matches the pre-write read. Shared
Website Schema!A83:C85 was appended and reread. No trip content, results or
finance cells were changed. China's existing finance input remains the literal
Website Data!M17; a fresh formula read reconfirmed that dependency. Its original
query/export binding still needs resolution before that legacy tab can retire.

## Result services

Generated entity quiz and food packages include ResultRegistration.gs.
Quiz retains its own project; one combined Food Votes project serves lunch and
dinner through separate meal scopes, fixed result tabs and existing aliases/history. Set up the shared Registry once with the generated
owner wrapper. It calls `connectRegistryResults_` with the Registry ID and
separately verified legacy aliases, then `installResultRegistration`.

The owner helper preserves existing trip/property mappings for rollback, rejects
workbook/alias conflicts, checks paired Registry reads and current source catalogs,
and restores exact prior root/alias properties on failure. It writes no content
or result cells. With RESULT_REGISTRY_ID active, Registry routes are authoritative;
a missing, paused or disabled route cannot fall back to TABLE_TRIPS or legacy
Website Data. Unrelated existing mappings cannot silently disappear at cutover.

The optional owner trigger scans every 15 minutes. It validates prepared active
catalogs and creates only that service's missing fixed result tab/header. Existing
headers/history are verified and never reset. Repeated installs/scans are
idempotent. The trigger has no public HTTP route and does not create personal
scores/votes, publish a trip or grant scheduling access. New questions/options
are still validated on result reads and immediately before saves.

Generate the one-time owner setup with:

```sh
node website/table-feed/package-setup.cjs --registry quiz <registry-id> <verified-aliases.json> <private-output>
```

Use `food` with an aliases object containing separate `lunch` and `dinner` maps
for the combined project. Its `connectSharedFoodRegistry` verifies both scopes
atomically and installs one trigger. Generated manifests include script.scriptapp;
initial owner authorization remains necessary. Legacy single-meal wrappers remain
supported; preserve their profiles, URLs and unrelated properties.
Subsequent trips need Registry rows and reviewed workbook preparation, not new
code or pasted per-trip IDs. The separate feed registration still needs its
reviewed private baseline, as described in entity-table-source.md.

## Activation and proof

New entity-service packages contain a read-only deployment identity probe. Before
changing Registry switches or endpoint fields, request `?deployment=1` on each
stable public feed/quiz/food `/exec` URL and compare the exact reply to that
package's `upgrade.json` deployment descriptor. The descriptor binds the service
profile to the packaged code bytes. It contains no trip IDs, source values,
participants, credentials or private state. The probe accesses no Google storage
and changes no settings, sources, results or histories. An old handler, wrong
profile, mismatched artifact, login page or failed request is a failed preflight.

Use `node website/scripts/service-deployment.cjs --package <private-bundle>
--endpoints <private-endpoints.json>`, where the JSON object supplies only the
stable `feed`, `quiz` and `food` URLs actually deployed. Missing endpoints are
reported explicitly; never invent them. The command first verifies the immutable
package inventory and stamps, then performs bounded GETs. It does not probe the
authenticated editor, write data, activate a service or certify a release. A
matching stamp confirms installed package identity only; normal catalog,
acknowledged save/read-back, authentication, CORS/CSP and browser checks remain
required. Old immutable bundles still verify but have no probe capability.

Prepare one coherent Google upgrade bundle instead of copying individual packages
from different checkpoints. Keep the explicit configuration in a private JSON
file with `registryId` and `aliases` containing separate `quiz`, `dinner` and
`lunch` maps. Include only independently verified aliases; an empty map does not
certify that an existing deployment has no history.

```sh
node website/table-feed/package-cutover.cjs --config /private/registry-config.json --output /private/new-cutover
node website/table-feed/package-cutover.cjs --verify /private/new-cutover
```

The builder freshly generates four packages (feed, quiz, combined food and
authenticated editor), their manifests,
licenses, upgrade receipts and guarded result Setup.gs files. It records the
checkout SHA and dirty state, hashes every deployment file and refuses to replace
an existing bundle. Verification catches stale receipts, changed files and a
setup copied into the wrong service package. It performs no Google operations.
A dirty-checkout package is preparation only; regenerate from the clean tested
candidate for owner transfer. This package is not a certified release packet.

The fourth package is the separate authenticated owner editor, with its two
HTML files and USER_ACCESSING manifest. Never paste it into a public feed/result
project. Its structural controls stay disabled until verified constraints and
the downstream journal-reader cutover pass. See the optional compact structural
coordinator in [scheduling transactions](scheduling-transactions.md#optional-compact-structural-coordinator).
That path retains the independently reviewed root pin; everyday supported
scheduling does not require editing another Registry row or uploading new code.
Both live trips still lack Schedule fields, so this is not an activation claim.

At the coordinated owner step, preserve existing deployment URLs, private
properties, original result identities/history and feed state. Upgrade the
existing feed and quiz projects together; independently identify any existing
food projects before using their packages. A missing verified food endpoint is
still a blocker, not permission to invent a connection. Use one combined Food
Votes project for lunch and dinner; retain a separately deployed legacy meal
service only where compatibility requires its existing URL/history. Review the routing rows and private baseline
evidence, then run each result project's matching `connectShared…Registry`
wrapper once and deploy new versions of the existing web apps. Do not rerun
initialization, clear results or enable scheduling through this bundle.
Check actual capabilities, catalog parity and acknowledged save/read-back before
switching the website. Keep legacy tabs until the last dependent reader and
finance reference has switched.

### One owner connection, then direct service updates

An authorized local Google-owner connection can replace repeated manual code
copies. It is separate from the working Sheets connector. Use the official
Google CLI once:

```sh
npx --yes @google/clasp login
npx --yes @google/clasp show-authorized-user
```

The owner completes sign-in directly; never paste credentials or tokens into
chat, the repository or a release packet. Keep credential storage outside Git.
If the status is `Not logged in.`, report that exact deployment-access blocker;
do not describe it as a Sheets failure or repeatedly request code uploads.

After authorization, use `clasp --json list-scripts` and
`clasp --json list-deployments <scriptId>` read-only to discover projects. Match
the deployment ID in each latest Sheet-owned stable `/exec` URL to the actual
deployment inventory. A project title is only a search hint, never identity
evidence. Duplicate or missing matches require investigation before any push.
Preserve the existing feed and quiz script/deployment IDs. Discover any food or
editor project before creating one; an absent endpoint does not prove an absent
project. Future trips continue to come from the Registry, not more code IDs.

Before an authorized update, privately retain current source, manifest,
deployment IDs and immutable version numbers for rollback. Stage only that
service's verified deployment files in an isolated private directory; never
push a repository root, source capture, credential file or evidence packet.
Review the staged file inventory before the code push. Updating project content
is distinct from creating a version and updating the existing deployment; a
successful push alone does not change the published `/exec` version. Preserve
properties, result tabs, feed state and histories throughout. Never initialize
an existing service again or delete its old deployment to upgrade it.

CLI login does not establish permission to execute setup functions remotely.
Verify the existing project's API-executable/OAuth support before using
`clasp run`. If that path is unavailable, the owner runs each prepared
`connectShared…Registry` wrapper once in the matching Apps Script project and
authorizes its scopes. Do not add an anonymous setup endpoint or misrepresent
a failed remote run as a completed setup. Registration triggers and the editor's
two authenticated identities retain their separate checks.

Complete the independent source/baseline review and prepare the intended
Reviewed Service routes before owner setup. Keep website endpoint/source
switches inactive until the new deployment probes and fresh source catalogs
match the exact package and the required acknowledged saves/read-back and
browser checks pass. This process does not authorize Sites publication or
enable unfinished scheduling.

Code tests cover discovery, strict pins, metadata races, aliases, rollback,
prepared/paused/disabled states, fixed result headers and a second fictional trip
with no per-trip code. These are not real Google saves or browser evidence.
The Google owner connection is verified; direct Apps Script updates can proceed
after the documented backup/package checks. Browser QA remains blocked by the
existing session policy. Keep installed-code, activation and browser claims separate.

Before switching: validate fresh sources, preserve baselines/approvals and result
history, upgrade the existing projects, review the operational rows, run the owner
wrappers and verify actual source responses and acknowledged results. Then verify
the existing host, browser behavior and rollback. Do not delete old tabs until
every dependent service and the original finance binding have switched. A new trip
can be prepared while activation is pending, but must not be called fully live.

## D1 Registry authority operations

The pending D1 expansion replaces Registry routing and participant authority;
it does not move itinerary or booking authorship out of Sheets. Existing result
services are already separate D1 ledgers. Do not reset them, reopen their legacy
writers or import old results while activating this expansion. Registry and
Participants Sheets are retained as archives, not deleted.

The private Worker owner surface has separate credentials. The existing
authenticated new-trip workflow uses `REGISTRY_OWNER_TOKEN` for
`/api/internal/registry/owner/new-trip-context` and `new-trip-draft`.
Reviewed source migrations use a distinct `REGISTRY_ROUTE_TOKEN` for
`POST /api/internal/registry/owner/reviewed-route`. Reviewed date-bound updates
use `REGISTRY_BOUNDS_TOKEN` for `POST /api/internal/registry/owner/trip-bounds`.
All three write credentials must differ from each other and the source-read
credential; each write credential permits only its own operation family.
Browser origins, query credentials and anonymous owner requests are rejected.

`REGISTRY_OWNER_MIGRATIONS=active` permits only the reviewed-route and trip-bounds
endpoints while the broad `REGISTRY_D1` consumer switch remains off. The existing
`REGISTRY_OWNER_ADMINISTRATOR` must identify the reviewed source owner; the two
migration credentials remain server-only. This narrow flag does not enable
new-trip context/draft operations, Registry source reads, public discovery or
other app consumers. Those retain their existing `REGISTRY_D1` gates. Both owner
migration endpoints independently require an already active D1 Registry head and
verified archive; they never prepare or activate an authority themselves. With the broad
switch off, an inactive/missing migration flag fails closed. Unavailable authority
or missing/shared credentials also fail closed. Existing global activation
continues to permit the same owner paths.
Code readiness does not establish configured secrets, flag activation or a
published endpoint; the release owner verifies and records those separately.

A reviewed-route request binds the exact expected revision, configured owner,
trip/workbook, unchanged route fields, reviewed before/after manifest pins,
retained scheduling history and immutable private source-evidence references.
Only the manifest pin may change. The service verifies the complete retained
Registry evidence and journal pin chain; the authenticated Google owner workflow
remains responsible for validating the private source captures, paired fresh
reads and content approval. Evidence digests are bound attestations, not a second
itinerary ledger or server-side replay of the private capture.

Exact retries return the original immutable receipt together with the **current**
route. A later reviewed pin is never rolled back. A lost response or a partial
Drive state/marker write must resume the same staged operation, preserving newer
source and authority. Normal fresh reads after the D1 commit must revalidate the
reviewed content under the genuine new Registry revision before completing the
private state and marker. No cross-resource atomic transaction is implied.

These local implementations do not establish installed Google code, configured
credentials, migration activation or live acceptance. The release owner records
those separately in [current status](current-status.md).

The owner service's `tripBounds(request)` implements that narrow bounds route.
It reuses the same server-only authentication and native Registry CAS, accepting
only an exact reviewed date-bound intent through `appendTripBounds`. The intent
binds the original trip, source/projection digests, private review and optional
verified UTC bounds; names, membership, routes and original archives stay intact.
Exact retries acknowledge the original operation and report the latest trip,
preserving later journal entries. The code does not configure its credential,
update Sheet dates, activate consumers or establish source parity. Browser
origins are denied. Actual publication and a coordinated calendar/source transition
remain required before this capability can change a trip's live dates. The
initial-only Google source executor remains unchanged: protected feed acceptance,
reviewed D1 route/bounds operations and exact read-backs are separate owner steps;
a successful source batch must not be replayed to complete them.
