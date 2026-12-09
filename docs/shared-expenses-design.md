# Shared trip expenses

Status: implemented feature contract. The in-trip device ledger, family-link
Sheet sync and legacy authenticated service are built; activation and publication remain separate.
Live Website Schema documentation was extended at A103:C105 and verified. No real
expense records, trip source data or reference-sheet entries were changed.

## Purpose and placement

Let travellers record shared purchases, allocate costs to the people involved,
combine couples or families for repayment, and receive a concrete settlement
plan. The feature lives within each trip. Its calculations and ledger should
remain independent of itinerary rendering so they can support a standalone app
later.

The hamburger item reads Shared Expense / 共享分账 (singular in English).
The expense page heading and internal Expenses subtab retain their existing
labels. The bottom navigation remains
Overview, Day and Bookings. Participants come from the selected trip, including
its stable identities; the expense UI cannot create unrelated people. New trip
participants are registered through the ledger revision/audit path, while old
records and balances retain departed participants. The trip selector, language, theme and shared traveller profile stay
in the existing header. Expenses is available on every trip, including when
optional shared-service settings are absent.

The current Bookings Trip spending report continues to represent the existing
finance query. Shared-expense totals describe only the entries in this ledger;
they do not replace that report or automatically feed into its totals.

## Main screen

Use the app's shared typography, restrained cards, line icons, portraits,
English/Chinese labels and light/dark palettes.

Reading order:

1. Expenses heading and a primary Add expense / 添加支出 action. For shared
   ledgers, place the monochrome Refresh icon immediately beside Add expense in
   the same heading row, with a translated accessible label and tooltip. Keep
   the title and sync status inline when they fit; let the status wrap beside
   the title on narrow screens. Use the shared section-heading size, compact
   gaps and no separate button row. Balance label/amount and currency label/select
   also share rows wherever space allows. Preserve readable text and wrapping.
   Show Estimated rates pending and Backups and history only in the expense
   Settings subtab, never Expenses, Balances or People. Keep backup, migration,
   import/export, history and rate-refresh actions available there, retaining the
   original device backup. Pending sync review stays visible above the tabs in
   every subtab so unresolved saves remain actionable.
2. Selected person's settlement account summary: “Your family owes SGD 85.00”,
   “Your family receives SGD 40.00” or “Settled up”. A Guest sees the overall
   ledger summary. An individual account says “You owe/receive”.
3. Expenses / 支出, Balances / 余额 and People / 成员 section controls. On a phone
   these occupy one row; only the selected section's content is displayed.
4. Expense list, newest expense date first, with stable creation order within
   a date. Each row shows description, amount/currency, payer and split summary.
   Expand to inspect exact allocations, notes and change history.

Empty state: “Add the people sharing costs, then record your first expense.”
Offer Set up people / 设置成员 and Add expense. An incomplete saved draft never
contributes to balances. Distinguish loading, empty, offline and failed saves.

## People and settlement groups

Reuse the trip's stable participant IDs and existing portraits. Allow a prepared
expense-only participant, including a child, without requiring their own login.
Use opaque stable IDs rather than matching names. Participants are retained in
history when removed from future selection.

Each person belongs to exactly one settlement account in a trip: either their
own account or a named couple/family account. A settlement account can contain
one or more people and has a designated payment contact. It is separate from
the trip itself. Membership is trip-specific.

The People section lists accounts with their members and an Edit grouping
action. Ungrouped people have individual accounts automatically. Selecting a
family in an expense participant picker selects its members; deselecting one
member keeps the other selections intact. Children may be included in expenses
and are represented by their family's settlement contact.

Grouping does not change anyone's expense allocations. The individual view
always explains those allocations; the account view combines them for repayment.
A regrouping preview shows the resulting account balance, including recorded
repayments. Each repayment retains its original account IDs and the designated
sender and recipient person IDs at recording time. After regrouping, settlement
credits and debits follow those people into their current accounts. This also
handles merging both sides into one family, where the transfer cancels internally.
Changing a designated payer never reassigns earlier transfers. Legacy repayments
freeze their existing account contacts before the first grouping edit. Amounts,
dates, reversals and original expense allocations stay unchanged; the grouping
change and its reconciliation save atomically under the normal revision check.

## Add or edit an expense

Use a compact, bounded dialog on phones and desktop. Optimize the ordinary
four-person equal-split entry for one phone screen: tight field gaps, paired
amount/currency and date/payer controls, family-selection buttons beside Select
all/Clear selection, and two columns of participant chips. Keep editable text at
the shared 16px body size to avoid iOS input zoom. Do not force text to overflow.

