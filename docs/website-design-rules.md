# Website design rules

## Readable English place names

English headings should make sense to a traveller who does not speak Chinese.
Prefer an established English name or a clear, accurate English description over
pinyin alone, such as “East Street shopping”. Retain the original/local name in
location details or map destinations for finding the place. Preserve official
booking names, stable source IDs, coordinates and search links; do not invent an
official English name or change a destination while translating its display name
(Leslie, 6 December 2026).

## Fit more useful content on screen

Leslie's standing preference, 6 December 2026: reduce scrolling and make things
“fit” on screen better wherever practical. Apply this to shared components
across current and future trips, views, languages and themes.

- Reduce unnecessary card height, empty space, repeated labels and stacked
  metadata. Keep closely related information on one row when it fits naturally;
  for example, an activity title beside its clock/duration, with the disclosure
  arrow at the trailing edge. Keep icons with their labels. For cards with edit/skip
  controls, reserve their space only beside the headline: let the subtitle stretch
  beneath them, with the arrow at the far right of that lower row. Aim for a single
  subtitle line where the available width permits, without truncation or forced
  overflow. Apply this shared layout wherever the widget structure supports it.
  When there is no subtitle, do not create an empty caption row solely for the
  chevron. Text-only cards keep title, duration, pencil/skip and chevron on one
  compact row where they fit, reserving separate space for each action. Do not
  stack the pencil above the arrow or impose a second row's minimum height.
  Let long titles wrap without overlapping controls; retain every useful detail.
- Use restrained padding and gaps. Keep essential summary information visible;
  put longer secondary detail in the existing disclosures without hiding useful
  actions, missing information or actionable warnings.
- Keep page actions beside their heading and routine status inline when space
  allows. Pair balance labels with their amounts and field labels with compact
  controls; avoid giving each its own row. Backup explanations belong in the
  existing backup disclosure rather than occupying the main working area.
- Let long titles, Chinese text and narrow screens wrap when needed. Preserve
  readable shared typography, usable touch targets, focus outlines, full content
  and reserved edit-control space. Do not clip, shrink text, force horizontal
  scrolling or hide required content to make a card fit.
- Optimize for fewer unnecessary scrolls, not fitting an entire itinerary into
  one viewport. Check compact and expanded states at phone and desktop widths;
  source/DOM checks do not establish actual browser geometry. Existing specific
  component contracts and accessibility requirements still apply.

## Mobile interaction acceptance checks

Suppress accidental double-tap page zoom with `touch-action: manipulation` on
the page root. Preserve pinch zoom and panning; never disable user scaling or
add global touch-event cancellation. Existing map/atlas gesture controls retain
their scoped behavior. Device gesture acceptance requires an actual browser.

Leslie's standing instruction, 7 December 2026: apply these checks proactively
to every new or changed UI. Do not wait for another screenshot or repeated
request. They are acceptance criteria alongside the component's own contract.

- Start with the ordinary phone journey. A short, common form should aim to fit
  one visible screen. Keep Save/Submit and its actionable error reachable without
  scrolling through fields; for longer content or an open keyboard, scroll the
  form body while keeping its primary action outside that scroll area. Respect
  the visual viewport and safe areas.
- Put related information on one line whenever it fits naturally: heading and
  actions, title and duration, label and amount, field label and compact control.
  Remove stacked margins, oversized headings and gaps before reducing content.
  Keep readable type, normal text wrapping and usable touch targets.
- Show the information needed for the immediate task. Put backup mechanics,
  optional notes and detailed breakdowns in existing useful disclosures. Avoid
  repeated summaries, blank-state validation errors and explanatory filler;
  keep actual missing fields, conflicts and failed saves visible and actionable.
- Make a selection row one predictable target. In selection forms, tapping a
  person's photo, name or checkbox should select that person once. Portraits are
  decorative there, with no nested profile button or profile-opening attributes.
  Profile inspection elsewhere follows its own explicit component contract.
- Check the shared implementation in both languages/themes and representative
  phone widths, including long names, keyboard changes and opened options. Check
  normal and expanded states before calling the task complete. Source/DOM tests
  support interaction checks but do not prove physical screen fit. Respect browser
  access restrictions and record any resulting verification limit.

## Expand only to reveal additional information

A card must reveal useful information or actions beyond its visible summary to
be expandable. If its body is empty, whitespace-only, or merely repeats the
visible title, subtitle, time or duration, render the same compact static card:
no disclosure arrow, pointer cursor, keyboard tab stop or expansion action.
Keep its heading, clock/duration, photo, timeline position and separate edit or
other controls. Do not invent filler to justify an expansion or remove genuine
notes, links, maps, photos, choices or missing-field information. Apply this
shared rule across trips, views, languages and themes. Purposeful asynchronous
content retains its loading/empty state within its existing control.

## Meaningful travel copy

Leslie's standing rule, 8 December 2026: every word spends the reader's
attention; attention is a budget. Judge value, not word count.

- Logistics should make the next action clear. Show each route, place, time,
  booking state and constraint once across the heading, metadata and expanded
  notes. A full hotel/station name below an equivalent short route adds no
  value unless it identifies a genuinely different pickup or entrance. Use
  DiDi for an on-demand DiDi leg; do not label it an unbooked reservation.
  Keep actual train/flight booking uncertainty and useful buffers once.
