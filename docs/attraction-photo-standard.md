# Attraction photo standard

Every major attraction has at least one relevant photograph visible on its closed
timeline card, using the approved Uji card's existing image size and layout.
Include optional attractions and shopping destinations. Distinctive food markets
and other major experiences recorded as Food use `photoRequired: true`; ordinary
meals, hotels, flights and transfers do not require attraction photos.

## Compact card description

On every attraction timeline card, with or without a photo, show the existing bilingual `guide.about` text
below the shared title-and-duration row. Keep the disclosure arrow at the card's
trailing edge and the clock/duration together on one line beside the title.
Allow long titles to wrap without clipping or shrinking their text. Use a quiet
supporting-text line below that row. Prefer one concise sentence
from Sheets; do not generate, truncate or hardcode a trip description in the
renderer. Natural wrapping is allowed at narrow widths; never clip text or add
horizontal scrolling to force one line. Missing descriptions produce no blank
row or placeholder. Move this same text out of the expanded body to avoid
repetition, preserving extended guides, warnings, practical details and source
records. Text-only, optional and fallback attraction cards use the same placement.

## Source template

Store files under `website/dist/images/<trip>/`. In Website Data, Y:AB maps each
image key to a stored path and meaningful English/Chinese alt text; AE:AF records
the photographer, licence, modification and source page. Keep image references
and trip-specific content in Sheets, never in renderer branches.

Enable `overview.attractionPhotos: "required"` and keep it enabled. For example:

```json
{
  "sourceOrder": 1,
  "photo": "garden-photo",
  "images": ["garden-photo"],
  "optional": true
}
```

`photo` is the primary closed-card image. It takes precedence over the first
`guide.gallery[].image`, then the first `images[]` entry. Existing galleries and
illustrations stay intact.

Do not repeat the summary thumbnail in an expanded photo strip, including
image-key aliases that resolve to the same stored path. Put distinct existing
`images[]` photographs into the shared captioned Highlights & photos grid,
preserving the existing gallery and every source image reference. No legacy
uncaptioned strip remains on attraction cards.

Expanded-only highlights, proposed image searches,
source-page links and day-banner artwork do not fulfil this requirement.

For a choose-one card, identify the pictured alternative accurately in alt text
and include photographs of the alternatives in its expanded images/gallery.
Never imply a museum exterior depicts its textile or automobile exhibits, or
that an unconfirmed demonstration is guaranteed. Photographs illustrate places;
they do not verify current weather, opening, access or future exhibit availability.

## Expanded highlight photos

Use the approved [guide photo grids](attraction-guide-standard.md#approved-photo-layouts-and-captions)
inside Highlights & photos. They consume verified `guide.highlights[].image` and
`guide.gallery[].image` references and the existing image dictionary; imageSearch,
imageStatus and imageAsset research records do not supply an image. No new Sheet
schema field or per-trip renderer branch is needed. Preserve source-only research
metadata and every unresolved subject; report exact missing image paths/cells.

## Mechanical checks

- Import and public projection validate photo references, the policy, strict
  fields, local raster paths and bilingual alt text.
- An attraction/visit/shopping source type requires a photo even if an overlay
  changes its type or omits its source stop. Optional attractions count too.
  `photoRequired: true` adds coverage; `false` is rejected.
- Configured day banners and images labelled as illustrations/watercolors cannot
  fulfil photo coverage. Accurate metadata and manual subject review remain necessary.
- The release checker requires the policy on every registered trip, including
  future trips. It checks that referenced files remain inside the asset tree and
  contain recognised raster signatures. An absent key/file blocks release.
- Preservation checks protect the policy, photo references and existing records.
  Never remove/reclassify an activity, hide overflow or substitute an unrelated
  image merely to pass coverage.
- The Node 24 suite exercises required/optional/future/fallback cards, invalid
  keys, missing files, bad signatures, alt text, export, preservation and primary
  photo rendering in both languages.

Run `node website/scripts/attraction-photos.cjs /private/preview/trips.json` for
coverage, and the full `node website/scripts/test-website.cjs` suite. The release
checker runs the same asset audit automatically.

File signatures cannot prove subject, authenticity, complete decoding or usage
rights. Review those before mapping a photograph. Actual mobile/desktop browser
checks in both languages and themes remain required before publication. Review
all days in the existing `/day-standard/` and `/japan-day-standard/` local pages;
these use the real shared application rather than a separate card mockup.

Report unresolved photo/rights gaps with trip, date, stop and source cell. Preserve
the itinerary while resolving them; do not use a generic city photo for a different
attraction. External plugin instruction synchronization remains pending until
independently verified.
