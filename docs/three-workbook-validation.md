# Three-workbook validation — 4 December 2026

This is a source/client refresh candidate in draft PR #11. It does not certify
full itinerary editing or a published Sites version. See [current status](current-status.md)
and the [release contract](release-handover-contract.md).

## Authoritative workbooks

| Workbook | Verified scope |
| --- | --- |
| [Shared Registry](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit) | Trips, Users, Profile media, routing and shared schema documentation |
| [JP3](https://docs.google.com/spreadsheets/d/1KDUMYhCdXH_TZcFh26K7lDmqotShaoU0DR3Kr9QCixo/edit) | 104 typed sections, 14 functional tabs, source/schema/privacy/preservation and shared rendering |
| [CN4](https://docs.google.com/spreadsheets/d/1khyYNTG_f9ASqTfUAjgLVXvUZdB7yshvxE7T2dZXJ0M/edit) | Same compact contract; independently reviewed Fuzhou label/route correction |
| [PNG7](https://docs.google.com/spreadsheets/d/1GbvDqpmHxzrY831KYxLAcXEwSmRW6FGj_vfTtpqUzx0/edit) | Native paired reads: exactly 15 tabs, 110 sections, five dates, four participants; private empty-calendar preview |

Trip content remains Sheet-owned. Code owns reusable components, validation and
UI text. GitHub owns artwork and map geometry. The existing About travel atlas
still uses generated travel-history assets; editing Registry does not edit its
visited-place history. Private validation snapshots are evidence, not another
editable itinerary. Supporting finance, results and history tabs are retained.

## Source changes in this validation

- Registry: `Users!D10:D11`, `Profile media!A10:F11`. Reuse the two approved,
  unchanged profile PNGs; keep Dad/Mom distinct from Didi/Mimi.
- Registry: `Service routes!E3` receives the independently reviewed additive
  photo-layout manifest pin. Service switches and Reviewed state are unchanged.
- Shared Website Schema documentation: `C1`, `A51`, `C51`, `C53:C54`,
  `C57:C58`, `A61:C61`. Preserve the live clock formula and executable contracts.
- JP3 human guide: `Status!B2`, `B8:B10`, `B16`.
- JP3 issue guide: `Data issues!B2:C2`, `C4`, `B6:C6`, `A9:C11`.
- CN4 human guides: `Status!B2`, `A3:B5`, `B12`; `Website Guide!A1:C37`.
  Obsolete formula-only Website Days/Website Stops are hidden, not deleted.
- CN4 issue guide: `Data issues!C2`, `B3:C3`, `A7:C11`.
- CN4 hotel/route correction: `Days!F6`; `Journeys!K6:N6`, `K9:N9`,
  `K10:L10`, `F43:G43`, `J43:K44`, `D44:E44`, `F47:K47`, `N43`,
  `N47`, `D48:E48`, `I88:J88`. These are 31 cells total. The stay lookup
  key, all stops, dates, order, leg counts, bookings and finance are retained.
  Unsupported provisional route durations are marked unverified.
- CN4 photos: append nine rows each at `Attractions!A138:H146` and
  `Media!A100:F108`, inserting before the respective End markers. Update
  `Source layout!A1:B24` in the same atomic workbook batch. All 63 earlier
  gallery rows and 94 Media rows are retained exactly; following sections move
  with their rows. The normal feed consumed the reviewed migration without
  resetting its private baseline. Nine licensed JPEGs and attribution are in Git.

No booking evidence was retrieved, result history reset, sharing changed or
finance formula replaced. The read-only native audit made no source writes;
the original normal feed v7 deployment and HEAD were restored exactly.

## Remaining source work

| Area | Exact limitation |
| --- | --- |
| JP3 tickets | Five empty ticket cells: `Passengers!L11:L15`; replacement SQ622 PDFs still require the booking-evidence owner's reconciliation |
| JP3 layouts | SQ622 and SQ671 have assignments without verified diagrams. Mixed-cabin SQ671 opens separate cabin summaries; never apply an Economy map to Business |
| CN4 seats | TR427 has two unknown seats. TR174 has its verified diagram; SQ869 has recorded seats without verified layout |
| Hotels | Current Nagoya confirmation, Quanzhou stay and extra Xiamen night still need source evidence |
| Planning | Actual opening/travel/fixed-booking constraints remain insufficient for real-trip automatic moves. Arrival editing also needs adapter support, or an explicit source scope that keeps the whole arrival day read-only. Missing evidence stays unknown |
| PNG7 | Blank by design; no invented stops/bookings/questions and no production service enrollment |

Normal Chat owns evidence/research preparation. Codex must not fill these gaps
from Gmail or infer aircraft layouts, confirmations or travel times.
The previously authorized photo preparation completed the four CN4 gallery gaps;
all 46 current JP3/CN4 attraction cards now meet layout A. Exact Commons source
file aliases are grouped without deleting their captions or source records.

## Release boundaries

The local preview serves Japan at `/`, China at `/china/`, and the private draft
at `/penang7/`. The draft is excluded from the production Registry/menu payload.
The next Sites release must retain the Sheet-owned feed/quiz/food settings in
the generated client; publishing an old data model would reproduce the old
five-theme/no-sync behavior.

Real browser QA is incomplete: CN4 phone overview/Bookings and the TR174 popup
were observed, then managed Chrome redirected to its debugging-policy block.
No screenshot-based aesthetic, full bilingual/theme, desktop or keyboard pass
is claimed. Publisher access to private full-source evidence must also be
verified. A local Mac path is not an evidence transfer channel.

Use the ordinary scoped source/client release process. Do not label this subset
as passing the full-integration handover gate, weaken that gate, enable real-trip
editing, activate PNG7, change document permissions or publish without the
remaining required checks and authorization.
