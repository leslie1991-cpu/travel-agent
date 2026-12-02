# Travel site data

Follow [STYLE-GUIDE.md](STYLE-GUIDE.md) when changing the renderer or designing site components.
Read [design quality](../docs/design-quality.md) for the research and enforcement
boundaries. The Node suite and release checker enforce source design contracts;
actual browser geometry, bilingual layout and visual review remain required.

- For every new site feature, put trip-specific content and settings in the trip's Google Sheet under `Website Data`. Use the Trip Registry for trip registration and site-wide trip metadata. Keep the shared renderer generic.
- Keep image files in site storage. Put their paths and bilingual alt text in `Website Data`.
- Keep the [shared Website Schema](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=786202617) and automated schema current when adding a feature. Run `node scripts/prepare-release.cjs` as the publish packaging preflight, using direct Google Sheets access or two fresh independent connector reads as documented in README.md.

## Compact mobile rows

- Overview hotel metadata contains only the bed icon, shortened hotel name, current/total night count with a night label, and available destination temperature, all on one line. Omit payment, shortlist and confirmation/pending labels, including status suffixes embedded in display names. Reserve count and temperature space; truncate only the hotel name. Keep booking/payment states in the expanded hotel card and preserve source records. Verify both trips at a narrow phone width before publication.

## Optional shared quiz results

Follow [quiz results sync](../docs/quiz-results-sync.md). Only the fixed Quiz Results
tab is writable through the reviewed Apps Script service. Keep Website Data,
bookings, finance and documents read-only from the browser. Optional
overview.quiz.sync.endpoint is a real, verified deployment URL, never a token or
a placeholder. Do not claim activation before actual Google deployment and
CORS/CSP plus two-browser write/read-back tests. Keep local-only fallback and
strict schema/privacy/preservation gates.
