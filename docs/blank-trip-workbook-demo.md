# Blank-canvas trip workbook demonstration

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
