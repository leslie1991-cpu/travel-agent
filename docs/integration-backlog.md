# Integration backlog — 3 December 2026

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

> Registry update, 3 December 2026: actual Trips, Users and Profile media tables are now populated and verified. The old trip tables are hidden derived compatibility views. See [trip migration](registry-trips.md) and [profile cutover boundary](registry-users.md). Registry access is resolved; runtime services and production profile integration remain separate.
> Access correction, 3 December 2026: workbook metadata/structure and named-tab reads of Registry, Past Trips and Website Schema succeed. The tab-list call alone returns `notFound`. Older broad access-blocker claims below are superseded by [the verified diagnostic record](connector-diagnostics.md); actual source migration, write/read-back and service activation remain separate work.


Work continues in draft PR #11. No merge, Google deployment or Sites publication
has occurred. v74 is the user-reported live version; this session has not verified
live-site content. Restricted-access review stays paused.

Current priority: Leslie authorized settling the Sheet model before further
legacy-layout integration. The [populated workbook prototype](workbook-redesign.md)
is now available in JP3 under Prototype-prefixed tabs: four fictional days,
25 timeline events, linked bookings/content/media, editable dropdowns and generated
summary/checks. A real synthetic cell edit refreshed Summary and was restored.
The prototype is excluded from production readers. Full field mapping, production
reader/writer support, lossless cutover and Google activation remain development
work; the prototype does not complete them or alter existing trip content.

