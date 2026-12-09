# Food-choice voting

The current implementation supports independent D1 `votes-lunch` and
`votes-dinner` scopes through `/api/trips/<slug>/votes/lunch` and
`/api/trips/<slug>/votes/dinner` in the existing `go` Worker. As of 7 December
2026, `emilie-travel-sync` is created with schemas but empty, unbound and not
live. Existing configured Google vote services remain authoritative until their
exact raw histories are imported and activated. Restaurant choices, meal timing
and participant identities remain Sheets-owned. Published trip assets pin the
verified read-only live feed used by the bounded runtime catalog cache; supported
choice and participant changes do not need an application deployment.

Follow [the D1 owner cutover runbook](travel-d1-sync.md), including freezing every
old deployment, draining queued old-version requests and taking a fresh final
snapshot. Preserve all historical option-set rows and verified routing aliases.
Old tabs become frozen archives; there is no ongoing export or dual write.
After D1 accepts votes, stale Sheets is not a rollback authority. Activated meal
scopes poll every five seconds for the displayed day while the document is
visible. This is polling, not server push; pending outboxes and exact ACK rules
remain in force. Service errors do not downgrade an activated client to Sheets.

Use the existing prepared `route.<date>.dinner.groups` restaurant choices and
`overview.participants` in Website Data. Never hardcode an Osaka date or infer a
restaurant from a meal note. Every prepared dinner-option card uses the same
compact control: use the [shared header profile](user-profile-standard.md),
upvote any restaurants you like across
cuisines, and tap a selected option to withdraw only that vote. Voting for
another restaurant retains earlier selections; one person cannot upvote the
same restaurant twice. Show acknowledged
counts and the prepared names of voters. Preserve all cuisines, restaurants,
photos, descriptions, queues, map/source links and meal timing. A preference
vote does not book a restaurant or edit the itinerary.

Without shared configuration or an activated D1 scope, votes stay in first-party browser storage,
separated by trip/dinner/options/player, with an in-memory fallback when storage
is blocked/full. Label this scope clearly. No cookies or new identity system.
Choosing a prepared traveller name is self-identification, not authentication;
this is a casual family poll, not verified identity or a secure ballot.

## D1 meal-catalog cutover

The worker-only `MEAL_CATALOG_D1=active` flag makes existing lunch and dinner
result GETs and POSTs load their restaurant choices and participants from the
verified native D1 managed catalog. It is independent of the global Registry,
managed-content and quiz-catalog flags. The flag defaults to inactive and accepts
only absent, `inactive` or `active`; adding implementation does not activate it.
The existing discovery capability schema stays unchanged.

Cold requests use the shared Registry, roster, managed-runtime/schema/privacy
and source-provenance readers, then reread a single coherent native snapshot of
catalog/version, Registry/archive and provenance after all asynchronous
validation. A paused, missing, corrupt or drifting authority fails closed with
no ASSETS, Google/feed/provider request or fallback, including stale ballot or
unknown-player responses. No quiz bank is required to load meals.

The reviewed Registry **website** route and current roster/source pins are
required. Existing active `votes-lunch`/`votes-dinner` service rows, aliases and
imported result heads still govern result access. Legacy Google lunch/dinner
registration may be Disabled for a trip with a valid empty managed catalog;
empty catalogs remain explicit empty catalogs and preserve historical rows.
Bad or unavailable source is never converted into an empty ballot. The flag
does not enable services, create result heads, reset results or change meals,
options, fingerprints, request/ACK protocol, reset epochs or queue namespaces.
When absent/inactive, the existing asset-pinned live catalog path is unchanged.

Publication and activation require independent exact-commit review, fresh D1
catalog/Registry/provenance/result preservation checks and actual cold read
acceptance for all registered trips. Local real-SQLite saves are synthetic;
implementation tests certify neither production activation nor a personal save.

## Legacy pre-cutover Google shared votes

The following service/tab contracts describe existing Sheets-backed deployments
and the histories that must be preserved during D1 cutover.

