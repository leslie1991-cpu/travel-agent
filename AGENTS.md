# Emilie Travel — agent instructions

## Scope and sources
This repository contains travel-agent knowledge and the Emilie Travel application under `website/`. Treat reviewed GitHub commits as the application code source and Google Sheets as the travel data source. Verify that a GitHub commit is deployed before claiming it is live. Read GPT_Instructions.txt, Travel_Spreadsheet_Operating_Rules.md and relevant travel memory before trip work. Resolve current trips using live Trip Registry and booking evidence; Google Sheets remains the travel data source. Do not replace existing memory automation.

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

Follow [low-friction travel changes](docs/low-friction-operations.md): proceed with routine authorized changes, preserve reversible scheduling/skip history, and ask only about meaningful unresolved conflicts or new destructive changes. Existing user approval persists; a fresh digest requires an exact scoped evidence review and correctly bound approval, not automatic repeat permission. Keep current schema/privacy strict, handle historical compatibility separately, and establish baseline provenance. The document also records the approved future two-editor immediate-save and automatic-data-refresh target; current queue-only/static behavior remains unchanged until implemented and verified.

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
Verify opening hours, closures, bookings and transit. Recommendations must be actionable: suggest a specific optional stop if ahead of schedule, a specific cut if behind, and rest/early dinner when the following day starts early. Include relevant attraction highlights, useful context and maps; use expandable details and verified images where appropriate.

