# Food-choice voting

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

Without shared configuration, votes stay in first-party browser storage,
separated by trip/dinner/options/player, with an in-memory fallback when storage
is blocked/full. Label this scope clearly. No cookies or new identity system.
Choosing a prepared traveller name is self-identification, not authentication;
this is a casual family poll, not verified identity or a secure ballot.

## Optional shared votes

`overview.dinnerVoting: {"endpoint":"https://script.google.com/macros/s/<deployment-id>/exec"}`
enables a **separate** Google Apps Script deployment from `website/dinner-voting/`.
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

## Owner deployment and activation

1. Restore fresh Registry/Website Schema access and verify both trip mappings.
   Do not substitute cached data as a fresh release read.
2. Create a **new standalone Apps Script project**. Copy `Code.gs` and the
   manifest from `website/dinner-voting/`. Preserve both existing deployments.
3. Set private Script Property `DINNER_TRIPS` to a JSON mapping of approved trip
   IDs to their verified existing workbook IDs. No credentials go in source.
4. Run `setupDinnerVotes` as the Google owner. Existing headers/rows are verified,
   never reset. Authorize the stated Sheets scope.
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

Removing only the endpoint disables shared mode and preserves all result rows.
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
the separate dinner deployment before enabling this client in shared mode;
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

Optional `overview.lunchVoting.endpoint` points to a separate narrow deployment
of the **same** `website/dinner-voting/Code.gs`, or generated `table-feed/generated/lunch`
package for table-format sources. Set private `MEAL_KIND=lunch` and `LUNCH_TRIPS`
(the same trip-ID-to-workbook shape as DINNER_TRIPS), then run `setupLunchVotes`.
This profile writes only **Lunch Votes**, with the same nine columns as Dinner
Votes except the second header is **Lunch date**. Its catalog reads route.lunch.
Never rename/reset Dinner Votes or reuse its endpoint. An absent MEAL_KIND keeps
the existing dinner behavior; unsupported profiles fail. The lunch setup refuses
to run under a dinner profile. Meal-salted fingerprints reject an endpoint serving
the other meal even if all restaurant IDs match.

Deploy and test that isolated service before inserting its verified URL: real
Google write/read-back, two browser stores, reload/offline retry, conflict and
withdrawal checks, CORS/CSP, privacy, mobile/desktop and bilingual/light/dark QA.
Without that configuration lunch preferences remain browser-local, with the
existing blocked-storage fallback. Synthetic tests do not establish deployment.
The generated packages share source code, not result tables or write scopes.

## Compact-source cutover and retained trip IDs

The generated isolated food packages now include owner-only
`configureTableFood_(reviewedRoutes, verifiedAliases)`. Build and package with:

```sh
node website/table-feed/build-entities.cjs
node website/table-feed/package-entities.cjs --dinner --output website/.private/deployment/dinner-sync
node website/table-feed/package-entities.cjs --lunch --output website/.private/deployment/lunch-sync
```

Each directory has one syntax-checked Code.gs, its manifest and a hash receipt.
These are separate Google projects/profiles, never files to paste into the feed,
quiz or authenticated editor. Packaging does not deploy or activate a service.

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