The next development increment adds a strict 672-declaration ownership catalog
and value-free full-source inventory, plus reversible readable flight-table
bindings. Both saved trip sources and complete new live reads passed; all
flights/passengers, private metadata, seat groups and unrelated fields round-tripped
without loss. A tested connector decoder assembles every page, avoiding partial
JSON reads. This is development staging with one full live read per trip, not
paired release evidence or the final production reader. No new Sheet cells were
changed. See [the contract and binding details](workbook-redesign.md#complete-field-inventory-and-flight-binding-trial).

| Requested work | Implemented / prepared | Still required |
| --- | --- | --- |
| Quiz sync | Exact persisted v2 ACKs, durable offline replay; existing deployment endpoint written/read back in both M2 cells | Upgrade the Google service before this frontend; real save/read-back from two browsers; publication |
| Website Data audit/design | Field ownership/display-precedence audit; Website Guide index; live linked Website Days/Website Stops review tabs in both workbooks | Final editable tables, single-authority cutover and conflict review; review tabs are not new editable sources |
| Safe migration | Typed-table compiler and stale-source/formula/per-cell/semantic/public preservation preflight | Compatible live readers/writers, single-authority switch, maintenance cutover and rollback verification |
| Automatic refresh | Read-only validated feed and last-good private state; browser polling/backoff | Registry access, Google deployment/baseline setup, actual host-origin checks and Sheet endpoint |
| Itinerary editing | Two-editor Google allowlist, constraint kernel, normalized same-day/flexible adapters, atomic history/retry/Undo; 60 stable IDs and explicit display-card bindings prepared | Same-day structured meals/dinner/split timings and prepared parallel branches now supported; remaining arrival/movable-transfer and structured cross-day integration; verified constraints/routes and Google activation |
| Dinner preferences | Multiple votes, per-choice durable intent/rebase; votes remain preferences | CN4 prepared choices; separate Google service, endpoint and real write/read-back |
| Six quiz themes | Six active themes plus old-quiz archive, stable fingerprint/history/ACK regressions; real candidates staged privately | Compatible deployment followed by narrow source writes/read-back; browser verification |
| Every day's flow | All 19 days reviewed structurally; private evidence queue | Resolve the 95 review observations against real meal/transport/hotel evidence; do not invent missing routes |
| Shared UI | 43 attraction records pass A/B markup coverage; 46 bilingual/theme cases have no structural findings; shared component regressions pass | Rendered phone/desktop, keyboard, reflow, light/dark and English/Chinese review |
| Publication handover | Machine-checked evidence contract consolidates blockers | Actual exact-SHA release packet, trusted baseline access, fresh Registry/Schema/evaluated-source checks, Google/browser verification and authorization |
| Canonical/plugin rules | Canonical GitHub rules and deterministic commit-bound derived instruction bundle | Installed plugin dynamic-fetch capability, instruction read-back and memory behavior verification |

## Exact source writes in this build

- JP3 and CN4: `Website Data!M2` (existing quiz endpoint only),
  `Website Data!K2:K31` (30 stable stop IDs each).
- JP3: `Website Data!M8:M17` (explicit display-card bindings);
  derived `Website Guide!A1:C40`.
- CN4: `Website Data!M7:M14` (explicit display-card bindings);
  derived `Website Guide!A1:C37`.
- Both workbooks now also have linked `Website Days` and `Website Stops` tabs.
  Entered cells: Days `A1:A2`, `A4:J4`, `A5`; Stops `A1:A2`, `A4:L4`, `A5`.
  Read-back returned all 19 days and 60 source-stop rows, matching headings and
  unique original source-row references, with no formula errors. The formulas
  update from Website Data automatically; edit that source until cutover.
  These views do not enumerate every split card or journey meal; Website Guide
  locates those configurations. No original source cells changed in this step.
- Every write was reread and verified. Source preparation schema/privacy/preservation
  passed with zero removals or destructive changes. Finance formulas remain unchanged.
- Shared Website Schema: **no cells changed**; workbook access still returns notFound.
- Six-theme source candidates and normalized tables remain private staging; no
  itinerary, hotel, flight, receipt or financial values were hardcoded or committed.

## Consolidated blockers

Codex implementation still owns arrival/movable-transfer and structured
cross-day adapters plus final source redesign/cutover. Same-day journey meals,
prepared separate dinner choices, split timings and prepared parallel branches
now have tested source adapters. Missing city/availability/travel evidence blocks scheduling;
those constraints cannot be inferred from unverified prose. Google deployment,
private baseline/Registry access, two real editor accounts and real browser tests
are unverified. There is no local Apps Script deployment credential/tool available.
Publishing PR #11 alone would not make these integrations live.

Private reports are under `website/.private/backlog-20261203/`: ownership,
per-day flow, migration, readiness, attraction and bilingual audits. They are not
committed. Tests are synthetic; reports from actual sources stay private.

## Single publisher prompt — conditional, not full-integration completion

> Continue draft PR #11 in leslie1991-cpu/travel-agent. Read
> docs/integration-backlog.md and docs/sync-build-status.md first. Do not treat
> this as confirmation that every integration is finished. Keep the immediate
> itinerary editor and source-format migration disabled. Do not build missing
> adapters, invent constraints, delete records or bypass gates to publish.
>
> Verify the exact candidate SHA/CI and Google access. Upgrade the existing quiz
> service from website/quiz-sync/Code.gs before enabling its v2 frontend, preserving
> Quiz Results. Confirm persisted matching ACKs and real two-browser read-back.
> Treat dinner/feed deployment as separate scopes with their documented setup,
> source readiness, private baseline and real origin tests; missing setup blocks
> activation. Do not overwrite existing source from private staging snapshots.
>
> Run Node 24 and fresh paired evaluated reads of Registry, Past Trips, Website
> Schema, JP3 and CN4; use the verified full-source baseline and retained approvals.
> Run strict schema, public privacy, full-source preservation and actual rendered
> phone/desktop English/Chinese light/dark QA. Use docs/handover-gate.md for exact-SHA
> evidence. Report every remaining blocker together. This prompt is a request to
> prepare publication; merging/publishing PR #11 still needs explicit authorization.
> When authorized and all gates for the explicitly stated scope pass, publish only
> to appgprj_6b0bcbe570c08191a5a73132f58478d5 at the existing Emilie Travel URL.
> Verify the live commit/version/source parity and retain rollback. Keep restricted
> review paused and external plugin synchronization pending until independently verified.
