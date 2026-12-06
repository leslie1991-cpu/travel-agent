# Expense rates

The rates integration is live in [Emilie Travel](https://go.emilie-travel.workers.dev/).
Google setup is complete for the existing installation; using rates does not
require running setup again or signing in to Google.

## Use in the app

1. Open **Expenses** from the trip menu and add an expense.
2. Enter the expense date, amount and foreign currency (JPY, CNY or MYR).
3. Choose **Mastercard** or **Visa**. The app looks up that network's archived
   rate for the selected date and prefills the SGD conversion.
4. Check the processing fee, which defaults to **3.25%**, and save. You can enter
   the rate actually charged instead; a manually entered rate stays fixed.

Available archive quotes display **archived rate**. If the selected rate is
missing, the app can use a clearly labelled **Estimated ECB** fallback. ECB is
an indicative estimate and can differ from the card charge. Future dates wait
for an archived quote.

Estimates marked as waiting for a card rate are checked when Expenses loads.
Use **Estimated rates pending → Check needed rates** to check again. A matching
quote updates only those provisional estimates and their linked adjustments.
Manual and final rates, processing fees, allocations and recorded repayments
stay fixed. Expenses are currently saved on the device; use JSON export for a
backup. The public rates endpoint does not provide shared expense storage.

For current availability and verified deployment details, see
[current status](../../docs/current-status.md). Rates depend on archive coverage;
successful Google setup does not guarantee a quote exists for every date.

## How it works

A standalone Google Apps Script workbook cache for the trip currencies JPY, CNY
and MYR, with SGD billing. It reads the published cary17 archive, not the protected
card calculator interfaces. Archive observations and ECB estimates are distinct.
No itinerary, existing trip spreadsheet, expense ledger or payment is modified.
This package prepares rate storage/backfill and a public read-only rate service.
The app adapter is shipped separately through the normal website release.

## Setup for a new installation

These steps are for a new installation. Do not repeat them to use the existing
live app. Ordinary rate lookups are read-only and need no setup or deployment.

The prepared Google test project already contains this package. Select
`setupRatesSheet` in its editor and click Run. Google asks for authorization to
create/use the spreadsheet and manage the scheduled refresh. All external source
requests and the six baseline values are validated before creating the workbook.
An exception leaves no new workbook if the archive test fails.

On success, the execution log prints the workbook URL. Save that URL. Setup
creates the Rates and Requests tabs, seeds only 4 December 2026 for JPY, CNY and
MYR, and checks both networks. Running setup again reuses the saved workbook.
It installs one 24-hour trigger for `backfillRequestedRates`; an actual schedule
exists only after this step successfully executes in Google. No website or
Google feed deployment is part of setup.

For a separate network-only test, run `testArchivedCardRates`. It logs the six
observations but creates no workbook, changes no existing spreadsheet and installs
no trigger. Existing six-hour installations switch to the daily schedule when
their next scheduled backfill runs; no new user authorization is needed. The initial probe uses the pinned archive revision recorded in Code.gs.

## Automatic collection policy

Every daily run requests both Mastercard and Visa for MYR→SGD from
5 December 2026 onwards (including the missing 5 December date). Missed days
are caught up. For JPY/CNY, collection runs from one calendar day before each
trip starts through one day after it ends, inclusive. Future dates wait.
The current published Sheet-derived trip catalog supplies the trip dates on each
run, honoring the configured expense currency before the same supported timezone
mapping as the expense UI.
This follows published itinerary dates, so unpublished Sheet changes take effect
only after reaching the catalog. Unsupported trip currencies are not collected.

Automatic requests are generated internally; Requests remains available for
explicit extra dates. Unchecking a manual request does not disable standing
MYR/trip policy. Overlapping windows and manual requests are deduplicated.
A catalog failure is reported as `tripPolicyPending`; MYR/manual collection still
continues and trip windows retry next run. Existing archived history remains
fixed, while pending ECB estimates continue retrying after a trip ends.

## Daily use

Add only needed expense dates/currencies to Requests and tick Mastercard and/or
Visa. Network flags must be checkbox booleans. Dates use `YYYY-MM-DD` or real Sheet
date cells. Future dates wait. Exact duplicate requests are consolidated.
A backfill fetches one archive file and its metadata per missing network/date,
extracting the requested SGD pairs. One source revision is pinned per run.

Rates uses one row per requested date/currency/network. It retains the full
source rate, archive revision/URL, retrieval time and source response date.
That source-reported date is not a guarantee of the actual settlement/publication
instant. Calculators can carry forward prior rates. No reciprocal conversion is
used. Bank fee evidence must be zero; per-expense processing fees belong in the
app, separately from this table.

Mastercard's three 4 December values are labelled as matching Leslie's calculator
samples only when the exact numbers still match. Visa JPY on 4 December matches the calculator’s six-decimal display. Other Visa
pairs remain Awaiting calculator comparison. Other dates have no independent sample-confirmation claim. Data are
third-party archives of network-origin rates; source attribution remains visible.
See the evaluated provenance and usage limits in
[the rate-service contract](../../docs/shared-expenses-service.md#public-rate-source-research-6-december-2026).

Only absent rows and `ecb-estimate` rows are automatically backfilled. Missing or
invalid archives fall back to explicitly marked ECB estimates, with their own
source dates. Failed estimates leave saved values untouched. Confirmed `archive`
rows do not expire or refresh on a later calendar day. To enter a deliberate
fixed rate, set Rate type to `manual`; manual rows remain fixed. Unknown/invalid
types or duplicate rate keys stop the run before a network update.

Rates and Requests are reread before writes to detect changes during lookup.
Conflicting edits stop the run; rerun after reviewing. Apps Script locks serialize
script executions but cannot make human Sheet edits transactional. The data are
only a cache; this package does not change expense balances automatically.

## Public read access

`PublicRates.gs` serves only a selected validated archive rate as JSON. Deploy
as the owner with anonymous access, using the manifest supplied here. The existing
workbook stays private. The isolated live project contains a separately retained
connectivity probe; its old doGet is renamed when installing PublicRates so there
is only one public handler. No probe or refresh function is routed publicly.

The app requests `?v=1&from=JPY&date=2026-12-04&provider=mastercard`.
The response is `{v:1,rows:[headers,validatedRow]}`; unavailable requests contain
only headers. Every rate carries its pinned archive source and original retrieval
time. The service never writes, refreshes, publishes Requests or returns notes.
Anonymous HTTP, CORS and all six baseline rows have been verified live. App
publication and daily backfill execution are separate activation checks.

## Checks

Use Node24:

```sh
node website/rate-sheet/test.cjs
node website/tests/test-rate-sheet.cjs
node website/tests/test-public-expense-rates.cjs
node website/tests/test-expense-rates.cjs
node website/tests/test-shared-expenses.cjs
node website/tests/test-shared-expenses-ui.cjs
```

Tests cover source/date/direction/fee validation, exact sample labels, immutable
manual/history, deduplication, future dates, fallback/replacement, setup/schedule
idempotency, concurrent edits, locks and readback. Syntax is checked with the
repository's conservative Apps Script grammar. Node fixtures do not establish
Google execution, trigger activation, private sharing or official Visa parity.
