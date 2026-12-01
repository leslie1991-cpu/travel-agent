# Website operating rules

## Website design
- Use Emilie Travel branding and preserve English/Chinese toggle.
- Keep mobile layouts compact: shorten display-only hotel names while retaining outlet identifiers and full underlying booking details. Avoid orphan icons and unnecessary line wraps; ensure no clipping.
- Use reusable components, not one-off styling. Watercolor artwork should match the actual trip and season, blend into the heading and feather into the page. Keep headings, dates, weather and buttons live, never baked into artwork.
- Hourly weather must be visibly tappable and open the existing weather panel. Use forecast condition icons when a live forecast is available within 15 days of the itinerary date; otherwise show thermometer and historical temperatures. Preserve approved sizing per component; verify before global changes.
- Flight cards collapse to flight/route/date/time summary; expanded details preserve passengers, references and document links. Preserve accommodation and insurance documents in their source too; public display must follow the executable export policy and its audience rules. Keep refresh control and bilingual UI functional.
- Preview representative mobile and desktop widths; obtain approval before applying a new visual design across trips.

## Development and release
See [website development and release](../docs/website-migration.md) for local preview, checks and the manual Sites publishing workflow.
Work in feature branches; review diffs and avoid unrelated changes. Before publishing, verify build, responsive layout, bilingual toggle, weather boundaries, expanded/collapsed cards, links, refresh, itinerary numbering and existing functionality. Use synthetic fixtures, never real passenger details or booking references in tests. Keep secrets and private documents out of source, logs and screenshots. No automatic production deployment until source parity, hosting integration and rollback are verified. Record actual test outcomes; unrun tests are not passes.
