# Current integration status

This is the status entry point for the PR #11 development work, updated
3 December 2026. It records implementation evidence, not a live deployment claim.
Keep this summary current when new evidence supersedes an older blocker.

| Area | Current boundary |
| --- | --- |
| Production | v74 is the user-reported release. This cleanup has not reverified the live site or published changes. |
| Shared Registry | Trips, Users and Profile media were written/read back. Old Trip Registry and Past Trips remain hidden formula-only compatibility views. Metadata and named-tab reads work; an isolated tab-list failure is not a workbook access blocker. |
| Production trip sources | JP3/CN4 retain Website Data. Stable stop IDs and display-card bindings are prepared; normalized migration/cutover is pending. |
| Dummy foundation | 31 normalized tabs, 37 Plan events, four days, shared Registry profiles, four optional backup choices, and prepared lunch/dinner polls. See the foundation record for source evidence. |
| Dummy preview | Shared rendering and synthetic regression checks are implemented. The local preview is snapshot-only. The latest lunch capture is one full live read, not paired release evidence; the earlier paired backup reads are historical. |
| Runtime refresh | Read-only feed code exists. A deployed/configured/verified dummy feed and production cutover are pending. |
| Quiz | Local progress and v2 acknowledged service code exist. Existing real-trip endpoints alone do not prove this branch's service upgrade or cross-device activation. |
| Food choices | Shared lunch/dinner UI and isolated result writers exist. No dummy lunch endpoint is configured; Google activation/browser verification remain pending. |
| Flight check-in | Split per-passenger control: Sheet-owned airline link before completion, prepared ticket PDF after completion or inactive if absent; adjacent manual tick with device-local persistence. Airline URLs were read back in both M5 cells; dummy Flight services and Schema A71:C73 are prepared. No automatic airline action or completion write-back; browser QA remains pending. |
| Scheduling | Default queue plus disabled normalized immediate/flexible adapters exist. Real constraints/routes, remaining structured integration, Google identity/write/read-back and browser verification are required before activation. Backup selection/swapping remains disabled. |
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
