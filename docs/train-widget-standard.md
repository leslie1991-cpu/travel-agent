# Train widget

`bookings.trains[]` supplies the shared day and Bookings component. Each record
has a stable `id`, `date`, bilingual station-to-station `route`/`routeZh`, and
`travellers`. Bind it to an exact same-date `sourceId` or `journeyId`; when both
are supplied they must describe the same source position. A hotel transfer or
contained meal remains its own journey. Checklist items link through
`record: {kind: 'train', date, id}`. Existing unlinked rail requirements remain
valid until evidence supplies a typed record.

The component reuses flight typography, passenger rows, portraits, missing
indicators, document actions and native seat dialog. Rows retain carriage, seat,
cabin and E-ticket slots. Missing facts stay absent in source and explicit in
the display. A receipt is a checklist document, never an inferred E-ticket.
Train boarding has no flight check-in control. Bilingual `notes` retain boarding
conditions and uncertainty. Identical train/passenger statuses display once;
different passenger statuses remain visible.

Seat geometry requires explicit `seatLayout: {seatGroups: [['A','C'],['D','F']]}`
or another verified prepared arrangement. No train-number/cabin heuristic creates
a layout. Leading-zero source values remain unchanged (`08`, `008A`); the diagram
labels row 8 within carriage 08. Different carriages never share a diagram.
Unknown layout/carriage/cabin or mixed cabins shows the assignment list. Unassigned
positions mean no assignment recorded, not an available seat.

Train Records, Train Passengers, Train Seats and Train Checklist Links are optional
typed tables inside the existing bookingRecords family. Legacy manifests and
Checklist Records columns remain exact when trains are absent. Presence masks
preserve absent fields and empty lists. Stable row/link identities, layout
positions and exact table sets are checked during reconstruction. No new source
authority, booking editor or document access change is introduced.

Synthetic regressions cover source roundtrip, legacy parity, exact joins, shared
bilingual rendering, carriage isolation, explicit geometry and missing states.
Actual mobile layout, native Escape and focus behavior require rendered browser
verification before release acceptance.
