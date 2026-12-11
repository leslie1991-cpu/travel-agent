# Flight widget standard

The approved flight UI applies to every airline, trip, and day/Bookings view.
Use the shared `flightCards` and `flightPassenger` renderer in
`website/src/index.html`; new trips supply data rather than another template.

Day 1 also shows prepared flights with `scope: "pre-trip"` dated before that
day, in date order before its same-day flights. Keep their actual dates and
the shared passenger controls. Other days retain exact-date filtering, and
Bookings retains every flight without duplication. Do not include post-trip or
unscoped earlier flights as pre-trip connections. The final day likewise shows
later prepared `scope: "post-trip"` flights after its same-day flights, keeping
their real dates and passenger controls. Other trips' records are never borrowed
to fill a missing connection.

Each passenger row keeps this order:

1. Passenger name and prepared portrait.
2. Seat icon and recorded seat, as the shared native seating-popup button;
   missing seats retain their dotted indicator and accessible Missing label.
3. Cabin icon and compact Eco/Biz/Prem label (Chinese keeps its short cabin
   label), with the full recorded class in the accessible label. Never infer it.
4. E-ticket / 电子机票: existing authorized link, or the disabled dotted action
   when no ticket is prepared. Never invent a PDF or URL.
5. Split Check in / 值机: the main link opens the prepared airline check-in page
   before completion, then the passenger's recorded ticket PDF after completion
   (inactive if absent). Its small adjacent tick button independently marks done
   or undoes it. Opening either link never changes completion state.

Seat, cabin, E-ticket and Check in occupy separate aligned columns on **one
line**, across passengers and booking groups. Do not stack the two actions or
place Check in before E-ticket. Use shared compact padding/type and the same
component everywhere. On narrow cards the name/portrait occupies a line above
those four fields; the controls stay together. Compact Missing indicators may
show a dotted dash at narrow widths while retaining the full accessible Missing
text and tooltip; source values stay absent. Do not shrink font sizes, clip names,
truncate control labels or introduce horizontal scrolling to force a fit.

Keep the approved collapsed flight header, date/time line and reference grouping.
Keep the time slot when no flight time is prepared: show a bilingual dotted
Time missing indicator after the date, rather than silently omitting the slot.
The placeholder is presentation only; leave the source value absent.
Every heading uses flight number · departure → arrival in both languages.
Normalize prepared arrow/Chinese flight separators and terminal punctuation for
presentation; insert a recorded departure terminal beside the origin only once.
Use compact T1/T2/T1A notation for recorded numbered terminals, including source
forms such as “Terminal 2”. Generic “International Terminal” / “国际航站楼” labels
belong in the expanded departure/arrival terminal fields, not the heading. Keep
them available without repeating the whole route. Preserve other identifying
terminal names, destination terminal numbers and original source values; never
infer a missing terminal. Apply the same rule to every trip and flight view.
Prepared routes must contain exactly two nonempty endpoints separated by `→`,
`->`, `飞往` or `飞` in each language. A recorded numeric terminal (including an
uppercase letter suffix) renders as T1/T1A; a prepared named terminal renders
its safe plain-text name without adding a T prefix. Keep names bounded to 80
characters and never replace source values to satisfy presentation punctuation.
Omit baggage, fare codes, confirmation status and the word Class. Full names,
cabin values and metadata remain intact in source. No flight-wide missing-seat
notice or duplicate booking widget is needed. Use the flight-wide grid and nested
subgrids for consistent columns; the action wrapper contributes no extra layout
column or wrapping flex group.

`node website/scripts/test-website.cjs` runs the mechanical checks through
`test-renderer.cjs`. They cover multiple synthetic carriers, both languages,
day and Bookings views, all eight combinations of present/missing seat, cabin
and ticket, unknown cabins, fixed slot order, distinct icons, disabled missing
links, shared-component delegation, dotted styles and immutable source records.
Popup regressions also cover original passenger indexes after booking grouping,
equivalent bilingual cabins and fare suffixes, separate mixed-cabin summaries,
unknown-cabin isolation and suppression of unverified cabin geometry.
The existing GitHub Actions website job runs this suite on Node 24. A failure
must be fixed before the change is released; do not weaken checks to accommodate
a separate trip-specific template. Browser layout checks remain separate.

Local inspection: http://127.0.0.1:8080/flight-standard/

## Seat popup from passenger rows

