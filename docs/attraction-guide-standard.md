# Attraction guide reading flow

All current and future trips use the same `attractionGuide` renderer. Preserve
prepared bilingual visitor content, optional alternatives, closure/booking caveats,
images, links and source fields. This is presentation, not a content rewrite.

The closed attraction card uses the approved compact layout (Leslie,
7 December2026), with the selected “Tinted outline” controls (8 December2026):
photo and heading align at the top, with muted red skip/restore, amber edit and
sage expand controls at the top right. Controls are 24px rounded squares at every
width, with a 6px radius, transparent backgrounds and 12px symbols; they replace
the earlier filled traffic-light circles. Retain accessible names and keyboard
focus. Reserve heading space only: 88px for three controls, 60px for two and 32px
for one. Keep the existing card height and thumbnail size. The light/dark palette
is defined in the [style guide](../website/STYLE-GUIDE.md#typography).
Edit/skip require existing source support; sage expansion works independently.
Confirmed/fixed records retain protection. A card with no useful extra content
has no expand action.

Keep headings on one line, with standalone English “and” displayed as “&”. Use
ellipsis if needed, retaining the complete canonical name accessibly and in the
expanded context. Subtitles must be concise prepared bilingual copy and one line;
ellipsis is a width fallback, not a substitute for editing verbose copy. Preserve
longer source descriptions in More detail. These are explicit exceptions to the
general wrapping rule. Keep readable shared typography, natural compact height
and existing thumbnail size; do not reserve blank text rows, fix a card height
or enlarge all cards to the tallest one. Duration sits below the description.

The native summary/photo/subtitle toggles expansion, as does the sage button.
Edit/skip remain sibling controls, and links/forms/nested disclosures keep their
own actions. Ordinary planning notes belong inside Visit details. Preserve
prominent actionable closure warnings. On opening, show compact reading sections
without a redundant outer Attraction guide or Read More gate. Identical visitor
notes/tips render once; preserve all source records and distinct conditions.

| Section | Prepared fields |
| --- | --- |
| Story & context | aboutExtended, facts |
| Highlights & photos | highlights, gallery, photoSpots |
| Food & shops | shops, restaurants |
| Visit details | visitorInfo, bookingInfo, tips, alternative |

Story & context must explain the place: its history, architecture or cultural
significance, with distinctive source-backed facts where useful. Leslie chose
the Gulangyu/Bagua Building guide as the depth benchmark on 8 December 2026.
Scale depth to the attraction; major sights such as Fujian Tulou need meaningful
background, not a route-planning paragraph. Keep cluster choices, driving,
walking and admission advice in Visit details. Do not repeat facts between the
main story and Fun facts or impose a fixed count. Preserve bilingual meaning,
evidence and uncertainty; never invent detail to fill the section.

Show only populated sections, each initially closed with its own native keyboard
operable disclosure. Allow several sections open together so readers can compare
content. Headings explain the content without requiring a second generic click.
Keep the short about introduction once in its existing card position; guides
rendered independently retain it. The one-line heading/subtitle exceptions apply
only to the collapsed summary. Expanded reading retains complete source details
and distinct caveats; do not clip the reading panel or merge different facts.

Use one system sans-serif stack. Section controls use the 16px body role with
medium weight; paragraphs, bullets and highlight descriptions use the same body
role with normal weight and 1.5 line height. Internal category labels use 14px
support text with medium weight, distinct from 17px attraction/card titles.
Internal `verification` and `researchStatus` fields remain in the source for
maintenance and are not displayed. Omit generic claims about sourcing, auditing
or unverified vendors/hours. Specific operational warnings belong in visitor
information, booking information or closure warnings and remain visible. This
applies across trips and both languages (Leslie, 6 December 2026).
Use quiet separators and restrained insets;
do not put another rounded bordered box around every paragraph. Highlights may
flow into columns when space permits and reflow at narrow widths. No clipped
text, horizontal prose scrolling or fixed content heights.

Bare research placeholders (a label/image search with no verified photo,
explanation or closure warning) do not render as standalone highlight rows or
empty disclosures. Keep their source records for follow-up; retain text-only
highlights when they contain useful description, context or a closure warning.

Photo spots are optional, with no minimum count. Include an entry only for a
specific, distinctive viewpoint or composition supported by source evidence.
Do not fill the section with generic instructions to photograph an exterior,
stand on a pavement, remain outside railings or take pictures of an attraction.
Such access/safety guidance belongs in visitor notes only when useful and
supported. Omit the Photo spots section when no qualifying entries are prepared;
never invent photographic significance or infer it from a place name.

## Approved photo layouts and captions

Leslie’s current layout rule is two photos in one row or four photos in two
rows of two, at every width. This replaces the earlier three-across option.
Select distinct relevant source photos without duplicating an image to fill a slot. Keep captions
and their brief supporting copy beneath their own image, using the shared
`--text-caption` role (13px), medium weight for the caption title and normal
weight for its supporting copy. Do not shrink text further to force a layout.
Full guide prose, facts and text-only highlight headings retain their body roles.
Story & context and Visit details remain initially collapsed.

Gallery entries may explicitly set `kind: "illustration"` (or `"photo"`; omitted
means photo). Retain earlier illustrations, their bilingual captions and source
links in the closed Story & context section. They never count toward A/B photo
coverage. Unknown kinds and unexpected gallery fields remain validation errors.
This distinction must be prepared in Sheets, never inferred from a caption.
It also applies to collapsed-card photography: neither the typed illustration
nor an asset-path alias can serve as the primary photo, including through an
explicit `photo` key. The renderer and coverage checker use the same selection
rules and reject known artwork rather than inferring its kind from alt text.

Preparing a reading gallery for a plain Food card must not add a new thumbnail.
Keep its gallery photographs inside the disclosure unless the source explicitly
provides `photo`, a nonempty `images` list or `photoRequired: true`. Preserve
existing/required food photography and major food-market attraction coverage.
This presentation rule never removes gallery entries or reduces the A/B count.

Source photographs must match the actual place or clearly labelled dish reference.
Check the picture itself as well as its catalogue metadata: search results can
show nearby buildings, storefronts rather than dishes or repeated thumbnails.
Compare source identities and visual similarity against existing images before
writing gallery references. Keep author, original file page, licence URL and
modification credit in the image mapping and the public photo-credits document.
Retain the source licence for each resized derivative, including ShareAlike terms.
Archived scenery does not verify future seasonal conditions or exhibit operation.

The shared `guideHighlights` renderer groups verified highlight and gallery
images into one grid before unpictured highlights. Use two columns at every
width. Three distinct images display the first two; four or more display the
first four, preserving source order. Do not show additional images as View photo
links or leave their detached captions below the grid. Omit their photo-only
presentation while keeping every source record, asset and credit. Retain useful
highlight descriptions, reasons and closure warnings as structured text highlights;
a bare photo label needs no replacement row. This supersedes the earlier extra-
photo link requirement (Leslie, 5 December 2026). One image
uses an honest single-photo fallback; never duplicate or invent a second image.
Preserve every source record, asset, credit, caption and unique supporting fact.
Source-photo coverage audits are separate from this bounded display selection.
`attractionPhotoGuide` also brings distinct existing `stop.images[]` photographs
into this same disclosure, using their prepared bilingual image alt text as
captions and retaining source links. Exclude the summary thumbnail and exact
asset aliases already in highlights/gallery. Do not leave an uncaptioned strip
at the bottom of the card or edit source arrays to achieve this presentation.
The exclusion also applies when the summary asset is explicitly listed in a
highlight or gallery. Keep its captions, descriptions, reasons, closure warnings
as readable text beside the remaining grid. Collect their source links in the
closed Image licenses disclosure at the bottom of About, together with gallery
and image attribution. Do not leave repeated Photo source rows or reserved
source-link padding under the photographs. Count only the
distinct photographs rendered inside the grid for A/B coverage. Two distinct
verified photographs satisfy Layout A; four satisfy Layout B. Additional source
photographs stay in the source without public fallback links. A guide without a rendered
summary thumbnail retains its photographs.

Group exact asset-path aliases and derivatives explicitly linked to the same
Wikimedia Commons File page into one picture. Normalize that file page's encoded
spaces/underscores and ignore its view query/fragment; do not infer identity from
an article URL, similar captions or visual resemblance. Preserve all distinct
captions, descriptions, closure warnings and gallery source links. Compare
labels only for exact display equality; never infer subject matches from names
or attach an image to another highlight by resemblance. Keep unpictured
highlights readable at the body role and keep photo spots after the grid.
An image loading failure removes only the broken image, retaining its caption
and sources. No carousel, autoplay, fixed text heights or horizontal scrolling.

Do not duplicate, invent or substitute unrelated images to fill a grid. The
mockups may show explicit pending-photo tiles; production requires verified
source image references and must preserve all existing content and sources.

The Node 24 suite enforces 2/4-photo grids, single-photo fallbacks, no surplus-photo links or detached captions, exact asset-alias grouping,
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

## Review every card

Run `node website/scripts/audit-attraction-widgets.cjs /private/trips.json /private/review --require-photo-layout`.
The read-only audit enumerates every effective attraction/shopping card and
every prepared guide (including food and guides attached to transport). It uses
the actual shared renderer in English and Chinese, checks photo-grid counts,
closed disclosures, absence of legacy strips and source immutability, and
generates a private all-card review page and per-card report. Exit status is
nonzero if any record lacks at least two distinct linked photos for the paired layout.
It also flags any source attraction omitted from the effective route overlays;
those omissions cannot make the review appear complete. Include this strict
audit in the attraction release review and report a nonzero result as unresolved.
`check-trips.cjs --release` runs this same rendered-card audit automatically and
blocks promotion for incomplete A/B grids or omitted source attractions. A
renderer that loses or duplicates a prepared grid photo also fails the gate.
Release diagnostics contain counts and structural errors, not source prose or
booking values; the transactional release wrapper retains the last good output.
The review page can filter by trip, switch language/theme and open photo panels.
It contains rendered attraction snippets, never the complete booking/finance
dataset. Keep actual-trip reports and HTML out of GitHub and serve on loopback.

This strict photo-completeness check supplements the existing primary-thumbnail
coverage check. It does not replace full schema/privacy/preservation/release
checks or certify rendered geometry, subject accuracy or image rights. Missing
source photos remain visible in the review report; do not fill slots by copying
the thumbnail, repeating another photo or treating research search text as an
asset. Record Sheet cells and paths in a private source-preparation checklist.

The release attraction-photo policy is mandatory for any trip retaining source
or overlay stops, including skipped/deferred records and source attractions with
a missing overlay. A completely unplanned trip whose source and overlay stop
arrays are all empty has no attraction-photo slots and needs no invented policy
field. This exception does not relax field-shape, source-coverage or photo checks
for populated trips.
