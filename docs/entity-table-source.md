# Entity-table source and cutover

This contract covers the optional `normalized-entity-tables-v1` reader. It is
implemented in PR #11. JP3 and CN4 content uses 104 typed sections across 14 functional
entity tabs through `website/scripts/sheet-source-routing.json` and reviewed Registry
service routes. The verified Google feed, quiz and combined food readers use this
compact authority. Frozen Website Data remains for finance, rollback and any
unverified dependencies; it must not be independently edited or deleted. A tab's
existence never selects a source format. The explicit deployed configuration
selects exactly one content authority per trip. Never silently fall back from a
failed entity read to old JSON, and never maintain both copies independently.

## Where edits belong

For JP3/CN4 content and quiz/food catalog updates, use the logical sections below within the 14 domain tabs in
[the compact layout](compact-trip-layout.md), with no `Migration ` prefix.
For example, Flight Groups and Aircraft Seats are sections in Flights; Stay
Addresses is a section in Stays; Cards and Event Times are sections in Plan.
Checklist Items is in Bookings, Food Meals in Food choices, and Guides in Attractions.
The value-free [Japan](japan-compact-ranges.json) and [China](china-compact-ranges.json)
range audits map every section. Two independent final reads of each trip preserve
all source and public data. On 4 December, the owner registered the deployed feed v6,
quiz v2 and combined Food Votes v1 against reviewed routes. All three byte-bound
package probes matched; both actual trip feeds matched validated revisions, and
quiz/lunch/dinner catalogs matched the current compact source. Each trip currently
has five quiz themes; Japan has one dinner poll, with all other meal polls empty.
No result rows were created. Ordinary supported catalog edits now belong here;
new identities/relationships still require the reviewed structural workflow.
Both Website Data tabs remain frozen for finance, rollback and other unverified
dependencies, not a second editable content owner. Registry Users and Profile media
remain shared across trips. Actual acknowledged saves/read-back, host/browser
refresh, authenticated scheduling and Sites publication remain separate gates.

| Information | Entity owner and columns |
| --- | --- |
| Dates, headings, summaries | Days: Date, Day number, City label, Summary, 标题, 概览 |
| Base itinerary text | Plan: Name, 名称, Note, 备注; stable Event ID and Day ID |
| Curated displayed activity text | Cards: Title, Title (中文), Note, Note (中文), Photo key; retain Source ID/part and parallel group |
| Prepared numeric timing | Event Times: Start/Minutes; Card Timing: Start/Minutes; their separate source identities are not interchangeable |
| Flights and airline check-in URL | Flights: Date, Number, Route, 路线, Time, Scope, Check-in URL |
| Booking reference groups | Flight Groups: Group ID, Flight ID, Booking reference |
| Seats, cabins, e-tickets and portraits | Passengers: Passenger row ID, Participant ID, Cabin, Seat, E-ticket URL, Portrait asset; preserve Flight ID/Group ID |
| Verified aircraft rows | Aircraft Seats: Flight ID, Group order, Seat order, Letter |
| Hotel names, amenities and booking cost | Stays: Hotel name, Display name/显示名称, Currency, Total minor units, Travellers, Nights, amenities |
| Hotel addresses | Stay Addresses: Stay ID, Order, Address |
| Booking checklist and links | Checklist Items: Item row ID, Category, bilingual names/notes, Status, Booking URL and prepared release/deadline fields; Checklist Documents for documents |
| Meals and restaurant preferences | Food Meals, Food Timing, Food Groups and Food Options; preserve separate meal/group/option IDs |
| Connections and hotel returns | Journeys, Journey Legs and Journey Meals; retain day/card anchors |
| Optional source-only scheduling rules | Planning / Schedule fields: immutable Field path and typed Value; emitted only when itineraryRules is prepared, with no change to older manifests |
| Attraction details and photos | Guides and their Gallery, Highlights, Visits, Restaurants, Notes and Sources tables |
| City/topic articles | Reading, Article Notes and Article Sources |
| Quizzes | Quiz Banks, Quiz Questions, Quiz Themes, Quiz Links and Quiz Settings; results remain in the separate Quiz Results service |
| Artwork, maps and weather | Trip Context, Day Context and their explicit Artwork/Map/Weather/Climate tables |
| Asset URLs, bilingual alt text, credit | Media; image files remain in GitHub/site storage |
| Shared names and portraits | Registry Users and Profile media; trip Participants contains references/order/participation only |
| Actual expenditure | Existing finance export: JP3 Finance export!B2 contains the exact query-linked formula previously at Website Data!M20; the compatibility cell remains unchanged; CN4 Website Data!M17 is currently literal JSON and needs its existing Finance Summary binding verified before automatic refresh is claimed |