## Website design
- Profile inspection and account selection are separate. Leslie clarified: “only on the main top bar ... allow you to change user” and requires a second click into a profile to open its details. The top-bar control opens only Guest and the source account choices; name/tick rows select a user. Each chooser portrait closes the dropdown and opens the separate larger portrait/info dialog without selecting that person. All other prepared portrait actions (flights, seats, dinner voters, quiz results and trip menus) inspect the person directly without changing the active user, quiz progress, votes or permissions. No account chooser belongs inside the details dialog. Use exact prepared identities/portrait links, accessible sibling controls, native modal close/focus return, and the shared component. Never infer a score identity from a booking name or photo. Follow docs/user-profile-standard.md. External plugin synchronization remains pending.
- Standardized templates are global contracts. Leslie's rule: "once we standardise things, and I ask for a change in the template, apply it to all." Update the shared component and every instance across current and future trips, airlines/providers, day/overview/Bookings views, both languages and themes, wherever that template is used. Do not apply an approved template change only to the example card or create a per-trip fork. Missing source data must use the same approved component's explicit missing/unavailable state rather than silently reverting to a different design or inventing data. Review all entry points and representative populated/missing states; extend meaningful regression coverage to enforce the shared behavior. If a genuine conflict prevents consistent application, explain it and ask Leslie to resolve it before implementing an exception. Preserve source content, privacy and release gates. External plugin synchronization remains pending until verified.
- Traveller portraits: Leslie requested "whenever u have oppotuity , liek these where u ahve pur names, put that profile picturue beside nam,e, in an aeshtic way". Pair structured traveller names with small existing source portraits through the shared identity component, including quiz rankings/results and explicitly linked flight rows/seat popups. Keep the name readable, spacing restrained and missing photos as blank circles. Use stable participant IDs; never infer identity from names or decorate arbitrary prose. Preserve booking names, columns and source records. Follow docs/user-profile-standard.md; external plugin sync remains pending.
- Shared traveller profile: Leslie requested "once toggled, then no need to dinciate who are u for allthe quiz and choices." Follow [the user profile standard](docs/user-profile-standard.md). Default to a dotted Guest control immediately left of the hamburger; use prepared Sheets participants and portraits. Remember one browser-local participant ID for quizzes and dinner votes across trips where that ID is present. Do not repeat identity selectors or transfer attempts/votes when switching. This is self-identification, never authentication. Put appearance after About in the hamburger menu. Preserve all existing progress, voting outboxes and privacy boundaries.
- Dinner preferences follow [dinner voting](docs/dinner-voting.md): multiple independently reversible restaurant votes per prepared traveller and dinner, including choices across cuisines (Leslie: "dinner chocie, allwo multiple votes on differnt cucisone"); at most one vote per person per restaurant, using the existing Sheets choices. Keep votes separate from itinerary/booking decisions. Browser-local fallback must be labelled; optional shared sync uses a separate reviewed service writing only Dinner Votes in existing registered workbooks. Never expand the quiz or owner editor service. Do not claim shared activation before Google deployment, read-back and real-browser checks. Preserve all existing dinner content and strict source/privacy/preservation validation.
- World-map country names follow Leslie's request to "drop the country anmes unless the country is very big and enough space for the entire country name to fit in". Apply the same broad-interior principle as state/province names: full source names, generous padding wholly within the displayed country polygon, no holes/border crossings, no clipping/shrinking/forced abbreviation and no labels for unvisited countries. Keep all countries' context borders and all visit markers/areas unchanged. Enforce in the offline generator and shipped-asset regressions; see docs/travel-atlas.md.
- Opening a country map must show every recorded domestic visit, including Alaska in the USA. Exclude unvisited remote islands from the initial frame; selecting a place can then focus its land group. Preserve source geography, dot preferences and all place controls; enforce with shared geometry regressions.
- Completed-travel maps follow the granularity supplied by Leslie: regional entries normally shade their supplied area; Anchorage, Alaska marks Anchorage only. Alaska and Penang now use the explicit point-display exceptions. Leslie’s latest exception: "jsut treat it as normal like johor bahru or ipoh" — display Penang as a normal point without shading or a state suffix. Alaska also uses one normal dot with no shaded area. Keep its existing name, coordinate, regional identity and sourced boundary as provenance; use the explicit source marker preference rather than inventing George Town. Other supplied regions retain their normal boundary treatment. George Town, Penang, Malaysia marks George Town only. Parent geography locates/groups a city without creating broader visits. Explicit region/island/country entries use sourced boundaries; locality/landmark entries use pins. Preserve both when separately supplied. Never infer whole-state/country coverage from a city, replace a region with an invented city or guess a missing boundary. Marking an area expresses the supplied level, not exhaustive coverage. Follow docs/travel-atlas.md and enforce matching area provenance/geometry and city-only tests. External plugin synchronization stays pending until verified.
- Optional trip quizzes follow [the shared quiz standard](docs/trip-quiz-standard.md). Keep questions, bilingual explanations and resolvable reading references in Sheets; preserve the original bank in overview.quiz and its named quiz <id> rows. Optional overview.quiz.themes prepares five or six sets of ten distinct questions through stable question IDs, avoiding data duplication/deletion. Launch opens a theme chooser using the shared header profile, explicit completion/checkmark/score and compact shared styling; omit the launch count caption. Store validated answers/progress/latest/best scores in first-party localStorage, separately by trip/player/theme, with memory fallback for blocked/full storage. No cookies, booking data, names in progress records or tracking; a selected profile is not authenticated identity. Default progress is browser-local. The explicitly authorised optional Sheets results service follows docs/quiz-results-sync.md; do not claim shared sync until deployment, CORS/CSP and write/read-back verification pass. Choosing an answer immediately submits and advances; a compact bottom question bar revisits answered questions for edits before completion; reveal scores, correct answers and explanations only after all ten submissions. A compact leaderboard compares best completed scores by prepared player, overall and per theme; label local versus shared scope, exclude incomplete/stale records and preserve ties. Shared mode uses acknowledged server summaries and shows all prepared participants. Its write scope is the fixed Quiz Results tab in each existing trip workbook: bounded quiz progress/answer-index submissions, current-source server scoring, idempotent locked writes and durable retry. Never edit travel/booking/finance tabs, accept client-claimed scores or put results in public trip exports/GitHub. Keep questions grounded in prepared public reading and preserve source uncertainty and all original quiz records.
- All trips use [the approved Option B booking layout](docs/booking-tab-standard.md): four compact collapsible categories with visible counts; one shared flight/stay card per explicit source identity; checklist conditions inside it. Prepare and verify record links in Sheets before rendering. Keep pending arrangements, missing passenger fields, review tasks and future sale windows distinct. Preserve disclosure/filter state across language/theme changes, source content, finance and privacy. Do not restore a parallel full checklist or infer bookings from names, dates alone, payment or missing PDFs.
- All attraction cards, with or without photos, show the prepared bilingual `guide.about` description between title and estimated duration, using quiet compact supporting text. Omit absent descriptions; allow natural wrapping rather than clipping or forced horizontal scrolling. Do not repeat the same sentence in the expanded body or invent descriptions in code. Preserve all guide/source content.
- Expanded attraction highlights use the shared verified-photo grids in docs/attraction-guide-standard.md: A (three photos across where space permits) or B (four photos in two columns), with 14px supporting captions. Review every attraction and prepared guide through the strict all-card audit; insufficient source photos are unresolved gaps, not completed A/B cards. Bring distinct existing stop images into this captioned grid rather than a trailing strip. Keep Story & context and Visit details collapsed. Group exact asset aliases without losing caption/prose/source content; never fabricate photos, infer subject matches or drop unpictured highlights to fill a layout.
- Every major attraction needs at least one relevant photograph visible on its collapsed card. Follow [the attraction photo standard](docs/attraction-photo-standard.md) across all days and trips, including optional attractions and shopping destinations; explicitly mark major food-market experiences for coverage. Keep files in site storage and keys, bilingual alt text and attribution in Sheets. Preserve existing illustrations/galleries, but do not count day banners, proposals or expanded-only highlights as the card photo. Enable the trip-wide photo policy; every registered trip must pass it before release. Never remove or reclassify an activity to avoid the check. Subject/rights review and mobile/desktop browser QA remain separate from mechanical coverage checks.
- Use one named typography hierarchy across the app, as specified in website/STYLE-GUIDE.md. Bind font sizes and weights to shared roles, not per-component literals or local overrides. Guide reading text must not shrink relative to other body text. Follow [the attraction guide reading flow](docs/attraction-guide-standard.md): named Story, Highlights, Food & shops and Visit details sections replace redundant nested generic gates, with all source content preserved.
- Follow [design principles and enforcement](docs/design-quality.md) and the shared style/component standards. Research-backed hierarchy, proximity, consistency, restraint and accessible interaction guide judgment; local token values are defaults, not an automatic beauty formula. Run the source design contracts and existing Node 24 suite. Use the read-only rendered audit in an approved browser for actual geometry/contrast and complete visual review; do not bypass a browser policy block or claim source/unit checks prove rendered quality. Never hide overflow, remove data or weaken preservation/privacy checks to make a layout pass.
- Leslie's standing rule: padding is required, but must be restrained. Buttons need balanced inner padding and breathing room around them; controls must not sit flush against their containing card. Avoid excessive padding, oversized controls and stacked spacing that creates large empty bands. Follow the shared compact-action spacing tokens and card insets in website/STYLE-GUIDE.md. Keep controls compact, align them with card content, and preserve deliberate exceptions for icon-only and passenger-row actions. Enforce shared-component spacing in regression checks; do not claim browser verification from code checks alone.
- Overview hotel metadata contains only the bed icon, shortened hotel name, current/total night count with a night label, and available destination temperature, all on one line. Omit payment, shortlist and confirmation/pending labels, including status suffixes embedded in display names. Keep hotel name, night count and temperature adjacent and left-aligned as one compact group, with spare space after the temperature. Neither the name nor its hotel group may flex-grow and push the following field away. Reserve count and temperature space; truncate only the hotel name. Keep booking/payment states in the expanded hotel card and preserve source records.
- The approved [flight widget standard](docs/flight-widget-standard.md) is mandatory for all current and future trips. Keep one shared passenger component; its Node 24 regression checks must enforce all present/missing seat, cabin and ticket combinations in both languages and both views.
- Avoid repeating a category icon in each nested card when it adds no information. Accommodation supplies one bed icon for its nested stays; independent cards and timeline hotel markers keep their icon. Prefer compact single-line groups where space permits, but never clip content, shrink text or create horizontal scrolling to force a fit.
- Controls with the same purpose must use the same wording, icon, typography, size and spacing across trips and views. Do not vary the visible label merely because the underlying provider differs. All hotel map actions use “Find stay” / “查找住宿”. Preserve accurate distinctions when actions differ, including required destination-search labels for unverified journey links. Implement shared controls through reusable components.
- Follow the shared [hotel widget standard](docs/hotel-widget-standard.md) in day, Bookings and standalone views: keep name/nights, pending booking warnings and four amenity icons in the heading; put recorded payment labels beside the booking cost inside the body, separated by one middle dot. If cost is absent, retain only the recorded payment label inside the body without inventing a price. Keep both addresses and the compact map action. Omit the redundant Confirmed label, repeated stay dates, Call hotel action and cancellation disclosure. Put check-in and checkout times on one compact line; retain useful breakfast inclusion/hours without generic price/availability advice. Preserve every omitted field in its source.
- Exclude Singapore home/departure/return weather from every trip’s weather display and aggregate temperature range. Preserve destination-specific weather on arrival and departure days and keep the source data unchanged.
- Keep routine transport, arrival and check-in instructions inside their relevant expandable card, not as floating paragraphs between timeline cards. Standalone notes are reserved for exceptional context beyond the displayed trip, such as a connecting journey on another date. Hotel endpoint headings use the shared activity-heading scale; do not demote a hotel to overview-metadata typography.
- Use sentence case for ordinary website text, including headings, buttons, labels and booking statuses. Never use ALL CAPS for emphasis or force uppercase with CSS. Preserve official brand capitalization and meaningful acronyms/codes (for example, JI Hotel, SGD, flight numbers and booking references). Format source booking states for display without changing their stored values.
- Continue each day's rail through dinner and the return journey to the overnight hotel. The existing stay widget belongs at the endpoint with a bed icon inside its circle, not as another duplicate hotel widget. Keep hotel links, amenities and status intact; omit the endpoint when no overnight stay is recorded.
- Use the approved Uji day timeline as the shared layout standard on every day of every trip, including arrival, departure and fallback pages. Suggested starts and activity times use the same time pill. Every timeline circle contains one activity or transport icon; show the main transport for mixed journeys (for example, train for walking plus train). Keep the rail in a separate gutter and align notes and cards in one content column. Start, dinner and end journeys belong on the same rail as the day's activities; grouped dinners use the same activity-card layout. Do not invent times or add duplicate flight/booking widgets to fill the timeline.
- Leslie reaffirmed: "this shuld be the standard for day layout", including dinner time and the time back at the hotel. Preserve the approved Uji proportions and card hierarchy across trips. Dinner and hotel arrival use the same rail time-pill component as activities and departure. Read times from Sheets and distinguish suggested dinner from estimated hotel arrival; report missing values and never infer an arrival by adding uncertain leg durations or using hotel check-in hours. Use the final end journey's recorded suggestedArrival only at the overnight hotel endpoint, with one hotel disclosure and its bed marker. See the timing fields in website/README.md.
- Give every day at least three distinct, initially closed topic-name buttons, using the shared component. Choose relevant city, region, food, culture, geography or transport background from the actual day; do not repeat an attraction card or reuse a topic on another day. Keep existing first-visit city/region profiles and add `topicGuides` in Sheets. Enable `overview.dailyTopics: "required"` for prepared trips so future days must meet the same minimum. Require unique IDs/names, bilingual referenced profiles and meaningful depth; retain optional/pending uncertainty without adding itinerary visits. Keep all controls in a stable row before the full-width content panels: opening one must not move another control below its content. Keep three compact topic buttons on one row, without the redundant About / 认识 prefix. Horizontal scrolling is prohibited. Prepare concise bilingual shortName fallbacks in Sheets (English at most 16 characters, Chinese at most 4), retaining full source names and article content. Use the fullest source name that fits the available button and row space; do not shorten unnecessarily. Re-evaluate on resize and language changes, falling back to the approved shortName only when needed. Choose topic-relevant shared line icons through each guide’s Sheets icon key, preserving the approved button geometry, usable padding and focus outlines; never clip or ellipsize labels to disguise overflow. Source tests enforce structure, count, uniqueness, strict fields and preservation; browser review verifies geometry. Store content in Sheets, never renderer code.
- Leslie's standing rule: "no ai slop". Each note must add useful information: an action, exception, connection, constraint, or unresolved issue. Do not repeat booking details already visible in the relevant card (passengers, references, cabin, route, terminals, dates, times or status), generic travel advice, boilerplate disclaimers, or statements about not inventing information. Keep structured booking records intact; shorten presentation notes instead. Keep essential uncertainty and destination-search labels accurate and concise. Apply the same meaning in English and Chinese, and preserve useful details that appear nowhere else.
- Agent recommendations should sound like a helpful response to the whole day's plan: a few natural, specific bullets. Do not force “If you’re ahead / If you’re behind / Looking ahead” categories or fill a fixed quota. Include only useful adjustments, tradeoffs or preparation; omit empty or repeated advice.
- Use Emilie Travel branding and preserve English/Chinese toggle.
- Language changes must preserve the selected day/view/theme and the same itinerary items, optional branches, bookings, icons, times, images and actions. Resolve day/overview headings through the shared bilingual title component; detailed headings cannot use a city-only fallback in the other language. Store visible guide caveats and practical prose as English/Chinese pairs, preserving the same uncertainty and unique details. Match bookings by canonical source identity, never translated labels or date alone. Run the bilingual source-render audit in the Node suite and release checker; it does not certify translation meaning or browser layout. Keep equivalent content in both languages without forcing equal line counts or identical wording. External plugin synchronization remains pending until verified.
- Keep mobile layouts compact: shorten display-only hotel names while retaining outlet identifiers and full underlying booking details. Avoid orphan icons and unnecessary line wraps; ensure no clipping.
- Use reusable components, not one-off styling. Watercolor artwork should match the actual trip and season, blend into the heading and feather into the page. Keep headings, dates, weather and buttons live, never baked into artwork.
- Hourly weather must be visibly tappable and open the existing weather panel. Use forecast condition icons when a live forecast is available within 15 days of the itinerary date; otherwise show thermometer and historical temperatures. Preserve approved sizing per component; verify before global changes.
- Use the approved flight booking widget as the standard for every flight in both day and Bookings views: a rounded, collapsible card with a bold flight-number/route header, a quieter date/time line and a small chevron. Separate booking groups with a light divider and show each reference once. Use the passenger row order: name, seat icon and spaced seat (for example, 12 A), then a distinct cabin/seat-class icon and short class label (Business or Economy), with a small E-ticket button aligned at the end when available. Class belongs on each passenger row, not beside the booking reference; omit fare codes and the word Class. Never infer a missing seat or class. Keep baggage allowance and confirmation status hidden, and preserve all source metadata. For every passenger, retain the seat icon, cabin icon and final E-ticket position even when data is absent. Show a compact dotted capsule labelled Missing / 缺失 beside a missing seat or cabin icon. Render an absent ticket as a disabled E-ticket button with a dotted outline and an accessible missing-ticket label, without a URL. Valid values and ticket links keep the normal style. Do not repeat a flight-wide missing-seat notice or invent missing data. Never invent a seat, booking reference or ticket. Preserve accommodation and insurance documents too. Keep refresh control and bilingual UI functional.
- Preview representative mobile and desktop widths; obtain approval before applying a new visual design across trips.