Keep the heading and Save/Cancel footer outside the independently scrolling
body, inside the same form. Save and its error alert stay available when the
keyboard reduces the visual viewport or FX, multiple payers, split values or
notes need more room. Use the current visual viewport height/offset and detach
its listeners when the dialog closes. Put allocation details and the optional
note in adjacent collapsed disclosures; omit the redundant equal-share sentence
and an amount error before the user enters an amount. Keep normal validation.

Participant portraits inside expense dialogs are decorative, with no profile
button or profile-opening attributes. Photo, name and checkbox taps select the
same person exactly once. Preserve portraits and real family-selection controls.
This is an explicit exception to the general clickable-profile portrait rule
(Leslie, 7 December 2026); other app portrait inspection remains available.

Keep the same fields and behavior at both sizes:

| Field | Behavior |
| --- | --- |
| Description | Required, such as Dinner or Airport taxi. |
| Amount and currency | Required; original currency always visible. |
| Paid by | One trip participant by default; optional multiple payers selected in compact boxes, with synchronized amount inputs, percentage inputs and sliders that automatically cover the expense total. |
| Date | Defaults to today; editable for advance bookings and later entry. |
| Who is included? | Individual checkboxes grouped by family, with Select all and per-family selection. |
| Split | Equal / 平均, Percentage / 百分比, Exact amounts / 指定金额, or Shares / 份数. |
| Split basis | For Equal, explicitly choose Per person or Per family/account; default Per person. |
| Optional details | A free-text note. Booking linkage is a future extension. |

Selecting a profile may prefill Paid by, but the payer remains editable and may
be outside the selected participants. Paying for someone else is valid. Profile
selection does not grant permission to save financial records.

Multiple-payer amount/percentage inputs and sliders adjust the other selected payments proportionally and round
in currency minor units, so the amounts always equal the bill, including odd cents
and zero-decimal currencies. Each control shows its amount and percentage.
Changing the bill rescales payments; editing preserves recorded payer amounts.
No payer, a missing bill amount or an invalid contribution disables Save.
Amount inputs are bounded by the bill and its currency precision; percentage
inputs accept 0–100 with two decimal places. Payers can differ from the people
sharing the expense.

Show the final amount for each included person before Save. Percentage entries
use sliders that rebalance the other selected people/families proportionally,
keeping an exact 100% total at two-decimal precision. Shares use +/− controls
in half-share steps, with calculated percentages totaling 100%; existing
fractional weights remain supported when editing. Participant controls use two compact boxes per row to reduce scrolling.
Save is disabled with no
participants or all-zero shares. Exact amounts must equal the bill. Zero-weight
people have no allocation.
For custom modes offer Enter by person / Enter by family. A family amount,
percentage or weight is allocated equally across its selected members, with
the resulting personal amounts visible before saving. Internal member shares
can then be edited in person mode without changing the bill total.

Example: a family of four and a couple share SGD 120. Per person gives the
family SGD 80 and the couple SGD 40. Per family gives each account SGD 60;
the family members receive SGD 15 each and the couple SGD 30 each.

Use integer currency minor units and deterministic rounding. Allocate remaining
minor units by largest fractional remainder, breaking ties by stable participant
ID. Every payer total and allocation total must exactly match the expense total.
Do not round a displayed equal share and multiply it back into the ledger.

Use a separate Refund entry linked to the original expense. Default to its
original allocation, show the reversed shares and limit cumulative refunds to
the original amount. A repayment is a different record type and is never a
negative expense. Editing and voiding retain an audit history and recalculate
balances; reopening a settled balance is shown before confirmation.

Void part cancels a selected amount without implying a merchant refund. Keep
the original record and a dated negative adjustment linked by `refundOf`, marked
`adjustment: 'void'`. Actual refunds omit that marker. Both share the same
remaining-amount cap, per-person rounding and immutable FX snapshot; cancellation
may use the entire remaining amount. Show the cancelled amount crossed out and
the remaining cost on the original, with a separate dated Partial void history
entry and Undo partial void action. While active adjustments exist, hide original
Edit / Void entry actions; undo the adjustments first. Existing repayments remain
recorded, and recalculation may show money to return. Fully voided entries cross
out their heading and amount and show the actual void date from the audit event.

## Balances and settlement

