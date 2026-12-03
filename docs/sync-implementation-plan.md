# Low-friction integration implementation plan

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


**Proposed work, not implemented or activated.** Follow
[the approved rules](low-friction-operations.md) and
[the observed baseline](sync-integration-audit.md). This plan does not authorize
application work, source writes or deployment. Keep current PR #10 independent.

## Target flow

Sheets remains the only trip database. Existing narrow quiz and dinner tabs
remain results stores in those workbooks; a history tab is an audit trail, not a
second itinerary database. GitHub owns schemas, shared rendering and rules.

```mermaid
flowchart LR
  S[Existing trip Sheets] --> V[Strict import and public projection]
  V --> F[Read-only validated feed]
  F --> W[Existing Emilie Travel site]
  W --> Q[Existing quiz service]
  W --> D[Existing dinner service]
  Q --> R[Quiz Results]
  D --> B[Dinner Votes]
  W --> E[Google-authenticated editor]
  E --> C[Shared constraints and write coordinator]
  C --> S
  C --> H[History and Undo in existing workbook]
  T[Sheet scheduling sidebar] --> C
```

The diagram describes the target. In current code the editor ends at a request
queue, and no runtime public trip feed is deployed.

## Work packages and dependencies

| Order / ID | Deliverable | Depends on | Completion evidence |
| --- | --- | --- | --- |
| 0 / REL | Reusable release packet and baseline transfer rehearsal | None | Publisher can read evidence, reproduce dependency setup and enumerate all blockers together |
| 1 / QUIZ | Exact quiz-save acknowledgement and retry recovery | Existing quiz protocol | New regression fails before fix, passes after; actual deployed save/read-back and browser check |
| 2 / PREF | Activate dinner preferences; durable multiple-toggle outbox | Source ballots, service deployment | Four-person preference tests; real device acknowledgement; no itinerary mutation |
| 3 / FEED | Filtered automatic trip-data refresh | Registry/Schema access, host capability check | Source-only change appears without a Sites publication; invalid source leaves last good view |
| 4 / IDS | Stable stop IDs and prepared constraint model | Normal Chat source preparation | All movable stops and route references resolve uniquely across languages/dates |
| 5 / AUTH | Leslie/Emily authenticated editing boundary | Google deployment/access verification | Both authorized accounts work; all other accounts and spoofed profile IDs fail |
| 6 / TIME | Same-day linked scheduling and group skip/restore | FEED, IDS, AUTH, write coordination | Constraint-checked immediate save/read-back, history and safe Undo |
| 7 / MOVE | Cross-day stop moves within real windows | TIME, both-day route/availability constraints | One active visit, both days valid, original location and history preserved |
| 8 / OPS | Recovery, monitoring and shared-instance verification | All enabled packages | Offline/conflict/failure matrix passes; rollback rehearsal and evidence packet complete |

Deploy independently useful packages in that order after authorization. Do not
wait for cross-day scheduling to repair misleading quiz status. Do not label a
package complete because only its code or mocked tests exist.

## QUIZ — acknowledgement first

Keep server-computed scores and existing opaque participant/theme IDs. Extend
the POST response with a versioned, strict acknowledgement containing the exact
trip, player, quiz fingerprint, attempt ID, revision and canonical request hash
that were persisted and reread. Use a compatible protocol transition or a clear
upgrade-required state; never silently reinterpret a v1 catalog as a write ACK.

Client requirements:

1. Retain the exact outbox payload until its matching acknowledgement arrives.
2. If a newer payload replaces it during a request, acknowledge the old revision
   without deleting the newer one.
3. Retry the same idempotency ID after a timeout that may have followed a commit.
4. A GET refresh can update rankings but cannot acknowledge a pending write.
5. Show pending/offline/conflict/source-changed truthfully; preserve local answers.
6. Separate another phone's aggregate progress from resumable local answers.

Normal Chat prepares the six desired themes in Sheets: local customs,
architecture, culture/history, geography, food and attractions; each has ten
questions and four options. Preserve existing banks/progress. Establish theme
IDs/fingerprints and an explicit migration policy before retiring Mixed bag or
reorganizing History & culture. Do not merely rename a bank whose questions do
not match its new theme.

