# Shared app workbook and per-trip workbooks

## Authorized Registry move to D1 — 8 December 2026

Leslie explicitly authorized moving the existing shared Registry authority to
D1: Trips, Users, Profile media references, Service routes and all other existing
Registry-owned app metadata discovered in the full live inventory. Preserve
stable trip/person IDs, memberships, past and draft records, source pins, routing,
editor-permission boundaries and image references. Image binaries remain assets.
Per-trip itinerary and bookings remain edited in their existing Sheets.

Leslie additionally explicitly authorized moving per-trip Participants membership,
order and recorded participation to D1 alongside shared Registry Users as existing
once-off trip setup. Preserve stable user/trip IDs, positive ordering and recorded
planned/attended/unconfirmed values; never infer attendance from dates or roster
presence. All expense/quiz/vote/profile-count/new-trip/build/feed/editor roster
readers must use that single D1 authority after activation, with no duplicate
editable Sheet membership or silent Sheet fallback. Preserve existing accounts,
groups, payment contacts, historical departed members, real results and epoch2.
This adds no UI feature and does not authorize deleting Participants tabs.

This supersedes the shared-workbook authority below only after reviewed parity
and activation. Discovery, builds, feed, editor, rates and quiz consumers must
use one D1 Registry authority, with no Sheet fallback after activation. Inventory
and preserve all existing rows, formulas, metadata and consumers first; retain
private before-images and exact activation/readback evidence. Schema-reference
documentation remains governed by the executable GitHub schema contract.
No new admin UI or product feature is implied. Registry workbook/tab deletion
is not authorized: retire its writers and retain it as a read-only archive after
parity. The finance-only deletion authorization does not extend to the Registry.
Main remains sole shared-state writer and publisher. Current activation and
bounded worker reservations are recorded in current-status.md.

Leslie's requested architecture: shared metadata covers more than one trip,
while each trip has its own workbook. This is the target source model, not a
claim that the current importer, services or prototype already implement it.

## Shared app workbook

Extend the existing Trip Registry workbook rather than create a second live
registry. Inspect existing tables and preserve their records before any migration.

| Table | Authoritative data |
| --- | --- |
| Trips | One main table for every past/current/upcoming trip: stable identity, bilingual names, workbook/page references, generated date/status summaries and retained historical month/planner fields |
| Users | Stable user ID, bilingual display name and portrait asset reference |
| Profile media | Shared portrait asset URL, bilingual alt text, credit and source; image files remain in GitHub/site assets |
| App settings | Site-wide content/settings, such as branding and home-airport identity, where the setting genuinely applies across trips |
| Travel history | User-supplied completed visits, person references and precise supplied geographic granularity; geography files remain assets |
| Schema reference | Generated/reviewed documentation of the GitHub schema contract, not another independently editable schema definition |
| Service routes | Reviewed source pins and per-service switches joined to Trips; no duplicate workbook mapping or trip content |

