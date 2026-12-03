# Integration build status

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

> Latest dummy foundation: 30 normalized tabs and a Registry profile join passed
> paired live reads, strict public projection and full-table preservation.
> Five fictional route points, a scoped profile popup and four separate backup
> attraction choices are in the refreshed
> local preview. See [exact changes and remaining gates](trip-table-foundation.md)
> and [Google activation package](table-feed-activation.md). Google deployment,
> browser verification and both real-trip migrations remain pending. The latest
> shared Schema additions are A61:C70; older access failures below are history.
> The backup pool leaves all 37 Plan events unchanged; selection/swapping stays disabled.
> Prepared lunch preferences now share the Food choices UI with dinner, using
> isolated browser state and optional fixed Lunch Votes writes. No lunch Google
> endpoint is configured; automatic real-trip integration remains pending.

> Registry update, 3 December 2026: actual Trips, Users and Profile media tables are now populated and verified. The old trip tables are hidden derived compatibility views. See [trip migration](registry-trips.md) and [profile cutover boundary](registry-users.md). Registry access is resolved; runtime services and production profile integration remain separate.
> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


This updates the historical [read-only audit](sync-integration-audit.md).
Leslie subsequently authorized implementation. Code is on a separate feature
branch based on merged PR #10 (`a8d4621`). No service deployment or Sites
publication has occurred. The verified source preparation below is now applied. The audit's earlier findings remain a record of that earlier SHA.

| Package | Built | Activation / remaining work |
| --- | --- | --- |
| Quiz acknowledgement | Protocol v2 requires exact persisted attempt/revision/SHA-256 payload acknowledgement; valid non-ACK replies retain outbox; legacy queued payloads retry as v2 | Update existing service before frontend activation; v1 read clients remain supported; real Google write/read-back/browser test pending |
| Dinner preferences | Durable per-choice intents, rapid/offline taps, reload recovery and bounded conflict rebase preserving unrelated remote choices | Separate deployment and real endpoint/configuration; CN4 choices need source preparation |
| Automatic data feed | Read-only Google service, shared strict validators, private full-source last-good state, public projection, browser polling/backoff/dialog deferral | Registry/Schema access, trusted private baseline transfer, real Google deployment, source endpoint and host/browser/quota verification |
| Editor identity | Up to two private allowlisted independently authenticated Google accounts; every RPC checks identity; legacy single-owner property remains compatible | Set Leslie/Emily accounts privately; verify actual Google access. Default writes remain queue-only; optional immediate mode is disabled |
| Scheduling kernel | Strict source-only constraint schema; meals/city/windows/travel/fixed locks; linked changes, retained group skips, identity-preserving day moves, conflict/Undo validation | Stable IDs are prepared; verified constraints are absent; conservative same-day adapter/history is built separately; source-prepared flexible adapter and shared skip/move rendering now exist; real-trip structural integration/activation remain blocked |
| Same-day source transactions | Synchronizes bilingual source clocks, route timing, O:R schedules and explicitly bound journey/hotel-return clocks, including retained journey meals, prepared separate dinner, split clocks, parallel branches and composite meal journeys; one atomic source/committed-journal batch; exact retries, authenticated cancellation, read-back and narrow Undo | Disabled; both trips lack verified constraints and journey bindings; IDs are prepared. Arrival layouts and movable embedded transfers remain code gaps. Requires coordinated editing/protection, real Google two-account tests and browser QA. Does not implement skip/day moves or visit reordering |
| Flexible canonical source | Prepared route catalog, group skip/restore, both-direction moves, reorder, rebuilt journeys, retained original-day references, dotted disclosures and conditional Google editor controls; actual generated-service and client tests | Disabled. Requires normalized source plus verified replacement routes. Separate dinner/arrival, split/parallel and embedded transfer structures still need integration; see [contract](scheduling-flexible-source.md) |
| Handover | Portable evidence contract and developer/publisher prompts | Private evidence transfer and deployment verification remain actual operator steps |

No service is marked activated by unit tests. The existing quiz endpoint was inserted in both Sheets; dinner/editor/feed endpoints
remain absent. Endpoint presence alone is not verified cross-device synchronization. No raw source, scores, documents or credentials are
committed. At the initial audit, the Schema call failed and no documentation
cells were changed. Access is now resolved; see the later verified changes above.

Build/test from the repository root with Node 24:

```sh
npm --prefix website/itinerary-editor ci --ignore-scripts --no-fund --no-audit
node website/scripts/test-website.cjs
```

The full existing suite includes the new real-source-code synthetic feed and
constraint tests. Existing CI runs the same suite. They test privacy/export,
preservation, bilingual rendering, shared components, offline/idempotent saves
and historical compatibility; they do not replace fresh evaluated-source release
checks, Google activation or rendered mobile/desktop QA.

