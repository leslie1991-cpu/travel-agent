# Emilie Travel

The standalone [Trip Registry](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit) lists each trip and its own Google spreadsheet. See the shared [Website Schema](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=786202617) tab for supported fields and authoring examples. The importer uses the per-trip routing in `scripts/sheet-source-routing.json` through `src/index.html`: JP3 and CN4 each read typed sections in 14 compact domain tabs. Finance is separately bound to JP3 Finance export!B2 and unchanged CN4 Website Data!M17; the latter’s original query binding remains unverified. Deployed services still require their coordinated switch. It generates the trip switcher, fallback itineraries, and pages in `dist/`. The first Registry row is the home page and each subsequent slug gets a route.

## Shared expenses

Every trip has an Expenses view in its hamburger menu, using the trip roster
and SGD plus its supported foreign currency. It supports family grouping, equal/percentage/
exact/weighted allocation, multiple payers, refunds and consolidated repayments.
Unconfigured trips use labelled device storage with JSON backup export/import.
Configured trips save changes immediately to IndexedDB on the device, then sync
automatically after a short pause to their normal workbook's **Shared Expenses**
tab through the family link, without another Google sign-in. The compact status
distinguishes Saved on device from Saved to Sheets. Pending work resumes after
reload/reconnect; the icon beside Add expense optionally syncs now. Existing device
entries stay available for an explicit move into an empty shared ledger; the
original backup remains. A failed sync preserves pending device entries for safe automatic retry and review.
Currency
balances retain original currency unless a saved rate and fee convert the
expense into SGD settlement. The fee defaults to 3.25% and can be overridden.
New foreign expenses select Mastercard or Visa and look up the selected network's
archived rate through the existing public read-only service. Missing quotes can
use an explicitly labelled ECB estimate; manual and final rates stay fixed.
Legacy card-average snapshots remain supported. See the
[expense rates README](rate-sheet/README.md) for usage, fallback and maintenance.
The ledger never changes the existing finance query.
The importer embeds the rates, engine, remote sync, local queue and UI modules in each generated page;
there are no additional hosted script dependencies. Settings keep personal trip
defaults on this device and affect new entries only.

Optional `overview.sharedExpenses` contains only a supported `currency` and an
optional verified Google Apps Script family-service `endpoint`. This setting
enables shared loading/saving directly in the trip page; the legacy authenticated
private-ledger service remains a separate package. Endpoint activation is a
separate step from building the application.
Compact source uses an optional reviewed `Expense settings` section in `Trip`;
the normalized template accepts `Shared expenses currency` / `Shared expenses
endpoint` in `Trip setup`. Existing unconfigured source layouts stay unchanged.
See [the feature contract](../docs/shared-expenses-design.md) and
[shared-service setup](../docs/shared-expenses-service.md).

Run `node website/scripts/preview-shared-expenses.cjs` from the repository root
for a private synthetic preview of the actual app. Its default output is
`/private/tmp/emilie-expenses-preview/index.html`. Node and DOM checks are part of
`node website/scripts/test-website.cjs`; real browser and Google checks remain
separate release evidence.

## Add or edit a trip

For the legacy format, use the documented Website Data headers to create a `Website Data` tab. JP3’s obsolete Website Data Template was retired; do not refer users to that deleted tab. JP3 uses [the completed compact domain layout](../docs/compact-trip-layout.md); these A:J instructions apply only to the legacy format. Fill A:J with the itinerary, starting on Day 1. Each day begins with its overview and its stops are numbered in order. Add the spreadsheet ID to one row in the Registry. The overview, day, and bookings tabs use the same renderer for every trip. Add content in both languages. Keep trip data, map provider selections and archive entries in Sheets.

| Columns | Content |
| --- | --- |
| A:J | Dates, day numbers, cities, day summaries, stays and stops. |
| K | Optional stable stop ID. |
| L:M | Optional named sections, with one JSON object per row. |
| O:R | Optional clock times and durations, by date and stop order. |
| S:X | Chinese day and stop text, plus the agent recommendation in both languages. |
| Y:AB | Image key, site file path, and alt text in English and Chinese. |
| AC:AD | Optional Chinese time and category labels. |
| AE:AF | Photo attribution and source page. |

Place image files in `dist/images/<trip-slug>/` and use their root-relative paths, such as `/images/example/gardens.webp`, in column Z. Reference an image by its key in column Y. The importer checks that the file exists. Add the photographer, license and source page in AE:AF for credited photos. An ordinary HTTPS page can still be the source link for a gallery entry.

### Trip quizzes

Optional overview.quiz in Website Data!M2 supplies ten bilingual questions with
four options each, a zero-based answer index, explanation and resolvable reading
reference. Its optional versionIds link up to nine more named quiz <id> L:M
question-bank rows. Keep all existing question records intact.

Optional overview.quiz.themes prepares five or six visitor-facing sets through
{id,title,icon,questionIds}, ten distinct referenced questions each. Require unique
IDs/titles, resolvable non-repeated questions and strict unknown fields. See
[the quiz schema and interaction standard](../docs/trip-quiz-standard.md).

Launch quiz below Overview weather and on Day 1 opens the theme chooser, without
a version/count caption. Cards show explicit completion and score with a checkmark
and tint. A player selector uses the prepared trip participants or This device;
it is a local profile, not authentication. Tapping an answer submits and advances immediately. A compact numbered bar at the
bottom revisits earlier questions for edits before completion; future unanswered
questions stay disabled. No separate Next button. All answers/explanations and the score appear only after the last question.

