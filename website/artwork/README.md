# Emilie Travel artwork provenance

`cn4-watercolors.json` records the eight original China day-banner prompts, models,
and the two added Kinmen and Fujian Tulou banners, including their
subjects, appearance references and processing. It contains artwork production
metadata, not a copy of the itinerary or booking data. Images are stored in
`../dist/images/cn4/` as 1500 × 500 WebP files. Generation used Figma's
`figma_generate_image` with `gpt-image-2.5-flare` for the original eight and
`gpt-image-2.5-sunburst` for the two additions; the direct image API credential
was rejected. No generated replacement is used for an existing approved image.

The paintings follow the approved Japan watercolor style, with coastal winter
scenery appropriate to the China dates. They are artistic illustrations rather
than photographs or measured geographic views. Linked photographs/pages were used
to check recognizable architectural features; their licenses are not claimed for
the independently generated artwork. Preserve alpha where present; do not flatten
transparent black pixels into the image when making review contact sheets.

Google Sheets remains the source for day assignments, image keys, bilingual alt
text and references. The existing shared renderer reads `illustratedHeader`,
`illustration` and `artwork` from each date's route or arrival section. It retains
live headings and weather controls and supplies the heading mask and theme
styling. No trip dates or per-day mappings belong in rendering code.

A review build still requires fresh Sheets import, strict schema/privacy and
preservation checks, phone/desktop previews in both languages and themes, and the
existing authorized release workflow. Assets or Sheet edits alone do not update
the live site.
