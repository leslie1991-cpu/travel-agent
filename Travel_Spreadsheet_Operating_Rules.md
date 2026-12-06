# Travel Spreadsheet Operating Rules

## Principle
Every trip spreadsheet may differ. Inspect before editing. Never assume the current trip uses exactly the same schema as a previous trip.

## Editing Authorization
Follow the standing Sheets authorization in AGENTS.md: make necessary source-data edits within the active task without routine confirmation, verify the readback, and report the changed cells. Preserve newer edits and existing itinerary requirements. Honor later task-specific restrictions; destructive itinerary changes and publishing retain their separate approval requirements.

Apply the [low-friction decision and approval rules](docs/low-friction-operations.md).
Do not repeat an already resolved content decision because a comparison digest
changed. Review the exact new diff and bind only the previously authorized scope.
Bring genuinely new conflicts or unexplained destructive changes to the user.

## Before Any Write
Read spreadsheet metadata, target tab, headers, nearby rows, formulas and validations where relevant. Determine formula-derived fields, manually entered fields, sorted/calculated fields and dropdown-controlled fields.

For feed-backed content edits, preflight the exact candidate against the accepted
preservation baseline before writing. Replacing descriptive wording can require
a reviewed content approval even when no rows or itinerary items disappear.
Prepare that bounded approval first; do not briefly break the feed and discover
the requirement after the source write. Preserve the previous accepted state,
source history and protections through the existing coordinated process.

## Connector diagnostics
Follow AGENTS.md's "Connector diagnostics and access claims". A failed listing
does not establish a workbook-wide access failure. Test metadata/structure and
known-tab reads, use working authorized calls, distinguish read/write evidence,
and correct stale blocker reports. Do not ask the user to change sharing or
reconnect without evidence supporting that remedy. Necessary source writes still
require inspection, preservation and read-back; do not use arbitrary writes as
permission probes.

## Workbook presentation

Use a consistent, restrained workbook style: Arial 10-point body text, muted
green headers with white bold labels, pale green section bands, readable widths,
wrapped descriptive text and frozen table headings. Leave columns unfrozen;
do not pin the first column by default. Keep spacing compact without
clipping labels. Preserve financial number formats, conditional formatting,
validations, hyperlinks, formulas, charts and hidden/system tabs.

Mandarin-only columns default to collapsed native column groups, with Sheets'
`+` outline control for reopening. Inspect every section header before grouping:
a physical column shared with an English/operational field must stay visible.
Report that mixed-column limitation rather than hiding useful fields or changing
source layout without coordinated migration. Reuse existing groups; do not nest
duplicates on repeated formatting runs. The formatting-only planner is
`website/scripts/workbook-format-plan.cjs`; its proposed groups require existing
group inspection/update before creation. Formatting must never write source
values or reorder columns. Verify values/formulas after applying it.

## Formula Preservation
If nearby rows contain formulas, copy/adapt the formula pattern. Never replace calculated cells with values just because the visible output looks correct.

For content-table migrations, write literal text through raw/string-value cells,
not USER_ENTERED interpretation. Google may turn `09:00` into `9:00`, remove
leading zeros from identifiers, or interpret formula-like prose. Keep actual
formulas as explicit formulas under their existing owners; a literal writer must
never replace the finance query. Compare the complete read-back, including clock
padding and identifiers, and correct coercion before accepting the transfer.

## Example Known Pattern
One historical Attractions tab uses:
A City — formula
B Day — formula
C Date — formula
D Day # — manual
E Order — manual
F Rank — formula
G Booking — manual
H Time — manual
I Category — manual
J Attraction — manual
K Comments — manual
L Link — manual
M Cost — manual
N Travellers — manual

Historical Rank formula:
=if(E[row]="",999,D[row]+E[row]/10)

This is an EXAMPLE only. Confirm the actual current sheet.

## Booking State
If evidence is pending rather than confirmed, do not falsely mark it confirmed. Put the precise state in Comments when a binary booking field cannot represent it.

## Daily meal planning
Use [the attraction preference workflow](docs/attraction-preference-workflow.md)
for private stable-ID ratings and coherent itinerary revisions. Keep a dated
source-only history of displaced records and one active selected plan. A new
hotel night is a separate unbooked requirement until confirmed. Rebind moved
reading citations without changing their original text; preserve quiz result
rows and coordinate fingerprint/catalog changes with deployed readers.

