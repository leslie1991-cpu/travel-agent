# Current integration status

This is the status entry point for PR #11 development, updated 4 December 2026.
Implementation, installed Google services, real source preparation and published
website behavior are separate checkpoints. None alone proves full integration.

## Current verified checkpoint

Two fresh complete reads of each trip's 14 compact domains matched, as did the
paginated Source layouts, evaluated finance and shared Registry/profile/routing
reads. Both reconstructed 104-table sources passed strict schema, public privacy,
full-source preservation against the retained checkpoint and populated-field-loss
checks, with zero populated-field losses. Actual deployed feed replies match the
fresh public projections. No trip content, participant score or vote was created
by this validation.

The Google owner connection is now verified as Leslie’s account through
official clasp. Both existing feed and quiz projects were matched to their exact
stable deployment IDs; private backups of HEAD and deployed versions are retained.
The four exact service packages were uploaded and read back byte for byte. The
feed is upgraded in place from version 5 to 6; its probe matches the tested
package, and both real trip responses match the validated public revisions. Food
Votes and the authenticated editor have new backend deployments, both version 1.
No new website was created. This supersedes the earlier “not logged in”
diagnosis; no further Code.gs copy is the planned deployment path.

The existing quiz is upgraded in place from version 1 to 2. Its former
`v:1 / invalid_request` protocol mismatch is resolved. All three public deployment
probes match the clean tested package. Real quiz, dinner and lunch catalog reads
for both trips match the compact-source compiler: five quiz themes each, one
Japan dinner ballot, and no other prepared meal ballots. At that initial
checkpoint all result collections were empty; no fake participant scores or votes
were created. A later 4 December read found one
real completed Japan quiz attempt; its service summary matches the direct
Quiz Results row. The subsequent real China test also persisted a completed
attempt, despite its browser reporting Sync unavailable. Food collections remain
empty at the catalog check; no fake result was inserted.

The owner reports the feed, quiz and food registration functions completed.
Food and editor endpoints remain unconfigured in the trip Sheets. Independent
full-source/routing review passed; Service routes!K2:K3 was changed to Reviewed
and reread for result registration only. This does not activate scheduling or
publish the website.

The full Node 24 suite passed all 92 discovered tests and release-wrapper checks
at `a0e91d8`. The subsequent code commit `89f86dc` passed GitHub CI. Independent review covered compact restaurant projection, aliases,
fixed branch/split preservation and generated coordinators. The expanded 96-test
suite passed for the subsequent journey-meal and protected-arrival changes;
a focused package regression also passed for explicit web-app execution/access settings. These code checks do not establish actual
Google writes or browser behavior. The follow-up suite passed all 97 discovered
Node 24 regression files and the release-wrapper checks; focused final transport
and client-preflight tests also passed independent review. The real browser test
exposed a 12-second client deadline; the reviewed fix uses a bounded 60-second
wait and makes preflight derive that same budget. Delayed valid ACKs and
persisted-before-timeout duplicate retries have synthetic regression coverage.

The session's browser-policy block remains in effect. One real Japan completed
quiz result and a subsequent real China attempt are now verified in both
the result Sheets and service summaries;
the raw browser write acknowledgement was not captured. After the timeout fix,
Leslie confirmed Shared results up to date on the China preview, and all three
real result records match direct Sheet and service reads. This verifies the
reported preview save/confirmation path, not production, a second device or full
browser QA. Host/browser refresh, authenticated scheduling and publication
remain unverified. Restricted-access review remains paused. No complete
integration release packet or publisher handover is certified.

## Implementation and activation boundaries

