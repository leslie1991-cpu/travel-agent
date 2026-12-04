# Integration acceptance matrix

Use with the current [feature contracts](README.md) and
[integration status](current-status.md). This is a test specification, not a list
of completed features. Use synthetic fixtures and
isolated test workbooks for destructive/failure cases. Any test against real
trip workbooks must be bounded, authorized and preserve legitimate results.
Never invent real participant scores to claim activation.

Evidence classes: **S** = automated synthetic test; **G** = real Google service
and exact read-back; **B** = rendered browser/device test; **R** = release check.
An S pass cannot substitute for G or B. Record actual coverage at the candidate SHA in the release evidence packet.
Earlier audit results are [historical records](history.md), not current gaps.

## Quiz and preferences

| ID | Scenario | Required result | Required evidence |
| --- | --- | --- | --- |
| Q01 | Valid catalog reply, no matching saved attempt | Keep outbox; never show synced | S |
| Q02 | ACK matches trip/player/theme/attempt/revision/hash | Clear only that payload after service read-back | S + G |
| Q03 | Revision n ACK arrives after n+1 is queued | Retain n+1 and send it | S |
| Q04 | Timeout after service committed | Retry same ID; one logical result; correct ACK | S + G |
| Q05 | Network offline, reload, reopen browser | Retain local answers and pending upload, retry on reconnection | S + B |
| Q06 | GET succeeds while upload failed | Rankings may refresh; upload remains pending | S |
| Q07 | Source question/fingerprint changes | Do not score old answers as new quiz; retain recoverable state | S + G |
| Q08 | Selected participant changes mid-request | No answers/outbox assigned to new profile | S + B |
| Q09 | Storage disabled/full or private browsing cleared | Explain browser persistence limits; no false saved claim | S + B |
| Q10 | Second phone opens same profile/theme | Shared aggregate score/progress; no claim of answer resume | S + G + B |
| Q11 | Six themes, ten questions, four answers each | Source catalog and both languages match; old history retained | Source preparation + S + B |
| D01 | Vote for restaurants in different cuisines | Multiple independent votes; no final selection | S + G + B |
| D02 | Rapid multiple taps while offline | Retain final per-choice intent across reload | S + B |
| D03 | Withdraw one vote | Remove only that person's selected choice | S + G |
| D04 | Same profile votes on two phones | Conflict recovery preserves unrelated newer votes | S + G + B |
| D05 | Reply ACK belongs to another ballot/request | Keep local intent; show pending/failure | S + B |
| D06 | Choice removed/changed in fresh source | Reject stale choice safely, retain useful pending explanation | S + G |
| D07 | No prepared ballot or no endpoint | Honest local/unavailable state; no invented choices | S + B |
| D08 | Polling/focus sees another person's vote | Compact ranked rows and portraits update without duplicate labels | S + G + B |
| D09 | Lunch and dinner polls on the same date | Run D01–D08 independently for each meal; allow one combined endpoint; preserve separate meal scopes, identities, histories and pending intents | S + G + B |

## Feed and public privacy

| ID | Scenario | Required result | Evidence |
| --- | --- | --- | --- |
| F01 | Valid bilingual Sheet-only timing/notes change | Current site updates within normal visible refresh interval, without code publication | S + G + B |
| F02 | Language/day/theme and an expanded card selected | Preserve compatible UI state during data update | S + B |
| F03 | Invalid/incomplete/unknown source field | Keep last good dataset; consolidated exact field diagnostic | S + G |
| F04 | Feed schema newer than renderer | Retain last good data; clear upgrade-required state | S + B |
| F05 | Unauthorized itinerary deletion/private-record loss | Block candidate; preserve trusted full-source baseline | S + R |
| F06 | Routine approved edit/new read digest | Apply existing scoped policy; no repeated permission merely for digest change | S + R |
| F07 | API/script edit, formula recalculation, missed trigger | Explicit invalidation or periodic reconciliation detects change | S + G |
| F08 | Slow/overlapping/older responses | One active fetch; never replace newer revision with older | S + B |
| F09 | Offline, endpoint outage, cold start/quota | Last-good site usable, visible stale age, backoff | S + G + B |
| F10 | Same content reread later | Same semantic revision; checked-at updates without pretending source changed | S |
| F11 | Large trip, cache eviction | No truncated JSON; cache loss reconstructs safely; no 100 KB assumption | S + G |
| F12 | Real Sites-origin fetch/redirect/CSP | Browser reads validated response on phone and desktop | B; command-line GET insufficient |
| P01 | Full source includes all source-only field families | Export omits them while source preservation passes | S + R |
| P02 | Public-flight-details flag enabled | Names, seats, references, e-ticket actions retained as authorized | S + R + B |
| P03 | Receipts/payment/Gmail/loyalty/hotel voucher/insurance data | Absent from feed, cached public data, generated JSON and HTML | S + R |
| P04 | SGD/JPY hotel costs and missing cost | Correct minor units; no missing-price placeholder; finance unchanged | S + R + B |
| P05 | Shared endpoint error/log | No private cell values, access tokens or raw records in public errors | S + G |

