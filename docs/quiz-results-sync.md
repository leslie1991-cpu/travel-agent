# Shared quiz results

## D1 question catalog cutover

Leslie prioritized moving the question catalog to D1 on 9 December2026 and
confirmed that legacy question versions and scores need not be carried forward.
That authorization does not require a reset to repair a read failure. Preserve
current fingerprints, epoch and acknowledged writes during the reader cutover;
any intentional reset remains a separate coordinated generation change.

The bounded quiz-only cutover uses `QUIZ_CATALOG_D1=active`, independently of the
unfinished global Registry/content consumer switches. It reads the already
validated D1 managed catalog and its D1 quiz roster. It does not activate global
profile, itinerary, editor, booking or finance authority. Both quiz result GETs
and server-scored POSTs must use that same D1 catalog, including cold requests,
with no Google or asset fallback after activation. Other result services keep
their existing gates. Legacy result writers remain fenced.

`GET /api/trips/<slug>/quiz-catalog` exposes only the current public quiz bank,
quiz-scoped public participants and version/digest metadata. The existing quiz
result protocol and v2 discovery response stay unchanged for older clients.
A new client overlays both quiz fields after initial, feed and draft composition,
while preserving the raw Sheet itinerary/CAS base. Only the exact inactive404
permits legacy question reads before the client has observed D1 authority;
known-active catalog failures must fail closed. Cached question data never
silently replaces active D1 authority. Changing the catalog is an owner-reviewed
D1 update; copying stale Sheet question fields is not an update path.

Implementation, deployment and activation must be reported separately. The
current live release and actual flag/readback evidence are in current-status.md.
The historical sections below describe older Google ownership where still
inactive and the original protocols; they do not override this scoped cutover.


Quiz results can use the existing `go` Worker's D1 `quiz` scope through
`/api/trips/<slug>/quiz`. As of 8 December 2026, D1 is bound and active for Japan, China and Penang.
Leslie explicitly authorized treating all prior results as test data: all three
quiz stores now use fresh epoch2 and are empty, and legacy result bodies were
cleared with writers fenced. No historical import remains pending.
Unconfigured, unactivated quizzes remain browser-local. Source question catalogs,
answer keys and participant identities remain Sheets-owned. Published assets pin
the verified read-only live feed used by the bounded runtime catalog cache;
supported question and participant changes do not need an application deployment.
Neither result service edits itinerary,
bookings, documents, hotels or finance.

Follow [the D1 owner cutover runbook](travel-d1-sync.md): freeze every legacy
writer, drain old-version executions, take a fresh final snapshot, prepare,
verify hashes/read-back and activate selected scopes. Import every raw historical
row, including old fingerprints and verified routing aliases; do not reset epochs
or recompute past scores. Old result tabs become frozen archives, with no ongoing
export. After D1 accepts writes, stale Sheets cannot be rollback authority.

Activated quiz results poll every second while the quiz dialog and document
are visible. This is polling, not push. Durable outboxes and exact write-ACK
requirements remain; uncertain discovery or service failure cannot silently
downgrade an activated client to old Sheets.

## Legacy pre-cutover Google components and source configuration

The following Google deployment and tab contracts remain relevant to existing
unmigrated services and to preserving their complete histories during cutover.

- `website/quiz-sync/Code.gs`: standalone Google Apps Script service.
- `website/quiz-sync/appsscript.json`: V8 runtime and Sheets-only OAuth scope.
- `overview.quiz.sync: {"endpoint":"https://script.google.com/macros/s/<deployment-id>/exec"}`
  in the active Sheet source's overview configuration (compact trips: Trip /
  Services and Quiz / Settings). Legacy imports retain the Website Data overview
  cell representation. The endpoint is public configuration,
  not an OAuth token, password or secret. Strict schema rejects other fields,
  HTTP, custom hosts, query credentials and non-deployment URLs. Prepared
  participant and quiz/question IDs must be at most 80 characters; `device` is
  reserved for unshared attempts. Never insert a fake URL to enable the UI.