- On important flight/train days, use separate chronological preparation,
  checkout, ground transport, meal and flight/train steps. Default wake-up and
  preparation to one hour, arranging the start around fixed departure times
  without shortening meals or buffers. Derive stages from prepared source;
  never extract invented event times from prose in renderer code.
- Reading earns its space through useful, enjoyable history, cultural context,
  architecture and distinctive facts. Do not shorten every passage. Use the
  Gulangyu/Bagua Building story as the depth benchmark for major sights, while
  removing repeated facts and keeping logistics in visitor information.
- Audit the entire widget, including expanded content, skipped/optional and
  missing-data states, in English and Chinese. Fix shared templates across
  both trips; do not stop after correcting one screenshot.

Leslie’s accepted design outlook, consolidated from the 7 December review:

- Prefer compact natural-height cards, fewer lines and useful inline information.
  Equalize presentation through concise copy; never add fixed height, empty rows
  or oversized padding to make every card as tall as the longest.
- Align attraction headings with photo tops. Use Leslie’s selected “Tinted
  outline” controls (8 December2026): 24px rounded squares with a 6px radius,
  transparent backgrounds and 12px symbols at every viewport width. Keep muted
  red skip/restore, amber edit and sage expand outlines/glyphs at the top right,
  with accessible names and visible keyboard focus. This supersedes the filled
  traffic-light circles. Whole summaries/photos/subtitles expand; nested
  controls remain independent. Preserve the existing compact card height.
- Use one-line attraction headings and genuinely concise one-line subtitles.
  Full source names/details stay accessible. Ellipsis is a last width fallback;
  never shrink type or hide booking/closure constraints to force a fit.
- Every word must add information. Avoid repeated route/title/body facts,
  numbered singleton legs, generic planning labels and loose research prose.
  Put ordinary operational notes in their existing useful disclosure.
- Distinguish unknown data from confirmed absence. Preserve meaningful missing
  fields and source evidence; do not use empty expansions or invented content.

Apply shared fixes across Japan/China, both languages/themes and incomplete
records. Existing booking, meal and edit permissions remain. Browser geometry
must be checked separately; source/DOM evidence cannot certify visual fit.


Leslie, 7 December 2026: attraction card headings must stay on one line; use
“&” instead of the standalone English word “and”. Keep the existing compact
height and readable font size. If a heading still exceeds the available width,
use an ellipsis for this heading only, with the complete name accessible and
available in the expanded context. Preserve canonical/source names and both
languages. This explicit heading exception supersedes the general no-truncation
rule for attraction headings; it does not authorize clipping other fields,
shrinking typography or adding fixed-height space to cards.


Leslie, 7 December 2026: “make every word meaningful”. A single journey leg
has no numbered marker. Show its route once and concise mode/duration, such as
“Walk · ~20 min”; omit repeated “walking allowance”, “hotel reference” and
“Suggested start” labels. Keep the actual time pill. Preserve source evidence,
planning estimates and their qualifications privately; show concrete unresolved
restaurant or navigation details where they affect the traveller's decision.
Do not turn an estimate into an exact claim or discard distinct multi-leg routes.
Unknown hotel amenities must look different from confirmed unavailable amenities;
breakfast availability and inclusion in a booking are separate facts.

## No blanket planning disclaimers

Attraction guides omit internal verification and research-status prose, including
“Historical details sourced” and “other existing fields not fully audited”. Keep
those fields in the source for maintenance. Show concrete access, booking and
closure constraints in their practical fields, without generic audit commentary
(Leslie, 6 December 2026).

Do not show “Planning times · opening hours and travel unverified” or its Chinese
equivalent anywhere in the public app, or replace it with another generic
planning disclaimer. Repeating vague uncertainty across days and views adds no
useful action. Show only concrete, relevant uncertainty beside the affected
activity or inside its actual edit/validation flow, identifying what is missing
and what it affects. Preserve source evidence, estimate labels and real conflict
checks; removing boilerplate never makes estimates verified. This explicit
presentation rule supersedes generic public planning-caption requirements
(Leslie: “useless vague line ... ai slop—remove, learn!”, 5 December 2026).

## Daily walking summary

Every itinerary day in every trip, including arrival, departure and fallback
views, shows exactly one compact walking row in this order:
`~2 km · 3,000 steps · ~47 min` (Chinese: `~2 公里 · 3,000 步 · ~47 分钟`).
These are example values, never defaults. Use current Sheet-owned walking
allowances, retaining the shared conversion of 0.65 m per step and 2.5 km/h;
minutes mean moving time, excluding stops. Deduplicate split displays and parallel
alternatives, and exclude skipped stops. Keep the row visible when evidence is
absent or stale after a schedule change, with the shared Missing / 缺失 indicator
instead of invented numbers or zero. Explain partial coverage in the tooltip;
the visible row ends with the walking figures, without a redundant estimate label
(Leslie, 6 December 2026). Updating
an itinerary includes reviewing this day's estimates; never reuse stale totals
as if they describe the changed plan. For revised plans, a partial planning
estimate may sum explicit current-date stop allowances matched by stable source
ID, excluding skipped stops and duplicate displays and retaining parallel rules.
Keep the adjusted flag and tooltip coverage explanation even when all stop records match:
changed connectors are not reverified. Never use importer defaults, order-only
matches or stale daily aggregates for this subtotal. No valid stable allowances
means Missing. This deliberate daily summary is part of
the day layout, not an unsolicited helper caption (Leslie, 5 December 2026).

