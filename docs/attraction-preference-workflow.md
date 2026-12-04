# Attraction preferences and itinerary revisions

Google Sheets owns the candidate inventory, individual ratings, decisions and
selected itinerary. The website renders the selected public projection. Image
files belong in GitHub/site storage; references, captions and attribution belong
in Sheets. Personal scores and private planning context are excluded from public
exports and repository fixtures.

## Discover, rate and compare

Normal Chat reads existing trip context before asking questions, researches a
broad geographic inventory and presents one attraction at a time. Show actual
location photographs, a concise experience description, meaningful history,
highlights, visit-length estimates, access and logistics. Never use generated
imagery to evaluate a real attraction. Avoid favouring a city merely because
its candidate list is longer.

Record explicit 0–10 scores per traveller against stable attraction and user
IDs. Unrated is empty, never zero. Keep a separate individual must-do flag;
never invent a numeric rating for it. Retain original scores, assessment
progress and decision history when resuming or adding another traveller. A
score measures individual interest, not objective quality or the whole group's
preference. Hypotheses about interests remain revisable.

Derive city counts, sums, means, medians and rating bands from individual records.
The private analysis helper `website/scripts/attraction-preferences.cjs` validates
stable IDs and independent ratings/must-do flags and calculates these statistics
without altering the source. An absent or null score is unrated; zero is explicit.
Calculate selected high-interest coverage from stable IDs, counting each
attraction once. Compare the marginal benefit of another night alongside actual
visit time, geography, transport, comfort, booking penalties, weather flexibility
and other travellers' requirements. Do not maximize score sums blindly.

Use the existing PLAN!, OPTIONS! and REVIEW! commands for planning and review.
DISCOVER!, RATE!, RESULTS! and OPTIMIZE! describe phases of this process; they
must not create independent instructions or competing sources. LEARN! retains
its existing memory and verified plugin-synchronization workflow.

## Sightseeing pace

Leslie's starting preference is to see the highlights, take photographs and move
on. Do not automatically allocate two or three hours to ordinary sights.

| Experience | Initial planning allowance |
| --- | --- |
| Small temple or historic building | 15–30 minutes |
| Scenic photography stop | 20–40 minutes |
| Historic pedestrian street | 60–90 minutes |
| Traditional village | 45–90 minutes |
| Military-history attraction | 30–60 minutes |
| Shopping, major museum or theme park | Based on actual interests and activities |
| Cable car | Actual ride, queue and access time |
| Island or rural excursion | Full transport and access logistics |

These are estimates, not maximums or verified venue constraints. Allow more time
for strong interest or another traveller. Preserve the independent 90-minute
lunch/dinner default and users' ability to change it. Never compress meals,
driving, immigration, station access or boarding buffers to fit more sights.
Do not infer medical fitness from a preference or planning allowance.

## Save a coherent revision

Read the active routed source first. Inspect current bookings, dates, both
languages, stop/card identities, guides, reading, maps, meals, hotel endpoints
and checklist links. A night-allocation change must update the connected days,
transfers, luggage arrangements and accommodation requirements together.

Retain confirmed bookings and their actual date ranges and costs. Add a separate
unbooked stay for an extra night; never stretch an existing cost over more nights.
Unverified sailings and tour schedules remain planning holds, with exact research
and booking gaps recorded. Normal Chat resolves booking evidence and operational
verification; Codex does not retrieve Gmail or invent confirmations.

Keep displaced visits in the optional/deferred pool. Retain the full prior
records, including unique guidance, in a dated source-only history record.
History is immutable evidence, not another editable itinerary authority. Preserve
all unrelated source records, documents, media attribution and result histories.

When a guide moves, rebind quiz citations to the same original text and check
every reference. Question/answer changes are a separate decision. Citation changes
can change current quiz fingerprints: coordinate the result-reader deployment,
retain every original score row and report any history-visibility limitation.
Never reset results or call an unchanged question bank proof of unchanged hashes.

## Structural migration and release

Changing stable joins or adding entities needs a reviewed source-layout migration,
not raw date edits. Prepare and validate the full candidate first. Keep active
source/feed bindings unchanged until the installed reader can accept the exact
revision. The optional owner-installed migration review binds the old/new layout
and full-source digests and the scoped user approval. It does not weaken normal
refresh validation or permit a baseline reset.

The feed reads the target twice, validates schema/privacy, rejects concurrent
changes and protects booking/finance/media records. It archives the previous
private feed state before changing its configuration and state under the script
lock, with rollback on write failure. The review contains no trip content, has no
public migration action and cannot approve subsequent source changes.

Validate real preferences privately; repository tests use synthetic data. Run
schema, complete-day chronology, bilingual citation, privacy, preservation and
regression checks. Document operational unknowns separately from software checks.
Browser QA and production publication remain explicit release gates. Restricted
review stays paused and external plugin synchronization stays pending until
independently verified.
