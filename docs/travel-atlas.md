# About-page travel atlas

The About view displays an original, self-hosted SVG of completed travel supplied
by Leslie. It is shared site artwork, not another itinerary database. The trip
Sheets, finance query, Registry and existing data import/export remain unchanged.
Planned trips and wishlist entries must never be added automatically.

## Design and geography

Use the same clean north-up visual language as the country popup: blue water,
quiet green land, fine national/subdivision boundaries, green visit markers and
the shared system sans-serif stack. Dark mode uses muted blue water, dark green
land and readable light labels/markers. Omit parchment gradients, paper grain
and serif map type. Preserve the improved world framing and Web Mercator
geometry; country popups retain their local north-up projection. Both remain
north-up without stretching geography. Display granularity follows
the owner's supplied entry. Cities/towns and landmarks use individual pins.
Explicit states, regions and islands use their actual sourced boundaries;
explicit country-level entries may fill that country. A city visit never implies
that its whole state or country was visited. No country-label point may stand in
for a place. Nearby city dots may overlap at world scale; retain every supplied
entry and never shift or silently replace one to simplify the artwork.

Regional entries normally shade the supplied area; “Anchorage, Alaska” marks
Anchorage only. Alaska and Penang now use normal points by Leslie’s display
preference; their sources still retain the matching state boundaries. “George Town, Penang, Malaysia” marks George Town only. Parent names locate/group a city and
do not add broader visits. If both a state and a city are explicitly supplied,
retain both records and their distinct display scopes. Marking an area indicates
the supplied geographic level, not a claim of visiting every place within it.

The current regional entries are Alaska and Penang (states), and Bali and
Santorini (islands). Alaska and Penang use the explicit point-display exception
below; Bali and Santorini retain their sourced boundary rendering. Reference coordinates
remain the original regional locations, never invented city visits.
The private input records coordinate provenance/type and a separate matched
boundary input records place, country grouping, source and level. Missing or
conflicting regional boundaries block generation. Do not substitute a larger
administrative area for an island or guess a region from a city name.
GeoNames coordinates are CC BY 4.0; Wikidata coordinates are CC0. Natural Earth
country/state/island geometry is public domain.

This is original artwork, without copying proprietary branding or artwork. English
and Chinese assets share identical place points, geography and counts. Website
headings, links and language/theme controls remain live HTML. A compact full-size
link opens the same tightly framed vector artwork as the overview. The About view uses a separately generated,
tightly framed overview and renders the same totals as readable HTML at phone
widths. The overview removes the large compass, ocean labels and baked-in counters,
trims empty Pacific margins to a small eight-unit safety inset and keeps useful nonpolar context and every recorded extent. Its
2:1 canvas expands to contain every recorded point and complete shaded area;
it never stretches the projection or drops outlying visits to fit. Some unvisited
geography at the outer Pacific edges lies outside this focused view; Full size
retains every supplied visit using the same focused frame. The original decorative
posters remain available as archived assets but are no longer linked by the app. The generated
`summary.json` contains only three derived counts, not an editable travel source.

Research references:

