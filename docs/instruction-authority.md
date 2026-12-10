# Instruction ownership and conflict resolution

Permanent rules live in reviewed GitHub commits. User instructions for the active
task take precedence; later explicit decisions supersede conflicting older
guidance. Apply approved shared-template changes globally. Ask about a genuine
unresolved conflict, not an already authorized routine change.

The [standing publication rule](../AGENTS.md#standing-website-publication-authorization)
collects routine website changes locally until Leslie says “publish” or “deploy”,
or until 30 minutes after Leslie's latest message when changes are pending.
Each new message resets that window. Both triggers are explicitly authorized;
run the existing required release checks without another confirmation or Work
Chat handover. Explicit pause/preview/draft/no-deploy limits still win. A written
inactivity rule is not an active timer: unattended execution needs a verified
runner with access to message activity, as specified in AGENTS.md.

## Required reading and owners

| Document | Owns |
| --- | --- |
| [AGENTS.md](../AGENTS.md) | Repository-wide and website roles, authorization, preservation and release requirements |
| [GPT_Instructions.txt](../GPT_Instructions.txt) | Travel Agent commands and travel research/planning practices |
| [Spreadsheet operating rules](../Travel_Spreadsheet_Operating_Rules.md) | Source inspection, formulas, write/read-back and source-data preparation |
| [Website design rules](website-design-rules.md) | Approved presentation rules and exceptions, applied across all instances |
| [STYLE-GUIDE.md](../website/STYLE-GUIDE.md) | Shared visual tokens and component styling |
| [Documentation guide](README.md) | Feature contracts, architecture and historical references |
| [Shared data ownership](shared-trip-data-architecture.md) | Shared Registry Trips/Users, trip boundaries and migration evidence |
| [Release handover](release-handover-contract.md) | Developer/publisher process, packet v2 and evidence validation |
| [Current status](current-status.md) | Reported implementation and activation boundaries; never permanent permission |

Read repository-wide instructions first, then the relevant scoped contract.
Resolve an apparent conflict in the owning document and update affected summaries
and exports in the same change. Do not maintain an independently editable copy.
Historical proposals/audits record their original evidence; their old blocker or
implementation statements do not override current verified status.

## Data and evidence priority

Leslie explicitly authorised moving the **whole China trip, including its itinerary**,
to D1 on10December2026. This supersedes the older Sheet-owned itinerary boundary
for China only. Preserve the complete source and history, stable identities,
private/public separation and real results; retain the workbook as an archive,
not a second editable authority after verified cutover. No Sheet deletion is
implied. Current Sheets remain authoritative until the reviewed D1 reader/writer
switch and live parity checks complete. Leslie parked discussion/design of the
itinerary editing interface until tomorrow; do not add a new editor tonight.
Other trips retain their existing itinerary authority until separately changed.

Leslie explicitly authorized moving existing shared Registry-owned app metadata
to D1 on8December2026, including Trips, Users, profile-media references and
Service routes after complete live inventory/preservation. All consumers must
switch to one D1 Registry authority with no Sheets fallback after activation;
stable identities, membership, historical records, source pins and permission
boundaries remain protected. Per-trip itinerary remains Sheet-edited; bookings
remain Sheet-owned until their separately authorized and verified D1 cutover.
Leslie subsequently prioritized a bounded D1 quiz question-catalog cutover on
9 December2026. Quiz-only D1 question and participant reads may activate through
their dedicated reviewed flag without claiming that global Registry, profiles,
editors or the broader content consumers have switched. Cold quiz reads and
server scoring must be independent of Google. Legacy question versions and
scores need not be carried forward; no reset is necessary for a loading repair.
See [the quiz catalog cutover](quiz-results-sync.md#d1-question-catalog-cutover).

Registry deletion is not authorized; retain its workbook/tabs as read-only
archives after parity. See [shared data architecture](shared-trip-data-architecture.md).
This authorization is not a claim that the cutover has been activated.
Leslie subsequently explicitly included per-trip Participants membership/order/
participation in D1 alongside shared Users as once-off setup. Preserve stable
IDs, exact ordering and recorded planned/attended/unconfirmed statuses; never
infer attendance from past dates or roster membership. All shared roster readers
(expenses, quiz, votes, profile counts, new-trip setup, build, feed and editor)
must switch to one D1 authority after activation, without duplicate editable
Sheet membership or silent fallback. Preserve accounts/groups/payment contacts,
departed historical members, real results and epoch2. Per-trip manual itinerary
and bookings remain in Sheets. No new UI or participant-tab deletion is implied.

Google Sheets owns prepared trip content used by the renderer and Codex.
App-managed expenses, quiz results and meal votes may use the explicitly
activated D1 service described in [D1 sync](travel-d1-sync.md); source catalogs
and participants remain in Sheets. D1 is not a generic trip-content editor.
Leslie additionally authorized D1 ownership on8December2026 for managed quiz
question/answer/theme catalogs, generated Chinese translations, Mastercard/Visa
rate history and collection, profile-linked preferences, restaurant ballot
options, reading material/guides/background articles and walking estimates Leslie
will not manually edit. Their reviewed authority cutover is pending; this authorization does not
claim activation or permit resetting existing D1 results. Itinerary, bookings,
manually edited source stay in Sheets; existing actual-spending transport follows
the PRISM-direct finance boundary below. Preserve manual translation
and rate overrides; generated translations require source-change invalidation.
Preserve prepared walking estimates, source/evidence and manual exceptions;
recompute only when the meaningful route changes.
Leslie's subsequent explicit all-D1 scope includes prepared weather and live
weather, not only an optional front cache. Persist the latest successful forecast
and provider/location/date/fetchedAt/refreshAfter metadata in D1. Bound revisions,
coalesce refreshes and retain final trip forecasts accurately labelled as
forecasts, never actual observations; do not accumulate endless hourly snapshots.
External weather and card-rate providers remain inputs. No paid provider or new
product feature is authorized. Mastercard/Visa history and scheduled collection,
quiz/readings/generated translations, expense defaults with useful device cache,
and the separately authorized shared Registry are included. D1 owns shared
expense defaults after activation; device cache remains a revision-safe local
replica, not a second authority. Device-only drafts/navigation are not shared
preferences. Existing manual overrides and real D1 results stay protected.
Leslie requires trips to be preserved indefinitely; never delete old trips to
manage quota. Once a trip is complete, stop its weather forecasts and
trip-specific rate collection, including auto-generated pending retries. This
supersedes earlier indefinite post-trip retry requirements; preserve saved
history and immutable expense FX. Standing global MYR daily collection is
separate from trip jobs. Target normal usage around US$5 with bounded refresh
and retry work, no unchanged writes and no routine full-history polling. Billing
alerts and Workers spending limits, where available, require actual verification;
Workers limits do not cap D1 or other products. No billing control is claimed
configured by these instructions. Scope
queries by trip and retain existing asset/PDF storage boundaries; changed weather
or card-rate collection policies require their own scoped decision.
The current migration relocates existing content/state; it does not authorize
new product features, paid providers, offline downloads or a service worker.
PDF storage is architecture discussion only: any future R2 mirror must preserve
Drive originals/access; no PDF copy, deletion or access change is authorized by
that discussion. Existing site images need no migration merely because R2 exists.
The current-status reservation names owner and worker file boundaries. Quiz
runtime acceptance requires independence from Google, including cold requests.

Normal Chat / Travel Agent reconciles current booking confirmations and official
sources into Sheets, verifies writes, and resolves cancellation/supersession.
The evidence ranking in GPT_Instructions.txt applies to that research process;
it does not itself authorize Codex to read Gmail or bypass Sheets with booking
details. Leslie’s authorized `sync email!` workflow also applies within trip
sync when booking/document evidence is relevant, without a separate command.
Follow AGENTS.md and verify the account before use; existing Sheet-write and
publication boundaries still apply.
Codex reports exact trip, record/key, cell and missing/conflicting field.

Actual expenditure is already authoritative in PRISM D1. Leslie explicitly
corrected the architecture: the current travel Finance Sheet query consumes the
PRISM-backed expense export. Remove that Sheets intermediate for the existing
travel spending report through an authorized PRISM API/server-side adapter after
exact parity is verified. Preserve current trip filters, category aggregation,
refunds, gift-card purchase discounts and adjustments. Do not create a second
finance ledger, reconstruct transactions or use Travel shared expenses as its
source. Hotel booking costs remain separate prepared stay data. Until verified
cutover, retain the existing Sheet projection and formulas; preserve the original
Sheet as an archive after parity unless superseded by the explicit deletion authorization below. Never weaken PRISM authentication or expose its
full private ledger through the family-link app. Public output excludes source-only
payment, receipt, loyalty and other private metadata. This explicit direction
supersedes older rules requiring Sheets as the sole finance transport; it does not
change the accounting semantics. Leslie subsequently explicitly authorized deleting
obsolete finance-only tabs across all live registered trip workbooks after exact
PRISM parity, deployed reader cutover and dependency repair. Retain private
before-images and exact sheet-ID/readback receipts; preserve PRISM transactions,
unrelated tabs, bookings and itinerary Dashboards. This supersedes the earlier
retain-finance-tabs requirement only for those verified obsolete tabs. Follow
[the finance cutover contract](travel-finance-prism.md).

## Website write boundaries

| Path | Allowed scope | Activation boundary |
| --- | --- | --- |
| Data feed | Read-only validated public projection | Real Google endpoint, trusted baseline and host/browser verification |
| Quiz service | Server-scored bounded progress/results in activated trip D1 scope; fixed Quiz Results tab before cutover | Explicit migration/activation and acknowledged write/read-back |
| Dinner service | Reversible preferences in activated dinner D1 scope; fixed Dinner Votes tab before cutover | Separate scope; preferences are not bookings |
| Lunch service | Reversible preferences in activated lunch D1 scope; fixed Lunch Votes tab before cutover | Isolated meal profile; never reuse dinner storage |
| Default owner editor | Fixed Schedule Requests review queue | Real Google identities for Leslie/Emily; requests are not applied changes |
| Shared expenses | Activated trip D1 ledger; fixed Shared Expenses tab before cutover; no existing finance-query writes | Family-link service authorized by Leslie; exact history import, revision-safe acknowledgement/read-back; legacy authenticated private service remains separate |
| Optional immediate editor | Narrow coordinated source/history transactions under the scheduling contracts | Existing source/constraint and preservation gates; ordinary edits may use the explicitly authorized family-link deployment without sign-in; administration stays authenticated |

See [quiz sync](quiz-results-sync.md), [food voting](dinner-voting.md),
[default scheduling](schedule-editor.md), [transactions](scheduling-transactions.md)
and [flexible scheduling](scheduling-flexible-source.md). Profile selection is
self-identification, never edit authentication. No generic content/booking/finance
writer is authorized by these service-specific exceptions. Skips affect the
whole group and retain content/history. Fixed commitments and meals are protected.

After D1 activation, legacy result tabs are frozen pre-cutover archives. There
is no automatic ongoing Sheets export. Never resume their writers or fall back
to them without reconciling all later D1 writes. [D1 sync](travel-d1-sync.md) owns
the activation, discovery and preservation contract.

## Instruction distribution and memory

[instruction-manifest.json](instruction-manifest.json) lists the core files in the
commit-bound derived plugin package. Its builder reads the manifest and all files
from the same exact Git commit; historical commits without a manifest retain the
legacy package format. Feature contracts are followed through their links.
Do not mistake generating this package for updating the installed plugin.
Follow [plugin synchronization](travel-rules-sync.md); synchronization remains
pending until read-back and behavioral verification preserve tools and memory.

LEARN! preserves the existing profile/history updater and generated mirrors.
New operating rules also require conflict review in their owning canonical file;
the memory-only workflow does not itself update plugin instructions.

Lunch and dinner preferences may share one Food Votes deployment. Their narrow
fixed-table write contracts and meal identities stay separate; combined hosting
supersedes earlier instructions requiring two Google projects. It does not expand
public write permissions or combine food voting with authenticated scheduling.
