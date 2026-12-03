# Website–Sheets integration audit

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Read-only audit on 2 December 2026, against release branch commit `d5c257f`.
This is planning evidence, not a release certificate or an implementation.
The approved behavior is defined in [low-friction operations](low-friction-operations.md).
No trip, result, permission, deployment or production setting was changed.

## What works, and what does not yet exist

| Area | Implemented | Current configuration / verification | Missing for the approved experience |
| --- | --- | --- | --- |
| Quiz results | Separate Apps Script service; bounded results tab, server scoring, revisions, local durable outbox | Existing user-supplied deployment returned valid read responses for both trips; neither current overview config contains its sync endpoint | Matching write acknowledgement, actual activation, real write/read-back and browser verification |
| Dinner preferences | Separate service; multiple reversible votes, exact source choices, matching acknowledgement and conflict handling | Neither trip config contains its voting endpoint; JP3 has one prepared dinner ballot, CN4 has none | Deployment, source choice preparation, reliable rapid/offline multi-choice interaction and real activation |
| Itinerary changes | Authenticated single-owner request service and local synthetic scheduling playground | Neither trip config contains its editor endpoint; service writes pending requests only | Two authenticated editors, constrained direct saves, reversible group skips, conflict-safe writes and Undo |
| Automatic refresh | Local Node watcher validates fresh matching reads and retains last good private preview | Published renderer reads embedded data; reload reloads the page; minute timer updates the age label | A filtered live data feed, browser refresh/reconciliation and last-good recovery on the existing site |
| Shared identity | Remembered browser-local participant selection and portraits | Four participant IDs prepared in both trips; synthetic identity-isolation tests pass | Authentication for privileged edits; selected profile must never grant write permission |
| Quiz themes | Five source-configured themes in each trip, plus additional named banks | Food, Geography, History & culture, Attractions, Mixed bag | The requested six-theme arrangement remains a source preparation task |

“Service exists”, “endpoint responds”, “source configured”, “write persisted” and
“works on the published site” are separate claims. This audit establishes none of
the last two for the shared services.

## Evidence and access limits

Fresh read-only Website Data inventories succeeded for JP3 and CN4. These were
configuration inventories, not full evaluated-source release validation. In
particular, formula text is not an evaluated finance result.

Both trips have 30 dated source stops, with no explicit K-column stop IDs and no
route `sourceId` references in the inspected records. Cross-day editing must not
use display names or row positions as identity. CN4 has `timelineTiming: planned`;
JP3 does not have that policy configured. Enabling a policy is not a substitute
for preparing its required timings and constraints.

The shared Registry and Website Schema workbook could not be read in this
workspace. Both attempts returned:

```text
Error getting sheet formulas: notFound: File not found: 10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M.
```

Work Chat's access is separate and must not be assumed to transfer here.
An HTTP read of the live site's root returned `403 Forbidden`; no browser QA or
live-render verification was performed. Existing browser restrictions were not
bypassed.

The existing quiz deployment returned HTTP 200, protocol v1, five catalog entries
and no result rows for each trip, with an allowed cross-origin response header.
That proves the read path responded at audit time. It does not establish POST,
real Site-origin CSP/CORS behavior, persistence, deployment source parity or
two-phone operation. No synthetic participant scores were written to real Sheets.

Private inventories, probe results and test logs remain in ignored
`website/.private/sync-audit/`. No raw source snapshots belong in this document
or GitHub.

## Confirmed quiz acknowledgement defect

The current client validates the returned catalog and aggregate rows, then drops
the pending upload. Neither the reply schema nor that check proves this attempt
and revision was saved. See `quizSyncDecode`, `quizSyncRequest` and
`quizSyncFlush` in [the application](../website/src/index.html), and the response
construction in [the service](../website/quiz-sync/Code.gs).

A network-free probe using the actual frontend functions and the existing
synthetic service harness produced:

| Observation | Result |
| --- | --- |
| Pending payloads before reply | 1 |
| Reply | Valid current catalog, empty aggregate rows |
| Persisted synthetic server rows | 0 |
| Pending payloads after reply | 0 |
| Frontend status | `synced` |
| Local answer retained | Yes |

The answer remains on that browser, but its pending shared upload is lost. This
is a missing acknowledgement guarantee, not evidence that real scores were lost.
Repair must require a matching persisted attempt, revision and request hash
before clearing the exact queued payload. A catalog GET is never a save receipt.
The [acceptance matrix](sync-acceptance-matrix.md) specifies the new regression.

