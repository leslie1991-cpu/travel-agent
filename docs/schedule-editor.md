# Itinerary scheduling editor

## Narrow native D1 scheduling scope

The native route is separately gated from read-only whole-trip D1 authority.
Deployment-owned `TRIP_SCHEDULE_D1` has the exact shape
`{v:1,trips:{example:{mode:"active",ids:["example-attraction"]}},historicalTrips:["example"]}`.
Missing configuration leaves writes inactive. Each active trip must also have
native runtime authority and an explicit nonempty target allowlist. An inactive
write scope retains its historical trip entry; disabling new writes must not
invalidate retained scheduling history.

Extended sync discovery advertises only the selected target IDs and same-origin
`/api/trips/<trip>/schedule` endpoint. This deployment scope does not establish
source readiness: the typed service must independently validate current prepared
constraints, trusted family actor, immutable base and operation, and coherent
source/catalog authority. No profile selection, browser-supplied source packet,
review hash or private owner token establishes scheduling permission. Normal
runtime GETs and discovery remain read-only. The browser POST must carry its
exact same-origin Origin header; missing/null/cross-origin requests are rejected.
Full time/day/reorder editing is
separate from this narrow skip/same-slot restore path. Route tests alone do not
prove service activation, acknowledged saves or browser interaction.

The typed POST accepts exactly
`{v:1,trip,attempt,base:{revision,version,publicDigest},operation:{id,kind}}`,
where `kind` is `skip` or `restore` to the same retained timed slot. It accepts
one action, never a packet, inverse, actor, target time, profile credential or
asserted review. The server derives the family actor and current private source,
then runs the constrained planner and preserves managed manual values through
the existing merge. Source, catalog, provenance and binding commit together in
one native D1 transaction. Every acknowledgement checks the current active
Registry routing and coherent source/catalog in a combined snapshot. Private
owner writes continue to require their separate external evidence and review;
family scheduling records honestly identify machine scheduling provenance.

The browser persists one immutable attempt before explicit Refresh, then stores
its matching acknowledgement before fetching the confirming native runtime.
It clears the draft only after exact source identity and held-slot state agree.
Lost responses retry the same committed attempt; a different command under that
committed ID conflicts. A constrained unchanged no-op performs zero writes and
does not create a durable attempt receipt. Unsupported old timing, untimed or
multi-stop drafts remain intact. Background refresh never submits edits; equal
status retains its existing live-announcement node. A verified external restore
or timing change retires stale confirmed gap metadata while keeping pending
drafts. A typed conflict triggers a fresh verified runtime read and offers an
explicit **Use latest shared itinerary** action. That action reads again, then
archives the exact immutable attempt and observed source in the same local v1
outbox before clearing its overlay. It sends no edit and does not assert that
the earlier save failed: a committed save may have been superseded. Storage,
cross-tab or read failures retain the active attempt. Kept records are available
under Details, capped at 20 without automatic pruning. This describes
implementation, not deployment or browser verification.

## Local drafts and explicit batch sync — 7 December 2026

Leslie replaced per-click Google saves with local-first editing. Pencil opens a
native in-page popup synchronously; Save, × and Revert update the browser's draft
immediately without loading Google or creating a Sheet transaction. Drafts retain
stable IDs and the original public scheduling values for each touched stop.
× retains the card at its effective date/start/duration with a dotted outline
and faded content. Its visible slot is an available gap: do not shift neighboring
stops or extend earlier ones automatically. The icon-only Revert restores that
same card at its held slot, with a solid outline and full opacity, including any
prior local time edit. Keep a translated accessible label and tooltip.
Source-skipped backups without an assigned slot remain untimed on Revert; the
pencil assigns their time. Assigning time to an originally skipped visit uses a
complete targeted restore. Names, content, bookings, fixed
commitments and editing scope remain unchanged.

Held slots are durable, device-local presentation metadata, separate from the
narrow Google operations and conflict-check originals. Acknowledged skip plus
validated feed clears pending operations but retains its held gap on that device
through reload. Other devices see the authoritative skipped record without this
local slot history. Remote active restore or changed skipped source timing clears
stale held metadata, using its acknowledged source scheduling values as an anchor. Undo and
Discard preserve confirmed gap metadata; malformed storage remains recoverable.
Older v1 pending skips recover the effective slot from their existing original
and pre-skip undo operation when available; never invent a slot for an untimed
backup.

The existing Refresh icon syncs the completed batch. Ordinary page load, popup
close, focus, connectivity and background feed refresh never send draft writes.
Local storage must succeed before a draft is shown as saved; pending drafts
survive reload and project over a separate verified public base. New verified
feed content can update unrelated fields without silently dropping local edits.
Affected journey content remains an explicitly labelled previous-route reference;
stale journey/hotel-arrival clocks and route directions are withheld until sync.
Journey meals remain on their dates and are retained when an anchor moves/skips.

Refresh persists one immutable attempt, then opens the existing family iframe in
batch mode. The nonce-bound parent command carries only supported narrow
operations and each touched stop's original date/start/duration/skipped/untimed
state. The bridge compares those originals against a fresh authoritative editor
model before creating a transaction. A mismatch retains local edits and performs
no save. Unrelated newer changes survive through the fresh private revision and
the normal whole-plan validator. All existing protections, constraints, atomic
source/history writes, durable outbox and exact-retry rules remain mandatory.
Private constraints and source revisions are not local draft authority.

