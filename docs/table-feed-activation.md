# Dummy table connector activation package

This is an operator setup guide for implemented demo code, not a release-ready
publication handover. Google deployment credentials/tools are unavailable in the
current Codex session. Sheets connector reads and authorized writes work; this
is a separate service-deployment limitation. No endpoint has been invented.

## Generate the reviewed packages

From the repository root, using Node 24 and the existing installed dependencies:

```sh
node website/table-feed/build.cjs
```

Outputs, ignored by Git:

- `website/table-feed/generated/`: feed `Code.gs`, shared `TableSources.gs`,
  `Validators.gs`, `appsscript.json` and URL license.
- `generated/quiz/`: the existing quiz handler plus the table reader/validators.
- `generated/dinner/`: the separate dinner handler plus the same reader/validators.

Use three separate Apps Script projects/handlers. Never combine their `doGet`/
`doPost` functions. Enable the advanced Google Sheets API v4 as declared by each
manifest. Preserve the existing live quiz configuration/results when upgrading
that service; use an isolated demo service if that upgrade is not separately
reviewed. No existing deployment is changed merely by building the packages.

## Private properties

The feed and each table-enabled results service need:

```text
TABLE_TRIPS={"demo":{"workbook":"1pdTdGp4cdbzhH67KXUbftrlMc6hicQmrEswirOH86sU","registry":"10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M"}}
TABLE_PUBLIC_FLIGHT_DETAILS=true
```

The policy flag is an explicit operator decision permitting the existing public
flight export; this dummy contains fictional passengers. Keep real-trip policy
unchanged. The adapter refuses real trip keys under this preview contract.
Quiz additionally needs `QUIZ_TRIPS` and dinner needs `DINNER_TRIPS`, mapping
`demo` to the same existing dummy workbook. Preserve other reviewed mappings.
Only the results service's fixed Quiz Results or Dinner Votes tab is writable.
The feed uses read-only spreadsheet scope and a private derived Drive state.

## Owner-only feed initialization

1. Review the private paired source evidence at the exact candidate commit.
   The current evidence is retained locally under `website/.private/foundation/`;
   it must not enter Git, a public artifact or a public Drive file.
2. Transfer the reviewed `verified-table-source.json` baseline into an owner-only
   Drive file and select an owner-only state folder. Verify actual operator
   access rather than giving Work Chat an inaccessible Mac path.
3. From the Apps Script editor, run an owner wrapper that calls
   `setupTableFeed_('demo', '<private-baseline-file-id>', '<private-folder-id>')`.
   Use actual reviewed IDs privately. Remove the wrapper afterwards. Initialization
   refuses an existing state; never reset preservation history to make a gate pass.
4. Deploy the feed as a web app with the reviewed public-read access required by
   the existing website. The handler returns only the validated public projection,
   never the source tables or private baseline. Test its real `/exec?v=1&trip=demo`
   response. Deployment account/access/CORS/CSP/quota behavior still needs proof.
5. Deploy the separate demo quiz/dinner services with their existing access model.
   Verify v2 exact ACKs and reread the fixed result tabs before configuring clients.

## Source configuration and end-to-end proof

Add the three verified URLs as new Trip setup rows using the setting names in
[the foundation](trip-table-foundation.md); blank values remain disabled.
Read back each write and rebuild the dummy preview using the same source capture.
The frontend's read-only polling then reuses the existing one-minute/focus/online
refresh behavior. Services perform two complete reads and preservation checks
before advancing state; a rejected edit retains the browser's last valid page.
The one-minute cache does not rewrite its verification timestamp.

With approved browser access, prove:

- A reversible ordinary dummy Sheet time/name edit changes the rendered page
  without renderer edits; restore and reread the source afterwards.
- Quiz answer → exact persisted ACK → second browser reads that result.
- Two independent dinner preferences persist; withdrawing one preserves the other.
- Invalid source, network loss, stale revision and interrupted saves retain the
  last valid page/outboxes and recover without duplicated rows.
