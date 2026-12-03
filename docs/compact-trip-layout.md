# Compact trip workbook

Japan and China each now use **14 functional data tabs**, containing all 104 typed logical
tables as labelled sections. Each trip’s 104 superseded individual table tabs were
removed after complete read-back, exact source/public/finance comparison and
dependency checks. Japan has **25 tabs total** and China **27**, including retained finance, results,
supplemental planning, status and compatibility tabs.
This is a verified Sheets change and development-reader change, not a deployed
Google service or live-site source switch. Both development importers use compact sections.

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

Japan’s 11 retained tabs are Dashboard, the original supplemental Attractions planner,
Finance, Finance Summary, Quiz Results, Status, SG PH, Website Data, Data issues,
Source layout and Finance export. The original Dashboard chart and finance
formulas/values remain intact. `Website Data` is hidden and unchanged solely for
deployed legacy service dependencies; never edit it as a second content authority.
Quiz/food catalog edits wait until those deployed readers share the new routing.

The generic Node reader, generated read-only Google feed and isolated quiz/food
catalog adapters understand both compact and older individual-table layouts.
Google activation needs a reviewed structural baseline migration; never reset feed
history to bypass a changed manifest digest. Google deployment, acknowledged
saves, automatic refresh, real scheduling and browser QA remain separate gates.
Follow [source cutover](entity-table-source.md) and [current status](current-status.md).
External plugin instruction synchronization remains pending.

## China verification

China uses the same 14 domains and section parser. Its latest Website Data and
staged tables matched before migration. Both independent final reads preserve
full-source `51d47e7daf75af167e3036b3e4166d3fa906e52d7fca2d3a198b338be6941901`
and public `412eb7de16355b96e1cab96e01fded318bb868fb798451c14d892c844054c208`.
A temporary summary edit reached the renderer model, then was restored/read back.
See [the China range audit](china-compact-ranges.json).

China’s 13 supporting tabs include the same financial/planning/results/system
roles plus the existing Website Guide, Website Days and Website Stops views; it
has no separate Finance export tab. Existing Website Data!M17 is retained exactly
as literal finance JSON. Its original Finance Summary binding is unverified:
consolidation does not establish automatic finance refresh. The original chart,
source content, result history and formulas remain intact. Source layout!B23 and
Status!A1:B40 were updated/read back; Data issues retains its existing findings.