A pending attempt freezes further local editing. Timeout/reload retries the same
attempt/body; no new transaction is generated to resolve an uncertain save.
Recovery Details opens the same iframe in its existing in-page dialog, preserving
its authenticated message channel and outbox. A coordinator-confirmed cancellation
with no committed save unlocks the retained local edits; a subsequent Refresh
uses a new attempt. Unknown or committed outcomes keep their original recovery.
Acknowledgement plus a fresh editor reread exposes the expected public revision.
The parent clears only the acknowledged draft after the normal validated feed
confirms its saved state. Until then, local operations remain durable. No Google
login or separate tab is added. Actual activation and publication are tracked in
[current status](current-status.md); older per-click descriptions below are
historical behavior superseded by this contract.

If a saved draft's stop or destination day becomes unavailable, loading remains
usable and retains the draft with a visible explanation and Undo/Discard. It
does not pretend the unsupported move was displayed or send a new batch until
that draft is resolved. Returning an unchanged feed response can confirm the
already-validated base after acknowledgement; the local overlay never counts as
source confirmation.

The local popup uses a narrow shared form with Start and Duration (min), optional
start-time suggestions in a closed disclosure, and a primary Save beside Cancel.
Suggestions follow the edited time. Keep actions outside the scrolling form body
and size the dialog against the visual viewport when the keyboard opens. Initial
focus belongs on the title, avoiding an unsolicited phone keyboard. A valid
selection has no generic planning status; list actual missing travel legs in its
own compact disclosure. Keep explicit shortening/shift choices and every changed
stop visible before Save, with availability/conflict/storage failures attached to
the form. Sync/recovery iframes retain their separate layout.

## Local city options and connected changes — 7 December 2026

The pencil offers prepared days and nearby free times instead of a calendar.
Source windows define when each city is reachable, including arrival processing,
hotel access and the departure-transfer phase. A city name on a day heading is
not an availability rule. Flexible visits may cross days only within their own
prepared windows; meals and rest stay on their day, and fixed arrangements remain
locked. A day appears when a current gap fits; local skips and moves immediately
change the available gaps.

Prepare every flexible visit against all eligible dates in its city's stay,
intersected with that visit's own availability and travel constraints. Its
original itinerary date alone must not restrict it to that day. Check both move
directions across the whole city; enabling another date for one attraction does
not establish that its neighbors have the same capability. Meals, rest and fixed
arrangements retain their separate restrictions.

When a typed delay clashes with a later stop, offer explicit alternatives:
shorten this visit to its prepared minimum or shift the affected following stops.
Preview every changed start and duration before Save. Use free gaps first and
stop propagation as soon as a gap absorbs the delay. Preserve following visit,
meal and rest durations; never silently shorten them or shift a fixed commitment.
Every moved stop must still fit its own prepared city/service window. Block the
chain at a fixed stop or invalid window and retain any feasible shorter option.
Independent party branches require separate planning rather than an inferred
cross-branch cascade.

A connected proposal is one atomic device save and one Undo step. Cancel and
preview never change the draft. Reload retains the complete chosen batch;
explicit Refresh uses the existing whole-plan server validator and conflict
checks before any Sheet write. Known prepared travel allowances remain protected.
Keep a selected stop's prepared approach when moving it. An onward allowance
belongs to its original directed pair; a different predecessor creates an unknown
leg with a visible planning warning, rather than inheriting another journey's time.
Unknown travel stays unknown, with planning uncertainty; do not turn every idle
gap into a fabricated travel buffer or claim these options are verified routes.

The build reads existing editor metadata once and publishes a strict public
allowlist of stop IDs, editability, kinds, minimum durations and date/time windows.
Private revisions, actor details, history and source rules are excluded. The
client preloads that file and computes options locally. It checks record identity
against its verified public base; local projections and ordinary timing edits do
not change the rule authority. A missing or incompatible options file disables
new timing saves with an explanation while preserving existing device edits.
Authoritative validation remains mandatory on Refresh.

## Family-link editing — 5 December 2026

Leslie explicitly removed Google sign-in for ordinary itinerary editing. Everyone
with the family editor link may make the same supported time/day/skip/restore
changes. This supersedes the owner-only requirement for those actions; it does
not enable general content editing, trip creation, enrollment or administration.
Leslie reaffirmed on 6 December that this access stays open until she explicitly
asks to gate it again; do not add an automatic expiry or restore sign-in on a
timer.

On 6 December Leslie clarified the interaction: the pencil opens a compact popup
inside the trip page, without Google sign-in or a separate tab/window. The shared
website dialog embeds the existing family editor with `embed=1`; only that family
HTML response permits framing. The owner route keeps its existing authentication
and framing defaults. Closing the popup refreshes the normal validated feed and
restores focus. Opening/closing performs no schedule write. Embedded mode retains
save acknowledgements, the durable outbox, exact retries and Undo; unavailable
browser storage continues to block saving safely.