## Hotel nightly cost currency

Every hotel widget shows its per-person per-night comparison in SGD, including
hotels booked in JPY or other currencies. Keep the original booking total and
source currency unchanged. Use a prevailing dated rate when preparing the
conversion; an approximate comparison is sufficient, without daily live updates.
Follow [the hotel cost rule](hotel-widget-standard.md) for shared reference rates,
two-decimal SGD rounding, missing rates and finance separation. This applies to
both languages and every hotel widget (Leslie, 5 December 2026).

## Information appears once per widget

Day recommendations must add a useful choice, adjustment or exception. Do not
narrate luggage drops, meals, transfers or other actions already shown in the
plan. Keep a genuine constraint with its relevant card instead of repeating it
as generic advice. For example, omit “drop luggage, have lunch and allow travel
time” when those steps are already scheduled.

- No repeated information within a widget: show each fact once in its standard
  field, checking the headline, metadata, body, nested disclosures and footer.
  Check meaning in both English and Chinese, not just identical wording. Do not
  append generic activity prose that repeats rooms, dates, payment or check-in/out.
  Approved bilingual address pairs and necessary accessible labels are intentional
  equivalents. Preserve source data and distinct useful facts. Reusing the full
  standard hotel widget at another arrival or same-day return is allowed; never
  replace a planned hotel return with a link solely to avoid repeating the widget.


These permanent rules are required by [AGENTS.md](../AGENTS.md).
Component contracts and shared style tokens supply the implementation details.

- Trip overview maps show overnight bases by default. Keep local day trips, attraction dots and transfer terminals on daily maps; do not automatically add them back into a curated overview. Explicit Sheet-owned overview points may retain an important excursion, such as CN4 Kinmen. CN4’s overview uses Fuzhou, Quanzhou, Xiamen and Kinmen only: no Wutong, Shuitou or Gulangyu label. Transport remains visible through route styling and the legend; line tooltips appear on interaction instead of adding permanent labels. This controls overview density without removing itinerary content, source coordinates or daily maps.

- Trip-menu past-trip entries use the smaller micro text role and label weight. About uses the shared label-size font, family and weight across trips, languages and themes. Appearance lives inside About, with compact bilingual System / Dark / Light controls, accessible labels and a clear selected state. Default to System without a valid saved preference; retain existing dark/light choices. Persist explicit selections, and follow operating-system colour changes only while System is selected. Preserve existing clickable row sizes.

- Photo attribution belongs in the collapsed Image licenses disclosure at the bottom of About. Do not render repeated Photo source rows, separators or reserved source-link spacing beneath photo captions. Preserve all prepared image/gallery/highlight source links, creators, licences and modification notes there; keep useful captions and practical/research references intact.

- Profile inspection and account selection are separate. Leslie clarified: “only on the main top bar ... allow you to change user” and requires a second click into a profile to open its details. The top-bar control opens only Guest and the source account choices; name/tick rows select a user. Each chooser portrait closes the dropdown and opens the separate larger portrait/info dialog without selecting that person. All other prepared portrait actions (flights, seats, dinner voters, quiz results and trip menus) inspect the person directly without changing the active user, quiz progress, votes or permissions. No account chooser belongs inside the details dialog. Use exact prepared identities/portrait links, accessible sibling controls, native modal close/focus return, and the shared component. Never infer a score identity from a booking name or photo. Follow user-profile-standard.md. External plugin synchronization remains pending.
- Standardized templates are global contracts. Leslie's rule: "once we standardise things, and I ask for a change in the template, apply it to all." Update the shared component and every instance across current and future trips, airlines/providers, day/overview/Bookings views, both languages and themes, wherever that template is used. Do not apply an approved template change only to the example card or create a per-trip fork. Missing source data must use the same approved component's explicit missing/unavailable state rather than silently reverting to a different design or inventing data. Review all entry points and representative populated/missing states; extend meaningful regression coverage to enforce the shared behavior. If a genuine conflict prevents consistent application, explain it and ask Leslie to resolve it before implementing an exception. Preserve source content, privacy and release gates. External plugin synchronization remains pending until verified.
- Traveller portraits: Leslie requested "whenever u have oppotuity , liek these where u ahve pur names, put that profile picturue beside nam,e, in an aeshtic way". Pair structured traveller names with small existing source portraits through the shared identity component, including quiz rankings/results and explicitly linked flight rows/seat popups. Keep the name readable, spacing restrained and missing photos as blank circles. Use stable participant IDs; never infer identity from names or decorate arbitrary prose. Preserve booking names, columns and source records. Follow user-profile-standard.md; external plugin sync remains pending.
- Shared traveller profile: Leslie requested "once toggled, then no need to dinciate who are u for allthe quiz and choices." Follow [the user profile standard](user-profile-standard.md). Default to a dotted Guest control immediately left of the hamburger; use prepared Sheets participants and portraits. Remember one browser-local participant ID for quizzes and dinner votes across trips where that ID is present. Do not repeat identity selectors or transfer attempts/votes when switching. This is self-identification, never authentication. Keep appearance inside About, outside the hamburger menu. Preserve all existing progress, voting outboxes and privacy boundaries.
- Dinner preferences follow [dinner voting](dinner-voting.md): multiple independently reversible restaurant votes per prepared traveller and dinner, including choices across cuisines (Leslie: "dinner chocie, allwo multiple votes on differnt cucisone"); at most one vote per person per restaurant, using the existing Sheets choices. Keep votes separate from itinerary/booking decisions. Browser-local fallback must be labelled; optional shared sync uses a separate reviewed service writing only Dinner Votes in existing registered workbooks. Never expand the quiz or owner editor service. Do not claim shared activation before Google deployment, read-back and real-browser checks. Preserve all existing dinner content and strict source/privacy/preservation validation.

