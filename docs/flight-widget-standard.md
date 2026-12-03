# Flight widget standard

The approved flight UI applies to every airline, trip, and day/Bookings view.
Use the shared `flightCards` and `flightPassenger` renderer in
`website/src/index.html`; new trips supply data rather than another template.

Each passenger row keeps this order:

1. Passenger name.
2. Seat icon and recorded seat. Always make a recorded seat a compact
   native button opening that flight's shared seating popup. A missing seat
   retains the icon and dotted Missing / 缺失 capsule.
3. A distinct cabin icon and the short recorded cabin label, or the icon
   followed by the same dotted Missing / 缺失 capsule. Never infer a cabin from
   an unrecognized code or status.
4. A manual Check in / 值机 toggle for every passenger. Use a dotted outline
   initially, a bold solid outline and tick when marked done, and allow undo.
5. An E-ticket / 电子机票 action at the end. An existing authorized ticket URL
   remains a normal working link. Without a ticket, show a disabled button with
   a dotted outline and an accessible missing-ticket label; never create an
   empty URL, fake link or placeholder PDF.

Keep the approved collapsible flight header, date/time line, reference grouping
and compact passenger layout. Keep Check in and E-ticket together in the existing
action column; wrap the action pair within that column on narrow screens rather
than adding a fifth column or horizontal scrolling. Omit baggage, fare codes, confirmation status and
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

## Seat popup from passenger rows

Every recorded seat is a compact button, including flights without a verified
layout. Missing layout data must never change the passenger-row design or
remove the seating interaction. Every passenger's seat button opens the same
flight popup, including
passengers in different booking groups. Do not add a separate Our seats action
or another action row. Pre-trip cards have no seat diagram; recorded seats can
still open the assignment summary.
Keep buttons in the existing seat column, with a quiet solid border, shared
6px/10px inner-padding, 6px icon gap and the dense 28px minimum target height.
Use the shared support typography and visible keyboard focus; expose
`aria-haspopup="dialog"` and a bilingual seating accessible name. Missing seats
remain noninteractive. Unknown layouts keep the same seat buttons and open the
recorded assignment summary with a concise bilingual diagram-unavailable notice.
Never imply a popup is
available with an inert button or open a diagram for a different filtered flight.
Use the shared `flightSeatContent` and `openFlightSeats` functions in both day
and Bookings views. Group recorded assignments by numeric seat row, with a
seat-shaped card, recorded seat label and passenger name. Keep missing-seat
indicators in the normal passenger rows; never invent positions in the diagram.

Use the verified `aircraftLayout.seatGroups` in Sheets to draw the seat groups and
aisles, preserving source order. Show only rows containing recorded assignments.
Highlight assigned seats using the passenger's explicit `portrait` image key;
leave other seats neutral, without implying availability. Explicit portrait keys
may differ from profile IDs and must resolve through the image mapping rather
than a name match. Preserve passenger rows, references and ticket links.

If the layout is unknown, hide the diagram and show only recorded assignments
in the same popup. Do not draw aisles or neutral seats. If all assignments are
missing, keep the existing dotted Missing indicators and show no seat buttons.
Never infer aisle, window or physical adjacency, seat availability, aircraft type
or cabin layout from seat letters, flight number, or example artwork. Do not
hardcode aircraft, passengers or seat assignments in the application.

Use a native modal dialog with a labelled heading, close control, Escape and
backdrop dismissal, and focus restored to the trigger. Keep the page behind the
modal inert, support both languages and themes, and fit the dialog to phone
widths with a scrollable height. Run the popup regressions before release;
actual browser layout and keyboard checks remain separate.

## Source and public schema boundaries

`aircraftLayout` is an optional public object containing only `seatGroups`, a
nonempty array of nonempty arrays of unique uppercase seat letters. Assigned
seats must belong to those groups and cannot be assigned twice. The optional
passenger `portrait` is a prepared image key, never an arbitrary URL. The source
and export validators reject unexpected fields, malformed groups, contradictory
assignments and unresolved portraits. Existing public-flight authorization still
controls passenger names, assigned seats, booking references and e-ticket links.
Trips with a participant roster require `overview.flightPortraits: "required"`
before release. Resolve each passenger through an exact roster ID or an explicit
portrait key; do not guess by display name or rename booking identities. This
also covers connecting/pre-trip flights and passenger rows without a seat map.
Historical baselines remain readable, and preservation blocks policy removal.

Flight `aircraft`, `departureAirport`, `arrivalAirport`,
`departureTerminalName`, `arrivalTerminalName`, `durationMinutes` and
`connectionMinutes` remain source-only metadata, alongside the existing source
fields. Keep them in Sheets and omit them from public JSON and generated HTML;
render the approved heading from existing public route/time fields.

