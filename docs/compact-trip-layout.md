# Compact trip workbook

Japan and China each now use **14 functional data tabs**, containing all 104 typed logical
tables as labelled sections. Each trip’s 104 superseded individual table tabs were
removed after complete read-back, exact source/public/finance comparison and
dependency checks. Japan has **27 tabs total** and China **31** after result-service registration, including retained finance, results,
supplemental planning, status and compatibility tabs.
Both development importers and the verified Google feed, quiz and combined food
readers use compact sections. Content and quiz/food catalog edits belong here.
Sites publication, browser refresh and actual result save/read-back remain separate.
China's two additional tabs, Preferences and Plan history, are source-only and
excluded from website compilation.

| Editing tab | Related content |
| --- | --- |
| Trip | Settings, participants, overview, trip artwork and maps |
| Days | Dates, headings, summaries, weather, daily recommendations |
| Plan | Base stops, curated cards, timing, optional/skipped state |
| Journeys | Connections, legs, travel meals and citations |
| Flights | Flight records, booking groups, verified aircraft layout |
| Passengers | Seats, cabins, tickets, booking-specific metadata |
| Stays | Hotels, addresses, amenities, booking costs and private source fields |
| Attractions | Guides, highlights, visits, shops, restaurants and photos |
| Reading | City/region/topic articles, notes and references |
| Food choices | Lunch/dinner options, groups and allowances |
| Quiz | Themes, banks, questions and configuration |
| Bookings | Checklist, documents, booking evidence and source-only records |
| Planning | Backups, deferred items and references |
| Media | Asset URLs, captions, credits and sources |

## Blank template for new trips

New blank workbooks use the same 14 functional tabs plus a Start orientation
sheet. The reusable template currently provides 110 typed sections, including
optional supported families absent from the migrated 104-section Japan/China
sources. This does not require rewriting those existing sources or their pins.
Only the confirmed calendar and ordered `planned` Registry participant references
are populated; all other sections begin with headings only. A blank template has
no Source layout, active service route or renderable itinerary.

Follow the [new-trip lifecycle](shared-trip-data-architecture.md#blank-new-trip-lifecycle)
for authenticated retry-safe creation, Registry-only users, installed-reader draft
compatibility, content review and later activation. Use the standard header
palette, wrapped text, no frozen columns and safe default-collapsed Mandarin
groups. Mixed-language columns stay visible. Cosmetic formatting can finish
after creation; never create another workbook to retry formatting.

## Editing safely

Each tab starts with its domain and editing instructions. Each table has a
`Section` label, exact column headers, typed data rows and a matching
`End section` label. Edit values below the appropriate headers. Preserve labels,
headers and stable IDs. Insert rows above the matching end label; moving a whole
section together is supported. The parser discovers markers on every read, so
blank row insertion and section movement do not rely on fixed A1 offsets.

The existing identity/join manifest still protects structural relationships.
Adding an arbitrary new entity or moving a stop across days needs the reviewed
layout/scheduling workflow; physical row insertion alone does not authorize a
new identity. Base Plan text/timing and curated Cards/Card Timing retain their
separate existing owners. Use [the field-owner guide](entity-table-source.md),
not a guess based on a similar column name.

Missing, duplicate, unknown, nested or unterminated sections, changed headers,
unowned cells and unexpected populated columns fail validation. Node reads the
whole compact sheet, and Google reads populated bounds, before strict decoding.
No fields are dropped to reduce the tab count. `Source layout` stores structural
bindings, not cached prose, booking data or prices. Shared names/portraits stay
in the Registry; assets stay in GitHub with references in Sheets.

## Verification and retained dependencies

Two independent complete final Google reads reconstructed all 104 tables exactly.
Full-source digest: `7013e7a9519f4390d74c22f656d8c7ff0eca682a53e0721cb0a3039391364e36`.
Public digest: `468f21856b389b7769d01322f1a47e41b7522ffd85e3f43dcf2ffa9b6d5420f3`.
A reversible real Sheet summary edit reached the compiled renderer model and was
restored/read back. Synthetic checks cover growth/reorder and invalid boundaries,
IDs, headers and trailing columns. See [the Japan range audit](japan-compact-ranges.json)
and [migration evidence](normalized-migration-review.md#japan-compact-consolidation--3-december-2026).
Ranges in the audit describe this migration; runtime reads labels, not offsets.

Japan’s 13 retained tabs are Lunch Votes, Dinner Votes, Dashboard, the original supplemental Attractions planner,
Finance, Finance Summary, Quiz Results, Status, SG PH, Website Data, Data issues,
Source layout and Finance export. The original Dashboard chart and finance
formulas/values remain intact. `Website Data` stays hidden and frozen for finance,
rollback and other unverified dependencies; never edit it as a second content
authority or delete it before those dependencies are resolved. The owner registered
feed v6, quiz v2 and combined Food Votes v1 on 4 December. Package probes, actual
feed revisions and quiz/lunch/dinner catalogs matched current compact source.
The prior catalog-edit deployment hold is therefore resolved; use the compact
Quiz and Food choices sections while retaining schema, identity and history checks.

The generic Node reader, generated read-only Google feed and isolated quiz/food
catalog adapters understand both compact and older individual-table layouts.
A future source-layout change still needs a reviewed structural baseline migration;
never reset feed history to bypass a changed manifest digest. Installed code and
matching catalogs do not prove acknowledged saves, host automatic refresh, real
scheduling or browser QA; those remain separate gates.
Follow [source cutover](entity-table-source.md) and [current status](current-status.md).
External plugin instruction synchronization remains pending.

## China verification

The following consolidation evidence is historical, from 3 December.

China uses the same 14 domains and section parser. Its latest Website Data and
staged tables matched before migration. Both independent final reads preserve
full-source `51d47e7daf75af167e3036b3e4166d3fa906e52d7fca2d3a198b338be6941901`
and public `412eb7de16355b96e1cab96e01fded318bb868fb798451c14d892c844054c208`.
A temporary summary edit reached the renderer model, then was restored/read back.
See [the China range audit](china-compact-ranges.json).

China’s original 13 supporting tabs include the same financial/planning/results/system
roles plus the existing Website Guide, Website Days and Website Stops views; it
has no separate Finance export tab. Existing Website Data!M17 is retained exactly
as literal finance JSON. Its original Finance Summary binding is unverified:
consolidation does not establish automatic finance refresh. The original chart,
source content, result history and formulas remain intact. Source layout!B23 and
Status!A1:B40 were updated/read back; Data issues retains its existing findings.

## Reviewed China itinerary revision · 4 December

The approved itinerary revision keeps the same 104 logical sections across 14
functional tabs. Preferences and Plan history bring the supporting count to 15.
Ratings and the full preceding day/route records were saved and reread in those
private tabs; they never enter the website model. Temporary transfer/rollback
tabs were removed after the deployed reader accepted the exact revision.

The current value-free range audit replaces the earlier consolidation ranges.
Source layout!A1:B23 and the affected functional sections were copied together in
one atomic operation. The feed's strict paired source reads, protected booking/
finance/media checks and digest-bound preservation approval passed. Its returned
public trip matches the reviewed renderer model exactly. The later quiz/food
reader upgrade now uses the same compact authority. Operational save/read-back,
authenticated scheduling, browser QA and Sites publication remain separate.