- Leslie's instruction: "this chian day need all the timing elevemtns ... edit for all days ... enforce ... review a template". Follow [the complete day timeline standard](docs/day-timeline-standard.md). For a fully prepared trip, enable its Sheets `overview.timelineTiming: "planned"` policy and keep it enabled for future days/cards. Record activity start/duration, every journey start, lunch, dinner and final overnight hotel arrival. Keep booked flight times fixed, uncertain services/locations pending and optional branches optional. Preserve every original record; do not invent confirmed reservations. The local `/day-standard/` review must use the shared application, not a separate mockup. Tests enforce timing completeness, chronology, strict fields, export and preservation; browser QA remains a separate gate.

Every recorded flight seat uses the same compact clickable seat control in both day and Bookings views, regardless of airline or layout availability. A verified layout opens the diagram; otherwise the same popup lists recorded assignments with a bilingual diagram-unavailable notice. Never infer a layout or turn known seats into plain text because layout metadata is missing. Missing seats retain the dotted Missing indicator. Follow docs/flight-widget-standard.md.

## Development and release

Use [the Sheets → website workflow](docs/sheets-website-workflow.md) for source-only
content refreshes. Sheets owns itinerary and booking content; the website renders
supported prepared fields through shared components. Do not add trip-specific
renderer branches, promote a pending alternative to a scheduled day, invent
missing content or write trip content back from the website. The separately scoped optional dinner-voting results service is another narrow exception, writing only Dinner Votes (docs/dinner-voting.md). The optional quiz-results service is one narrow exception: see docs/quiz-results-sync.md; it writes only quiz results, never itinerary, booking or finance data. `sync-sheets.cjs` optionally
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

