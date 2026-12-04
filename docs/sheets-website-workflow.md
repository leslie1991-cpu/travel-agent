# Google Sheets → Emilie Travel

Sheets owns trip content. The website renders that content using the reviewed
shared application. Editing a supported date, stop, description, seat, cost,
image reference or timing does not require a trip-specific code change.
New UI capabilities still require a generic renderer/schema change and tests.

```mermaid
flowchart LR
  A[Edit existing Google Sheets] --> B[Read Registry and trip tabs]
  B --> C[Two matching fresh reads]
  C --> D[Schema, privacy and preservation]
  D --> E[Rebuild private local preview]
  E --> F[Work Chat release checks and authorized publication]
  D -->|Blocked| G[Retain previous preview and source baseline]
```

For trip content, this is a one-way read/build workflow. The website does not edit
travel Sheets records, generate
missing itineraries, select pending alternatives or keep another authoritative
travel database. The private source snapshots are validation/audit caches, not
an independently editable source. The existing finance query remains the sole
actual-expenditure source. Neither the sync command nor its watch mode publishes,
merges, pushes code, writes Sheets, reads Gmail or resumes restricted review.

## One refresh command

Use Node 24 from the repository root. On the first run, supply a reviewed
**full-source** baseline, including records excluded from public export:

```sh
node website/scripts/sync-sheets.cjs \
  --baseline /private/trusted/full-source.json \
  --include-public-flight-details
```

The flag includes only the previously authorized public flight details; all
other privacy exclusions remain enforced. Omit it for a dataset without that
public permission. A public `trips.json` is not a full-source baseline and
cannot protect private documents it already omitted. No initial-baseline bypass
is available in this command.

Direct mode uses a local `GOOGLE_SHEETS_ACCESS_TOKEN` with read-only Sheets
access. Keep it in the process environment, never command arguments, source,
GitHub, browser code or chat messages. It must read the existing Registry,
Past Trips and each configured trip source. JP3 and CN4 use reviewed compact
entity routing plus Registry profiles. Finance remains JP3 Finance export!B2 and
CN4 Website Data!M17, whose original query binding is still unverified. A ChatGPT connector's access
does not automatically provide credentials to a Node process.

Alternatively, `--google-adc` obtains a current token from the official Google
CLI's already configured Application Default Credentials on each cycle. This
requires a one-time local Google CLI/account/OAuth configuration with Sheets
read access; the script does not install software, start login or alter sharing.
The CLI is optional, and no third-party integration is required. A one-off
environment token expires; ADC is the renewable local option. No credential is
stored by this application.

Connected-chat operators can instead supply the existing two independent
connector exports, with evaluated formula values:

```sh
node website/scripts/sync-sheets.cjs /private/read1.json /private/read2.json \
  --baseline /private/trusted/full-source.json \
  --include-public-flight-details
```

Each file contains `registry`, `pastTrips`, every registered slug’s source (JP3’s typed entity packet; legacy trips’ rows) and a
real `retrievedAt` UTC timestamp. See website/README.md for ranges. Both reads
must agree, be independent and be less than 15 minutes old. Do not reuse cached
Registry rows or stamp old values with a new timestamp to satisfy freshness.

## Watch for Sheet edits

Once renewable Google access and the baseline are configured:

```sh
node website/scripts/sync-sheets.cjs --google-adc --watch \
  --baseline /private/trusted/full-source.json \
  --include-public-flight-details
```

The default interval is 60 seconds (`--interval 30` or longer is supported).
Ctrl-C stops the watcher. Keep the computer/process running; this is not an
installed background service or a cloud scheduler. File snapshots cannot be
watched or replayed as fresh reads. No watcher is started by a PR or publication.