- [Conquest Maps](https://www.conquestmaps.com/collections/world-push-pin-travel-maps):
  restrained neutral land and a clear distinction for visited locations.
- [Mapiful](https://support.mapiful.com/hc/en-us/articles/360014875440-Can-I-create-a-world-map):
  uncluttered map-poster composition and quiet supporting typography.
- [Web Mercator / PROJ](https://proj.org/en/stable/operations/projections/webmerc.html):
  the familiar Google Maps projection, with straight meridians/parallels and
  increasing latitude scale toward the poles. The atlas is not a navigation map.
- [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/):
  public-domain geographic data. Commercial reference artwork was not copied.

The pinned geography is Natural Earth **5.1.2**, **1:50m Admin 0 countries**:

`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson`

SHA-256: `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb`.
The generator projects the real polygons and simplifies them in display pixels.
City pins never imply that an entire mainland or its overseas territories
were visited. Country boundaries provide context unless an explicit country-level
entry authorizes country shading. Geography follows Natural Earth's cartographic units;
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
Place type is `locality`, `region`, `landmark` or `country`. Do not substitute a nearby town
or guess ambiguous locations. Coordinate enrichment is a private build input,
not another editable trip/history database:

```sh
node website/scripts/create-travel-atlas.cjs \
  /private/completed-visits-geolocated.tsv /private/countries.geojson \
  website/dist/images/travel-history /private/visit-areas.geojson
node website/scripts/test-website.cjs
```

The generator is offline, dependency-free and deterministic. It rejects unknown
countries and incomplete rows, skips numeric spreadsheet-summary rows, and counts
repeat city/country pairs once. It never geocodes at runtime or guesses missing positions.
For this edition it excluded one stray numeric row and one repeat Frankfurt row:
**169 places, 53 countries/regions, six continents**. No future JP3/CN4 destination
was inferred as visited. Place labels are retained in the supplied language;
Chinese artwork localizes map labels and counters; supplied place names remain intact.
Every language/theme asset must represent exactly 169 unique place entries for this
edition. Synthetic tests enforce marker coverage, coordinate movement within a
country, missing/invalid coordinate rejection, duplicate conflicts and the absence
of broader visit shading inferred from a city. Future editions use the current source count.

Commit only the four poster SVGs, four focused overview SVGs and their generated count summary,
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
outline and completed places, with muted neighbouring geography filling the
surrounding map frame. The selected country keeps the stronger accent outline;
context boundaries are decorative and do not imply completed visits. A labelled country picker provides the same action
for small countries and touch/keyboard users. Place buttons below the map highlight
the corresponding pin or area and display its label; names stay readable HTML at phone
widths. Escape, close and backdrop dismissal restore focus. Both themes inherit
application colors, and country names/controls follow the selected language.
Owner-supplied place names remain intact.

The generator also emits `images/travel-history/explore.json`: versioned, derived
country paths/bounds, bilingual country names, the exact projected place points
and explicit area paths/bounds/levels/sources already in the SVGs. Version 3
also requires `worldViewBox`, shared exactly by the overview artwork and its
interactive hit layer, at the same 2:1 aspect ratio. Validate that it contains
every supplied point and full area; reject stale/mismatched viewports rather
than shifting click targets or hiding visits. The display format still
requires `area: null` for city/landmark points and a complete sourced area for
regional/country entries; old or inconsistent display data fails closed. This is a display asset, not another editable travel database.
It contains no bookings, planned destinations, finance or credentials. Regenerate
it with all eight SVGs from the same private input. The client strictly checks its
shape, bounds, path syntax and identities before rendering. No external tiles,
map API, key, geocoder or new runtime dependency is needed. An unavailable or
invalid asset leaves the original static artwork and Full size action usable.

Country framing is automatic: open with the main land group and all recorded
visits, including detached domestic regions such as Alaska in the USA. Exclude
unvisited remote islands from this opening extent. Fit the selected place when
it changes. A distant locality focuses its own land group;
selecting a supplied region fits its complete sourced boundary. Keep every place
in the list and disclose records beyond the current frame. Do not show Focused
map / All areas mode buttons. Never remove remote territories, points or area
components from the data, or infer unlisted visits. The internal complete-extent
geometry remains available to preservation checks.
The popup's pins, selected labels and place buttons contain only the selected
country's supplied places. Neighbouring land uses the existing validated country
paths, drawn first beneath the selected outline and clipped to the selected
focus frame. Neighbouring geography never expands the frame, changes counts or
adds visit markers or place controls. Apply the same treatment to every country
and both themes; no additional data source or map service is needed. Tests check
filtering, complete focus bounds, escaping, unknown-field rejection, place selection,
modal close/focus behavior and immutable history. Actual phone/desktop pointer,
keyboard and visual checks remain required before release.

## Boundary provenance and build contract

Private `visit-areas.geojson` is a FeatureCollection. Each regional feature has
exact matching `properties.place`, `properties.country` (the source country code),
`properties.level` (`state`, `island` or `region`) and an HTTPS `properties.source`,
plus Polygon/MultiPolygon geometry. Match state boundaries by their stable code;
never choose a boundary merely because it has a similar name. Duplicate,
unmatched and missing boundaries stop the build. Country-level entries derive
the explicitly requested country outline. City-only records always have no area.
Preserve the original travel list; boundaries are private build enrichment.

For this edition, state polygons come from Natural Earth 5.1.2 1:10m
`ne_10m_admin_1_states_provinces.geojson` (US-AK and MY-07). Island polygons come
from the corresponding country geometry in 1:10m `ne_10m_admin_0_countries.geojson`,
selecting the single land component containing each verified island reference
coordinate; this does not shade the larger province or neighboring islands.
Both downloads use the pinned v5.1.2 Natural Earth repository. No raw gazetteer,
boundary download, normalized list or real trip snapshot is committed.

### Dispersed-country framing

The opening country view includes every recorded domestic visit and its land
group; Alaska must be visible when opening the USA. Selecting a place then uses
the largest connected group of projected land components for a mainland place, its actual land group for a remote locality, or the complete
sourced area for a regional entry. It does not stretch or relocate geography.
Selecting another place updates the frame automatically; retain selected-place
focus, every place button/count and neighbour context. No manual framing modes.
Synthetic tests must cover all-visit opening bounds (including point-display
regions), exclusion of unvisited remote islands, readable mainland framing, remote-place selection,
complete regional extents and return to the mainland through a place selection.
Real-browser geometry and keyboard review remain required.

Place buttons show the supplied name without an administrative-type suffix
(for example state or island). This display simplification does not change
regional area shading, city pins, geographic scope or source records.

### Explicit regional marker preference

Leslie requested that Penang behave like Johor Bahru or Ipoh: one normal dot,
no shaded region and no administrative suffix. This supersedes the earlier
Penang shading example. Alaska now uses the same point-display exception,
replacing its previous shaded-state rendering. Preserve each region’s name,
existing reference coordinate, regional kind and sourced boundary;
do not replace it with an invented city.

The private normalized input accepts optional `Map display` = `point` only for
a regional entry explicitly authorized to use a marker. Derived display data
retains that region’s required complete `area` and adds optional `display: "point"`.
Strict validation rejects other display values, nonregional overrides, missing
provenance and unknown fields. The shared static generator, world hit layer and
country popup render its normal marker, selection ring and plain name. All other
regions keep their boundaries. Do not make a trip/country/place-specific renderer
branch. Rebuild all eight artwork variants and explore.json from the same input.

### Conventional country maps

Country popups use a conventional north-up local equirectangular projection,
centred on the selected country’s main land group with horizontal scaling at
its central latitude. Do not reuse world-atlas pixels for these
views: it skews distant countries such as Australia. All land, neighbouring
context, regional highlights and city points must use the same transform.
Longitude wrapping keeps rings continuous at the dateline; the existing focused
and complete-area controls retain remote places. The world poster and its
interactive layer use the same Web Mercator world projection.

Optional detailed geography is generated from the same pinned Natural Earth
country source, the existing sourced regional boundaries and 5.1.2 1:10m admin-1
geometry. Pass the private admin-1 file as the fifth generator argument after
the private regional boundary file. Derived countries include geographic paths,
bounds and named divisions; places include original geographic points and area
geometry. The strict client accepts only these known fields and requires a
complete matching geographic dataset; no partial or unknown fields. No raw
GeoJSON, private travel input, tile provider, API key or itinerary data is added.

Use a quiet blue sea, a stronger country outline, fine state/province boundaries
and a restrained set of sourced labels. Preserve proper name capitalization
without forced uppercase. Unnamed source fragments supply no invented label.
The selected place label stays above context; all original place controls remain.
Cache derived country projections, fetch details only when opening About, and
keep the display asset below the reviewed 3 MB budget. Actual mobile/desktop
label collision and visual checks remain required.


### Visited-place labels

Country maps show names above or beside visited points when space permits. Lay out labels using measured screen-pixel dimensions at the current viewport, avoiding other labels and marker dots; recalculate after selection, framing changes and resizing. Keep the selected place named, then prioritize prepared major-place preferences and source order. Suppress lower-priority names in crowded areas while retaining every clickable dot and place button. Background state/province names yield to visited-place labels. Do not add visits, rename cities as whole regions or infer popularity from source order. The private atlas input may provide optional `Label priority` (integer 1–9, lower first), exported only as strict optional `labelPriority` display metadata. This is a display preference, not a population claim. Preserve all names, coordinates, areas, provenance and counts. Actual browser label collisions and mobile geometry still require visual review.


### Google Maps-style world projection

Leslie clarified that the world should use the familiar projection seen in
Google Maps. Use Web Mercator (EPSG:3857), not Plate carrée or a rounded
projection. Longitudes remain straight vertical meridians and latitudes are
straight horizontal parallels with increasing spacing toward the poles. Apply
the standard finite +/-85.05112878-degree rendering limit while preserving
original geographic coordinates in the source/provenance data.

Generate land, supplied regional areas, dots, grid and hit targets together.
Use the focused 2:1 frame and identical Full size artwork; fit all eight assets
without stretching geometry. Limit unvisited polar context to 72° north and
58° south; expand beyond these context limits for every supplied point and
complete region. The legacy poster fits the same map uniformly inside its
panel, retaining all visits. Fill the actual viewport and preserve readable
labels in both themes. No Google tile service, API key or new dependency is
introduced; this is the projection used by Google Maps, not its basemap.

Preserve identities, source geographic coordinates, region provenance, counts,
marker preferences, label priorities and local country-detail geometry. Country
popups retain their existing local north-up transform. Test known Mercator
coordinates, polar finiteness, straight lines, every shipped marker, complete
visit extents and image/hit alignment. Actual browser review remains required.


### State and province boundaries

The world overview and Full size artwork include a quiet admin-1 boundary layer
from the existing pinned Natural Earth source. Draw only edges shared by distinct
units inside the same country; exclude coastlines, international edges, repeated
rings and dateline-spanning segments. Merge connected edges before subpixel
world-scale simplification. Keep national borders stronger, state/province lines
light, and visited regions/dots/labels above them. This context never adds visits
or changes their geographic scope. Country popups retain their existing detailed
boundaries and measured labels. Generate English/Chinese light/dark artwork
together; do not add state labels to the crowded world overview.

Keep original base artwork below 450 KB, added global boundary paths below
300 KB, combined self-contained SVG below 750 KB and gzip transfer below 250 KB.
These are separate budgets for the explicitly added boundary layer; retain the
existing 3 MB deferred country-data ceiling and all preservation/privacy checks.
Keep raw geographic inputs private. Browser responsive/interaction QA remains
separate from static artwork inspection and synthetic geometry tests.


### Country label collisions

Measured collision layout applies to state/province names as well as visited
place names. Keep existing region-area ordering so larger regions get first
choice. A background name must fit within 90% of its region's projected bounding
box and the map's inset, and avoid earlier accepted region names, visited-place
labels and dots. Hide tiny-territory or crowded names instead of shrinking the
font or overlapping neighbouring states. Keep their boundaries and source names
unchanged. Reconsider all candidates after selection, framing or viewport resize;
initially hide background names until measured. This rule applies equally in both
languages. Browser geometry remains a separate check.

Keep the overview artwork URLs and explore.json on the same explicit asset
revision when replacing map geometry. This refreshes cached curved artwork and
its hit layer together. Both language/theme previews and Full size use that
revision; do not mix projections between the image and clickable overlay.

Show a state/province name only when its complete, unwrapped label with generous
clearance fits inside its actual sourced boundary, not merely its bounding box.
Hide labels that cross coasts, concavities, holes or gaps between islands; never
shrink or wrap them to force a fit. Keep all borders and visited-place controls.
Reconsider labels after resizing or changing the map frame.

Keep province/state context sparse: show at most two names per country frame,
prioritizing larger regions that have a broad interior. Require at least one
text-height of clearance around the label (and 40% of text width on each side),
with a 12px minimum. Search near the geographic centre for a comfortable
interior anchor; hide narrow or awkward labels rather than hugging a boundary.
Require the region to fill at least 35% of its bounding box so thin or dispersed
shapes do not qualify merely because their translated name is shorter.
Re-evaluate in each language and viewport; do not hardcode province names.

## World-map zoom

The main overview has one compact vertical + / − / reset group in the upper
right, outside the transformed map plane. Scale the image and its country hit
layer together, keeping their coordinates aligned. Zoom ranges from 1× to 6×;
reset returns the complete approved world frame. Full size keeps its original
vector link. Country popups and visit records are unchanged.

At zoom above 1×, pointer/touch dragging pans within the artwork bounds, never
revealing blank margins. A drag suppresses its resulting country click; an
ordinary click still opens the country. At 1× allow normal page scrolling.
Do not intercept wheel/page zoom. Buttons have bilingual accessible labels,
clear disabled limits and the shared compact-control geometry. The map itself
supports + / − / 0 and arrow-key panning; focusing a country reveals it within
the zoomed frame. Light/dark variants share zoom/centre, as do language rerenders
within the page; no cookies or source-data writes are needed. Resizing retains
normalized framing. Static-map zoom still works when explorer data is unavailable.

Synthetic regressions cover transforms, bounds, reset, theme parity, pointer
cancel/drag versus click, keyboard panning/focus and repeated mounting. Real
mobile/desktop touch, keyboard, focus/overflow and country-hit alignment remain
browser QA gates, including both languages and themes.

## Sparse world country names

Visible country names are optional context, not another visit marker. Show only
countries/regions represented by the supplied completed visits, and only when
the complete source name has a broad, quiet interior inside its own displayed
polygon. Unvisited countries retain their land, national/state borders and
underlying source names; their visible context labels are omitted.

The offline generator uses the full bilingual country name, the existing 15px
artwork type size and conservative glyph allowances. Require at least 40% of
the label width or one label-height of horizontal clearance, and one height of
vertical clearance. Test the entire padded rectangle against the actual
simplified SVG polygon, including holes, concavities and disconnected islands;
a bounding box alone is insufficient. A collapsed offshore line does not
invalidate an otherwise valid mainland. Require a compact main landmass, avoid
visit dots and other labels, and keep clearance inside the world frame. Try
nearby broad-interior anchors rather than pushing text across a border or
clamping it into the viewport. If it cannot fit comfortably, omit it. Never
shrink, wrap, clip or abbreviate the text to retain a name.

Both themes use the same geometry; English and Chinese names are checked
individually. Sparse labels may differ by language because their complete names
have different widths. This is an artwork rule: names do not grow back simply
because the SVG is zoomed. Country pickers, borders, city/region dots, visited
areas, source records and map framing are preserved. Rebuild all eight SVGs
and update the shared artwork/hit-layer cache revision. `explore.json` and
`summary.json` should remain byte-identical for a label-only change.

Synthetic geometry and shipped-artifact tests enforce these rules without
hardcoded country names or exemptions. Static raster inspection verifies the
artwork; actual phone/desktop bilingual/light-dark browser QA remains separate.
