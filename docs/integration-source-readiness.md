# Real-trip scheduling source checklist

This is the Normal Chat input checklist independently checked against the
retained six-theme source captures from **4 December 2026, 07:50:50.887 UTC
(Japan) and 07:50:54.291 UTC (China)**. It does not claim a new live read. Both
captures passed schema, privacy and preservation with zero populated-field losses.
The initial audit reports four Japan findings and five China findings; additional
concrete gaps below explain why resolving those labels alone is insufficient.

**No immediate real-trip scheduling operation is currently safe to activate**,
including meal-duration-only saves. Both sources lack verified constraints and
journey bindings. Existing clocks, estimates and map-search links cannot establish
opening windows, route buffers or endpoint deadlines. An authenticated proposal
queue can retain suggestions without applying them. Google activation and actual
save/read-back/browser verification remain separate Codex work.

## Exact outstanding fields

Locations identify the canonical physical tab, logical section and field. The
Schedule fields section is absent in both captured sources, so there is no honest
A1 cell address to report yet. Do not substitute legacy Website Data cells.

| Trip | Finding | Canonical source location and required preparation |
| --- | --- | --- |
| Japan | `timeline_not_prepared` | **Trip → Trip Context → Timeline timing**, semantic path `overview.timelineTiming`. Complete and reconcile the actual timeline before setting `planned`; changing this flag alone does not prepare timings. |
| Japan | `constraints_absent` | **Planning → Schedule fields**, root `itineraryRules.scheduling`, scalar paths beginning `/scheduling/`. Prepare verified day endpoints, city/day windows, stop constraints, expiry and travel allowances. |
| Japan | `journey_bindings_absent` | **Planning → Schedule fields**, `itineraryRules.schedulingJourneys` or `itineraryRules.schedulingRoutes`. Bind every retained physical journey and embedded meal to explicit stable path identities. Structural moves/skips require the route catalog, not bindings alone. |
| Japan | `arrival_adapter_pending` | **Plan → Arrival Direction / Arrival Legs / Arrival Fallback**, arrival presentation on **5 March 2027**, semantic path `arrival.2027-03-05`. Editable arrivals remain unsupported. The implemented alternative is an explicit protected whole arrival date through **Planning → Schedule fields →** `itineraryRules.schedulingScope`; retain that entire day's source and presentation unchanged. |
| China | `constraints_absent` | **Planning → Schedule fields**, `itineraryRules.scheduling`. Same verified constraint preparation as Japan. |
| China | `journey_bindings_absent` | **Planning → Schedule fields**, `itineraryRules.schedulingJourneys` or `itineraryRules.schedulingRoutes`. Bind the retained journeys; prepare replacement paths for structural changes. |
| China | `journey_meals_structural_pending` | **Journeys → Journeys / Journey Meals / Journey Legs**, **25 December 2026**, semantic path `route.2026-12-25.journey`. Retain the arrival lunch and terminal dinner/return compositions; prepare their explicit meal paths in `itineraryRules.schedulingRoutes`. |
| China | `journey_meals_structural_pending` | The same sections, **30 December 2026**, semantic path `route.2026-12-30.journey`. Retain the before-journey lunch and terminal dinner/return compositions; prepare explicit meal paths and return allowances. |
| China | `journey_meals_structural_pending` | The same sections, **1 January 2027**, semantic path `route.2027-01-01.journey`. Retain the airport-journey lunch and bind its explicit meal path. |

The Japan arrival finding is a remaining adapter boundary, with an implemented
read-only-scope alternative. China's meal findings require real source recipes;
the generic retained-meal adapter is implemented. Neither permits invented facts
or deletion of rich content to make the checker pass. Once the currently absent
constraints are added, the audit can expose further inconsistencies; nine initial
findings are not a guarantee that any arbitrary new configuration will pass.

## Concrete preparation needed beyond the initial findings