Validated localStorage records remember trip/player/theme progress and latest/best
scores on the same browser/origin. Without the optional shared-results service
documented below, no backend or cross-device sync is used. No cookies, account
or tracking is added. A compact local leaderboard uses these same records: overall sums
of best theme scores and completed-theme counts on the chooser, and per-theme
rankings after results. Ties share rank; incomplete/stale scores are excluded.
Scores never enter travel-content cells or public trip exports. The optional
authorised service writes only to Quiz Results and shares standings across phones;
without it, separate phones have separate rankings.
Blocked/full storage falls back to the current visit. Clearing site
data/private-session cleanup clears progress; previews and the live hostname have
separate storage. Question answers are public client content, not a secure exam.
Shared Website Schema documentation remains pending while its workbook returns
notFound; no shared documentation cells changed for this feature.

### Optional sections in L:M

Bilingual strings can be supplied as `["English", "中文"]`. Copy the corresponding section from JP3 or CN4 for a full example.

Day configuration `title` and optional `overviewTitle` must be nonempty
`[English, Chinese]` pairs when present. Both heading entry points use the same
resolver, with `overviewTitle` taking precedence only in Overview. Detailed
titles cannot fall back to the weather city's Chinese name. This targeted guard
does not prove semantic translation accuracy.

Visible guide `researchStatus` and `verification` fields require bilingual pairs.
Within guide `visitorInfo` / `bookingInfo`, supported `notes`, `affected`,
`bookingChannel`, `payment`, `admission`, prose `hours` and prose `status` fields
also require pairs. Language-neutral numeric `HH:MM–HH:MM` opening hours may stay
scalar. The recognized scalar status codes `pending` and `partial_closure` are
localized by the renderer. All existing unknown-field rules remain strict.
Keep verification caveats equivalent; never replace a specific warning with
generic advice. Shared Website Schema documentation for these strengthened
requirements is pending while the workbook returns `notFound`; append and verify
the definitions before release without overwriting existing documentation.

`node scripts/audit-bilingual.cjs /private/public-trips.json` executes the real
shared renderer without network access. It compares card/control structure,
timeline icons, machine times, images, links and missing-value indicators across
languages; checks configured headings reach Day/Overview; and switches back to
English while preserving day/view/theme. It covers all days plus Overview and
Bookings in both themes. The same audit runs in `check-trips.cjs` and the release
gate. Synthetic mutation tests reproduce translated flight-title deduplication
and 12/24-hour time-pill regressions. This is source-render testing, not browser
geometry, accessibility interaction or proof of translation equivalence.

| Field | Configuration |
| --- | --- |
| `overview` | Bilingual title and places, image key, header layout, artwork sources and optional map provider. |
| `weather` | City or date keys with `[English name, Chinese name, latitude, longitude]` values. |
| `stays` | Keys matching the names in column E before the status suffix. For each hotel, set `amenities` with `laundry`, `dryer`, `gym`, and `breakfast`. Use `true` for available, `false` for unavailable, or `null` for unconfirmed. Optional fields include bilingual `displayName`, `nameZh`, `lodgingZh`, bilingual `address`, `bookingHotel` to link its booking details, and the display-only `cost` summary below. |
| `bookings` | Flight entries and an optional hotel card. The hotel lists its display dates. Each flight can set `departureTerminal` and lists travellers, recorded seats, booking references, and ticket links. Shared references appear once per flight group on the public cards. |
| `bookingChecklist` | Optional bilingual booking tasks, dates, statuses, estimated sales windows and operator links. The checklist appears in Bookings. |
| `finances` | An optional currency code and `byCategory` object with recorded travel expenses in integer currency minor units. JP3 and CN4 populate this from their `Finance Summary` tabs. Only category aggregates are exported. |
| `points` | Map point keys with `[latitude, longitude, English label, Chinese label]` values. |
| `arrival YYYY-MM-DD` | Transfer title, start, end, transport legs, directions, optional map and photo, and an optional taxi or transit fallback. |
| `route YYYY-MM-DD` | Optional map and directions, timed stop cards, transport legs, photos, guides, choices, shopping suggestions, and grouped dinner options. Use `sourceOrder` to add media or transport legs to a stop from A:J without copying its time, title, or details. A date without a route uses the stops in A:J. |

Hotel widgets share the compact, initially closed stay disclosure in day and
Bookings views. Linked booking conditions remain inside this disclosure;
check-in activities retain their incremental notes without duplicating the
booking card. Addresses retain the shared copy controls and compact map action.
`accommodationWidget` is the sole disclosure template for daily endpoints,
Bookings groups and standalone hotel cards. Renderer regressions verify that
each entry point delegates to it and enforce the same collapsed cost/address/
action ordering in both languages. Extend this component for future hotel UI.

Optional `stays.<hotel>.cost` contains `currency` (three uppercase letters),
`totalMinor` (nonnegative safe-integer currency minor units), `travellers` and
`nights` (positive safe integers). Currency must be a supported ISO 4217 code.
Use currency-specific minor units: SGD has two decimal places; JPY has zero.
The renderer divides the total booking amount by travellers and nights and
rounds only the final display to the currency's precision. It shows one line,
for example `SGD$2,000.00 ($250.00/pp/night)` or
`JPY¥120,000 (¥7,500/pp/night)`, inside the collapsed body above the addresses.
Chinese uses `/人/晚`. Missing cost data is valid and produces no line or
placeholder. Invalid/incomplete objects and unexpected fields fail validation.

