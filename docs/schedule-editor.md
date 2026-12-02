# Owner scheduling editor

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

Meal timing follows [the canonical daily meal rule](itinerary-flow-review.md#daily-lunch-and-dinner): every day retains lunch and dinner, normally sit-down. Lunch defaults to 90 minutes; proposals must flag a shorter allowance and its constraint, or a longer 2–3-hour suggestion and its available gap, with travel/access buffers intact. A quick/takeaway lunch is a rare exception for an unavoidable short break. Unbooked dinner should move later by default when needed. The target is a coordinated proposal for rest, activities, meals and the return/hotel-arrival times, applied together with Undo, bounded by genuine fixed commitments and verified service/route constraints. The local fixture now allows same-day unbooked dinner shifts and moves the return journey and hotel arrival together. It retains lunch as a fixed prototype anchor; broader coordinated rest/activity/meal proposals and direct Sheets saving are not active yet.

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
Unknown constraints block application rather than suggesting a feasible slot.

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
node website/scripts/test-schedule-playground.cjs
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

Editable attraction cards use two compact top-right icon buttons: pencil for
changing day/time and × for skipping. A skipped card replaces × with Restore.
Keep translated action/stop labels and tooltips. Buttons are siblings of the
disclosure, never interactive controls nested in its summary. Reserve heading
space for them, retain the photo/description and disclosure affordance, and
avoid a redundant bottom action row. This remains a local interaction review.

## Current implementation and boundary

The owner-only editor submits date/start/duration **requests**, not automatic
itinerary changes. Requests go to the fixed `Schedule Requests` tab in the
existing registered trip workbook. This is a review queue, not a second travel
database. `Website Data` remains authoritative. Direct, unconstrained day moves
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
IDs, ranges, source values or arbitrary JSON paths. The service can write only
the fixed request tab, with RAW literal values, a script lock, request IDs,
idempotency hashes, limits and exact read-back. The source itself is never
written. Google manual edits are not serialized by a script lock; the final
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

1. In the owner's Google account, create a separate Apps Script project. Do not
   open or overwrite the quiz project's code.
2. Enable the Google Sheets API service (v4) in Services. With a standard Cloud
   project, enable the corresponding Google Sheets API there too.
3. Copy `generated/Code.gs`, `generated/Validators.gs`, `generated/Editor.html`
   and `generated/appsscript.json` into matching project files. Keep
   `generated/URL-LICENSE.txt` with the distributed build as its MIT notice.
4. Under Project Settings → Script Properties set:
   - `EDITOR_EDITORS`: JSON array of Leslie's and Emily's exact lowercase Google
     account emails (private). Do not put these in Website Data or public output.
   - `EDITOR_TRIPS`: `["jp3","cn4"]`, after verifying both Registry mappings.
   - `EDITOR_PUBLIC_FLIGHT_DETAILS`: `true` only for the existing authorized
     public names/seats/references/ticket scope. All other exclusions remain.
5. Deploy → New deployment → Web app. Execute as **User accessing the web app**;
   access **Anyone with a Google account** if the account supports this setting.
   Server allowlist checks remain mandatory. Verify both allowed accounts and a
   denied account before enabling the source URL. Each allowed accessing user
   needs legitimate workbook access and authorizes the stated scopes. If Google
   cannot supply reliable matching identities, keep this deployment disabled.
6. Open the stable `/exec?trip=cn4` and `/exec?trip=jp3` URLs. Test first against
   an owner's synthetic workbook registered in an isolated test Registry build.
   Verify a real save/read-back and same-ID retry there. Check signed-out and
   different-account access are denied; no `Website Data` cells may change.
7. Only after these checks, narrow-merge the deployed `/exec` URL into the
   existing Website Data `overview.scheduleEditor.endpoint` object and reread
   it. Do not add a placeholder endpoint or private owner email to source data.
   The shared About view then provides a bilingual **Adjust schedule**
   link. A visible URL is not an access control; server authentication is.

This repository does not deploy Apps Script or activate Google access. Current
Registry/Schema access must work; the editor fails closed if it does not.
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
