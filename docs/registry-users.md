# Registry-owned users

Leslie requested: “move users to Registry level”. Extend the existing shared
Registry workbook, not a new app database or a second live Registry.

## Tables

The shared workbook owns:

| Tab | Columns |
| --- | --- |
| Users | User ID, Name, 姓名, Portrait asset |
| Profile media | Asset ID, URL, Alt, 替代文字, Credit, Source URL |

Each trip owns:

| Tab | Columns |
| --- | --- |
| Participants | User ID, Order, Participation |

User IDs retain their existing values. Order is a unique positive safe integer.
Participation is explicitly `planned`, `attended` or `unconfirmed`. Do not infer
attendance from past dates. Cancellation/history needs a separate reviewed
contract; never erase membership or booking evidence to fit these three states.

Names and portrait references are edited only in the Registry. Trip-facing
names and portraits are derived read-only views; no manually maintained local
copies. Keep booking-specific passenger names and identities as source evidence
with explicit links to the shared user. Name matching is not identity resolution.

Public display profiles contain no Google identities, editor roles, credentials,
quiz counters or stored attendance totals. Authentication and editor allowlists
remain server-owned. Quiz results/votes remain scoped to their original trip
services; user selection alone grants no write permissions.

## Implemented code

`website/scripts/registry-users.cjs` validates the two shared tables, joins a
trip's stable participant references, and selects only the profiles and assets
that trip uses. Unknown users, invalid ordering, missing portraits, duplicate IDs,
unexpected columns and duplicate local/shared profile authorities fail validation.

`stage(tripTabs)` prepares a read-only migration draft from the existing dummy
layout. It moves the profile fields and portrait media out of the proposed trip
tables and replaces People with reference-only Participants. The shared join
creates a temporary in-memory projection for the legacy prototype reader; it
does not write an editable People table back into the workbook. All original
typed trip values and complete public output must compare equal, apart from
irrelevant keyed-media row order. Gallery and banner references are checked so
moving portraits cannot silently remove unrelated media.

The local preview compiler accepts these shared tables via `sharedProfiles`.
Tests verify one shared-name edit reaching two trip inputs, exact unchanged
public output, retained profile IDs and no export of unrelated directory users.
The production importer/services still require their coordinated cutover.

## Actual shared directory created; reader cutover pending

Later on 3 December, the dummy's four fictional profiles were moved into this
same directory without changing the four original real profiles. The current
tables cover Users!A1:D9 and Profile media!A1:F9: eight records, four real and
four explicitly labelled fictional. The dummy's Participants!A1:C5 references
the fictional IDs; portrait records were removed from its trip Media after
shared read-back. People remains hidden solely for existing human display
formulas. The new dummy reader joins Registry; production readers and that
human cache's automatic derivation remain pending. See [the foundation](trip-table-foundation.md).

On 3 December 2026, Users!A1:D5 and Profile media!A1:F5 were populated in the
existing Registry and read back exactly. The four stable IDs and bilingual names
match both current trip sources. The first four portrait metadata columns match
across both trips. Immutable GitHub asset URLs returned HTTP success; existing
attribution remains unchanged, with no invented photographer/licensing claim.

Users: https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=353394751

Profile media: https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=64972899

The directory is prepared for shared ownership. Existing trip profile fields were
retained until the production importer/services can join Registry users and derive
trip display fields safely. Editing Users does not yet update published profiles.
Do not maintain those copies independently or claim the application cutover is
complete. Next: migrate trip membership to stable references, verify full-source
and public parity, activate the coordinated reader, then retire local profile
copies. No attendance was inferred, no authentication configuration changed and
no trip workbook was edited in this Registry task.

No merge, deployment or publication is authorized by this change. External
Leslie Travel Agent plugin synchronization remains pending and unverified.