Leslie's latest website-editing scope is dates and times of individual existing stops, with constraints; names and information stay fixed. Follow [owner scheduling](docs/schedule-editor.md). The separate Google-authenticated owner service may write only pending schedule requests to the fixed Schedule Requests tab in an existing registered trip workbook. It cannot write Website Data, bookings or finance. Requests are not applied itineraries. Review opening hours, fixed bookings, visit durations, both affected days' transport, meals and hotel/airport endpoints before a fresh-source merge. Unknown constraints block application. Quiz names are not authentication. Report Google deployment and real write/read-back verification separately from code tests. Do not claim automatic day moves or live refresh from a request queue. External plugin synchronization remains pending.


Dinner is a daily meal obligation, not a sightseeing stop to postpone to tomorrow. “Dinner near hotel” may change time within its own day when verified constraints allow; never offer cross-day moves or skipping the meal. Use a time-only editor without a date chooser. Keep restaurant preference voting separate from meal scheduling and preserve the return journey and overnight hotel endpoint.


## Integration build and activation status

Follow [integration build status](docs/sync-build-status.md). The optional
[read-only runtime feed](docs/trip-data-feed.md) is implemented behind the real
Sheets `overview.dataFeed.endpoint`; it never writes source or exposes raw data.
Use the trusted full-source baseline and the normal strict privacy/preservation
gates. Quiz v2 uploads require exact persisted attempt/revision/hash ACKs before
clearing the outbox. Dinner per-choice intents preserve rapid/offline taps and
unrelated remote preferences. Google deployment and browser activation are
separate evidence.

