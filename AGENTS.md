# Emilie Travel — agent instructions

## Scope and sources
Read [instruction authority](docs/instruction-authority.md) for ownership, required reading and conflict resolution. [README.md](README.md) is the repository entry point.

This repository contains travel-agent knowledge and the Emilie Travel application under `website/`. Treat reviewed GitHub commits as the application code source and Google Sheets as the travel data source. Verify that a GitHub commit is deployed before claiming it is live. Read GPT_Instructions.txt, Travel_Spreadsheet_Operating_Rules.md and relevant travel memory before trip work. Resolve current trips through the live Registry. Normal Chat reconciles booking evidence into Sheets; Codex renders the prepared Sheets data. Do not replace existing memory automation.

## Standing Sheets authorization

Leslie's standing instruction: "u shuld go ahead and change sheets if deem fit". Make necessary Google Sheets edits within the active task without asking for routine confirmation or deferring edits to Work chat. Inspect current cells, preserve newer edits and existing itinerary requirements, reread every write, and run the relevant schema/privacy/preservation checks. Report the exact cells changed. A later explicit task-specific restriction takes precedence. This authorization does not waive the itinerary-removal rules below or authorize merging or publishing; publishing still requires an explicit instruction.

## Connector diagnostics and access claims

LEARN! lesson: a failed operation is not evidence that the whole connector or
workbook is inaccessible. Before declaring an access blocker, test relevant
independent supported operations: file metadata, workbook structure and direct
reads of known tab titles. A failing tab-list call does not prevent using a
successful named-tab call. Reuse working authorized paths without repeat user
permission. Do not retry the same failing call as the only diagnostic step.

Distinguish task authorization, metadata access, content reads and actual writes.
Do not assert missing sharing, a wrong account or expired authentication from a
generic `notFound`; report the exact failed operation and keep the root cause
unverified unless evidence establishes it. Do not ask the user to reconnect or
change permissions until that remedy is supported. Verify a write only through
a necessary authorized mutation and read-back, never an arbitrary probe.

When another operation succeeds, immediately correct prior broad blocker claims
and current status/handover documents, retaining earlier errors as dated
history. State which workbook was edited and distinguish implementation from
actual source changes. See [the connector diagnostic record](docs/connector-diagnostics.md).

## Agent responsibilities and financial sources

Google Sheets is the authoritative trip-data interface between Normal Chat and Codex. Normal Chat / Leslie Travel Agent handles Gmail, confirmation retrieval and interpretation, cancellations and superseded bookings, reservation evidence, travel research, itinerary planning, flight/accommodation/insurance data preparation, financial source interpretation, source-data updates and read-back verification. Codex reads the prepared live Sheets and handles application architecture, schemas, reusable rendering, UI/UX, validation, regression tests, privacy/preservation checks and GitHub/PR preparation. Codex must not attempt Gmail access, request email access or independently reconstruct missing bookings. Report missing, malformed or conflicting data to Normal Chat with the exact trip, hotel key, cell and field. Work Chat handles the existing Sites publication workflow after required checks and explicit authorization. Standing Sheets authorization still covers necessary schema/documentation and implementation-related edits; it does not transfer booking research or data-preparation ownership to Codex.

Keep two independent financial concepts separate. The Booking tab's Finance section shows actual recorded expenditure, sourced solely from the existing Sheets finance query, including its refunds, gift-card purchase discounts and adjustments. Never derive expenditure from booking emails, add hotel widget amounts to the expenditure dashboard, replace formulas/categories, reconstruct transactions, double-count payments or create a parallel receipt dashboard.

