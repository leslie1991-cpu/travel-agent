# Shared traveller profile

Expense form exception (Leslie, 7 December 2026): portraits inside expense
dialogs are decorative parts of the participant-selection label. Tapping the
photo selects that person; it must not open profile details or create a second
interactive target. Keep the portrait and accessible checkbox/name. This does
not change the account chooser or portrait inspection elsewhere in the app.

## Account chooser and profile details

Leslie's approved interaction separates identity selection from inspecting a
person. Clicking the top-bar profile control opens only the compact original
chooser: Guest and the prepared accounts. A name/tick row selects the active
account and closes the chooser. The portrait beside a name is a separate button:
it closes the chooser and opens that person's details dialog, without switching
the active account. This requires the second click inside the chooser.

Portraits beside names in flights, seat popups, quiz rankings/results and dinner
voters open the same details dialog directly. Trip-menu portrait actions are
siblings of the navigation link, never buttons nested inside a link. Keep this
inspection behavior independent of quizzes, votes, outboxes and editor identity.
Portrait stacks retain the compact 24px circles and 6px overlap, including when
portraits are clickable. Use no inter-circle gap; preserve the background rim
and black photo outline. Hovered or keyboard-focused portraits rise above their
neighbours so the full circle and focus indicator remain visible. Individual
portrait/name rows and the account chooser keep their existing spacing. Guest
and named chooser rows share a 44px portrait column and identical name/checkmark
alignment. A separate portrait action must not introduce another name indent.
The detail dialog contains a larger portrait and the person's available source-
linked information; it contains no identity chooser. Unknown booking IDs with an
explicit source portrait may show that portrait/name but never borrow a roster
person's quiz scores by guessing from a name or image.

Use a native, labelled dialog with an accessible close action, Escape/backdrop
close, and focus return. When launched from a dropdown, return focus to that
closed dropdown's summary; otherwise return to the originating portrait. Guest
has no invented personal profile. Keep shared type/spacing roles, both languages,
themes and missing-photo fallback. The 112px portrait is an image size, not a new
text role. Do not put implementation-status prose in the product's profile card.

PR #11 implements this interaction, current-trip quiz summaries and a source-
roster trip count/list. Cross-trip scores and an integrated leaderboard remain
unfinished; omit unavailable statistics. Browser verification/publication remain pending.

Names/portraits come from Registry-owned Users and Profile media. Trip lists join each trip's participant
references. Leslie explicitly chose to include upcoming trips in the displayed
“Trips attended” count. Count distinct registered trips with that exact stable
participant ID in the available public roster, including upcoming memberships;
show their localized trip names. Use the newest active-trip feed when available.
Never infer membership from names, portraits or archive entries without rosters.
This display statistic does not certify completed travel or change the source
planned/attended/unconfirmed participation distinctions. Unknown booking profiles
without a roster identity get no borrowed trip statistics. Completed travel-history
places belong to the person explicitly linked in that source; do not attribute
one person's visits to every profile.

Quiz completion, best scores and ranking derive from validated per-trip/theme
results, never editable counters in Users. Identify the trip and result scope.
Browser-local progress remains labelled as local, and missing shared records
must not imply that someone never participated. Use acknowledged service results
for shared comparisons; do not invent a cross-trip rank by summing incompatible
banks. Preserve fingerprints, historical themes, ties and existing retry/outbox
isolation. Switching who is viewed must not transfer answers, votes or progress.

The first implementation must distinguish available local/current-trip stats
from unavailable cross-trip/shared data. Do not claim a global profile dashboard
is connected before the shared-profile join and results services are verified.
Opening or selecting a profile never grants editor permissions. This proposal
does not authorize publishing or changing real attendance/results data.

## Existing profile chooser

The header's profile control sits immediately left of the hamburger. A new
browser starts as Guest / 访客: a dotted circle containing a quiet head-and-shoulders silhouette and a compact label.
Opening it offers only Guest and the current trip's prepared `overview.participants`
in source order. Reuse their bilingual names, IDs, image keys and existing
portrait fallback. Never infer people from bookings or hardcode a four-name list.
A selected traveller uses their portrait circle; missing/broken portraits remain
blank circles with an accessible name. Appearance belongs inside About as a
compact, accessible System / Dark / Light selector; remove the appearance action
from the hamburger. Default to System without a valid saved choice, preserve
existing saved dark/light choices and persist explicit selections. Only System
follows operating-system colour changes. Keep bilingual labels and a clear
selected state without changing identity or expense settings.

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