This is the stay's booking/planning cost, prepared by Normal Chat from the latest
valid booking confirmation or user reservation evidence into Sheets. Include all
active rooms after booking discounts, intended guests, verified nights and the
original currency. Exclude cancelled/superseded bookings; never deduct gift-card
purchase discounts again, invent allocations or perform unsupported conversions.
Codex reads this prepared object; it does not retrieve email or derive it from
receipts, source-only `bookings.hotel.totalPaid`, or trip-level aggregates.

The Booking tab's Finance section remains independent: only the existing Sheets
finance query supplies actual expenditure, including recorded refunds, gift-card
purchase discounts and adjustments. Do not add hotel widget amounts to it, change
formulas/categories, reconstruct transactions or build a parallel receipt
dashboard. Hotel booking totals and actual expenditure need not reconcile.
The original payment, room, special-request, gift-card and reward metadata
remains source-only, as do the existing private document exclusions.
Public privacy checks also flag gift-card/Trip Coins details left in hotel stop
notes or bilingual hotel-checklist notes. Normal Chat must prepare safe website
wording in the reported cells while retaining original evidence and useful
conditions; Codex does not silently truncate source notes to pass the gate.

### Trip-menu participants

Optional `overview.participants` contains source-ordered records:
`{id: "stable-person-id", name: ["English name", "中文姓名"], image: "portrait-key"}`.
`image` is optional; omit it for an empty outlined circle. Do not store placeholder
strings, invent a portrait or infer membership from flights. IDs must be unique
within the trip, names bilingual and image keys present in the existing image
mapping with bilingual alt text. Unknown fields remain rejected. Participant
identity and existing photo references participate in source preservation.

The shared trip-menu component shows four small overlapping portraits, then a
count for any additional participants. The containing trip link provides the
touch/keyboard target; the stack has one translated accessible name. Missing or
failed images fall back to empty circles. No new booking-data export permission
is granted by the portrait feature. Membership and photo references belong in
Sheets; files live under `dist/images/people/`.

The shared Website Schema append remains pending while its workbook returns
`notFound`; no synchronization is claimed. The checked-in source schema and
synthetic tests cover the feature. Publication still requires live Schema/Registry
access, fresh data/release checks and approved browser review.

### Daily topic profiles

Add `cityGuide` to the existing `arrival YYYY-MM-DD` or `route YYYY-MM-DD`
configuration on the destination's first visit date. Use one stable, lowercase
slug `id` per destination, unique across both section types within a trip.
The renderer shows a compact, initially closed topic-name
button. Optional bilingual `shortName` supplies the compact button label (English at most 16 characters; Chinese at most 4). The renderer uses full `name` in the button whenever measured button and row widths allow it, and rechecks on resize/language changes. Otherwise it uses `shortName`. Full `name` remains in the accessible label and expanded heading; optional-visit caveats also remain there. The three daily controls use one row with no horizontal scrolling. Prepare concise source labels instead of clipping text or shrinking controls. Keep profiles factual, referenced and independent of the day's
activity descriptions. Write an approachable encyclopedia entry with meaningful
geographic, historical and cultural context, rather than a short tourism slogan.

Optional `icon` selects a topic-relevant shared line icon: `globe`, `city`, `overview`, `flight`, `food`, `cup`, `train`, `boat`, `shopping`, `attraction`, `waves`, `landscape`, `flower`, `people`, `music`, `pottery`, `gear`, `loom`, `gift`, `house`, or `mask` (`book` is the legacy fallback). Missing icons remain backward-compatible; unsupported keys fail schema validation. Store the choice in Sheets rather than inferring it from translated titles. The selection is identical in both languages and themes and does not change button dimensions.

Required bilingual `[English, Chinese]` fields are `name`, `overview`, `history`,
`culture` and `significance`. `knownFor` and `facts` are nonempty arrays of
bilingual pairs. `sources` is a nonempty array of `{url, label}` objects, with
an HTTPS URL and a bilingual label. Optional `optional: true` labels a pending
visit without confirming it. Unexpected keys and duplicate destination IDs fail
validation. The profile remains public editorial content; do not include private
booking or traveller details.

For broader province/state context, add optional `regionGuide`; add other
day-specific background in optional `topicGuides: [profile, ...]` on the same
arrival/route configuration. All use the same strict shape and required sources.
IDs and names in each language must be unique across every city, region and
topic profile within the trip. Select distinct subjects from the day's actual
locations, food, culture, geography or transport; do not duplicate attraction
details or imply another scheduled visit. Keep existing profiles unchanged.

Prepared trips set `overview.dailyTopics: "required"`. Import, export and release
validation then require at least three profiles in every day's effective
arrival-or-route configuration, including future added dates. Removing a topic
or the coverage policy remains subject to preservation even if three remain.
Trips without this opt-in retain support for existing profiles.

The shared component puts all native buttons in a stable actions row before
all labelled panels. Buttons wrap naturally at narrow widths; opening one
shows its panel below the entire row, without moving sibling controls beneath
the text. Only one panel opens at a time; pressing its button again closes it.
`aria-controls`, `aria-expanded` and `aria-labelledby` connect controls and
panels. Tests cover structure and state; browser QA must verify actual layout.
The shared Website Schema append remains pending until its workbook can be
read and the write verified.

```json
{
  "cityGuide": {
    "id": "example-city",
    "name": ["Example City", "示例城市"],
    "overview": ["A regional centre beside a river.", "河畔的地区中心。"],
    "history": ["Its river port supported regional trade.", "河港支持了区域贸易。"],
    "culture": ["Traditional crafts remain part of daily life.", "传统工艺仍融入日常生活。"],
    "significance": ["The port connected neighbouring regions.", "港口连接周边地区。"],
    "knownFor": [["River markets", "河畔市场"]],
    "facts": [["The old market became a public square.", "老市场成为公共广场。"]],
    "sources": [{"url": "https://example.org/history", "label": ["City archive", "城市档案"]}]
  }
}
```

