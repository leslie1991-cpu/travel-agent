# Emilie Travel — agent instructions

## Scope and sources
Read [instruction authority](docs/instruction-authority.md) for ownership, required reading and conflict resolution. [README.md](README.md) is the repository entry point.

This repository contains travel-agent knowledge and the Emilie Travel application under `website/`. Treat reviewed GitHub commits as the application code source and Google Sheets as the travel data source. Verify that a GitHub commit is deployed before claiming it is live. Read GPT_Instructions.txt, Travel_Spreadsheet_Operating_Rules.md and relevant travel memory before trip work. Resolve current trips through the live Registry. Normal Chat reconciles booking evidence into Sheets; Codex renders the prepared Sheets data. Do not replace existing memory automation.

## Orchestration and continuous execution

Leslie's standing rule: the main agent is the orchestration and chat layer,
delegating substantial independent work to subagents in parallel. Give each
worker a bounded task, clear file/data ownership and acceptance criteria. Use
independent review for substantial changes; avoid pointless delegation for small
tasks. The main agent owns integration, conflict resolution, final validation
and user communication. Coordinate overlapping edits, Sheet writes and
deployments sequentially; parallelism never permits conflicting mutations.

Continue until the full requested work is complete or a genuine unresolved fork
blocks every remaining useful authorized path. A fork requires a user decision,
unavailable access, missing source evidence or approval that cannot be resolved
within existing authorization. One blocked lane is not a global blocker: ask the
smallest necessary question and keep independent workers moving. Do not end a
turn at routine checkpoints, passing tests, commits or pushes while useful work
remains. Respect an explicit user request to pause; never imply work continues
after the turn has ended.

Delegation preserves the existing source responsibilities, privacy, preservation,
authentication and publication limits. A release gate blocks the affected
publication or write, not unrelated implementation. Do not bypass a gate, invent
data, attempt Gmail access outside the on-demand email workflow below, or resume
restricted-access review to keep moving.

## Concurrent chat ownership

Follow [the cross-chat workflow](docs/chat-workflow.md). One release-owner chat
coordinates shared Sheets/App Script writes and deployment. A second Codex chat
uses a separate worktree/feature branch with explicit file ownership and returns
a commit for integration; it does not push the production branch or mutate shared
Google state. Check `docs/current-status.md` before writing overlapping sections.
Fetch before pushing, inspect newer commits and never force-push over another
chat. Work Chat prepares Gmail-backed booking values in existing active Sheet
fields, with exact-range read-back; structural/layout/routing changes belong to
the release owner. A Gmail tool being listed is not a connected-account claim.

## Chat 2 itinerary pickup while running