A cycle compares Sheet and application/artwork digests with the last successful
build. Unchanged content skips rebuilding and does not advance the verified
build timestamp. Changed content gets two matching fresh reads and the existing
release validators. `--force` requests a fresh two-read build even if unchanged.
There is no automatic destructive-change approval: a removal, lost document,
invalid field or privacy failure blocks the candidate. For a prepared candidate,
`status.json` records the frozen input pair under `lastAttempt.reviewReads` in
private `blocked-reads/`. Stop the watcher, review the exact preservation report
and obtain the required explicit approval. Retry the frozen pair with the
existing digest-bound `--approval` file within the 15-minute freshness window.
Approval mode requires snapshot files; it cannot attach an old approval to new
live reads. If the inputs expire, obtain fresh reads and review/bind a new
approval. Schema and privacy failures cannot be waived by preservation approval.
Never reset the baseline to bypass a loss check.

After success, the full-source audit becomes the baseline for the next cycle,
protecting newly added items as well as original ones. The candidate preview and
success state are swapped only after validation. Failed builds retain the
previous preview and successful source baseline. A per-state lock prevents
concurrent syncs from overwriting that state. After a hard process crash, inspect
the recorded PID before removing a stale `sync.lock`; never run two writers
against one state directory.

## Preview and status

Defaults stay under the ignored `website/.private/sheets-sync/` directory:

| Location | Purpose |
| --- | --- |
| `dist/` | Public-filtered local preview of the existing site |
| `status.json` | Last attempt, last successful build, source/code digests and full-source audit pointer |
| `history/` | Existing private preservation reports and full-source snapshots |
| `last-error.txt` | Private exact diagnostic, which may contain source values |

Successful connector-read temporary files are cleaned after each attempt. A
blocked prepared candidate retains its exact read pair in private `blocked-reads/`
for review; audit history remains private. Use `--state-dir /private/path/sheets-sync` to choose a
separate cache. A custom `--output` must be a direct child of that private state
directory and cannot replace its history.

Serve the generated site on loopback, on a different port from any existing
preview:

```sh
python3 -m http.server 8081 --bind 127.0.0.1 \
  --directory website/.private/sheets-sync/dist
```

Open http://127.0.0.1:8081/ after the first successful sync. Reload the page after
a successful rebuild; this job does not inject a browser hot-reload client.
The console reports only build state and aggregate scheduled-day/pending-option
counts. Raw source and private diagnostics are never printed by the sync job.

## Which Sheet field to edit

Use the trip’s active source routing. JP3 and CN4 development now read labelled
sections in their 14 compact domain tabs; hidden Website Data is retained only
for deployed legacy service dependencies. Do not maintain it as another editable
content source. The equivalent legacy paths below describe the reconstruction
contract, not an instruction to edit those old cells:

| Content | Prepared source |
| --- | --- |
| Scheduled dates, day numbers, ordered stops, base text | Days and Plan sections (legacy rows A:K and S:X) |
| Detailed activity time/duration | Plan / Event Times and Card Timing sections, under their prepared bindings |
| Journey starts, meals and hotel arrival | Journeys, Journey Legs and Journey Meals sections |
| Seats, cabins, bookings | Flights, Passengers and Bookings sections |
| Hotel details and booking/planning costs | Stays sections |
| Actual expenditure | Existing finance query; preserve its formulas |
| Image path, bilingual alt text and attribution | Media sections and the applicable entity image-key reference |
| Automatic refresh and optional service URLs | Trip / Services; configure only verified deployments |

The renderer merges base rows with the dated route overlay; overlays can supply
curated display titles, descriptions and guides. Update the existing effective
field rather than adding a conflicting duplicate. A clock-only edit in the base
Time column or O:R schedule that conflicts with a fully timed activity's
`timing` is rejected instead of silently displaying the other value. Broad labels
such as Afternoon and check-in availability remain compatible with a more precise
planning allocation. Date changes require the associated dated configuration to
move with the source day; the importer rejects orphan configuration dates.
Normal Chat should prepare these coherent source edits and verify the readback.

## Scheduled days versus pending options