Headers and executable mappings are the exact field reference. Do not guess
relationships by name. Hidden auxiliary tabs simplify navigation; hiding is not
privacy protection. Source-only metadata, receipt/payment details and private
documents retain their export exclusions. Publish only the validated projection.

Booking Hotel's Dates cell preserves a source date list as one date per line;
legacy scalar text remains scalar. The Stays booking-hotel reference preserves
existing boolean flags as yes/no cells, restoring the boolean on compilation.
These are shared mappings, without trip-specific renderer branches.

The current source layout pins existing entity identities, ordering, joins and
type/presence information. Supported value edits, including adding a previously
missing optional seat or cost, pass through the strict family decoders. Adding
entities, moving an event across days or changing structural relationships needs
a reviewed layout/scheduling migration; raw ID edits are not a scheduling UI.
Real JP3 scheduling availability and transport constraints are not certified by
this content migration. The demo's editor does not write these JP3 tables.

## Prepared trips with unplanned days

A prepared trip may contain verified bookings and optional readings/quizzes while
its daily activities are still unplanned. Explicit day-only source rows retain
the date, number and bilingual day title, with paired blank or bilingual summaries.
They produce empty stop arrays and no placeholder event or clock. Empty route
headers may hold artwork/readings only when the matching base day is also empty.
Partial events and orphan schedules still fail validation. Scheduling stays
unavailable until genuine itinerary constraints are prepared.

Private Drive/Docs booking evidence and checklist confirmation references remain
in the complete source and preservation baseline. Unrestricted public projection
excludes those generic document links and references. The existing explicit
public-flight opt-in continues to govern passenger ticket links and booking codes;
it does not authorize financial metadata or change document sharing permissions.

## Reader and service packages

`workbook-normalized-reader.cjs` resolves every content leaf from current entity
tables, the shared Registry and the separately evaluated original finance query.
`Source layout` (JP3 and CN4) contains structural metadata and unresolved markers,
not cached trip prose, prices or document URLs. Its reviewed digest is pinned in
configuration. Missing/extra tables, unknown fields, hidden fallback content,
unresolved leaves and conflicting field owners fail validation.

Build with Node 24:

```sh
node website/table-feed/build-entities.cjs
```

The bundle builder also parses generated code against the conservative Apps
Script syntax contract: ES2020 without BigInt literals. Numeric separators and
logical assignment are rejected during builds; a Node parse alone is insufficient.
Acorn is a pinned development-only parser, not part of the deployed runtime.
This grammar guard does not certify Google runtime APIs, authorization or deployment.
The entity feed uses Advanced Sheets Values API whole-sheet reads under
`spreadsheets.readonly`; do not use SpreadsheetApp.openById in that read-only
path, because Google requires the write-capable spreadsheet scope for that method.
Result writers keep their separate native Sheets/write permissions.

The ignored `website/table-feed/generated/entities/` directory contains the
read-only feed, separate quiz and combined food packages, with legacy isolated
dinner/lunch variants retained. Keep handlers, properties, fixed result tabs and
histories isolated by service and meal scope. Read-only source access
never authorizes arbitrary trip/booking/finance writes. Catalog saves must retain
fresh fingerprint/membership checks; a time-only scoring cache is insufficient.

## Activation sequence

1. Finish the private source/preservation review at the exact candidate commit.
   Verify the publisher can actually access the evidence. Local Mac paths alone
   do not establish access. Obtain a current complete formula inventory and
   retain the original finance binding.
2. Review `TABLE_TRIPS` with the explicit source format, existing workbook and
   Registry IDs, manifest tab, table prefix, reviewed manifest digest and exact
   finance cell. Keep production configuration unchanged until activation is
   authorized. Preserve the original source and service histories for rollback.
3. In the authorized Google environment deploy the generated handlers. Preserve
   existing Quiz Results, Dinner Votes and Lunch Votes ownership. Initialize the
   feed against its reviewed normalized full-source baseline using the existing
   owner-only setup; never reset preservation state to bypass a rejection.
4. Require independent fresh complete reads, current schema/privacy validation,
   and full-source preservation. The feed additionally rejects populated source
   content loss outside the original actual-finance query. Registry portrait
   projection is separate from original trip media preservation. Failed reads
   keep the last validated response.
5. Verify real Google ACK/read-back, source-change race rejection and four-person
   latency/quota behavior. Test a reversible Sheet-only edit reaching the actual
   host, invalid-source last-good behavior and recovery. Do not equate generated
   runtime simulations with deployed verification.