The following per-click behavior is historical; the local-draft contract above
supersedes its save timing, card position and held-slot Revert behavior.
Leslie subsequently clarified that attraction × saves a skip directly. Keep the
retained card with a dotted border and slightly faded content, plus a visible
Revert action. Revert brings back that same visit as unscheduled, without an
active time; the pencil explicitly assigns a checked day/time. Reference timing
remains available privately for history and Undo.
These explicit button presses authorize their save without another confirmation.
The embedded family client accepts only a nonce-bound command from its exact
allowed top-level parent. GET/iframe load remains read-only. Preserve outbox and
same-request recovery; show the skipped/restored state only from the validated
feed after a committed save and fresh editor reread. Never use latest/global Undo
for a card's Revert or silently assign a time.

The pencil renders a compact native form synchronously from the current public
card, before Google responds. Those fields are an unsaved draft. A hidden embedded
family bridge independently loads fresh source/history, checks the chosen time
in the background and enables Save only for that exact checked draft. Public page
data cannot authorize a save. Input edits invalidate prior checks immediately;
late responses cannot re-enable Save. Skipped/unscheduled cards start with no time.
Fresh metadata preserves edits already typed while it loads. Meals/rest keep their
day; fixed records remain read-only. Optional native time suggestions come from
validated availability. Source-bound revision checks and normal save constraints
still run, and the same iframe retains acknowledged history, Undo and exact retry.
A slow/legacy service offers the existing editor without starting a write; an
uncertain write always keeps the original iframe/outbox. Pinned previews cannot
save through the native bridge because they cannot refresh authoritative changes.

Availability enumerates only starts within each complete source window and day,
then prunes guaranteed same-lane overlaps. Every surviving start still runs the
full constraint/route/endpoint checks. Keep exact choice/warning parity with the
exhaustive implementation, including planning and parallel branches; do not cache
source data or replace fresh validation at save.

The separate family package runs as the deployment owner with anonymous access,
in the existing editor project so both deployments share ScriptLock and history.
The original authenticated deployment remains the administration route. Build
`family-package.cjs --output <private-directory>` after `build.cjs`; upload only
its Code, ImmediateEditor and manifest into a separate version/deployment, then
restore the authenticated project head. Never copy private setup bindings into
the family version. Its six public functions expose only HTTP handlers and
get/choices/save/cancel scheduling RPCs; direct calls validate and sanitize errors.

`FAMILY_EDITOR_WRITE_TRIPS` is an explicit array of enabled supported trip slugs.
Existing immediate activation, constraints, protection and source checks remain
mandatory. The server derives `digest({trip,kind:'family-link',v:1})`; anonymous
changes are shared-family edits, never attributed to Leslie or a selected profile.
`FAMILY_EDITOR_HISTORY_TRIPS` separately authorizes that actor for historical
replay in editor/feed/quiz/food. Install reader support and this history scope in
all four services before the first shared edit. Retain historical authorization
when disabling future writes. Native Sheet protection editors remain Google
accounts; anonymous visitors receive no Sheet access. The existing coordinator
still controls atomic writes, conflict detection, retries, fixed bookings, meals,
endpoints and Undo. The Sheet-owned editor endpoint selects the family deployment.

Older authenticated-only descriptions below document the retained owner route.
Actual deployed versions and verification are recorded in current status.