- Apps Script's private `QUIZ_TRIPS` Script Property maps registered trip IDs to
  their existing workbook IDs. No arbitrary workbook/range comes from the browser.

The source questions, themes, bilingual participant names and answer keys stay in
Google Sheets. Registered compact trips use the reviewed Quiz catalog and shared
Registry profiles; legacy service routing finds the overview and named quiz
configuration rows through column L and reads only those M cells. It does not read booking JSON,
finance formulas, emails or documents. Scores are calculated in the service from
the current answer key, not accepted as a client-provided score.

## Legacy results tab contract

Create one tab named `Quiz Results`, with these exact A1:K1 headers:

| A | B | C | D | E | F | G | H | I | J | K |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Trip ID | Player ID | Quiz ID | Fingerprint | Attempt ID | Revision | Answered | Complete | Score | Updated at | Payload hash |

Data begins at A2. The service creates/updates one row per trip/player/theme/source
fingerprint/attempt. It stores no names, question text, raw answer arrays, booking
data, documents or credentials. The payload hash supports idempotency; it is not
identity verification. Current progress and completion are written to that row;
a retake gets a new attempt ID, preserving earlier completed results. The server
aggregates best/latest scores across attempts from the current question version.
Old-source rows stay in the authoritative store but do not affect current standings. Protocol v2
also returns a separate bounded `history` summary for earlier fingerprints,
including retired theme IDs. It retains recorded scores; it never recalculates
them with the current answer key. The chooser shows these in a collapsed
Previous versions table, with prepared profile identity, theme (or a neutral
Previous quiz label when unavailable), date and score/progress. No raw attempts,
hashes or answer arrays are exported. Current standings/completion never consume
history. Archived themes whose fingerprints still match remain ordinary
archived catalogs, not historical results. Malformed or duplicated historical
attempts fail; aliases share the existing identity group without rewriting rows.

The updated v2 client accepts replies without `history` as an unavailable
historical capability, never as evidence of an empty history. Older strict v2
clients do not accept the additive history field: coordinate this service/client
upgrade. Published v1 replies retain their original shape.

## Authorized score resets

Never clear scores as part of a source migration or deployment without explicit
user authorization. A reset preserves Quiz Results!A1:K1, quiz questions, themes,
participants and other trip data. Read the current results, clear only authorized
result values where present and reread. An already empty tab needs no mutation.

Optional `overview.quiz.resultsEpoch` is a positive safe integer, stored as
Results epoch in the compact Quiz Settings section. Missing preserves existing
fingerprints. A reviewed increase becomes part of every derived quiz/theme
fingerprint and local state namespace. Old-source devices and stored outboxes
cannot re-upload earlier answers to the upgraded service; new attempts still
need the normal exact write ACK. Do not roll an epoch backwards or reuse one
after a later reset. Changing it requires the reviewed source/client/service
cutover, not just deleting score rows while old writers remain active. Current
browser instances can retain their old display until refreshed; code generation
does not remotely erase browser storage or activate a reset.

On 4 December Leslie authorized clearing all current scores. Fresh direct reads
of both real-trip Quiz Results tabs found headers only, so zero result rows were
deleted. The earlier staged reset-epoch plan is superseded by the reviewed
six-theme migration with no reset: both trips retain their existing epoch
absence and every subsequently recorded real result. Shared Website Schema!A81:C82 was appended and verified for
the epoch and historical-summary contracts, preserving existing documentation.

Strict payload checks, fixed headers, bounded inputs, script-level write locking,
monotonic revisions, read-back verification and idempotent retries prevent broad
writes and accidental duplicate points. A completed attempt cannot be rewritten
with different answers. The service stops at 2,000 attempt rows per trip rather
than silently deleting results; any archival change needs separate review.

## Browser behaviour

