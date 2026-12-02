# Attraction guide reading flow

All current and future trips use the same `attractionGuide` renderer. Preserve
all prepared bilingual content, optional alternatives, closure/booking caveats,
images, links and source fields. This is presentation, not a content rewrite.

The closed attraction card shows title, prepared short description and duration.
On opening the card, show useful operational notes and closure warnings first,
then a compact list of meaningful reading sections. Remove the redundant outer
Attraction guide disclosure and nested Read More gate.

| Section | Prepared fields |
| --- | --- |
| Story & context | aboutExtended, facts |
| Highlights & photos | highlights, gallery, photoSpots |
| Food & shops | shops, restaurants |
| Visit details | visitorInfo, bookingInfo, tips, alternative, verification, researchStatus |

Show only populated sections, each initially closed with its own native keyboard
operable disclosure. Allow several sections open together so readers can compare
content. Headings explain the content without requiring a second generic click.
Keep the short about introduction once in its existing card position; guides
rendered independently retain it. Do not truncate, summarize, slice sentences,
remove source details or merge caveats just to shorten the panel.

Use one system sans-serif stack. Section controls use the 16px body role with
medium weight; paragraphs, bullets and highlight descriptions use the same body
role with normal weight and 1.5 line height. Internal category labels use 14px
support text with medium weight, distinct from 17px attraction/card titles.
Keep source verification secondary. Use quiet separators and restrained insets;
do not put another rounded bordered box around every paragraph. Highlights may
flow into columns when space permits and reflow at narrow widths. No clipped
text, horizontal prose scrolling or fixed content heights.

## Approved photo layouts and captions

Leslie approved either photo layout: one row of three images, or two rows of
two images. Choose based on the number of distinct relevant photos and the
available width; neither layout is mandatory for every attraction. Keep captions
and their brief supporting copy beneath their own image, using the shared
`--text-support` role (14px), medium weight for the caption title and normal
weight for its supporting copy. Do not shrink text further to force a layout.
Full guide prose, facts and text-only highlight headings retain their body roles.
Story & context and Visit details remain initially collapsed.

The shared `guideHighlights` renderer groups verified highlight and gallery
images into one grid before unpictured highlights. Three distinct images use a
three-column row when the guide body is at least 420px wide; narrower content
uses two columns. Four images use two columns. One or two images remain one or
two images; longer galleries retain every image. Never invent a fourth image
for a three-image phone layout or truncate a larger gallery to fit a mockup.

Group exact asset-path aliases into one picture, preserving all distinct
captions, descriptions, closure warnings and gallery source links. Compare
labels only for exact display equality; never infer subject matches from names
or attach an image to another highlight by resemblance. Keep unpictured
highlights readable at the body role and keep photo spots after the grid.
An image loading failure removes only the broken image, retaining its caption
and sources. No carousel, autoplay, fixed text heights or horizontal scrolling.

Do not duplicate, invent or substitute unrelated images to fill a grid. The
mockups may show explicit pending-photo tiles; production requires verified
source image references and must preserve all existing content and sources.

The Node 24 suite enforces 1/2/3/4/6-photo layouts, exact asset-alias grouping,
missing-photo fallbacks, responsive column contracts and shared caption roles,
as well as populated/empty groups, bilingual placement, retained
content, optional caveats, safe escaping and shared typography role bindings.
Mutation tests reject ad hoc font sizes/weights and per-component role overrides.
Real mobile/desktop, light/dark, keyboard and 200% text review remains a release
gate. A browser policy block must be reported, not bypassed.

A synthetic shared-component review is available with
`node website/scripts/preview-design-standard.cjs /private/preview/design-standard/index.html`.
Use the existing day galleries for actual prepared trip content. Neither source
checks nor the fixture generator constitutes visual browser verification.