`overview.dinnerVoting: {"endpoint":"https://script.google.com/macros/s/<deployment-id>/exec"}`
enables the Food Votes Google Apps Script deployment from `website/dinner-voting/`.
Strict schema permits only this stable Google deployment URL, with no token,
query string or arbitrary host. Prepared participant IDs must be at most 80
characters and cannot use the reserved `device` ID. Do not insert a placeholder
URL or claim that the existing quiz endpoint supports dinner voting.

The service reads only overview and route configuration M cells, locating them
by column L. Private `DINNER_TRIPS` properties map approved trip IDs to the
existing registered workbooks; browser requests cannot choose workbooks, ranges,
tabs or JSON paths. It writes only the fixed **Dinner Votes** tab, with headers:

| A | B | C | D | E | F | G | H | I |
|---|---|---|---|---|---|---|---|---|
| Trip ID | Dinner date | Fingerprint | Player ID | Choice ID | Revision | Request ID | Payload hash | Updated at |

One row per trip/date/current option set/player stores the latest selection set,
including an empty set after withdrawing every vote. The existing Choice ID
column holds a JSON array of unique opaque choice IDs, not restaurant names. Values contain opaque IDs, not restaurant names, free text, booking
details or financial information. Votes never enter public trip JSON/HTML or
GitHub. Old option-set records are retained but excluded from current counts.
Source name+reference identity is exact, never fuzzy or translated-label matching.
Photo/description/order changes retain votes; changing the actual choice set
invalidates the old ballot. A restaurant repeated in two cuisines is one choice
for voting, while all source cuisines and distinct details remain available in its single row.

The server validates current source choices/participants, strict payloads,
fixed headers, duplicate rows and revision conflicts. Writes are locked,
idempotent and reread. A stale device cannot silently overwrite a newer vote.
At 2,000 rows the service stops instead of deleting history. The client keeps a
durable pending outbox for uncertain/offline saves, requires a matching server
acknowledgement and never counts unconfirmed local votes as shared votes.
Refresh fetches current totals and retries pending writes. New per-choice intents rebase bounded revision conflicts after a fresh read,
preserving unrelated remote choices. Legacy pending full-ballot requests without
recorded per-choice intent remain blocked for deliberate conflict resolution. Source mismatch blocks voting until
the published choices match the fresh Sheet; no arbitrary choice is reassigned.

The existing Quiz Results service and owner Schedule Requests service retain
their original scopes. This dinner-results exception cannot write Website Data,
bookings, finance, quiz answers or scheduling requests. Keep credentials and raw
trip snapshots out of GitHub.

## Legacy Google-owner deployment and activation

1. Restore fresh Registry/Website Schema access and verify both trip mappings.
   Do not substitute cached data as a fresh release read.
2. Reuse a verified existing Food Votes project if present; otherwise create one
   standalone Food Votes project for both meals from the generated combined package.
   Preserve existing feed/quiz/editor deployments and all result histories.
3. Run the generated `connectSharedFoodRegistry` once as the Google owner.
   Registry routes discover future trips; do not paste per-trip workbook IDs.
4. The shared registration prepares Lunch Votes and Dinner Votes independently.
   Existing headers/rows are verified, never reset. Authorize the stated scope.
5. Deploy as the owner, access Anyone if permitted by the account. Record the
   stable `/exec` URL and reviewed source commit. Test first using an isolated
   synthetic workbook/property mapping: GET, vote for several cuisines/withdraw one/withdraw all, retries,
   stale-device conflict and actual write/read-back, then two real browser stores.
   Verify CORS/Google redirects and the existing Sites CSP; no `no-cors`, opaque
   success, JSONP writes or disabled browser security.
6. Only after verification, narrowly add the real `dinnerVoting.endpoint` to
   each selected trip's existing overview M cell, found through the `overview`
   key in L. Reread and validate every write, preserving all other source fields.
   Append the field/tab contract to the shared Schema without replacing rows;
   report exact cells actually changed. If access fails, this remains pending.
7. Run fresh full schema/privacy/preservation and bilingual rendering gates,
   Node 24/CI and mobile/desktop light/dark keyboard/browser review. Work Chat
   publishes the existing Sites project only after explicit authorization.