The [Trips contract below](#registry-trips) defines date/status derivation,
compatibility views and migration evidence. The [Users contract](#registry-users)
defines shared display identity and explicit trip membership. Editor permissions
remain server-owned and separate from both public tables.

[Shared service routing](registry-service-routing.md) adds an explicit Registry
mode for website imports, the quiz project and meal-scoped combined Food Votes project. Prepared pins
remain inactive until coordinated review/activation. New-trip discovery in that
mode needs metadata and reviewed source preparation, not per-trip code edits.

## Each trip workbook

| Tables | Authoritative data |
| --- | --- |
| Trip setup, Days, Plan | Trip settings, canonical dates, bilingual headings, flexible event assignment/timing and retained optional/skipped records |
| Participants (before D1 cutover), Groups | Existing person references/membership/order; Participants authority moves to D1 under the explicit authorization above. Existing groups stay preserved. |
| Places, Reading, Media, Photos | Trip places, prepared guide text, asset references, captions, sources and rights |
| Flights, Flight Groups, Passengers, Stays, Reservations, Documents | Booked clocks, booking identities, passenger assignments, stay costs and document references |
| Food shortlist, Food meals; legacy Lunch Choices / Dinner Choices | Reusable restaurant candidates referencing Places, explicit meal participation and retained legacy meal-specific choices/history |
| Quiz Questions | Trip-specific question banks, themes and reading references |
| Availability, Travel links | Evidence-backed scheduling constraints and travel allowances |
| Existing finance query | Actual expenditure; original formulas and adjustments remain authoritative |
| Separate service-owned results/history | Quiz results, dinner votes and authenticated reversible scheduling history, under their existing narrow service scopes |

Restaurant candidates belong to the reusable trip place catalog. Nearby meal
suggestions use a prepared area place and a default inclusive 30-minute one-way
travel limit; sharing a city alone is insufficient. Meal-choice
rows reference the same restaurant across lunches, dinners and dates; not choosing
it once never removes it from later consideration. Keep restaurant details owned
once and existing per-meal ballot histories separate. See
[reusable restaurant shortlist](dinner-voting.md#reusable-restaurant-shortlist).

Participants references the shared directory; names, portraits and booking-name
identity rules are defined once in the [Users contract](#registry-users).

The [target profile popup](user-profile-standard.md#account-chooser-and-profile-details) joins
these sources to show the larger portrait, personal quiz results, trips attended
including upcoming roster memberships, as explicitly requested by Leslie. This
display count does not certify completed travel. Record participation/attendance
separately from scheduling:
an old date and a roster entry alone do not establish that the person attended.
Keep quiz scores and attendance counters derived; do not maintain copies in
Users. Local-only results must remain visibly distinct from acknowledged shared
results, and unprepared data is unknown rather than a fabricated zero.

Trip-specific media remain here; shared portraits belong to the shared profile
source. GitHub/site assets own the image/artwork files. Sheets owns the selecting
references, captions and content metadata. Do not create another asset database
or duplicate shared portrait references across editable rosters.

## Read, edit and migration contract

The generic website loader reads the shared Registry, resolves the selected
trip's source version/workbook, joins its participant references to Users,
validates all sources/references, then builds the shared renderer model. Human
summaries and public JSON derive from those same records. Shared source changes
must invalidate dependent output; unresolved or inconsistent references block
an update while the last validated view remains available.

The website owns presentation and capabilities, not editable trip content.
Permanent rules, executable schemas and validation stay canonical in GitHub.
Generated exports and caches are read-only; they do not become competing sources.
Actual expenditure is never reconstructed from hotel booking totals or emails.

Website and Sheets scheduling controls must share the authenticated coordinator,
history, conflict checks and Undo. Independent raw owner grid edits are not made
atomic by ScriptLock; maintenance coordination remains required. Master profile
editing and trip scheduling are separate write scopes.

The dummy is a standalone design demonstration. Its Participants already joins
Registry Users; People remains only a hidden legacy human-display cache. That
cache's automatic derivation and production-reader cutover remain pending. The
validated join and staging preserve public output and unrelated media; synthetic
tests establish neither Google activation nor live profile propagation.
Do not register or publish it, migrate live trip data, or duplicate the Registry
merely to demonstrate this architecture. Complete the full trip reader,
source-field preservation and one-authority cutover.
Then verify that fresh Sheet edits render through the existing app, with real
Google/service and browser checks. Keep PR #11 draft and external plugin sync
pending; this design decision authorizes no merge or publication.

## Blank new-trip lifecycle

`website/scripts/new-trip-workbook.cjs` prepares the reusable authoring template;
`website/itinerary-editor/NewTrip.gs` exposes its narrow `createTrip` operation
through the existing authenticated editor. This creates a draft workbook, not a
renderable trip or a new website. It needs no new Apps Script project, service
deployment per trip or trip-specific code constant.

Leslie's 4 December request to show PNG7 permits an explicit read-only blank
draft exception: [public draft visibility](cloudflare-pages.md#explicit-blank-draft-visibility).
It projects the actual calendar and approved participants through the shared
renderer, retaining `Record type = draft` and leaving all write services off.
Drafts remain excluded by default; an explicit visibility opt-in is separate
from prepared source enrollment and cannot discard subsequently added content.

1. **Check reader compatibility first.** Before appending any draft to Trips,
   verify that the installed feed, quiz and food Registry readers understand
   `Record type = draft` and exclude it from public menus and automatic service
   discovery. Local parser support alone is insufficient. Drafts still reserve
   their code, slug and workbook identity; they cannot collide with active or
   historical records. Do not append a draft that an installed reader will reject.
2. **Create one blank authoring workbook.** Supply the confirmed bilingual trip
   name, code, slug, date range, timezone, optional flag and participant IDs. The
   template creates Start plus the 14 standard functional tabs, containing 110
   typed logical sections. Only dated Days records and ordered `planned`
   participant references are populated. Cities, meals, flights, hotels, stops,
   guides, quiz questions and asset choices stay unprepared; no dummy itinerary
   is copied. There is no Source layout, reviewed manifest pin, Service routes
   entry, result store or publication route yet. Start is a read-only orientation
   summary, not another metadata or itinerary authority.
3. **Keep identity shared.** Existing participants reference Registry Users.
   Newly supplied people are added there once, with blank portrait references
   until prepared, rather than creating a local People directory. A draft Trips
   row records the new workbook and date summaries/verified UTC boundaries.
   Travel status can be Upcoming, Current or Past independently of draft state;
   dates do not activate the trip or certify attendance.
4. **Prepare and review content.** Normal Chat supplies verified travel content
   in the typed sections; assets remain GitHub files with Sheet references.
   Complete the required bilingual records, daily meals/endpoints and source
   evidence. Codex validates the complete source, builds its Source layout and
   independently reviews the baseline and route pins. Follow the normal
   [source activation sequence](entity-table-source.md#activation-sequence) and
   [service routing contract](registry-service-routing.md#service-routes).
   Changing a draft to an active trip record is part of that coordinated
   enrollment, not a shortcut around review. Do not add a guessed finance query,
   route or source digest merely to make the blank workbook render.
   A calendar with verified bookings and optional background content may activate
   with genuinely unplanned days: retain bilingual day identities and empty stop
   arrays, without invented meals, journeys or appointments. This prepares the
   reader and quiz capabilities; it does not certify a complete itinerary or
   enable scheduling. See [prepared empty days](entity-table-source.md#prepared-trips-with-unplanned-days).
5. **Activate only prepared capabilities.** Reviewed registration enables the
   existing shared services without another per-trip code edit. Result headers
   remain service-owned. Source readiness, actual acknowledged saves/read-back,
   scheduling authentication/constraints and browser checks retain their own
   gates. Building and publishing the existing Sites application is a separate
   release step; a created workbook alone does not add a published page.

Creation checks the actual Google administrator, not the selected public profile,
and accepts only the bounded new-trip specification and explicitly supplied new
users. It does not provide a generic Sheet writer. A durable attempt ID binds
the exact request, reserves the slug and supports safe retries/read-back. Retry
the same unchanged attempt after a confirmed recoverable failure; do not submit
another request to create a replacement workbook. An uncertain create outcome
stops for reconciliation rather than duplicating the workbook or overwriting
newer edits. Existing trips, histories, results and source pins remain untouched.
After a draft is fully committed, an exact retry uses the current valid shared
profiles. Later name or portrait edits are preserved, rather than restored from
the creation request. Unfinished creation retries keep their stricter checks.

Formatting follows the shared palette, readable headers/wrapped text and zero
frozen columns. Collapse Mandarin columns only where all relevant section
headers agree; mixed English/Chinese columns remain visible. Formatting is a
best-effort follow-up, and a successful creation may report `formatting: pending`.
A cosmetic failure must not rerun provisioning or invalidate verified content.
The creator applies these styles through the existing authenticated native
Google service and verifies equivalent whole-sheet protection bounds. A separate
connector's inability to find a newly created file does not invalidate that
successful native creation/read-back or require another workbook.
See [the blank compact template](compact-trip-layout.md#blank-template-for-new-trips).

## Registry trips

Trips is the single editable trip list in the existing shared workbook. Menu
sections and filtered views derive from it, never from another editable owner.

### Human-facing layout

| Column | Meaning |
| --- | --- |
| Trip code | Stable trip code |
| Name (EN), Name (中文) | Bilingual display names |
| Start date, End date | Read-only summaries from canonical per-trip dates |
| Status | Generated Past, Current or Upcoming; Unknown until dates are prepared |
| Website state | Sheet linked or Planner only; separate from travel status and live publication |
| Spreadsheet ID | The trip workbook reference |
| Planner filename | Retained historical planner reference |

Keep supporting Slug, Flag, Time zone, Month and Record type columns to the
right. They preserve routing, identity and existing historical provenance. They
can be grouped/hidden in the human-facing Sheet, without deleting their data.
Record type distinguishes active trip, historical archive and reserved draft;
it is separate from date-derived travel status and website availability.

Dates stay authoritative in each trip workbook. Status is derived in that trip's
timezone: before its first date is Upcoming, its first through last dates are
Current, and the following local day is Past. For China ending 1 January 2027,
the boundary is midnight at the start of 2 January in the trip's timezone.
The reader recalculates status rather than trusting a stale cached label.

Older Past Trips entries establish that travel is historical, but their month
does not establish exact start/end dates. Preserve their month and filename,
leave exact dates blank and keep the historical classification. Do not turn a
month into fabricated first/last travel dates. Historical provenance and website
availability are distinct from itinerary source preparation.

### Implementation and actual migration status

`website/scripts/registry-trips.cjs` implements the unified table reader, timezone
classification, exact legacy-table projection and lossless staging. It reuses
the existing identity validators. Synthetic tests verify all original fields
round-trip, duplicate IDs/codes fail, unknown dates stay Unknown, publication
state is distinct, and the local midnight boundary works correctly.

The production loader still reads two tabs. Its fresh-read digests, source
preservation, public export, archive compatibility, runtime menu and publication
checks need one coordinated source-format switch. A staged reader is not an
activated importer or automatic live refresh. Do not silently reduce the
preservation baseline or drop old records to make the switch pass.

On 3 December 2026 the actual Registry was updated and reread:

- Trips!A1:P6 contains all five original records. F2:G6 are generated status
  and website-availability formulas. D:E are source date summaries; O:P hold
  timezone-tool-verified UTC boundaries. Refresh those together when trip dates change.
- Trip Registry!A2:G150 and Past Trips!A2:G100 are now formula-only projections
  from Trips. Their evaluated content matches the original tables exactly.
  Both compatibility tabs are hidden; the existing production reader is unchanged.
- Website Schema!C4:C5 and A56:C60 document the contracts and UTC diagnostic
  clock. Workbook timezone is UTC, with minute recalculation requested.
- China becomes Past at 2027-01-02 local midnight, independent of publication.
  Historical records retain month/planner provenance without invented dates.

The connector does not accept the attempted tab-index property, so visible tab
order was not changed. Trips is the main editable list; use its direct link:
https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=1638779197

`registry-sheet.cjs` validates the 16-column table, verified UTC boundaries and
compatibility formulas. Private before/after captures establish exact preservation;
they are intentionally excluded from Git. Shared users still require the separate
production-reader cutover. These Sheet changes do not activate live website refresh.

Keep PR #11 draft. This task authorizes no merge, deployment or publication.

## Registry users

### Tables

The shared workbook owns:

| Tab | Columns |
| --- | --- |
| Users | User ID, Name, 姓名, Portrait asset |
| Profile media | Asset ID, URL, Alt, 替代文字, Credit, Source URL |

Before the authorized D1 participant cutover, each trip workbook owns the following
table. After activation D1 owns these same per-trip records; the Sheet is retained
as an archive, not a parallel editable authority:

| Tab | Columns |
| --- | --- |
| Participants | User ID, Order, Participation |

User IDs retain their existing values. Order is a unique positive safe integer.
Participation is explicitly `planned`, `attended` or `unconfirmed`. Do not infer
attendance from past dates. Cancellation/history needs a separate reviewed
contract; never erase membership or booking evidence to fit these three states.

Names and portrait references are edited only in the Registry. Trip-facing
names and portraits are derived read-only views; no manually maintained local
copies. Keep booking-specific passenger names and identities as source evidence
with explicit links to the shared user. Name matching is not identity resolution.

Public display profiles contain no Google identities, editor roles, credentials,
quiz counters or stored attendance totals. Authentication and editor allowlists
remain server-owned. Quiz results/votes remain scoped to their original trip
services; user selection alone grants no write permissions.

### Implemented code

`website/scripts/registry-users.cjs` validates the two shared tables, joins a
trip's stable participant references, and selects only the profiles and assets
that trip uses. Unknown users, invalid ordering, missing portraits, duplicate IDs,
unexpected columns and duplicate local/shared profile authorities fail validation.

`stage(tripTabs)` prepares a read-only migration draft from the existing dummy
layout. It moves the profile fields and portrait media out of the proposed trip
tables and replaces People with reference-only Participants. The shared join
creates a temporary in-memory projection for the legacy prototype reader; it
does not write an editable People table back into the workbook. All original
typed trip values and complete public output must compare equal, apart from
irrelevant keyed-media row order. Gallery and banner references are checked so
moving portraits cannot silently remove unrelated media.

The local preview compiler accepts these shared tables via `sharedProfiles`.
Tests verify one shared-name edit reaching two trip inputs, exact unchanged
public output, retained profile IDs and no export of unrelated directory users.
The production importer/services still require their coordinated cutover.

### Actual shared directory created; reader cutover pending

Later on 3 December, the dummy's four fictional profiles were moved into this
same directory without changing the four original real profiles. The current
tables cover Users!A1:D9 and Profile media!A1:F9: eight records, four real and
four explicitly labelled fictional. The dummy's Participants!A1:C5 references
the fictional IDs; portrait records were removed from its trip Media after
shared read-back. People remains hidden solely for existing human display
formulas. The new dummy reader joins Registry; production readers and that
human cache's automatic derivation remain pending. See [the foundation](trip-table-foundation.md).

On 3 December 2026, Users!A1:D5 and Profile media!A1:F5 were populated in the
existing Registry and read back exactly. The four stable IDs and bilingual names
match both current trip sources. The first four portrait metadata columns match
across both trips. Immutable GitHub asset URLs returned HTTP success; existing
attribution remains unchanged, with no invented photographer/licensing claim.

Users: https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=353394751

Profile media: https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=64972899

The directory is prepared for shared ownership. Existing trip profile fields were
retained until the production importer/services can join Registry users and derive
trip display fields safely. Editing Users does not yet update published profiles.
Do not maintain those copies independently or claim the application cutover is
complete. Next: migrate trip membership to stable references, verify full-source
and public parity, activate the coordinated reader, then retire local profile
copies. No attendance was inferred, no authentication configuration changed and
no trip workbook was edited in this Registry task.

No merge, deployment or publication is authorized by this change. External
Leslie Travel Agent plugin synchronization remains pending and unverified.