- World-map country names follow Leslie's request to "drop the country anmes unless the country is very big and enough space for the entire country name to fit in". Apply the same broad-interior principle as state/province names: full source names, generous padding wholly within the displayed country polygon, no holes/border crossings, no clipping/shrinking/forced abbreviation and no labels for unvisited countries. Keep all countries' context borders and all visit markers/areas unchanged. Enforce in the offline generator and shipped-asset regressions; see travel-atlas.md.
- Opening a country map must show every recorded domestic visit, including Alaska in the USA. Exclude unvisited remote islands from the initial frame; selecting a place can then focus its land group. Preserve source geography, dot preferences and all place controls; enforce with shared geometry regressions.
- Completed-travel maps follow the granularity supplied by Leslie: regional entries normally shade their supplied area; Anchorage, Alaska marks Anchorage only. Alaska and Penang now use the explicit point-display exceptions. Leslie’s latest exception: "jsut treat it as normal like johor bahru or ipoh" — display Penang as a normal point without shading or a state suffix. Alaska also uses one normal dot with no shaded area. Keep its existing name, coordinate, regional identity and sourced boundary as provenance; use the explicit source marker preference rather than inventing George Town. Other supplied regions retain their normal boundary treatment. George Town, Penang, Malaysia marks George Town only. Parent geography locates/groups a city without creating broader visits. Explicit region/island/country entries use sourced boundaries; locality/landmark entries use pins. Preserve both when separately supplied. Never infer whole-state/country coverage from a city, replace a region with an invented city or guess a missing boundary. Marking an area expresses the supplied level, not exhaustive coverage. Follow travel-atlas.md and enforce matching area provenance/geometry and city-only tests. External plugin synchronization stays pending until verified.
- Optional trip quizzes follow [the shared quiz standard](trip-quiz-standard.md). Keep questions, bilingual explanations and resolvable reading references in Sheets; preserve the original bank in overview.quiz and its named quiz <id> rows. Optional overview.quiz.themes prepares five or six sets of ten distinct questions through stable question IDs, avoiding data duplication/deletion. Launch opens a theme chooser using the shared header profile, explicit completion/checkmark/score and compact shared styling; omit the launch count caption. Store validated answers/progress/latest/best scores in first-party localStorage, separately by trip/player/theme, with memory fallback for blocked/full storage. No cookies, booking data, names in progress records or tracking; a selected profile is not authenticated identity. Default progress is browser-local. The explicitly authorised optional Sheets results service follows quiz-results-sync.md; do not claim shared sync until deployment, CORS/CSP and write/read-back verification pass. Choosing an answer immediately submits and advances; a compact bottom question bar revisits answered questions for edits before completion; reveal scores, correct answers and explanations only after all ten submissions. A compact leaderboard compares best completed scores by prepared player, overall and per theme; label local versus shared scope, exclude incomplete/stale records and preserve ties. Shared mode uses acknowledged server summaries and shows all prepared participants. Its write scope is the fixed Quiz Results tab in each existing trip workbook: bounded quiz progress/answer-index submissions, current-source server scoring, idempotent locked writes and durable retry. Never edit travel/booking/finance tabs, accept client-claimed scores or put results in public trip exports/GitHub. Keep questions grounded in prepared public reading and preserve source uncertainty and all original quiz records.
- All trips use [the approved Option B booking layout](booking-tab-standard.md): four compact collapsible categories with visible counts; one shared flight/stay card per explicit source identity; checklist conditions inside it. Prepare and verify record links in Sheets before rendering. Keep pending arrangements, missing passenger fields, review tasks and future sale windows distinct. Preserve disclosure/filter state across language/theme changes, source content, finance and privacy. Do not restore a parallel full checklist or infer bookings from names, dates alone, payment or missing PDFs.
- All attraction cards, with or without photos, show the prepared bilingual `guide.about` description below the shared title-and-duration row, using quiet compact supporting text. Keep the clock/duration on one line beside the title and the disclosure arrow at the trailing edge. Omit absent descriptions; allow natural wrapping rather than clipping or forced horizontal scrolling. Do not repeat the same sentence in the expanded body or invent descriptions in code. Preserve all guide/source content.
- Expanded attraction highlights use the shared verified-photo grids in attraction-guide-standard.md: two photos in one row or four photos in two columns at every width; three-image sets show two, with no extra-photo links or detached surplus captions; all photo captions and their supporting text use the shared 13px `--text-caption` token, including galleries and missing-image fallbacks, in both languages and themes. Preserve surplus records/assets/credits in source and meaningful highlight facts or closure warnings in structured reading content. Review every attraction and prepared guide through the strict all-card audit; insufficient source photos are unresolved gaps, not completed A/B cards. Bring distinct existing stop images into this captioned grid rather than a trailing strip. Keep Story & context and Visit details collapsed. Group exact asset aliases without losing caption/prose/source content; never fabricate photos, infer subject matches or drop unpictured highlights to fill a layout.
- Every major attraction needs at least one relevant photograph visible on its collapsed card. Follow [the attraction photo standard](attraction-photo-standard.md) across all days and trips, including optional attractions and shopping destinations; explicitly mark major food-market experiences for coverage. Keep files in site storage and keys, bilingual alt text and attribution in Sheets. Preserve existing illustrations/galleries, but do not count day banners, proposals or expanded-only highlights as the card photo. Enable the trip-wide photo policy; every registered trip must pass it before release. Never remove or reclassify an activity to avoid the check. Subject/rights review and mobile/desktop browser QA remain separate from mechanical coverage checks.
- Use one named typography hierarchy across the app, as specified in ../website/STYLE-GUIDE.md. Bind font sizes and weights to shared roles, not per-component literals or local overrides. Guide reading text must not shrink relative to other body text. Follow [the attraction guide reading flow](attraction-guide-standard.md): named Story, Highlights, Food & shops and Visit details sections replace redundant nested generic gates, with all source content preserved.
- Follow [design principles and enforcement](design-quality.md) and the shared style/component standards. Research-backed hierarchy, proximity, consistency, restraint and accessible interaction guide judgment; local token values are defaults, not an automatic beauty formula. Run the source design contracts and existing Node 24 suite. Use the read-only rendered audit in an approved browser for actual geometry/contrast and complete visual review; do not bypass a browser policy block or claim source/unit checks prove rendered quality. Never hide overflow, remove data or weaken preservation/privacy checks to make a layout pass.
- Leslie's standing rule: padding is required, but must be restrained. Buttons need balanced inner padding and breathing room around them; controls must not sit flush against their containing card. Avoid excessive padding, oversized controls and stacked spacing that creates large empty bands. Follow the shared compact-action spacing tokens and card insets in ../website/STYLE-GUIDE.md. Keep controls compact, align them with card content, and preserve deliberate exceptions for icon-only and passenger-row actions. Enforce shared-component spacing in regression checks; do not claim browser verification from code checks alone.
- Overview hotel metadata contains only the bed icon, shortened hotel name, current/total night count with a night label, and available destination temperature, all on one line. Omit payment, shortlist and confirmation/pending labels, including status suffixes embedded in display names. Keep hotel name, night count and temperature adjacent and left-aligned as one compact group, with spare space after the temperature. Neither the name nor its hotel group may flex-grow and push the following field away. Reserve count and temperature space; truncate only the hotel name. Keep booking/payment states in the expanded hotel card and preserve source records.
- Every flight passenger has the shared split Check in action (airline link before completion, prepared passenger ticket PDF after completion or inactive if absent; an adjacent tick toggles completion independently): dotted before completion, bold solid outline and tick when marked done, with reversible state. Keep seat, Eco/Biz cabin, E-ticket, then Check in on one aligned line; put the name above on narrow cards. Preserve full cabin values and accessible Missing labels. Mark storage scope honestly; this browser-local increment does not establish Sheets or cross-device sync.
- The approved [flight widget standard](flight-widget-standard.md) is mandatory for all current and future trips. Keep one shared passenger component; its Node 24 regression checks must enforce all present/missing seat, cabin and ticket combinations in both languages and both views.
- Avoid repeating a category icon in each nested card when it adds no information. Accommodation supplies one bed icon for its nested stays; independent cards and timeline hotel markers keep their icon. Prefer compact single-line groups where space permits, but never clip content, shrink text or create horizontal scrolling to force a fit.
- A journey leg may have no prepared map. Show the shared compact “Map · Missing” / “地图 · 缺失” indicator, including individual references and staged journeys; never create a placeholder link or invent a destination. Supplied maps must still satisfy the HTTPS and trip-provider contract. Preserve absent source values as absent.
- Controls with the same purpose must use the same wording, icon, typography, size and spacing across trips and views. Do not vary the visible label merely because the underlying provider differs. All hotel map actions use “Find stay” / “查找住宿”. Preserve accurate distinctions when actions differ, including required destination-search labels for unverified journey links. Implement shared controls through reusable components.
- Follow the shared [hotel widget standard](hotel-widget-standard.md) in day, Bookings and standalone views: keep name/nights, pending booking warnings and four amenity icons in the heading; put recorded payment labels beside the booking cost inside the body, separated by one middle dot. If cost is absent, retain only the recorded payment label inside the body without inventing a price. Keep both addresses and the compact map action. Omit the redundant Confirmed label, repeated stay dates, Call hotel action and cancellation disclosure. Put check-in and checkout times on one compact line; retain useful breakfast inclusion/hours without generic price/availability advice. Preserve every omitted field in its source.
- Exclude Singapore home/departure/return weather from every trip’s weather display and aggregate temperature range. Preserve destination-specific weather on arrival and departure days and keep the source data unchanged.
- Keep transport, arrival, check-in and exceptional connecting-journey information inside the relevant widget or a deliberately designed context card, never as floating paragraphs between timeline cards. Hotel endpoint headings use the shared activity-heading scale; do not demote a hotel to overview-metadata typography.
- Use sentence case for ordinary website text, including headings, buttons, labels and booking statuses. Never use ALL CAPS for emphasis or force uppercase with CSS. Preserve official brand capitalization and meaningful acronyms/codes (for example, JI Hotel, SGD, flight numbers and booking references). Format source booking states for display without changing their stored values.
- Continue each day's rail through dinner and the return journey to the overnight hotel. The full standard stay widget belongs at the endpoint with a bed icon inside its circle, even when the same hotel widget appeared at an earlier arrival that day. Keep hotel links, amenities and status intact; omit the endpoint when no overnight stay is recorded.
- Use the approved Uji day timeline as the shared layout standard on every day of every trip, including arrival, departure and fallback pages. Suggested starts and activity times use the same time pill. Every timeline circle contains one activity or transport icon; show the main transport for mixed journeys (for example, train for walking plus train). Keep the rail in a separate gutter and align notes and cards in one content column. Start, dinner and end journeys belong on the same rail as the day's activities; grouped dinners use the same activity-card layout. Do not invent times or add duplicate flight/booking widgets to fill the timeline.
- Leslie reaffirmed: "this shuld be the standard for day layout", including dinner time and the time back at the hotel. Preserve the approved Uji proportions and card hierarchy across trips. Dinner and hotel arrival use the same rail time-pill component as activities and departure. Read times from Sheets and distinguish suggested dinner from estimated hotel arrival; report missing values and never infer an arrival by adding uncertain leg durations or using hotel check-in hours. Use the final end journey's recorded suggestedArrival only at the overnight hotel endpoint, with one hotel disclosure and its bed marker. See the timing fields in ../website/README.md.
- On Day 1 and the final itinerary day, use one compact row with Start quiz first, then two reading buttons. Reuse the reading-button style and omit a separate quiz widget on those days. Retain any additional prepared articles inside the second reading panel; do not delete source content. Without a prepared quiz, retain the normal reading row. On middle days, give at least three distinct, initially closed topic-name buttons, using the shared component. Choose relevant city, region, food, culture, geography or transport background from the actual day; do not repeat an attraction card or reuse a topic on another day. Keep existing first-visit city/region profiles and add `topicGuides` in Sheets. Enable `overview.dailyTopics: "required"` for prepared trips so future days must meet the same minimum. Require unique IDs/names, bilingual referenced profiles and meaningful depth; retain optional/pending uncertainty without adding itinerary visits. Keep all controls in a stable row before the full-width content panels: opening one must not move another control below its content. Keep three compact topic buttons on one row, without the redundant About / 认识 prefix. Horizontal scrolling is prohibited. Prepare concise bilingual shortName fallbacks in Sheets (English at most 16 characters, Chinese at most 4), retaining full source names and article content. Use the fullest source name that fits the available button and row space; do not shorten unnecessarily. Re-evaluate on resize and language changes, falling back to the approved shortName only when needed. Choose topic-relevant shared line icons through each guide’s Sheets icon key, preserving the approved button geometry, usable padding and focus outlines; never clip or ellipsize labels to disguise overflow. Source tests enforce structure, count, uniqueness, strict fields and preservation; browser review verifies geometry. Store content in Sheets, never renderer code.
- Leslie's standing rule: "no ai slop". Each note must add useful information: an action, exception, connection, constraint, or unresolved issue. Do not repeat booking details already visible in the relevant card (passengers, references, cabin, route, terminals, dates, times or status), generic travel advice, boilerplate disclaimers, or statements about not inventing information. Keep structured booking records intact; shorten presentation notes instead. Keep essential uncertainty and destination-search labels accurate and concise. Do not append the generic "Map opens a destination search…not a verified turn-by-turn route" paragraph; use the accurate action label and retain only useful specific entrance/pickup guidance. Apply the same meaning in English and Chinese, and preserve useful details that appear nowhere else.
- Agent recommendations should sound like a helpful response to the whole day's plan: a few natural, specific bullets. Do not force “If you’re ahead / If you’re behind / Looking ahead” categories or fill a fixed quota. Include only useful adjustments, tradeoffs or preparation; omit empty or repeated advice.
- Use Emilie Travel branding and preserve English/Chinese toggle.
- Language changes must preserve the selected day/view/theme and the same itinerary items, optional branches, bookings, icons, times, images and actions. Resolve day/overview headings through the shared bilingual title component; detailed headings cannot use a city-only fallback in the other language. Store visible guide caveats and practical prose as English/Chinese pairs, preserving the same uncertainty and unique details. Match bookings by canonical source identity, never translated labels or date alone. Run the bilingual source-render audit in the Node suite and release checker; it does not certify translation meaning or browser layout. Keep equivalent content in both languages without forcing equal line counts or identical wording. External plugin synchronization remains pending until verified.
- Keep mobile layouts compact: shorten display-only hotel names while retaining outlet identifiers and full underlying booking details. Avoid orphan icons and unnecessary line wraps; ensure no clipping.
- Use reusable components, not one-off styling. Watercolor artwork should match the actual trip and season, blend into the heading and feather into the page. Keep headings, dates, weather and buttons live, never baked into artwork. Each dated day needs its own subject-appropriate banner; check adjacent dates for duplicate image paths or identical asset bytes. Do not reuse another day’s watercolor merely because both days share a city. Preserve existing artwork when assigning a new daily image.
- Hourly weather must be visibly tappable and open the existing weather panel. Use forecast condition icons when a live forecast is available within 15 days of the itinerary date; otherwise show thermometer and historical temperatures. Preserve approved sizing per component; verify before global changes.
- Use the approved flight booking widget as the standard for every flight in both day and Bookings views: a rounded, collapsible card with a bold flight-number/route header, a quieter date/time line and a small chevron. Separate booking groups with a light divider and show each reference once. Use the passenger row order: name, seat icon and spaced seat (for example, 12 A), then a distinct cabin/seat-class icon and compact class label (Biz or Eco; retain the full accessible class), with a small E-ticket button followed by Check in. Class belongs on each passenger row, not beside the booking reference; omit fare codes and the word Class. Never infer a missing seat or class. Keep baggage allowance and confirmation status hidden, and preserve all source metadata. For every passenger, retain the seat icon, cabin icon and E-ticket-before-Check-in position even when data is absent. Show a compact dotted capsule labelled Missing / 缺失 beside a missing seat or cabin icon. Render an absent ticket as a disabled E-ticket button with a dotted outline and an accessible missing-ticket label, without a URL. Valid values and ticket links keep the normal style. Do not repeat a flight-wide missing-seat notice or invent missing data. Never invent a seat, booking reference or ticket. Preserve accommodation and insurance documents too. Keep refresh control and bilingual UI functional.
- Preview representative mobile and desktop widths. Apply already requested or approved shared-template changes globally without repeated permission. Seek a design decision only for a genuinely new, unresolved visual direction; follow [low-friction changes](low-friction-operations.md).