## PREF — dinner votes stay preferences

Reuse the current separate service and its stronger matching-ACK protocol.
Prepare CN4 choices in Sheets before enabling voting. Keep cuisine a label,
one restaurant per compact expandable row, and voter portraits tied to IDs.

Replace button-wide pending locks with a per-choice durable desired-state
outbox. Fold rapid toggles into the latest desired set; preserve unsent changes
across reload. On same-person two-phone conflicts, reread and replay only choices
with explicit local intent against the new revision. Do not replace a whole
ballot and erase unrelated remote preferences. Bound retries and explain an
unresolved conflict without losing the pending choice. Poll while visible and
refresh on focus with backoff. Voting never changes the meal time or selects a
final restaurant.

Quiz and dinner participant selection remains self-identification. It cannot
prove who cast a vote or prevent impersonation. Treat these as low-stakes group
preferences/results; privileged itinerary writes require AUTH.

## FEED — automatic data updates on the existing site

First verify that the existing Sites runtime allows the required fetch origin,
redirects, payload sizes and Google cross-origin response. A successful command
line GET is insufficient. Prefer a Google-only read-only endpoint, separate from
results writers and the authenticated editor. Do not expose Sheets credentials
or raw M-cell JSON to the browser.

Use the existing importer, strict schemas and public allowlist projection on the
server. Evaluate the existing finance query without changing it; never substitute
formula text or reconstruct expenditure. Include only the currently authorized
public flight fields and hotel aggregate costs; retain all source-only metadata
privately. The feed must not carry receipts, payment data, email URLs, hotel
vouchers or insurance documents forbidden by the export contract.

Proposed response contract: protocol version, trip key, schema/runtime contract
version, content revision, checked-at timestamp, source-change timestamp when
known, and validated public trip data. Derive content revision from semantic
content, excluding each read's verification timestamp. Do not present
checked-at as a measured Sheet edit time. Support unchanged responses.

At boot use the verified embedded dataset, then fetch; refresh on focus and about
every 60 seconds while visible, with jitter, backoff and no overlapping requests.
Retain selected trip/day/language/theme and open UI state where identities still
exist. Never hot-replace an in-progress edit. Quiz fingerprints and vote choice
catalogs must refresh coherently with trip data. Cache only approved public data,
handle blocked browser storage gracefully, and display age/failure status without
claiming invalid data is current.

Validate a consistent fresh source candidate, compare it with the trusted
full-source last-good baseline and publish only after privacy/preservation checks.
Do not use a public projection as the baseline for omitted private records.
Ordinary valid edits may advance automatically under their approved policy;
unknown fields, unexplained losses or unsupported runtime contracts retain the
last good dataset and produce one consolidated diagnostic report.

Before choosing Apps Script for this feed, benchmark shared validation bundle,
execution limits, response size, cold starts and quota at four-person polling
load. Use per-trip revision checks and bounded caching; never put a whole trip
into one 100 KB CacheService key. Durable last-good public artifacts and private
audit baselines may use the existing restricted Google storage, subject to an
explicit access check. They are derived caches/evidence, never a new trip source.
No public Drive sharing of raw source is required.

Script/API writes must invalidate explicitly; a human-edit trigger is only an
optimization. Polling/reconciliation also catches formula and API-origin changes.
If platform limits prevent this design, report the measured blocker before
introducing another host or data store.

## IDS and AUTH — prepare safe editable records

Normal Chat prepares missing real constraints; Codex implements validation.
Assign stable opaque stop IDs once, preserving order and all immutable bilingual
content, photos, guides and documents. Link journeys by IDs, not row offsets,
translated labels or fuzzy names. Reordering/moving a stop must not change its ID.

Constraints need typed fixed/flexible status, verified city date window,
availability intervals with date/timezone, visit duration, travel buffers and
provenance/freshness. Keep unknown constraints explicit. Do not auto-generate
opening hours or transport certainty from a prototype.

