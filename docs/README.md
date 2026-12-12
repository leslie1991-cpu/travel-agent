# Documentation guide

Start at [the repository README](../README.md) and [instruction ownership](instruction-authority.md).
Permanent rules and feature contracts describe required behavior. Status pages
and historical records describe evidence at a point in time; they do not grant
activation, change the live source format or override later approved rules.
Keep historical URLs stable through short pointers to immutable Git revisions.
Update current status when a blocker is resolved instead of appending competing
status notices everywhere.

## Instructions and current status

- [Instruction ownership and conflict resolution](instruction-authority.md)
- [Website design rules](website-design-rules.md)
- [Current integration status](current-status.md)
- [Canonical rules and external plugin synchronization](travel-rules-sync.md)
- [Connector diagnostics and access evidence](connector-diagnostics.md)

## Data ownership, Registry and source migration

- [Shared app workbook and per-trip workbooks](shared-trip-data-architecture.md)
- [Workbook redesign before integration](workbook-redesign.md)
- [Trip table foundation and dummy integration](trip-table-foundation.md)
- [Staged source workbook migration](source-workbook-migration.md)
- [Entity-table source, edit routing and cutover](entity-table-source.md)
- [Registry-driven website and result-service routing](registry-service-routing.md)
- [Japan migration range audit](japan-entity-migration-ranges.json) and [China migration range audit](china-entity-migration-ranges.json)
- [Google Sheets → Emilie Travel](sheets-website-workflow.md)
- [Automatic trip-data feed](trip-data-feed.md)
- [Cloudflare hosting and runtime](cloudflare-pages.md)
- [D1 shared results and cutover](travel-d1-sync.md)
- [Existing trip spending through PRISM](travel-finance-prism.md)
- [Managed content extraction for D1](managed-content-d1.md)
- [Private booking source preparation and D1 readers](booking-d1.md)
- [Private whole-trip D1 source preservation](trip-source-d1.md)
- [Atomic trip source owner intake](trip-source-owner.md)
- [Complete public trip runtime from D1](trip-runtime-d1.md)
- [Revision-safe trip runtime client](trip-runtime-client.md)
- [Dummy table connector activation package](table-feed-activation.md)

## Shared design and feature contracts

- [Emilie Travel design quality](design-quality.md)
- [Day timeline standard](day-timeline-standard.md)
- [Flight widget standard](flight-widget-standard.md)
- [Train widget standard](train-widget-standard.md)
- [Hotel widget standard](hotel-widget-standard.md)
- [Booking tab standard — Option B](booking-tab-standard.md)
- [Attraction guide reading flow](attraction-guide-standard.md)
- [Attraction photo standard](attraction-photo-standard.md)
- [Complete-day itinerary review](itinerary-flow-review.md)
- [Attraction preferences and itinerary revisions](attraction-preference-workflow.md)
- [Shared traveller profile](user-profile-standard.md)
- [About-page travel atlas](travel-atlas.md)
- [Trip knowledge quizzes](trip-quiz-standard.md)
- [Shared quiz results](quiz-results-sync.md)
- [Food-choice voting](dinner-voting.md)
- [Shared trip expenses](shared-expenses-design.md)
- [Family-link shared expense service and legacy private ledger](shared-expenses-service.md)

## Scheduling and coordinated edits

- [Low-friction travel changes](low-friction-operations.md)
- [Owner scheduling editor and normalized dummy rehearsal](schedule-editor.md)
- [Scheduling constraint contract — source preparation and remaining adapter](scheduling-constraint-contract.md)
- [Real-trip scheduling source checklist](integration-source-readiness.md)
- [Coordinated scheduling transactions](scheduling-transactions.md)
- [Flexible scheduling in the canonical source](scheduling-flexible-source.md)

## Validation and publication

- [Release handover contract](release-handover-contract.md)
- [ATLAS release version hook and update notice](app-release-updates.md)
- [Integration acceptance matrix](sync-acceptance-matrix.md)
- [Three-trip quality review — 4 December 2026](trip-quality-review-2026-12-04.md)
- [Emilie Travel development and release](website-migration.md)

## Historical records

- [Superseded research, plans and handovers](history.md)

The [instruction manifest](instruction-manifest.json) defines the core derived
plugin package. The repository checker requires every top-level docs Markdown
file to be reachable from this guide and validates local document links and memory mirrors.

[Compact trip workbook](compact-trip-layout.md) documents both completed consolidations: 104 typed sections across 14 functional data tabs, with marker-based parsing and value-free range audits.
