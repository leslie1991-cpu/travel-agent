# Emilie Travel development and release

The imported baseline is Sites version 68, source commit `8621c91c33bf2c1e6d35afc7764a3f6c25cde6ea`. The application lives in [website/](../website/). Work from feature branches and review application changes in GitHub. Keep the existing memory workflow and travel knowledge in the repository root. [AGENTS.md](../AGENTS.md) governs conflicts with legacy instructions.

## Develop and preview

From the repository root:

```sh
cd website
node scripts/test-website.cjs
node scripts/test-website.cjs --preview
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Use Node.js 24. The static application has no npm runtime dependencies. The optional owner scheduling editor build uses its own pinned development dependency; run npm ci --ignore-scripts in website/itinerary-editor before the full regression suite. It loads pinned Leaflet 1.9.4 from its CDN and uses the existing map and weather providers at runtime. Python is only used for the local preview server. The synthetic preview has two trips, a Day 2 illustrated weather button and a sample flight. Its second trip is at `/sample/`. The preview command refuses to overwrite an existing snapshot. Use a separate checkout or move the current generated pages and `trips.json` out before switching datasets.

GitHub Actions runs the release validators against synthetic Sheets-shaped data and tests Day 1 numbering, the forecast window and historical fallback. It also checks for tracked generated itinerary files. For layout or interaction changes, preview narrow and desktop widths, switch between English and Chinese, open the hourly panel, collapse and expand a flight card, and use Refresh. The CI job receives no Google credentials.

## Google Sheets and private data

The Trip Registry and each trip's Website Data tab remain the data source. The importer reads them during a build and generates static pages. The Sites Database tab refers to hosted database storage. See the [Sheets release instructions](../website/README.md#refresh-the-site) for verified connector snapshots or a scoped Sheets token. Keep snapshots, generated HTML, `dist/trips.json`, and build archives out of GitHub. Both generated trip pages embed the entire itinerary dataset, including any booking fields exported by the Sheets. Public flight names, seats, references and e-ticket links require the explicit `--include-public-flight-details` release option; all other privacy checks remain active. Review the fields and site audience before publishing a data build. Restrict local real-data previews to loopback.

Normal Chat / Travel Agent prepares and verifies source bookings, evidence and
trip content in Sheets. Codex reads the live prepared interface and implements,
validates and tests the application; it does not attempt Gmail access or
reconstruct missing booking information. Report data issues with exact trip,
hotel key, cell and field to Normal Chat. Work Chat owns authorized publication
to the existing Sites project. See [canonical rule synchronization](travel-rules-sync.md).

The public `stays.<hotel>.cost` object is an authorized booking/planning summary
prepared from valid confirmations or user reservation evidence. It contains only
currency, totalMinor, travellers and nights and uses currency-specific precision
(SGD two decimals, JPY zero). Missing costs are valid and hidden. This does not
expose source-only payments or documents. Actual expenditure remains exclusively
the existing finance query; do not mix hotel widget amounts into its aggregates,
reconcile them as if equivalent, or change finance formulas/categories.

For a local comparison, place the trusted Sites build in a private directory outside the GitHub checkout and run `node scripts/test-website.cjs --baseline /absolute/path/to/baseline/dist` from `website/`. This renders the trusted snapshot in memory and compares each route against the baseline HTML. The comparison emits no itinerary data.

## Publish to the existing Site

The release gate now also requires a trusted itinerary baseline and checks for
unapproved missing activities, bookings, documents, stays and pending alternatives.
See [preservation and privacy evidence](../website/README.md#preservation-privacy-and-release-evidence)
for flags, digest-bound approvals and restricted-audience attestation, plus the scoped `--include-public-flight-details` exception. Public exports omit confirmation emails, hotel vouchers and categorized insurance documents while retaining them in Sheets and private source audits. The source-only metadata shapes documented in README also cover traveller fare class/add-ons/baggage/seat selection, flight pre-trip/status fields, payment receipts and hotel room/payment/special-request fields; none are exported. Strict source validation and preservation run before projection; other unexpected/private fields still block release. Keep any paused restricted-access review paused. Never use a
synthetic dataset as the production baseline. Local validation is not proof that
the live site has been updated.

1. Check out the reviewed GitHub commit. Run the tests and build a fresh, verified Sheets snapshot with `node scripts/prepare-release.cjs`. Add `--include-public-flight-details` only when including the four authorized public flight fields. Use a trusted full-source baseline to protect omitted private documents; stop if any release gate fails.
2. Use a separate authenticated checkout of the existing Sites source repository. Carry over that GitHub commit's application files and the verified build, retaining `.openai/hosting.json` and the existing Sites project ID. Record the originating GitHub SHA in the release commit for traceability. Check that the Sites diff consists of the reviewed application changes and the intended data refresh.
3. Using the Sites publishing workflow, push the exact deployment source to the Sites-managed repository, archive its static output, and save the version from that commit. Verify the archive includes the generated routes and assets and excludes credentials, raw Sheets snapshots and working files.
4. Record the current live version and verify what archive and commit it uses. Deploy only after preview, parity and rollback are verified and the user authorizes switching production. Verify the published URL and both trips after deployment. If the smoke check fails, redeploy the prior saved Sites version and verify its live URL.

GitHub Actions runs checks only. The available Sites publishing operation uses a commit in the Site's own source repository. A direct GitHub-to-Sites production link is unverified and is not part of this workflow. The GitHub repository is the code authoring location and the Sites repository remains the publishing mirror.