Use native keyboard-operable disclosures and buttons. Selecting the name/tick row closes
the chooser and restores summary focus. The separate portrait action opens the
information dialog without changing the selected user. Escape closes it and restores focus;
clicking outside closes it. Only one header disclosure should be open at once.
The profile and hamburger share a native exclusive disclosure group. Close the
peer synchronously on summary activation, with a toggle fallback for programmatic
opening; do not rely solely on queued toggle events. Outside taps, Escape and
switching Overview/Day/Bookings/About dismiss either menu, with summary focus
restored on Escape. Keep this behavior in the shared header initialization,
independent of which view is visible.
Use restrained spacing, shared type/color tokens, 44px header/option targets,
normal focus styles and both light/dark palettes. Hide the redundant decorative
brand image on narrow phones to make room; retain the app name. Header reflow
and wrapping option labels preserve access when text is enlarged. Guest's label stays visible;
a selected portrait has an accessible bilingual profile name.

`test-user-profile.cjs`, quiz and voting regressions enforce identity isolation,
storage fallback, menu structure, source immutability and event behavior using
synthetic data. Real mobile/desktop rendering, touch, keyboard focus and
bilingual/light-dark visual checks remain release gates. This UI needs no
Sheets changes for profile selection and never writes source data from the UI.
External Travel Agent plugin synchronization remains pending until verified.

## Portraits beside names

Use the shared `travellerIdentity` component for structured named identities in
quiz leaderboards/results and explicitly linked flight passenger/seat views.
Pair a 20px source portrait with the existing name using a 6px inline gap and
inherited typography. Keep the name visible and allow natural wrapping; avoid
a separate portrait row, initials or a repeated accessible name. Portraits are
decorative when adjacent to text. Missing/broken photos retain a blank circle,
including inside modals.
Every prepared portrait photo has a thin 1px black circular outline inside its
existing bounds. Apply the outline as a fixed, noninteractive overlay inside
the shared avatar. Enlarge the image uniformly by 4% beneath that outline and
clip to the circle so baked-in white photo edges do not leave a gap. Preserve
portrait sizes, stack spacing and the existing empty/Guest indicators.

Resolve an exact current `overview.participants[].id`, or an explicit prepared
flight traveller `portrait` image key. Booking-specific IDs may differ from the
profile IDs; prepare their portrait links in Sheets rather than renaming people
or adding hidden aliases in code. An explicit valid portrait key also works for
an otherwise unknown booking ID. Unknown records without either source link
keep their original plain name. Do not infer a portrait from booking
names, translated labels or free prose. Flight names remain exactly the
prepared booking display names, even when the participant profile name differs.
Profile selection, scoring, bookings and stored source data remain unchanged.
The profile chooser already pairs its source portrait and name; voter stacks
stay compact instead of reintroducing their removed visible name list.

Enforce source-linked portraits across flight rows, assigned-seat popups,
profile/menu avatars, quiz results/leaderboards and dinner voter stacks using
the shared identity and portrait components. Regressions cover all four
prepared source portraits, both exact-ID and explicit-key booking links,
unknown IDs without links, bilingual booking-name preservation and source
immutability. Rendering cannot repair missing source links by guessing a person.

Trips with a participant roster enable `overview.flightPortraits: "required"`
in Website Data. Each flight passenger must then match an exact roster ID or
supply an explicit resolvable `portrait` key. Keep booking IDs and names intact.
An exact linked participant with no prepared image remains valid and shows the
existing blank circle; do not invent a photo. A future non-roster traveller needs
an explicit source portrait link or a prepared roster entry, never a name match.

The release checker requires this policy for every trip with participants.
Historical baselines without the policy remain readable for comparison;
removing an enabled policy is an unapproved preservation change. Synthetic
schema/export/preservation tests enforce those migration and identity boundaries.
