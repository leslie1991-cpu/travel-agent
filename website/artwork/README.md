# Emilie Travel artwork provenance

`cn4-watercolors.json` records the eight original China banners and the added
Kinmen, Fujian Tulou and Chongwu paintings. `png7-watercolors.json` records the Penang
heritage, dim sum and wellness illustrations. Both record prompts, models,
subjects, appearance references where applicable and processing. They contain artwork production
metadata, not a copy of the itinerary or booking data. Images are stored in
`../dist/images/cn4/` and `../dist/images/png7/` as 1500 × 500 WebP files. Generation used Figma's
`figma_generate_image` with `gpt-image-2.5-flare` for the original eight and
`gpt-image-2.5-sunburst` for the later additions; the direct image API credential
was rejected. No generated replacement is used for an existing approved image.

The paintings follow the approved Japan watercolor style. China scenes use
coastal winter scenery; Penang uses tropical January greenery and warm light. They are artistic illustrations rather
than photographs or measured geographic views. Linked photographs/pages were used
to check recognizable architectural features; their licenses are not claimed for
the independently generated artwork. Preserve alpha where present; do not flatten
transparent black pixels into the image when making review contact sheets.

Google Sheets remains the source for day assignments, image keys, bilingual alt
text and references. The existing shared renderer reads `illustratedHeader`,
`illustration` and `artwork` from each date's route or arrival section. It retains
live headings and weather controls and supplies the heading mask and theme
styling. No trip dates or per-day mappings belong in rendering code.

Publication uses the existing GitHub/native Cloudflare checks, including fresh
Sheets import and strict schema/privacy/preservation validation, followed by live
receipt and asset verification. Leslie requested no further local previews or
suites. Source assignments require separate verified Sheet writes; publishing an
asset alone does not attach it to a day header.
