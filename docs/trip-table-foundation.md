# Trip table foundation and dummy integration

The isolated dummy workbook is the first integration target. JP3 and CN4 remain
on their existing `Website Data` reader. PR #11 remains draft. No Google service,
real-trip cutover, merge or Sites publication is established by this work.

## One owner per field

`trip-tables-preview-1` is an explicit demo contract, not a production format.
`trip-template-contract.cjs` publishes its machine-readable ownership table.
The existing Plan, Days, Places, Flights, Flight Groups, Passengers, Stays,
Reservations, Reading, Media, Photos, Groups, Dinner Choices, Quiz Questions,
Documents, Availability, Travel links and Trip setup tables own their prepared
fields. Human summary/booking/check tabs are views, never independent sources.

Registry Users and Profile media own names and portraits. The dummy Participants
contains only User ID, order and an explicit participation state. The website
joins those records in memory; unrelated Registry profiles never enter its feed.
The hidden dummy People tab is still a legacy display cache for existing Sheet
formulas. It is ignored by the new website reader, but its human-facing formulas
are not yet connected to Registry. Do not independently edit that cache or claim
that this remaining display-view cutover has happened.

Place coordinates owns latitude/longitude, evidence status and evidence URL.
The dummy's coordinates are explicitly fictional; they are not travel research.
Plan origins retains each stable Event ID's original Day ID. Reordering or moving
an event must not rewrite its original reference. It does not enable scheduling.

Backup options is an optional separate attraction pool. Places owns each name and
city once; the pool owns stable Option/Place IDs, candidate From/Until day IDs,
visit minutes, indoor/outdoor/mixed setting, bilingual notes, evidence status and
source URL. Candidate days must remain within the place's city and do not certify
opening hours or scheduling feasibility. Duplicate places already retained in Plan
(including skipped/optional/deferred events) are rejected. A collapsed section
shows applicable choices outside the timeline; they do not enter active route
maps or add time slots. No promotion/swap control or write-back is enabled.
Future selection must retain displaced originals and check hours, transfers,
meals, hotel endpoints, fixed bookings and reversible scheduling history.

Trip setup accepts optional `Data feed endpoint`, `Quiz results endpoint` and
`Dinner votes endpoint` settings, each containing an actually verified deployment
URL. Absent/blank settings leave the corresponding service disabled. Unknown
settings fail. Never insert a placeholder URL or reuse a quiz endpoint for dinner
or content. Editor configuration is deliberately not exposed by this contract.

## Shared compilation and rendering

`compile-trip-workbook.cjs` is pure: preview packaging and Google adapters use the
same schema/export/compiler. Stays derive costs using currency precision and
render prepared check-in/check-out clocks. Room counts remain source-only.
Prepared dinner choices use the existing shared ballot with stable Choice IDs;
renaming a restaurant does not change vote identity. The dinner event stays in
source accounting without a duplicate timeline card.

The overview route sketch derives active places, dates and hotel nights from
Plan, Places, coordinates and Stays. Links use prepared Travel links; straight
connectors are explicitly schematic, unverified links dashed. Skipped/deferred
visits do not count as active visits. A conventional north-up street basemap uses the existing licensed OpenStreetMap
tiles, with blue water, zoom controls and attribution. Numbered controls and
readable place buttons open a prepared day rather than overlapping long labels.
Map-load failures retain the place buttons. It does not rotate, scrape Google
tiles or claim verified navigation. A transport-mode legend remains unfinished;
the dummy coordinates remain explicitly fictional.

The pending overview update removes the inset caption and displays prepared HSR,
ferry and other transport modes in its legend and on route lines. Derived city
connections use matching journey legs or an unambiguous prepared intercity mode;
unknown modes remain generic. Explicit `overview.routeMap` links own prepared
summary connections; daily-map points stay on their day instead of being added
as overview dots. Unverified geometry stays dashed, with a distinct ferry pattern.
This renderer/source update remains pending the next requested publication batch.

The top-bar profile opens only the account chooser. Name rows select an
account; their separate portrait buttons close it and open a larger portrait
and current-trip quiz summary in a details dialog. Portraits elsewhere open
that dialog without switching accounts. Scores explicitly distinguish this
browser from acknowledged shared results. Attendance and cross-trip statistics
remain unavailable, rather than invented. Guest gets no personal counters.
This still grants no authentication or scheduling permission.

## Verified Sheet changes on 3 December 2026

Existing Registry: `10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M`.
Dummy: `1pdTdGp4cdbzhH67KXUbftrlMc6hicQmrEswirOH86sU`.

| Workbook | Range/change | Verification |
| --- | --- | --- |
| Registry | Users!A1:D9; Profile media!A1:F9 | Four original real profiles preserved, four fictional demo profiles/portraits added; exact read-back |
| Registry | Users/Profile media A6:A9 notes | Explicit fictional-demo labels |
| Registry | Website Schema!A61:C65 | New preview, stay-clock, dinner-identity, route-sketch and origin rules; reread exactly; A1:C59 preserved (C60 is the volatile diagnostic clock) |
| Dummy | Participants!A1:C5 | Reference-only roster, exact read-back |
| Dummy | Media!A1:F15 | Shared portraits moved to Registry; trip media retained, unused cells cleared |
| Dummy | People tab hidden; A1 note | Retained legacy Sheet display cache, ignored by new reader |
| Dummy | Trip setup!B7:C7 | Explicit preview source version and boundary |
| Dummy | Place coordinates!A1:E6 | Five synthetic locations, header note, frozen header and readable widths; exact values read back |
| Dummy | Plan origins!A1:B38 | All 37 Event IDs and their original days; verified against a fresh unchanged Plan read |
| Dummy | Places!A14:I17; Backup options!A1:J5 | Four explicitly fictional choices, bilingual notes, visit lengths and candidate days; original Places/Plan retained |
| Registry | Website Schema!A66:C67 | Backup pool contract and rendering/preservation boundaries |