For an unactivated legacy scope, removing only the endpoint disables shared mode
and preserves all result rows. It does not disable or roll back a D1-owned scope;
that scope remains selected through same-origin discovery and ownership markers.
Local votes are not silently uploaded when shared mode is enabled. Deployment,
live source verification, CORS/CSP and browser QA are separate activation gates;
Node mocks cannot certify them.

## Verification

`test-dinner-voting.cjs` executes the actual Apps Script and shipped renderer
with synthetic Sheets and independent browser stores. It checks strict schema,
export/privacy boundaries, fixed-tab writes, identities, source changes,
multi-cuisine selections, one vote per person per restaurant, independent
withdrawal, legacy single-vote preservation, revision conflicts, offline/reload and
unknown-save recovery, local fallback and bilingual existing dinner content.
It is included in the existing Node 24 suite. Real-source browser reviews stay
private. External Travel Agent plugin synchronization remains pending.

## Compact ranked restaurant list

Start with one closed dinner widget. Opening it reveals one flat list, one
restaurant per compact line: name, cuisine label and a small up-arrow/count
action at the end. Cuisine is a label, never another expandable section.
Clicking the row opens that restaurant’s full name, cuisine, photos, ratings,
dishes, queue conditions, directions/source links and prepared voter names.
Keep voting as a sibling control outside the disclosure summary, so a vote
does not open/close the details. Long collapsed names/labels may shorten visually
with ellipsis; retain the full accessible text, title and expanded content.

Rank by confirmed vote count, descending; ties preserve prepared source order.
Do not invent external popularity scores or rank pending writes as shared votes.
Reorder existing DOM rows after acknowledged/local updates, retaining open
restaurant details and focus. Preserve dinner and restaurant expansion across
language changes. A restaurant repeated under several cuisines has one row and
one voting action, with every distinct cuisine/content variant preserved inside.
The source groups and ballot identities remain unchanged. Keep independent selection/withdrawal, local/shared scope, privacy and
source-validation rules. Counts and ranking use one acknowledged vote per
restaurant per person; the participation count counts people, not selections.

## Multi-selection protocol and upgrade

The multi-selection client uses protocol v2: GET uses `v=2`; POST uses `v:2`
with `choice` as a bounded unique array of current option IDs (empty to withdraw
all). Replies use `v:2` and array-valued `choice`. Revisions remain per person's
complete dinner ballot, so stale devices cannot erase other selections. Update
the food deployment before enabling this client in shared mode;
legacy service responses fail closed instead of pretending to save multi-votes.
This change does not activate or redeploy any Google service.

Do not reset the Dinner Votes tab or rename its headers. Legacy scalar/blank
Choice ID cells are read as singleton/empty selections without rewriting them.
Legacy browser-local records migrate the same way. Preserve original protocol
v1 pending requests, request IDs and payloads: the updated service accepts v1
POST retries and returns normalized v2 replies, maintaining existing hashes and
idempotency. New requests always use v2. Old clients cannot GET v2 results;
revision conflicts protect newer multi-selections from stale v1 writes.
Verify migration, offline/reload, unknown-save recovery and stale-device conflicts
on synthetic data before real Google write/read-back and browser activation.

Expanded restaurant details add information below the persistent name/cuisine
summary. Do not repeat the restaurant name as another heading or the cuisine as
a separate paragraph. Retain photographs, rating/dish details, practical notes,
links and voter names; keep source records unchanged.

Show dinner voters with the shared compact circular participant portraits, not
a visible line of names. Use the existing Sheets participant/image references,
blank circles for missing or broken images, and bilingual accessible voter names
and hover names. Include only acknowledged/local votes, never pending shared
selections. Do not add profile data or change vote identities.

## Durable choice intents

The current frontend keeps vote actions usable during a save. Rapid/offline taps
record each choice's desired state, separately per participant, before attempting
transport. A matching acknowledgement clears only those still-matching intents;
new taps survive an in-flight request. Reload retries the same uncertain request
ID before sending later intents. Confirmed counts/ranking/portraits exclude
unacknowledged choices. Automatic visible/focus/reconnection refresh reads results
and retries pending work; source changes never reassign old choices.

