<!-- Scope: website development; repository-wide rules remain in ../AGENTS.md. -->
# Travel site data

Follow [STYLE-GUIDE.md](STYLE-GUIDE.md) when changing the renderer or designing site components.
Read [design quality](../docs/design-quality.md) for the research and enforcement
boundaries. The Node suite and release checker enforce source design contracts;
actual browser geometry, bilingual layout and visual review remain required.

- For every new site feature, put trip-specific content and settings in the trip's authoritative Google Sheet format: production `Website Data`, or the reviewed normalized dummy table contract. Do not create competing editable sources. Use the Trip Registry for trip registration and site-wide trip metadata. Keep the shared renderer generic.
- The authorized [workbook redesign](../docs/workbook-redesign.md) is the target for subsequent integration. Current production still reads Website Data; Prototype-prefixed tabs are excluded. Change the production source format only through the documented single-authority reader/writer cutover and preservation gates.
- Keep image files in site storage. Put their paths and bilingual alt text in the authoritative trip source format.
- Keep the [shared Website Schema](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=786202617) and automated schema current when adding a feature. Run `node scripts/prepare-release.cjs` as the publish packaging preflight, using direct Google Sheets access or two fresh independent connector reads as documented in README.md.

## Compact mobile rows

- Overview hotel metadata contains only the bed icon, shortened hotel name, current/total night count with a night label, and available destination temperature, all on one line. Omit payment, shortlist and confirmation/pending labels, including status suffixes embedded in display names. Reserve count and temperature space; truncate only the hotel name. Keep booking/payment states in the expanded hotel card and preserve source records. Verify both trips at a narrow phone width before publication.

## Optional shared quiz results

Follow [quiz results sync](../docs/quiz-results-sync.md). Only the fixed Quiz Results
tab is writable through the quiz Apps Script service. Other services retain their
separate [write boundaries](../docs/instruction-authority.md#website-write-boundaries). Keep Website Data,
bookings, finance and documents read-only from the browser. Optional
overview.quiz.sync.endpoint is a real, verified deployment URL, never a token or
a placeholder. Do not claim activation before actual Google deployment and
CORS/CSP plus two-browser write/read-back tests. Keep local-only fallback and
strict schema/privacy/preservation gates.

## Default owner scheduling requests

Follow [owner scheduling](../docs/schedule-editor.md). The authorized scope is individual stops' dates and times, with constraints; names and information remain read-only. The default separate Google-authenticated owner service may write pending requests only to Schedule Requests in the existing registered workbook, never Website Data, bookings or finance. Strict source/request validation, fixed-flight locks, conflict checks and constraint review precede any actual source merge. Requests stay pending until opening hours, fixed bookings, journeys, meals and hotel/airport endpoints are reviewed and the source update reread and validated. Keep quiz sync separate. No automatic live publication.

## Dinner voting

Follow [dinner voting](../docs/dinner-voting.md). Reuse prepared dinner choices and
participants. Local votes stay browser-local; optional `overview.dinnerVoting`
uses a separately deployed service writing only Dinner Votes in existing trip
workbooks. Keep quiz/owner-editor scopes unchanged. Preserve content, strict
schema/privacy, source-set identity, acknowledged counts and conflict checks.
Report Google activation and actual browser QA separately from synthetic tests.

Prepared lunch polls reuse the shared Food choices component and retained lunch
stop. Follow the lunch extension in ../docs/dinner-voting.md: optional
overview.lunchVoting uses a separate fixed Lunch Votes writer/profile of the
same service source. Keep dinner headers/history/default configuration intact;
meal identity isolates browser state, DOM controls, fingerprints and retries.
Votes remain preferences, never bookings or itinerary edits. Do not enable a
service or populate real-trip alternatives without prepared source and actual
deployment/browser verification.

## Optional coordinated same-day saves

The latest authorized build adds a separate, disabled immediate mode described
in [scheduling transactions](../docs/scheduling-transactions.md). Its normalized
adapter writes same-day clocks, schedules and existing bound journey/return
clocks together. The optional flexible adapter additionally applies retained skips/restores,
reorder and day moves when the exact source-prepared replacement-route contract
is present; see ../docs/scheduling-flexible-source.md. Real trip structural
integration remains blocked; never delete unsupported source content to activate. Preserve
the default queue mode until genuine trip readiness and Google/browser activation
pass. Both Google identities are checked per RPC; a profile is never permission.
All app/Sheet scheduling controls must use the same coordinator. Protected tabs
and a script lock do not make concurrent raw owner grid edits safe; use explicit
maintenance mode. Never reset history or accept browser-supplied inverses.
