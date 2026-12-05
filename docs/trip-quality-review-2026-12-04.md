# Trip quality review — 4 December 2026

The review covers the shared Registry and all three current trip sources: JP3,
CN4 and the intentionally sparse PNG7. This is a quality audit and supported
repair record, not a full-integration or publication certificate.

## Evidence and boundaries

Fresh Registry and three-trip Google feeds passed strict public schema, privacy,
content-digest and catalog stability checks before and after the source repairs.
Every date was reviewed: 11 Japan days, eight China days and five Penang dates.
The bilingual VM audit covered 60 view/theme round trips; this does not establish
rendered geometry or real browser interactions.

Fresh Google XLSX exports supplied all 65 tabs across Registry, Japan and China.
Their 1,828 formula cells had no cached error values. Formula definitions and
cached results stayed identical across the repairs. Existing active functional
tabs contain 104 labelled sections per Japan/China workbook. All 24,850 occupied
cells checked against the existing functional-table/Registry formatting policy
matched after two narrow fixes. No columns are frozen. All 46 safe Mandarin
column groups in Japan/China are outlined and hidden. Registry's three Mandarin
groups exist; the Users group is currently expanded and was preserved as the
owner's current view. Supporting finance/history tabs were inspected for errors
and structure, not indiscriminately reformatted.

PNG7's private workbook cannot currently be exported by the available connector
or owner's connected app. Its public draft feed and five-date/four-participant
projection passed; a fresh native formatting/formula audit of that private
workbook remains unverified. This is not a claim that its public feed is broken,
or a request to make the workbook public.

Managed browser policy blocks rendered UI QA. Existing watercolor files were
visually inspected locally; no browser screenshot, mobile geometry or live save
was verified. No deployment, booking, result reset or permission change occurred.

The complete Node 24 suite passed all 118 regressions. Final local Japan/China
quiz preflights matched served clients and models, catalogs, protocol and CORS;
PNG7 intentionally has no quiz service. The live quiz models/services matched,
but their client code differs from this unpublished candidate. No result writes
were performed, and these checks do not certify a real user save.

## Repairs

| Area | Repair | Verified source range or implementation |
| --- | --- | --- |
| Profiles | Menu portrait inspection now uses the explicitly selected trip's roster/images and membership, without borrowing another trip's quiz state or changing the current user. Legacy booking IDs remain isolated. | Shared renderer; bidirectional bilingual regression cases |
| Flights | Seat-popup routes now share the flight-card separator/terminal formatter. | Shared `flightRoute` formatter; renderer regressions |
| Instructions | Removed stale style-guide claims about unknown seat maps being noninteractive and obsolete menu type sizing. | Website style guide |
| Japan train note | Removed only a dangling empty source label; provisional train/time caveats retained. | `Plan!G24` |
| Japan return note | Preserved recorded Leslie confirmation/time, acknowledged other recorded passengers and incomplete ticket links. No new ticket verification claimed. | `Plan!G35`, `J35` |
| Japan Kobe lunch | Restored the source's seated-lunch meaning. | `Plan!N56:O56` |
| China evening note | Aligned obsolete 19:30 wording with the existing 20:00 hotel-arrival field; meal duration unchanged. | `Journeys!M35:N35` |
| China Fuzhou lunch | Hotel is already selected; restaurant remains unselected. | `Journeys!I87:J87` |
| Japan image alt | Reused the three prepared Chinese Kobe place labels for Chinese image descriptions. | `Media!D25:D27` |
| Registry formatting | Applied existing body typography/wrapping to newly added profile media. | `Profile media!A10:F11` |
| China formatting | Restored standard end-section band styling. | `Stays!A20:AF20` |

Full source read-back found exactly 12 intended text-cell changes, no other
cell-value changes and no formula changes. Formatting changed 14 occupied cells;
column widths, group state and freeze settings stayed unchanged.

## Artwork and widget coverage