| Trip and date | Tab → section → exact field | Required source/evidence |
| --- | --- | --- |
| Japan, all route dates 6–15 March | **Plan → Card Timing → Start / Minutes**, `route.<date>.stops[].timing`; **Plan → Event Times** and existing English/Chinese display-clock fields | All 29 route display cards currently lack `timing`; only seven Event Times exist for 30 dated Plan rows. Reconcile actual start/duration values and their aliases. Preserve the split museum card and curated labels; do not parse the first clock from a broad time span and overwrite its meaning. |
| Japan, every editable date | **Plan → Cards → Meal** or **Journeys → Journey Meals → Meal ID / Kind / Start / Minutes** | Bind the retained lunch and dinner guidance as explicit meal records, without duplicating cards or dropping notes. No card/journey lunch or dinner identities currently exist. Supply feasible meal opportunities and service/travel constraints, with the user's one-minute policy floor rather than an invented 90-minute minimum. |
| Japan, 6 March | **Food choices → Food Meals**, existing `meal-2027-03-06-dinner`; **Food Timing**; semantic `route.2027-03-06.dinner.id`, `.timing.start`, `.timing.minutes`, `.suggestedStart` | Add a stable scheduling identity and reconciled dinner timing. Preserve all nine restaurant options, existing Choice IDs and ballot fingerprint. The current choice widget alone is not a timed meal record. |
| Japan, 5 March | **Trip → Trip Context → Timeline timing**, captured **Trip!M6**; **Planning → Schedule fields → schedulingScope** | Leave the arrival presentation intact. Use the implemented read-only whole-date scope if desired; prepare all other dates before setting the trip policy to `planned`. The flag is not proof of a complete timeline. |
| China, 25 December and 1 January | **Plan → Plan → Time / 时间**, **Card Timing → Start / Minutes**, and retained **Journey Meals** | Reconcile curated source aliases with actual component timing while retaining the broader source meaning and fixed flight/airport transfers. Existing timing does not itself verify a route or service. |
| China, 30 December | The same Plan/Card Timing fields for **`stop-2026-12-30-02`**, plus **Journeys → Journey Legs** | The optional garden's original alias covers a broader lunch/walk/visit span than its card timing. Prepare exact component boundaries and the actual lunch-to-return bypass; preserve the optional visit and its existing text. |
| China, 1 January departure | **Journeys → Journey Meals**, retained **`departure-lunch`**; `scheduling.days[].end / endPoint` | Establish the actual last destination-side meal opportunity and airport boundary. Only lunch is structured. Do not add a fictitious dinner after departure. If the genuine trip boundary excludes dinner, Codex needs a reviewed boundary-policy change; the current kernel requires both meals on every supported date. |
| China, 25–27 December | **Stays**, **Journeys → Journey Legs**, and **Planning → Schedule fields → scheduling.days / scheduling.links** | Fuzhou, Quanzhou and 27 December Xiamen hotel endpoints/return allowances remain unverified. Prepare actual endpoint locations and dated directed travel; a city title cannot replace them. Missing booking evidence remains Normal Chat's responsibility. |
| Both trips, intercity/excursion days | **Planning → Schedule fields → scheduling.days[].city / scheduling.stops[].city / windows** | Supply actual per-stop location and stay windows for Osaka-based Uji/Kobe/Kyoto excursions, hotel-change days, Shirakawa-go, the Fujian city changes and island/day tours. The current kernel uses one city identity per day and requires matching stop cities. Codex must assess any genuine multi-city representation before activation; never falsify a city's identity to pass validation. |

These locations are authoritative sections and stable IDs, not instructions to
write unbound rows. Missing Card Timing/meal/constraint structures require a
reviewed compact-layout migration; Codex performs that mapping once the source
facts are prepared. The current generic retained-meal recipes and protected-arrival
scope are implemented. Missing evidence, the departure-meal boundary and any
multi-city contract limitation are separate issues.

## Minimal evidence package to prepare

Normal Chat prepares and verifies the following in the existing trip workbooks.
Codex maps the reviewed shape into typed compact sections and validates the
result. Preserve immutable IDs, notes, options, images, booking/document links
and all displaced/deferred items. No Gmail or research task transfers to Codex.

