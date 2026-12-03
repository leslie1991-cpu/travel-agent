# Workbook redesign before integration

Leslie authorized the populated Sheet prototype and subsequent integration work.
Sheets owns editable content; GitHub owns application capabilities, canonical
rules and image/artwork files. Sheet asset references select those hosted files.
Human summaries and machine exports derive from the same authoritative tables.
Do not maintain a second editable machine copy or introduce per-trip code.

## Prototype available for inspection

The synthetic prototype is inside the existing JP3 workbook, under tabs prefixed
`Prototype `. The connector supports adding tabs but not creating a blank
workbook; no real trip was copied into a new file. Start at
[Prototype Start](https://docs.google.com/spreadsheets/d/1KDUMYhCdXH_TZcFh26K7lDmqotShaoU0DR3Kr9QCixo/edit#gid=1597856681)
and inspect
[Prototype Plan](https://docs.google.com/spreadsheets/d/1KDUMYhCdXH_TZcFh26K7lDmqotShaoU0DR3Kr9QCixo/edit#gid=764418775).
These tabs are not read by the registered trip importer or any deployed service.
They do not replace Website Data or activate runtime synchronization.

Four fictional days demonstrate arrival, a relaxed sightseeing day, split-party
activities with shared meals, and departure. All 25 events have stable IDs;
optional and skipped events remain present. Ordinary Plan date assignment and
times are owned once. Fixed flight events reference Flights; their Plan place,
start and duration cells are empty. The prototype reader derives their clocks
from the booking record. The Summary derives names, dates and departure clocks
with live Sheet formulas rather than another maintained value.
Stays accepts a readable original-currency booking amount; the reader derives
safe integer minor units using that currency's precision and nights from dates.
Tests cover SGD, JPY and a three-decimal currency without a universal divisor.

The 15 editable tables are Days, Plan, Places, Flights, Flight Groups,
Passengers, Stays, Reservations, Reading, Media, Photos, Participants,
Dinner Choices, Quiz Questions and Documents. Start, Summary and Validation
are instructions/generated views. Plan has dropdowns for its references, kind,
party and state; Reservations has a yes/no required-booking dropdown.

Only synthetic examples are in these tabs. Example-domain photo, map and
booking URLs are illustrative, not verified live links. There is one quiz
question to review its editing structure, not a replacement for existing quiz
banks or the six-theme target. A participant label is not Google authentication. Parent/couple
party labels are prototype fixtures, not the final configurable membership model.

## Exact writes and checks — 3 December

| New JP3 tab | Entered range |
| --- | --- |
| Prototype Start | A1:B17 |
| Prototype Summary | A1:I2; A2 formula spills into 25 event rows |
| Prototype Days | A1:H5 |
| Prototype Plan | A1:L26 |
| Prototype Places | A1:I9 |
| Prototype Flights | A1:G3 |
| Prototype Flight Groups | A1:C3 |
| Prototype Passengers | A1:E9 |
| Prototype Stays | A1:K2 |
| Prototype Reservations | A1:I2 |
| Prototype Reading | A1:H2 |
| Prototype Media | A1:F4 |
| Prototype Photos | A1:E4 |
| Prototype Participants | A1:D5 |
| Prototype Dinner Choices | A1:G3 |
| Prototype Quiz Questions | A1:P2 |
| Prototype Documents | A1:D1 |
| Prototype Validation | A1:B10 |

All 18 tabs were read back. Typed tables reconstructed the same prototype model
through the reader, including Google's formatted numeric strings. Required
bookings use explicit yes/no text because the connector serialized a supplied
boolean as text; the validation count was corrected and reread. Validation
reports one required unbooked reservation, four missing seats, one missing cabin,
eight missing e-ticket references and three photo references.

A controlled synthetic edit changed `Prototype Plan!G6` from 14:15 to 15:00.
`Prototype Summary` reflected the new time without a code change. The original
14:15 value was restored and its summary reread. No Website Data, finance,
live results, Registry or shared Schema cells were written; CN4 was not modified.
Connector read-back does not establish rendered browser geometry or live-site sync.

`workbook-prototype.cjs` provides the repeatable schema/example, isolated tab
operations and a prototype-only relational reader. Tests reject extra columns,
duplicate IDs, orphan references, conflicting flight clock copies, missing branch
meals, invalid costs and overlapping prototype schedules. Missing passenger data
is retained rather than filled with placeholder strings. This reader is not
registered as a production source format and always reports cutover=false.

## Work required for the full integration

1. **Complete the data contract.** Map every current field, including distinct
   overrides, optional/deferred plans, guide sections, galleries, route labels,
   booking metadata and documents, including pre-trip flights without adding a
   prep day. A missing mapping is a blocker, not permission
   to omit a field. Do not confuse the simplified prototype columns with complete
   support for the current trips. Model configurable participant groups, local
   timezones, overnight flights, availability and verified travel constraints.
   Shared participant/portrait references and editable travel-history entries
   also need explicit Sheet ownership; keep shared geometry/assets in GitHub.
2. **Implement one production reader.** Read the normalized tables, validate
   references/types and produce the shared renderer model. A temporary legacy
   compatibility projection may be generated, but cannot become editable storage.
   Validate full source before the reviewed field-level public export. Keep strict
   unknown-field rejection and all existing privacy rules.
3. **Implement one coordinated scheduling writer.** Both the website and a Sheets
   editing control must use the same authenticated Leslie/Emily coordinator,
   conflict checks, atomic linked changes, durable retry and Undo. Meals, transport,
   city windows and hotel/airport endpoints must survive every branch. Raw owner
   grid edits cannot be made atomic by ScriptLock; do not promise that guarantee.
4. **Migrate under one source-version switch.** Obtain fresh complete evaluated
   reads and formula evidence. Preserve all current content and original finance
   queries. Check old/new semantics, source-only data, public output, documents,
   media and optional plans before switching readers and writers together. Retain
   the original source as protected rollback evidence, not a second editable source.
5. **Activate and verify services.** Configure the existing feed and separate quiz,
   dinner and editor services with actual Google identities and read-back. Content
   edits should reach the existing site through the validated feed; code or new
   image files still need asset/application publication. Test actual accounts,
   devices, languages, themes, failures and rollback before activation.

The prototype chronology checks intentionally exercise fictional same-offset
flights and prepared day order. They do not certify real travel, opening hours,
cross-timezone schedules, route feasibility or the full constraints engine.
Validation formulas show a few useful counts; they are not a complete source
validator or a production privacy/preservation gate. Actual expenditure stays
with the existing finance query; hotel booking cost remains independent.

Keep PR #11 draft. No merge, service deployment or Sites publication is authorized
by this source-design step. Restricted review remains paused; external plugin
synchronization remains pending until independently verified.
