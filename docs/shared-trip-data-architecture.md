# Shared app workbook and per-trip workbooks

Leslie's requested architecture: shared metadata covers more than one trip,
while each trip has its own workbook. This is the target source model, not a
claim that the current importer, services or prototype already implement it.

## Shared app workbook

Extend the existing Trip Registry workbook rather than create a second live
registry. Inspect existing tables and preserve their records before any migration.

| Table | Authoritative data |
| --- | --- |
| Trip Registry | One main table for every past/current/upcoming trip: stable identity, bilingual names, workbook/page references, generated date/status summaries and retained historical month/planner fields |
| Users | Stable user ID, bilingual display name and portrait asset reference |
| Profile media | Shared portrait asset URL, bilingual alt text, credit and source; image files remain in GitHub/site assets |
| App settings | Site-wide content/settings, such as branding and home-airport identity, where the setting genuinely applies across trips |
| Travel history | User-supplied completed visits, person references and precise supplied geographic granularity; geography files remain assets |
| Schema reference | Generated/reviewed documentation of the GitHub schema contract, not another independently editable schema definition |

Derive trip date ranges and upcoming/current/past classification from canonical
trip dates using the defined trip timezone. Any Registry summary of those dates
is generated/cache metadata, not another editable date source. Move every
existing Past Trips record into this same table without losing its identity,
month or planner reference. Retire the second editable tab only after exact
migration and reader cutover are verified. Existing menu groups may remain
filtered views; they are not separate source tables. Keep website availability
separate from travel status, and never invent exact dates from an old month.
See [the unified Registry contract](registry-trips.md).

Users is a display-profile directory. The private Google-account allowlist and
permission enforcement remain server-owned configuration, separate from public
profile export. A selected person, a name, a portrait or a client-supplied role
never authenticates an editor. No credentials belong in the workbook/export.

## Each trip workbook

| Tables | Authoritative data |
| --- | --- |
| Trip setup, Days, Plan | Trip settings, canonical dates, bilingual headings, flexible event assignment/timing and retained optional/skipped records |
| Trip participants, Groups | References to shared person IDs, trip membership/order and trip-specific groups |
| Places, Reading, Media, Photos | Trip places, prepared guide text, asset references, captions, sources and rights |
| Flights, Flight Groups, Passengers, Stays, Reservations, Documents | Booked clocks, booking identities, passenger assignments, stay costs and document references |
| Dinner Choices, Quiz Questions | Trip-specific preferences/options, question banks, themes and reading references |
| Availability, Travel links | Evidence-backed scheduling constraints and travel allowances |
| Existing finance query | Actual expenditure; original formulas and adjustments remain authoritative |
| Separate service-owned results/history | Quiz results, dinner votes and authenticated reversible scheduling history, under their existing narrow service scopes |

Trip participants contains person references and trip-specific information,
not independently maintained copies of shared display names/portraits. A readable
roster may look those values up. Preserve existing booking passenger names and
booking-specific IDs exactly; they are booking evidence, not duplicate profile
display fields. Use explicit prepared links to the shared person, never infer
identity from matching names.

The [target profile popup](user-profile-standard.md#target-profile-panel) joins
these sources to show the larger portrait, personal quiz results, trips attended
and upcoming trips. Record participation/attendance separately from scheduling:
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

The current dummy workbook is a standalone design demonstration. Its legacy
People table must become a reference-based Participants roster after the shared
Users directory is written and verified. Its local names are not evidence that
the shared source is active. `registry-users.cjs` now validates the shared tables,
joins explicit membership for the preview, and stages a lossless profile move.
The tests establish cross-trip propagation and exact public-output preservation;
they do not establish a completed Google Sheets migration. See
[the Registry users contract](registry-users.md).
Do not register or publish it, migrate live trip data, or duplicate the Registry
merely to demonstrate this architecture. Complete the full trip reader,
source-field preservation and one-authority cutover.
Then verify that fresh Sheet edits render through the existing app, with real
Google/service and browser checks. Keep PR #11 draft and external plugin sync
pending; this design decision authorizes no merge or publication.
