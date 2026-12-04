# Automatic trip-data feed

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Implemented behind optional `overview.dataFeed: {endpoint}`. The compact entity
feed was deployed and both trips returned validated `ok:true` responses on
4 December 2026. Both Trip / Services endpoints were configured and read back after the
sheet-services-v1 deployment check. Browser/host verification and production
activation remain pending. This updates data on the existing Emilie Travel site;
it does not publish code or create another website/database.

## Boundaries and recovery

The original standalone `website/trip-feed` service reads evaluated Website Data
from registered workbooks. The separately deployed `website/table-feed` entity
service reads the active compact trip sections and shared Registry instead.
Both validate the Registry mapping and take two matching independent reads. It uses the same importer, strict source schema, public
projection, privacy check and full-source preservation comparator as the release
tools. There are no spreadsheet write methods in the feed service.

Only a validated public trip projection leaves the service. Private records stay
in the existing Sheets and the restricted derived state/evidence file. The
public-flight-details setting is an explicit private service property; source
metadata, receipts, hotel vouchers and insurance documents remain filtered.
Hotel costs retain currency-specific minor units; finance still comes from the
existing evaluated query. Unknown fields fail before filtering.

The durable last-good state is a private Drive file containing a full-source
baseline and public projection. This is derived evidence/cache, not an editable
travel database. It does not use a 100 KB CacheService entry. Bootstrap requires
an already trusted full-source release baseline, transferred privately and
verified by the operator. Setup refuses to overwrite an existing baseline.
Do not seed it from today's candidate merely to bypass preservation failures.

Requests may reuse a state checked within 60 seconds. After that, invalid source,
ambiguous identities, unexplained destructive changes, mismatching paired reads
or private state sharing prevent advancement. No cached data is relabelled as a
fresh read. The public error contains only a bounded safe code; run the existing
release diagnostics privately to investigate exact validation paths.

The browser starts from its embedded verified build, fetches the feed, and
refreshes about once per minute while visible and on focus/reconnection. It
checks the protocol, trip, contract, timestamps and semantic SHA-256 content
digest. Requests cannot overlap; failures back off. The existing reload action
requests a data refresh when configured and otherwise reloads the page.

Updates preserve the current date, language, theme, scroll and matching open
disclosures. An open dialog or active input postpones application until safe.
The page retains its last good data on errors; reloading starts again with the
embedded verified build. No new persistent browser trip cache is introduced.
The About view reports blocked/unavailable refreshes without replacing the plan.
Quiz and prepared dinner results also refresh while visible.

Protocol `v:1`, runtime contract `1`, distinguishes semantic `revision`,
`checkedAt` and `changedAt`. `changedAt` is when this service first verified the
new content, not a measured Google Sheet edit timestamp. New schema/rendering or
asset capabilities still require a reviewed code publication and rebuilt service
bundle. This service does not execute instructions or download code from Sheets.

## Build with existing pinned dependencies

From the repository root, using Node 24:

```sh
npm --prefix website/itinerary-editor ci --ignore-scripts --no-fund --no-audit
node website/trip-feed/build.cjs
node website/tests/test-trip-feed.cjs
```

The bundle reuses the editor's pinned `core-js-pure` dependency and shared
Apps Script compiler. Generated files contain code and an asset-path manifest,
never trip records or credentials. `generated/` is ignored. Keep the generated
MIT license notice with distributed code. The manifest requests Sheets
**read-only** scope and Drive scope for the restricted derived state. Review
these scopes during the real owner deployment; browser clients receive neither.

## One-time activation by the Google owner / Work Chat

1. Restore Registry and Website Schema access. Verify real trip mappings and a
   trusted full-source baseline, including its provenance and private transfer.
2. Build the exact reviewed commit. Create a separate standalone Apps Script
   project; do not overwrite quiz, dinner or editor deployments. Enable advanced
   Google Sheets API v4. Copy `generated/Code.gs`, `Validators.gs` and
   `appsscript.json`; retain `URL-LICENSE.txt`.
3. Set private Script Properties:
   - `FEED_TRIPS`: JSON mapping of approved trip slugs to existing workbook IDs.
   - `FEED_STATE_FOLDER`: existing restricted Drive evidence/cache folder ID.
   - `FEED_PUBLIC_FLIGHT_DETAILS`: `true` only for the already authorized public
     names, seats, references and e-ticket fields.
   The service manages `FEED_FILES`; do not hand-reset it after a failed update.
