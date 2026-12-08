# Shared trip expense ledger

The current implementation supports same-origin D1 shared expenses in the
existing `go` Worker. As of 7 December 2026, `emilie-travel-sync` is created with
schemas but empty, unbound and not live. Until a trip's `expenses` scope is
imported and activated, its configured **Shared Expenses** Apps Script service
remains the authority. No Google sign-in is required for this family-link model;
a selected traveller is self-reported, never a verified Google actor.

Follow [the D1 architecture and owner cutover runbook](travel-d1-sync.md) before
changing authority. It preserves the complete ledger, groups, payments, audit
history and migration receipts, with SHA-256 read-back and atomic stale-revision
checks. Freeze every legacy writer and drain queued old-version requests before
the final snapshot; a pre-freeze copy is not a final migration. Old tabs then
become frozen archives, with no ongoing export or dual write. Sheets continues
to own trip participants, content, rates and finance. After D1 accepts writes,
returning to stale Sheets is not a safe rollback.

Activated expenses use `/api/trips/<slug>/expenses`, selected through same-origin
discovery. They poll every five seconds while the expense view and document are
visible, preserving open drafts. This is polling, not server push. Missing or
uncertain service configuration fails closed; an activated client does not
silently fall back to an old endpoint. Existing device-import receipts and local
backups remain intact. The older authenticated private service below remains a
separate optional package; its Google identity checks have not been relaxed.

## Legacy pre-cutover family-link service

The following describes the Sheets-backed service before D1 activation, retained
for existing deployments and migration evidence. Do not activate another Sheets
writer for an already D1-owned scope.

Build with `node website/shared-expenses/build-family.cjs`. Upload the resulting
six-file `generated-family/` package to a separate service deployment, executing
as its owner with anonymous access. Its sole OAuth scope is spreadsheets.
Existing quiz, voting, feed, scheduling and rate deployments stay unchanged.
Do not deploy the legacy USER_ACCESSING manifest for this route.

Set the server-owned `EXPENSE_FAMILY_TRIPS` Script Property (or private generated
global of that name) from the current Registry and prepared trip participants.
Each registered trip maps to exactly `{sheetId,currency,currencies,people}`.
`people` contains `{id,name:[English,Chinese]}`. Currency lists include SGD and
the trip currency. Workbook IDs and roster configuration stay out of client
requests. Never choose a workbook by a browser-supplied ID. The only writable
tab is **Shared Expenses**; itinerary, bookings, finance queries and existing
results are outside this service.

First access initializes only a missing or entirely empty Shared Expenses tab
from that trusted roster, under the service lock. An existing malformed tab
fails closed. The tab is application-managed: six columns hold a checksummed,
chunked canonical ledger and migration metadata. Do not manually edit chunks.
Reads do not export arbitrary worksheet cells or the workbook ID.

Set the reviewed trip's `overview.sharedExpenses` to `{currency,endpoint}` with
the canonical deployment `/exec` URL through its current source format. The
family client saves each valid change to transactional IndexedDB before closing
the form, then syncs to the same shared ledger automatically. The local namespace
includes trip and endpoint identity, separate from legacy device entries. A
verified cached ledger opens without waiting for Google. An uncached first load
still requires a read. Storage failure never claims a successful device save.

The existing monochrome Refresh icon beside Add expense offers optional Sync now.
Automatic sync starts about three seconds after the latest device save, with a
fifteen-second maximum pending wait while the page is active. Each batch freezes
its eligible entries while independent new local entry continues. Startup,
reload, reconnect and focus resume safe sync; one sender coalesces triggers.
Transient failures use capped backoff, and closing the browser is not relied on
to complete writes. Pending work survives for the next opening. Preferences stay
per profile/trip on the device.

The compact live status distinguishes Saved on device, Syncing and Saved to
the shared service (Sheets before cutover, app storage after D1 activation).
Only an exact server acknowledgement or saved request receipt confirms remote
persistence. Local totals include valid pending projections; genuine
conflicts retain drafts for a compact comparison and explicit Keep my change /
Use Sheets version review. Unrelated additions merge automatically. Unknown
attempts cannot be changed or discarded before reconciliation, while independent
new expenses remain available. Pending counts and review status stay visible.