| Area | Current boundary |
| --- | --- |
| Production | v74 is the user-reported release. This integration work has not reverified or republished the live Sites project. |
| Shared Registry | Trips, Users and Profile media were written/read back. Old Trip Registry and Past Trips are hidden formula-only compatibility views. Metadata and named-tab reads work; an isolated tab-list failure is not a workbook-access blocker. |
| Trip sources | Both trips have 104 typed sections in 14 functional tabs. The development importer selects compact sections, and the existing Google feed reads them. The upgraded feed, quiz and food services read compact sources through reviewed routes. Retained Website Data copies are frozen compatibility/rollback records, not independent editable sources; remaining dependencies must be checked before deletion. China's finance binding still explicitly uses Website Data!M17. No Sites source switch is claimed. |
| Runtime refresh | Sheet-owned feed endpoints are configured in both Trip / Services sections. Actual feed responses, public revisions and unchanged-revision responses pass the shipped client decoder; follow-up localhost-origin GETs receive an allowed final CORS response. This is transport/contract evidence, not browser/CSP or automatic-refresh interaction QA. Production cutover remains pending. |
| Automatic trip registration | Registry-driven registration and owner-installed 15-minute triggers are implemented/tested. Future prepared trips require Registry rows and reviewed baselines rather than pasted per-trip IDs. The owner reports all three registration functions completed. Actual compact quiz and meal catalog reads pass; future-trip trigger discovery still needs a real prepared-trip check. |
| Result routing | Service routes!A1:K3 was written/read back with both trips now Reviewed after independent source review, exact reviewed layout pins and original finance bindings. Explicit aliases preserve legacy stored Trip IDs and histories. Only independently reviewed routes may activate; a matching current digest cannot approve itself. |
| Reviewed revisions | A private-review reader supports exact owner-controlled approvals, retained source/review archives, structural and same-layout changes, replay rejection and caught-failure rollback. It is installed in feed version 6 and passes the exact deployment probe; both unchanged real public revisions remain intact. |
| Quiz | Local progress, server-scored v2 acknowledgments, previous-version summaries and a source-owned reset epoch are implemented. The six-theme/epoch migration is freshly rebased and tested privately: only Themes, Links and Settings change; all existing questions, theme IDs and the current feed setting survive. It is not written to active catalogs and requires compatible host/client publication first. The upgraded deployment and owner setup now pass catalog verification; real attempts in both trips now match direct Sheet and service reads. China initially reported Sync unavailable despite persistence; after the timeout fix the user confirmed Shared results up to date, backed by matching Sheet/service records. Production and second-device checks remain pending. No fake participant score was created. |
| Food choices | Shared lunch/dinner rendering and isolated fixed result-table writers are implemented. One combined Food Votes service supports separate meal scopes, aliases, rollback and future-trip registration. The combined backend version 1 is deployed; no real vote or Sheet-owned service endpoint was written. Owner setup and actual read-only catalog verification passed. Real preference save/read-back and browser verification remain pending. |
| Reusable restaurants | An optional five-section compact pool supplies canonical restaurants, area bindings, verified directed access and old-choice aliases. Public export and voting catalogs use the same projection; 30 minutes qualifies and 31 does not by default. Full source retains excluded choices/evidence. Both real sources remain compatible without these optional sections; real-trip area evidence has not been invented. |
| Flight check-in | Each passenger has a Sheet-owned airline link before completion and a prepared PDF or inactive action afterward, with an adjacent manual tick stored on the device. Airline URLs and source documentation were read back. Completion write-back and browser QA remain outside the verified checkpoint. |
| Scheduling | Same-day and optional structural adapters support prepared time changes, moves, reorder, group skips/restores, durable retries, bounded history and guarded Undo. Fixed embedded transfers, fixed parallel branches and fixed split clusters preserve their original clocks/content. Journey meals retain their identity/text/placement while deriving timing. Optional scope can protect whole arrival dates from edits. These paths have synthetic source/generated-service coverage and independent review, but are not activated on real trips. |
| Scheduling access | The owner reports the allowlist setup completed for Leslie’s verified Google account only; its helper verifies the property read-back. Emily is not enabled until her Google address is supplied. Profile selection never grants edit permission. No authenticated real-trip write is claimed. |
| Release and plugin | The complete handover still needs actual service configuration, real source readiness, Google save/read-back, browser/host checks and publisher-accessible evidence at the exact candidate SHA. External Travel Agent plugin synchronization remains pending. |

## Remaining real-source preparation

The latest readiness audit reports four Japan issues and five China issues.
Both real Planning tabs lack Schedule fields and verified route/constraint
bindings. The [exact source checklist](integration-source-readiness.md) records
the canonical tabs/sections, fields and retained meal dates without inventing
missing cell addresses. Japan also needs prepared timeline timing and either supported arrival
editing or explicit protected-arrival scope. China needs prepared journey-meal
recipes for its arrival, island and departure-day structures. Implemented
adapters do not supply opening hours, city windows, travel allowances or booking
evidence. Normal Chat prepares these facts in Sheets; Codex must not guess them
to enable controls.

