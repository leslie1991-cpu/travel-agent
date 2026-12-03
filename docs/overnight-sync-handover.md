# Historical morning handover — PR #11

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

PR: https://github.com/leslie1991-cpu/travel-agent/pull/11 (draft).
Branch: `feat/low-friction-sync`, based on merged PR #10.

This is the earlier 2 December handover record. For current source writes and
status, read [integration backlog](integration-backlog.md) and
[build status](sync-build-status.md#verified-source-preparation--3-december).
The missing-ID/no-source-write statements below are historical.
No source Sheet cells changed, no merge, no Google deployment, no Sites publication.
Restricted-access review stays paused; external plugin sync remains pending.

## What is built

- Quiz v2 exact persisted acknowledgements, durable retry and old-client support.
- Dinner per-choice durable intents and conflict rebase, separate from decisions.
- Optional read-only runtime Sheet feed with strict schema/privacy/preservation,
  last-good private full-source state and automatic browser refresh.
- Two-editor real Google allowlist, fixed scope and independent service boundaries.
- Strict scheduling constraints/kernel, and an optional normalized same-day source
  adapter plus atomic source/history batch, timeout recovery, cancellation,
  compensating Undo and bilingual editor with persistent per-account outbox.
- Source-prepared flexible adapter, whole-group skip/restore, both-direction day
  moves, reorder, rebuilt journeys, retained original-day references, shared dotted
  disclosures and conditional editor controls. See docs/scheduling-flexible-source.md.
- Regression harnesses execute the actual client and generated Apps Script code
  with synthetic data. No real trip snapshots, documents or credentials tracked.

## What is not ready

- Integration with real split/parallel stops, embedded transfer legs, separate
  dinner/arrival structures. The normalized flexible adapter now exists, but
  unsupported structures still fail closed. This remains Codex work; preserve
  content rather than handing development to Work Chat as a publishing step.
- Both real trips lack IDs at Website Data!K2:K31 and verified scheduling data,
  including the new explicit journey bindings. Current split/separate meal/arrival
  structures are not accepted by the conservative same-day adapter. Preserve them;
  do not flatten/delete content merely to activate editing.
- Both M2 overview configs lack editor/feed endpoints. JP3 also lacks a fully
  prepared planned timeline. Both current quiz banks still have five themes.
- Shared Registry/Schema access returns `notFound` for workbook
  `10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M`. No Schema cells changed.
- Fresh formula reads were inspected; evaluated-source release validation has
  not been repeated here. Finance formulas were not treated as evaluated JSON.
- Actual Google deployments, service permissions, account access, source read-back
  and rendered mobile/desktop checks are unverified. Browser policy remained
  blocked, without retry or bypass.

## Internal source-preparation backlog — not another user handover

Leslie expects one paste to Work Chat. Do not ask Leslie to coordinate separate
prompts for the outstanding work. This document is **not an end-to-end completion
handover** while real-source structural integration and source prerequisites remain absent.
Codex retains the unfinished implementation; missing source evidence must remain
explicit and cannot be guessed or silently turned into a publisher task.

The source backlog is stable IDs and evidence-backed city/availability/route
constraints, exact existing-journey bindings, and compatibility with current
split/optional/arrival/meal structures. Preserve all source content and finance
formulas. Append shared Schema rules only after access works. No source work was
completed by writing this backlog. The prompt below can publish independently
ready features only; it cannot complete the entire requested editing workflow.

## Draft publisher instructions — not ready to send

> Review draft PR #11 at its exact latest tested commit in
> leslie1991-cpu/travel-agent. Read docs/sync-build-status.md,
> docs/overnight-sync-handover.md and docs/release-handover-contract.md first.
> This is not a claim that all services are activated. Do not rebuild unfinished
> skip/move logic or alter itinerary content as a release workaround. Leave the
> direct editor disabled while source and implementation gates remain unmet.
>
> With authorised Google access, activate only independently ready services:
> quiz v2 first, then its frontend; separate dinner service where source choices
> are prepared; read-only runtime feed only after Registry mapping, trusted
> full-source baseline, private state and actual read-back are verified. Keep
> account/config secrets and full-source evidence private. Run fresh evaluated
> two-read release validation with strict schema, public privacy and full-source
> preservation. Run the Node 24 suite and verify GitHub CI at the candidate SHA.
> Complete browser QA on phone/desktop, both languages/themes and real sync
> save/retry/read-back. Do not count VM tests as rendered or live Google evidence.
>
> If activation or release gates fail, report all exact blockers together and
> retain the existing site/rollback. When release checks pass and publishing
> authorization is in scope, merge the reviewed PR and publish only to the
> existing Emilie Travel Sites project appgprj_6b0bcbe570c08191a5a73132f58478d5,
> https://leslie-emily-travel.wildalto8.chatgpt.site/. Rerun post-merge freshness
> checks, verify the live commit/version and source parity, and retain rollback.
> Keep restricted-access review paused and external plugin sync marked pending.

The [v2 handover gate](handover-gate.md) must pass against real evidence before
a final single prompt is issued. The instructions above are not a ready-to-send
completion prompt.

The handover is a future publication request subject to its gates and explicit
publishing authorization; this build did not merge or publish PR #11.