## Authenticated editing and scheduling

| ID | Scenario | Required result | Evidence |
| --- | --- | --- | --- |
| A01 | Each configured editor signs in | Every actual allowlisted Google identity is independently authorized; currently Leslie only, Emily remains disabled until her account is supplied | G + B; synthetic two-editor capability does not prove either real login |
| A02 | Didi/Mimi/Guest or arbitrary user submits edit | Denied before mutation, even with forged participant/email | S + G |
| A03 | Profile switches to Leslie without Google identity | No new edit permission | S + B |
| A04 | Expired session/multiple Google accounts/mobile return | Useful sign-in/return behavior; no lost proposal or repeated unnecessary login | G + B |
| A05 | Results endpoint receives itinerary operation | Rejected; cannot write Website Data | S + G |
| S01 | Time change within known real constraints | Exact scoped patch, immediate persisted read-back and refreshed shared plan | S + G + B |
| S02 | Dinner later allows attraction later and more rest | Recompute linked journeys/return; preserve meals and hotel endpoint | S + G + B; prototype S alone insufficient |
| S03 | Lunch too short or relaxed gap | Default 90 min; flag 45 min with constraint or longer allowance as appropriate | S |
| S04 | Skip a flexible attraction | One group-wide dotted reversible card; no content deletion | S + G + B |
| S05 | Skip dinner/flight/booked train/essential transfer | Denied; correct time-only or locked control | S + B |
| S06 | Move or bring forward to another eligible day | Same stable ID and one active visit; both days valid | S + G + B |
| S07 | Move beyond city stay or unknown opening/travel window | Block with exact unresolved constraint; never guess | S + B |
| S08 | Names/descriptions/booking payload submitted through editor | Strict rejection, no partial write | S + G |
| S09 | Optional branch/hotel-change/arrival/departure day | Correct meals, luggage and destination endpoints; no home–Changi leg | S + R |
| S10 | Two authorized sessions submit overlapping changes | One wins; stale operation conflicts without lost edits; retain two-editor capability tests and verify both identities if both are enabled | S + G |
| S11 | Human grid edit occurs between preflight and write | Coordination policy prevents overwrite, or reports demonstrated limitation | G; ScriptLock alone fails this requirement |
| S12 | Timeout after schedule commit/retry | Exactly one logical operation; read-back proves result | S + G |
| S13 | Multi-record change interrupted | Recover from prepared/committed history; never claim partial success | S + G |
| S14 | Undo after another person's edit | Revalidate scoped inverse; protect intervening changes | S + G + B |
| S15 | Missing/duplicate IDs or row reordering | Lock ambiguous operations; do not join by translated title or position | S + G |

## Visual and operational release gates

For every enabled shared template, verify English/Chinese, light/dark, compact
phone and desktop, populated/missing/pending/error states, keyboard focus and
touch targets. Test seats, ticket actions, portraits, hotel expansion, address
copy, topic controls, attraction photos, quiz navigation, dinner rows and timing
dialogs. Do not turn absent diagrams or documents into invented content.

The final release must also pass strict fresh-source schema, public privacy,
bilingual structural parity and full-source itinerary preservation. Confirm all
approved/deferred activities and destination-search labels remain intact. Match
the exact built commit to the deployed artifact and verify the real live site.
Keep the previous version available for rollback.

| Gate | Pass evidence |
| --- | --- |
| Dependencies | Clean pinned Node 24 setup, including editor dependency; lockfile unchanged unless intentionally reviewed |
| Automated checks | Relevant regressions and full release suite pass at exact SHA; CI link and result recorded |
| Private evidence portability | Publisher reads transferred evidence, validates hashes and provenance before comparing |
| Source freshness | Two fresh independently read matching datasets; no cached rows presented as live reads |
| Approvals | Specific changes and original authorization correctly bound to actual digests |
| Browser | Actual rendered pages checked; unrun checks reported as pending |
| Deployment | Correct existing project, script versions/config and code commit recorded |
| Live verification | Published version/commit, source revision and core flows verified |
| Rollback | Last verified version and practical disable/revert procedure available |

Capture results as `pass`, `fail`, `not_run`, or `not_applicable`, with evidence
class and exact SHA/runtime/deployment. Do not flatten these into an ambiguous
“all checks passed”. Consolidate remaining blockers by code, data, access,
deployment and product decision, without printing private values.
