# Automatic trip-data feed

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Implemented behind optional `overview.dataFeed: {endpoint}`. **Not deployed or
enabled in either trip.** This updates data on the existing Emilie Travel site;
it does not publish code or create another website/database.

## Boundaries and recovery

The standalone `website/trip-feed` service reads evaluated Website Data from
registered workbooks, validates the Registry mapping and takes two matching
independent reads. It uses the same importer, strict source schema, public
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
node website/scripts/test-trip-feed.cjs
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

Activation blockers observed in this workspace: shared Registry/Schema access
returns `notFound`; no feed endpoint is configured; no deployment/private
baseline transfer or real-browser transport has been verified. No Sheets or
Google permissions were changed while implementing the feature.