The client persists the last acknowledged shared base, ordered pending intents,
originating profiles and immutable attempted requests. Projected local revisions
are never confused with server revisions. Repeat never-sent expense edits can
coalesce; financial adjustments retain their order. All ledger mutations,
including rate finalization, pass through the local queue. Manual/final FX is
preserved and reusable same-network/date quotes avoid unnecessary lookups.
A lost reply retries the original ID/payload/revision until an exact receipt is
known. Every successful POST already returns the complete ledger, so there is
no redundant read after each successful write. Backend conflict and readback
checks, family-link scope and existing source responsibilities remain intact.

GET accepts only `v=1&trip=<registered-slug>` and returns
`{v:1,ok:true,state,currency,currencies}`. POST accepts bounded plain-text JSON
containing a trip, optional self-reported profile and an engine request. Normal
success returns `{v:1,ok:true,state}`. Every save holds a lock, rechecks the
fixed configuration and current snapshot, validates the operation, and reads
back the exact stored data. Same-ID retries recover lost replies without
duplicate entries. All family-link members can manage expenses and groups;
this link access is the explicitly chosen access model.

Existing device entries are not automatically merged. **Move device entries**
persists the exact snapshot and migration ID before sending an import. Import
requires an empty remote history and the configured participant IDs. A success
includes `migration:{id,hash}`, checked against the submitted UTF-8 SHA-256.
Retrying after later shared edits returns the original migration receipt and
latest state, without restoring old data. The original local backup remains.
A populated remote ledger refuses a different import. Export remains available.

Before activation, coordinate the fixed-tab writes with the release owner,
inspect existing tabs, retain a before-image and verify exact read-back. Check
the anonymous deployed response, CORS and actual published endpoint. Synthetic
checks do not establish Google activation or a real two-device save. Do not
write fabricated expenses into a real trip to claim verification.

Family checks include `test-expense-local-queue.cjs`,
`test-expense-local-ui.cjs`, `test-expense-family-service.cjs`,
`test-expense-family-package.cjs`, `test-expense-sheet-storage.cjs`,
`test-expense-shared-sync.cjs` and `test-shared-expenses-ui.cjs` under
`website/tests/`.

## Legacy authenticated private service

Without an endpoint, the trip Expenses view has device storage. The legacy Open shared
ledger link opens a separate Google-authenticated Apps Script page using the
same expense controller and calculation module. The public travel site never
receives the shared ledger or private financial records. Google sign-in and
per-trip access control apply to every read and write RPC; the selected traveller
profile is not authorization.

The implementation is under `website/shared-expenses/`. This document describes
setup and verification, not an activated deployment. No real ledger file,
sharing change, account configuration or financial write was made during coding.

## Storage and permissions

Use one private Drive JSON file per trip, containing a validated v1 ledger whose
`tripId` matches the registered trip slug. Seed it from a verified device export,
or generate an empty ledger with `createExpenseLedger().initial(tripId, people)`
using the trip's prepared participant IDs and bilingual names. Keep that JSON
outside Git. Seed or migrate before opening the service to editors; there is no
remote reset, arbitrary file, bulk-import or generic Drive writer RPC.

Set the project's private `EXPENSE_TRIPS` Script Property to a JSON object keyed
by trip slug. Each value has exactly:

| Property | Value |
| --- | --- |
| `fileId` | Exact private Drive JSON file ID for this trip. |
| `currency` | Supported ISO currency code used for the initial balance filter. |
| `organizers` | Nonempty array of lowercase Google-account email addresses. |
| `editors` | Array of lowercase Google-account email addresses. |
| `viewers` | Array of lowercase Google-account email addresses. |

An account appears in only one role per trip. Organizers manage people, grouping
and payment reversals. Editors record, edit or void expenses, add refunds and
record repayments. Viewers read balances/history and can export a backup.

Repayments now pin `fromPersonId` / `toPersonId` in addition to historical
account IDs. Group edits reconcile those people's transfers into their current
accounts, freezing legacy contacts before editing. Deploy the matching engine
in the authenticated service and client together before enabling this behavior
there: older strict validators do not accept the added fields. Local-only
previews use the updated engine directly; no Google activation is implied.