- Leslie's instruction: "this chian day need all the timing elevemtns ... edit for all days ... enforce ... review a template". Follow [the complete day timeline standard](day-timeline-standard.md). For a fully prepared trip, enable its Sheets `overview.timelineTiming: "planned"` policy and keep it enabled for future days/cards. Record activity start/duration, every journey start, lunch, dinner and final overnight hotel arrival. Keep booked flight times fixed, uncertain services/locations pending and optional branches optional. Preserve every original record; do not invent confirmed reservations. The local `/day-standard/` review must use the shared application, not a separate mockup. Tests enforce timing completeness, chronology, strict fields, export and preservation; browser QA remains a separate gate.

Every recorded flight seat uses the same compact clickable seat control in both day and Bookings views, regardless of airline or layout availability. A verified layout opens the diagram; otherwise the same popup lists recorded assignments with a bilingual diagram-unavailable notice. Never infer a layout or turn known seats into plain text because layout metadata is missing. Leslie's explicit Scoot Singapore–Penang default is ABC / aisle / DEF across trips, dates and both directions, including pre-trip connections; explicit source layouts take precedence and existing cabin/assignment guards remain. This route-specific user rule is the only exception here to requiring prepared layout metadata. Missing seats retain the dotted Missing indicator. Follow flight-widget-standard.md. External plugin sync remains pending.