Default to By family / 按家庭, with a By person / 按个人 toggle. Individual accounts
appear alongside family accounts. Show Paid, Share of costs and Remaining to
pay/receive in expanded detail; use explicit wording rather than color alone.

For an account, net balance equals payments for expenses minus allocated costs
plus settlements sent minus settlements received. Positive means receives;
negative means owes. Refunds reverse the corresponding expense contributions.
Individual cost attribution remains visible; account settlements are not
arbitrarily assigned to a child or another member. Personal detail therefore
labels personal cost contribution separately from the account's remaining debt.

Settle up / 结清 computes transfers between debtor and creditor accounts,
netting obligations across all included expenses. Match the largest debtor with
the largest creditor, transfer the smaller remaining amount and repeat, with
stable ID tie-breaking. This produces at most n−1 transfers for n nonzero
accounts, but does not claim a globally minimum transfer count.

Show each recommendation as “Family B pays Family A SGD 85.00”, with the
respective contacts and an explanation of the net balances. Internal family
debts are omitted from this plan. Suggestions may redirect payments between
people who did not directly share a purchase; disclose that the plan nets all
accounts. Offer Original balances to inspect the calculation.

Each suggested transfer has Record payment / 记录还款. Enter actual sender,
recipient, amount and date; partial payments are valid. Revalidate against the
latest ledger before saving and recompute suggestions afterward. A suggestion
does not mean money moved. Recording a payment does not initiate a bank transfer.
Allow reversing an incorrectly recorded payment with retained history.

Synthetic example: A owes B SGD 60 and B owes C SGD 40. The simplified plan is
A pays B SGD 20 and A pays C SGD 40. After those payments all accounts are zero.

## Currency behavior

New entries offer SGD (home) and the configured trip foreign currency: JPY for
Japan, CNY for China, MYR for Malaysia. The existing shared-expense currency
setting can specify the foreign currency; otherwise the registered trip timezone
selects these supported defaults without trip-ID branches. An unknown destination
offers SGD only. Historical unsupported-currency entries remain readable.

Foreign entries record the original amount and an FCY → SGD rate snapshot, effective
date and processing fee (default 3.25%, overridable including 0%). Choose
Mastercard or Visa with a compact two-button selector. Use only that network's
matching fresh quote; never substitute the other network or average them.
ECB is the last fallback, explicitly labelled with the selected network's
unavailability. A manual rate always remains possible. Historical saved
card-average snapshots remain readable and unchanged. New ECB fallbacks are
explicitly provisional (`pendingCard` records the chosen network). The pending
list is derived from active estimated expenses and deduplicated by network,
currency and expense date; future dates wait. Check only those due keys on load
or when requested. One captured/imported official quote resolves all matching
estimates atomically and reports the SGD cost change. Keep fees, foreign amounts,
allocations and actual repayments unchanged; active linked refunds/partial voids
inherit the final FX snapshot. Audit all replaced estimates. Recompute remaining
settlement balances, including any money now to return. Manual, final network,
legacy average and unmarked historical reference snapshots stay fixed.
Rates below one, including shorthand `.009`, are accepted.
The official converter links and Import captured rate action are visible in a
compact disclosure. The tested card-provider requests returned HTTP403; no
unattended daily card-rate access is active. A browser helper can observe the
calculator response while the user uses the official page normally, then export
only a confirmed rate/date/pair JSON. User imports it into the matching selected
network/currency/date. Device-cached captures precede network lookup and ECB;
strict source validation and 36-hour freshness still apply. Manual edits clear
provider provenance and protect against late lookup responses.
The ECB reference is fetched live through Frankfurter v2 with `providers=ECB`,
showing its actual business-day date. It is an estimate of the conversion, not a
network quote. Freshness validation, an eight-second timeout and a daily cache
keep defaults current; manual edits are protected from delayed responses.
The separate authenticated service supports organizer-maintained quote imports,
a dated cache and a scheduled staging validator, as described in the service
contract. A cache job does not fetch new provider quotes or certify their origin.

Converted expenses and inherited refunds settle once in SGD, with integer minor
units and bounded cumulative refund rounding. Existing unconverted currencies
retain their separate balances. Never infer live conversions for legacy entries
or revise a final saved rate when defaults change. Only explicitly provisional
ECB snapshots resolve through the audited official-quote transition above. Mixed-currency bills require separate
entries. Owed amounts use red and amounts to receive use green, with bilingual
text labels and separate light/dark colors. The rate and fee share a compact row;
participant selectors and split controls use two-column boxes.

