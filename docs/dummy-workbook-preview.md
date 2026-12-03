# Dummy workbook → existing app preview

> Historical research / implementation record. Statements below describe their
> recorded stage, not current activation or permanent restrictions. Start with
> [current status](current-status.md) and the [documentation guide](README.md).

This is a local rendering experiment, not the production reader/writer cutover.
Use the isolated fictional workbook
`1pdTdGp4cdbzhH67KXUbftrlMc6hicQmrEswirOH86sU`. Do not register it as a live
trip or use it as a substitute source for JP3 or CN4.

`website/scripts/preview-trip-workbook.cjs` reads evaluated values from all 25
demonstration tabs, validates the table references/typed values and compiles them
into the existing application's model. It uses the shipped renderer and public
export/privacy validation, with no renderer branch for the fictional destination.
The compiler does not import the dummy content generator. Only tests generate
synthetic authoring content.

The local output is under `website/.private/dummy-preview/site`. The read-only
HTTP server is bound to loopback at `http://127.0.0.1:8082/demo/`. It serves one
fictional trip, not the real trips or their private source captures.

```sh
node website/scripts/preview-trip-workbook.cjs \
  website/.private/dummy-preview/tabs.json \
  website/.private/dummy-preview/site ORIGINAL_CAPTURE_TIME_ISO
python3 -m http.server 8082 --bind 127.0.0.1 \
  --directory website/.private/dummy-preview/site
```

The input must contain fresh, complete evaluated table values. Capture connector
pages through `connector-sheet-pages.cjs`; do not treat a partial response as a
complete read. Input JSON and reports stay ignored/private. A generated page is
a snapshot. Preserve the original capture timestamp when rebuilding cached input;
the compiler requires it rather than assigning a fresh source-verification time.
Neither refresh nor the loopback server fetches Sheets automatically.
Do not label a cached rebuild as a new source verification.

## Verified on 3 December 2026

- Read all 25 dummy tabs, preserving their current values and formulas.
- Compiled 37 source events, three flights, ten passenger assignments, two hotel
  costs, three reservation requirements, seven complete articles, six themes with
  60 questions, five restaurant choices and six gallery associations.
- Preserved missing seats/cabins/tickets, the reversible skipped attraction,
  explicit party membership, pre-trip connection and Day 1 numbering.
- Kept the two booking currencies and finance boundary separate; no actual
  expenditure data or successful sync records were invented.
- Exercised the shipped overview/day/booking/quiz markup in English and Chinese
  using Node VM tests. These are not browser geometry or visual checks.
- Changed dummy `Plan!B10` from 09:00 to 08:45, read it back, compiled and checked
  the changed event clock. Restored 09:00, read it back and rebuilt the page.
- Verified the loopback page and an immutable GitHub artwork URL return HTTP 200.

Permanent dummy Sheet edits, all read back:

| Range | Change |
| --- | --- |
| `Media!A2:F15` | Replaced example-domain image URLs with original vector assets in GitHub at immutable commit `740b8083ee11d22b1de50d407f879dde2610c86c`; updated illustration credit/source metadata. |
| `Trip setup!A11:C11` | Added the prepared Chinese trip title. |

The original assets are illustrative placeholders, not photographs, booking
evidence or portraits of real participants. Galleries retain `kind: illustration`;
the adapter must not misrepresent artwork as photographic coverage or weaken
the real attraction-photo rules. Document URLs remain clearly illustrative.

## Gaps exposed by this experiment

The normalized workbook is not ready to replace production data yet. In
particular:

- The Registry-owned Users join is implemented and tested for preview inputs;
  the actual Sheet migration and production membership cutover are unfinished.
  The live dummy Sheet and current preview still use the retained local People
  source until the shared directory is written and read back. See
  [Registry users](registry-users.md).
- City-wide reading currently appears inside the arrival context disclosure.
  A dedicated, compact reading presentation needs further review.
- Restaurant alternatives render as links; the normalized voting adapter is not
  connected. No votes or scores are uploaded.
- Per-stay check-in/out clocks and room counts need the normalized hotel adapter.
- The evidence tables remain unverified. No schedule editor is activated.
- Automatic source refresh, coordinated writes and service deployment are
  separate unfinished work. This preview does not claim website ↔ Sheet sync.
- Actual expenditure has no configured query in this fictional workbook.
- Browser/mobile/theme geometry is not verified because the earlier browser
  policy restriction still applies. Do not retry or bypass it.

This is not release evidence for the real trips. Their source format, Sheets,
published pages and deployment remain untouched by this experiment.

## Shared metadata workbook access

Leslie explicitly authorized editing the existing shared workbook
`10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M`, linking tab `574396655`.
The tab-list operation returned `notFound`, but subsequent direct metadata,
structure and named-tab reads succeeded. The earlier broad access blocker was
incorrect; see [connector diagnostics](connector-diagnostics.md). No edits were
made there in this experiment. Do not replace or clear existing Registry/Schema
content based on an assumption that the workbook is unused. Continue through
the working named-tab operations under `shared-trip-data-architecture.md`.

PR #11 remains a development draft. No merge, Sites publication or Google
service deployment is authorized by this local rendering experiment. Keep
restricted-access review paused and external plugin synchronization pending.