- Trip Overview includes one shared, north-up geographic route map with readable single-line place-name labels without night counts and a small zoomed-out regional locator at the lower left. Use existing licensed OpenStreetMap tiles as Leslie selected; retain visible attribution. Prepared `overview.routeMap` takes precedence. Otherwise derive city centres, overnight counts and mapped stops only from the current Sheet-backed weather locations, lodging dates and daily map references; city-centre markers never claim exact hotel addresses. Keep unverified connectors schematic, exclude stale original maps after schedule changes, label incomplete coverage and show an honest empty state for unplanned trips. Preserve all source records and handle labels, inset sizing and teardown through the shared renderer in both languages and themes. This replaces the earlier 156–228px map-only presentation for the requested whole-trip geographic overview: give labels and the locator enough room (210–292.5px, 240px on narrow phones, reduced 25% at Leslie’s request), with a section title and a compact map legend/context. Keep duplicate stop-button lists and outer card borders absent.

- Leslie's instruction: “ban this sort of ranodm lines from happenign again”,
  reaffirmed as “no random stray line of text” on 5 December 2026.
  No stray text floating above, below or between widgets: this includes loose
  helper/status sentences, disclaimers and implementation/storage captions.
  Useful information must belong inside its relevant widget, control or
  deliberately designed disclosure, with shared typography and
  spacing. Use control tooltips/accessibility text for secondary mechanics such
  as device-only check-in marks. Keep actionable errors attached to the affected
  control and retain genuinely useful, unique itinerary exceptions. This is not
  permission to hide failures or remove source data. Apply the shared rule across
  trips, languages and views; cover known offenders with component regressions.
  Retain explicitly approved summaries (such as the daily walking row), section
  headings and required map attribution in their designed positions.

