# One main trip table

Leslie requested combining Trip Registry and Past Trips into one main table with
a status column. Keep the existing shared workbook and the Trip Registry tab as
the eventual single source. Separate menu sections and filtered Sheet views may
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

On 3 December 2026, the tab-list operation returned `notFound`, but independent
metadata/structure and named-tab reads of Trip Registry, Past Trips and Website
Schema succeeded. The earlier workbook-wide access diagnosis was incorrect;
see [connector diagnostics](connector-diagnostics.md). No rows have yet been
combined in the actual Sheet and neither tab was removed. User authorization is
recorded. Complete the source migration using the working named-tab operations:
read both tables, stage every record, source current trip dates,
verify exact preservation and write/read back the unified table before retiring
the old editable archive and activating its reader. Retiring the duplicate tab
is authorized as part of this verified consolidation; no repeat permission is
needed for that routine step. Preserve rollback evidence privately.

Keep PR #11 draft. This task authorizes no merge, deployment or publication.