## Data, privacy and implementation boundary

The reference spreadsheet was reviewed read-only for its participation,
percentage, reimbursement and individual/family balance behavior. It remains a
reference; this proposal does not migrate or publish its entries or identities.
All examples in this document are synthetic.

Proposed records are Expense, Payer contribution, Allocation, Settlement account,
Membership and Settlement payment. Use stable record IDs, revision checks and
idempotency keys for retried writes. Balances and recommendations are derived,
never independently editable stored totals. A settlement plan references a
ledger revision so concurrent changes cannot silently save an obsolete plan.

Settings use the active compact authority (optional Expense settings in Trip)
or normalized Trip setup keys; frozen Website Data is not an independent editing
source. Participant identities remain source-linked. Per Leslie's7December
instruction, the shared financial ledger uses a fixed Shared Expenses tab in the
normal trip workbook, accessed by an anonymous family-link service; see
[the service contract](shared-expenses-service.md). Public trip catalog exports contain no raw
expenses, balances, payment records or private notes. Do not put this ledger
into the public Website Data export or extend the quiz, dinner-vote or scheduling
services to accept financial writes. Publish only explicitly allowlisted feature
configuration; retain the existing finance-query boundary.

A browser-only prototype must say “Saved on this device” and cannot claim shared
sync. The existing traveller profile is self-identification, not authentication.
In the family-link version, link holders can record entries, manage groups and
reverse repayments. Audits label the family link or self-reported profile;
manual payer selection never impersonates an authenticated editor. The optional
legacy authenticated service retains its organizer/editor/viewer roles.

## Local save and automatic delayed sync

**Client implementation contract, 7 December 2026.** Leslie requested fast
everyday expense use with automatic Google Sheets sync after a short delay.
This supersedes the earlier manual-sync proposal. The durable client queue
replaces the per-save Google wait; publication and actual live verification are
recorded separately in current status.

### User flow

- Open the last verified device-cached ledger immediately when available. Fetch
  newer shared data asynchronously without discarding pending work. The first
  uncached load still needs a network read; full offline page launch is not
  promised by this design.
- Save validates and commits the expense to transactional IndexedDB before the
  dialog closes. Update rows, allocations and balances from that local change.
  No Google read, write or FX lookup is awaited by the Save path. Local write
  failure keeps the form open and never reports success.
- Keep the existing compact refresh icon beside Add expense, with the translated
  accessible action Sync to Sheets. Show one compact pending count/status rather
  than adding a toolbar or repeated banners. Pending entries say Saved on this
  device; only acknowledged entries say Synced to Sheets.
- Allow consecutive additions and edits to never-sent changes immediately.
  Automatic sync starts about three seconds after the latest local Save. Further
  saves reset that short debounce, with a fifteen-second maximum wait from the
  oldest eligible pending change while the page is active, so continual entry
  does not indefinitely postpone sharing. These are scheduling targets, not
  guarantees for throttled/background tabs. No Save awaits the sync operation.
- Reopening or reloading restores pending work and resumes automatic sync after
  restoring the queue and checking shared state. Resume on connection recovery
  and return to the app too. The Refresh icon is an optional Sync now shortcut,
  never a required step. It may bypass the debounce, not conflict/retry checks.
- Each automatic or requested sync freezes its current eligible batch. Run it in
  the background while browsing and independent additions remain available.
  Changes saved during that batch are eligible for the next automatic cycle.
  Coalesce timer/reload/online/focus/manual triggers behind one sender. An
  in-flight entry is held for reconciliation before further edits to that entry.
- Retry transient connectivity failures with bounded, capped backoff, pause while
  offline, and resume when online. Do not repeatedly send a known conflict or
  validation failure; retain it for review while allowing new local entry.
  Closing the browser cannot be relied on to finish an upload. Persist every
  intent/attempt before acknowledgement and resume safely on the next opening;
  unloading must never be the only sync trigger.
- A real concurrent edit keeps both versions for a compact review. An unrelated
  expense addition should merge without asking the user to reload. Failed or
  uncertain sync leaves entries intact and provides a bounded retry; it never
  replaces the list with a connection-error screen.

### Storage and correctness

Use separate acknowledged shared state and pending intents, keyed by trip and
service/configuration identity. Derive a local projection with the existing
ledger engine. Keep legacy device entries/exports separate and preserve their
explicit migration flow. No whole-device snapshot may overwrite the shared
ledger, and endpoint changes must not redirect existing pending financial writes.
Cache only the data needed for this approved device workflow; never credentials
or tokens. Device persistence does not mean another device has received a change.

