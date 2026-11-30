# Travel site data

Follow [STYLE-GUIDE.md](STYLE-GUIDE.md) when changing the renderer or designing site components.

- For every new site feature, put trip-specific content and settings in the trip's Google Sheet under `Website Data`. Use the Trip Registry for trip registration and site-wide trip metadata. Keep the shared renderer generic.
- Keep image files in site storage. Put their paths and bilingual alt text in `Website Data`.
- Keep the [shared Website Schema](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit#gid=786202617) and automated schema current when adding a feature. Run `node scripts/prepare-release.cjs` as the publish packaging preflight, using direct Google Sheets access or two fresh independent connector reads as documented in README.md.

## Compact mobile rows

- Keep overview metadata on a single line at phone widths. Reserve space for the night count, payment status, and temperature, and let the hotel name shorten or truncate before any of those fields wraps. Verify both trips at a narrow phone width before publishing overview layout changes.
