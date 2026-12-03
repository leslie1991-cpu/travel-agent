# Blank-canvas trip workbook demonstration

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

The user supplied a blank workbook for a concrete trip-level design review.
This is a fictional demonstration, not a new registered trip source. JP3, CN4,
their original finance queries and the published website were not changed.

Start here: https://docs.google.com/spreadsheets/d/1pdTdGp4cdbzhH67KXUbftrlMc6hicQmrEswirOH86sU/edit#gid=0

The primary workflow is intentionally concentrated in five leading tabs:

- **Start**: linked instructions and the ownership boundaries.
- **Daily view**: generated, chronological itinerary with start/end times.
- **Plan**: flexible day/time/duration/state inputs, with names looked up and stable references to the right.
- **Days**: bilingual headings/summaries and city/banner references.
- **Booking view**: generated overview of flights, stays and outstanding reservations.

Supporting tabs hold one source per concept: Places, Flights, Flight Groups,
Passengers, Stays, Reservations, Reading, Media, Photos, People, Groups, Dinner
Choices, Quiz Questions and Documents. Availability and Travel links illustrate
where scheduling evidence belongs. Trip setup contains settings; Checks exposes
missing fields; Finance explains the original-query boundary; Sync log has a
header only, with no invented successful service activity. There are 25 tabs in
all; most everyday use should stay in the first five.

White cells are inputs. Grey cells derive names or fixed clocks. Stable IDs are
separate from display names. Missing passenger values stay blank and receive a
quiet amber reminder. Header notes explain ownership. Filters, frozen headers,
restrained column widths and dropdowns support ordinary table editing.

Four synthetic days contain 25 events, including arrival, relaxed sightseeing,
split-party activity and departure. The departure dinner is in a fictional
terminal cafe. A skipped attraction remains present. There is one required
unbooked activity, four missing seats, one missing cabin and eight missing ticket
references. The hotel example is SGD 960 over three nights for four people;
booking cost is independent of actual expenditure. Image URLs and booking links
are example-domain illustrations, not verified travel assets. There is only one
example quiz question. Groups and evidence tables are design demonstrations,
not a full scheduling contract or real travel evidence.

## Writes and verification — 3 December 2026

The existing empty Sheet1 was renamed Start; 24 tabs were added. All writes are
inside the user-supplied demonstration workbook. Initial populated ranges:

| Tab | Entered range |
| --- | --- |
| Start | A1:B17 |
| Daily view | A1:J2 |
| Plan | A1:M26 |
| Days | A1:H5 |
| Booking view | A1:F5 |
| Places | A1:I10 |
| Flights | A1:G3 |
| Flight Groups | A1:C3 |
| Passengers | A1:F9 |
| Stays | A1:N2 |
| Reservations | A1:I2 |
| Reading | A1:H2 |
| Media | A1:F4 |
| Photos | A1:E4 |
| People | A1:D5 |
| Groups | A1:B5 |
| Dinner Choices | A1:H3 |
| Quiz Questions | A1:P2 |
| Documents | A1:D1 |
| Availability | A1:J2 |
| Travel links | A1:G2 |
| Trip setup | A1:C8 |
| Checks | A1:C11 |
| Finance | A1:B5 |
| Sync log | A1:E1 |

Daily view A2 spills across all 25 events. Booking view contains four generated
arrangements. Filters, validations and conditional formats extend beyond these
initial rows for editing. No tabs in either real trip workbook were written.

All 25 tabs were reread with no formula errors. All 15 source-table layouts
reconstructed the expected typed prototype model. Checks returned 25 events,
one outstanding reservation, four missing seats, one missing cabin, eight missing
tickets, three photo references, zero verified windows and zero verified links.

A controlled Plan!B6 edit from 14:15 to 15:00 updated Daily view to 15:00–16:00;
the original time was restored and reread. Changing Places!A6 from Example Museum
to Example Gallery updated all three linked visits without editing the renderer;
the original name was restored and reread. These demonstrate Sheet formula
propagation, not live website sync. Rendered visual acceptance remains the user's
review; connector read-back is not browser QA.

The repeatable generator and reader are website/scripts/trip-workbook-demo.cjs.
They retain the earlier prototype's synthetic relational/chronology checks and
always report cutover=false. Current production does not consume this workbook.
Full current-trip field bindings, production readers/writers, preserved formulas,
private metadata, verified constraints, one-authority migration and Google/browser
activation remain required. Keep PR #11 draft; no merge, deployment or publication.

## Rich dummy-data population — 3 December 2026

Leslie requested fuller dummy data in the same isolated workbook. The fictional
Harbor City trip now contains 37 events over the same four days, including a
hotel change, parents/couple branches, both daily meals, retained skipped/optional
activities and airport endpoints. All original synthetic record identities remain.

Three flights include a separate regional-to-main-airport pre-trip connection without adding Day 0. Ten
passenger assignments link to ten example documents; two seats, one cabin and two
ticket links remain deliberately missing. Two stays demonstrate SGD 640 over two
nights and JPY 48,000 over one night, both for four travellers, without currency
conversion. Three reservation examples demonstrate unbooked, confirmed and pending
arrangements; Booking view generates eight arrangements.

Seven reading entries include six fictional topic guides. Six quiz themes contain
ten bilingual questions each, with distinct options and guide references. The
original workbook-editing question is retained as one architecture example. Four
banner references, four fictional portrait references and six gallery associations
use illustrative example-domain URLs; no real images, rights or downloadable
booking evidence are claimed. Availability and travel links remain unverified.
Finance retains its existing-query explanation; Sync log remains empty, with no
fabricated success events. No real trip, finance or website data was changed.

All 25 tabs were checked for newer edits before writing and reread afterwards.
The source tables reconstructed exactly the expected typed dummy model. No
formula errors were found. Checks returned 37 events, one required booking
outstanding, two missing seats, one missing cabin, two missing tickets, six photo
references and zero verified windows/links. Existing Start navigation links were
preserved. Quiz Questions A1's explanatory note was updated for six full themes.

Current populated ranges (same demonstration workbook only):

| Tab | Written range |
| --- | --- |
| Start | A1:B20 |
| Daily view | A1:J2 |
| Plan | A1:M38 |
| Days | A1:H5 |
| Booking view | A1:F9 |
| Places | A1:I13 |
| Flights | A1:G4 |
| Flight Groups | A1:C4 |
| Passengers | A1:F11 |
| Stays | A1:N3 |
| Reservations | A1:I4 |
| Reading | A1:H8 |
| Media | A1:F15 |
| Photos | A1:E7 |
| People | A1:D5 |
| Groups | A1:B5 |
| Dinner Choices | A1:H6 |
| Quiz Questions | A1:P61 |
| Documents | A1:D11 |
| Availability | A1:J5 |
| Travel links | A1:G6 |
| Trip setup | A1:C10 |
| Checks | A1:C11 |
| Finance | A1:B5 |
| Sync log | A1:E1 |

The repeatable synthetic content is in website/scripts/trip-workbook-dummy.cjs.
Use trip-workbook-demo.operations(name, rows, workbook.descriptions[name]) when
recreating it so rich-example header notes are retained. This remains a design
example, not production integration or a new live source.