Two later independent complete reads of all 28 dummy tabs and the Registry profile
directory matched in authoritative/public revisions. The comparison against the
retained pre-extension private source passed with all 37 events, 3 flights,
10 passenger rows, 2 stays, 7 articles, 60 questions and 2 ballots retained.
Schema and public privacy checks passed. This is dummy-source evidence, not
real-trip release evidence, a live Google endpoint or browser QA.

The backup extension adds the 29th dummy tab. Its paired full reads preserve all
37 Plan events, 3 flights, 10 passenger rows, 2 stays, 7 articles, 60 questions
and both ballots against the retained pre-extension source. Backup options are
source records, not a renderer fallback; editing their prepared Sheet fields
changes the next compiled snapshot. Automatic refresh remains inactive.

The refreshed local snapshot is http://127.0.0.1:8082/demo/ . It deliberately
states that live sync is absent. Refreshing that static page alone does not read
Sheets. The new service package is described in [activation](table-feed-activation.md).

## Remaining gates in order

1. Resolve the Registry-derived human roster view without an editable duplicate.
2. Activate the dummy feed and separate results adapters using real Google
   deployment and identities; verify acknowledged writes and a genuine Sheet
   edit reaching two browser sessions, including failure/recovery.
3. Review the route sketch/profile panel on phone/desktop, both languages and
   themes, keyboard and enlarged text. This session's browser policy is blocked;
   VM markup checks are not visual evidence.
4. Finish all real-trip column mappings (private metadata, optional/deferred
   plans, rich guides, journeys, galleries, booking names and finance query),
   configurable groups/timezones and scheduling coordination. No omission is
   an acceptable migration strategy.
5. Trial-migrate one real trip using fresh evaluated paired reads, complete
   private/public parity, reviewed baseline and rollback; then the second.

Keep restricted-access review paused and external plugin synchronization pending.


## Lunch preference extension

The optional Lunch Choices tab uses the same eight columns as Dinner Choices;
column A is a Places lookup, while its stable event/place/choice references own
data. The dummy adds three fictional choices to Day 2's existing 12:15–13:45 lunch.
Plan, dinner choices and all 37 events remain retained. The compiler binds the
shared Food choices poll to the original lunch stop, keeping its timeline position
and additional content. Source/schema ranges: dummy Lunch Choices!A1:H4 and shared
Website Schema!A68:C70. This is the 30th dummy tab.

Lunch preferences are isolated from dinner votes, even for identical restaurants
and people on the same date. Generated lunch/dinner projects reuse one codebase
with fixed profile-specific writers; no new Google endpoint or website is activated.
See the meal polling contract in dinner-voting.md. Current real trips stay on their
existing reader until migration and browser/deployment gates pass.

## Flight services follow-up — 3 December 2026

The dummy now has 31 tabs. Flight services!A1:B4 adds a stable Flight ID → Check-in
URL source for all three fictional flights, with explicit example-domain demo
links. Writes were reread and the shared compiler/feed validates references and
HTTPS destinations. Flight data, Plan, bookings and finance are unchanged by this
new optional table. Other preview tabs retain their previous capture timestamp;
this narrow read-back is not a fresh paired full-workbook release read.

JP3 and CN4 Website Data!M5 now include prepared official airline checkInUrl values
on each existing flight; all other booking fields matched exactly on read-back.
Website Schema!A71:C73 documents the URL, independent link/tick actions and local
completion scope; A68:C70 was preserved. No PDF or Drive permission was changed.
The link/compact-row implementation remains in draft PR #11, with Google runtime
activation and rendered browser verification still separate.


## Scheduling rehearsal source — 3 December 2026

The dummy now has 35 tabs. Schedule days!A1:E5, Schedule policy!A1:B4 and
Schedule followers!A1:C4 were added and reread exactly. Availability!A1:J41 and
Travel links!A1:G289 were prepared as explicitly fictional scheduling constraints
and reread, including both paginated travel fragments. Existing Plan and original
booking/content tables were not changed by this preparation. The earlier
unverified dummy constraint examples were replaced by synthetic examples, never
promoted to researched evidence. Source snapshots stay private.

The actual demo page has the [normalized rehearsal editor](schedule-editor.md#normalized-dummy-editor--3-december-2026).
It applies changes only to the loopback server's temporary preview. Google saving,
automatic source refresh and browser verification are not active. The existing
separate authenticated editor bundle now supports the normalized Plan source;
activation requires the documented identity/protection/write/readback gates.
Do not migrate or publish the dummy as a consequence of a successful rehearsal.

The corrected meal rule keeps lunch and dinner at 90 minutes initially but allows user-selected shorter or longer durations. Availability uses a positive technical minimum, with no 45-minute floor or mandatory exception evidence. Meal exceptions retains optional source context only. Schedule followers stores the gap after dinner ends; changing duration moves the return accordingly. Shared Website Schema!A74:C77 documents scheduling/migration boundaries. Real-trip constraints and Plan values remain unchanged.

Two final independent evaluated reads of all 35 dummy tabs and the shared profile directory matched. Current schema, public privacy and source-preservation checks passed against the pre-scheduling capture, retaining all 37 events and 60 questions. Plan values stayed exactly unchanged. The source evidence is private; this is not Google-service activation or browser QA.