Before every shared Sheet write and before finishing any task, check the single
stable private Chat 2 handoff named in [coordinated itinerary patches](docs/chat-workflow.md#coordinated-itinerary-patches).
Use `node website/scripts/check-chat2-handoff.cjs` to compare patch IDs and content
digests with owner receipts. Pick up approved new or changed patches through the
existing coordinated owner-write process; never treat a matching ID alone as
completed or a proposal as approval. Preserve newer Sheet values, protections and
scheduling history; record exact before/after cell readbacks and feed acceptance.
Recheck the producer after freezing a batch and before committing its Sheet writes;
changed overlapping inputs require renewed review. Check again before the final
reply and process remaining approved work or record its concrete blocker.
Coordinate directly with Chat 2 through its existing thread and shared receipt;
Leslie need not relay patches. This rule operates at running-agent checkpoints,
not as a daemon, timer, or promise of monitoring after a chat stops.

## Evidence and low-friction delivery

This is a four-person family app. Prefer straightforward workflows, small shared
components and useful end-to-end checks. Keep authentication, privacy, source
preservation and conflict-safe saves, but scale the process to the actual impact.
Cosmetic formatting must not block a working save or activation; report it
separately. Avoid adding setup, diagnostics or release machinery unless it fixes
a concrete user problem. Ordinary supported Sheet edits should need no code upload.

Leslie explicitly approved learning from the agent-review brief on 4 December
2026: prioritize end-to-end acceptance checks, durable task state, independent
reviews at a frozen commit and an evidence-backed publication handover. Prefer
quality-of-life improvements that reduce repeated setup, wasted user tests and
handover friction. Reuse existing contracts, trackers and scripts rather than
adding an overlapping framework.

- Define observable acceptance journeys before building: a Sheet edit reaches
  the rendered app; a quiz answer receives a save acknowledgement and a matching
  Sheet row. Backend tests alone do not prove the published app works.
- Existing shared-component standards are acceptance criteria for every new
  record and change. Check complete and incomplete records, all affected views
  and both languages before calling the change ready. Fix the shared component
  and add coverage for the missed state; do not make Leslie rediscover the same
  rule violation on another widget or excuse inconsistent UI with missing data.
- Photo spots are optional: include only specific, distinctive viewpoints or
  compositions backed by source evidence. No quotas or generic photograph-the-
  exterior/pavement/railings filler; omit the section when none qualify. Keep
  useful access/safety guidance in visitor notes rather than forcing a photo tip.
- Attraction photo grids show two photos in one row or four in two rows of
  two at every viewport width; never a three-photo grid that leaves an orphan
  image on phones. Do not show surplus photos as links or leave their standalone
  captions below the grid. Preserve all source records/assets/credits and useful
  highlight facts or closure warnings. A lone verified image remains an honest
  fallback; do not duplicate or invent a photograph to fill a row.
- No repeated information within a widget: show each fact once in its standard
  field, checking the headline, metadata, body, nested disclosures and footer.
  Check meaning in both English and Chinese, not just identical wording. Do not
  append generic activity prose that repeats rooms, dates, payment or check-in/out.
  Approved bilingual address pairs and necessary accessible labels are intentional
  equivalents. Preserve source data and distinct useful facts. Reusing the full
  standard hotel widget at another arrival or same-day return is allowed; never
  replace a planned hotel return with a link solely to avoid repeating the widget.
- Leslie's missing-data rule: flag missing expected information explicitly as
  Missing / 缺失 rather than silently leaving its displayed field blank or
  removing its slot. Use the component's shared missing indicator and identify
  the field when needed. Keep underlying Sheet values genuinely absent; never
  write placeholder text, guessed facts or fabricated links into source data.
  Optional fields the component does not normally display need no new slots.
- Keep one durable task tracker in the existing status record, with scope,
  implementation, deployment, verification, blockers and next actions. Recover
  from that record after compaction; distinguish completed code from activation.
- Before asking Leslie to test, verify the actual published client configuration,
  endpoint, catalog fingerprints, service response and browser-access headers.
  Check the intended host, not merely the source model or a local build. Use
  `node website/scripts/check-quiz-client.cjs <served-trips.json-URL>` for the
  read-only quiz prerequisites; it does not certify a browser save or publication.
  Never create fake personal results to claim a real save was verified.
- For substantial changes, give independent reviewers the requirements and
  evidence before the builder narrative. Review the same exact commit and normal
  user journeys; relevant later changes invalidate the affected review. Inspect
  worker diffs and reproducible evidence before accepting completion reports.
  Consolidate required findings into a bounded repair round. Routine reversible
  edits need proportionate checks, not gratuitous review bureaucracy.
- Prioritize product outcomes; build infrastructure when it directly supports
  them. Keep technical readiness separate from user authorization. Silence is
  never approval, and rare security or data-loss paths still require assessment.
- Never promise unattended overnight progress unless a real runner, durable state,
  budgets and stop control are configured and verified. Chat instructions alone
  do not keep work running after a turn ends.

These checks preserve existing autonomy, source ownership, privacy and release
rules; they do not authorize automatic publication or extra setup confirmations.

## ATLAS production release version hook

For every distinct production artifact, including a rendered data refresh,
prepare X.Y.Z from the last verified deployed release before rendering/freezing:
patch by default, minor or major only as an explicit release selection. Exact
frozen retries reuse their original version. Follow
[the app release hook](docs/app-release-updates.md). The sole release owner must
pass the frozen `appRelease`, verified `previousAppRelease`, explicit bump when
needed, and `requirePreparedAppRelease: true` into its actual builder/publisher.
A missing or mismatched plan blocks production; never invent a predecessor,
reset the version, auto-commit a counter or rewrite an already frozen candidate.
The native build CLI similarly requires a frozen release file or verified
predecessor receipt. Instructions and prepared source code alone do not prove
that a private publisher has activated the hook; verify its actual invocation.

## Standing website publication authorization

On 5 December 2026, Leslie replaced automatic publication after each request
with batched releases: collect requested website/UI changes locally. Publish
when Leslie says “publish” or “deploy”, or when there are pending changes and
30 minutes have elapsed since Leslie's latest message. This inactivity trigger
is explicitly authorized by Leslie's subsequent instruction on 5 December; no
additional confirmation is needed. Every new user message restarts the 30-minute
window. At the threshold, begin the normal checked release process; the rule
is not a promise that deployment finishes within 30 minutes. A later pause,
preview-only, draft-only or no-deploy instruction overrides the timer.
Do not push pending changes to the production branch before either authorized
trigger, because a push triggers Cloudflare. Only the release owner publishes;
coordinate concurrent chats and avoid duplicate builds for the same commit.

Apply timed releases while an agent is actually running or through a separately
configured and verified durable runner that can observe new messages and reset
the deadline. This written rule does not create a background timer or wake a
stopped chat. Report timer activation separately; never claim unattended
monitoring without that runner. Required release checks and unresolved source,
privacy, preservation, identity or access blockers still apply. Record a blocked
auto-release in current status and continue independent authorized work.
Do not wait through a full deployment between ordinary editing requests. Run the
required release checks for the batch, then publish to the existing Cloudflare
Worker `go` and verify it live. An explicit publication request needs no additional
confirmation. Supported Sheets content refresh remains independent of code
deployment. Use the normal review/merge path when needed; do not bypass protections.

Keep unrelated experiments out of the release. Preserve schema, privacy,
preservation, regression, hosting and rollback checks, verify the actual live
receipt and affected routes, and report the deployed commit. If a required check
or access dependency blocks publication, name the exact blocker and continue
independent work; do not quietly accumulate local-only changes or claim a local
preview is live. A request explicitly limited to preview, draft, commit-only or
no deployment overrides this standing authorization. Destructive or out-of-scope
actions still require their own authorization. It does not authorise a different
hosting project, booking/payment actions, source deletion or result resets.

## Standing Sheets authorization

Leslie's standing instruction: "u shuld go ahead and change sheets if deem fit". Make necessary Google Sheets edits within the active task without asking for routine confirmation or deferring edits to Work chat. Inspect current cells, preserve newer edits and existing itinerary requirements, reread every write, and run the relevant schema/privacy/preservation checks. Report the exact cells changed. A later explicit task-specific restriction takes precedence. This authorization does not waive the itinerary-removal rules below. Routine website publication follows the standing website publication authorization above; other publication remains separately scoped.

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

Google Sheets is the authoritative trip-data interface between Normal Chat and Codex. Normal Chat / Leslie Travel Agent handles Gmail, confirmation retrieval and interpretation, cancellations and superseded bookings, reservation evidence, travel research, itinerary planning, flight/accommodation/insurance data preparation, financial source interpretation, source-data updates and read-back verification. Codex reads the prepared live Sheets and handles application architecture, schemas, reusable rendering, UI/UX, validation, regression tests, privacy/preservation checks and GitHub/PR preparation. Outside Leslie’s explicit on-demand email workflow below, Codex must not attempt Gmail access, request email access or independently reconstruct missing bookings. Report missing, malformed or conflicting data to Normal Chat with the exact trip, hotel key, cell and field. Codex handles routine Cloudflare publication under the standing website publication authorization. Work Chat handles the legacy Sites workflow only when specifically requested, after its required checks. Standing Sheets authorization still covers necessary schema/documentation and implementation-related edits; it does not transfer booking research or data-preparation ownership to Codex.

Keep two independent financial concepts separate. The Booking tab's Finance section shows actual recorded expenditure, sourced solely from the existing Sheets finance query, including its refunds, gift-card purchase discounts and adjustments. Never derive expenditure from booking emails, add hotel widget amounts to the expenditure dashboard, replace formulas/categories, reconstruct transactions, double-count payments or create a parallel receipt dashboard.

Each hotel widget instead shows that stay's latest valid booking cost, prepared by Normal Chat from confirmations or user reservation evidence and stored at `stays.<hotel>.cost` through the trip’s active source format (JP3/CN4: the Stays section in the active compact feed; Sites publication remains separately verified). Include active room bookings after booking discounts, intended travellers, verified nights and original currency; exclude cancelled/superseded bookings. Do not deduct gift-card purchase discounts again or perform unsupported currency conversions. Booking costs and actual expenditure need not reconcile. The public cost object contains only `currency`, `totalMinor`, `travellers` and `nights`; payment methods, card/gift-card details, rewards, receipts and source financial transactions retain their existing privacy exclusions. Render dynamically from Sheets with currency-specific minor units and final display rounding (SGD: 2 decimals; JPY: 0). Reject invalid/incomplete/unknown fields; a missing object is valid and renders no cost line or placeholder. Never hardcode trip-specific costs or content. These rules supersede legacy instructions requiring hotel booking costs to match the finance query.

Leslie's 5 December hotel currency rule supersedes the original-currency nightly
comparison: preserve the original booking total, but render every per-person
nightly comparison in SGD using a dated prevailing reference rate when prepared.
Approximate conversion is sufficient. Follow [the hotel widget contract](docs/hotel-widget-standard.md)
for shared FX reference data, rounding, missing rates and unchanged expenditure;
the four-field Sheet cost object above remains unchanged.

## Personal trip email and PDF sync

Leslie explicitly authorized `sync email!` on 5 December 2026 and subsequently
made it part of trip sync when booking changes, missing PDFs or stale confirmation
evidence make it useful. No separate email command is needed in those cases.
Skip email intake for cosmetic or map-only work without a booking/document
dependency; explicit read-only limits still apply. Before email access, read
`/Users/leslielim/.local/share/personal-gmail-mcp/SYNC_EMAIL.md`, use the local
personal Gmail connector and verify the account first. Read new or changed trip
messages, resolve trip ownership from booking evidence, and save matching PDFs
in the correct trip Drive folders with duplicate checks. Report ambiguous
messages or documents instead of guessing. Keep email, PDFs, credentials and
private sync state outside Git; verify live results before claiming success.
This authorization covers the standalone command and relevant email intake
within trip sync, superseding older Gmail prohibitions for those workflows.
Email/PDF intake alone does not change itinerary decisions, Sheets finance
formulas or public website data. Existing Sheets source, financial, preservation
and shared-writer rules still apply, and tool availability alone does not prove a connection.

## Completion handover

For routine website changes, publish through the existing Cloudflare integration
under the standing website publication authorization and report the actual live
result. The earlier standing Work Chat/Sites handover instruction is superseded
for this default route. When Leslie specifically asks for a Work Chat/Sites
handover, include completed code/Sheets changes, verification, remaining checks,
the PR, exact evidence and the existing Sites project. Never claim that handing
over is publication or that publication completes unfinished features. Keep
restricted-access review paused unless separately authorized. Report external
travel-plugin synchronization as pending until verified.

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
[the machine-checked handover gate](docs/release-handover-contract.md#machine-checked-packet) with actual private
evidence at the exact candidate SHA. Complete the requested scope, clean
Node 24/dependency checks, historical compatibility audit, fresh evaluated-source
schema/privacy/full-source preservation, baseline/approval provenance and
publisher evidence access. Report all blockers together. Synthetic fixtures and
asserted pass flags are not real release evidence. No force switch, guessed
source, hidden scope reduction or repeated one-field publication attempts.
External source changes still require fresh final checks; never promise that a
prompt alone guarantees an external service will succeed.

## Itinerary rules
Follow [attraction preferences and revisions](docs/attraction-preference-workflow.md):
retain individual explicit scores and separate must-dos privately in Sheets,
derive statistics from the raw ratings, compare night allocations by feasibility
and marginal benefit, and preserve displaced records. Leslie prefers a
highlights-and-photographs visit rather than an automatic two or three hours at
ordinary sights. Use the documented initial durations, allow longer for interest
or companions, and never shorten meals or transport/border buffers to fit more.
Structural itinerary changes require a coordinated reviewed source migration;
keep active source/feed bindings unchanged until the installed reader supports it.
External plugin synchronization remains pending until verified.

Keep backup attractions in the trip Sheet's separate optional pool, with stable
identities, source-owned candidate city/day windows, visit lengths, bilingual
notes and evidence. They stay outside the active timeline until chosen through
the reviewed scheduling workflow. Candidate windows do not certify availability.
Do not duplicate a place already retained in Plan, including skipped/deferred
items. Selection must retain displaced originals and protect meals, hotel
endpoints and fixed transport; a selected profile is never edit permission.

Follow [low-friction travel changes](docs/low-friction-operations.md): proceed with routine authorized changes, preserve reversible scheduling/skip history, and ask only about meaningful unresolved conflicts or new destructive changes. Existing user approval persists; a fresh digest requires an exact scoped evidence review and correctly bound approval, not automatic repeat permission. Keep current schema/privacy strict, handle historical compatibility separately, and establish baseline provenance. The document records the approved two-editor immediate-save and automatic-data-refresh target; optional implementation does not establish Google activation or production readiness.

Every day must account for lunch and dinner, normally both sit-down meals.
Lunch and dinner each default to a 90-minute planning allowance. Users may
shorten or lengthen either meal; 90 minutes is not a minimum. Shorter meals get
nonblocking guidance, with no arbitrary 45-minute floor or mandatory exception
evidence. Only genuine prepared booking, service, travel or endpoint constraints
may block a conflicting change. Suggest a labelled 2–3-hour relaxed meal when
the next activity leaves room after travel buffers.
A genuinely unavoidable packed day or short tour break may use an explicit
quick/takeaway lunch as a rare exception, with a feasible opportunity
to obtain and eat it; never silently omit the meal. Preserve both meals through
rescheduling. Unbooked meal times, particularly dinner, are flexible by default;
coordinate rest, activities, dinner and return/hotel-arrival timing around real
fixed commitments. Follow the canonical meal rule and boundary-day/evidence
requirements in [the itinerary-flow review](docs/itinerary-flow-review.md#daily-lunch-and-dinner).
Review complete days using [the itinerary-flow review](docs/itinerary-flow-review.md): previous-night hotel → activities → lunch → activities → dinner → tonight's hotel, with luggage/check-in on hotel-change days. Arrival/departure days may start/end at the destination airport; do not add home ↔ Changi transfers. Test every optional/choose-one/split-party branch and report missing meal locations, unsettled endpoints and disconnected legs without inventing details or duplicating widgets. Run the read-only flow audit; its evidence queue does not certify navigation, availability or completeness. Keep real trip review artifacts private.

For international arrivals, follow [airport arrival and ground transfer](docs/itinerary-flow-review.md#airport-arrival-and-ground-transfer): research airport-specific entry/baggage timing and the exact booked hotel's drive, show immigration/bags separately from pickup and driving, and include 5–10 minutes of DiDi waiting plus pickup-point access. Never present an unsupported planning allowance as an airport average or replace research with generic transfer/navigation disclaimers.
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

Leslie's standing preference is less scrolling and better use of screen space.
Follow [fit more useful content on screen](docs/website-design-rules.md#fit-more-useful-content-on-screen)
for compact shared layouts, natural inline metadata and readable wrapping.
Treat this as a default acceptance requirement, not a preference Leslie must
repeat for each screen. Before completing UI work, apply the
[mobile interaction checks](docs/website-design-rules.md#mobile-interaction-acceptance-checks):
combine related fields/status/actions where they fit, keep ordinary forms compact
and their primary action reachable with the keyboard, move secondary explanations
into existing disclosures, and avoid competing profile actions in selection rows.
Apply the fix to the shared component across trips, languages and themes. Verify
normal and expanded states; report a real browser-policy block honestly without
claiming screen fit from source/DOM checks.

## Website development scope

This root file is the single repository agent entry point, including `website/`.
Before website work, read [STYLE-GUIDE.md](website/STYLE-GUIDE.md),
[design quality](docs/design-quality.md) and the relevant component/service
contract in the [documentation guide](docs/README.md). Source contracts and Node
checks do not replace actual browser geometry, bilingual layout or visual review.

Keep trip content/settings in authoritative Sheets through the explicit per-trip source routing: JP3/CN4 compact entity sections or the reviewed normalized dummy contract. The verified Google feed, quiz and food services now read the compact authority; retained `Website Data` supports finance, rollback and other unverified dependencies, not independent content edits. Keep the renderer generic, image
files in site storage, and paths/bilingual alt text in Sheets. Follow the
[workbook redesign](docs/workbook-redesign.md); Prototype-prefixed tabs stay
excluded from production. Source-format changes require the documented
single-authority reader/writer cutover and preservation gates.

Keep the [shared Website Schema](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=786202617)
and executable schema current. Run `node website/scripts/prepare-release.cjs`
with direct live access or two fresh independent evaluated connector reads as
documented in [website/README.md](website/README.md). Verify the compact overview
hotel row at narrow phone widths for both trips; its only metadata are the bed
icon, shortened name, night count and available destination temperature.

For touched services, the [quiz](docs/quiz-results-sync.md),
[food choices](docs/dinner-voting.md), [owner editor](docs/schedule-editor.md),
[transaction](docs/scheduling-transactions.md) and
[flexible adapter](docs/scheduling-flexible-source.md) contracts are mandatory.
Keep their fixed write tabs and meal-specific identities isolated. Browser
content/bookings/finance remain read-only outside those narrow exceptions.
Never populate real options or endpoints without prepared source and verified
prerequisites. Build Apps Script packages through the shared syntax gate before handover; a
Node syntax check alone does not establish Apps Script editor compatibility.
Keep local fallbacks honest; report deployment, CORS/CSP and real
acknowledged write/read-back/two-browser checks separately from synthetic tests.
The owner queue remains the default until authenticated source/constraint,
Google and browser gates pass. Check both editor identities per RPC; coordinate
all app/Sheet edits, use maintenance mode for raw grid edits, and never reset
history or accept browser-supplied inverses to activate unfinished adapters.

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

Zhonggu photo lesson, 5 December 2026: when a required asset is missing, finding
and verifying a suitable asset is the next task. A failed lookup is not yet a
user decision or a reason to propose weakening the requirement. Use reasonable
targeted alternatives, inspect the actual image, verify its subject and reusable
licence, preserve attribution, and wire the reference through Sheets while the
asset stays in GitHub. Never substitute an unrelated photograph or generated
illustration as documentary evidence. Ask about an exception only after a real
availability, rights or source-evidence blocker remains; explain what was tried
and continue independent authorized work. Do not leave an obsolete exception
question pending as though it still blocks progress after the asset is found.

When Leslie explicitly gives a standing travel rule, capture the exact rule and its exceptions, check for conflicts with existing instructions, and verify whether the change was saved to the plugin. If it hasn't been saved, report it as pending.
Use the [versioned plugin synchronization procedure](docs/travel-rules-sync.md); preserve existing memory automation and do not mark external synchronization complete without read-back and behavioral verification.

## Family itinerary editing

On 5 December 2026 Leslie explicitly removed Google login for ordinary itinerary
editing: keep it open to everyone with the family site link for now. Follow the
family-link section of [the scheduling contract](docs/schedule-editor.md).
This supersedes older authenticated-only requirements for supported scheduling
RPCs, including optional add-back. Administrative/setup/new-trip operations stay
authenticated and absent from the public family package. Keep separate deployed
versions in the same project for the shared ScriptLock; retain all constraints,
source protections, conflict checks, journal, exact retries and Undo. Use the
server-derived shared-family actor, not a person's email/profile identity. Update
all scheduling-history readers before enabling writes; preserve historical actor
authority when disabling the link. Never widen native Sheet access.

On 7 December Leslie changed ordinary itinerary editing to local drafts: pencil,
Save, × and Revert respond locally without Google calls. The existing Refresh
button syncs the finished batch through the same protected coordinator, with
fresh conflicts/constraints, durable exact retries and acknowledged feed refresh.
Background refresh never writes drafts. This supersedes per-click immediate-save
interaction rules, without widening source/content scope or native permissions.
See [local drafts](docs/schedule-editor.md#local-drafts-and-explicit-batch-sync--7-december-2026).

## Owner scheduling requests

Editing covers dates/times of individual existing stops; names and information
stay read-only. Flexible sightseeing may be skipped for the whole group (retained
as a dotted, reversible card), reordered or moved in either direction within
verified city-stay, availability and route windows. Keep one active visit and its
original-day reference. Existing optional/backup attractions must remain available
through Add to day / 加入当天, reusing the same retained record and authenticated
restore/move path. Offer a checked target day/time; preserve all content and Undo.
A skipped optional record is not usable merely because it still exists in Sheets;
verify the actual add-back action under the owner scheduling contract. Flights, booked trains and essential airport transfers
stay fixed; protect lunch, dinner and hotel endpoints, including longer hotel
rest. Unknown constraints block verified-mode application. On 5 December, Leslie
clarified that finishing early or skipping an earlier stop must allow a retained
optional attraction to be added into the spare time. Explicit planning mode may
save such changes with visible warnings for unverified opening/travel times; it
must not label estimates verified or treat unknown travel as zero. Preserve actual
overlaps, known closures/windows, fixed bookings/essential transfers, same-day
meals and hotel/airport endpoints. Keep verified mode strict and retain Undo.

Follow the mandatory [owner scheduling contract](docs/schedule-editor.md).
The default Google-authenticated service writes pending requests only to the
fixed Schedule Requests tab in the registered workbook, never Website Data,
bookings or finance. Requests are not applied changes. Review opening hours,
fixed bookings, visit lengths, both affected days' transport, meals and hotel/
airport endpoints before a fresh-source merge, reread and validation. Keep quiz
sync separate and do not claim automatic day moves or live refresh from a queue.
The local synthetic playground writes no real itinerary. Optional immediate and
flexible adapters follow their linked contracts above and stay disabled until
source/constraint, authenticated conflict-safe write, preservation, Google and
browser prerequisites pass. Quiz/profile names never authenticate an editor;
report actual deployment and read-back separately from code tests.

Dinner is a daily meal obligation, not a sightseeing stop to postpone to tomorrow. “Dinner near hotel” may change time within its own day when verified constraints allow; never offer cross-day moves or skipping the meal. Use a time-only editor without a date chooser. Keep restaurant preference voting separate from meal scheduling and preserve the return journey and overnight hotel endpoint.


## Integration status and source formats

Use [current status](docs/current-status.md) for implementation/activation boundaries
and [the documentation guide](docs/README.md) for supporting records. Status notes
are evidence at a point in time, not permanent restrictions on an authorized build.
JP3 and CN4 content each use 104 typed sections across 14 functional tabs through the reviewed
`website/scripts/sheet-source-routing.json` and Registry service routes. The installed feed v7, quiz v3 and combined Food Votes v2 readers support draft Registry trips; their package identities and unchanged existing trip feeds/catalogs/results were verified on 4 December. Prepared trip content and quiz/food catalog edits now belong in these compact sections, not legacy JSON. Follow [the compact layout](docs/compact-trip-layout.md); preserve labels, headers and stable IDs. Both Website Data tabs remain frozen for finance, rollback and any unverified dependencies and must not be deleted. The dummy uses its normalized contract. Real acknowledged saves/read-back, host/browser refresh, authenticated scheduling and Sites publication retain their separate gates. Keep assets in GitHub and references/content in Sheets.
The optional real-trip entity reader follows [entity source routing and cutover](docs/entity-table-source.md).
Use its Registry-driven registration for prepared future trips; do not add per-trip Apps Script constants. Independently reviewed Restricted baselines remain required; registration never authorizes publication or resets preservation history. Staged tab presence never changes write authority. At cutover update upstream
booking/content instructions and result-service readers together; never dual-write
legacy JSON and entity tables as independent sources.
Leslie's retirement instruction: "if original content is on migrtion tab = then
delte orignal tab". Remove superseded originals after exact preservation and
dependency checks and the coordinated reader/writer switch; do not keep duplicate
editable authorities indefinitely. Existing result histories and financial source
records are not obsolete merely because their public projection was migrated.

The shared Registry owns Trips, Users and Profile media. Per-trip Participants
holds stable references, order and explicit participation; do not infer identity
or attendance. Past, Current and Upcoming derive from canonical trip dates in the
trip timezone, with Unknown for missing dates. Old Trip Registry/Past Trips tabs
are formula-only compatibility views; preserve their rows and reader compatibility.
Follow [shared routing](docs/registry-service-routing.md) for Registry-owned
Service routes. New-trip workbook IDs come from Trips; reviewed source pins and
per-service switches belong in that operational table, not new per-trip code.
Prepared rows are inactive. Mark Reviewed only after independent source/baseline
review; never infer approval from current content or retire a dependent legacy
reader merely because metadata exists. Activate Registry-mode imports and the
result services together after their documented Google/release gates.

Optional compact structural scheduling keeps the reviewed root pin and derives
only protected, authorized committed journal transitions. Follow the structural
coordinator section in scheduling-transactions.md: the feed independently replays
from its trusted stored layout/full source; importer/result readers verify private
authority and protection. Never adopt a matching current layout as its own review,
reset history or enable this code without source/Google/browser verification.

CN4's approved 4 December itinerary revision is active in the compact Sheets and
read-only Google feed. Preferences and Plan history are private supporting tabs,
excluded from the source manifest/public projection. Keep selected itinerary
content in the functional sections; history is evidence, not an editable copy.
Quiz/food readers now use the reviewed compact source. Actual result save/read-back, host/browser checks and Sites publication remain separate.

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

Lunch and dinner use one combined Food Votes project by default to minimize
owner setup. Keep the meal scopes and fixed result tables logically separate;
retain legacy requests/history. Do not route by mutating shared MEAL_KIND
properties. Quiz and the authenticated owner editor retain their own services.

Restaurant candidates are reusable across lunch, dinner and subsequent days.
Not being selected for one meal never consumes or removes a candidate. Keep one
Sheet-owned restaurant identity/details and reference it from meal choices;
respect verified city/service/travel constraints. See the reusable shortlist rule
in docs/dinner-voting.md. Existing meal ballot histories remain independent.

Restaurant suggestions follow the meal's local area, not its whole city. Leslie's
usual one-way travel limit is 30 minutes: include 30, exclude 31 by default. Use
the prepared meal-area place and source travel evidence, never an invented radius
or guessed drive time. Keep out-of-area candidates for later meals/days; unknown
travel times are not nearby. A deliberate longer-trip exception belongs in
source data. See docs/dinner-voting.md for the area and evidence contract.
