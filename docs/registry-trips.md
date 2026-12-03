# One main trip table

Leslie requested combining Trip Registry and Past Trips into one main table with
a status column. Keep the existing shared workbook and the Trips tab as
the single editable source. Separate menu sections and filtered Sheet views may
still be derived from that table, without becoming separate editable owners.

## Human-facing layout

| Column | Meaning |
| --- | --- |
| Trip code | Stable trip code |
| Name (EN), Name (中文) | Bilingual display names |
| Start date, End date | Read-only summaries from canonical per-trip dates |
| Status | Generated Past, Current or Upcoming; Unknown until dates are prepared |
| Website state | Sheet linked or Planner only; separate from travel status and live publication |
| Spreadsheet ID | The trip workbook reference |
| Planner filename | Retained historical planner reference |

Keep supporting Slug, Flag, Time zone, Month and Record type columns to the
right. They preserve routing, identity and existing historical provenance. They
can be grouped/hidden in the human-facing Sheet, without deleting their data.

Dates stay authoritative in each trip workbook. Status is derived in that trip's
timezone: before its first date is Upcoming, its first through last dates are
Current, and the following local day is Past. For China ending 1 January 2027,
the boundary is midnight at the start of 2 January in the trip's timezone.
The reader recalculates status rather than trusting a stale cached label.

Older Past Trips entries establish that travel is historical, but their month
does not establish exact start/end dates. Preserve their month and filename,
leave exact dates blank and keep the historical classification. Do not turn a
month into fabricated first/last travel dates. Historical provenance and website
availability are distinct from itinerary source preparation.

## Implementation and actual migration status

`website/scripts/registry-trips.cjs` implements the unified table reader, timezone
classification, exact legacy-table projection and lossless staging. It reuses
the existing identity validators. Synthetic tests verify all original fields
round-trip, duplicate IDs/codes fail, unknown dates stay Unknown, publication
state is distinct, and the local midnight boundary works correctly.

The production loader still reads two tabs. Its fresh-read digests, source
preservation, public export, archive compatibility, runtime menu and publication
checks need one coordinated source-format switch. A staged reader is not an
activated importer or automatic live refresh. Do not silently reduce the
preservation baseline or drop old records to make the switch pass.

On 3 December 2026 the actual Registry was updated and reread:

- Trips!A1:P6 contains all five original records. F2:G6 are generated status
  and website-availability formulas. D:E are source date summaries; O:P hold
  timezone-tool-verified UTC boundaries. Refresh those together when trip dates change.
- Trip Registry!A2:G150 and Past Trips!A2:G100 are now formula-only projections
  from Trips. Their evaluated content matches the original tables exactly.
  Both compatibility tabs are hidden; the existing production reader is unchanged.
- Website Schema!C4:C5 and A56:C60 document the contracts and UTC diagnostic
  clock. Workbook timezone is UTC, with minute recalculation requested.
- China becomes Past at 2027-01-02 local midnight, independent of publication.
  Historical records retain month/planner provenance without invented dates.

The connector does not accept the attempted tab-index property, so visible tab
order was not changed. Trips is the main editable list; use its direct link:
https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=1638779197

`registry-sheet.cjs` validates the 16-column table, verified UTC boundaries and
compatibility formulas. Private before/after captures establish exact preservation;
they are intentionally excluded from Git. Shared users still require the separate
production-reader cutover. These Sheet changes do not activate live website refresh.

Keep PR #11 draft. This task authorizes no merge, deployment or publication.