Commit each local change atomically, coordinate multiple tabs, and allow one
sender per trip. At dispatch persist an immutable request ID, payload, attempted
server revision and originating profile. Keep uncertain attempts unchanged until
an exact receipt confirms them. Never use projected local revisions as confirmed
server revisions. Each acknowledged request advances the confirmed base before
the next operation is dispatched.

Coalesce repeated edits only while never sent, preserving their original shared
conflict baseline. Ordered refunds, voids, reversals and repayments retain their
financial meaning. Recheck affected records, family memberships and repayment
balances against fresh shared state; do not blindly rebase a conflicting financial
operation. Independent valid new additions can use the existing guarded retry.
A conflicted draft stays available for review and cannot silently contribute an
invalid settlement total. New independent local work stays available even when
one uncertain request blocks the sender.

All ledger mutations must follow the same delayed-sync queue, including family
grouping, partial voids, repayments and rate resolution. Current resolveQuote
calls during rate lookup/import/background refresh can write directly to Sheets;
those paths must be routed through local intents or deferred before rollout.
Quote reads can remain asynchronous and cached by network/currency/date. Preserve
manual and finalized FX; failed lookups must not freeze an otherwise valid form.
Capture the profile at local Save, rather than attributing a delayed change to
whichever profile happens to be selected when syncing.

Reuse PRISM's IndexedDB transaction/outbox pattern and Travel's existing pure
ledger validation and exact-request idempotency. Keep the normal trip Sheets and
family-link service initially; a backend/database migration is not required.

### Acceptance before publication

1. With Google delayed or unavailable after a verified load, add five expenses
   consecutively; each survives local persistence and the form has no network
   wait. Rows and provisional balances update before network sync; immediate
   repeated submissions do not block behind Google or duplicate one local intent.
2. Check the three-second idle schedule and fifteen-second maximum wait with a
   controlled clock. Reload/reopen and restore pending work with correct trip/
   service isolation, then resume automatically. Online/focus/manual triggers
   must not start competing sends or duplicate an existing frozen attempt.
3. Repeatedly edit a never-sent entry, then automatically sync its intended final
   value once. Preserve ordered adjustments and the original conflict baseline.
4. Lose an acknowledgement and reopen. Reconcile the exact original request
   without duplicates or lost input, retaining its originating profile.
5. Merge an unrelated second-device addition; retain both versions for review
   when the same expense, relevant grouping or repayment state changed.
6. Add another independent expense while syncing. It remains safely outside the
   frozen batch and syncs on the next eligible cycle; two tabs cannot corrupt
   the queue or run competing senders. Verify offline/capped-backoff recovery
   without a reload prompt or retry storm.
7. Validate refunds, partial voids, repayments, groups, currencies and final/manual
   FX with the same engine invariants as the current acknowledged-save flow.
8. Demonstrate actual published client behavior and a real authorized save/readback
   separately from synthetic tests. Report device-save, Google acknowledgement
   and cross-device visibility distinctly; network timing is not zero latency.

## Delivery and acceptance

The calculation module, shared application UI and authenticated service package
are implemented. Device storage works without a service deployment; Google-backed
sharing requires the setup and verification in the service contract. The modules
accept a trip/ledger ID without itinerary objects, allowing standalone reuse.

Meaningful calculation checks cover unequal family sizes, subset participation,
payers outside the split, multiple payers, exact/percentage/weighted allocations,
minor-unit rounding, refunds, partial/reversed repayments, zero-sum invariants,
currency separation, repayment reconciliation and stale/concurrent writes. Verify that
each suggested plan clears all balances exactly and cannot include a transfer
within the same account. Verify privacy exclusions and trip access isolation.

Review rendered UI at 320/390px and desktop in both languages/themes, with long
names, keyboard focus, dialog dismissal/return, 200% text resize and preserved
trip/view state. Node/DOM checks and browser evidence are reported separately in
[current integration status](current-status.md). Publication uses the existing
release workflow; synthetic tests do not establish live shared activation.

Expense lists use compact inline description/payer/amount summaries, with a single
localized date divider per recorded day, newest first. Dates are not repeated
on each ordinary row. Long descriptions and payer lists may wrap without
clipping content; expanded details, void dates and strikethroughs remain.