The matching service also accepts editor/organizer `partial_void` requests with
`id`, `originalId`, `amount` and `date`. It retains a linked negative adjustment
marked `adjustment: 'void'` and applies the same cumulative caps as refunds.
Viewers cannot cancel amounts. Include this updated engine and mutation whitelist
in the coordinated client/service release; no service deployment is implied.
All write types are independently checked by the service regardless of visible
controls. Revocation is checked again after acquiring the save lock.

Share the private file directly with the listed Google accounts using the
corresponding Drive read/edit permission. Keep General access Restricted; the
service rejects public, link-wide or domain-wide file access. Because the web
app executes as the accessing user, each user also needs appropriate direct
Drive permission and must authorize the scopes. The manifest requests Drive
and user-email access; the code only opens the configured file and cannot create
files, change sharing, select a browser-supplied file, or write a trip workbook.

Both the active and effective Google identities must be present and equal. If
Google does not expose an identity in a particular deployment/account context,
access fails closed. Never weaken that check to use a selected traveller name,
email supplied by the client, anonymous access or an execute-as-owner fallback.

## Build and activation

1. Run `node website/shared-expenses/build.cjs`. It creates `generated/Code.gs`,
   `Ledger.gs`, `Rates.gs`, `ExpenseRates.gs`, `SheetStorage.gs`, `Expenses.html` and `appsscript.json`; the shared Apps Script
   ES2020 syntax gate validates the server files. Generated files are derived
   build artifacts, not independently editable sources.
2. Create a separate Apps Script project and upload that generated package.
   Do not add this service to existing quiz, food, feed or itinerary projects.
3. Configure the private file and `EXPENSE_TRIPS`, then deploy a web app as
   **User accessing the web app**, available to Google-account users. The
   manifest declares `executeAs: USER_ACCESSING`, `access: ANYONE` (Google login,
   not `ANYONE_ANONYMOUS`). Per-trip ACLs further limit the permitted accounts.
4. Exercise a synthetic ledger with organizer, editor, viewer and denied users.
   Verify two independent browser sessions receive the same saved change;
   verify stale writes fail without losing the open draft and a same-ID retry
   acknowledges a previously saved request without duplicating the expense.
5. Verify a real authorized save/read-back and the intended host's Open shared
   ledger link, then prepare the reviewed trip setting with the actual `/exec`
   endpoint. Follow the current active compact-source contract; do not edit
   frozen Website Data or put ACLs/file IDs into public trip exports.
6. Publish the compatible travel client to the existing Cloudflare Worker under
   the standing batched-publication rules in AGENTS.md, after required release
   checks. Shared-service deployment, account authorization, actual Google saves,
   browser checks and website publication must be reported separately from
   Node/package checks.

## Save and recovery behavior

Each mutation includes its unique request ID and expected ledger revision.
The service validates it against the current file while holding a script lock,
forces the audit actor to the authenticated Google account, and writes the next
complete JSON snapshot. A successful response requires exact file read-back.
The same request ID with the same payload returns the existing state; reuse
with a different payload is rejected. Requests to a stale revision are rejected.

The lock coordinates all writes made through this service. Manual Drive edits
cannot participate in the lock: stop editing through the app before maintaining
the raw file, retain a private backup, validate the resulting ledger and reopen
the service afterward. A pre-write reread detects intervening changes but is not
a transactional guarantee against uncoordinated external file writers.

`save_unknown` means the write may have reached Drive but its acknowledgement
or read-back failed. Keep the request ID and draft unchanged and retry, or reload
the shared ledger to inspect the outcome before making another entry. Do not
blindly create a new request ID. A failed save never claims settlement or that
a bank transfer occurred.

The financial ledger remains separate from the existing Bookings finance query,
hotel booking costs, itinerary source, result tables and public export. No
money-transfer initiation is implemented. Foreign expenses may explicitly save a
rate and fee snapshot for SGD settlement; later rate refreshes never alter it.

## Verification

