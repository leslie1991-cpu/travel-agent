# Emilie Travel — agent instructions

## Scope and sources
This repository contains travel-agent knowledge and the Emilie Travel application under `website/`. Treat reviewed GitHub commits as the application code source and Google Sheets as the travel data source. Verify that a GitHub commit is deployed before claiming it is live. Read GPT_Instructions.txt, Travel_Spreadsheet_Operating_Rules.md and relevant travel memory before trip work. Resolve current trips using live Trip Registry and booking evidence; Google Sheets remains the travel data source. Do not replace existing memory automation.

## Standing Sheets authorization

Leslie's standing instruction: "u shuld go ahead and change sheets if deem fit". Make necessary Google Sheets edits within the active task without asking for routine confirmation or deferring edits to Work chat. Inspect current cells, preserve newer edits and existing itinerary requirements, reread every write, and run the relevant schema/privacy/preservation checks. Report the exact cells changed. A later explicit task-specific restriction takes precedence. This authorization does not waive the itinerary-removal rules below or authorize merging or publishing; publishing still requires an explicit instruction.

## Completion handover

Leslie's standing instruction: "whenever ua re done, give me a promopt to \"handover \" to wokr chat + aksing worjdchat to publih on lvie site". At task completion, include a paste-ready Work chat handover stating completed code and Sheets changes, verification results, remaining access/review checks, the PR and the existing Sites project. Include the request for Work chat to publish the verified changes to the live site after the required release checks; stop on blockers. Providing this handover does not authorize Codex to deploy or bypass review/release gates. Keep restricted-access review paused unless separately authorized. Report external travel-plugin synchronization as pending until verified.

## Itinerary rules
Never silently remove any existing destination, attraction, restaurant, activity, booking, transport arrangement, accommodation, document or itinerary requirement. This includes optional activities. Before every update capture the existing itinerary, compare stable identities across dates, and report additions, removals, replacements, rescheduling and modifications. Block unexplained missing items and destructive changes without explicit approval. Preserve displaced activities in the trip Sheet's pending/deferred planning data, maintain a private auditable change log, and compare the published dataset against the approved change set. Rescheduling is not deletion. Never resolve a pending alternative by replacing approved activities without approval.

Start itineraries at Day 1. Use Day 0 only for a long-haul red-eye. A late same-day arrival still counts as Day 1. Do not add packing or prep days to the itinerary. Before presenting an itinerary or writing it to a spreadsheet, verify the first date and day number.
Verify opening hours, closures, bookings and transit. Recommendations must be actionable: suggest a specific optional stop if ahead of schedule, a specific cut if behind, and rest/early dinner when the following day starts early. Include relevant attraction highlights, useful context and maps; use expandable details and verified images where appropriate.

## Website design
- Use the approved Uji day timeline as the shared layout standard. Suggested starts and activity times use the same time pill. Every timeline circle contains one activity or transport icon; show the main transport for mixed journeys (for example, train for walking plus train). Keep the rail in a separate gutter and align notes and cards in one content column.
- On the first visit to a city or destination, offer one compact, initially closed “About [place]” disclosure. Its bilingual, referenced profile should read like an approachable encyclopedia entry: geography, history, culture, significance, specialties and interesting facts. Give it meaningful depth inside the disclosure; avoid repeating the itinerary. Label optional visits and retain their uncertainty. Store profiles in Sheets, not renderer code.
- Leslie's standing rule: "no ai slop". Each note must add useful information: an action, exception, connection, constraint, or unresolved issue. Do not repeat booking details already visible in the relevant card (passengers, references, cabin, route, terminals, dates, times or status), generic travel advice, boilerplate disclaimers, or statements about not inventing information. Keep structured booking records intact; shorten presentation notes instead. Keep essential uncertainty and destination-search labels accurate and concise. Apply the same meaning in English and Chinese, and preserve useful details that appear nowhere else.
- Agent recommendations should sound like a helpful response to the whole day's plan: a few natural, specific bullets. Do not force “If you’re ahead / If you’re behind / Looking ahead” categories or fill a fixed quota. Include only useful adjustments, tradeoffs or preparation; omit empty or repeated advice.
- Use Emilie Travel branding and preserve English/Chinese toggle.
- Keep mobile layouts compact: shorten display-only hotel names while retaining outlet identifiers and full underlying booking details. Avoid orphan icons and unnecessary line wraps; ensure no clipping.
- Use reusable components, not one-off styling. Watercolor artwork should match the actual trip and season, blend into the heading and feather into the page. Keep headings, dates, weather and buttons live, never baked into artwork.
- Hourly weather must be visibly tappable and open the existing weather panel. Use forecast condition icons when a live forecast is available within 15 days of the itinerary date; otherwise show thermometer and historical temperatures. Preserve approved sizing per component; verify before global changes.
- Flight cards collapse to flight/route/date/time summary; expanded details preserve passengers, references and document links. Preserve accommodation and insurance documents too. Keep refresh control and bilingual UI functional.
- Preview representative mobile and desktop widths; obtain approval before applying a new visual design across trips.

## Development and release
See [website development and release](docs/website-migration.md) for local preview, checks and the manual Sites publishing workflow.
Work in feature branches; review diffs and avoid unrelated changes. Before publishing, verify build, responsive layout, bilingual toggle, weather boundaries, expanded/collapsed cards, links, refresh, itinerary numbering and existing functionality. Use synthetic fixtures, never real passenger details or booking references in tests. Keep secrets and private documents out of source, logs and screenshots. No automatic production deployment until source parity, hosting integration and rollback are verified. Record actual test outcomes; unrun tests are not passes.

## LEARN!
When Leslie explicitly gives a standing travel rule, capture the exact rule and its exceptions, check for conflicts with existing instructions, and verify whether the change was saved to the plugin. If it hasn't been saved, report it as pending.