All 37 required collapsed-card attraction photographs are available. All 46 guide
cards render three distinct photographs in the approved A layout. All 19 mapped
trip/day watercolor assets exist and were inspected as local images. Fifteen
remote image URLs returned image responses at review time; that is availability,
not an independent rights or subject verification.

China's 29 December Kinmen and 31 December Tulou days have no day watercolor
artwork, and no already-approved matching spare exists in the repository/media
mapping. Attraction photographs are not substitutes for the missing artwork.
Penang's empty days/artwork are intentional until the itinerary is prepared.

## Outstanding source and integration work

| Priority | Gap | Next supported work |
| --- | --- | --- |
| High | China still saves 1 Fuzhou / 1 Quanzhou / 5 Xiamen nights, while Leslie approved 1–2–4. | Prepare the approved 27/28 December activities, Quanzhou property/dates, journeys and booking requirements together. Do not reuse the old property's address or invent train times. |
| High | Japan has zero of 29 timed overlay cards, one of 36 journey starts, and zero of nine final hotel-arrival estimates. | Prepare full day timing and source constraints before enabling the trip-wide timing standard. |
| High | Japan lacks explicit lunches on 8, 11 and 14 March; 8 March splits into two parties. | Prepare both branches, train-day meal allocation and shopping-day lunch. Do not infer a tour/airline meal. |
| Medium | Onward flight records absent. Existing China notes identify Didi/Mimi SQ138 on 2 January and Leslie/Emily SQ142 on 14 January. | Add the former to CN4 and the latter to PNG7 after preparing complete flight records. Numbers/dates are already in `Plan!N95:O95`; times/tickets are not established by that note. |
| Medium | PNG7 Dad/Mum tickets bought on 4 December are not in the feed. | Travel Agent prepares these ticket records in PNG7. PNG7 Dad/Mum remain distinct from CN4 Didi/Mimi. |
| Medium | Five Japan passenger-flight e-ticket links absent. | Prepare authorized links in `Passengers!L11:L15`; preserve seats/cabins. Missing links do not mean missing bookings. |
| Medium | CN4 pre-trip TR427 has two missing passenger seats. | Retain Missing indicators until recorded seats exist. |
| Medium | Real-trip immediate itinerary editing remains disabled. | Complete existing source/constraint and authenticated save/read-back/browser prerequisites; review does not activate it. |
| Medium | One Japan dinner poll; no lunch polls and no China polls. | Prepare area-based reusable restaurant candidates/meal references; no fabricated choices or votes. |
| Medium | Legacy JP3/CN4 flight IDs `dad`/`mum` do not match canonical roster `didi`/`mimi`. | Prepare explicit canonical identity references; never join them to PNG7's similarly named users. |
| Medium | Seven Japan primary-photo records lack source/credit metadata (`Media!E7:F7`, `E10:F10`, `E12:F12`, `E14:F14`, `E25:F27`). | Reconcile original provenance before certifying rights; file existence is insufficient. |
| Medium | Kinmen/Tulou day artwork absent. | Create/review matching artwork, store it in GitHub, then add Sheet references. |
| Medium | Geography and excursion facts remain uncertain. | Retain Kinmen ferry/check-in/driver, Tulou cluster/route, Gulangyu branch and lunch-origin caveats pending source verification. |
| Review | Japan Uji's 07:00 start conflicts with comfortable-start wording after late arrival; split-party regroup and boundary-day meals remain unprepared. | Resolve travel planning intent and source evidence; no silent timing changes. |
| Verification | PNG7 native workbook inspection and browser UI/real-save verification incomplete. | Use authorized access and permitted browser checks before claiming all workbooks/UX fully certified. |

Private reports retain the per-date matrix, exact source paths, audit outputs and
before/after comparisons outside Git. Do not publish raw Sheet exports or ticket
information. Follow the source ownership and publication gates in AGENTS.md.