Every recorded seat is a compact button, including flights without a verified
layout. Missing layout data must never change the passenger-row design or
remove the seating interaction. Pass both the original flight index and original
passenger index from the shared row to the popup, preserving them when booking
groups reorder the displayed passengers. Passengers with the same recorded cabin
open the same cabin popup, including passengers in different booking groups.
Normalize the recorded cabin with the shared cabin formatter, including its
existing fare-suffix handling; do not infer a missing or unknown cabin. Unknown
cabins have their own assignment summary and never borrow a known cabin's seats.
Do not add a separate Our seats action
or another action row. Pre-trip cards normally have no seat diagram; the explicit
Scoot Singapore–Penang rule below also applies to those connections. Other recorded
seats can still open the assignment summary.
Keep buttons in the existing seat column, with a quiet solid border, shared
3px/6px passenger-row inner-padding, 4px icon gap and the dense 28px minimum target height.
Use the shared compact-label typography and visible keyboard focus; expose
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
Leslie's 7 December rule: “for scoot sin-pen they always use the same seat layout,
a,b,c aisle, d,e,f so apply this seat layout knowledge to all”. Apply the approved
ABC / aisle / DEF default to all Scoot Singapore–Penang records, in either direction,
across dates/trips and pre/post-trip connections when no explicit layout is prepared.
Match the Scoot flight prefix and both route endpoints; do not extend this route
rule to other Scoot destinations or airlines. Explicit source layouts take
precedence. Retain mixed-cabin, duplicate-seat and incompatible-letter guards;
never infer assignments, aircraft type or availability. This is an explicit
user-provided layout rule, superseding the no-inference restriction only for this
route. External plugin synchronization remains pending.
Highlight assigned seats using the passenger's explicit `portrait` image key;
leave other seats neutral, without implying availability. Explicit portrait keys
may differ from profile IDs and must resolve through the image mapping rather
than a name match. Preserve passenger rows, references and ticket links.

For a mixed-cabin flight, the current flight-wide `aircraftLayout.seatGroups`
does not establish each cabin's geometry. Hide the diagram and show only the
selected cabin's recorded assignments until verified cabin-specific source
support exists. A known cabin alongside an unknown cabin is also mixed; never
apply the known cabin's layout to the unknown passenger. Same-cabin flights
retain their verified diagram. Do not invent layout fields or cabin geometry.

If the layout is unknown, hide the diagram and show only recorded assignments
for the selected cabin in the same popup. Do not draw aisles or neutral seats. If all assignments are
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
rows with missing seat/cabin/ticket fields, the same split Check in action. Its small adjacent tick button marks
an airline check-in the user has already completed; it does not perform airline
check-in or verify airline status. Tapping the tick again undoes the mark. The
main link always performs navigation independently of that manual control.

Use a native link for an available destination and a disabled button when absent.
Use a separate native tick button with a passenger-specific accessible name and
`aria-pressed` for completion; never nest interactive elements.
The pending outline is dotted; completion uses a bold solid outline and the
shared tick icon. Reserve the same border width and tick slot in both states to avoid a jump.
Use existing theme, type, spacing and dense-target tokens. Keep E-ticket immediately before
Check in and all existing seat/cabin/missing/document behavior intact.

This increment stores only a version and boolean in first-party localStorage,
under a hashed exact trip/flight/date/booking-group/passenger identity. It does
not store names, references, tickets or source snapshots in the marker value.
A selected profile is unrelated to the passenger marker and grants no permission.
Do not transfer marks between passengers, flights, dates or trips. Exact booking
names are a fallback for a legacy record without a stable passenger ID; this is
not a join to a profile. Source reordering and language/theme/view changes retain
marks. Reopening the same browser restores them; other tabs on the same origin
receive updates. Storage failure uses memory for this visit and updates the toggle tooltip and accessible name.

Do not append a storage/status caption beneath the passenger rows. Put device-only
or visit-only persistence information in the relevant toggle tooltip and
accessible name, updating it if storage fails. These marks do not write Sheets
or sync to another device/person. Sheets remains the
booking-data authority. Shared operational check-in state needs a separately
reviewed source and narrow writer; existing quiz/voting/editor endpoints must not
be repurposed. Only the prepared destination URL is Sheet-owned; the manual
completion boolean remains browser-local.

Flight `checkInUrl` is an optional public HTTPS URL without embedded credentials.
The normalized table source uses optional **Flight services**, columns **Flight
ID, Check-in URL**, keyed by an existing flight identity; blank means unavailable.
Do not derive an airline URL from a flight-number prefix in renderer code. Before
completion the main action uses only this prepared airline URL. After completion
it uses only that passenger's existing authorized `ticket` link; if absent it is
inactive. A ticket PDF is not asserted to be a boarding pass. Never substitute
receipts, Gmail or invented PDFs, or change Drive sharing. Preserve E-ticket as
an independent action immediately before Check in and preserve existing manual markers.

`test-flight-checkin.cjs` exercises shipped rendering/click handlers, completion,
undo, reload, same-origin tab updates, identity isolation, storage failures,
source immutability, both languages and all present/missing passenger-field
combinations. The existing full suite runs it before release. Rendered phone/
desktop, light/dark and keyboard review remain a separate gate.

Cabin icons use distinct shapes: a basic angular upright seat for Economy,
wider Premium Economy, a plush rounded lounge chair with broad arms for Business,
extended First and enclosed Suites. Choose from the recorded
cabin only, including equivalent Chinese labels and stripped fare codes. Missing
or unknown cabins retain the neutral cabin icon and existing Missing indicator.
Keep the shared 14px size, current color, compact labels and passenger-row columns
identical across all trips and day/Bookings views; do not distinguish tiers only
by color or infer the aircraft layout from these symbolic cabin icons.