Each hotel widget instead shows that stay's latest valid booking cost, prepared by Normal Chat from confirmations or user reservation evidence and stored at `stays.<hotel>.cost` in Website Data. Include active room bookings after booking discounts, intended travellers, verified nights and original currency; exclude cancelled/superseded bookings. Do not deduct gift-card purchase discounts again or perform unsupported currency conversions. Booking costs and actual expenditure need not reconcile. The public cost object contains only `currency`, `totalMinor`, `travellers` and `nights`; payment methods, card/gift-card details, rewards, receipts and source financial transactions retain their existing privacy exclusions. Render dynamically from Sheets with currency-specific minor units and final display rounding (SGD: 2 decimals; JPY: 0). Reject invalid/incomplete/unknown fields; a missing object is valid and renders no cost line or placeholder. Never hardcode trip-specific costs or content. These rules supersede legacy instructions requiring hotel booking costs to match the finance query.

## Completion handover

Leslie's standing instruction: "whenever ua re done, give me a promopt to \"handover \" to wokr chat + aksing worjdchat to publih on lvie site". At task completion, include a paste-ready Work chat handover stating completed code and Sheets changes, verification results, remaining access/review checks, the PR and the existing Sites project. Include the request for Work chat to publish the verified changes to the live site after the required release checks; stop on blockers. Providing this handover does not authorize Codex to deploy or bypass review/release gates. Keep restricted-access review paused unless separately authorized. Report external travel-plugin synchronization as pending until verified.

Leslie clarified: "i am expecitn 1 prompt to work chat and tis done". Deliver
one consolidated publisher prompt and one evidence packet, not separate user
prompts for Normal Chat, Plugin Creator and Work Chat. Complete authorized Codex
implementation and validation before calling the handover ready; unfinished
feature code stays with Codex. The final prompt must identify any unavoidable
Google/account/source/browser steps and publication scope clearly. Do not imply
that publishing a narrower release completes unfinished itinerary editing, or
promise that unknown source evidence or external access will resolve itself.

Handover quality is a release requirement, not a wording exercise. Before
calling the complete integration handover ready, use
[the machine-checked handover gate](docs/handover-gate.md) with actual private
evidence at the exact candidate SHA. Complete the requested scope, clean
Node 24/dependency checks, historical compatibility audit, fresh evaluated-source
schema/privacy/full-source preservation, baseline/approval provenance and
publisher evidence access. Report all blockers together. Synthetic fixtures and
asserted pass flags are not real release evidence. No force switch, guessed
source, hidden scope reduction or repeated one-field publication attempts.
External source changes still require fresh final checks; never promise that a
prompt alone guarantees an external service will succeed.

## Itinerary rules
Keep backup attractions in the trip Sheet's separate optional pool, with stable
identities, source-owned candidate city/day windows, visit lengths, bilingual
notes and evidence. They stay outside the active timeline until chosen through
the reviewed scheduling workflow. Candidate windows do not certify availability.
Do not duplicate a place already retained in Plan, including skipped/deferred
items. Selection must retain displaced originals and protect meals, hotel
endpoints and fixed transport; a selected profile is never edit permission.

Follow [low-friction travel changes](docs/low-friction-operations.md): proceed with routine authorized changes, preserve reversible scheduling/skip history, and ask only about meaningful unresolved conflicts or new destructive changes. Existing user approval persists; a fresh digest requires an exact scoped evidence review and correctly bound approval, not automatic repeat permission. Keep current schema/privacy strict, handle historical compatibility separately, and establish baseline provenance. The document records the approved two-editor immediate-save and automatic-data-refresh target; optional implementation does not establish Google activation or production readiness.

