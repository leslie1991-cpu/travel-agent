# Current integration status

This is the status entry point for the PR #11 development work, updated
3 December 2026. It records implementation evidence, not a live deployment claim.
Keep this summary current when new evidence supersedes an older blocker.

| Area | Current boundary |
| --- | --- |
| Production | v74 is the user-reported release. This cleanup has not reverified the live site or published changes. |
| Shared Registry | Trips, Users and Profile media were written/read back. Old Trip Registry and Past Trips remain hidden formula-only compatibility views. Metadata and named-tab reads work; an isolated tab-list failure is not a workbook access blocker. |
| Production trip sources | JP3/CN4 retain Website Data. Stable stop IDs and display-card bindings are prepared; normalized migration/cutover is pending. |
| Dummy foundation | 35 normalized tabs, 37 Plan events, four days, shared Registry profiles, four optional backup choices, and prepared lunch/dinner polls. See the foundation record for source evidence. |
| Dummy preview | Shared rendering and synthetic regression checks are implemented. The local preview includes an explicitly unsaved itinerary rehearsal on the actual demo page; it is not a live Sheets connection. Two final independent reads of all 35 tabs and the shared profile directory matched and passed schema/privacy/preservation; this does not establish deployed sync or browser QA. |
| Runtime refresh | Read-only feed code exists. A deployed/configured/verified dummy feed and production cutover are pending. |
| Quiz | Local progress and v2 acknowledged service code exist. Existing real-trip endpoints alone do not prove this branch's service upgrade or cross-device activation. |
| Food choices | Shared lunch/dinner UI and isolated result writers exist. No dummy lunch endpoint is configured; Google activation/browser verification remain pending. |
| Flight check-in | Split per-passenger control: Sheet-owned airline link before completion, prepared ticket PDF after completion or inactive if absent; adjacent manual tick with device-local persistence. Airline URLs were read back in both M5 cells; dummy Flight services and Schema A71:C73 are prepared. No automatic airline action or completion write-back; browser QA remains pending. |
| Scheduling | The normalized Plan adapter, readable synthetic constraints, card popup, whole-group skip/restore, same-stay moves, dinner/return coordination and Undo have synthetic/HTTP regressions. The separate generated Google service supports Plan-only atomic writes/history but is not deployed. App-to-Sheet saves, automatic refresh, real Google identities and browser verification remain pending. Backup selection remains disabled. Backup selection/swapping remains disabled. |
| Japan migration | A further pair of complete live reads matched. Actual read-back of 35 entity tables covers 11 days, 30 base stops, seven prepared clocks, three flights/ten passenger records, three stays, all ten banks/100 quiz questions, 33 city/topic articles, 113 article notes, 38 citations and 36 journey groups/91 legs and all 23 detailed attraction guides with their galleries, highlights, visitor details and restaurant information. Together with the remaining legacy Sheet fields, it reproduces exact full source/public output with zero changes. The existing 113 media records and four Registry participant references remain staged. Rich attraction card/display bindings, remaining maps/artwork/climate, booking/private metadata and finance binding and the standalone reader/writer/refresh cutover remain unfinished. Website Data stays authoritative; no cutover occurred. |
| Review and release | Browser QA remains pending under the session policy block. No full integration release packet is certified. Restricted-access review stays paused. |
| Plugin | Dynamic GitHub retrieval and installed instruction synchronization remain unverified/pending. |

See [foundation](trip-table-foundation.md), [Registry trips](shared-trip-data-architecture.md#registry-trips),
[Registry profiles](shared-trip-data-architecture.md#registry-users), [activation](table-feed-activation.md)
and [handover gate](release-handover-contract.md#machine-checked-packet) for the exact contracts and evidence needed.
Private local capture paths are not evidence access for Work Chat. A completed
release handover needs an exact candidate SHA, fresh source checks, trusted
baseline/approval provenance, publisher access and actual verification outcomes.

Superseded plans and status reports are indexed in [history](history.md), with
immutable full text in Git and short compatibility pointers at their old URLs.
They are not independently maintained instructions. The former local
`Trip_Registry.md` now points to the live shared Trips table; its stale August
planning labels are preserved only in Git history. Legacy memory files remain
active workflow inputs; only obvious test-marker entries were removed and their
generated mirror was synchronized. Regression cases now live in
`website/tests/`, with data-only reusable fixtures and automatic suite discovery;
`website/scripts/test-website.cjs` remains the existing command. Approved artwork,
private source evidence, application data and memory automation are retained.

The three-pass documentation consolidation uses one root AGENTS.md for repository
and website instructions, one shared-data contract including Registry Trips and
Users, and one release-handover contract including the machine-checked packet.
Current references are updated; removed documents remain available in Git history.
Link checks now validate local section anchors as well as file existence. Distinct
component/service contracts and generated memory mirrors remain separate.

Meal-duration correction (3 December 2026): lunch and dinner each default to 90
minutes; users may shorten or lengthen either. The normalized dummy removes
the arbitrary 45-minute floor and mandatory exception prerequisite. Shorter
meals show nonblocking guidance; actual fixed/window/travel conflicts still
block. Dinner returns follow meal end plus the source-owned gap. Source Plan
values are unchanged. Scoped dummy Availability D/E meal rows 5,9,16,21,31,34,37,40,
Schedule followers!A1:C4 and Meal exceptions!A1:E5 were updated and reread;
shared Website Schema!C70 and C74 document the correction. Local preview only;
Google save/automatic refresh and external plugin synchronization remain pending.
