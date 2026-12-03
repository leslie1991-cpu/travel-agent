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

## Actual Sheet migration: pending implementation

For shared workbook `10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M`,
the tab-list operation returns `notFound`, but metadata, structure and direct
named-tab reads succeed. The earlier workbook-wide access diagnosis was too
broad; see [connector diagnostics](connector-diagnostics.md). No shared
Users/Profile media tabs have yet been written and no trip People records were
removed. Do not describe the source migration as complete or as blocked on
confirmed workbook-wide read permissions.

Continue through the working targeted operations:

1. Read all existing Registry tabs and relevant trip source tables; preserve
   existing Registry, Schema and Past Trips records.
2. Reuse existing authoritative user records if present. Review differences by
   stable ID; never overwrite a newer name/portrait or guess identity matches.
3. Write shared Users and Profile media and reread every value.
4. Validate every dependent trip's references, booking identities, media and
   full-source/public preservation before switching the source owner.
5. Replace the dummy trip People source with reference-only Participants and
   derived roster formulas, retaining history outside competing editable sources.
6. Test a fresh shared-profile edit through dependent output, plus browser QA.

The Registry write and verified read-back must precede source removal. Stage
files/caches are private evidence, not another editable database. Keep real-trip
migration, runtime service activation and publication as separate gates.
No merge, deployment or publication is authorized by this change.
