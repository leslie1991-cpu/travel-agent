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