Run `node website/tests/test-shared-expenses-service.cjs` after building
the shared client styles. Tests use synthetic identities and a mock private
Drive file to check Google identity and ACL rejection, role scope, fixed-file
selection, private sharing, wrong-trip/corrupt state, optimistic conflicts,
idempotency, actor attribution, locking, ambiguous saves and exact read-back.
They also execute the generated server engine without Node or native
`structuredClone`. These tests do not prove actual Google deployment or a
two-browser authenticated save.

## Personal trip expense defaults

The separate Settings button stores defaults for the selected profile and trip
on this device. The three Expenses, Balances and People buttons remain. Settings
do not change the shared ledger, its revision or financial audit, and are not
account-synchronized. With unavailable browser storage, session-only defaults are
labelled and retained while the app controller is used.

Users can choose whether to enter amounts in SGD or a supported trip currency,
a usual payer, equal splitting per person or family, the preferred Mastercard or
Visa network, and a processing fee from0% to100% with at most two decimal places.
The starting fee remains3.25%. SGD entries are direct SGD totals; foreign entries
use the selected rate and fee. The balance display currency is independent.

For money-changer cash, select a fixed rate and enter SGD per one FCY unit
(for example1JPY=0.008SGD);0% fee is allowed. Fixed positive rates accept up to
eight decimal places and are stored by currency. They become manual expense
snapshots and never refresh automatically. An individual expense can override
any default. Settings changes affect new expenses only; reopening an old expense
retains its original rate and fee. Existing finalized/manual entries, balances
and recorded repayments are never rewritten by a preferences save or reset.

Stored preferences are validated separately from ledger data. Malformed values
fall back to safe defaults, unknown/removed payers fall back to the active profile
or roster, and conflicting changes in another tab are detected before save.
Language refresh retains unsaved settings input. Reset restores the original
expense defaults for only this profile and trip.

## Daily Mastercard / Visa rates

The shared page requests `getExpenseRates(trip, currency, date, provider)` with
`provider` equal to `mastercard` or `visa`. It returns only that network's fresh
FCY-to-SGD quote for the exact requested currency, direction and source date.
Rates use integer precision (one unit is 0.00000001 SGD per FCY unit). The quote
retains its source URL and UTC retrieval timestamp. Organizer-imported direct
quotes expire after36hours for new entries; immutable pinned archive quotes
remain usable for their historical date, with future captures rejected. Missing/stale/wrong-provider quotes never substitute
the other network. The three-argument RPC and legacy card-average snapshots stay
compatible for older clients; new entries do not average networks. Final saved
rates and legacy unmarked snapshots never adopt later defaults. New ECB estimates
may carry `pendingCard: mastercard|visa`. Editor/organizer `resolve_rate` requests
contain one fresh official `quote` and atomically replace matching active originals
(currency, expense date and selected network) and their active linked adjustments.
The fee, foreign amounts, person allocations and recorded repayments stay intact;
all changed FX records are retained in the audit before-image. Viewers cannot
resolve estimates. A derived pending list only requests distinct due keys actually
needed by estimated expenses; it never fetches all currencies/days or future dates.