A real day comes from dated itinerary rows in the trip's Website Data tab, with
ordered stops, both languages and the relevant prepared route/timing data.
`route.<date>.pendingAlternatives` and `planning.items` are **pending decisions**,
not additional scheduled days. The renderer displays them as such. Adding a
Kinmen proposal therefore does not create a Kinmen day or replace other visits.
Normal Chat must prepare the approved date, party/branch, activities, transport,
meals and endpoint in Sheets, retain displaced activities as required, and verify
the write. The next successful sync renders the prepared result without a
Kinmen-specific code change.

## Live publication

The live site still serves a checked static snapshot. A Sheet edit or local sync
does not update production. Work Chat must obtain fresh Registry/Schema and trip
reads, use the trusted full-source preservation baseline, complete approved
browser/release checks and publish only after authorization to the existing
project `appgprj_6b0bcbe570c08191a5a73132f58478d5`. The local sync's verified read
timestamp does not waive release freshness or prove live parity. Keep rollback
and the previous good production version available.

That static-snapshot limitation describes the published checkpoint, not the
desired steady-state workflow. After the compatible client is published and its
configured read-only feed passes actual hosted refresh, privacy, preservation
and last-good recovery checks, ordinary supported Sheet content edits should
reach the app through that feed without a code release. UI, source-schema and
reader changes retain their release requirements. Keep activation claims tied to
the actual hosted build; backend installation alone does not establish this path.
For code releases, use the short entry prompt and private resume checkpoint in
[the handover contract](release-handover-contract.md#small-resumable-publisher-runs)
to reuse completed evidence and avoid restarting a paused publisher run.

The strict executable schema is the reviewed repository schema. This job does
not interpret arbitrary instructions in Sheet cells or dynamically execute a
new shared Schema definition. Shared Schema access/documentation and browser QA
remain separate release requirements. External Travel Agent plugin
synchronization remains pending until independently verified.

## Validation

`test-sheets-sync.cjs` runs inside the Node 24 suite. Synthetic end-to-end cases
verify Sheet-only bilingual edits in generated JSON/HTML, pending-versus-scheduled
semantics, source-only filtering, authorized flight fields, protection of newly
added pending items and private vouchers, unknown-field rejection, failed-update
retention, fresh/matching reads, lock cleanup and unchanged-build timestamps.
No CI job receives real trip data or Google credentials. Live watching requires
actual authorized Google access and is not established by synthetic tests.

## Narrow quiz-results exception

The separately authorised [quiz-results sync](quiz-results-sync.md) may write only
quiz progress and computed scores to Quiz Results in the existing trip workbooks.
It does not change this itinerary/booking/finance read-build workflow. It has its
own strict endpoint, fixed-tab, server-scoring and activation checks; no existing
source data becomes browser-writable.

## Narrow dinner-votes exception

The separate [dinner voting service](dinner-voting.md) is another narrow results
exception: it may write only Dinner Votes in the existing registered workbook.
Restaurant options and participant names remain sourced from Website Data.
Votes do not select a booked meal or edit source itineraries. Keep its deployment,
endpoint and activation checks separate from quiz results and owner scheduling.

## Owner scheduling requests

The separate [owner scheduling editor](schedule-editor.md) may also save pending date/time requests to Schedule Requests in the same registered workbook. Names and information stay read-only. It does not write Website Data or bypass constraint review. After a feasible request is applied and verified in the actual source, the existing read/build flow renders it. The queue alone does not move a stop, activate watching or publish.

## Optional runtime data feed

[The validated read-only feed](trip-data-feed.md) and browser refresh are now
implemented behind `overview.dataFeed.endpoint`. Both compact-trip Google feeds return validated responses. Their Sheet-owned
endpoints are configured/read back, and local Japan/China previews include them.
The initially empty Services reader was upgraded at the same existing URL before
the new rows were inserted; existing baselines/state remain intact. Actual
browser/host checks and live-site activation remain pending. Activation requires trusted private baseline
transfer, Google deployment, strict fresh-source checks and real host/browser
verification. Without it the static publication and local watcher behavior above
remains unchanged. It never grants the browser arbitrary Sheet writes.
