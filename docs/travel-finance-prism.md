# Existing trip spending through PRISM

Leslie authorized replacing the Sheets intermediate for the existing spending
report and deleting obsolete finance-only tabs after verified parity and repaired
dependencies. PRISM D1 already owns the transactions. Travel shared expenses,
bookings and hotel costs remain separate; no second finance ledger is created.

## Runtime contract

PRISM exposes only `TravelFinance.getTripSpending({trip})` through a named private
Cloudflare service binding. Its default HTTP Worker retains owner Access JWT
checks. Private `PRISM_TRAVEL_REPORTS_JSON` binds registered trip slugs to the
original source workbook, exact headers and query inputs. An active,
revision-consistent PRISM read is required; no fallback to its Sheets copy.

Travel exposes read-only `GET /api/trips/:slug/finance` for known registered trips,
with no query parameters or writes. The exact response is
`{v:1,ok:true,trip,currency:'SGD',byCategory,revision}`. Categories and signed minor
units are bounded; revision is a nonnegative safe integer. Responses are private,
no-store and contain no transactions, source IDs, descriptions or payment data.
Binding failure is unavailable, never an empty replacement ledger. This is the
same aggregate already shown in the family app, not access to PRISM's private API.

The client refreshes this projection alongside existing refresh, coalesces
concurrent calls, bounds passive refresh to once a minute and rejects older
revisions. A failed refresh retains the last value with an unavailable caption.
No history is stored in Travel D1 or browser persistent storage by this feature.

## Exact accounting

Preserve the prepared query: case-sensitive contains tests on Description and
the original shared/model inputs, no extra model/shared filter when their inputs
are blank, no date restriction, and the original positional Col10 exclusion.
Fresh headers identify Col10 as Year Date; do not silently change that exclusion
to Description or Desc_2 during relocation. Group signed Amount by Category and
SubCategory, select Travel, then round each grouped SGD amount to minor units.
Refunds, gift-card discounts and adjustments already present in the signed rows
are counted exactly once. Malformed or ambiguous data fails closed; synthetic
tests do not establish Sheets QUERY type-inference parity.

Initial fresh read-only parity matched both live queries and Japan's export.
China's current Website Data JSON was stale. A final fresh, revision-consistent
comparison and actual service-binding response are required before deletion.
Penang has no finance source or finance-only tabs; an empty verified aggregate
does not invent transactions or a new Sheet finance section.

## Source and deletion sequence

1. Resolve every registered trip through the live Registry. Save private full
   formula/metadata/evaluated snapshots and candidate tab grids, including IDs,
   formats, charts, named ranges and dependencies. Recheck immediately before
   writing; never delete by title alone or act on stale inventory.
2. Deploy and verify PRISM's exact reviewed adapter, its private configuration,
   Travel's named binding and narrow public aggregate. Verify privacy and public
   PRISM authentication independently. Publication uses the standing release rule.
3. Activate explicit `finance.provider:'prism'` in reviewed routing and Google
   reader properties. Registry Service routes optionally adds Finance provider
   after its existing eleven columns; old eleven-column layouts remain valid.
   Historical manifest sheet/cell values are retained as provenance, while active
   readers fetch the fixed same-origin projection and never read those cells.
   Node and Apps Script readers validate the same envelope before compilation.
   Apps Script external-request scope must actually be authorized and tested.
4. Repair Japan Website Data's compatibility formula with its exact final
   evaluated archival JSON, retaining all other cells. Verify live feed acceptance,
   schema/privacy, scheduling and full-source preservation with the scoped finance
   change accounted for. Never reset a trusted baseline to hide a mismatch.
5. Only after parity, deployed reader and dependency gates pass, delete the exact
   approved finance-only sheet IDs. Initial inventory: Japan `💰 Finance`,
   `Finance Summary`, `Finance export`; China `💰 Finance`, `Finance Summary`;
   Penang none. Preserve the itinerary Dashboards and all PRISM transactions.
6. Read back workbook structures, compare unrelated formulas and metadata, check
   for new broken references and verify the published spending report/feed again.
   Keep private before-images and mutation receipts; report actual deletions
   separately from implementation and deployment.

No source deletion or activation is certified by this contract. Private receipts
live in `~/.local/share/emilie-travel-sync/prism-finance-20261208/`.

## Narrow Registry provider update

`POST /api/internal/registry/owner/finance-provider` accepts only
`{v:1,expectedRevision,intent}`. It uses the existing private
`REGISTRY_OWNER_TOKEN` and configured administrator. Route, bounds and read
credentials are rejected; shared credential values fail closed. Browser-origin
requests, query parameters and methods other than POST are rejected before
database access. No public client exposes this operation.

The existing finance journal validates the exact reviewed change from
`{sheet,cell}` to `{sheet,cell,provider:'prism'}`. Every other route field stays
identical. First acceptance requires bound parity/review digests captured within
15 minutes and the expected active Registry revision. The journal records the
original source archive, review and immutable attempt receipt. The owner must
verify the actual two fresh source reads and hosted parity; digest validation
alone cannot establish that evidence.

An uncertain acknowledgement is reconciled by the identical request. A recorded
attempt returns its original receipt and the latest accepted route/revision,
including later source pins, without another write or restoring older data.
Changed requests with the same attempt, stale new operations and non-active D1
authority fail closed. The operation neither enables Registry nor changes any
result data, Sheet cell, reader property, catalog or PRISM transaction.

While public Registry consumers remain inactive, the existing exact
`REGISTRY_OWNER_MIGRATIONS:'active'` flag permits this operation alongside the
bounded route/bounds updates. Discovery, roster, source reads and new-trip
operations remain inactive. This transport closes one cutover dependency; Google
reader publication/runtime authorization, actual provider activation, compatibility
repair, feed acceptance and exact finance-tab deletion remain separate owner
steps in the sequence above.
