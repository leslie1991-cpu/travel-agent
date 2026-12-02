# Integration build status

This updates the historical [read-only audit](sync-integration-audit.md).
Leslie subsequently authorized implementation. Code is on a separate feature
branch based on merged PR #10 (`a8d4621`); no deployment or Sheets edits are part
of this build. The audit's earlier findings remain a record of that earlier SHA.

| Package | Built | Activation / remaining work |
| --- | --- | --- |
| Quiz acknowledgement | Protocol v2 requires exact persisted attempt/revision/SHA-256 payload acknowledgement; valid non-ACK replies retain outbox; legacy queued payloads retry as v2 | Update existing service before frontend activation; v1 read clients remain supported; real Google write/read-back/browser test pending |
| Dinner preferences | Durable per-choice intents, rapid/offline taps, reload recovery and bounded conflict rebase preserving unrelated remote choices | Separate deployment and real endpoint/configuration; CN4 choices need source preparation |
| Automatic data feed | Read-only Google service, shared strict validators, private full-source last-good state, public projection, browser polling/backoff/dialog deferral | Registry/Schema access, trusted private baseline transfer, real Google deployment, source endpoint and host/browser/quota verification |
| Editor identity | Up to two private allowlisted independently authenticated Google accounts; every RPC checks identity; legacy single-owner property remains compatible | Set Leslie/Emily accounts privately; verify actual Google access. Default writes remain queue-only; optional immediate mode is disabled |
| Scheduling kernel | Strict source-only constraint schema; meals/city/windows/travel/fixed locks; linked changes, retained group skips, identity-preserving day moves, conflict/Undo validation | Real IDs/constraints absent; conservative same-day adapter/history is built separately; source-prepared flexible adapter and shared skip/move rendering now exist; real-trip structural integration/activation remain blocked |
| Same-day source transactions | Normalized adapter synchronizes bilingual source clocks, route timing, O:R schedules and explicitly bound journey/hotel-return clocks; one atomic source/committed-journal batch; exact retries, authenticated cancellation, read-back and narrow Undo; bilingual editor with durable per-account retry outbox | Disabled; both trips lack IDs, constraints and journey bindings. Requires coordinated editing/protection, real Google two-account tests and browser QA. Does not implement skip/day moves or visit reordering |
| Flexible canonical source | Prepared route catalog, group skip/restore, both-direction moves, reorder, rebuilt journeys, retained original-day references, dotted disclosures and conditional Google editor controls; actual generated-service and client tests | Disabled. Requires normalized source plus verified replacement routes. Separate dinner/arrival, split/parallel and embedded transfer structures still need integration; see [contract](scheduling-flexible-source.md) |
| Handover | Portable evidence contract and developer/publisher prompts | Private evidence transfer and deployment verification remain actual operator steps |

No service is marked activated by unit tests. No quiz/dinner/editor/feed endpoint
was inserted in either Sheet. No raw source, scores, documents or credentials are
committed. Shared Website Schema documentation could not be updated because its
workbook returns `notFound`; exact changed documentation cells: **none**.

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

## Latest source inspection and overnight build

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