Opening the quiz or choosing Refresh reads shared progress, completion and scores.
When pending answers exist, Refresh uploads them first and uses the exact
acknowledged response's shared summaries, avoiding a redundant GET. With no
pending answers it reads normally. Concurrent refreshes for the same trip and
catalog share one request; a later Refresh still reads fresh results. Completed
local cards say Awaiting sync until acknowledged; the leaderboard remains based
on server summaries. This reduces round trips, not Google's execution latency.
Each answer queues the newest snapshot, debounced by 350ms. A durable first-party
local outbox retries on the next open/Refresh if a request fails. Protocol v2 requires an acknowledgement of the exact persisted trip/player/theme,
attempt, revision and SHA-256 payload hash before acknowledging an upload or showing
Shared results up to date. A valid catalog/aggregate response without that matching
write acknowledgement never clears the outbox. A failed GET followed by an empty queue cannot claim
success. Same-origin browser storage remains the fallback for the actual answers
and the current question; no cookie, separate account or tracking service is added.

The leaderboard uses only acknowledged server summaries when sync is configured.
All prepared participants remain visible, including people with no completed
themes. Unknown remote state is shown as unsynced/blank, not falsely labelled
unplayed before a successful read. Select a participant to see their theme status.
Guest (`device`) attempts are never uploaded. Partial progress from another phone is
visible, but its private local answer choices are not downloaded/resumed.
Result captions identify the selected player. For Guest, explain that the
score remains local and that choosing a name applies to future attempts; never
label that score as shared or silently assign it to a named participant.

The current answer-backed attempt can migrate from old local storage when sync
is enabled. An older retained best score without its corresponding answers cannot
be verified or uploaded as a claimed score; retake to establish it in shared results.
Selecting a player is self-identification, not authentication: this is a casual
family scoreboard, not a secure examination or a verified identity system.

## Legacy one-time Google-owner setup and activation

1. Create a **standalone** project at <https://script.google.com/> under an account
   that can edit both existing trip workbooks. Copy `Code.gs` and the manifest.
   Keep the project source in sync with the reviewed GitHub commit.
2. In Project settings → Script Properties, add `QUIZ_TRIPS` as a JSON object,
   for example `{"example-trip":"existing-workbook-id"}`. Use the verified live
   Registry's real trip IDs/workbooks, never the synthetic example.
3. Run `setupQuizResults` as the owner and complete Google's actual authorization.
   It verifies existing headers without resetting any results. The standalone
   service requests Sheets scope; its code limits writes to the fixed results tab.
4. After code review, deploy a web app executing as that owner, with access for
   Anyone if the Google account permits it. Record the `/exec` deployment URL and
   deployed source version. Do not put owner OAuth tokens in HTML or GitHub.
5. Before enabling the source field, test an anonymous GET and a synthetic
   write/read-back against a separately configured synthetic workbook. Also test
   from the actual Sites origin and an approved browser. Requests use ordinary
   CORS GET and `text/plain` POST, follow Google's Content Service redirect and
   omit credentials. This avoids JSON preflights; it does **not** prove that the
   deployed service, Google account policy or Sites CSP permits the requests.
   If any of those block the response, stop and report the exact error. Never use
   opaque `no-cors` responses as success, JSONP writes or disabled browser security.
   Do not put synthetic results into real participant records.
6. After transport verification, narrowly merge the real endpoint into the latest
   JP3/CN4 overview cells, preserving every existing field. Reread both writes and
   run strict source/public schema, privacy and full-source preservation checks.
   Append/verify this field and tab contract in the shared Website Schema without
   replacing existing rules. No shared workbook access means documentation remains
   pending, not silently completed.
7. Run the normal fresh release and browser gates, then have Work Chat publish the
   existing Sites project only with publication authorization. No Sheet edit,
   endpoint preparation or PR push publishes the static website automatically.

If deployment access is absent, finish the service/client/tests and prepare the
headers, but report sync as **implemented, not activated**. Do not claim live
cross-phone verification from synthetic tests or existing cached trip snapshots.
Removing `overview.quiz.sync` disables new network sync; it preserves the local
answers and the results tab. Do not clear shared rows as a rollback shortcut.