The editor supports a private allowlist for Leslie and Emily, checking real
Google identity per RPC. The default path remains queue-only. An optional,
disabled-by-default same-day time editor now has a normalized source adapter,
atomic Sheet source/journal batches, exact retry recovery and compensating Undo;
follow [the transaction contract](docs/scheduling-transactions.md). Both real
trips lack the required source preparation. A normalized flexible source adapter and shared skip/move rendering now exist
when verified replacement routes are prepared; see docs/scheduling-flexible-source.md.
Same-day source support includes retained journey meals, prepared separate dinner
choices, split-card clocks, prepared parallel branches and immutable embedded fixed
transfers. Arrival layouts, movable embedded transfers and structured cross-day integration
remain unfinished. Kernel/prototype or normalized fixture support does not
establish real-trip readiness. Direct raw-grid writes are outside the coordinated writer path;
Sheet protection does not exclude owners and ScriptLock is not a Sheet CAS.
Do not enable immediate mode before source preparation, coordination, real Google
identity/write/read-back tests and rendered browser QA pass.
Do not treat the old planning-only instruction as a prohibition on the subsequently
authorized build. Keep restricted-access review paused and external plugin sync pending.

## Current integration source preparation

The dummy foundation is now `trip-tables-preview-1`; follow
[its actual source/activation boundaries](docs/trip-table-foundation.md).
Registry contains four real and four explicitly fictional demo profiles.
The dummy's reference-only Participants and portrait migration are written and
verified; its hidden People table is still a legacy human-display cache, never
an editable profile authority. The dummy table feed/results adapters and first
route/profile UI are implemented, not deployed or browser-verified. JP3/CN4
retain the existing production source. Do not advance real migrations before
the dummy activation, full mapping/parity and preservation gates pass.