Extend the separate Google-hosted editor using authenticated accessing-user
identity and a private allowlist for Leslie and Emily, checked on **every RPC**.
Verify personal Google-account deployment support and actual email availability
for both accounts. Each needs legitimate workbook access for accessing-user
writes. Keep public results endpoints unable to invoke itinerary operations.
Do not widen the current owner-executed service and trust a client email/profile.

Recommended first interface: pencil opens the Google-hosted editor, returning to
the same day in the existing app. Reuse the remembered Google session after
first consent. Verify mobile multiple-account behavior, pop-up handling and
session expiry. Embedded cross-origin sign-in must not be assumed to work.
If native inline editing is later required, prove the authenticated bridge
separately; never pass bearer tokens in URLs or trust unrestricted postMessage.

## TIME and MOVE — exact operations, not arbitrary JSON writes

Allow only typed operations: set time, linked schedule shift, group skip,
restore, move existing stop, and compensating Undo. Names, descriptions, booking
data, finance, guides and media are immutable in this editor. Dinner remains on
its own day; meals, fixed flights/booked trains and essential transfers cannot
be skipped or moved as sightseeing.

Each request includes an idempotency ID, exact stop IDs, expected affected-field
revisions and bounded operation arguments. Server reads fresh source, resolves
identities, computes the patch and validates the full affected day(s). A linked
dinner shift may allow a later attraction and longer hotel rest only when
duration, journeys, real opening windows, meals and hotel return still fit.

Skip is reversible group state with retained content and dotted rendering, not
a row deletion. Move preserves one active visit, original-day reference and all
content. A two-day move updates ordering, source/journey references and timing
aliases coherently. Unknown transport, city windows or availability block the
operation with exact reasons, not speculative destination dates.

### Concurrency decision that must not be hidden

A ScriptLock coordinates service requests, **not direct human grid edits**.
An atomic Sheets batch avoids partial application within that batch, but does
not provide a conditional compare-and-swap against an intervening human edit.
“Read, compare, lock, write” alone cannot promise zero lost edits in raw cells.

Recommended default: route canonical scheduling writes from both the app and a
Sheet sidebar/menu through the same coordinator; protect the scheduling cells
against accidental grid edits after owner review. The Sheet remains the source
and both interfaces edit it. Do not change protections during this audit.

If free-form grid editing must remain, use editable proposed timing cells with a
validated canonical commit step and visible conflicts. An onEdit trigger cannot
make arbitrary live cell edits race-free. This tradeoff must be resolved before
direct-save rollout; do not sell raw-grid simultaneous editing as solved.

Record before/after affected fields, authenticated actor, operation ID, revisions
and constraint evidence in private Sheet history. Make recovery from an
interrupted write explicit, with a prepared/committed record and read-back;
never report success from an append alone. Undo is a new validated compensating
operation and must not revert someone else's intervening changes. Do not restore
a whole-day snapshot over newer source data.

## Minimal setup and rollout after implementation authorization

1. Confirm real Registry/Schema access and source deployments; inventory existing
   services and reuse them. Record code SHA, script version and deployment ID.
2. Deploy the repaired quiz protocol; test an authorized bounded result, reread
   the exact row and test from the real site origin. Then prepare endpoint config
   in Sheets with read-back and validation. Do not fill with a redirect URL.
3. Deploy dinner separately and enable only prepared ballots after equivalent
   verification. Keep existing result rows/headers intact.
4. Deploy and validate the read-only feed, then make one authorized Sites code
   publication to enable it. Future compatible data-only changes should need no
   publication. Keep the old embedded build and a feed-disable recovery path.
5. Prepare IDs/constraints, authenticate both editors, settle concurrency, then
   enable same-day changes for a bounded test scope before cross-day moves.
6. Verify the acceptance matrix, including genuine phones/accounts and Google
   read-back. Record each package as implemented/configured/deployed/verified.

Rollback stops new writes/refresh and keeps last-good rendering; it does not
erase result/history tabs or blindly restore old Sheet data. Any source repair
uses current revisions and an explicit compensating change. Keep restricted
review paused, plugin sync pending, and existing finance untouched.