The entire `bookings.paymentReceipts` collection stays source-only. Ordinary
receipt records additionally support optional HTTPS `receipt`, ISO `bookingDate`,
finite numeric `balanceDue` and `seatFees`, and string `fare`. Keep existing
required fields and mileage variants unchanged. These are private source records,
never a parallel finance dashboard or permission to publish receipt documents.

Normal Chat prepares corrected airline PDFs in restricted Drive, updates the
existing flight traveller ticket links and source booking/checklist records in
Sheets, then rereads them. Codex renders those prepared records; it does not read
Gmail or change Drive permissions. A corrected PDF updates the same booking
record, not another payment. Actual expenditure remains exclusively the existing
Sheets finance query. Preserve supersession evidence privately and never commit
emails, attachments, receipts or raw Sheet snapshots. Shared Website Schema and
external-plugin documentation synchronisation must be verified separately.

## E-ticket document workflow and completeness review

Use the existing flight records in `Website Data!M5` and the booking checklist
in `M18`. Normal Chat retrieves and interprets airline evidence, stores the
selected PDF in restricted Drive, records each passenger's authorized `ticket`
URL on the existing flight, and rereads the updates. A shared booking PDF may
legitimately be linked from several passenger rows; do not manufacture separate
documents or count those links as separate payments.

For a corrected PDF, Normal Chat checks its issue date and supersession evidence,
updates affected existing traveller links, seats and cabins, and retains prior
evidence privately. Preserve booking groups, identities, other flights and
checklist ordering. A replacement itinerary is not another payment. Financial
transactions remain owned by the existing finance query.

Codex consumes prepared links without downloading or changing airline PDFs,
retrieving Gmail, altering Drive permissions or making documents public. Public
flight export authorization permits the prepared link; it does not grant access
to its target. Keep receipt and Gmail links, loyalty numbers, private attachments
and raw source snapshots out of public output and GitHub. Do not silently
substitute an itinerary email or receipt for an e-ticket.

Read current Sheets for each review and distinguish:

- Missing seats, cabins and tickets, counted per passenger-flight and grouped by
  flight/date. Keep real-trip checklists private, outside this standard and code.
- A recorded URL versus verified PDF access. Restricted or unverified access is
  not a missing booking. Leave restricted-access review paused unless resumed.
- Unknown prepared seat layout: hide the diagram and keep normal passenger rows.
  Optional layout metadata is not a missing ticket or release error.
- Source/checklist conflicts or malformed links: report the exact Sheet cell and
  field path without printing private references or document URLs.

Missing source fields retain the shared dotted UI; never put `Missing`, `TBC`
or invented values in Sheets. Normal Chat resolves booking evidence gaps and
updates Sheets. Codex rereads, validates and renders the result. A local refresh
or PR update does not publish the website.

## Manual check-in marks

The user explicitly selected **Mark done manually**. The shared flight passenger
component gives every passenger, including pre-trip/connecting passengers and
rows with missing seat/cabin/ticket fields, the same Check in toggle. This marks
an airline check-in the user has already completed; it does not perform airline
check-in or verify airline status. Tapping again undoes the mark.

Use a native button with a passenger-specific accessible name and `aria-pressed`.
The pending outline is dotted; completion uses a bold solid outline and the
shared tick icon. Reserve the same border width and tick slot in both states to avoid a jump.
Use existing theme, type, spacing and dense-target tokens. Keep E-ticket as the
final action and all existing seat/cabin/missing/document behavior intact.

This increment stores only a version and boolean in first-party localStorage,
under a hashed exact trip/flight/date/booking-group/passenger identity. It does
not store names, references, tickets or source snapshots in the marker value.
A selected profile is unrelated to the passenger marker and grants no permission.
Do not transfer marks between passengers, flights, dates or trips. Exact booking
names are a fallback for a legacy record without a stable passenger ID; this is
not a join to a profile. Source reordering and language/theme/view changes retain
marks. Reopening the same browser restores them; other tabs on the same origin
receive updates. Storage failure uses memory for this visit and labels it.

Show the compact scope note once inside each expanded flight: **Check-in marks ·
this device** (or **this visit only** when persistence is unavailable). These
marks do not write Sheets or sync to another device/person. Sheets remains the
booking-data authority. Shared operational check-in state needs a separately
reviewed source and narrow writer; existing quiz/voting/editor endpoints must not
be repurposed. No new source fields or Sheet writes are introduced here.

`test-flight-checkin.cjs` exercises shipped rendering/click handlers, completion,
undo, reload, same-origin tab updates, identity isolation, storage failures,
source immutability, both languages and all present/missing passenger-field
combinations. The existing full suite runs it before release. Rendered phone/
desktop, light/dark and keyboard review remain a separate gate.