Synthetic tests cover rapid taps during POST, multiple offline withdrawals and a
competing phone's unrelated selection. This does not authenticate participants
or prove the Google service has been deployed.


## Reusable restaurant shortlist

Leslie's rule: “restaurant choices 100% can be reused”; a restaurant not chosen
for Day 1 lunch can still be considered for Day 1 dinner or Day 2 lunch/dinner.
A candidate is not consumed, rejected for the whole trip or removed merely
because another restaurant was preferred at an earlier meal.

Keep one Sheet-owned restaurant identity and its details in the trip's place
catalog. Meal choices reference that restaurant; do not independently copy its
name, photos, address or guide into each meal as a second editable authority.
The normalized contract already allows several meal-choice rows to reference
the same Place ID. A meal's Choice ID and ballot scope still identify that meal;
reusing a restaurant does not merge or transfer votes between dates/meals.

The shared Food choices widget can present that shortlist for later meals in
the relevant city. Respect prepared opening/service hours, geography, reservations
and travel constraints; reuse does not certify that every restaurant serves both
lunch and dinner or is reachable on every day. Unknown eligibility must remain
unverified. Keep candidates available for reconsideration, including a repeat
visit, without automatically scheduling a restaurant or changing the meal plan.

The optional normalized-template implementation uses two human-editable tables:

| Table | Columns |
| --- | --- |
| Food shortlist | Choice ID, Place ID, Cuisine, 菜系, Note, 备注, Lunch, Dinner, From day, Until day |
| Food meals | Event ID, Use shortlist, Intro, 简介, Area place, Max travel minutes |

Shortlist rows own restaurant candidates and reference Places for the name,
address and map link. Lunch/Dinner accept yes/no, with at least one yes. Day bounds
are either both blank or ordered existing Day IDs. The city comes from Places,
never from translated labels. City membership alone never establishes nearby eligibility. Food meals explicitly opts scheduled whole-group
meal events in or out; airport/fixed meals need not use the city pool. Its bilingual
intro supplies widget context where Plan notes are empty. Names and information
remain Sheet-owned; the compiler never chooses a final restaurant or changes Plan.

Area place references an existing Place ID around which that meal is planned.
Max travel minutes is a positive safe integer (up to a day); blank defaults to 30.
The default is a prepared one-way journey of **30 minutes or less**, not a city,
political district or guessed kilometre radius. The same dining catchment may
be used on different days. Different meal origins produce different nearby sets,
and nearby catchments may naturally overlap. An explicit source limit can express
a deliberate longer journey; do not silently make that exception.

Use existing Travel links by exact origin, restaurant and day. Verified routes
within the limit qualify; 30 passes and 31 fails by default. An exact same-place
identity needs no journey. Missing/unverified/expired routes do not qualify;
never infer reverse-direction times, opening hours or straight-line drive times.
Keep excluded restaurants saved for a later meal/area. Food travel evidence may
be synthetic-demo only for the isolated fictional demo; this never certifies a
real route or enables scheduling. Default evidence policy is verified.

The shared compiler merges eligible candidates into each opted-in meal, deduping
by Place ID and retaining the exact old Choice IDs, contextual notes and source
ordering for eligible entries. The area filter also applies to old meal choices
when their meal opts in; retain the unfiltered source rows and vote history.
A fixed/special meal can opt out explicitly. Candidate-only entries follow shortlist order. A new candidate changes
that meal's option fingerprint normally: previous vote rows remain historical,
never copied/reassigned. An unchanged existing option set keeps its fingerprint.
The actual table-service reader discovers these optional tables and compiles the
same catalog for vote validation. No second list is hardcoded into the frontend.

The live dummy now has three shared restaurant candidates, seven opted-in meals
and one opted-out airport dinner. Day 2 uses a different source-owned area place
and excludes the fictional 35-minute grill; other nearby meal areas retain it. All original Lunch Choices/Dinner Choices rows
are retained for old-reader compatibility and contextual history. Do not edit
legacy and shared records as competing restaurant-detail owners; Places owns
identity/details, shortlist owns reusable defaults, and explicit old rows retain
only their existing per-meal overrides during this migration.

