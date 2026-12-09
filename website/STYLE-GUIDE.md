# Emilie Travel style guide

Read [design principles and enforcement](../docs/design-quality.md) for the
research, practical rules, CI contracts and browser audit. Judge hierarchy,
alignment and proportion together; token values are reviewed local defaults,
not a formula for beauty. Padding is necessary but must stay restrained.
Automated checks do not replace rendered visual review.

## Template changes

Follow the global template contract in [AGENTS.md](../AGENTS.md#website-design).
An approved change to a standardized template applies everywhere that template
is used, across trips, providers, views, languages and themes. Update the shared
component instead of only the example card. Missing data uses its approved
missing/unavailable state within the same design. Check all entry points and
representative populated/missing cases, and add meaningful regression coverage.
Bring genuine conflicts to Leslie before making exceptions; never invent data
or bypass privacy, preservation or release checks to force consistency.

Follow [the disclosure rule](../docs/website-design-rules.md#expand-only-to-reveal-additional-information):
expand only when a card reveals useful additional information or actions. Empty
or summary-only cards use the same static layout without an arrow or click target.

## Typography

Follow [the compact screen-space rule](../docs/website-design-rules.md#fit-more-useful-content-on-screen):
reduce unnecessary height and scrolling through layout, spacing and inline
metadata while preserving readable type, full content and usable controls. Reserve
edit/skip space beside the headline only; subtitles use the width beneath those
controls, with the chevron at the far right of that lower row. Prefer one subtitle
line when it fits naturally; retain wrapping on narrow screens.

Attraction cards follow the [approved compact attraction contract](../docs/attraction-guide-standard.md):
one-line heading (“and” → “&”), concise one-line subtitle, natural height and
the selected “Tinted outline” actions at the top right (Leslie, 8 December2026).
Use 24px rounded-square controls at all widths, a 6px radius, transparent
backgrounds, 12px symbols and 4px gaps. These replace the filled traffic-light
circles. Reserve 88/60/32px beside the heading for three/two/one controls, without
adding card height. Source-gated skip/edit stay outside
the native summary; sage expansion and card tapping operate the same disclosure.
Duration follows the description. This specific layout supersedes the older
subtitle-chevron rule above for attractions only. Keep full names accessible and
preserve all detailed/source copy. Never equalize cards by making them taller.

| Attraction control | Light border / symbol | Dark border / symbol |
| --- | --- | --- |
| Skip / restore | `#d7b6af` / `#936b63` | `#84675f` / `#d1ada3` |
| Edit time | `#d5c49c` / `#8a784b` | `#81744e` / `#c7ba8c` |
| Expand / collapse | `#b4c7af` / `#647f5e` | `#627a58` / `#b0c5a4` |

Text-only editable timeline cards keep their pencil/skip and disclosure alongside
the title and duration, with reserved control space and natural title wrapping.
Do not add an empty lower row or extra minimum height to stack the controls.

Apply the [mobile interaction acceptance checks](../docs/website-design-rules.md#mobile-interaction-acceptance-checks)
without another user reminder: compact ordinary forms, primary actions reachable
with the keyboard, secondary details disclosed, and one selection action for a
person's photo/name/checkbox. These checks apply across shared components, trips,
languages and themes; they are not limited to Expenses.

Use sentence case for ordinary website text, including headings, buttons, labels and booking statuses. Never use ALL CAPS for emphasis or force uppercase with CSS. Preserve official brand capitalization and meaningful acronyms/codes (for example, JI Hotel, SGD, flight numbers and booking references). Format source booking states for display without changing their stored values.

Use the shared system sans-serif stack for every view, including map labels, form controls, and charts. Chinese text uses sans-serif system fallbacks. Define font families once in the `--font-family` token in `src/index.html`. Components inherit the stack. The static travel-atlas artwork uses the same sans-serif family as its country popups and surrounding app controls. Avoid component-specific font families and use explicit size, weight, and line-height properties to preserve that inheritance.

| Role | Shared token | Size at the default browser setting | Use |
| --- | --- | --- | --- |
| Page title | `--text-title` | 24–38.4px, responsive | Day, overview and view titles |
| Section heading | `--text-section` | 18px | Major groups such as Finance and dialog headings |
| Card heading | `--text-stop` | 17px | Attraction, flight and stay names |
| Body / disclosure heading | `--text-main` | 16px | Reading text; section controls distinguished by weight |
| Supporting text | `--text-support` | 14px | Descriptions, duration estimates, passenger rows, verification and subordinate guide labels |
| Label / compact action | `--text-label` | 13px | Dates, counts, map actions |
| Micro label | `--text-micro` | 12px | Credits, small badges and chart labels, never long reading text |

Use `--weight-heading` (650), `--weight-medium` (600), `--weight-label` (500)
and `--weight-normal` (400). Reading text uses `--leading-body` (1.5), card
headings `--leading-heading` (1.28), labels `--leading-label` (1.35), and page
titles `--leading-title` (1.12). Price/time numerals may use tabular figures;
they do not get a different font family. Keep guide paragraphs, bullets and
highlight descriptions at the body role instead of shrinking them per card.
Guide subsection labels use the support role with medium weight; item names
use the body role with heading weight.

All photo captions use `--text-caption` (13px), with medium-weight titles
and normal-weight supporting copy. Full guide prose and text-only highlight
headings keep their body roles. Use two photos in one row or four in a 2 × 2 grid at every width.
With three photos, show two; with four or more, show four. Do not turn surplus
photos into links or detached captions. Keep their records and credits in source;
retain useful highlight facts/warnings. A lone verified photo is an honest
fallback, never a reason to duplicate an image.

The masthead language toggle keeps the shared heading weight (`--weight-heading`)
in both languages and themes; generic form-control font resets must not demote it.

All application font sizes and weights must bind to these named roles or
inherit. No one-off component sizes, arbitrary weights or local token overrides.
The only zero-size exception replaces the open menu glyph with its close glyph;
it is not readable content. Named icon sizes are separate from prose. Statistics,
seat-grid numbers and weather have documented data-display roles, defined once
at the root; do not use them for paragraphs or ordinary headings. The static
atlas image's baked-in lettering remains artwork.

Use [the attraction guide standard](../docs/attraction-guide-standard.md) for
expanded reading flow. Review the actual shared components using
`node website/scripts/preview-design-standard.cjs /private/preview/design-standard/index.html`.
The fixture is synthetic; it does not read trip data or establish browser QA.

Display English itinerary times as `02:25pm` and Chinese itinerary times in 24-hour format. Keep machine-readable schedule times in 24-hour format.

## Layout and media

- Pair structured traveller names with the shared compact portrait-and-name component wherever a source participant ID is available. Use a 20px circular portrait, a 6px gap, inherited typography and natural name wrapping; no new line solely for the portrait. Portraits are decorative beside the readable name. Missing images retain blank rings. Preserve booking-source names and never match identities by fuzzy or translated name guesses.
- Use [the shared user profile](../docs/user-profile-standard.md) immediately left of the hamburger. Guest has a small dotted circle with a muted head-and-shoulders silhouette and label; selected travellers use the existing source portrait or blank fallback. Keep restrained padding and 44px targets, shared typography, bilingual accessible names and visible focus. The dropdown contains only the prepared travellers and Guest. Name/tick rows select the active account; separate portrait buttons close the chooser and open a larger read-only profile dialog. Portraits in flights, seats, dinner votes and quiz results open that same dialog without changing identity. Keep navigation links and portrait actions as sibling controls, never nested buttons/links. Do not repeat identity pickers inside quizzes or dinner cards. Appearance is a compact, accessible System / Dark / Light selector inside About, with bilingual labels and a clear selected state. Remove its hamburger row. Default to System without a valid saved choice, retain saved dark/light choices, and follow operating-system changes only while System is selected.

- Language is a presentation choice: keep the same cards, optional content,
  icons, clock values, artwork and actions, and retain the selected day, view
  and theme. Day and overview headings use the shared bilingual title resolver.
  Detailed headings need equivalent detail in both languages; a city name is
  insufficient as the translation of a day's activities. Practical prose retains
  the same caveats in bilingual source fields. Internal guide verification and
  research-status prose remains source-only. Booking deduplication uses source identities rather than
  translated headings. `audit-bilingual.cjs` compares rendered structures and
  toggle round trips in both themes; semantic translation and narrow-screen
  wrapping still require review. Do not force equal text lengths across languages.

- Padding must be present but restrained: use only enough to separate content
  from its border and neighboring elements. Do not stack wrapper padding,
  margins and button padding into large empty bands or inflate compact controls.
  Compact icon-and-label buttons use the shared
  action tokens for 6px vertical padding, 10px horizontal padding, a 6px icon/text
  gap and at least 32px height. In a card, inset the action row by the same 12px
  as the content, with at least 8px above and below. Neither the button border
  nor its focus outline should collide with the card border or divider. Keep
  buttons content-width; do not use oversized controls to compensate for missing
  spacing. Preserve separately approved compact map, icon-only and dense passenger-row
  controls. Apply spacing in shared components so both languages and every trip
  receive the same treatment; check the narrow layout before release.

- All current and future trips follow the [enforced flight widget standard](../docs/flight-widget-standard.md); supply new trip data through the existing shared component instead of creating a separate passenger layout.
  Every recorded seat is a compact bordered button opening the same cabin-scoped
  flight popup. A verified layout shows its diagram; an unknown layout retains
  the button and shows recorded assignments with the diagram-unavailable notice.
  Missing seats keep noninteractive dotted indicators. Omit the separate Our
  seats action and extra action row; use shared typography, padding and focus rules.

- Trip-menu participant portraits follow each trip's date/code as a compact, source-ordered stack of 24px circles, overlapping by 6px with a 2px rim matching the row background. Keep the trip navigation link and profile portrait actions as sibling controls. Clickable stacks retain the same 6px overlap with no added gap; raise a hovered or keyboard-focused portrait above its neighbours. Missing photos render empty outlined circles, without invented faces or initials. Use accessible bilingual names and a compact extra-person count after four portraits. Indicate the current trip with its green row highlight and accessible aria-current attribute; do not add a checkmark or reserve a trailing checkmark column. Keep the popup compact (280px maximum, capped to the viewport) and preserve 44px trip-row targets. Trip code/date metadata uses the smaller `--text-micro` role (12px) with normal weight so the trip name and portraits remain primary. Keep the entire row usable on a narrow screen; truncate only a long trip name. When the menu content width is 280px or less, compact the date from `Dec '26` to `Dec26`; retain the fuller date at wider widths and an accessible month/year label in both cases. Apply the same date format to archived trips. Membership, order and image keys come from Sheets, never booking-name inference or hardcoded trip branches. Images stay in GitHub; preserve the original app picture when preparing portrait crops.

- For every passenger, retain the seat icon, cabin icon and E-ticket-before-Check-in position even when data is absent. Show a compact dotted capsule labelled Missing / 缺失 beside a missing seat or cabin icon. Render an absent ticket as a disabled E-ticket button with a dotted outline and an accessible missing-ticket label, without a URL. Valid values and ticket links keep the normal style. Do not repeat a flight-wide missing-seat notice or invent missing data.

- Controls with the same purpose must use the same wording, icon, typography, size and spacing across trips and views. Do not vary the visible label merely because the underlying provider differs. All hotel map actions use “Find stay” / “查找住宿”. Preserve accurate distinctions when actions differ, including required destination-search labels for unverified journey links. Implement shared controls through reusable components.
- Exclude Singapore home/departure/return weather from every trip’s weather display and aggregate temperature range. Preserve destination-specific weather on arrival and departure days and keep the source data unchanged.
- Keep routine transport, arrival and check-in instructions inside their relevant expandable card, not as floating paragraphs between timeline cards. Standalone notes are reserved for exceptional context beyond the displayed trip, such as a connecting journey on another date. Hotel endpoint headings use the shared activity-heading scale; do not demote a hotel to overview-metadata typography.

- Use the approved Tokyu Stay hotel disclosure for every stay: compact rounded card, hotel name and night count, pending booking warnings and amenity icons in the summary, with addresses and small actions inside. When a category heading supplies an icon, do not repeat that same icon on each nested card without a new purpose; retain icons on independent cards and timeline markers. Prefer compact single-line heading groups when space permits, with natural wrapping rather than clipping or smaller text. Keep payment labels out of headings; append the recorded payment state to the cost line with one middle dot. Without a cost, retain only the real payment label inside the body. Show one booking cost line inside the collapsed body above the addresses, formatted like `SGD$2,000.00 ($250.00/pp/night)` or `JPY¥120,000 (¥7,500/pp/night)`. Read the prepared Sheets object, calculate per person per night dynamically and round only the final display using currency-specific minor units. Normal Chat prepares this booking cost from confirmations or user reservation evidence; it is independent of actual expenditure from the finance query. Omit the entire line when the object is absent. Follow [the hotel widget standard](../docs/hotel-widget-standard.md): omit the Confirmed label, repeated dates and Call hotel button; keep payment/pending states, four amenity icons, cost and both copyable addresses. Show check-in and checkout times together on one compact line without dates, followed by useful breakfast inclusion/hours. Hide the cancellation disclosure and generic breakfast price/availability advice in the widget; preserve source records. Do not show payment methods, card/gift-card details or rewards.
- The timeline continues through the final return to its hotel endpoint. Use the full standard stay disclosure there with a bed icon in the rail circle; preserve hotel links, amenities and status. Reuse that same widget for each planned arrival or same-day return, even if it appeared earlier. Avoid repeating facts inside each widget, rather than replacing later hotel visits with links. Do not add an overnight endpoint when the source has no stay.
- Include sourced dinner and hotel-arrival times in the same time-pill style as activities. Label planning values “Suggested dinner” / “建议晚餐时间” and “Estimated hotel arrival” / “预计抵达酒店”. Preserve the approved Uji layout, continuous rail and icon circles. Never substitute a hotel's check-in time for the day's return time or estimate arrival from uncertain travel durations. Missing source times stay missing and must be reported for planning.
- Apply the approved Uji timeline to every day in every trip, including arrival, departure and fallback pages: shared time pills for suggested starts and activities; one icon in each rail circle for attractions, food, shopping, hotels or transport. Mixed journeys show their main transport, with flight/train/ferry/bus/car taking priority over walking. Keep the rail separate from the aligned note/card column. Start/dinner/end journeys share the activity rail, and grouped dinners use the same activity-card component. Missing times stay missing; retain the single-widget booking rules below.
- Every prepared day has at least three source reading articles, presented through three compact topic-name buttons, closed by default; first and final days with a quiz use the boundary row described below. Keep any additional articles inside the final reading panel instead of adding a fourth button. Choose distinct city, region, food, culture, geography or actual transport topics relevant to that day. Preserve existing first-visit profiles; do not repeat a topic on later days or duplicate attraction details. Expanded profiles provide bilingual encyclopedia-style context, facts and references. Label optional/pending visits accurately.
- Keep the topic-icon buttons together in `.place-guide-actions`, before all content panels. The selected panel opens at full content width below the controls; opening or switching topics must not push another button below the text. Use concise bilingual shortName values from Sheets without the About / 认识 prefix. Prefer the fullest recognizable source wording that fits: do not shorten merely because a compact label exists. The renderer starts from shortName, tries full name where measured button and row widths permit, and rechecks on resize and language changes. Compact labels usually use one or two words; omit filler or repeated context only when needed, without unfamiliar synonyms or abbreviations. Preserve user-selected compact labels in Sheets as the narrow-layout fallback. The three daily controls occupy one row of three content-sized columns, with topic-relevant line icons and restrained padding. No horizontal scrolling, clipped labels, ellipses or hidden topics. Keep English shortName values within 16 characters and Chinese values within 4; full names and optional-visit caveats remain in accessible labels and expanded panel headings. Use native buttons, connected `aria-controls`/`aria-expanded` and labelled hidden panels; keep focus on the activated control. Use the existing restrained padding, sentence case and light/dark tokens. Store city/region profiles and additional `topicGuides` in Sheets; `overview.dailyTopics: "required"` enforces coverage for current and future dates. Mechanical checks do not certify browser geometry or editorial relevance.
- Follow the "no ai slop" rule in [AGENTS.md](../AGENTS.md#website-design). Itinerary notes supplement booking cards rather than repeating their fields; keep useful exceptions and connections concise in both languages.
- Render Agent Recommendation as a short list of natural advice, following AGENTS.md; omit the fixed ahead/behind/looking-ahead headings. Existing structured Sheet fields may remain for compatibility. Do not invent filler to populate them.
- Show one flight widget for a flight on a given day. When a timeline flight matches that day's booking widget, retain its unique notes and transport context without repeating its heading or timing in another card. Keep the timeline card when there is no matching booking widget.
- The approved flight widget is the standard in both day and Bookings views: rounded collapsible card, bold flight number and route, secondary date/time line, small chevron and a light divider above each booking group. Show each reference once, then compact passenger rows with a seat icon and number and a small E-ticket button followed by Check in. Keep seat, cabin and both actions on one aligned line; move the name/portrait above it on narrow cards. Do not repeat flight metadata in passenger rows or surrounding notes; preserve missing-value notices and source records.
- Use this compact passenger row: name, seat icon, spaced seat number/letter (for example, 12 A), then a distinct cabin icon and short Biz/Eco label, followed by E-ticket then Check in. Retain the full cabin in the accessible label and source. Put class on every relevant passenger row, never beside the booking reference. Omit fare codes and the word Class, and never infer missing seats or classes. Keep baggage allowance and confirmation status hidden and preserve all metadata in the source records. Show names, recorded seat icons/numbers, booking references and E-ticket buttons; use the per-passenger dotted Missing / 缺失 indicators defined below. Never infer missing passenger details.
- When a journey already explains a transfer, retain useful transfer notes without adding another card for the same trip. For hotel arrivals, show the journey and then check-in; avoid a separate luggage-drop journey that duplicates arrival at the hotel.
- When a check-in stop matches the booked hotel and date, show its accommodation card once at that stop, with only incremental notes alongside it. Keep source booking records complete. Every day keeps one compact distance · steps · moving-minutes row; follow [the daily walking summary rule](../docs/website-design-rules.md#daily-walking-summary), including explicit missing/stale and partial states. Do not repeat estimate-only walking accordions at every stop. Retain practical access, terrain, stairs and rest information.
- Overview hotel metadata contains only the bed icon, shortened hotel name, current/total night count with a night label, and available destination temperature, all on one line. Omit payment, shortlist and confirmation/pending labels, including status suffixes embedded in display names. Keep hotel name, night count and temperature adjacent and left-aligned as one compact group; put any spare space after the temperature. Neither the name nor its containing hotel group may flex-grow and push the following field away. Reserve count and temperature space; truncate only the hotel name. Keep booking/payment states in the expanded hotel card and preserve source records. Scope block-layout rules to outer overview columns; never force every nested span into a block.
- Keep icons close to their labels. Show filled hotel amenity icons for available facilities and faded outlines for unavailable or unconfirmed facilities. Keep those amenity icons on the day cards.
- Keep map buttons compact, with a single pin icon, a light border, and width that fits the label. Omit provider names from button labels; use short actions such as Directions, Route, or Find stay. Preserve destination-search wording when a link searches for a place rather than providing a verified route.
- Keep photo attribution in the collapsed Image licenses disclosure at the bottom of About. Omit repeated Photo source rows and their margin/action-height space below photo captions. Collect image, gallery and highlight source links there; retain creators, licenses and modification notes. Useful captions and practical/research references stay with their content.
- Preview layout and typography changes on both trips at phone width, in English and Chinese. Run `node scripts/check-trips.cjs` before packaging.

## Trip illustrations

- Depict a recognizable place, landmark, activity or experience on the relevant itinerary. Check the subject against a reliable visual reference before using it. Record the subject and reference in the trip sheet.
- Match the destination's season to the travel dates. Check local vegetation, foliage, blossoms and snow before adding them. Use season-neutral scenery when timing is uncertain.
- Let overview artwork share the background with the heading and metadata. Feather all four edges into the page background, keep the banner compact, and preserve text legibility at phone widths and in both themes.

## Complete day timeline

Use [the day timeline standard](../docs/day-timeline-standard.md) for all timed
itineraries: the approved Uji rail, common time pills, activity clock/duration,
meal cards and final hotel arrival. A planned time is labelled as planned;
optional visits stay optional. Meals embedded in transport planning use the same
activity component, not floating advice or a second booking widget. Review all
days with the local day gallery and preserve interactive language/theme,
disclosures, date navigation and Hourly controls.

- Date arrows move a page of dates without changing the open itinerary. Fill the final page with the last five dates (or all dates for a shorter trip), overlapping the preceding page as needed; the final date occupies the slot immediately before the next arrow. Selecting an overlapping date keeps that page visible. Preserve bilingual labels, keyboard focus and disabled boundary arrows.

- Topic icons come from the guide’s optional `icon` key in Sheets and the shared line-icon set. Use the shared fork-and-spoon food icon for food knowledge; tea/café topics retain their cup icon. Use symbols relevant to the subject (for example globe for geography (cities, regions, islands, rivers, bays and straits), flight for airports, cup for tea/cafés, music for organs and pottery for ceramics). Keep the approved 12px icon box, stroke, colour, button geometry and responsive labels; use no emoji, provider logos or per-trip renderer branches. Legacy records without an icon retain the book fallback. Icons are decorative; source names and accessible labels carry the meaning in both languages.

Every major attraction card, including optional attractions, uses the shared Uji photo treatment. Follow [the attraction photo standard](../docs/attraction-photo-standard.md); retain compact summary geometry and preserve existing gallery content. Photo subject/licence review and rendered browser QA remain required.

Expanded photos use a two-photo row or four-photo 2 × 2 captioned grid.
Include distinct existing stop images in Highlights & photos rather than a
trailing uncaptioned strip. Captions retain the shared supporting role; Story &
context and Visit details remain closed initially. Review every current/future
card with the strict all-attraction audit; incomplete source galleries remain
reported gaps, never fabricated slots or a claimed completed layout.

## Travel map framing

Use the conventional rectangular Web Mercator world map, with straight
meridians and parallels, in the focused 2:1 atlas artwork in the About view, with matching image and
click-layer viewports. Remove decorative ocean labels and the large compass from
this compact view. Full size must open the same focused artwork; never send the
user back to a decorative poster with wide empty ocean margins. Keep only a small
safety inset around the recorded extent. Derive framing
from the supplied visits and preserve every pin and complete shaded region.
Expand the view for outliers rather than clipping them, stretching geography or
forcing a mismatched image/container ratio. See [travel atlas](../docs/travel-atlas.md).

## Booking categories

Use [the approved Option B standard](../docs/booking-tab-standard.md) for all
trips. Keep four native category disclosures, counts visible when closed, balanced
12px summary insets, shared flight/hotel components and restrained dotted missing
states. Do not duplicate cards in a full checklist. Preserve native focus and
user-controlled disclosure/filter state across language/theme changes.

- All attraction cards, with or without photos, show the Sheets `guide.about` introduction below the shared title-and-duration row, in quiet supporting typography. Keep the clock/duration together beside the title and the disclosure arrow at the trailing edge. Keep it compact, allow natural wrapping on phones, and omit the row when absent. Do not repeat the same introduction in the expanded body; preserve all guide details and source fields. See [the attraction photo standard](../docs/attraction-photo-standard.md).

- Trip quizzes use [the shared quiz standard](../docs/trip-quiz-standard.md): Launch quiz has no count caption and opens a compact theme chooser first. Topic-icon cards show explicit Not started/Continue/Done status, scores and a checkmark/tint for completion; never rely on colour alone. A small source-driven player selector separates people on the same browser. Keep an accessible Themes action on questions/results, shared typography/palette and restrained padding. Choosing an answer immediately advances without correctness feedback. A compact numbered bar below the answers revisits previous questions and allows edits before completion; all correct answers/explanations and the score appear only at the end. Retakes hide the answer key again. Keep the browser-local leaderboard compact: a collapsed semantic table on the chooser, an open per-theme table after results, shared type roles, restrained insets, selected-player highlighting and explicit local-only scope. Local storage retains answers on this browser. An explicitly configured and verified quiz-results service may show shared progress and rankings; label its actual state, keep unread remote results unknown, and show prepared unplayed participants without fake zero scores. Never imply account verification or successful sync from local-only results. Never duplicate real questions in code.

Country-map popups keep the selected geographic group centred in a useful
focus frame with a stronger accent outline. Fill surrounding space with muted
neighbouring geography from the same map data; do not isolate the country on a
blank canvas. Context land does not imply a visit and adds no place markers or
counts. Keep the selected country's clickable dots, area highlights and place
labels above that context, preserving all supplied geographic granularity.

Opening a country must show all its recorded visits, including detached
domestic regions: Alaska belongs in the USA view. Frame the main land group
and visited groups, excluding unvisited remote islands or dateline fragments.
After selecting a place, frame its main or selected land group automatically
so detailed dots stay readable, without mode buttons. Selecting a region fits its complete source boundary. Every place stays selectable;
selecting a distant place focuses it, with an explicit offscreen-place count
when records lie beyond the focused view. Never delete or relocate history
to improve the crop.

Country-map place buttons show only the supplied place name. Omit administrative
type suffixes such as state, island or region; retain the underlying sourced
area-versus-city distinction and regional boundary highlighting.

An explicit owner preference may display a supplied region as a normal point.
Penang uses this exception: the same dot and selection ring as other places,
without shading or a type suffix. Keep its source geography/provenance and
apply the prepared display preference in the shared renderer and artwork.

Country detail maps use a local north-up projection rather than world-atlas
pixels. Keep clear land/sea contrast, a recognisable country outline,
quiet sourced state/province boundaries and labels, and prominent clickable
visited dots. Project every layer together; never distort a country to fill a
card or invent roads, places or boundaries to imitate a reference map.

Dinner choices use one initially closed dinner card and a flat ranked list.
One restaurant occupies one compact row with a cuisine label and a trailing
up-arrow/count button; only the restaurant row expands for details. Do not add
expandable cuisine sections. Keep vote controls outside disclosure summaries,
retain full source details, and preserve open rows/focus while ranking changes.
Allow multiple independently reversible selections across cuisines; each person
counts at most once per restaurant. Do not replace earlier selections when
another restaurant is upvoted.


### Visited-place labels

Country maps show names above or beside visited points when space permits. Lay out labels using measured screen-pixel dimensions at the current viewport, avoiding other labels and marker dots; recalculate after selection, framing changes and resizing. Keep the selected place named, then prioritize prepared major-place preferences and source order. Suppress lower-priority names in crowded areas while retaining every clickable dot and place button. Background state/province names yield to visited-place labels. Do not add visits, rename cities as whole regions or infer popularity from source order. The private atlas input may provide optional `Label priority` (integer 1–9, lower first), exported only as strict optional `labelPriority` display metadata. This is a display preference, not a population claim. Preserve all names, coordinates, areas, provenance and counts. Actual browser label collisions and mobile geometry still require visual review.


### State and province boundaries

Use quiet, thin state/province boundaries behind visited dots and labels, with
stronger national borders. Keep this context noninteractive and avoid extra
subdivision names on the crowded world overview. Preserve the country popup's
detailed boundaries and every recorded visit. Follow [the atlas boundary
contract](../docs/travel-atlas.md#state-and-province-boundaries) for sourced shared
edges, size budgets and verification requirements.


State/province names must fit their region and avoid each other, visited dots and
place labels. Prefer larger-region names; hide small-territory and crowded labels
without changing typography or removing boundaries. Re-evaluate on resize. See
[the country label contract](../docs/travel-atlas.md#country-label-collisions).

Expanded restaurant details add information below the persistent name/cuisine
summary. Do not repeat the restaurant name as another heading or the cuisine as
a separate paragraph. Retain photographs, rating/dish details, practical notes,
links and voter names; keep source records unchanged.

Show dinner voters with the shared compact circular participant portraits, not
a visible line of names. Use the existing Sheets participant/image references,
blank circles for missing or broken images, and bilingual accessible voter names
and hover names. Include only acknowledged/local votes, never pending shared
selections. Do not add profile data or change vote identities.

Show a state/province name only when its complete, unwrapped label with generous
clearance fits inside its actual sourced boundary, not merely its bounding box.
Hide labels that cross coasts, concavities, holes or gaps between islands; never
shrink or wrap them to force a fit. Keep all borders and visited-place controls.
Reconsider labels after resizing or changing the map frame.

The main travel map shares the country-popup visual style: blue water, quiet
green land, clear boundaries, shared sans-serif labels and green visit markers.
Keep the approved north-up geometry and framing; remove parchment/grain effects
rather than mixing a vintage poster with clean country maps. Support both themes.

Keep province/state context sparse: show at most two names per country frame,
prioritizing larger regions that have a broad interior. Require at least one
text-height of clearance around the label (and 40% of text width on each side),
with a 12px minimum. Search near the geographic centre for a comfortable
interior anchor; hide narrow or awkward labels rather than hugging a boundary.
Require the region to fill at least 35% of its bounding box so thin or dispersed
shapes do not qualify merely because their translated name is shorter.
Re-evaluate in each language and viewport; do not hardcode province names.

World-map zoom controls stay compact in the upper right, outside the moving
artwork: +, − and reset, with bilingual accessible labels and disabled limits.
Keep the image and country hit layer on one transformed plane; allow bounded
dragging only while zoomed, preserving ordinary country clicks and page scroll.

## Backup attraction choices

Use a collapsed, sentence-case disclosure beneath the day plan. Within it, keep
name, visit allowance and indoor/outdoor label together where they fit, followed
by a compact bilingual source description. Use shared type/spacing tokens and
quiet dashed framing; no empty controls, invented photos or separate large cards.
Label fictional options. These choices remain outside the active timeline until
an authenticated, constraint-reviewed scheduling action is available.

## Flight check-in action

Follow [the flight contract](../docs/flight-widget-standard.md#manual-check-in-marks).
Use one aligned row for **seat → cabin → E-ticket → Check in**. Eco/Biz/Prem are
passenger-row display labels only; full cabin names remain in source, accessible
labels and the seat popup. Give each field a shared grid column; never stack or
wrap the two actions within a final flex column. At narrow card widths put the
portrait/name above the four controls. Narrow missing indicators may use a dotted
dash with the full Missing text preserved accessibly and in the tooltip.

The main Check in link and adjacent native completion button are siblings within
one restrained outline. Use shared label typography, dense targets, inner padding
and theme colors. The dotted outline becomes a bold solid outline plus tick when
marked done. Reserve the same dimensions in both states. Link navigation never
toggles the mark. A missing destination disables only the main action; the manual
toggle remains usable. Keep device/visit scope once per expanded flight.

The aligned flight passenger controls use the scoped `--flight-action-pad-block`
(3px), `--flight-action-pad-inline` (6px) and `--flight-action-gap` (4px) tokens,
with compact-label type and the retained 28px minimum seat target. Other seat
actions retain their existing compact spacing. The rendered audit checks all
four fields for one-line alignment and overlap, plus shared column alignment.

Do not append detached helper/status captions outside a component's information
hierarchy. Follow the [canonical placement rule](../docs/website-design-rules.md):
secondary mechanics belong to their control tooltip or intentional help disclosure;
actionable errors stay visibly attached to the affected control.

Cabin icons use distinct shapes: a basic angular upright seat for Economy,
wider Premium Economy, a plush rounded lounge chair with broad arms for Business,
extended First and enclosed Suites. Choose from the recorded
cabin only, including equivalent Chinese labels and stripped fare codes. Missing
or unknown cabins retain the neutral cabin icon and existing Missing indicator.
Keep the shared 14px size, current color, compact labels and passenger-row columns
identical across all trips and day/Bookings views; do not distinguish tiers only
by color or infer the aircraft layout from these symbolic cabin icons.

## Portrait sizing in menus

Shared avatars use one square `--avatar-size` for both axes and their min/max
bounds, with a fixed flex basis and circular crop. Use the same component for
menu/profile/flight/voter portraits; adjust the size variable for each context.
Portrait images use a restrained uniform 4% enlargement under a fixed 1px black
outline, clipped inside the avatar to remove baked-in white edge gaps. The
outline overlay must not intercept clicks; preserve empty/Guest indicators.
Full-width popup action rules must target direct row actions, never nested avatar
buttons. Trip-menu portraits retain their compact spacing, circular rim and
separate profile-inspection action. The design gate rejects the original broad
popup width rule and loss of shared square bounds. Browser geometry still needs
verification at phone/desktop widths, in both languages and themes.

## First- and last-day reading and quiz row

Day 1 and the final itinerary day use the shared topic-button row: Start quiz, then two source reading
buttons. The quiz uses the same size, typography and icon treatment, opening
its existing theme chooser. Keep its Overview launcher unchanged. Keep middle
days' three reading buttons and preserve no-quiz fallbacks. Additional prepared
articles remain inside the final reading panel: the second panel on quiz boundary
days, or the third panel on ordinary days and no-quiz fallbacks. Do not add extra
top-row controls or lose source content. All controls precede the full-width reading
panels, so opening one cannot push another button below the text.

Timeline captions use source-backed Booked / Booking required / No booking required
flags instead of repeated Planned labels. Optional follows the status. Unknown
requirements display Check booking requirements / 确认预订要求. This is the
booking-specific exception to generic missing-field wording: keep uncertainty
visible as an action, and never infer no reservation from free admission. Preserve times and meaningful partial/cancelled/pending states.
Booking priority orders individual items within each category widget. Preserve
the category order; keep future-sale items in their own widget, after actionable,
review, on-site/optional and confirmed items. Do not collect them in a separate
widget or reorder the category widgets to express item priority.
Explicit admission-ticket and ticket-check statuses keep their own captions;
needing an entry ticket does not establish an advance-booking requirement.
See [the timeline standard](../docs/day-timeline-standard.md).

Widget subtext omits trailing English full stops and Chinese sentence-ending
full stops. Keep punctuation inside descriptions and preserve the source text;
apply this display rule to the shared activity summary, including skipped cards.
