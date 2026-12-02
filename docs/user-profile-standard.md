# Shared traveller profile

The header's profile control sits immediately left of the hamburger. A new
browser starts as Guest / 访客: a dotted circle containing a quiet head-and-shoulders silhouette and a compact label.
Opening it offers Guest and the current trip's prepared `overview.participants`
in source order. Reuse their bilingual names, IDs, image keys and existing
portrait fallback. Never infer people from bookings or hardcode a four-name list.
A selected traveller uses their portrait circle; missing/broken portraits remain
blank circles with an accessible name. The shared appearance action belongs
immediately after About in the hamburger, with an icon and bilingual mode label.

Store only the selected opaque participant ID in first-party localStorage at
`emilie-profile:v1`, shared across trips on the same origin. Validate it against
the current source participant list; an absent or unavailable ID resolves to
Guest. Blocked storage uses an in-memory selection for the current visit.
Different ports, devices, browser profiles and the live site have separate
preferences. This is self-identification, not authentication or owner access.

Quizzes and dinner voting use this one selection without additional identity
pickers. Guest maps to the existing `device` quiz identity and cannot vote.
Keep all existing trip/player/theme progress, named/guest results, dinner
records and retry outboxes intact. Switching profiles resumes that person's
own state, returns an open quiz to its chooser and refreshes visible dinner
controls without collapsing disclosures. It must never transfer answers, best
scores, votes or pending requests to another person. Legacy separate feature
identity preferences are ignored, without deleting their existing records.
Shared results/vote services retain their existing scope and activation gates.

Use native keyboard-operable disclosures and buttons. Selecting a profile closes
the popup and restores summary focus. Escape closes it and restores focus;
clicking outside closes it. Only one header disclosure should be open at once.
Use restrained spacing, shared type/color tokens, 44px header/option targets,
normal focus styles and both light/dark palettes. Hide the redundant decorative
brand image on narrow phones to make room; retain the app name. Header reflow
and wrapping option labels preserve access when text is enlarged. Guest's label stays visible;
a selected portrait has an accessible bilingual profile name.

`test-user-profile.cjs`, quiz and voting regressions enforce identity isolation,
storage fallback, menu structure, source immutability and event behavior using
synthetic data. Real mobile/desktop rendering, touch, keyboard focus and
bilingual/light-dark visual checks remain release gates. This UI needs no
Sheets changes, introduces no new trip schema and never writes source data.
External Travel Agent plugin synchronization remains pending until verified.

## Portraits beside names

Use the shared `travellerIdentity` component for structured named identities in
quiz leaderboards/results and explicitly linked flight passenger/seat views.
Pair a 20px source portrait with the existing name using a 6px inline gap and
inherited typography. Keep the name visible and allow natural wrapping; avoid
a separate portrait row, initials or a repeated accessible name. Portraits are
decorative when adjacent to text. Missing/broken photos retain a blank circle,
including inside modals.

Resolve only an exact current `overview.participants[].id`; unknown/unlinked
records keep their original plain name. Do not infer a portrait from booking
names, translated labels or free prose. Flight names remain exactly the
prepared booking display names, even when the participant profile name differs.
Profile selection, scoring, bookings and stored source data remain unchanged.
The profile chooser already pairs its source portrait and name; voter stacks
stay compact instead of reintroducing their removed visible name list.