4. In the Apps Script editor, use a temporary owner-only wrapper to run
   `setupTripFeed(trip, trustedBaselineFileId)` for each approved trip. These IDs
   stay private. First rehearse on an isolated synthetic workbook. Verify the
   state file and folder are restricted; setup never grants sharing permissions.
5. Deploy the reviewed code as the owner, anonymously readable if the Google
   account permits it. Record the stable `/exec` URL, code SHA and script version.
   Test GET, unchanged revision, a valid source change, privacy exclusions and
   invalid-source retention. Verify actual Sites-origin CORS/CSP/redirects and
   cold-start/size/quota behavior on real phones and desktop. No `no-cors` success.
6. Only after transport/privacy verification, merge the real endpoint into the
   current `overview.dataFeed` object at the overview row in Website Data. Reread
   and validate each write, preserving every other field. Append its contract to
   the shared Website Schema; report exact documentation cells. Never insert a
   placeholder endpoint or publicize the private baseline/state file.
7. Run normal fresh-source release, preservation, privacy, Node 24/CI and browser
   gates. Work Chat publishes the existing Sites project only with current
   authorization. Verify that a subsequent valid data-only edit appears without
   another publication, then record the feature as activated.

Rollback removes only the endpoint from the source and publishes the verified
static fallback when necessary. Preserve the full-source baseline and result
history. Turning off shared data must not erase Sheets or restore an old whole
workbook over newer changes.

## Compact-trip Services setup

For JP3/CN4, endpoints belong to the Services section inside the Trip tab.
Existing source layout digests and baselines remain unchanged. Newly configuring
an optional service must not require rewriting the migration manifest. The reader
accepts these exact new row identities (Context overview and Order 1):

| Row ID | Service |
| --- | --- |
| service-data-feed | dataFeed |
| service-dinner-voting | dinnerVoting |
| service-lunch-voting | lunchVoting |
| service-schedule-editor | scheduleEditor |

Each row supplies one verified stable Apps Script /exec endpoint. Only these
optional services may be added this way; unknown services, duplicate kinds,
unsafe URLs, conflicting ownership and missing previously bound rows fail.
All original strict content/schema/privacy and full-source preservation checks
remain in force. Removing an activated endpoint requires scoped preservation
review; resetting the baseline is never a rollback method.

First build the entity package, then prepare the single-file upgrade:

```sh
node website/table-feed/build-entities.cjs
node website/table-feed/package-entities.cjs --output website/.private/deployment/compact-feed
```

Replace only the existing feed's Code.gs and deploy a new version at the same
URL. Keep the private properties, manifest/scopes and existing state; do not run
initialization again. The combined file retains registration functions. The
package checks actual combined Apps Script syntax before replacing its output
and leaves owner Setup.gs, diagnostics and baseline files untouched.

Before writing Services, probe the installed version with
`?v=1&trip=<slug>&capabilities=1`. It must return
`capabilities.sheetServices = "sheet-services-v1"`. An older deployment rejects
this query without changing source/state. This bounded probe exposes no source
values and performs no baseline reset. Configure only a separately verified
endpoint after fresh target inspection, insert above End section without
overwriting a following section, and verify the write/read-back. Keep activation
and actual browser/Sites checks distinct from a Node HTTP/CORS-header test.

The 4 December development check reconstructed current content from the 14
compact domains and shared Registry, using the reviewed pinned structural
manifest. Its public digest matched a separate live feed response for both
trips. A virtual service insertion changed only overview.dataFeed.endpoint.
This was a current-content/schema/privacy comparison, not a fresh paired release
capture or a source write. The owner then deployed the one-file upgrade; both capability probes passed.
After fresh target inspection, the dataFeed rows and moved End section markers
were written/read back at JP3 Trip!A67:E68 and CN4 Trip!A55:E56. The actual feed
returned each configured endpoint and every other public field remained identical.
Both responses pass the actual client decoder; unchanged-revision responses
retain the expected protocol. Updated local previews include this source setting.
Quiz/food/editor projects still have separate activation and source-cutover
requirements; no production publication or browser verification is implied.