The approved product target is updated by
[low-friction travel changes](low-friction-operations.md#approved-synchronization-target--not-implemented-by-this-document):
Leslie and Emily can apply valid scheduling changes immediately, including
reversible skips for the whole group. The legacy/default service writes requests
only. The subsequent build adds an optional same-day direct-save mode with
atomic source/history writes and Undo, described in
[scheduling transactions](scheduling-transactions.md). It remains disabled;
real-trip source preparation, Google activation and browser checks are pending.
Production skip/day moves are not implemented by that narrower mode.

Leslie's approved scope is **time and day changes for individual existing
stops**, with constraints. Names, descriptions, photos, booking information and
other content stay fixed. This supersedes the earlier suggestion to expose
editable names/notes. Whole-day swaps and adding/deleting visits are outside
this editor's scope.

## Latest target and local interaction review

Meal timing follows [the canonical daily meal rule](itinerary-flow-review.md#daily-lunch-and-dinner): every day retains lunch and dinner, normally sit-down. Both default to 90 minutes; users may shorten or lengthen either without special exception evidence or an arbitrary 45-minute minimum. Shorter durations receive nonblocking guidance beside the input. Genuine prepared bookings, service windows, travel buffers and hotel/airport endpoints still constrain changes. Dinner return follows the meal's end plus the source-owned gap, so changing its duration updates return timing together, with Undo. The normalized dummy supports this through the shared adapter; actual Google activation and save evidence belong in [current status](current-status.md).

Leslie wants genuine constrained scheduling from either Sheets or the app,
editing the same authoritative records. A request queue alone does not meet
that target. The latest arrival-day example adds **Skip** and **Move** for
flexible sightseeing, plus longer hotel rest. Flights, booked trains and
essential airport/hotel/station transfers remain fixed. Names, descriptions,
photos and booking information remain immutable. Skipping must preserve the
stop and its content in a compact dotted card, with an explicit skipped state
and a reversible action; it is not deletion. Moving must preserve its identity
and offer only days still within that city's stay, with sufficient verified
opening/visit and connecting-travel time around fixed commitments and meals.
Unknown constraints block application in verified mode. Leslie’s 5 December
clarification also authorizes explicit planning mode: finishing early or skipping
a visit must allow a retained optional attraction to be added into spare time.
Show specific opening/travel uncertainty at the affected item or actual edit
validation; do not repeat a blanket planning disclaimer across day/About views.
Estimates never claim verified feasibility. Known closures, activity overlap, fixed bookings/essential transfers,
same-day meals and hotel/airport endpoints remain protected; Undo is retained.
See [planning constraints](scheduling-flexible-source.md#explicit-planning-mode).

Moving works in both directions: an energetic traveller can bring a later
day's flexible sightseeing into today under the same constraints. The local
review's **Bring tomorrow forward** example starts with sightseeing genuinely
on Day 2. While reviewing Day 1, **From later days** offers **Move to this day**
and a checked time choice. It never silently adds a second visit. The original
day retains a dotted moved reference, and Undo restores the previous plan.
Unavailable earlier slots remain blocked, including unknown opening/route
constraints, insufficient time after arrival/rest, and meal or booking conflicts.

The local-only `/schedule-playground/` review demonstrates those interactions
using the shared application timeline, icons, type tokens and attraction card.
It labels all times, city boundaries and travel allowances as **illustrative**;
the real Sanfang Qixiang itinerary is not changed. It supports skip, restore,
Undo, same-day delay, cross-day move, hotel rest, and English/Chinese and
light/dark toggles. A moved card leaves a dotted reference on its original day.
The example is in memory only, resets on reload and has no network/storage or
Google write capability. The owner request service and public site are unchanged.

```sh
node website/scripts/preview-schedule-playground.cjs /private/preview/schedule-playground/index.html
node website/tests/test-schedule-playground.cjs
```

Review the interaction before expanding the production source schema or
replacing the queue-only service. Production direct-save still needs explicit
stable stop/city/stay identities, sourced availability and route constraints,
authenticated narrow writes, fresh-source concurrency checks, preserved skip
records, relocation of all bilingual overlays and journeys, and full reread,
schema/privacy/preservation/flow validation on both affected days. Both Sheets
and app edits must use the same source, with no parallel travel database. No
prototype result establishes real route feasibility or Google activation.
Browser QA is pending because the existing session browser block remains in
force; synthetic controller tests and source design checks do not replace it.

Editable attraction cards use two compact icon buttons inside the top-right
card border: pencil for
changing day/time and × for skipping. A skipped card replaces × with Restore.
Keep translated action/stop labels and tooltips. Buttons are siblings of the
disclosure, never interactive controls nested in its summary. Position both
against the card-only frame, not the outer timeline wrapper or its time label.
Use an 8px inset, 32px transparent circular targets and 16px glyphs; reserve
heading space for the actual one/two controls. Keep focus rings inside the card,
retain the photo/description and disclosure affordance, and
avoid a redundant bottom action row. This remains a local interaction review.

## Optional attractions can be added back

Leslie explicitly requires existing optional/backup attractions, including South
Putuo Temple, to remain available through an Add to day / 加入当天 action.
An optional record marked skipped is retained content, not a deleted attraction.
Reuse its stable identity and the authenticated restore/move path rather than
creating a second visit or another optional-attraction database. Offer a target
day and time within the prepared city/stay/availability constraints; for an
original-day restore, offer its retained slot only if still valid. Check adjacent
travel, lunch/dinner, fixed bookings and required reservations before saving.
Show a specific missing constraint or conflict when a slot cannot be established;
never fabricate availability or claim an unchecked slot is safe. Return the
attraction to the optional set when removed and preserve notes, photos, guides,
map links and history. Undo reverses the actual accepted source transaction.

This is part of the required real-trip editor integration. A visible label,
local mock, pending request or source-only skipped flag does not establish a
working Add to day action. Until Google activation and real save/read-back pass,
report the action as unavailable rather than claiming that optional content is
usable simply because it remains stored.

The authenticated editor now implements this popup and complete-target restore
in local code. Read-only choices for coordinated compact sources use the same
whole-plan constraints and prepared replacement journeys as Apply, with fresh
source revision and protection checks before and after reading. Missing route
templates or conflicts yield no offered slot; available times never grant write
authority. This support does not activate a trip or supply missing source facts.

## Default review-request editor

The owner-only editor submits date/start/duration **requests**, not automatic
itinerary changes. Requests go to the fixed `Schedule Requests` tab in the
existing registered trip workbook. This is a review queue, not a second travel
database. Its legacy adapter reads `Website Data`; active compact trips retain
their reviewed source routing and cannot fall back to that legacy writer.
The separately activated normalized demo uses Plan through its own adapter.
Direct, unconstrained day moves
are deliberately not implemented: moving a card can invalidate its incoming
and outgoing transport, hotel context, meals, opening hours and reservations.
The existing source has no comprehensive machine-readable availability/route
constraint model. A valid clock sequence alone cannot prove a feasible trip.

The UI shows immutable stop information, the existing trip dates, start and
duration. It offers a before/after review and labels the saved result
`pending_review`. Booked-flight cards, split overlays, duplicate identities,
missing prepared activity timing and trips without the planned timing policy
are read-only. It never changes a hotel, booking, finance formula, attraction,
document, map or either language's source text.

Same-day proposals run the exact existing importer, source/public schema,
public privacy projection, full-source preservation and chronology validators.
Cross-day proposals validate the current source and request shape and remain
pending route review; **no cross-day candidate is represented as validated or
applied**. Neither kind is automatically applied. Every pending request also
needs opening-hour and fixed-booking review. Nothing is published automatically.

## Separation and authentication

Deploy this as a **separate Google-authenticated Apps Script project**. Never add itinerary
writes to the public quiz service or replace its existing deployment. Use Google
sign-in, signed-in `ANYONE` access and `USER_ACCESSING` execution. Every RPC
independently checks matching active/effective identities against the private
`EDITOR_EDITORS` array (one or two lowercase Google account emails). Blank,
nonallowlisted, mismatched or malformed configurations fail closed. The legacy
`EDITOR_OWNER` remains a one-account fallback only when the new property is absent. Self-selected quiz
names are never authentication. There are no browser OAuth tokens, app secrets,
third-party services or new trip workbooks.

`EDITOR_TRIPS` enables reviewed slugs only. Each request resolves the current
workbook through the existing Trip Registry; the browser cannot supply workbook
IDs, ranges, source values or arbitrary JSON paths. The default review-request path can write only
the fixed request tab, with RAW literal values, a script lock, request IDs,
idempotency hashes, limits and exact read-back. That queue path never writes the source; the separately gated immediate
coordinator below has its own narrow transaction contract. Google manual edits are not serialized by a script lock; the final
source reread detects changes during proposal validation, and source revisions
must be checked again before applying a request. A network failure can leave
a saved request: inspect the request ID/history before retrying.

Prepared Stop IDs in K are preferred. For legacy rows without them, review
requests use an exact SHA-256-derived key from immutable bilingual source
content, excluding clocks and dates. This key is not written back as a source
ID. Changed content invalidates the reference; duplicate keys are read-only.
It does not permit fuzzy matching, title-based replacement or silent relocation.

## Build and owner setup

The public static website still has no npm runtime dependency. The editor build
alone uses pinned `core-js-pure` (MIT) for standards URL support on Google V8.
It bundles the **unchanged repository validators**, controlled assert/path/hash
adapters, and the reviewed local asset-path manifest. The manifest verifies
known asset paths; stored raster bytes remain a Node release-check obligation.
No real source data or credentials enter the generated code. Rebuild the editor
after schema, validation, policy or artwork changes; there is no runtime GitHub
code download. `generated/` and `node_modules/` are ignored.

```sh
cd website/itinerary-editor
npm ci --ignore-scripts --no-fund --no-audit
node build.cjs
```

1. Reuse the existing separate editor Apps Script project and stable deployment.
   Use the authorized official upload/deployment connection; do not ask for another
   manual code copy when that connection works. Create a separate project only for
   a genuinely new installation. Never overwrite the quiz project.
2. Enable the Google Sheets API service (v4) in Services. With a standard Cloud
   project, enable the corresponding Google Sheets API there too.
3. Upload the complete freshly generated package, including the enrollment,
   activation and source adapters, or use its syntax-checked consolidated Code.gs
   package. Preserve the existing manifest, properties and private state unless a
   reviewed change explicitly updates them. Never retain duplicate modules beside
   consolidated code. Keep `URL-LICENSE.txt` with the distributed package.
4. Under Project Settings → Script Properties set:
   - `EDITOR_EDITORS`: the configured authorized Google accounts, one or two,
     privately. Leslie alone is configured for now; Emily requires her supplied
     address and her own verified login before being added. Do not put emails in
     trip content or public output.
   - `EDITOR_TRIPS`: reviewed canonical Registry slugs only; registration does not
     by itself enable immediate saving.
   - `EDITOR_PUBLIC_FLIGHT_DETAILS`: `true` only for the existing authorized
     public names/seats/references/ticket scope. All other exclusions remain.
5. Deploy → New deployment → Web app. Execute as **User accessing the web app**;
   access **Anyone with a Google account** if the account supports this setting.
   Server allowlist checks remain mandatory. Verify each configured allowed account
   and a denied account before enabling the source URL. Each allowed accessing user
   needs legitimate workbook access and authorizes the stated scopes. If Google
   cannot supply reliable matching identities, keep this deployment disabled.
6. Open the stable `/exec?trip=<canonical Registry slug>` URL. Test first against
   an owner's synthetic workbook registered in an isolated test Registry build.
   Verify a real save/read-back and same-ID retry there. Check signed-out and
   different-account access are denied; no `Website Data` cells may change.
7. Only after these checks, narrow-merge the deployed `/exec` URL into the
   authoritative Services section (`overview.scheduleEditor.endpoint`) and reread
   it. Do not write a second editable legacy Website Data copy. Do not add a placeholder endpoint or private owner email to source data.
   Eligible widgets show only inset pencil and × icons at the top right.
   Meals/rest show a pencil only; skipped attractions retain Add to day through
   a pencil with a translated accessible label. No separate day/About editing
   button. The server still enforces the selected deployment’s access contract.

These setup instructions do not establish deployment or activated Google access.
Current Registry/Schema access must work; the editor fails closed if it does not.
Do not report activation from Node mocks or a localhost preview.

## Review and apply a request

Read the current Registry, Schema, full Website Data (evaluated values) and
Schedule Requests. Keep all snapshots and review outputs private. A read-only
triage command checks current-source conflicts and same-day timing candidates:

```sh
node website/scripts/review-schedule-requests.cjs cn4 \
  /private/current-cn4-rows.json /private/current-request-rows.json \
  /private/schedule-review.json --include-public-flight-details
```

It does not write Sheets, produce an approved cross-day patch or mark requests
applied. It outputs required checks, affected timing cells, conflicts and
requested moves. Original private values are not printed. Its timing candidate
is evidence for review, not permission to apply.

For each requested stop, verify its exact identity/current day and the requested
day. Preserve all fixed bookings, minimum visit durations, optional branches,
closure/entry constraints and every visit. Verify the predecessor → stop →
successor journeys on **both affected days**, lunch/dinner, luggage and the
night's hotel, or destination airport for arrival/departure. No home ↔ Changi
transfers. Do not guess an opening hour, service or travel time. If a constraint
is unknown, keep the request pending and report it.

For an approved, feasible request, prepare a narrow fresh-source merge with
the existing data workflow. Rebind source order/IDs and journey anchors, move
all associated overlays/guides/photos/schedules and estimates, and update all
clock representations together. Preserve the information itself in both
languages. Date-specific titles/artwork/weather/reading and hotel context need
review rather than blindly following the moved card. Never remove information
to make a candidate validate. Run strict full-source preservation/privacy,
schema and flow checks, write narrowly, reread, and only then record the
request's applied state/evidence. A revision conflict stays pending.

The next validated Sheets build renders the applied source. Production still
requires fresh release reads, browser QA and explicit Work Chat publication.

## Verification and preview

`test-itinerary-editor.cjs` is part of the Node 24 suite. It covers immutable
content, strict scheduling payloads, fixed-flight locks, missing/duplicate
identity behavior, chronology, independent edits and same-field conflicts,
privacy/preservation, Apps Script URL-less validator parity, authenticated
queue-only writes, idempotency, locking and read-back with synthetic data.
It does not prove real Google authentication, routing or browser layout.

```sh
node website/scripts/preview-schedule-editor.cjs /private/preview/index.html
```

This synthetic UI preview has no Google connection or saves. Review at mobile
and desktop widths, with keyboard and both system themes. Actual browser QA is
still required; do not bypass a browser policy block.

Shared Schema documentation pending access: add an owner-scheduling entry
describing optional `overview.scheduleEditor: {endpoint}` (stable deployed
Google Apps Script HTTPS `/exec` URL only), owner-only request writes, immutable
content, and review-before-application. Never overwrite existing Schema rows.
External plugin rule synchronization remains pending until independently verified.

### Day chooser popup

The local scheduling playground opens day/time choices in a compact native modal
from the attraction’s Change action or Move to this day. It does not insert a
chooser above the timeline. Keep unavailable days and their reasons visible,
focus within the modal, and Cancel/Escape reversible without changes. Cancellation
returns focus to the originating action; a successful adjustment closes the popup
and retains Undo. Invalid adjustments remain open with feedback inside the popup.
This changes only the synthetic local review, not real itinerary editing or Sheets
synchronization. Real-browser keyboard and responsive review remain required.

### Flexible dinner example

In the local arrival-day example, use dinner’s pencil to set 19:00, then the
attraction’s pencil to set 17:00. Hotel rest can then extend to 16:30. Moving
dinner automatically moves the 30-minute return journey and the arrival at the
same hotel (20:00 departure, 20:30 arrival in this example). A single Undo restores
all three dinner/return/hotel times together. Dinner cannot be skipped or moved
to another day. A later attraction still needs its full visit and travel buffers.

All availability is synthetic: the example attraction window now extends to
19:30, dinner service finishes by 21:00, and hotel arrival is limited to 22:00.
These are review constraints, not verified Sanfang Qixiang or restaurant hours.
Unknown meal constraints, conflicting fixed commitments, shorter travel buffers
and out-of-city moves remain blocked. Flights, booked trains and essential
transfers are unchanged. No real trip data, source schema or Google writes change.


Dinner is a daily meal obligation, not a sightseeing stop to postpone to tomorrow. “Dinner near hotel” may change time within its own day when verified constraints allow; never offer cross-day moves or skipping the meal. Use a time-only editor without a date chooser. Keep restaurant preference voting separate from meal scheduling and preserve the return journey and overnight hotel endpoint.

## Constraint preparation status

The [strict source-only constraint contract](scheduling-constraint-contract.md)
and pure scheduling engine are now implemented. Editor models report missing
IDs, unique route bindings and constraints, plus remaining source transaction
work. The kernel's plans do not bypass the queue or mutate source. Do not claim
that day moves, group skips or Undo are live until the production source adapter,
write coordination, history/read-back and source/rendering gates are implemented.

## Normalized dummy editor — 3 December 2026

The earlier `/demo/` review used a loopback rehearsal editor, rather than sending
people to the separate playground. Pencil and skip/restore actions belong to
the shared card identity; meal and hotel-rest edits expose same-day timing only.
The popup labels its fictional constraints and **Apply to preview** operation.
**Save to Sheets** is disabled until the authenticated Google service is activated.
In that separate rehearsal, changes live only in the server's memory, survive page reload while it
runs, and reset when it restarts. They are never represented as Sheet writes or
as another authoritative trip store. Display profiles do not grant permissions.

Run against a private evaluated dummy source capture containing the prepared
scheduling tables:

```sh
node website/scripts/serve-schedule-demo.cjs /private/dummy-source.json
```

The server binds only `127.0.0.1:8082`; POST operations require the matching Host,
Origin and session token. It uses the same kernel, normalized Plan adapter and
transaction coordinator as the generated Google package. It validates the whole
plan before applying preview changes and supports exact-ID retries and Undo.
Phone/desktop visual and keyboard review remain pending under the browser block.

`table-schedule.cjs` binds the normalized Plan to the existing kernel. Its revision
includes canonical trip dependencies and joined profiles, excluding retrieval
clocks and derived view caches. It writes only Plan day/start/duration/state/order,
retains original-day references, names, bilingual content and every source record,
locks flights/transfers/check-out/split-party events, protects daily meals and
keeps rest on its day. Prepared dinner followers move the hotel return together.
Missing links, invalid windows, overlaps, expired constraints and conflicts fail.
Whole-group flexible attractions may skip/restore or move in either direction
inside their prepared city/stay windows. Backup promotion is still not implemented.

Three readable source tabs complement the existing Availability and Travel links:

| Tab | Columns |
| --- | --- |
| Meal exceptions (optional source) | Event ID, Reason, 原因, Evidence status, Source URL |
| Schedule days | Day ID, Start, End, Start place, End place |
| Schedule policy | Setting, Value: Evidence, Verified at, Valid until |
| Schedule followers | Event ID, Follows, Gap minutes |

The dummy's Evidence value is explicitly `synthetic-demo`; availability and route
rows are `synthetic`. The preparation timestamp is not a claim of researched
opening hours. Synthetic windows expire after seven days and never activate a
real trip. Only same-day dinner → hotel-return followers are supported; arbitrary
follower graphs or inferred real-trip constraints are rejected.

The existing separate Google-authenticated editor package includes the normalized
and compact adapters, `Enrollment.gs` and `Activation.gs`. The reviewed demo setup
uses the authenticated HTTP actions documented below. It supersedes recommending
`setupImmediateScheduling_('demo')`: that underscore-suffixed function remains a
legacy internal operator helper, not the new enrollment or retry path.

The new path binds the existing synthetic workbook and Registry through a private,
independently reviewed `editorEnrollmentConfig_()`. It accepts no caller-selected
workbook, source revision, editor list, public-flight policy or approval. Only the
configured administrator may configure, prepare or activate `demo`. Ordinary
editor authorization alone does not grant those setup powers. Real trips cannot
be enabled through these demo actions.

Use the same bounded attempt ID for the reviewed setup stages:

1. `configureDemo` installs only the trusted demo mapping and trip registration,
   an explicit disabled demo entry in `EDITOR_IMMEDIATE_TRIPS`, coordinator-only
   grid policy and `EDITOR_DEMO_PUBLIC_FLIGHT_DETAILS`. Existing unrelated mappings,
   switches and histories remain intact; conflicting state fails closed. The
   demo's explicit flight policy does not widen real-trip export permission.
2. `prepareDemo` verifies the exact reviewed source twice and creates the fixed
   Schedule History headers and whole-sheet protections together in one Sheets
   batch. It protects Plan, Days, Availability, Travel links, scheduling tabs,
   optional Meal exceptions and Schedule History. A pending receipt precedes the
   batch; a retry verifies the same artifact identities before acknowledging it.
   Existing unrecognized history or protections block setup; they are never reset.
3. `activateDemo` rechecks readiness under the same coordinator lock, then enables
   only demo and records a committed activation receipt. The master switch, exact
   per-trip map and committed receipt must all agree on every demo RPC. A pending
   receipt or partially written properties cannot grant editing. Retry the exact
   interrupted stage and attempt; never clear receipts to make setup succeed.

Generated tests establish these contracts with synthetic I/O. They do not establish
that this package was deployed, authorized or used for a real Google save. Keep
actual deployment, owner consent, Sheet read-back, browser/host refresh and
publication evidence separate in [current status](current-status.md). Raw owner
grid edits still require maintenance coordination. The public quiz, food and
read-only feed services receive no itinerary write powers.

### Authenticated structured HTTP transport

The separate editor also accepts `doPost` JSON requests. It calls `editorOwner_()`
before parsing an action or reading source, using Google's actual active/effective
identity. It requires `application/json`, version 1, exact known fields and bounded
payloads (32,768 characters, 65,536 UTF-8 bytes and at most 100 time/skip/restore
operations). A body-supplied identity, workbook, range or approval is rejected.
It does not replace the existing `google.script.run` interface.

- `getEditor` and `choices` take `{v:1, action, trip}` and read the separately
  activated immediate model. These actions do not expose the review-request queue.
  Choices are prepared windows; save still validates the complete route.
- `apply` and `undo` take `{v:1, action, request}` with the unchanged immediate
  transaction envelope (`v`, `trip`, `attempt`, `before`, `action`). They call the
  same locked coordinator, journal, protection and read-back checks as the UI.
- `timeChoices` takes `{v:1, action, request:{v:1,trip:"demo",before,id,minutes}}`
  and calls `getImmediateChoices`. It checks the actual loaded source revision
  and whole-plan slots under the coordinator lock, then repeats the source read
  before replying. It writes neither source nor history.
- `getDemoSnapshot` takes `{v:1, action, request:{v:1,trip:"demo"}}` and returns
  the validated synthetic-demo public snapshot described below, without a write.
- `configureDemo`, `prepareDemo` and `activateDemo` take only
  `{v:1, action, request:{v:1, trip:"demo", attempt}}`; the additional administrator
  and trusted private binding checks above are mandatory.

Replies use `{v:1, ok, result}` or fixed error codes, without raw Google/source
errors, emails, tokens or stacks. An unsuccessful write response can follow a
commit: retain the exact request ID/body for retry and require the coordinator's
acknowledgement before clearing it. A transport success is not proof of a save.
Owner-consent failures on the authenticated administration route remain authorization failures. The explicitly authorized family deployment above has its own anonymous access contract. For official OAuth command-line tests,
follow Google's ContentService redirect to its expected content host using GET;
never forward a bearer credential across origins. This tests authenticated
backend behavior, not browser layout, CSP, sign-in interaction or a published app.

Lunch and dinner both default to 90 minutes and may be shortened or lengthened without special exception evidence or a blanket 45-minute floor. Shorter meals receive nonblocking guidance. Positive whole-minute durations, actual source windows, travel, fixed commitments and daily meals/endpoints remain checked. Schedule followers store a gap after the meal ends, so duration changes also move the return. Source Plan defaults remain unchanged until an edit is applied.

### Restored day-and-time chooser

The normalized dummy reuses the earlier playground interaction: labelled day
radio rows with current-day context, unavailable-day reasons and a dropdown of
checked start times. Exact minute entry remains available through Another time;
it is accepted only when it belongs to the checked set. Duration remains editable,
including one minute for lunch/dinner. Changing duration refreshes the choices.
The historical loopback rehearsal uses its read-only local choices endpoint;
the signed Google editor instead uses authenticated `getImmediateChoices` with
the loaded source revision. Both check the same full daily meal/travel/endpoint
rules as the adapter's Apply path. Empty, stale or failed responses cannot enable
saving. A late response cannot replace a newer selection or reopened editor.
An explicit save rechecks the complete source through the existing coordinator;
opening a link, choosing a time or cancelling never saves.

The user selected the actual earlier `/schedule-playground/` popup as the visual
baseline: 460px maximum width, 16px radius, restrained shadow/blurred backdrop,
Move/Change time heading, explanatory note, plain day radio rows inside a rounded
fieldset and compact Apply/Cancel actions. Keep the duration field and checked
minute entry, but do not replace this baseline with tinted day tiles or inactive
save actions. The temporary rehearsal labels its local-only scope; the authenticated
editor uses its real save acknowledgement and unchanged outbox/history behavior.
Changes to this design apply to the normalized demo's shared editor.

### Signed per-stop links and read-only demo refresh

The dummy's optional `Trip setup` setting **Schedule editor endpoint** compiles
to `overview.scheduleEditor.endpoint`. It must be the existing Google Apps Script
HTTPS `/exec` URL. The source owns this setting; a preview runner may verify it
against the reviewed deployment but cannot override it with another authority.
Eligible timeline cards expose inset pencil and attraction-only skip/restore
links. Fixed arrangements receive no editing tools; meal/rest changes remain on
their existing day. A link opens the signed Google editor with `trip`, stable
`stop`, `intent` and `lang` parameters. GET only selects the stop and opens the
review popup. The family site's direct ×/Revert buttons follow the explicit-click
rule above; standalone editor controls retain explicit save and all normal checks.

`DemoSnapshot.gs` authenticates before caller input and again under the same
ScriptLock used by scheduling. It checks the activated demo/protection guard,
reads canonical source, runs the original compiler and public projection, then
rechecks identity, guard and the actual source digest before replying. A changed
source fails closed. The response contains only public site data and a strictly
bounded public schedule model, with no raw tables, actor keys or private history.
This runtime consistency read is not paired fresh release evidence.

`serve-google-demo.cjs` is a separate read-only loopback bridge. Its private runner
supplies the authenticated snapshot reader; OAuth credentials never reach HTML
or browser code. It has no itinerary write proxy or rehearsal Apply endpoint.
Snapshot GETs require the exact loopback Host, same-origin Origin/Referer and an
ephemeral custom-header token; it emits no CORS permission. Reads are serialized,
bounded and validated before the shared renderer receives them.

The browser opens Google links for writes and refreshes this public snapshot on
return/focus, visibility and a one-minute interval. It retains the selected day,
scroll position and open disclosures, defers changes while a dialog is open,
rejects older checked timestamps starting from the initial page, and clears stale
deferred updates after Undo or failures. Rendering failures restore the last good
state. Refresh errors use the existing feed status. Node/VM tests cover these
contracts; real Google deployment, save/read-back, browser interaction and Sites
publication remain separate evidence in current status.

## Contained transport meals remain read-only

A source-prepared contained meal and its fixed transport cannot be edited, skipped or rescheduled through family requests, choices or trusted Undo. Other meals retain existing behavior. This source-only binding adds no public fields, request fields or writer scope. China native readers must be compatible before a separate reviewed source migration; this code does not update Google readers, JP3/PNG7 sources or activation configuration. A whole-day candidate must preserve every identity, booking, meal, hotel endpoint and source/history before any new date can become editable.
