# Authenticated shared expense ledger

The trip Expenses view has device storage by default. Its optional Open shared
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
   `Ledger.gs`, `Rates.gs`, `ExpenseRates.gs`, `Expenses.html` and `appsscript.json`; the shared Apps Script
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

## Daily Mastercard / Visa rates

The shared page requests `getExpenseRates(trip, currency, date, provider)` with
`provider` equal to `mastercard` or `visa`. It returns only that network's fresh
FCY-to-SGD quote for the exact requested currency, direction and source date.
Rates use integer precision (one unit is 0.00000001 SGD per FCY unit). The quote
retains its official source URL and UTC retrieval timestamp and expires after
36 hours for new entries. Missing/stale/wrong-provider quotes never substitute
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
