# Compact trip workbook proposal

The current 104 entity tables are an internal schema decomposition, not a good
human workbook layout. Removing `Migration` from the titles improves naming but
does not solve the excessive tab count. Leslie raised this on 3 December 2026;
further consolidation is paused at design review, not represented as completed.

Target roughly 12–15 editing tabs. Keep related typed tables in labelled sections
within a domain tab. An explicit reviewed range map must resolve logical tables
to physical sections; never depend on guessed offsets, names or hidden fallback
JSON. Section boundaries and insertions need coordinated handling so adding a row
does not silently move another table out of its range. Preserve strict decoders,
stable identities, privacy exclusions and source-only evidence.

| Proposed editing tab | Related content |
| --- | --- |
| Trip | Settings, participants, overview, trip artwork and maps |
| Days | Dates, headings, summaries, weather, daily recommendations |
| Plan | Active stops, times, card details and optional/skipped state |
| Journeys | Connections, legs, travel meals and citations |
| Flights | Flight records, booking groups, verified aircraft layout |
| Passengers | Seats, cabins, tickets, booking-specific metadata |
| Stays | Hotels, addresses, amenities, booking costs and private source fields |
| Attractions | Guides, highlights, visits, shops, restaurants and photo selections |
| Reading | City/region/topic articles, notes and references |
| Food choices | Lunch/dinner options, groups and allowances |
| Quiz | Themes, banks, questions and configuration |
| Bookings | Checklist, documents, booking evidence and source-only records |
| Planning | Backups, deferred items, requests and their references |
| Media | Asset URLs, captions, credits and sources |

Keep actual financial records/query, result histories and a small system layer
separate. Existing supplemental planner information must be inventoried before
retirement; it is not redundant merely because a public itinerary exists. Shared
names/portraits remain in the Registry. Do not hide 104 tabs and call that
consolidation, merge everything into an unstructured JSON cell, or reduce fields
to achieve a smaller visible count.

First prove exact table reconstruction and a real single-cell edit on a private
compact fixture. Test section growth, reorder, missing/duplicate IDs and broken
range bindings. Then migrate the trip, compare fresh source/public/finance data,
update all reader/writer routes and retire obsolete physical tabs. The actual
trip has not been consolidated into this layout yet.