The shared Website Schema must document this addition before release. If its
workbook is inaccessible, report the exact access failure and hand over the
field definitions above for a verified append; do not claim synchronization.

### Journey groups

An approved option that is not yet a prepared dated itinerary may use
`pendingAlternatives[].status: "selected_pending_planning"`. It renders as
“Selected · Planning pending” / “已选择 · 待安排行程”, never “Decision required”
or a confirmed booking. Keep remaining entry, booking and displaced-activity
constraints in bilingual notes. This status records the user's choice without
creating scheduled stops or removing the existing day. Once its coherent dated
source plan is approved and prepared, reconcile the planning item with that plan
under the existing preservation process. A chosen destination is not proof of
entry eligibility or a booked ferry.

Both `route YYYY-MM-DD` and `arrival YYYY-MM-DD` accept a `journey` array.
Each group has a stable, trip-wide unique `id`, bilingual `title`, optional
bilingual `note`, optional HTTPS `sources` retained for fact-checking, and a
nonempty `legs` array. Each leg requires bilingual `from`, `to`, `mode` and
`duration`, an HTTPS `map`, and an optional bilingual `note`. Mark estimated
or unconfirmed timings in the data. Use Google Maps for a Google trip and Amap
for an Amap trip. A destination-search link must explicitly say that navigation
is incomplete until its origin/entrance is selected; do not claim it is verified
turn-by-turn directions.

An optional `suggestedStart` stores a local `HH:MM` departure time on a journey
group. It appears above the travel disclosure as “Suggested start” / “建议出发”,
using 12-hour English and 24-hour Chinese time. Keep it a planning suggestion,
supported by the first activity's scheduled time and door-to-door transfer
allowance; retain timetable caveats in `note`. If absent, the renderer shows the
timeline marker without inventing a time. The marker aligns travel groups with
the activity rail so the line starts at a circle rather than inside a card.
This additive field still needs documenting in the shared Website Schema.

For a journey whose saved links are Google Maps walking/transit directions, the
renderer provides one primary end-to-end directions button using the first origin
and final destination. The transfer list stays compact, and the original leg maps
remain in a closed “Individual map references” disclosure. Google Maps may choose
different trains or paths: transit links cannot force intermediate waypoints, so
the UI retains the saved transfer plan and its timetable caveats. These generated
directions are not a claim that a particular service or interchange was verified.
Other map providers retain small links alongside the relevant steps; Amap search
links stay labelled “Destination search” / “目的地搜索”. No Sheet links are replaced.

`placement` is `start`, `before`, `dinner`, or `end`. A `before` group also takes
`sourceOrder`, referring to the original A:J stop order, never an overlay-card
index. Other placements must omit it. Arrival configurations use start/dinner/end;
source-anchored groups belong in routes. Groups collapse independently. A group
before a split source stop appears once, while the existing leg between its
split attraction cards remains visible. A replacement transport group hides the
old incoming leg at that anchor without deleting it from Sheets. Dinner groups
appear before the existing grouped dinner options; end groups follow them.

Keep original stops, optional branches, bookings and guides intact. Show
alternative legs explicitly as alternatives, and retain unresolved hotel, station,
service or restaurant selections as gaps. Journey removals and loss of leg
fields participate in preservation checks, with stable IDs allowing rescheduling.
This local schema addition still needs copying to the shared Website Schema;
the connected account currently cannot access that spreadsheet.

For a route with a map, add a `points` row and refer to these point keys in the route. For example, the following can be the value of `route 2027-06-18` after `a` and `b` have been defined in `points`. Keep the date and detailed stop count aligned with the schedule rows.

```json
{
  "title": ["Garden walk", "花园步行"],
  "actions": [["Open walking route", "a", "b", "walking"]],
  "map": {
    "fit": ["a", "b"],
    "markers": [["a", "1"], ["b", "2"]],
    "walk": ["a", "b"]
  },
  "stops": [
    {"time": "09:00", "title": "Garden entrance", "note": "Meet here."},
    {"time": "10:00", "title": "Conservatory", "note": "Allow one hour."}
  ]
}
```

## Dinner and hotel-return timing

The approved Uji day layout is the shared standard through dinner and the final
hotel endpoint. Optional `route.<date>.dinner.suggestedStart` stores a planning
dinner time as `HH:MM`. Optional `arrival/route.<date>.journey[].suggestedArrival`
stores a planning arrival time as `HH:MM` and is allowed only on `placement: end`
groups. The final end group's arrival time appears above the existing overnight
hotel disclosure, with its bed marker. It does not create a hotel on departure
days or add another hotel card. Both fields reuse the activity time-pill style,
with bilingual suggested/estimated labels. Unknown fields and invalid times
remain rejected. No clock time is inferred from leg durations, check-in hours or
generic “Evening” text. Missing values remain absent and need source planning.
A revised route (`scheduleAdjusted: true`) may omit the final arrival clock when
the return journey retains its departure clock and a bilingual explanation. The
hotel endpoint then displays a missing-arrival notice. Ordinary planned days
still require an arrival clock; supplied clocks and meal chronology remain strict.
Append these definitions to the shared Website Schema and verify the append
before release; that workbook is currently inaccessible to this session.