Editable rich arrivals, movable embedded transfer legs and flexible split/parallel
layouts remain unsupported. Explicitly fixed variants and whole protected arrival
dates have narrower implemented contracts. Meals stay on their own dates and
cannot be skipped. Backup selection/swapping remains disabled. No source content
may be flattened or deleted to satisfy an adapter.

Fresh named-tab reads found nine existing Japan dinner options on 6 March and no
China Food Meals/Food Options data rows. Existing Osaka recommendations do not
establish lunch service or verified 30-minute access. Real restaurant pool and
route preparation remain distinct from the working synthetic dummy.

The public live `/trips.json` was read separately: both published trips have
five quiz themes, no reset epoch and no configured data feed. This proves the
missing production refresh binding; backend installation alone cannot repair
that published snapshot. A separate published-quiz fingerprint check found all
five Japan themes match the service, while China Food, Geography and Attractions
remain stale. Both published trips also lack `overview.quiz.sync.endpoint`,
while both current Sheet models contain the correct quiz and feed endpoints.
The user’s real Japan test showed “Saved in this browser · no device sync”;
the initial result reads were empty. A later Japan attempt is present in both
the Sheet and service; the subsequent China test also persisted a result. This
does not change the published configuration diagnosis. Neither published trip is a valid shared-save
test until its configured current model is released. Updating the service alone
does not update these published settings or China questions. Six-theme/epoch activation must stay paired with a
verified host/client cutover so current live answers do not become stale.

Owner registration created separate fixed Lunch Votes and Dinner Votes stores.
Their headers were read, their new tabs formatted with Arial 10, muted green
headers and unfrozen columns, and headers reread unchanged. Current metadata
counts 27 Japan tabs and 31 China tabs; the 14 content domains did not multiply.
Real result save/read-back remains separate from these header/format checks.

## Japan follow-up after China confirmation

Leslie subsequently reported Japan showing Sync unavailable with all remote
standings unknown. The fresh Japan served-client/model/catalog/CORS preflight
passed. This does not establish which runtime an already-open tab is executing.
The app's reload icon previously refreshed data only when a feed was configured,
so it could retain the pre-fix 12-second JavaScript after a server update. The
control now performs an actual page reload; automatic Sheet refresh and quiz
Refresh retain their separate data-only behavior. A previously open page needs
one browser reload to acquire this change. The screenshot alone does not prove
that a fresh 60-second Japan client failed. After an actual browser reload Leslie confirmed Shared results up to date on
Japan as well. This independently confirms each preview path; neither result
certifies production, second-device interaction or full browser QA. Both sources
still have five active themes; the six-theme migration remains staged.

## Active delivery sequence

The immediate lane is a **client compatibility release**, followed by the
six-theme source migration and the remaining full integration. Do not conflate
these milestones or use the full-integration packet to bless a subset.

- **Backend:** existing feed/quiz upgrades and Registry setup verified; no repeat
  owner code copy or initialization is needed for the current five-theme test.
- **Actual save evidence:** real Japan and China completed attempts match direct
  result-Sheet and service reads. No agent-created score. After the timeout fix,
  Leslie confirmed Shared results up to date on China; three real rows match
  direct Sheet and service reads. The raw network ACK was not captured.
  China had reported Sync unavailable despite persistence. The actual old client GET
  aborted at 12 seconds; successful service reads measured 13.1 seconds for China
  and 20.4 seconds for Japan. The client deadline and prerequisite probe must
  now share a bounded 60-second budget. The preview was regenerated/restarted
  with that client; existing open tabs need a refresh. Deployed services need no
  reinitialization. The user-confirmed China preview path passes; full browser
  QA and the production cutover remain pending.
