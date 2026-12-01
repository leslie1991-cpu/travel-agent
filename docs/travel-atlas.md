# About-page travel atlas

The About view displays an original, self-hosted SVG of completed travel supplied
by Leslie. It is shared site artwork, not another itinerary database. The trip
Sheets, finance query, Registry and existing data import/export remain unchanged.
Planned trips and wishlist entries must never be added automatically.

## Design and geography

The original vintage-atlas treatment uses warm parchment, subtle vector paper
grain, muted sage/taupe visited countries, fine boundaries and a quiet compass
rose. Dark artwork uses warm charcoal with parchment ink. Cartographic labels
inside the artwork use serif type; application UI retains the system sans stack.
Country labels use Natural Earth's label points, with collision suppression;
small pin accents identify selected visited countries/regions, **not exact city
locations**. Shading and the accessible inventory retain every supplied visit,
even where a pin or label is omitted to avoid clutter. No geocoding is inferred.
This is an original interpretation of the supplied vintage-map reference, without
copying its branding, emblem or proprietary map artwork. English and Chinese assets
share identical geography and counts. Website headings, links and the language
and theme controls remain live HTML. A compact full-size link opens the vector
artwork; individual country titles include the supplied places. The About view
crops the poster's miniature counters and renders the same totals as readable
HTML at phone widths. A tiny generated `summary.json` accompanies the artwork;
it contains only three derived counts and is not an editable travel-data source.

Research references:

- [Conquest Maps](https://www.conquestmaps.com/collections/world-push-pin-travel-maps):
  restrained neutral land and a clear distinction for visited locations.
- [Mapiful](https://support.mapiful.com/hc/en-us/articles/360014875440-Can-I-create-a-world-map):
  uncluttered map-poster composition and quiet supporting typography.
- [Equal Earth / PROJ](https://proj.org/en/stable/operations/projections/eqearth.html):
  a rounded equal-area world projection. Area is preserved; shape, angle and
  distance are not. The atlas is not a navigation map.
- [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/):
  public-domain geographic data. Commercial reference artwork was not copied.

The pinned geography is Natural Earth **5.1.2**, **1:50m Admin 0 countries**:

`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson`

SHA-256: `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb`.
The generator projects the real polygons and simplifies them in display pixels.
Separate territories are shaded only when listed explicitly or represented by
the supplied country/region entry; visiting a mainland does not mark every
overseas territory visited. Geography follows Natural Earth's cartographic units;
the count follows the supplied country/region grouping and is not a claim about
sovereignty. Places include regions such as Alaska, not only cities.

## Updating the artwork

Keep the user's original list, normalized input and downloaded geography private.
Prefer the existing completed-travel source when available; the approved pasted
list is the source for this edition. Do not create another editable history store
or change trip data to produce the artwork. Normalize obvious spelling mistakes
in a private working input; do not silently substitute ambiguous places.

With a private TSV containing `City` and `Country` headers:

```sh
node website/scripts/create-travel-atlas.cjs \
  /private/completed-visits.tsv /private/countries.geojson \
  website/dist/images/travel-history
node website/scripts/test-website.cjs
```

The generator is offline, dependency-free and deterministic. It rejects unknown
countries and incomplete rows, skips numeric spreadsheet-summary rows, and counts
repeat city/country pairs once. It does not geocode or guess city positions.
For this edition it excluded one stray numeric row and one repeat Frankfurt row:
**169 places, 53 countries/regions, six continents**. No future JP3/CN4 destination
was inferred as visited. Place labels are retained in the supplied language;
Chinese artwork localizes map labels and counters.

Commit only the four approved SVG assets and their generated count summary,
generator, synthetic tests and app/docs
changes. The SVG's country titles and accessibility description intentionally
contain the authorized travel history; no booking data is used. SVGs contain no
scripts, external resources or tracking. No tile server, paid map service, image
generation credential or new runtime dependency is required.

Verify the About view at phone and desktop widths in both languages/themes before
release. Asset inspection and DOM-stub regressions do not replace browser QA.
Follow the existing PR and Sites release process; this feature does not deploy
or bypass fresh Sheets/privacy/preservation gates.