**Automated provider retrieval is not activated or established.** The supplied
[Mastercard calculator](https://www.mastercard.com/us/en/personal/get-support/currency-exchange-rate-converter.html)
and [Visa Singapore calculator](https://www.visa.com.sg/support/consumer/travel-support/exchange-rate-calculator.html)
returned HTTP 403 to structured requests during this work. No browser or access
restriction bypass was attempted. Further research on 6 December identified
Mastercard's [Standard Currency Conversion Calculator](https://www.postman.com/mastercard/mastercard-developers/collection/vm9iy9y/mastercard-standard-currency-conversion-calculator-api)
and [Visa's official getting-started documentation](https://developer.visa.com/capabilities/foreign_exchange/docs-getting-started).
Visa's page was fetched successfully and explicitly includes independent
developers, daily/historical data and production access subject to project review.
This supersedes a blanket claim that Visa FX API access is unavailable. Mastercard's
official specification returned 401; indexed product documentation supports a
daily-rate API, but production entitlement and historical coverage are unverified.
Neither provider has configured production credentials or a verified live quote
in this app. Authenticated provider adapters remain a possible future route. Leslie has no
API accounts and confirmed that both consumer calculators work in their browser.
The immediate no-account route is user-browser capture of successful calculator
responses with bank fee 0, explicit date/direction confirmation, then importing
only the seven-field rate JSON. The browser helper never initiates requests or
copies headers, cookies, tokens or general network logs. Server requests to the
published Mastercard consumer route and Visa's exact source-host calculator
endpoint returned 403 (Visa presented a challenge); no protection was bypassed.
Cache each network separately by currency/date; never average new entries.
Apply the app processing fee once. Keep manual official-quote import available
when a provider is missing. The current service has no speculative scraper,
unauthenticated provider fetcher or UrlFetch scope.

For verified imports, an organizer calls `importExpenseRates(trip, quotes)` with
one or two quotes, at most one per provider, for the same currency/date. Each quote has exactly `provider`
(`mastercard` or `visa`), `from`, `to` (`SGD`), `date` (`YYYY-MM-DD`), positive
integer `rate1e8`, `sourceUrl` and `quotedAt` (UTC ISO timestamp including
milliseconds). Use canonical official source references without credentials,
query strings or fragments. Quotes must represent the network conversion rate
before the per-expense processing fee; the default 3.25% fee is applied separately
by the expense calculation. The import path records `method: organizer-import`
and the authenticated actor. The shared organizer page can import the capture
through its role-gated adapter; editor/device imports still retain quote snapshots
per expense. Source provenance is supplied and verified by that
organizer, not independently fetched or authenticated by this code.

Imported network quotes are merged by provider and stored in fixed per-trip Script Properties and checked by
lock and exact read-back. They cannot overwrite another trip's table or write
ledger data. An optional private time-trigger target,
`refreshExpenseRateCache_`, can validate a daily staging property named
`EXPENSE_RATE_IMPORT_V1` containing `{v:1, trip, quotes:[...]}`. Set
`EXPENSE_RATE_MAINTAINER` to the exact lowercase Google email running the trigger;
it must also be an organizer of that trip. The batch supports up to twenty
quotes and validates every group before writing. The trigger helper does not install a
trigger or obtain fresh source data itself. **It cannot maintain automatic daily
network quotes without a separately verified provider feed populating staging.**

Until approved provider access or a trusted daily import feed is available, the
app must keep an unavailable selected card-network rate unavailable. It can instead prefill the distinct
ECB reference described below, or accept an explicitly entered per-expense rate. Local device pages cannot call the authenticated
Google RPC; adding a shared endpoint does not publish private ledgers or rates
through an anonymous API.

Run `node website/tests/test-expense-rates.cjs` and
`node website/tests/test-expense-rates-service.cjs` for quote provenance,
same-date/direction network selection, legacy averages, precision, stale/missing
rejection, trip isolation,
organizer imports and scheduled-staging validation. These use synthetic quotes;
they do not establish live provider access or daily maintenance.

## Automatic ECB reference fallback

The client can fetch an explicitly labelled ECB reference from
`https://api.frankfurter.dev/v2/rates?base=JPY&quotes=SGD&providers=ECB&date=YYYY-MM-DD`
(and equivalently CNY or MYR). The `providers=ECB` filter avoids blended providers.
This is an indicative reference, not a Mastercard/Visa rate or a promise of the
card issuer's charge. A valid quote from the selected card network takes
precedence; the other network is never silently substituted.
Both the rate and 3.25% processing fee remain editable; the saved snapshot records
the actual reference date/source and preserves the original foreign amount.

Live HTTP calls for all three currencies returned 200 with the expected pair and
4 December 2026 source date for a 5 December request; a browser Origin request
returned `Access-Control-Allow-Origin: *`. Values are fetched, never hardcoded.
The client uses an eight-second timeout and six-hour in-memory cache, refreshing
on day rollover. It rejects malformed, future or over-seven-day-old observations.
Weekend/holiday and future-expense lookups retain the actual available source date.
Failed lookups leave manual entry available without relabelling an old rate as fresh.
Only currency/date are sent to this public API, with no ledger or participant data.
No API credential, Apps Script deployment or owner-staged card import is needed
for this reference fallback. Real rendered-browser operation remains unverified.

## Public rate-source research, 6 December 2026

This is evaluated research, not an installed provider or a deployed Rates sheet.
The initial direct consumer-route Apps Script test returned Mastercard403,
Visa403 and ECB200. Normal requests for both calculator pages also encounter
security responses. The current Mastercard public route differs from the old
settlement endpoint, but a normal request to the corrected route also returned403.
These observations establish rejected automated requests, not the networks'
complete access policy or a guarantee that a browser collector will work.

### How other implementations collect rates

- [cary17/daily-exchange-rates](https://github.com/cary17/daily-exchange-rates)
  publishes dated normalized JSON, provenance metadata and archived responses.
  Its [Mastercard run](https://github.com/cary17/daily-exchange-rates/actions/runs/47575742044)
  on5Dec and [Visa run](https://github.com/cary17/daily-exchange-rates/actions/runs/47585777640)
  on6Dec succeeded. Actual dated output was separately inspected; a green job
  alone is not rate validation. Its collectors include browser/advanced edge
  handling; do not copy protection-bypass mechanisms.
- [ForexRadar's Mastercard collector](https://github.com/avishj/ForexRadar/blob/main/backend/mastercard-client-batch-v2.js)
  automates the calculator in Playwright and observes network responses.
  Recent code and datasets exist, but its6Dec contract/data workflows failed;
  no claim is made about which provider caused those failures.
- [exchange-rate-tracer](https://github.com/chouex/exchange-rate-tracer/blob/main/currency.py)
  uses consumer JSON interfaces and archives selected currencies. Its billing
  currency is MOP, so those rates cannot substitute for actual SGD quotes.
- [best_rates](https://github.com/anxkhn/best_rates) describes browser fingerprint
  impersonation; its archive uses INR billing and its last push was5July2026.
  This is evidence of a method other developers use, not an approved collector
  to run or a source for SGD rates.
- Old wrappers such as
  [MasterCardCurrencyRate](https://github.com/wpgger/MasterCardCurrencyRate)
  demonstrate the old settlement interface. Their existence does not show it
  still accepts ordinary server requests today.

### Verified third-party archive coverage

Both pinned4Dec files were retrieved successfully from data commit
`e31b516ec8961465e2d1e2567687f56ad171b98f`:
[Mastercard](https://raw.githubusercontent.com/cary17/daily-exchange-rates/e31b516ec8961465e2d1e2567687f56ad171b98f/history/2026/12/mastercard/2026-12-04.json)
and [Visa](https://raw.githubusercontent.com/cary17/daily-exchange-rates/e31b516ec8961465e2d1e2567687f56ad171b98f/history/2026/12/visa/2026-12-04.json).
Each reports `curDate: 2026-12-04`; exact `baseCur: SGD` / `transCur` rows contain
SGD per one foreign unit, before the per-expense processing fee:

| Foreign unit | Mastercard | Visa |
| --- | ---: | ---: |
| JPY | 0.0080919 | 0.0080906432 |
| CNY | 0.1946365 | 0.1945998746 |
| MYR | 0.3114231 | 0.3114897616 |

[Mastercard provenance](https://raw.githubusercontent.com/cary17/daily-exchange-rates/data/metadata/history/2026/12/mastercard/2026-12-04.json)
reports retrieval4Dec22:32UTC and matching requested/response dates. Independent
inspection of the selected JPY/SGD record in
[raw shard05](https://raw.githubusercontent.com/cary17/daily-exchange-rates/data/raw/history/2026/12/mastercard/2026-12-04.parts/shard-05.json)
found archived HTTP200, zero-fee request, response `fxDate: 2026-12-04`,
`conversionRate: 0.0080919` and JPY1000→SGD8.0919000.
[Visa provenance](https://raw.githubusercontent.com/cary17/daily-exchange-rates/data/metadata/history/2026/12/visa/2026-12-04.json)
reports4Dec00:40UTC, SGD billing, the exact three transaction currencies and fee0.
Visa raw per-pair parity and live official calculator parity remain unverified.
Never obtain the requested direction by taking the reciprocal of another pair.

These are third-party archives of claimed network-origin rates, not direct
quotes independently obtained by this app. The project README licenses collector
code under AGPL but explicitly excludes original network data from that code
license; original source conditions remain. Do not imply unconditional data
redistribution rights. Extract only rate/provenance fields; full archived HTTP
metadata may contain unnecessary header/cookie material.

### Official API distinctions

[Mastercard Standard Currency Conversion Calculator](https://www.postman.com/mastercard/mastercard-developers/collection/vm9iy9y/mastercard-standard-currency-conversion-calculator-api)
is an authenticated API distinct from Cross-Border Services dealable FX. Personal
production eligibility, cost and historical calculator parity remain unverified.

[Visa getting-started](https://developer.visa.com/capabilities/foreign_exchange/docs-getting-started)
permits independent developers to use the standard API subject to production
review. However, the [reference catalog](https://developer.visa.com/capabilities/foreign_exchange/reference)
marks standard FX.100 v1/v2 public and Enhanced FX.101 restricted. Historical
`asOfDate`/365-day access belongs to Enhanced; do not promise it from a standard
personal account. Public v1/v2 schemas do not expose that historical parameter.
[Production onboarding](https://developer.visa.com/pages/going-live) and
[authentication](https://developer.visa.com/pages/working-with-visa-apis/two-way-ssl)
require setup; no specific production price or Enhanced personal entitlement was
verified. Sandbox responses do not establish real historical rates.

### Recommended next experiment

Evaluate an attributed archive adapter for the proposed shared Google Rates
sheet: fetch only needed dates, validate exact network/pair/date/zero-fee metadata,
retain pinned archive revision/digest and original decimal precision, and cache
confirmed rows. Match a sample from each network to Leslie's working official
calculator before accepting the archive as a financial source. Mark the source
as a third-party archive; do not pass an archive URL off as direct official
retrieval. Missing rows retain separately labelled ECB estimates. Manual overrides
stay fixed. No archive-backed automatic expense resolution has been activated.


## Standalone Rates-sheet backfill

[The package](../website/rate-sheet/README.md) prepares an isolated Rates workbook
and demand-driven daily backfill. Leslie's6Dec Google execution successfully
retrieved all six archived observations, saved six rates and returned the new
workbook URL and schedule. Code readback matches exactly; Drive metadata and
permissions independently verify the workbook is owned by Leslie and unshared.
Local cell-read/export operations are unavailable, so independent cell inspection
and a separate trigger listing are not claimed. The first scheduled execution
has not yet been observed. All28 mocked checks and actual pinned response/parser
checks pass. Mastercard's three4Dec values match Leslie's official calculator
samples; Visa comparison remains pending. No app-to-sheet adapter or automatic
ledger resolution from this source is activated by the standalone setup. The
existing official-import contract is unchanged.

Leslie subsequently selected24-hour refresh. The uploaded helper migrates the
original six-hour trigger at its next scheduled run; migration execution has not
yet been observed. Visa JPY’s displayed six-decimal rate and reverse quote match
the archive; other Visa samples remain pending.


## Public archive-rate connection, 6 December 2026

Leslie authorized public rate access and app integration/publication. The isolated
rate project's version3 now exposes a read-only `PublicRates.gs` endpoint. Requests
must supply exactly v=1, from, date and provider; only one validated archive row
from the fixed Rates tab can be returned. No workbook identifiers, Requests,
editable notes, trip roster or ledger is returned. Unknown/duplicate parameters,
duplicate keys, estimates/manual rows and invalid provenance return no rate.
The workbook itself remains private; a Drive sharing attempt was rejected without
changing permissions. Existing backfill trigger scopes remain unchanged.

The anonymous endpoint and app `fetchSheet` adapter were verified against all six
4December rows with HTTP200, JSON and Access-Control-Allow-Origin:*. It retains
original capture time and pinned archive URL, and rounds to the ledger's existing
1e8 scale. The Rates sheet retains the full original decimal. New expenses and
pending-estimate refresh first try an existing supplied loader, then this public
source, then the labelled ECB fallback. The selected network is never averaged.
Manual overrides and final snapshots stay fixed; resolution preserves recorded
repayments and audits changed estimated snapshots. The UI labels archive rates.

Code is ready on the rate feature branch. Website publication remains the release
owner's action; a live endpoint does not establish that the published app uses it.
Shared authenticated expense saving remains separate and undeployed.
