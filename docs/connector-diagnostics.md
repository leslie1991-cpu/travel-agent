# Connector diagnostics and access evidence

LEARN! lesson recorded on 3 December 2026 after an overly broad Registry access
diagnosis. The canonical rule is in AGENTS.md, with references in the travel
instruction entry points. This document records the incident, not another
independently maintained operating rule.

## Current verified observations

For shared workbook `10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M`:

| Operation | Observed result |
| --- | --- |
| `list_google_drive_sheet_ids_in_spreadsheet` | Returns `notFound` |
| `get_google_drive_file_metadata` | Returns the expected Registry spreadsheet metadata |
| `get_google_drive_sheet_metadata` | Returns the structure of Trip Registry, Past Trips and Website Schema |
| Named-tab read of Trip Registry | Succeeds; returns the two current trip records |
| Named-tab read of Past Trips | Succeeds |
| Named-tab read of Website Schema | Succeeds |

Therefore workbook-wide read access is not blocked. Use the working structure
and named-tab operations. The exact cause of the listing failure is unverified;
the error alone does not prove missing sharing, a wrong account or an expired
connection. Matching owner metadata does not identify the connector's account.
No sharing changes or reconnection are justified by the observed evidence.

Writes to the dummy workbook were already verified. That is evidence for that
workbook, not proof of a Registry write. No Registry source mutation was made
during this diagnosis. The combined trip table and shared-user migration remain
unapplied and need normal source inspection, preservation and read-back. These
are unfinished work, not a confirmed workbook-read access blocker.

## Correcting earlier status reports

Earlier Registry-wide `notFound` reports in the PR, integration notes and migration
documents were too broad. Preserve raw failures as historical observations, but
the current access status above supersedes them. Never use those older reports
to ask Leslie for permission already given or for an unsupported sharing remedy.

External Leslie Travel Agent plugin synchronization remains pending/unverified:
this session has no callable tool to inspect or modify that installed plugin.
Generate the canonical package from the exact Git commit and verify its hashes;
package generation is not evidence that the plugin imported or followed it.