6. Complete phone/desktop, English/Chinese, light/dark, keyboard and text-reflow
   browser checks. Coordinate source routing, reader and result-service changes
   together. Only then activate the new authority and retire legacy content
   writes. To follow Leslie's instruction to delete copied originals, relocate
   any necessary finance binding without changing its existing query/formulas,
   update its reviewed source layout/configuration, verify evaluated parity, and
   check every service and human-view dependency before deleting the old tab.
   Keep genuine finance records, result histories and rollback evidence. Do not
   leave superseded originals as another independently editable authority.
7. Use the release-handover gate for authorized publication to the existing
   Sites project. Never create a second site or claim active sync from a build.

The main importer/sync command selects both trips’ pinned entity routing by default;
its normalized snapshot contains explicit tables, layout, profiles and evaluated
finance, never an old-content cache. The Google packages support an empty prefix
and a reviewed relocated finance cell. Neither implementation changes an already
deployed Google service by itself. The Google feed/quiz/food readers have now been
upgraded and registered, but neither frozen Website Data tab may be deleted:
finance, rollback and all remaining dependencies need independent verification.
Five dependency-free legacy tabs were
deleted: Website Data Template, Website Guide, Website Days, Website Stops and
the redundant local Trip Registry. Financial source tabs, supplemental planning
and Quiz Results remain intact.

Each trip now has 14 functional data tabs after deleting its 104 superseded
individual tables. Japan has 27 tabs total, China 31 after adding the isolated lunch/dinner result stores (China includes two source-only planning/history tabs). The reviewed Japan compact manifest digest is
`8f0cc42c1c71c0cf1da929cc170349f1daf63e5dff70ae826a138f993762afe7`.
China’s current digest is `3f9d85f96d621e1d6b0d9b7922e7a9ed8f9fb67980411bb0362dcec2c3bf3b4b`.
These pins include the reviewed six-theme quiz migration: only Quiz Themes and
Quiz Links changed. Both feeds accepted the exact private reviews; all prior
questions, fingerprints and saved results remain intact. Temporary staging tabs
were removed after read-back and preservation validation. See
[current status](current-status.md) for preview and publication boundaries.
Node reads complete quoted sheets and Google reads populated bounds; labelled
section parsing preserves strict unknown-field validation and survives row
insertion/section reordering without fixed ranges. Existing entity IDs/joins
still require reviewed structural changes. The deployed feed must migrate its
reviewed baseline before adopting a new manifest; never reset history or bypass
this check. See [the completed compact layout](compact-trip-layout.md).

The owner deployed the reviewed-source-migration reader on 4 December 2026.
CN4's approved revision was copied atomically from temporary staging into the
active sections and Source layout. The deployed reader accepted two complete
source reads against the exact old/new full-source and manifest digests, archived
its original private state and returned the exact reviewed public projection.
Temporary staging tabs were removed. Normal refresh still rejects unreviewed
structural changes; never initialize or reset an existing feed.

The source-only Preferences and Plan history tabs are excluded from the manifest
and public exports. The former retains individual ratings; the latter retains
the original day/route records as immutable evidence. Neither competes with Plan.
The original feed migration did not establish Sites publication, browser QA or
result-service deployment. The later verified quiz/food upgrade is recorded above;
actual result save/read-back and browser/Sites gates remain. Plugin synchronization
remains pending.

## Reusable reviewed revisions

The verified feed v6 package includes `private-source-reviews-v1`; its byte-bound
probe confirms installed code identity, not approval of a future revision. The
prior owner-installed embedded review remains supported. Further reviewed itinerary
revisions use the private-review workflow below rather than their own Code.gs
upload. Ordinary supported, non-destructive value edits keep
using the existing strict refresh path without an approval file.

For a structural or destructive revision, the authorized operator prepares the
exact comparison and its existing user authorization, then places
`table-feed-<slug>-migration-review.json` beside that trip's existing private
feed-state file. This is operational approval evidence, not another trip-data
source. All itinerary content still comes from the active Sheet. The review has
exactly `version`, `trip`, `beforeManifest`, `afterManifest`, `beforeDigest`,
`afterDigest` and `approval`; `version` is 1. An optional `flightAdditions`
list permits explicitly reviewed appended flights only. Each entry contains
exactly `{date,number,digest}`, with the digest covering the complete added
flight. Existing flights must remain an identical ordered prefix, identities
must remain unique, and all nonflight booking data and finance remain exact.
Without this list, the entire bookings object must remain unchanged. This is
a digest-bound migration review, not permission for arbitrary booking edits.

An optional `mediaRemovals` list permits explicitly authorized removals of
existing media objects. It must contain 1–100 unique entries with exactly
`{id,digest}`: the original asset ID and the digest of its complete **before**
image object, including its original attribution. The before object must exist
with that exact digest and its ID must be entirely absent after the migration.
Listing an image cannot authorize changing, replacing or retaining it; unlisted
existing images remain exact. Unknown IDs, duplicate entries, unknown fields,
wrong digests and stale baseline/current-source bindings fail closed. The list
is part of the exact digest-bound private migration review, not a general media
mutation waiver or permission to delete site files. Preserve the original full
source, image metadata, rights/credits and user authorization privately with the
existing review/state archives before adoption; do not erase historical evidence.