The compact JP3/CN4 sources still use their existing meal-bound tables. Their
shared-source migration requires a coordinated reader/pin/schema and preservation
review; the normalized demo feature does not switch them. Google deployment,
actual ACK/read-back and browser/host activation remain separate from local tests.

## Lunch uses the same poll

Lunch and dinner share the ranked **Food choices / 美食选择** component, profile
selection, multiple preferences, independent withdrawal, voter portraits and
acknowledged ranking. A vote is a preference, never a restaurant booking or a
final selection. Keep each meal's existing allowance; lunch normally retains
90 minutes. A poll must not add a duplicate meal widget.

For the normalized dummy, optional `Lunch Choices!A:H` has the same columns as
Dinner Choices. Restaurant in column A is a derived Places lookup; Event ID,
Place ID and Choice ID own identity. Rows must bind a scheduled whole-group lunch
and a restaurant in its city. Names/notes/options come from Sheets. The compiler
creates `route.<date>.lunch` with `meal: "lunch"`, ID, timing, suggestedStart,
origin, city, intro, directionLabel and groups. Exactly one retained lunch stop
must share its ID and timing. Render the poll in that stop's position while
retaining its guides, photos, practical notes and journey anchors. Dinner's
existing source path and table stay intact. No JP3/CN4 lunch source was invented.

Lunch browser state and DOM controls use separate meal identity even when the
trip, date, people and restaurants match dinner. Lunch fingerprints include a
fixed lunch domain; dinner's existing fingerprints/storage keys remain exact.
Keep votes, retries and disclosures isolated between meals and across languages.
Prepared stable Choice IDs and legacy hashed IDs are both supported.

Optional `overview.lunchVoting.endpoint` and `overview.dinnerVoting.endpoint`
may use the **same stable Food Votes `/exec` URL**. New client requests send
`meal=lunch|dinner` on GET and `meal` in the POST body. Explicitly scoped replies
return that meal; mismatches fail client validation. The server uses only an
execution-local scope, restored even after failure; it never rewrites shared
MEAL_KIND properties to route concurrent requests. Each scope selects its own
catalog, aliases, fingerprint, fixed result table and headers. Lunch Votes uses
Lunch date as column B; Dinner Votes retains Dinner date. Unknown meal values
fail before writes. Content, booking, finance, quiz and scheduling writes remain
outside this service.

Omitted meal retains the legacy default dinner behavior, or an explicitly
configured MEAL_KIND=lunch profile. Existing v1/v2 payload hash material and
request IDs stay exact so an uncertain old save can retry without duplication.
Lunch-salted fingerprints retain independent ballot identities. Separate legacy
lunch/dinner packages remain supported; never change an existing project's
MEAL_KIND to migrate its history or silently retire its URL/outboxes.

Use one `connectSharedFoodRegistry` owner setup for the combined package. Both
meal configurations roll back if either fails; one registration trigger scans
both meal scopes. Per-meal Registry enable/disable switches remain independent.
Both endpoint fields can share the verified URL only after actual Google
write/read-back, two-browser reload/offline/retry/conflict/withdrawal checks and
CORS/CSP verification. Without that configuration each meal stays browser-local.
Synthetic tests do not establish deployment or Google authorization.

## Compact-source cutover and retained trip IDs

The generated food packages now include owner-only
`configureTableFood_(reviewedRoutes, verifiedAliases)`. Build and package with:

```sh
node website/table-feed/build-entities.cjs
node website/table-feed/package-entities.cjs --food --output website/.private/deployment/food-sync
```

Each directory has one syntax-checked Code.gs, its manifest and a hash receipt.
The combined food package belongs in one Food Votes project; never paste it into
the feed, quiz or authenticated editor. Legacy single-meal profiles remain available. Packaging does not deploy or activate a service.