The Overview route map keeps its title, compact legend and map attribution, without
explanatory captions about north-up orientation, straight connectors, city-centre
markers or a list of unmapped days. Retain internal coverage diagnostics and
actionable map-loading errors. This explicit presentation choice supersedes the
earlier requirement to display incomplete-coverage prose under the map.
Daily maps likewise show located stops only: never add a missing-location count
or a disclosure listing unlocated meals, rest periods or attractions. Keep
coverage diagnostics internal; do not invent coordinates. A completely empty
map may retain its compact empty state. This explicit map exception supersedes
the generic missing-field indicator rule for unlocated-stop lists.

Cabin icons use distinct shapes: a basic angular upright seat for Economy,
wider Premium Economy, a plush rounded lounge chair with broad arms for Business,
extended First and enclosed Suites. Choose from the recorded
cabin only, including equivalent Chinese labels and stripped fare codes. Missing
or unknown cabins retain the neutral cabin icon and existing Missing indicator.
Keep the shared 14px size, current color, compact labels and passenger-row columns
identical across all trips and day/Bookings views; do not distinguish tiers only
by color or infer the aircraft layout from these symbolic cabin icons.

- Itinerary pencil and skip/restore controls belong inside the widget’s top-right
  border with restrained padding. Anchor them to the card, never its timeline
  wrapper/time label. Keep controls visible when collapsed, outside the summary
  as sibling buttons, and reserve heading space so text and chevrons cannot
  overlap them. Follow the dimensions in [the scheduling contract](schedule-editor.md).

