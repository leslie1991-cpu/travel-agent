# About-page travel atlas

The About view displays an original, self-hosted SVG of completed travel supplied
by Leslie. It is shared site artwork, not another itinerary database. The trip
Sheets, finance query, Registry and existing data import/export remain unchanged.
Planned trips and wishlist entries must never be added automatically.

## Design and geography

The vintage-atlas treatment uses warm parchment, subtle vector paper grain,
neutral land, fine boundaries and a quiet compass rose. Dark artwork uses warm
charcoal with parchment ink. Cartographic labels inside the artwork use serif
type; application UI retains the system sans stack. Countries are never shaded
as visited. Each deduplicated completed place gets a dot at its individually
sourced coordinate, regardless of country-label availability or label collisions.
No country-label point may stand in for a place. Nearby dots may overlap at world
scale; the full-size vector remains zoomable and its accessible inventory retains
all places. Do not shift dots away from their locations to make them appear separate.

City/town coordinates represent the locality, not a particular visited building.
Regional entries such as Alaska, Bali, Penang and Santorini use explicitly labelled
regional reference points. Landmarks use their own coordinates. The private
normalization input records the coordinate source and place type for every row;
missing/invalid/unsourced coordinates and conflicting duplicates block generation.
The generated SVG records each marker's place, country grouping, coordinate source
and type. GeoNames coordinates are attributed under CC BY 4.0; Wikidata coordinates
are CC0. Country geography remains Natural Earth public domain.

This is original artwork, without copying proprietary branding or artwork. English
and Chinese assets share identical place points, geography and counts. Website
headings, links and language/theme controls remain live HTML. A compact full-size
link opens the vector artwork. The About view crops the poster's miniature counters
and renders the same totals as readable HTML at phone widths. The generated
`summary.json` contains only three derived counts, not an editable travel source.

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
Place markers never imply that an entire mainland or its overseas territories
were visited. Country boundaries are context only. Geography follows Natural Earth's cartographic units;
the count follows the supplied country/region grouping and is not a claim about
sovereignty. Places include regions such as Alaska, not only cities.

## Updating the artwork

Keep the user's original list, normalized input and downloaded geography private.
Prefer the existing completed-travel source when available; the approved pasted
list is the source for this edition. Do not create another editable history store
or change trip data to produce the artwork. Normalize obvious spelling mistakes
in a private working input; do not silently substitute ambiguous places.

With a private TSV containing `City`, `Country`, `Latitude`, `Longitude`,
`Coordinate source` and `Place type` headers. Coordinates must be reviewed against
GeoNames or Wikidata; record their stable HTTPS record URL in Coordinate source.
Place type is `locality`, `region` or `landmark`. Do not substitute a nearby town
or guess ambiguous locations. Coordinate enrichment is a private build input,
not another editable trip/history database:

```sh
node website/scripts/create-travel-atlas.cjs \
  /private/completed-visits-geolocated.tsv /private/countries.geojson \
  website/dist/images/travel-history
node website/scripts/test-website.cjs
```

The generator is offline, dependency-free and deterministic. It rejects unknown
countries and incomplete rows, skips numeric spreadsheet-summary rows, and counts
repeat city/country pairs once. It never geocodes at runtime or guesses missing positions.
For this edition it excluded one stray numeric row and one repeat Frankfurt row:
**169 places, 53 countries/regions, six continents**. No future JP3/CN4 destination
was inferred as visited. Place labels are retained in the supplied language;
Chinese artwork localizes map labels and counters; supplied place names remain intact.
Every language/theme asset must contain exactly 169 unique place markers for this
edition. Synthetic tests enforce marker coverage, coordinate movement within a
country, missing/invalid coordinate rejection, duplicate conflicts and the absence
of country-level visit shading. Future editions use the current source count.

Commit only the four approved SVG assets and their generated count summary,
generator, synthetic tests and app/docs
changes. The SVG's country titles and accessibility description intentionally
contain the authorized travel history and public coordinate provenance; no booking data is used. SVGs contain no
scripts, external resources or tracking. No tile server, paid map service, image
generation credential or new runtime dependency is required.

Verify the About view at phone and desktop widths in both languages/themes before
release. Asset inspection and DOM-stub regressions do not replace browser QA.
Follow the existing PR and Sites release process; this feature does not deploy
or bypass fresh Sheets/privacy/preservation gates.

## Country drill-down

The About world map has a same-origin SVG hit layer over the original artwork.
Click or keyboard-activate a visited country to open a native modal focused on its
outline and completed places. A labelled country picker provides the same action
for small countries and touch/keyboard users. Place buttons below the map highlight
the corresponding dot and display its label; names stay readable HTML at phone
widths. Escape, close and backdrop dismissal restore focus. Both themes inherit
application colors, and country names/controls follow the selected language.
Owner-supplied place names remain intact.

The generator also emits `images/travel-history/explore.json`: versioned, derived
country paths/bounds, bilingual country names and the exact projected place points
already in the SVGs. This is a display asset, not another editable travel database.
It contains no bookings, planned destinations, finance or credentials. Regenerate
it with all four SVGs from the same private input. The client strictly checks its
shape, bounds, path syntax and identities before rendering. No external tiles,
map API, key, geocoder or new runtime dependency is needed. An unavailable or
invalid asset leaves the original static artwork and Full size action usable.

Country focus includes every recorded point, even where the source groups a place
outside the main outline (for example, a regional entry). Do not omit remote
territories/points to make a tighter crop or infer visits to unlisted neighbors.
The popup contains only the selected country's supplied places. Tests check
filtering, complete focus bounds, escaping, unknown-field rejection, place selection,
modal close/focus behavior and immutable history. Actual phone/desktop pointer,
keyboard and visual checks remain required before release.