Only aggregate progress and scores are shared today. Answer selections, current
question and cross-device answer resume are not shared; do not advertise them.

## Dinner reliability and preparation

The [dinner service](../website/dinner-voting/Code.gs) already uses a narrow
fixed-tab protocol, optimistic revisions, idempotent requests, fresh catalog
checks, locking, read-back and matching acknowledgements. Preserve these rather
than replacing it with the quiz protocol.

The frontend has one pending ballot per context and disables vote controls while
pending. This prevents accumulating several rapid or offline taps. A conflict
clears the pending operation and requires refresh/re-vote. Multiple preferences
are supported as data, but the interaction still needs work for a frictionless
four-person app. There is no general background polling guarantee.

CN4's ordinary meal records do not constitute restaurant-choice ballots. Normal
Chat must prepare real choices and stable IDs; Codex must not invent restaurants
or introduce final-decision, reservation or payment workflows.

## Itinerary editor boundary

The [current service](../website/itinerary-editor/Code.gs) checks a single
`EDITOR_OWNER`; its [manifest](../website/itinerary-editor/appsscript.json) is
`MYSELF` / `USER_ACCESSING`. Its sole write target is Schedule Requests with
`pending_review` status. It does not modify Website Data.

The [pure adapter](../website/scripts/itinerary-edit.cjs) understands same-day
timing aliases and produces pending cross-day proposals. The separate
Google-hosted editor is an English request form. It has no production group
skip/restore, two-editor authorization, direct day moves or Undo.

The [playground](../website/scripts/schedule-playground.cjs) demonstrates linked
dinner/return timing, rest, reversible skips and moves using explicitly synthetic
constraints. Its passing tests do not verify real opening hours, rail/ferry
cutoffs, city windows or travel estimates.

## Refresh boundary

The [watcher](../website/scripts/sync-sheets.cjs) is a local credentialed process.
It supports fresh independent reads, strict validation, private source history
and last-good preview retention. It does not publish or run inside Sites.

Application initialization reads the embedded `trip-data` element. The refresh
button calls `location.reload()` and the interval updates snapshot age. Neither
retrieves current itinerary data from Sheets. Automatic data refresh requires a
new read-only runtime feed and is separate from automatic code deployment.

## Tests actually run

Node **24.22.3**, six focused suites, all exit 0:

| Script in `website/scripts/` | Scope |
| --- | --- |
| `test-quiz-sync.cjs` | Synthetic service/client, scoring, outbox, stale catalog; does not cover the valid-but-nonacknowledging reply above |
| `test-dinner-voting.cjs` | Synthetic multi-choice writes, retries, acknowledgements and conflicts |
| `test-itinerary-editor.cjs` | Queue-only writes, identity, immutable content and synthetic source checks |
| `test-schedule-playground.cjs` | Illustrative scheduling constraints and reversible prototype behavior |
| `test-sheets-sync.cjs` | Synthetic fresh reads, local generation, privacy/preservation and failed-update retention |
| `test-user-profile.cjs` | Source identity, browser storage isolation and profile ownership |

The editor suite used the existing pinned `core-js-pure` 3.47.0 through
`NODE_PATH`; no dependency files were changed. These tests do not certify real
Google deployment, browser geometry, current live trip completeness or release
readiness. No new GitHub Actions run is claimed for this documentation audit.

## Platform constraints that affect the design

- Google [Session identity](https://developers.google.com/apps-script/reference/base/session)
  can omit the active email in unauthorised / owner-executed contexts. A supplied
  profile ID or email is not authenticated identity.
- [Web app execution identity](https://developers.google.com/apps-script/guides/web)
  determines whose permissions apply. Validate both real editor accounts in the
  chosen deployment before enabling direct writes.
- [Script locks](https://developers.google.com/apps-script/reference/lock/lock-service)
  coordinate script executions. They do not lock out a person editing the Sheet.
- [Edit triggers](https://developers.google.com/apps-script/guides/triggers)
  do not fire for API/script writes. Explicit invalidation and periodic
  reconciliation are required.
- [CacheService](https://developers.google.com/apps-script/reference/cache/cache)
  allows 100 KB per key and is not durable storage. Cached preview measurements
  were approximately 351 KB for JP3 and 312 KB for CN4, before any proposed feed
  optimization. Do not assume one whole trip fits in one cache entry.

Next: [implementation plan](sync-implementation-plan.md),
[acceptance matrix](sync-acceptance-matrix.md), and
[publication handover contract](release-handover-contract.md).