- Every day retains a map of its active ground itinerary, including days with
  one prepared location. Do not replace it with a destination link or hide it
  because coverage is incomplete. Plot attractions and prepared hotel, station,
  port and airport endpoints in current itinerary order; internal transfer days
  cover both cities. Arrival day starts at the destination arrival airport;
  departure day ends at the destination departure airport. Exclude flight legs,
  overseas origins/destinations and separate pre/post-trip connecting flights.
  Keep skipped options off the active map and follow retained stop IDs when
  moved or restored. Use Sheet-owned coordinates and explicit source bindings;
  missing coordinates stay visibly missing, never guessed. Keep individual
  journey links and honest navigation/walking evidence; a straight connection
  does not claim a verified road route. A blank trip retains the map's empty
  state until real locations are prepared. This supersedes the old two-location
  minimum and singleton-link rule (Leslie, 5 December 2026).

Itinerary editing uses only the compact pencil and × icons inside the widget’s
top-right border. Do not add a separate Adjust schedule button in day or About
views. Meals/rest retain pencil-only timing; fixed commitments remain protected.
Skipped attractions use a pencil to open Add to day, with translated accessible
labels and tooltips; no visible editing text row.


## Traveller-facing content checks

Treat each expanded widget and complete day as a reading journey. The shared
renderer regression suite must cover these rules in both languages:

- A story section contains actual context; a place name alone never creates one.
- Show a title or equivalent subtitle once. Remove duplicate translated names
  before splitting route arrows; preserve distinct addresses, branches and maps.
- Journey headers use the actual prepared leg locations, including identifying
  station/terminal names. A preceding meal title is activity context, never a
  replacement for a station or restaurant origin. Keep meal widgets chronological
  and preserve selected restaurant endpoints and their exact map anchors.
- In combined route headers, a uniquely identified prepared stay may use its
  hotel brand (for example JI Hotel / 全季酒店); explicit legacy JI Hotel / 全季
  journey names use the same short brand even without a stay alias. This formats
  the label only and never binds a stay or changes navigation. Preserve every
  conditional/alternative endpoint (for example hotel or a lantern-stroll
  entrance) in the header; brand shortening must not hide a route choice. Retain the full
  branch in expanded location details. Transfers between two different hotels of
  the same brand keep both branches to distinguish their endpoints. Standalone hotel cards retain their identifying branch.
  “Hotel bags” describes an action, not a location: staged routes use the actual
  prepared hotel at both ends. A sublocation may use its existing source district
  alias when uniquely matched; keep the specific lane/entrance in details.
  Never infer a district, hotel binding or map origin from the preceding activity.
  Show every actual multi-leg transfer as its own route card, even when an old
  aggregate title omits a pier or station; only the recorded group departure
  receives a time pill. Show mode/duration concisely inside the disclosure;
  DiDi uses a car icon, and rail service IDs in prepared mode fields use a train
  icon. Never infer rail travel from a booking ID or activity title. Preserve
  raw endpoints, map links, timing and source records unchanged.
- Present explicit timed visit stages as separate readable steps. Preserve all
  qualifications and avoid inventing dates, travel times or historical facts.
- Deferred/replaced records belong to collapsed itinerary history, never pending
  decisions. Group identical named deferred records on the same date, retaining
  every distinct note and source in the underlying data.
- Internal media identifiers are not visitor prose. Preserve source assets and
  credits; distinguish different source links rather than repeating a domain label.
- Hotel luggage drops reuse the existing hotel widget when the accommodation
  record and that day's lodging identify it. Unknown hotels remain unbound.

Run `node website/tests/test-renderer.cjs` and the affected component/DOM checks.
These catch known rendering defects, not factual quality: read the whole rendered
day for clarity and review researched copy against its sources. Browser geometry
and visual acceptance remain separate and must respect access restrictions.