## Date navigation

The date-bar arrows browse the previous or next group of five dates without
changing the open itinerary. Tap a visible date to open that day. Arrows disable
at the first and last pages; labels are available in English and Chinese.

## Day banner artwork

Day banners use the existing shared renderer; each day's artwork is configured in
Sheets rather than in rendering code. Keep the day title and weather disclosure as
live HTML. Do not put titles, dates, temperatures, or controls into the image.

1. Read the day's date, number, bilingual title, and stops in `Website Data`.
   Choose a recognizable subject from those stops and verify its appearance and
   season using a reliable visual reference.
2. Prepare a panoramic watercolor image at a 3:1 aspect ratio. The approved
   reference is 1500 × 500 pixels. Keep the upper-left title area and upper-right
   weather area quiet, with the main artwork low in the frame and all four edges
   feathered into warm ivory. The renderer supplies the heading mask and dark-mode
   treatment. Inspect received artwork before resizing; do not stretch it or crop
   away its subject. Preserve existing approved files.
3. Save the reviewed WebP in `dist/images/<trip-code>/`. Add its image key, path,
   and English/Chinese alt text to `Website Data` columns Y:AB. Keep source and
   attribution information in AE:AF where applicable.
4. In that date's existing `arrival YYYY-MM-DD` or `route YYYY-MM-DD` configuration
   in L:M, set `illustratedHeader` to `true`, `illustration` to the image key, and
   `artwork` to bilingual `subject`, `place`, and `season` pairs plus a verified
   HTTPS `source`. Preserve all other configuration fields. Arrival days use the
   `arrival` configuration when both are present.
5. Import a private snapshot and run `node scripts/check-trips.cjs`. Confirm that
   every requested day has an image file, bilingual alt text, and a matching
   artwork configuration. Preview at narrow phone and desktop widths in both
   languages; check long titles, light/dark themes, date navigation, and opening
   and closing Hourly. Run `node scripts/test-website.cjs` before review.

The synthetic preview exercises arrival and route banners without private trip
data. It deliberately reuses the existing reference illustration; it does not
stand in for newly commissioned artwork. Report image/renderer changes in the
code diff and Sheets edits separately. Updating Sheets alone does not publish a
site; follow the release workflow only when publishing has been authorized.

## Refresh the site

Use [the Sheets → website workflow](../docs/sheets-website-workflow.md) for the
single `sync-sheets.cjs` command and optional local watch mode. Supported content
changes flow from Sheets through the existing strict schema/privacy/preservation
checks into a private preview. The previous good preview and full-source
baseline survive failed updates. The command never publishes or writes Sheets.
Live watching needs local read-only Google credentials; connected chat can
instead provide two fresh independent exports. Scheduled itinerary rows create
days; pending alternatives stay pending until approved and prepared in Sheets.


The site renders a static snapshot. Sheet edits appear after import, validation, and deployment. Keep content intended for the site in the export tabs. The live site's audience applies to every exported field and link.

Run the release gate as the first packaging command. With Node.js 24, use a short-lived `GOOGLE_SHEETS_ACCESS_TOKEN` with the `spreadsheets.readonly` scope and read access to the Registry and trip Sheets.

```sh
node scripts/prepare-release.cjs
```

For a connected Google Drive workspace, perform two fresh reads of the Registry, Past Trips and each registered `Website Data` tab. Capture each independent set of rows as its own private JSON file. Use `registry` for `'Trip Registry'!A:G`, `pastTrips` for `'Past Trips'!A:G`, each legacy trip slug for its `'Website Data'!A:AF`, JP3 for its typed packet (`sourceFormat`, `manifest`, `tables`, `sharedProfiles`, `linkedFinance`) from the reviewed routing, and `retrievedAt` for its ISO timestamp. Pass the earlier snapshot first. Both reads must agree and be under 15 minutes old.

```sh
node scripts/prepare-release.cjs /path/to/read1.json /path/to/read2.json
```

The gate records a digest of the matching data, checks the generated routes against the shared renderer, validates shape and references, and rejects configured trip codes, flight numbers, dates and matching trip content found in rendering source. Add new features to both the validator and the shared Website Schema. Review both trip pages in `dist/` before deployment. Keep tokens and raw connector snapshots out of Git.

Use `node scripts/import-website-data.cjs /path/to/read1.json` for a local preview with one connector read. A preview snapshot does not pass the release gate. Site Refresh reloads the current deployed snapshot.

## Preservation, privacy and release evidence

Imports compare the proposed dataset with the previous generated dataset before
replacing any output. Supply `--baseline /private/trusted/trips.json` to compare
against a separately verified production snapshot. A synthetic preview is never
a production baseline. A first verified import with no baseline requires explicit
review and `--initialize-baseline`; do not use that flag to bypass missing history.
Failed imports and release validation retain the last good output.

Private before/after snapshots and digest-bound comparisons are written to
`.private/itinerary-history/` (or `SITE_AUDIT_DIR`). Activities, optional stops,
bookings, documents, stays and pending alternatives are checked for missing
identities across dates. Moving an item is recorded as rescheduling. Preserve
displaced items under the Sheet's `planning.items`; never resolve an alternative
by silently replacing an existing activity.

Within guide highlights and galleries, an unchanged, unique bilingual `label`
identifies the same item when it gains photos, descriptions or sources, or moves
within the list. The checker still compares every existing field for loss. Both
languages must match; duplicate labels, renamed highlights and rewritten facts or
photo advice remain flagged for individual review. Do not copy obsolete wording
back into Sheets merely to clear a flag, or blanket-approve all guide changes.