Follow the canonical [daily lunch and dinner rule](docs/itinerary-flow-review.md#daily-lunch-and-dinner): preserve both meals on every day and branch, normally sit-down. Lunch and dinner each default to 90 minutes; users may shorten or lengthen either. A shorter meal gets nonblocking guidance, without a blanket 45-minute minimum or required exception evidence. Preserve genuine prepared booking/service/travel constraints and disclose changed durations. An explicit quick/takeaway lunch is a rare exception when an unavoidable short break prevents a proper meal. Unbooked meal times are flexible; coordinate connected schedule changes rather than dropping meals or activities. Use prepared source evidence, report missing arrangements, and preserve existing itinerary records and newer edits. Do not infer that a flight or tour provides a meal. External plugin synchronization remains pending until verified.

## Cost
Record cost according to the sheet's existing convention. Retain currency context in comments where formatting is ambiguous.

Actual trip expenditure and individual hotel booking costs are separate. The existing Sheets finance query alone supplies actual expenditure in the Booking tab's Finance section. Preserve its formulas, categories, refunds, gift-card purchase discounts and adjustments. Do not derive actual spending from emails, add hotel widget totals into it, reconstruct transactions or create a parallel receipt dashboard.

Normal Chat prepares hotel booking costs from the latest valid confirmations or user-provided reservation evidence, covering all active rooms after booking discounts, intended travellers, verified nights and original currency. Store only `{currency,totalMinor,travellers,nights}` under the existing `stays.<hotel>.cost` through the active source format (JP3/CN4: the Stays section in the active compact feed; Sites publication remains separately verified). Do not deduct gift-card purchase discounts again. Booking cost need not reconcile with actual expenditure. Use currency-specific minor units (SGD 2 decimals, JPY 0), preserve original currency and omit missing costs entirely. Never invent allocations, guest counts, prices or conversions.

Normal Chat / Travel Agent owns email, booking interpretation, cancellation checks, research/planning, source-data preparation and read-back verification. Codex reads prepared live Sheets and owns code, schema, UI, testing, privacy/preservation and PR work. Codex must not retrieve email or request email access; report exact trip/hotel/cell/field data problems to Normal Chat. Routine requested website changes may be published by Codex to the existing Cloudflare host after required checks under AGENTS.md’s standing website publication authorization. Work Chat handles a specifically requested legacy Sites publication. Keep canonical rules in GitHub, preserve memory automation, and treat external plugin synchronization as pending until verified.

## Comments
For website-facing notes, follow the "no ai slop" rule in AGENTS.md: add only useful information beyond the booking card, preserve unique operational details, and keep English and Chinese consistent. The booking-record example below applies to source records, not a requirement to repeat them in itinerary display notes.

Use compact operational detail, e.g.:
Chilkoot Charters booking ABC123; 2 adults; US$400 total; paid; confirmation pending

## URLs
Use official vendor/product URL where practical.

## Verification
After writing, read back affected cells and check formulas, date, city, order, booking state, price and travellers.

## Sheet-to-website refresh

Follow docs/sheets-website-workflow.md. Prepared supported Sheet fields are
rendered by shared code after strict validation; data-only edits do not require
trip-specific code. Normal Chat prepares and verifies source data. Pending
alternatives are not scheduled days until their approved itinerary is prepared
in dated rows. Preserve all existing stops and optional/deferred plans. The
local sync command/watch mode uses fresh reads, private audit baselines and the
existing export/privacy rules; it never writes Sheets or publishes the site.
Work Chat owns authorized publication through the existing release workflow.
## Bilingual website parity

English and Chinese must convey the same itinerary, optional plans and practical
caveats. Use bilingual pairs for day/overview titles and visible guide research,
verification and practical prose as defined in website/README.md. Keep detailed
day titles equally informative; do not substitute a city name for the translated
activities. Preserve original caveats when adding translations. Language-neutral
numeric hours and the documented status enums remain valid scalars. The website
matches booking identity from source records and runs structural parity/toggle
checks; human semantic and browser review remain separate. Google Sheets remains
the source of truth. Do not claim external plugin synchronization until verified.

## Attraction photo source contract

Follow [the attraction photo standard](docs/attraction-photo-standard.md). Use the active compact Cards/Guides/Media sections for primary photo keys, major-experience coverage, bilingual alt and credit/source; files remain in site storage. Keep the overview photo policy enabled, preserve existing gallery/illustration keys and all itinerary items, reread writes, and report unresolved subject/rights gaps rather than substituting an unrelated photo.

## Booking record links

Follow [the booking tab standard](docs/booking-tab-standard.md). Preserve existing
checklist IDs/order/content and link flight/hotel requirements to exact source
records with `record`; enable `recordLinks: "required"`. Dates and stable flight
number/stay key must match. Do not fuzzy-join by translated names/date alone or
invent confirmations from prices/payment/missing PDFs. Reread every source write;
keep actual spending, hotel planning costs and document privacy separate.

## Authorised quiz-results writes

See docs/quiz-results-sync.md. Quiz write-back is permitted only for bounded
quiz progress and server-computed scores in the fixed Quiz Results tab of each
existing trip workbook. Website Data, itinerary, booking and finance records stay
read-only from the website. Preserve existing results/headers; never add fake
participant scores or put results into trip exports. Record setup separately from
actual Apps Script deployment and successful cross-phone verification.

## Owner scheduling requests

Leslie clarified: editing means times and days of individual existing stops, with constraints; names and information are fixed. Follow docs/schedule-editor.md. The default separate Google-authenticated owner service writes only pending requests to Schedule Requests in the existing registered workbook. It does not write Website Data. Requests do not authorize removing visits, moving fixed bookings or guessing routes. Review opening hours, durations, reservations, predecessor/successor connections on both days, meals and hotel/airport endpoints before applying a fresh-source merge. Reread and validate actual source writes before marking a request applied. Keep requests/raw data out of GitHub and public trip exports. External plugin synchronization remains pending.


Registry layout update (3 December 2026): use Trips as the single editable shared trip list. Trip Registry and Past Trips are hidden formula-only compatibility views; never edit their generated rows. Users and Profile media hold the prepared shared display directory. Preserve existing trip profile records until the coordinated production-reader cutover is verified; Registry profile edits do not yet propagate to the live site. Date summaries and verified UTC boundaries must be refreshed together from canonical trip dates. Do not infer historical exact dates or attendance. See the Trips and Users sections in docs/shared-trip-data-architecture.md. External plugin synchronization remains pending.

Integration scope: queue-only is the default service mode, not a prohibition on the subsequently authorized immediate-save build. Optional immediate scheduling requires the reviewed contracts in docs/scheduling-transactions.md and docs/scheduling-flexible-source.md, verified source constraints, authenticated identities, coordinated writes and Google/browser activation checks. Quiz Results, Dinner Votes and Lunch Votes remain separate narrow result writers; see docs/instruction-authority.md#website-write-boundaries. Current status is in docs/current-status.md; historical notes do not establish activation.


## Source format and migration routing

Before a prepared trip update, resolve its active reader/writer source format.
JP3/CN4 content and quiz/food catalogs now use compact entity sections through
the verified Google feed and result readers; physical migration alone is not
deployment evidence. Follow
[entity source routing](docs/entity-table-source.md) for exact columns
and coordinated booking/checklist/result-service routing. Never edit both copies
as independent authorities. Registry owns shared user profiles; per-trip tables
contain participant references. Preserve the original evaluated finance query
and formulas through every source change.

JP3/CN4 source-routing update (4 December 2026): content and quiz/food catalog updates
use the typed sections across 14 functional tabs in docs/entity-table-source.md.
The owner registered feed v6, quiz v2 and combined Food Votes v1; byte-bound package
probes and actual compact-source catalogs matched. These deployed readers no longer
require legacy catalog edits. JP3 Finance export!B2 preserves the exact original
query-linked formula. Retain frozen Website Data for finance, rollback and any
unverified dependencies; never edit it independently or delete it. CN4’s unchanged
finance value remains Website Data!M17; its query binding is unverified. Each trip
has 104 logical tables in 14 functional tabs; Japan has 27 tabs total and China 31 after adding the isolated lunch/dinner result stores.
Follow docs/compact-trip-layout.md; preserve section labels, headers and stable IDs.
Actual result saves/read-back, host/browser automatic refresh, authenticated
scheduling and Sites publication remain separate gates.

### Reusable restaurant candidates

Store a restaurant once in the trip's Places catalog and reference it from the
reusable Food shortlist. Food meals controls which existing lunch/dinner events
use the pool; a candidate not selected once remains available on later days or
at another meal. Keep airport/fixed meals explicitly scoped. Cuisine/default
notes, lunch/dinner eligibility and optional day bounds belong to the shortlist,
not copies in every day. Preserve existing meal Choice IDs, contextual notes and
vote histories during migration. Preference votes never schedule a restaurant.
Follow docs/dinner-voting.md for the optional normalized table contract and
coordinated compact-source migration requirements. Existing finance formulas,
booking source records and privacy exclusions remain unchanged. Format new tabs
with the standard header, no frozen columns and collapsed Mandarin-only groups.
External Travel Agent plugin synchronization remains pending.

Food suggestions must also match the meal's practical dining area. Store the area
anchor as a Place ID in Food meals and use existing Travel links for that origin,
restaurant and day. Default one-way limit is 30 minutes, inclusive; 31 is outside
unless an explicit source exception raises the limit. Unknown/unverified/expired
journeys do not qualify; never estimate driving from a geometric radius or assume
reverse-route times. Retain excluded restaurants for other areas/days. Only the
fictional demo may opt into explicitly synthetic example routes; never label them
verified or reuse them as real scheduling evidence.