- **Client:** corrected five-theme preview is served at port 8081. The production
  model still lacks quiz and feed endpoints. Run the read-only client preflight
  in [the quiz contract](quiz-results-sync.md#published-client-compatibility-before-a-save-check)
  before asking for another test; do not treat configured Sheets as a published
  client. Preserve the existing source epoch and all real attempts during this lane.
- **Next publication work:** prepare normal fresh-source, privacy, preservation
  and release evidence for the explicitly scoped compatibility candidate. Approved
  browser QA, publisher access to private evidence and scope-specific publication
  authorization remain required. The full-integration gate stays blocked until
  all its required features and real source constraints are ready.
- **Then:** after a compatible host/client cutover is verified, freshly rebase and
  independently review the prepared six-theme migration; retain result history.
  Scheduling constraints and the separate food/editor activation work remain
  tracked above, not silently included in this prerequisite release.

## Preserved migration and setup evidence

- Japan's standalone importer reconstructed all 7,998 original source leaves,
  with exact paginated table/layout read-back and no legacy itinerary/cache read.
  Its Finance export!B2 retains the original M20 query formula and evaluated
  actual-expenditure data. Later compact consolidation superseded the intermediate
  115-tab layout: Japan had 25 total tabs at consolidation, with Dashboard retained.
- China retains all eight days and the approved 1–1–5 itinerary in its compact
  source. Its existing reviewed-migration feed accepted paired complete reads.
  Preferences and Plan history are private; the workbook had 29 tabs at consolidation.
  Legacy Website Data remains frozen for finance and other service dependencies.
- On 4 December, Japan's missing Finance Summary caused #REF! in both finance
  exports. The original saved formula inventory was restored at D1, F1, Q1, U1,
  B2 and B3, without recreating transactions or substituting booking totals.
  Exact formula read-back and matching evaluated exports passed. Both feeds then
  returned `ok:true` against existing private state, without baseline resets.
- The owner previously deployed `sheet-services-v1`. Both capability probes
  passed. JP3 Trip!A67:E68 and CN4 Trip!A55:E56 were written/read back for the
  dataFeed row and moved End marker. Other public content digests stayed equal.
  This proves source/client agreement, not CORS, browser refresh or Sites release.
- The normalized dummy has 37 tabs, 37 Plan events, four days, shared profiles,
  four optional backups and reusable meal polls. Food shortlist!A1:J4 and Food
  meals!A1:F9, related Travel links and setup cells were written/read back with
  explicit fictional route evidence. All 35 pre-existing tabs were retained.
  The area-aware preview supersedes the earlier city-only seven-by-three poll
  checkpoint. Its local itinerary rehearsal is explicitly unsaved.
- The meal-duration correction uses a default 90 minutes for lunch/dinner,
  allowing shorter or longer values. Short meals receive guidance; actual
  prepared constraints alone block conflicts. The dummy Availability meal rows,
  Schedule followers!A1:C4 and Meal exceptions!A1:E5 were updated/read back.
- Shared Website Schema updates already verified include C70/C74, A71:C73,
  C1/C3/A78:C80, A81:C88 and A89:C97. These document meal timing, flight actions,
  services, routing, protected structural transactions and compact food pools.
  C88 and A93:C97 were most recently updated/read back, with Arial 10 wrapped
  body cells. C95:C96 uses configured authorized editor identities rather than
  requiring two accounts; Leslie is the only intended editor for now.

## Verification and handover contract

The source-driven bilingual render audit passed 46 view/theme round trips.
Boundary days retain the approved quiz plus two topic controls and keep extra
source articles inside the final panel. Mutation tests reject dropped retained
articles or a missing final-day quiz. These checks do not establish browser
geometry, keyboard behavior or mobile layout.

One immutable coordinated package builds feed, quiz, combined Food Votes and the
separate authenticated editor. Byte-bound probes detect old/wrong installations
without reading Google storage. Packages reject stale receipts and wrong setup
profiles; they do not deploy, review routing, reset histories or certify release.
The final package must be rebuilt at the exact clean candidate SHA after checks.

Private local files are not publisher-accessible evidence. Follow the
[machine-checked handover gate](release-handover-contract.md#machine-checked-packet)
before calling the consolidated Work Chat handover ready. No Sites publication
or full-integration completion is claimed by this status document.

See [Japan migration evidence](normalized-migration-review.md#standalone-integration-implementation--3-december-2026),
[foundation](trip-table-foundation.md), [compact layout](compact-trip-layout.md),
[Registry trips](shared-trip-data-architecture.md#registry-trips),
[Registry profiles](shared-trip-data-architecture.md#registry-users),
[shared service routing](registry-service-routing.md#activation-and-proof),
[activation](table-feed-activation.md), [scheduling](scheduling-flexible-source.md)
and [food pools](dinner-voting.md#optional-compact-restaurant-pool).
Superseded plans are indexed in [history](history.md); Git retains their complete
text. Canonical instructions, approved artwork, private evidence and memory
automation remain intact.