## Validation

`node website/tests/test-quiz-sync.cjs` uses synthetic Sheets and two independent
browser stores. It executes the actual Apps Script and website functions, including
server scoring, strict payload/endpoint checks, fixed-tab writes, locking/retries,
revision conflicts, retakes, cross-browser progress/completion, invalid replies,
source-change conflicts and offline replay. The Node 24 suite includes it.
These tests do not certify Google OAuth/deployment, live CORS/CSP, quotas, browser
geometry or real-phone behaviour; those remain activation/release checks.

Google references: [web apps](https://developers.google.com/apps-script/guides/web),
[Content Service and redirects](https://developers.google.com/apps-script/guides/content),
[LockService](https://developers.google.com/apps-script/reference/lock/lock-service).

## Protocol v2 rollout

Update the existing quiz Apps Script deployment before enabling this frontend.
The service retains v1 GET/POST support for the earlier published client; the
updated client requests v2 and fails closed against a v1-only deployment. Legacy
v1 local outbox payloads retry as v2 with their original attempt/revision, never
as client-claimed scores. Keep the existing results headers and rows unchanged.
A stale v2 revision returns a conflict instead of pretending that exact request
was saved. Matching duplicate attempts return a persisted acknowledgement; newer
identical completed revisions retain the original completion timestamp.

Regression tests now include valid-but-nonacknowledging replies, wrong revisions,
old service versions and acknowledgements arriving while a newer answer is queued.
Track actual Google deployment, observed acknowledgements and direct read-back
separately in [current status](current-status.md); these regression tests alone
certify none of them.


## Compact-source upgrade and retained trip IDs

The 4 December read-only deployment checks found the saved service accepts v1
with the legacy trip codes but rejects v2, and does not recognize the new
Registry slugs. The current client deliberately requires exact v2 ACKs; do not
weaken it to treat v1 catalog reads as persisted writes. The response contained
five legacy catalog entries per trip. This is not evidence that the raw result
history is empty: stale fingerprints are omitted from summaries.

Build the optional entity package, then prepare the existing quiz project's
single-file upgrade with:

```sh
node website/table-feed/build-entities.cjs
node website/table-feed/package-entities.cjs --quiz --output website/.private/deployment/quiz-sync
```

It contains the current v1/v2 handler, scoped normalized catalog, validators and
owner-only configuration helper, not the read-only feed handler. Never paste it
into the feed project. Use the existing quiz deployment/URL and preserve its
results and properties. Activate it only as part of coordinated source/client
cutover; standalone code generation is not deployment or a verified save.

`configureTableQuiz_(reviewedRoutes, verifiedAliases)` accepts prepared routing
and old-code → canonical-slug pairs from an owner wrapper. It requires each
workbook already to exist in QUIZ_TRIPS, rejects conflicting mappings, retains
unrelated settings/legacy keys and checks the current catalog/result headers.
It writes only TABLE_TRIPS, QUIZ_TRIPS and QUIZ_TRIP_ALIASES under the script
lock, restoring their exact prior values if validation fails. It never creates,
clears or rewrites results, source cells, baselines or publication state. The
wrapper must be prepared from actual Registry/endpoint evidence, with no guessed
aliases or private credentials. New arbitrary workbooks are outside this helper.

QUIZ_TRIP_ALIASES is an explicit private alias → canonical-key map. Both keys
must exist in QUIZ_TRIPS and reference the same existing workbook; cycles,
chaining, conflicting keys and unknown trips fail. All aliases use the canonical
Registry slug for normalized catalog reads. Existing result rows retain their
original Trip ID. Summary reads include the reviewed identity group, and an
update to an existing attempt retains its original stored Trip ID. ACKs still
identify the exact requested trip/player/theme/fingerprint/attempt/revision/hash.
Duplicate attempts across aliases fail; a changed mapping before commit fails.
Never infer aliases merely from a shared name, portrait or selected profile.

Real Google owner configuration, v2 GET/catalog parity, acknowledged save/read-
back, two-browser verification, host policy and coordinated publication remain
activation gates. Do not create a fake personal score to test a real deployment.

Generate the owner wrapper with `website/table-feed/package-setup.cjs` from the
current reviewed routing JSON and a separately verified alias file. Do not copy
an older Setup.gs: a stale manifest pin can otherwise survive a valid code
upgrade. The generator validates explicit compact routes and one-hop aliases;
copying the file performs no configuration. The owner helper still rechecks
Registry, workbook, catalog and existing result headers when it runs. Package
generation is not Google deployment or activation.

## Published-client compatibility before a save check

Before asking a traveller to test a real save, verify the currently published
model contains the expected `overview.quiz.sync.endpoint` and that the client
uses it; a configured backend or a current Sheet field does not configure an
already published snapshot. Then compare the quiz IDs and exact
fingerprints derived from the currently published trip model against the actual
service catalog. A correct deployment identity or a matching fresh Sheet catalog
does not prove the published client has the same questions. Check each trip; one
working trip or theme does not certify the rest. Keep the comparison read-only
and retain private timestamped evidence.

A stale published fingerprint must remain rejected rather than scored against
different current questions. Publish the compatible client/current model through
the release workflow before changing epochs or declaring sync complete. Retain
results and original source; do not rewrite Sheets to match an old webpage.


Run the reusable read-only prerequisite check on the actual served build:

```sh
node website/scripts/check-quiz-client.cjs http://127.0.0.1:8081/trips.json
node website/scripts/check-quiz-client.cjs https://leslie-emily-travel.wildalto8.chatgpt.site/trips.json
```

It checks the served configuration, reviewed client/model parity, every active
and archived quiz fingerprint, the actual v2 service reply and CORS across Google
redirects. It sends GETs only, never answers or score writes. Feed configuration
is reported separately from quiz readiness. Exit code 1 means the prerequisites
for that host fail. A passing result does not certify rendered browser behavior,
Sites CSP, a POST acknowledgement or matching Sheet persistence; retain those
separate evidence requirements. Keep reports aggregate and raw result evidence
private. Never ask the user to redo Google setup merely because an old published
client lacks the configured endpoint.

The 4 December follow-up found one real completed Japan attempt in Quiz Results;
its exact player/theme/fingerprint/progress/score/timestamp match the service
summary. No synthetic result was inserted. The browser acknowledgement was not
observed. A later China browser test reported Sync unavailable while its
completed attempt was already persisted and matched the service summary.
The later six-theme source cutover preserved all three real result rows in each
trip exactly. Six active themes and unchanged Mixed under Previous quizzes are
now configured in Sheets and the validated local preview. Both deployed service
catalogs pass the served-client preflight with all five original fingerprints
retained. Production publication and a browser save after this source cutover
remain separate checks.

The old client's 12-second request deadline was reproduced aborting a real GET.
Successful read-only responses subsequently measured 13.1 seconds for China and
20.4 seconds for Japan. An aborted request does not cancel Google's processing
or establish that a write failed. Use a sufficient bounded service budget and
verify the same budget in preflight. Retain the exact pending attempt/revision
and require its persisted ACK on retry; a matching aggregate result alone cannot
acknowledge a particular request. Do not weaken fresh source checks to improve
latency or clear queued answers to hide an unconfirmed save. The reviewed client
now waits up to 60 seconds for each GET/POST; the preflight derives that same
budget from the trusted client timer. Fake-clock regressions cover valid replies
after the former cutoff, the bounded deadline and idempotent confirmation retry
after server persistence. Existing open pages require a reload for a code update;
no Google project reinitialization is needed.


After regenerating the preview with the timeout fix, Leslie confirmed “Shared
results up to date” on China. A subsequent direct Quiz Results read and live
service read matched all three real records. This is user-observed confirmation
plus real persistence evidence for that preview; the raw network ACK was not
captured. It does not certify the older production client, a second device, full
browser QA or complete application integration.