1. **Complete clocks and stable identities.** Reconcile Plan, Event Times and
   Card Timing with the bilingual display aliases and retained journeys. Existing
   Plan **Declared source ID** values are already present; do not replace them
   with translated names or generate new identities for existing visits. Bind
   existing split parts, separate meal IDs and embedded journey-meal IDs exactly.
   Prepare lunch and dinner daily; 90 minutes is the default, not a minimum.
   A user may choose one minute unless a genuine prepared constraint conflicts.
2. **Verified bounds.** For `scheduling`, supply current `verifiedAt`,
   `validUntil` and credential-free evidence sources; every day's city,
   start/end bounds and hotel/airport endpoint identities; every stop's kind,
   actual minimum and valid dated windows; and dated directed travel allowances.
   Windows must reflect the actual city stay, opening/service constraints and
   bookings. Protect flights, trains, essential transfers and fixed bookings
   with their real locks. Do not turn an ordinary flexible dinner into a fixed
   booking or impose the 90-minute default as a minimum.
3. **Paths for the offered operations.** Prepare numeric `scheduling.links`
   for each supported predecessor → successor path, including hotel returns.
   A skip needs the resulting direct connection; the original two legs do not
   establish it. Cross-day moves need a feasible destination-day window and
   connecting paths. Prepare retained bilingual journey templates, leg maps,
   notes and evidence in `schedulingRoutes`. Never infer zero travel from a
   missing widget, duration from a map-search link, or a ferry sailing from a
   planning allowance. Keep all fixed and optional branches intact.
4. **Journey meals.** A recipe's optional `through: [mealId]` explicitly names
   one retained meal between its endpoints. Keep its ID, kind, bilingual text
   and before/after placement in `journey.meals`; only clocks/duration are
   derived. Every segment needs a numeric allowance. A before-journey meal
   requires zero-minute incoming same-location travel; an after-journey meal
   requires zero-minute travel to a nonterminal destination. A terminal
   dinner/hotel-return composition may retain its explicitly prepared return
   leg and allowance. Multiple interleaved meals in one recipe are unsupported;
   do not hide transport to force that shape.
5. **Protected Japan arrival.** If using the supported read-only option,
   prepare `schedulingScope: {v: 1, supportedDates: [...]}` covering every other
   Japan trip date and excluding 5 March. Constraints still cover the full trip;
   only the independent editable view is filtered. That day's rows, configuration,
   clocks, aliases, artwork and journeys remain unchanged. It cannot receive a
   moved stop. Scope cannot exclude arbitrary nonarrival days or enable arrival
   editing. Leaving arrival editable requires further Codex adapter work.

Use [the exact constraint fields](scheduling-constraint-contract.md#source-only-configuration),
[compact representation](scheduling-constraint-contract.md#compact-source-representation),
[journey bindings](scheduling-transactions.md#source-contract-and-safety-boundary),
[route recipes](scheduling-flexible-source.md#exact-source-contract),
[retained journey meals](scheduling-flexible-source.md#retained-journey-meals)
and [protected arrivals](scheduling-flexible-source.md#immutable-arrival-scope).
The compact **Schedule fields** section stores typed scalar values with immutable
Field paths; adding arrays/objects changes the reviewed structural layout. Do
not append an unbound section or manually overwrite the next section's rows.

## Validation and activation

Reread prepared source edits and report their actual tab/cell ranges. Codex then
rebuilds a complete fresh envelope, reruns `entity-schedule-readiness.cjs`, strict
schema/privacy/full-source preservation and the scheduling regression checks.
No source, booking or finance loss is acceptable. Retain the current reviewed
baseline and history; a matching candidate digest is not its own approval.

Real immediate writes additionally require the authenticated coordinator,
protected source/history, actual save/read-back, host refresh and browser checks.
The current intended allowlist is Leslie only; profile selection grants no edit
permission. Emily can be added when her Google account is supplied. Follow
[coordinator activation](scheduling-transactions.md#optional-compact-structural-coordinator).
Direct grid edits need the documented maintenance/revalidation path because a
Google ScriptLock cannot lock an owner's raw grid edits. No additional code
upload should be needed for ordinary supported itinerary edits after setup;
new source structures still require a reviewed migration.