An explicitly approved destructive change needs `--approval /private/approval.json`:

```json
{
  "beforeDigest": "digest from the comparison",
  "afterDigest": "digest from the comparison",
  "approvedBy": "reviewer",
  "approvedAt": "ISO timestamp",
  "changes": [{"id": "exact comparison identity", "reason": "explicit approval rationale"}]
}
```

Public flight details require an explicit release opt-in:

```sh
node scripts/prepare-release.cjs /private/read1.json /private/read2.json \
  --baseline /private/trusted/trips.json --include-public-flight-details
```

The same `--include-public-flight-details` option is accepted by
`import-website-data.cjs`. Without it, flight traveller arrays remain private and
require restricted-audience evidence. With it, the exception applies only to
names (`en`/`zh`), assigned `seat`, `bookingCode` and e-ticket `ticket` under
`trips.<slug>.sections.bookings.flights[].travellers[]`. It does not grant access
to linked tickets. Cabin, baggage, status and stable traveller IDs remain
supported metadata. The optional traveller `portrait` is a resolvable image key;
`checkInUrl` is an optional prepared HTTPS airline check-in URL without embedded
credentials. Normalized dummy workbooks use optional Flight services (Flight ID,
Check-in URL). The shared action opens this page before manual completion and the
passenger's recorded ticket PDF after completion, or remains inactive if absent.
The adjacent tick toggles device-local completion independently; see the flight
standard.
`aircraftLayout` contains only prepared `seatGroups` (nonempty groups of unique
uppercase seat letters). These public presentation fields do not authorize
additional personal information or grant PDF access. Follow the
[flight document workflow](../docs/flight-widget-standard.md#e-ticket-document-workflow-and-completeness-review)
for corrected PDFs, shared booking documents and missing/access reviews.
For trips with a participant roster, set `overview.flightPortraits: "required"`.
Every flight traveller must resolve by exact participant ID or an explicit
portrait key, including pre/post-trip flights. Release checks require the policy;
preservation blocks removing it while allowing older baselines to be compared.
Unexpected fields fail schema validation, even when they
would be inside an omitted document. Keep cards collapsed by default and use synthetic passenger details,
references and ticket URLs in GitHub, tests and screenshots.

Source-only `confirmationEmail` is accepted as a string only on flight travellers
and is excluded from every export, including the JSON embedded in every page.
The following additional metadata is also validated only in source, retained in
Sheets/private audits, and omitted from every export:

| Source path under `bookings` | Shape |
| --- | --- |
| `flights[].travellers[].fareClass`, `.cabinBaggage`, `.checkedBaggage`, `.seatSelection` | String |
| `flights[].travellers[].addOns` | Array of strings (may be empty) |
| `flights[].aircraft`, `.departureAirport`, `.arrivalAirport`, `.departureTerminalName`, `.arrivalTerminalName` | String |
| `flights[].durationMinutes` | Positive safe integer |
| `flights[].connectionMinutes` | Nonnegative safe integer |
| `flights[].preTrip` | Boolean |
| `flights[].status` | String; distinct from supported traveller-level `status` |
| `paymentReceipts` | Array of the receipt records described below |
| `hotel.roomCount` | Positive safe integer |
| `hotel.roomType`, `hotel.currency`, `hotel.paymentMethod` | String |
| `hotel.totalPaid` | Finite number |
| `hotel.specialRequests` | Array of strings (may be empty) |

An airfare receipt requires string `bookingCode`, `currency`, `status`, `source`, and
finite numeric `total`, `baseFare`, `taxes`. Optional `processingFee` and `changeFee`
are finite numbers; optional `approvedPayments` is an array of finite numbers.
Optional `receipt` is an HTTPS URL without embedded credentials, `bookingDate`
is a valid ISO calendar date, `balanceDue` and `seatFees` are finite numbers,
and `fare` is a string. These additions remain source-only.
The separate mileage-redemption receipt shape requires string `bookingCode`,
`currency` and `source`, finite numeric `total`, nonnegative safe-integer `miles`,
and a string array `includes`. Optional `milesDiscount` is a finite number.
The presence of `miles`, `milesDiscount` or `includes` selects this shape; mixing
airfare-only fields into it is rejected. Airfare receipts retain all their
existing required fields. Neither receipt shape is exported.
Other receipt keys, nested objects, misplaced metadata and incorrect types fail
before export filtering. These metadata fields grant no additional public-flight
permissions and are omitted from restricted exports too.

Hotel room, payment and special-request metadata is recognized only at
`bookings.hotel`, preserved in Sheets/private source audits, and omitted from
both public and restricted exports. Adding these six source fields does not
change the public hotel card or authorize exposing hotel payments or requests.
Unexpected hotel keys and nested request objects still fail validation before
filtering; the full source remains subject to the unchanged preservation gate.

Source-only `preTrip` does not generate a public `scope` or waive flight-date
validation. An out-of-itinerary flight still needs the existing `scope` field
set to `pre-trip` or `post-trip`, with a matching date before or after the trip.

With no `--audience-evidence`,
the public projection also omits `bookings.hotel.voucher`, entries in
`bookings.documents` categorized as `hotel` or `insurance`, and `documents`
on hotel/insurance checklist items. Booking and task metadata stay intact. This
projection applies with or without the flight opt-in; the opt-in remains required
to publish the four flight details. Other private records/links still block public
release. Do not delete source documents to pass a check, or resume the paused
restricted-access review.

The importer validates source fields strictly before projection and compares the
complete imported source against the trusted baseline before omitting anything.
Use a trusted full-source baseline to protect private documents as well as public
content; a previous public export cannot detect deletions of fields it omitted.
Private source audits retain the full comparison. The release wrapper separately
audits the generated output against the same projection of the baseline. The
generic preservation comparator has no privacy exemptions.

For those other private fields, pass `--site-project-id` and `--audience-evidence`
with a private JSON file containing `audience: "restricted"`, `projectId`, HTTPS
`siteUrl`, `checkedAt` and `verifiedBy`. The evidence must be under 15 minutes old
and match the target project. Verify actual access controls before writing this
evidence; it is an operator attestation, not an access-control configuration.
An evidence-backed restricted export retains hotel/insurance documents and must
pass the audience gate; it still omits source-only metadata. The gate does not
authenticate the website. Do not fabricate evidence to bypass a public blocker.

The local source-only metadata rules still need documenting in the shared Website
Schema when that workbook is accessible. No Sheet edits are part of this change.

`lastSuccessfulRefreshAt` records a verified fresh two-read/direct-Sheets import.
The UI refresh button only reloads deployed data. It does not read Sheets or
advance that timestamp. About also shows elapsed days/hours/minutes beside the
original Sheet snapshot timestamp, updating each minute and on return to the tab.
This age uses the recorded snapshot instant, not a new Sheets read.

### Extended Sheet fields

The local schema and synthetic regression fixtures support the following additive
fields. Update the shared Website Schema after obtaining access before authoring
these fields for another trip; existing Sheet content remains authoritative.

- `route.walkingPlan`: stop-derived totals, optional source orders, assumptions,
  terrain/rest notes and core-versus-all scenarios. `stop.walking` supports route
  endpoints, terrain, stairs, accessibility, rests, maps and transport alternatives.
  Step-derived distance uses 0.65 m per step and 2.5 km/h and is labelled estimated.
- `route.pendingAlternatives` and `planning.items`: bilingual unresolved proposals
  with stable identities and decision status; displaying them does not approve them.
- Guide highlights support image keys, bilingual descriptions, closed availability,
  and image-source proposals. A proposal is not a stored or reviewed photograph.
  Run `node scripts/audit-images.cjs` to count stored/pending mappings, adding
  `--require-complete` only when complete photography is a release requirement.
  File/header checks do not establish subject accuracy or usage rights.
- Booking checklist entries support passenger counts, required status, opening and
  release times, payment details and available/missing documents. Optional and
  on-site items do not count as outstanding required reservations.
- A genuine long-haul red-eye may declare `itineraryRules.dayZero` with `date`,
  `longHaulRedEye: true`, bilingual `reason` and HTTPS `source`. Ordinary arrivals
  start at Day 1. Declaration date and first itinerary date must match.

### Operator commands

These are documented agent workflows, not new executable commands:

- **REFRESH!** Read Registry/schema and every registered Sheet afresh; compare with
  the trusted baseline, validate, test and follow the existing release workflow.
  Stop on missing access, destructive differences or validation failures.
- **AUDIT!** Read and compare current data; report preservation, booking, walking,
  closure, source, image and document gaps. Do not infer missing confirmations.
- **DEPLOY!** Test the reviewed commit, obtain fresh Sheet and audience evidence,
  verify rollback and publish to the existing Sites project only.
- **LEARN!** Save the exact standing rule and exceptions in repository instructions;
  separately report whether the external travel plugin was updated.

## Compact rows

Keep icons and disclosure indicators beside their labels in one row. Apply
`compact-row` to icon-bearing disclosures and map actions, give icons a reserved
slot, and let only the text wrap when space runs out. Keep hotel labels to the
brand and the outlet identifier. Use a bilingual `displayName` in `Website Data` when
the full stay name is too long. Addresses and vouchers stay in the details.

`node scripts/check-trips.cjs` checks the shared row class and the 32-character
stay label limit. Preview changes at phone width to catch wrapping and overlap.

### Copyable addresses

Render each visible address with `copyableAddress`. Display the copy icon immediately beside that address and copy exactly the text shown. When both languages are displayed, give each its own button. Keep address values structured in the Sheets where possible, and extend the address-rendering checks when adding a new address surface.

### Historical weather fallback

Weather locations and fallback hourly readings come from the trip's `Website Data` tab. The `weatherHistory` row in L:M contains 24 local-hour temperatures per date, with the source and reference seasons. The importer includes that row in the published data. A page reload reads the latest published build. A Sheet edit requires importing and publishing to reach that build.

After changing dates or weather locations, import the itinerary and run `node scripts/refresh-weather-history.cjs`. It prints a fresh JSON value per trip for the Sheet's `weatherHistory` row. Save those values in each Sheet and import again before publishing.

Flight UI follows the [enforced flight widget standard](../docs/flight-widget-standard.md)
for every trip and carrier. The existing Node 24 renderer suite tests all eight
combinations of missing/present seats, cabins and tickets, shared-component
delegation and both languages/views; GitHub Actions runs the same suite.

The About view includes the [completed-travel atlas](../docs/travel-atlas.md).
Its self-hosted English/Chinese, light/dark SVG artwork and generated count
summary live in `dist/images/travel-history/`. Ship the complete asset directory
with the renderer. This is derived artwork from the approved travel-history
list; it does not modify trip Sheets or automatically mark future trips visited.

Design research and enforcement are documented in [design quality](../docs/design-quality.md).
Run `node scripts/check-design.cjs` for shared source contracts; the full Node 24
suite and release checker also enforce them. `scripts/audit-rendered-ui.cjs`
exports a read-only audit for an approved browser's current rendered state.
Source contracts, DOM-stub tests and palette arithmetic do not establish browser
layout, keyboard behavior, complete accessibility or visual quality.

For a full hotel-to-hotel/airport itinerary audit, follow
[the day-flow review](../docs/itinerary-flow-review.md). Run
`node scripts/audit-itinerary-flow.cjs /private/path/imported-trips.json` for
read-only meal, anchor, optional-branch and junction evidence. The existing trip
validator summarizes review counts; these are planning observations, not verified
navigation or a completeness certificate. Keep actual trip reviews private.

### Complete day timing and review gallery

Follow [the day timeline standard](../docs/day-timeline-standard.md) for prepared
activity durations, journey starts, meal times and final hotel arrival. The
trip-wide `overview.timelineTiming: "planned"` policy is checked during import,
export and generated-trip validation, including newly added dates/cards.
`route.stops[].timing` contains `{start, minutes}`; `meal` classifies existing meal
stops. `journey[].meals[]` adds a timed meal before/after the journey card without
duplicating an existing activity. All new objects remain strict and participate
in preservation. These fields require documenting in the shared Website Schema
when its workbook is accessible; never claim that synchronization has completed
without a verified write.

Use `scripts/preview-day-standard.cjs` with a private dataset for a local review
of all days through the shared app. Keep the generated gallery private and serve
only on loopback. An approved browser review remains required for publication.

Daily-topic schema documentation follow-up: append `placeGuide.shortName` (optional English/Chinese pair, maximum 16/4 Unicode code points; concise button label only, preserve full name/content) to the shared Website Schema when access is restored. Do not overwrite existing definitions. Current shared-workbook read returns `notFound`; no shared documentation cells changed for this feature.

Shared Website Schema documentation pending access: append guide `icon` (optional enum of the shared topic icon keys above, book fallback for legacy records; source-selected, same in both languages/themes, strict unknown icon rejection). No shared documentation cell changed while the workbook remains inaccessible.

Use `globe` for geography topics (cities, regions, islands and geographic features); keep topic-specific transport, food, culture and craft icons for those subjects. Append the globe option to the pending shared icon documentation when workbook access is restored.

### Required attraction photos

Follow [the attraction photo standard](../docs/attraction-photo-standard.md). Enable `overview.attractionPhotos: "required"` in every trip. Set a stop’s `photo` to its primary stored image key and `photoRequired: true` for major experiences classified as Food. Y:AB stores image mappings and bilingual alt; AE:AF stores attribution/source. Import/export validate coverage; release checks require the policy and stored raster files. Existing gallery/images fallback stays supported. Expanded-only highlights do not fulfil collapsed-card coverage.

### Booking sections and source links

All trips use [Option B](../docs/booking-tab-standard.md): Flights, Accommodation,
Transport, and Activities & dining in native category disclosures. Set
`bookingChecklist.recordLinks: "required"`; active flight/hotel checklist items
have a `record` object linking `{kind:"flight",date,number}` or
`{kind:"stay",date,stay}` to existing data. Dates must agree; stay dates are the
first overnight in the consecutive period. Source links merge presentation, not
records. Unknown/ambiguous links block validation; an absent policy blocks release
when active flight/hotel requirements exist. Keep cancelled history and all notes.
See the standard for status/count/filter semantics and review routes.

## Optional shared quiz progress and results

See [quiz-results sync](../docs/quiz-results-sync.md) for the reviewed Apps Script
service, fixed Quiz Results!A1:K1 headers, one-time Google-owner setup, strict
source field and live transport/release gates. The sole new optional source field
is overview.quiz.sync = {endpoint}, with a verified
https://script.google.com/macros/s/<deployment-id>/exec URL. No tokens, secrets,
additional settings or placeholder URLs. Participants and quiz/question IDs must
be at most 80 characters; device remains local-only. Without the field, all
existing local-only behaviour remains. Shared scores are server-calculated,
acknowledged summaries, not client-claimed totals. No itinerary/booking/finance
writes or score export is permitted. Shared schema documentation must be appended
and reread when access is restored; code tests do not establish deployment.

## Owner scheduling editor

See [owner scheduling](../docs/schedule-editor.md) for the separately authenticated Google editor, build/setup instructions, optional `overview.scheduleEditor: {endpoint}` launch setting, request-only write scope and constraint review. Names and information remain read-only; dates/times of individual existing stops can be requested. Requests are not applied itineraries. No current endpoint has been activated by this implementation; do not put placeholders or owner account details into Website Data. Shared Schema documentation is pending access; no documentation cells were changed.


## Dinner option votes

Prepared dinner restaurant groups support one reversible vote per prepared traveller. Without a deployed `overview.dinnerVoting.endpoint`, results are clearly browser-local. The optional separate Apps Script service writes only Dinner Votes in existing trip workbooks, never Website Data, bookings, finance or quiz results. Follow [setup, privacy and activation](../docs/dinner-voting.md). No shared activation or publication follows from a code change alone.

### Optional automatic trip data

`overview.dataFeed: {endpoint}` accepts only a stable Google Apps Script HTTPS
`/exec` URL. The separate read-only service and browser refresh are implemented
but require real activation; see [setup and recovery](../docs/trip-data-feed.md).
Unknown fields remain errors. The source-only `itineraryRules.scheduling` object
is described in the [constraint contract](../docs/scheduling-constraint-contract.md);
it is validated before export omission and retained in full-source preservation.
It does not enable direct writes, live skips or automatic day moves by itself.
