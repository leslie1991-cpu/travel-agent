# Flight widget standard

The approved flight UI applies to every airline, trip, and day/Bookings view.
Use the shared `flightCards` and `flightPassenger` renderer in
`website/src/index.html`; new trips supply data rather than another template.

Each passenger row keeps this order:

1. Passenger name.
2. Seat icon and recorded seat, or the icon followed by Missing / 缺失 in a
   compact dotted capsule.
3. A distinct cabin icon and the short recorded cabin label, or the icon
   followed by the same dotted Missing / 缺失 capsule. Never infer a cabin from
   an unrecognized code or status.
4. An E-ticket / 电子机票 action at the end. An existing authorized ticket URL
   remains a normal working link. Without a ticket, show a disabled button with
   a dotted outline and an accessible missing-ticket label; never create an
   empty URL, fake link or placeholder PDF.

Keep the approved collapsible flight header, date/time line, reference grouping
and compact passenger layout. Omit baggage, fare codes, confirmation status and
the word Class. Do not add Seats not on file or another flight-wide missing-seat
message: the per-passenger indicator already communicates the gap. Preserve
source data and existing export/privacy rules; these display placeholders do
not create or modify any Sheet fields.

Align the name, seat, cabin and E-ticket columns across every passenger and
booking group in a flight. Use the shared flight-wide grid and nested subgrids
where supported, with the existing wrapping row as a compatibility fallback.
Let long names wrap within their column without shifting other passengers'
seat or cabin positions. Keep the ticket action at the row's end.

`node website/scripts/test-website.cjs` runs the mechanical checks through
`test-renderer.cjs`. They cover multiple synthetic carriers, both languages,
day and Bookings views, all eight combinations of present/missing seat, cabin
and ticket, unknown cabins, fixed slot order, distinct icons, disabled missing
links, shared-component delegation, dotted styles and immutable source records.
The existing GitHub Actions website job runs this suite on Node 24. A failure
must be fixed before the change is released; do not weaken checks to accommodate
a separate trip-specific template. Browser layout checks remain separate.

Local inspection: http://127.0.0.1:8080/flight-standard/

## Our seats popup

Each populated flight card offers one compact Our seats / 我们的座位 action.
Inset its action row 12px to align with the booking content, with at least 8px
above and below. Use the shared 6px/10px inner-padding and 6px icon-gap tokens,
with at least 32px button height. Never place its border against the card edge.
Use the shared `flightSeatContent` and `openFlightSeats` functions in both day
and Bookings views. Group recorded assignments by numeric seat row, with a
seat-shaped card, recorded seat label and passenger name. Show missing seats
without inventing assignments, and preserve the normal passenger rows.

The popup is a schematic grouping, not an aircraft seat map. Never infer aisle,
window or physical adjacency, seat availability, aircraft type or cabin layout
from seat letters, flight number, or example artwork. An authoritative layout
requires separately verified prepared data and schema support. Do not hardcode
aircraft, passengers or seat assignments in the application.

Use a native modal dialog with a labelled heading, close control, Escape and
backdrop dismissal, and focus restored to the trigger. Keep the page behind the
modal inert, support both languages and themes, and fit the dialog to phone
widths with a scrollable height. Run the popup regressions before release;
actual browser layout and keyboard checks remain separate.
