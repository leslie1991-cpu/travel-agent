# Shared routing for new trips

The Registry owns workbook mappings in Trips and reviewed source connections in
Service routes. Trip content, questions, restaurant options and media references
stay in each trip workbook. This is shared connection metadata in the existing
Registry, not another itinerary source. Image files remain GitHub assets.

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
routes, derive the menu/archive views and load every registered trip through its
reviewed entity route. It does not read Trip Registry, Past Trips or Website Data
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
still a blocker, not permission to invent a connection. Lunch requires its own
project with `MEAL_KIND=lunch`. Review the routing rows and private baseline
evidence, then run each result project's matching `connectShared…Registry`
wrapper once and deploy new versions of the existing web apps. Do not rerun
initialization, clear results or enable scheduling through this bundle.
Check actual capabilities, catalog parity and acknowledged save/read-back before
switching the website. Keep legacy tabs until the last dependent reader and
finance reference has switched.

Code tests cover discovery, strict pins, metadata races, aliases, rollback,
prepared/paused/disabled states, fixed result headers and a second fictional trip
with no per-trip code. These are not real Google saves or browser evidence.
The current session cannot deploy Apps Script, and browser QA remains blocked by
the existing session policy. Keep activation claims separate from preparation.

Before switching: validate fresh sources, preserve baselines/approvals and result
history, upgrade the existing projects, review the operational rows, run the owner
wrappers and verify actual source responses and acknowledged results. Then verify
the existing host, browser behavior and rollback. Do not delete old tabs until
every dependent service and the original finance binding have switched. A new trip
can be prepared while activation is pending, but must not be called fully live.