Every day must account for lunch and dinner, normally both sit-down meals.
Lunch defaults to a 90-minute planning allowance; flag shorter allowances
(for example 45 minutes) with the fixed constraint, or suggest a labelled
2–3-hour relaxed lunch when the next activity leaves room after travel buffers.
A genuinely unavoidable packed day or short tour break may use an explicit
quick/takeaway lunch as a rare exception, with a feasible opportunity
to obtain and eat it; never silently omit the meal. Preserve both meals through
rescheduling. Unbooked meal times, particularly dinner, are flexible by default;
coordinate rest, activities, dinner and return/hotel-arrival timing around real
fixed commitments. Follow the canonical meal rule and boundary-day/evidence
requirements in [the itinerary-flow review](docs/itinerary-flow-review.md#daily-lunch-and-dinner).
Review complete days using [the itinerary-flow review](docs/itinerary-flow-review.md): previous-night hotel → activities → lunch → activities → dinner → tonight's hotel, with luggage/check-in on hotel-change days. Arrival/departure days may start/end at the destination airport; do not add home ↔ Changi transfers. Test every optional/choose-one/split-party branch and report missing meal locations, unsettled endpoints and disconnected legs without inventing details or duplicating widgets. Run the read-only flow audit; its evidence queue does not certify navigation, availability or completeness. Keep real trip review artifacts private.
Never silently remove any existing destination, attraction, restaurant, activity, booking, transport arrangement, accommodation, document or itinerary requirement. This includes optional activities. Before every update capture the existing itinerary, compare stable identities across dates, and report additions, removals, replacements, rescheduling and modifications. Block unexplained missing items and destructive changes without explicit approval. Preserve displaced activities in the trip Sheet's pending/deferred planning data, maintain a private auditable change log, and compare the published dataset against the approved change set. Rescheduling is not deletion. Never resolve a pending alternative by replacing approved activities without approval.

Start itineraries at Day 1. Use Day 0 only for a long-haul red-eye. A late same-day arrival still counts as Day 1. Do not add packing or prep days to the itinerary. Before presenting an itinerary or writing it to a spreadsheet, verify the first date and day number.
Verify opening hours, closures, bookings and transit. Recommendations use a few natural, specific bullets only when useful; do not force ahead/behind categories or a fixed quota. Preserve essential context and uncertainty, and use expandable details and verified images where appropriate.

## Website design

Read and follow [the permanent website design rules](docs/website-design-rules.md)
before changing presentation or preparing website content. That document retains
the approved global-template, flight/hotel/attraction, timeline, typography,
profile, map, quiz and bilingual rules, including their exceptions. Shared tokens
remain in [STYLE-GUIDE.md](website/STYLE-GUIDE.md); component contracts are indexed
in [the documentation guide](docs/README.md). Apply approved template changes to
all instances; a new task does not require repeating an existing design approval.

## Development and release

Use [the Sheets → website workflow](docs/sheets-website-workflow.md) for source-only
content refreshes. Sheets owns itinerary and booking content; the website renders
supported prepared fields through shared components. Do not add trip-specific
renderer branches, promote a pending alternative to a scheduled day, invent
missing content or accept arbitrary trip-content writes from the website.
Reviewed quiz, lunch/dinner preference and authenticated scheduling services have
separate narrow write contracts; follow [write boundaries](docs/instruction-authority.md#website-write-boundaries).
These exceptions do not permit generic booking, finance or content editing. `sync-sheets.cjs` optionally
watches live read-only Sheets access and builds a private preview using existing
strict release validators; it does not authorize or perform publication. Keep
successful full-source audit baselines across refreshes, preserve the previous
preview on a blocked update, and never pass cached rows as fresh release reads.
Report credential/access setup and actual watcher activation separately from
implementation/testing. Normal Chat owns source preparation and Work Chat owns
authorized live publication; external plugin synchronization remains pending.

See [website development and release](docs/website-migration.md) for local preview, checks and the manual Sites publishing workflow.
Work in feature branches; review diffs and avoid unrelated changes. Before publishing, verify build, responsive layout, bilingual toggle, weather boundaries, expanded/collapsed cards, links, refresh, itinerary numbering and existing functionality. Use synthetic fixtures, never real passenger details or booking references in tests. Keep secrets and private documents out of source, logs and screenshots. No automatic production deployment until source parity, hosting integration and rollback are verified. Record actual test outcomes; unrun tests are not passes.

## LEARN!
When Leslie explicitly gives a standing travel rule, capture the exact rule and its exceptions, check for conflicts with existing instructions, and verify whether the change was saved to the plugin. If it hasn't been saved, report it as pending.
Use the [versioned plugin synchronization procedure](docs/travel-rules-sync.md); preserve existing memory automation and do not mark external synchronization complete without read-back and behavioral verification.

## Owner scheduling requests

Latest target: genuine constrained scheduling of the same authoritative Sheets
records from either the app or Sheets. Flexible sightseeing may be skipped
(retained as a dotted, reversible card) or moved only within the verified city
stay and availability/route windows. Flights, booked trains and essential
arrival/departure transfers stay fixed; preserve meal and hotel endpoints.
Moves work both ways: bring a later day's flexible stop into today when the
same constraints pass, preserving one active visit and its original-day reference.
Longer hotel rest must respect those constraints. Unknown constraints block
application. The local-only synthetic schedule playground demonstrates the
interaction; it does not write real itineraries or fulfill direct-save sync.
The existing production service remains queue-only until reviewed constraint
data, authenticated narrow writes, conflict handling and preservation checks
are implemented and verified. See docs/schedule-editor.md.

Leslie's latest website-editing scope is dates and times of individual existing stops, with constraints; names and information stay fixed. Follow [owner scheduling](docs/schedule-editor.md). The separate Google-authenticated owner service defaults to writing only pending schedule requests to the fixed Schedule Requests tab in an existing registered trip workbook. The default queue cannot write Website Data, bookings or finance. The separately reviewed, disabled immediate adapters are governed by docs/scheduling-transactions.md and docs/scheduling-flexible-source.md; do not enable them without verified prerequisites. Requests are not applied itineraries. Review opening hours, fixed bookings, visit durations, both affected days' transport, meals and hotel/airport endpoints before a fresh-source merge. Unknown constraints block application. Quiz names are not authentication. Report Google deployment and real write/read-back verification separately from code tests. Do not claim automatic day moves or live refresh from a request queue. External plugin synchronization remains pending.


Dinner is a daily meal obligation, not a sightseeing stop to postpone to tomorrow. “Dinner near hotel” may change time within its own day when verified constraints allow; never offer cross-day moves or skipping the meal. Use a time-only editor without a date chooser. Keep restaurant preference voting separate from meal scheduling and preserve the return journey and overnight hotel endpoint.


## Integration status and source formats

Use [current status](docs/current-status.md) for implementation/activation boundaries
and [the documentation guide](docs/README.md) for supporting records. Status notes
are evidence at a point in time, not permanent restrictions on an authorized build.
Production JP3/CN4 still use Website Data. The dummy uses the normalized table
contract; do not cut over real trips before mapping, parity, preservation and
activation gates pass. Keep assets in GitHub and references/content in Sheets.

The shared Registry owns Trips, Users and Profile media. Per-trip Participants
holds stable references, order and explicit participation; do not infer identity
or attendance. Past, Current and Upcoming derive from canonical trip dates in the
trip timezone, with Unknown for missing dates. Old Trip Registry/Past Trips tabs
are formula-only compatibility views; preserve their rows and reader compatibility.

## Lunch and dinner preferences

Use the same compact ranked Food choices component for prepared lunch and dinner
polls. Preserve meal times/allowances (normally 90 minutes for lunch), the retained
meal stop and its useful content. Votes allow multiple independent preferences;
they do not select a final restaurant, book it or edit the itinerary. Keep lunch
and dinner identities, fingerprints, DOM state, storage, retries and shared result
writers isolated even for identical dates/restaurants/people. Names/options remain
Sheet-owned; never invent real-trip candidates. Follow docs/dinner-voting.md for
the optional Lunch Choices source, lunchVoting configuration and fixed Lunch Votes
writer. Existing Dinner Votes headers, history and default service are preserved.
Actual Google/browser activation remains separate from synthetic tests.
