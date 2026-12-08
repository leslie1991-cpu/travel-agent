# Emilie Travel

A family travel app for Leslie and Emily, with bilingual itineraries, trip maps,
bookings, traveller profiles, quizzes and food preferences.

**Website:** [go.emilie-travel.workers.dev](https://go.emilie-travel.workers.dev/)

This repository holds the shared application, reusable artwork/profile assets,
and the Travel Agent's canonical instructions. Google Sheets owns the travel
content; the website renders that content through the same components for every
trip.

## Start here

- [Current integration status](docs/current-status.md): what is implemented,
  verified, live or still pending.
- [Latest trip quality review](docs/trip-quality-review-2026-12-04.md): reviewed
  days/widgets, completed fixes and outstanding source gaps.
- [Documentation guide](docs/README.md): architecture, feature contracts and
  supporting records.
- [Expense rates guide](website/rate-sheet/README.md): Mastercard/Visa archive
  lookup, estimated fallback, fixed rates and maintenance.
- [AGENTS.md](AGENTS.md) and [instruction ownership](docs/instruction-authority.md):
  instructions for agents and contributors.

## How the data works

| Location | Owns |
| --- | --- |
| Shared Registry workbook | Trips, users, profile media references and service routing |
| Each trip's Google workbook | Itinerary, hotels, flights, guides, reading, quizzes and food choices |
| GitHub | Shared rendering code, artwork, photographs and reusable profile assets |
| Google Apps Script services | Validated public feeds, rate collection, editing and legacy result services before D1 cutover |
| Cloudflare Worker `go` | Public website hosting and prepared same-origin result APIs |
| Cloudflare D1 | Expenses, quiz results and meal votes after explicit per-scope import and activation |

The D1 migration is prepared, with its separate database provisioned; it is not
yet bound or active. See [D1 sync](docs/travel-d1-sync.md) for history preservation,
activation and the boundary between Sheet content and app-managed results.

Japan (JP3) and China (CN4) use labelled sections across **14 functional tabs** per
workbook. Penang (PNG7) uses the new-trip template and currently has a deliberately
sparse public draft. See [the compact workbook layout](docs/compact-trip-layout.md)
and [Sheets → website workflow](docs/sheets-website-workflow.md).

Edit supported content in the active Sheet sections. Keep stable IDs, section
markers and headings intact. Store image files in GitHub and their paths,
bilingual descriptions and attribution in Sheets. Ordinary supported content
edits use the existing feed; they do not require manually editing website HTML
or uploading Apps Script again. Schema and service changes have separate checks.

Legacy `Website Data` tabs are retained for documented finance, compatibility
and rollback dependencies. They are not a second editable itinerary authority.
Actual expenditure comes only from the existing finance query; hotel booking
costs are separate source records.

## Develop and preview

Use **Node.js 24**, as specified in `.node-version`. From the repository root:

```sh
npm --prefix website/itinerary-editor ci --ignore-scripts --no-fund --no-audit
node website/scripts/test-website.cjs
```

To build a local site from the existing validated public Google feed, set
`EMILIE_FEED_ENDPOINT` to the configured Emilie Travel Feed web-app `/exec` URL,
then run:

```sh
node website/scripts/build-cloudflare.cjs
python3 -m http.server 8081 --bind 127.0.0.1 --directory website/cloudflare-dist
```

Open `http://127.0.0.1:8081/`. The builder generates HTML/JSON in the ignored
`website/cloudflare-dist/` directory and checks source identity, freshness,
schema, privacy and referenced assets. Serving this directory previews the site;
it does not publish it.

Individual regressions live in `website/tests/` and are discovered automatically.
Reusable synthetic fixtures live in `website/tests/fixtures/`. Application tools
live in `website/scripts/` and never import test cases. For documentation-only
changes, run:

```sh
node scripts/check-repository-docs.cjs
```

See [the website developer guide](website/README.md),
[shared style guide](website/STYLE-GUIDE.md) and
[Cloudflare build settings](docs/cloudflare-pages.md) for deeper implementation
and hosting details. Follow current status when older guide examples describe
legacy source formats.

## Repository layout

```text
AGENTS.md                  Agent and contributor instructions
README.md                  Project entry point
GPT_Instructions.txt       Canonical Travel Agent instructions
Travel_Spreadsheet_Operating_Rules.md
                           Sheet inspection, editing and preservation rules
docs/                      Architecture, standards, status and reviews
website/src/               Shared website template
website/dist/              Tracked public assets, including images/profiles/
website/scripts/           Importers, validators, builders and audits
website/tests/             Automated regression tests and synthetic fixtures
website/itinerary-editor/  Authenticated itinerary-editor implementation
memory/                    Existing profile/history memory and generated mirrors
website/worker/            D1 result APIs and additive schemas
wrangler.jsonc             Cloudflare Worker and static-asset configuration
```

## Status and publication

The public site serves Japan, China and the Penang draft. Feature availability
still depends on prepared source data and activated services. The in-page family
editor is active; see current status for its verified scope. Blank Penang sections
do not imply missing renderer features. Consult the status and quality-review links before claiming
full integration or discrepancy-free content.

Tests do not establish Google deployment, a real acknowledged save or rendered
browser QA. Code builds, live publication and source refresh are distinct steps.
Follow the [release handover contract](docs/release-handover-contract.md), retain
rollback evidence, and verify the actual served build before calling a change
live. Cloudflare is the current host; the earlier Sites workflow is historical.

Keep private captures, booking evidence, generated trip pages and credentials out
of Git. Preserve the existing memory files and `Travel OS Learn` workflow;
`memory/profile/README.md` and `memory/history/README.md` are generated mirrors,
not separately editable instructions. External plugin synchronization remains
pending until the installed plugin's instructions and behavior are verified.