- Profile switching never transfers answers/votes or grants editor permissions.
- Phone/desktop, English/Chinese, light/dark, keyboard and text reflow work.

Read-only/results deployment does not enable scheduling or migrate JP3/CN4. The separately authenticated normalized editor is covered in [owner scheduling](schedule-editor.md#normalized-dummy-editor--3-december-2026); its activation gates remain independent.
Actual deployment, public-host validation and real-trip migration remain separate
from the passing synthetic Google-handler tests. Do not publish a dummy trip on
the existing site without an explicit scope decision and the normal release gate.

## Optional lunch preferences

The build also prepares `generated/lunch` from the same food-vote source. Keep it
in a separate project with private `MEAL_KIND=lunch`, `LUNCH_TRIPS` mapping and the
same reviewed demo TABLE_TRIPS/source policy. Run `setupLunchVotes`; it creates or
verifies only Lunch Votes. Its nine headers match Dinner Votes except Lunch date
replaces Dinner date. Never repurpose/reset the existing dinner deployment/tab.

After actual lunch write/read-back, two-browser, retry/conflict and host checks,
add the verified URL as `Lunch votes endpoint` in dummy Trip setup. Do not reuse
Dinner votes endpoint: the schema and meal-salted fingerprints reject cross-meal
configuration/responses. Test identical restaurant/date/player choices across
both meals and verify isolated counts, portraits, outboxes and withdrawals.
Missing lunch configuration leaves only lunch preferences browser-local. No
endpoint has been inserted or deployed by the implementation step. See
[detailed food poll rules](dinner-voting.md#lunch-uses-the-same-poll).

## Optional normalized entity package

`node website/table-feed/build-entities.cjs` builds a separate opt-in package
under `generated/entities`; it does not change or deploy the original dummy
package. Its private TABLE_TRIPS entry identifies the existing workbook and
Registry, `sourceFormat=normalized-entity-tables-v1`, table prefix, reviewed
manifest tab/digest and original finance cell binding. Configure only after the
complete real-table read-back, preservation and coordinated activation gates;
never substitute an unreviewed manifest digest to bypass a changed source layout.

The full content feed reads all declared entity tables, the original evaluated
finance query and the Registry, compares fresh independent reads, and rejects
both semantic itinerary loss and populated source-leaf loss. It preserves the
last good state on failure. No silent legacy-content fallback is available.

Separate generated quiz, dinner and lunch projects include EntityCatalogs.gs.
Their result catalogs read fresh bounded native display cells from only the
relevant quiz/food tables, meal anchors, Participants, structural manifest and
shared Registry. They do not read guides, trip Media, receipt records or the
finance query. They retain paired-snapshot consistency and the existing fresh
precommit question fingerprint/membership checks; there is no time-based scoring
cache. Synthetic generated-handler tests show zero advanced Sheets calls in
this scoped path and 40 quiz / 44 food native cell-range reads per new save.
These are dependency/read counts, not proof of actual Google latency or quota
capacity. Measure four-person concurrent use, native-service limits, locks,
authorized write/read-back, CORS/CSP and browser behavior before activation.
The full feed's API/quota behavior must be measured separately. Preserve the
existing isolated fixed result tabs and never combine their handlers.

## Avoid per-trip IDs in future feed setup

For compact real-trip sources, use the
[Registry-driven registration procedure](entity-table-source.md#registry-driven-trip-registration).
The generated entity package now also contains `Registration.gs`; keep it with
the feed handler, validators and TableSources. Do not add it to quiz/food projects.
Existing initialized installations recover the Registry and Restricted folder
from saved state. A one-time `installTripRegistration()` run authorizes an owner
trigger, after which prepared Registry trips are discovered every 15 minutes.
Reviewed `<slug>-baseline.json` files must still be prepared separately and
uploaded Restricted. No per-trip Apps Script constants or baseline IDs are
needed. Preserve existing initialization/history and upgrade the existing web
app deployment rather than creating another website.
