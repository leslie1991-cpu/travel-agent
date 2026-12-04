# Real-trip scheduling source checklist

This is the Normal Chat input checklist from the paired 4 December 2026 source
audit. Both current compact sources passed schema, privacy and preservation with
zero populated-field losses. Scheduling remains disabled: the audit reports four
Japan findings and five China findings below. These are readiness findings, not
missing itinerary content or permission requests. Google deployment and browser
verification remain separate Codex work.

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
