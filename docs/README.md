# Documentation guide

Start at [the repository README](../README.md) and [instruction ownership](instruction-authority.md).
Permanent rules and feature contracts describe required behavior. Status pages
and historical records describe evidence at a point in time; they do not grant
activation, change the live source format or override later approved rules.
Keep historical URLs stable for existing handovers; update current status when
a blocker is resolved instead of appending competing status notices everywhere.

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
- [One main trip table](registry-trips.md)
- [Registry-owned users](registry-users.md)
- [Staged source workbook migration](source-workbook-migration.md)
- [Google Sheets → Emilie Travel](sheets-website-workflow.md)
- [Automatic trip-data feed](trip-data-feed.md)
- [Dummy table connector activation package](table-feed-activation.md)

## Shared design and feature contracts

- [Emilie Travel design quality](design-quality.md)
- [Day timeline standard](day-timeline-standard.md)
- [Flight widget standard](flight-widget-standard.md)
- [Hotel widget standard](hotel-widget-standard.md)
- [Booking tab standard — Option B](booking-tab-standard.md)
- [Attraction guide reading flow](attraction-guide-standard.md)
- [Attraction photo standard](attraction-photo-standard.md)
- [Complete-day itinerary review](itinerary-flow-review.md)
- [Shared traveller profile](user-profile-standard.md)
- [About-page travel atlas](travel-atlas.md)
- [Trip knowledge quizzes](trip-quiz-standard.md)
- [Shared quiz results in Google Sheets](quiz-results-sync.md)
- [Food-choice voting](dinner-voting.md)

## Scheduling and coordinated edits

- [Low-friction travel changes](low-friction-operations.md)
- [Owner scheduling editor](schedule-editor.md)
- [Scheduling constraint contract — source preparation and remaining adapter](scheduling-constraint-contract.md)
- [Coordinated scheduling transactions](scheduling-transactions.md)
- [Flexible scheduling in the canonical source](scheduling-flexible-source.md)

## Validation and publication

- [Integration handover readiness gate](handover-gate.md)
- [Release handover contract](release-handover-contract.md)
- [Integration acceptance matrix](sync-acceptance-matrix.md)
- [Emilie Travel development and release](website-migration.md)

## Historical research, plans and implementation records

- [Booking tab research and approved design](booking-tab-proposal.md)
- [Blank-canvas trip workbook demonstration](blank-trip-workbook-demo.md)
- [Dummy workbook → existing app preview](dummy-workbook-preview.md)
- [Website–Sheets integration audit](sync-integration-audit.md)
- [Low-friction integration implementation plan](sync-implementation-plan.md)
- [Historical morning handover — PR #11](overnight-sync-handover.md)
- [Integration build status](sync-build-status.md)
- [Integration backlog — 3 December 2026](integration-backlog.md)
- [Integration implementation notes — historical snapshot](integration-state-notes.md)

The [instruction manifest](instruction-manifest.json) defines the core derived
plugin package. The repository checker requires every top-level docs Markdown
file to appear here and validates local document links and memory mirrors.