The helper updates only TABLE_TRIPS and its own meal's trip/alias properties.
Paired current compact catalog reads verify the Registry/workbook mapping; any
existing results headers must match. New isolated deployments may prepare routing
before the matching setup creates the missing fixed result tab. Existing result
rows and other properties remain untouched. Read-back or catalog failure restores
all three exact prior property values. Conflicting existing routes fail rather
than silently changing the authority. Prepared aliases must match a pre-existing
trip mapping to the same workbook; they are never inferred from names or profiles.

`DINNER_TRIP_ALIASES` and `LUNCH_TRIP_ALIASES` independently map an old trip key to
its canonical Registry slug. Both keys must exist in that meal's trip map and
refer to the same workbook. Cycles, chains, unknown keys and cross-workbook aliases
fail. Catalogs read the canonical compact source; results include its explicitly
reviewed identity group. Updates retain the original stored Trip ID. Duplicate
ballots across aliases are errors, never added together. The ACK and payload hash
still describe the exact requested trip and request, so uncertain retries must
retain their original payload. Mapping changes before a commit block the write.

Changed dates/options still require their normal current fingerprints; a slug
alias does not migrate a ballot to another meal, date or question set. Removing
an alias or retiring legacy content requires coordinated old-client/outbox review.
Real Google setup, actual ACK/read-back, two-browser tests and existing-site
activation remain pending. No endpoints or personal votes are invented by this
implementation.

## Optional compact restaurant pool

Compact entity workbooks can opt into `itineraryRules.foodPool` version 1.
The shared reader reconstructs it from five optional logical tables, packed in
the existing Food choices worksheet:

| Table | Owns |
| --- | --- |
| Food restaurants | Stable restaurant, city/place identities, bilingual cuisine/details, source/image and meal/date eligibility |
| Food areas | Stable dining-area identity, city/place anchor and bilingual label |
| Food bindings | Existing meal/date, explicit opt-in, area, optional positive travel limit and bilingual introduction |
| Food access | Exact date/area/restaurant, one-way minutes/mode, evidence status and source URL |
| Food aliases | Exact old meal/date/Choice ID to canonical restaurant, plus explicitly retained contextual details |

Use the exported headers in `workbook-food-pool.cjs` as the executable column
contract. The family is absent from old manifests unless the pool is prepared;
existing 104-table sources gain no mandatory empty tables. Adding it requires
the ordinary coordinated, reviewed source-layout migration, including result
readers. Do not activate it by editing a pin alone.

Restaurant details have one authority. Original meal options remain retained
as compatibility/preservation records; an explicit alias or an exact canonical
Choice ID binds each old option. Never fuzzy-match names or discard conflicting
duplicate detail. Preserve eligible old Choice IDs so existing ballot identity
survives. Cuisine grouping comes from the canonical restaurant. Contextual
rating/dish/queue/image overrides must be explicit in Food aliases.

Both public export and the narrow voting catalog derive the same eligible set:
matching city, meal/date window and area, using verified one-way travel at or
below the source limit (30 minutes by default), or exact same-place identity.
Unverified, expired and unknown access does not qualify. Keep the full pool and
all excluded original choices in private source; omit the pool/evidence from
public output. Projection never writes results or consumes a restaurant.

An empty lunch poll is hidden only when its retained lunch stop still exists.
An empty separate dinner widget keeps its meal/time; only the zero-option
voting catalog entry is omitted. Bookings, finance, meal obligations and vote
history remain untouched. Compact tests cover literal Sheet-cell edits through
physical sections, exact full-source roundtrip, export/privacy, stable ballots
and old-source compatibility. Actual real-trip pool preparation, Google
acknowledged saves/read-back and browser/host activation remain separate.

## Meals retained within journeys

Journey lunch/dinner activities use the shared Food Choices renderer. A prepared
route lunch poll may bind exactly one same-ID journey lunch with identical timing,
as an alternative to a retained Plan lunch stop. A dinner poll matching a journey
dinner retains that journey placement and timing instead of rendering twice.
Preserve meal titles and unique notes inside the disclosure; breakfast keeps its
existing non-poll activity. Empty restaurant data shows Restaurant choices missing
and creates no ballot. Empty queue fields remain blank in source and show the
shared bilingual Missing state. Arrival-only shared polls are not activated by
this route-meal support. Real data/service cutover remains separate.
