# Participant portraits

`leslie-profile-v1.webp` and `emily-profile-v1.webp` are 384px square derivatives of
the existing, user-authorised app illustration at `dist/leslie-emily.jpeg`.
Faces retain the original illustrated pixels. The portraits were cropped,
individually masked and centred against quiet blue/paper backgrounds, with no
new face generation or external image API. The original picture is unchanged.
Circular clipping and overlapping rims are CSS, not baked into these square
images. Mimi and Didi have no portrait file or placeholder image URL.

Reproduce from the repository root using Python with Pillow installed:

```sh
python website/scripts/crop-participant-portraits.py
```

The script writes the two WebP assets and a private portrait contact sheet under
`website/.private/participants/`. Do not commit private source snapshots or the
contact sheet. Trip membership, names and image keys remain in Google Sheets.


## Newly illustrated v2 candidates

`leslie-profile-v2.webp` and `emily-profile-v2.webp` are 512px square NEW
illustrations generated through Figma / `gpt-image-2.5-flare` on 2 December 2026.
These are review candidates; current Sheets image mappings still use v1.
The connected generator accepts text prompts, not reference-image attachments.
The prompts describe the likeness and visual style inspected in the original
app illustration; direct reference conditioning and exact likeness are not
claimed. The originals and v1 assets remain unchanged.

Figma file: https://www.figma.com/design/07Qy0jUzbpvS8SUDSmNWHE
Nodes: Leslie `5:2`; Emily `5:3`. Original generations are 1024px PNGs retained
privately. Web copies use Pillow Lanczos resizing and WebP quality 93. No facial
compositing, cropping, retouching or existing face-pixel reuse was applied.
See `portrait-v2-prompts.md` for the exact generation prompts. User likeness
review is required before replacing the existing trip image mappings.