Leslie requests one main Registry trip table, combining present/future and past
trip records with a generated Status column. Keep Past, Current and Upcoming
derived from canonical trip dates in the trip timezone; an unprepared date range
is Unknown, never guessed from a month. Preserve historical month/planner fields
and distinguish website availability from travel status. The actual main table is now Trips; the old Trip Registry and Past Trips tabs
are hidden formula-only compatibility views with exact preserved output. Keep
them derived while existing production readers use their names. Do not drop old trip rows
or switch production readers merely to hide a failed connector operation.

Leslie's instruction: "move users to Registry level". The existing shared
Registry workbook owns the canonical Users directory and shared portrait
references/metadata. Per-trip Participants contains only stable user references,
trip order and explicit participation status; readable names/photos are derived.
Do not maintain editable profile copies in each trip, infer identities from
names, infer attendance from dates or treat a selected profile as authentication.
Preserve booking-specific evidence names and existing stable IDs. Write and
verify the shared directory before removing the old trip-owned records; access
failure is not permission to discard them. The tested preview join and staging
adapter do not establish that the actual Sheet migration has occurred.

Leslie has asked to settle the Sheet architecture before further legacy-layout
integration. Follow [the workbook redesign](docs/workbook-redesign.md): populated
synthetic prototype first, then one authoritative table contract, compatible
readers/writers and lossless migration. Prototype-prefixed tabs are outside live
imports and are not a new live trip source. Do not treat the prototype's simplified
columns as complete support or migrate away unmapped content. Keep image/artwork
files in GitHub/site assets and their content references/metadata in Sheets.

Both trip Sheets now contain stable stop IDs and explicit display-card source
bindings, plus the existing quiz endpoint. See [the integration backlog](docs/integration-backlog.md)
for exact verified cells and remaining work. IDs and endpoint configuration do
not establish direct-save readiness or cross-device sync. Keep runtime services,
source-format cutover, source evidence, Google verification and publication as
separate gates. The lossless [source migration preflight](docs/source-workbook-migration.md)
is staging-only; do not introduce a second live editable trip source.
Leslie explicitly permits additional tabs for the source redesign. Use focused
tabs where helpful, keeping one authoritative owner per field. The linked
Website Days/Website Stops review tabs are navigation views, not editable-source
cutover or website sync activation.
Canonical instruction packages must be generated from the reviewed Git commit
with hashes; external plugin synchronization stays pending until read-back and
behavioral verification, preserving memory automation.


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