The ordinary itinerary comparator does not inventory unreferenced image objects;
this explicit list supplies only their narrowly scoped deletion authorization.
Removing active photo/gallery references or other itinerary/guide content still
requires every ordinary exact preservation decision in `approval.changes`. The
media list never substitutes for those decisions, waives schema/privacy checks
or authorizes unrelated booking/finance changes. Source saved, reader package
reviewed/deployed, private archive verified and migration accepted remain separate
steps; do not apply a source deletion before the installed reader supports it.

The approval has exactly
`beforeDigest`, `afterDigest`, `approvedBy`, `approvedAt` and `changes`, with unique
`{id,reason}` decisions bound to the actual comparison. Never generate an approval
merely by reading the current Sheet or invent an authorization.

The reader discovers the folder from existing state. It requires one matching
review file, PRIVATE sharing, the same individual owner for state/folder/review,
and no other editors on those resources. Shared-drive ownership or collaborative
approval editing is not supported by this path. File IDs are never public and
there is no public migration-write endpoint or extra OAuth scope. The publisher
must establish actual private-folder access; a local path is not a transfer.

The reader validates two independent complete source reads against the review's
exact before/after content and manifest digests, protects bookings, actual finance
and every unlisted existing media object, and enforces the scoped preservation
approval. Equal manifest
digests are allowed for reviewed content-only changes. Pending reviews leave the
old state intact while the source still matches the before version. Changed
reviews, duplicate filenames, wrong owners and stale baseline digests fail closed.

Before changing configuration/state, it rereads approval authority/content and
archives both the original full state and approval in the private folder. A
per-trip applied-review fingerprint prevents replay and allows subsequent routine
refreshes while the consumed review remains in place. A caught write failure
restores configuration, state and the previous fingerprint. Process termination
across separate Drive/property writes still requires operator diagnosis; do not
claim those APIs provide an atomic transaction or reset state to recover.

For the next revision replace the pending review with a freshly reviewed exact
comparison, retain all existing private archives, and update only the active
Sheet source. The normal feed request applies a matching review under the same
script lock. Google permission behavior, actual archive/read-back and host/browser
refresh must be verified after deployment. This mechanism does not activate
authenticated scheduling, result writers or Sites publication.

## Registry-driven trip registration

The entity-feed package includes owner-only `registerPreparedTrips()` and
`installTripRegistration()`. After one installation, adding a prepared compact
trip requires no per-trip code edits or pasted workbook/baseline file IDs:

1. Prepare the trip workbook and its normal row in shared Registry `Trips`.
   The Registry remains the single workbook mapping; use a stable trip slug.
2. Complete the independent source/schema/privacy/preservation review. Place its
   reviewed full-source baseline in the existing Restricted feed folder as
   `<slug>-baseline.json`. Baseline preparation/upload is still a separate
   operator/developer responsibility; the scanner never approves current source
   against itself or uploads files automatically.
3. The owner can run `registerPreparedTrips()` immediately. After running
   `installTripRegistration()` once, a 15-minute owner trigger does this scan.
   It discovers workbook IDs from Registry rows and baseline file IDs by name.

For an existing initialized installation, Registry and private folder IDs are
recovered from its saved configuration/state file parents. Initial installation
still needs that shared context once; automatic discovery cannot create account
access. Update the generated code and manifest, run `installTripRegistration()`
and authorize the added `script.scriptapp` scope. Keep Sheets scope read-only;
retain all existing properties, baselines, result histories and state files.
Redeploy the existing web app as a new version to expose the updated code.

Each new connection requires a matching reviewed manifest/workbook/source digest,
two complete fresh validated reads, and a final Registry mapping check under the
feed lock. Missing baselines report `awaiting_reviewed_baseline`; duplicate
filenames, public files, invalid source or changed existing mappings block safely.
Existing connections report `already_connected` and retain their state/history.
A failed properties write can leave an unreferenced Restricted state file; it is
not a new active connection and is not grounds to reset existing state.
The trigger reports safe status codes, never booking/source contents. There is
no public registration HTTP route. Execution quotas/latency still need actual
Google verification; the 15-minute interval is a trigger request, not a deadline.

Registration does not publish a trip, configure website endpoint fields, migrate
quiz/food writers or enable itinerary editing. Those service and host checks
remain separate. Generated-handler tests establish code behavior; they do not
prove that an owner installed the trigger or deployed the new version.