See [feed setup](trip-data-feed.md), [quiz setup](quiz-results-sync.md),
[dinner setup](dinner-voting.md), and
[scheduling prerequisites](scheduling-constraint-contract.md). Keep restricted
review paused and external plugin synchronization pending.

## Historical source inspection — 2 December

Fresh formula reads on 2 December 2026 reconfirmed that both trips lack explicit
Stop IDs at `Website Data!K2:K31`, source scheduling constraints/journey bindings,
and feed/editor endpoints at `M2`. JP3 also lacks the fully prepared planned
timeline policy. Both still have five prepared quiz themes. These formula reads
are not evaluated-source release validation. Registry/Schema access still returns
`notFound`; documentation cells changed: none. No source cells were written.

See [the morning handover](overnight-sync-handover.md) for the distinct source,
implementation, activation and publication gates. Work Chat is not assigned the
remaining real-source structural integration as a publication chore. The
normalized flexible adapter is implemented; it is not activation evidence.

## Handover readiness enforcement

The read-only [v2 handover gate](handover-gate.md) rejects incomplete integration
scope, stale/mismatched checks, unevaluated source reads, unresolved historical
or preservation failures, missing private evidence, unverified publisher access
and missing authorization/live/rollback records. It consolidates safe field-path
diagnostics. Regression fixtures test the validator only; **PR #11 remains not
ready for the full integration handover**. No actual release packet was certified.

## Verified source preparation — 3 December

Both workbooks now have the existing quiz deployment in `Website Data!M2` and
30 stable stop IDs each in `Website Data!K2:K31`. Every narrow write was reread
and checked. Source schema, public privacy and preparation preservation passed
with zero removals or destructive changes. Fresh formula reads after preparation
match the verified written records; they are not new evaluated release reads.
The original evaluated finance query and its formula were preserved.

Explicit display-card bindings were also written/read back in JP3
`Website Data!M8:M17` and CN4 `Website Data!M7:M14`, preserving split parts
and all original content. The derived `Website Guide` index is verified at JP3 `A1:C40` and CN4 `A1:C37`.
It maps editable source locations; it contains no second editable trip database.
At that earlier preparation step the Registry/Schema call failed; the later
successful Registry work and Schema A61:C65 supersede that access report.

New implemented packages:

- Read-only source ownership/overlap and consolidated sync-readiness audits.
- Lossless staged typed-table compiler and migration preflight; strict stale-source,
  formula, cell-ownership, source/public parity and preservation checks. No live cutover.
- Six-theme support with archived old themes: existing fingerprints, saved scores,
  questions and shared ACKs survive archival. Real six-theme source candidates are
  staged privately, not written ahead of compatible service/frontend deployment.
- Commit-bound derived canonical-rule packages with file hashes. External plugin
  retrieval/configuration remains unverified; no plugin capabilities or memories changed.

The real-source markup audits cover 43 attraction records with no incomplete
A/B cards or omitted source attractions, and 46 bilingual/theme cases with no
structural parity findings. These are VM markup checks, not phone/desktop geometry.
All 19 days have a private flow review queue (95 observations, not 95 confirmed errors).

Remaining implementation includes arrival/movable-transfer and structured cross-day
scheduling integration. Same-day meals/dinner/split/parallel support is detailed below;
prepared source bindings/timing and verified city/availability/travel constraints
remain required. Missing endpoints require actual Google deployments. Registry
access and genuine two-account/device/browser verification remain external gates.
**PR #11 is not ready for the full integration handover.**

See [source migration](source-workbook-migration.md) for exact boundaries and
[the backlog report](integration-backlog.md) for consolidated status.


## Structured same-day adapter follow-up

Same-day transactions now support retained journey meals, prepared separate dinner
choices and explicitly constrained split-card timings. Optional flags remain
unchanged; embedded fixed transfers stay immutable. Tests cover linked activity/
meal/return clocks, exact source aliases, physical journey-edge bindings, no duplicate
meal rows, strict schema/privacy/preservation and actual generated Google service
save/retry/two-editor Undo. See [the transaction contract](scheduling-transactions.md).
This is code support, not Google activation or verified current-trip readiness.

Prepared parallel branches now have per-branch constraint/travel/meal/endpoint
checks, shared-clock consistency and generated-service regression coverage.
Current source fields were not changed in this follow-up. Arrival-only layouts,
movable embedded transfers and flexible cross-day integration
for these structures remain code gaps. Real constraints, journey bindings,
complete JP3 planned timing, Google deployments and browser verification remain
required. No verified zero-minute allowance may be invented to activate split cards.


Composite source journeys can explicitly bind `through` their existing meal IDs,
including dinner before final hotel arrival. Numeric links, source ownership,
contiguous path coverage and shared-branch clocks are validated. Current JP3/CN4
prepared source passes strict schema/privacy revalidation with these changes;
that is revalidation of earlier evaluated records, not fresh release evidence.
No source cells were written in the structured-adapter follow-up.
