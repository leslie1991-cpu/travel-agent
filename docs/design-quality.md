# Emilie Travel design quality

Good design makes the next action and the information hierarchy clear. For this
site, that means a calm, compact travel notebook: warm surfaces, restrained color,
consistent typography, watercolor artwork and useful details revealed on demand.
Preserve the approved flight, hotel, timeline and map patterns. Do not turn the
site into an oversized dashboard or copy another design system's appearance.

These principles guide judgment. The stylesheet supplies the implementation
defaults. Automated contracts catch measurable regressions; they do not establish
that a page is beautiful, usable or fully accessible.

## Research findings and application

| Principle | Application to Emilie Travel | Enforcement |
| --- | --- | --- |
| Clear hierarchy | Make the day/location and activity headings easy to scan. Supporting metadata should be quieter. Avoid competing headings, uniformly bold text and oversized secondary buttons. | CI checks the shared type-scale hierarchy. Browser and visual review check the actual result. |
| Proximity and alignment | Group related information with smaller gaps than the space between groups. Align actions, references and passenger columns with their containing card's content edge. | Shared components/tokens; source bindings; browser checks for seat-action insets and passenger columns. |
| Restrained spacing | Padding is required, but only enough to keep content away from borders and neighbors. Avoid both cramped edges and empty bands caused by stacked padding and margins. | CI rejects both zero/cramped and oversized shared spacing tokens. Browser checks computed spacing. |
| Repetition with purpose | The same action gets the same icon, label and treatment across trips and languages. An icon or border must communicate something. | Existing shared flight/hotel/map renderers and synthetic regressions, plus design contracts. |
| Progressive disclosure | Show the useful summary first. Expanded content must add information, not repeat the summary. Keep detailed bookings, city context and supporting notes discoverable. | Existing component and deduplication tests protect known cases; content and discoverability need review. |
| Readable typography | Keep one system font stack, a small set of text roles, sentence case and tabular numerals for aligned times/prices. Preserve official brands/codes. Do not shrink essential information to fit. | CI checks the shared font and role scale, rejects forced uppercase, and flags legacy small declarations. Browser review covers actual text. |
| A clear action hierarchy | Use emphasis for the action that matters in that context. Keep secondary actions quiet and content-width. Separate visual size from a usable pointer/touch target. | Shared compact/dense/navigation size roles; browser target geometry and visual review. |
| Honest states | Distinguish available, missing, pending, selected and disabled states. Do not fabricate seats, prices or documents. Buttons perform actions; links navigate. | Existing schema/export/component tests; browser checks accessible control names and current states. |
| Useful content | Prefer specific information and natural advice. Remove redundant summaries and generic boilerplate without losing source requirements. | Existing preservation and known deduplication regressions; editorial review of meaning. No blanket text-deletion heuristic. |
| Responsive composition | Test real phone widths, long names, Chinese text, missing data and expanded cards. Keep core information accessible when text grows. Do not hide page overflow to mask a broken layout. | CI rejects blanket root overflow hiding. Browser audit measures overflow and clipping in each tested state. |
| Accessible interaction | Provide visible keyboard focus, sufficient contrast, meaningful names and usable target size/spacing. Respect reduced motion. | CI checks palette/focus/motion contracts; browser audit measures supported cases. Keyboard and assistive-technology review remain necessary. |
| Balanced visual character | Use restrained borders, radii, shadows and accent color. Judge the entire component at its intended size, alongside neighboring content. | Visual review against approved components. No automated beauty score or universal border-radius/padding formula. |

The research basis is visual hierarchy, Gestalt proximity, consistency, aesthetic
and minimalist design, progressive disclosure and accessible interaction [1–11].
The aesthetic-usability effect concerns **perceived** ease of use; an attractive
screen can still contain usability defects [3]. Appearance cannot substitute for
task clarity, readable information or functional controls.

## Standards versus local design choices

WCAG requirements are not interchangeable with platform conventions:

- Normal text: at least **4.5:1** contrast; qualifying large text: **3:1** [5].
  Thresholds must not be rounded up to declare a pass.
- Meaningful non-text cues needed to identify controls/states: **3:1** against
  adjacent colors [6]. This does not require every decorative divider or card
  border to be dark. A quiet border is compatible with a clear text-labelled action.
- WCAG 2.2 AA target minimum: **24 × 24 CSS pixels**, with specified exceptions
  including inline links and sufficient spacing [7]. The enhanced **44 × 44**
  criterion is AAA, not a universal AA button-size rule. Native-platform points
  and density-independent pixels are not automatically web CSS pixels.
- Reflow: ordinary content should work at **320 CSS pixels** without requiring
  scrolling in two dimensions. Genuine maps and other inherently two-dimensional
  content have exceptions; surrounding labels and controls do not inherit them [8].
- Text resizing to **200%** must retain content/functionality [9]. Testing a narrow
  viewport alone does not establish that text resizing works.
- User-applied text spacing must not cause loss: line height 1.5×, paragraph
  spacing 2×, letter spacing .12em and word spacing .16em where applicable [10].
  These are override-resilience tests, not a requirement to use those values as
  the site's default design.
- Keyboard focus must remain visible and not be entirely obscured [11]. A scan
  with no keyboard-focused control does not pass a keyboard interaction test.

The site's compact spacing, type roles, warm palette and button variants are
**local design choices**, not research-proven magic numbers. Existing defaults
remain compact: a 32px secondary action can have adequate padding while a 28px
passenger action or 44px navigation control serves a different density/use case.
The approved map action, icon-only and passenger-row controls retain their own
scoped treatment. Do not enlarge every control to match the largest variant.

GOV.UK documents responsive and static spacing scales [4]; it does not establish
an obligatory 8px grid for this app. A spacing scale creates consistency, not an
instruction to increase all whitespace. Optical corrections and content-aware
layouts remain valid when their purpose is clear.

## Mechanical enforcement now in the repository

### Source contracts and CI

```sh
node website/scripts/check-design.cjs
node website/scripts/test-design.cjs
node website/scripts/test-website.cjs
```

`check-design.cjs` audits the shared stylesheet without reading trip data. It
checks bounded shared spacing and size tokens, type hierarchy, one inherited font
stack, sentence-case CSS, zoom restrictions, focus removal, reduced-motion rules
and the solid semantic palette in both themes. It rejects blanket page clipping.
The seat action, its booking content and its passenger groups bind to the same
inset token, addressing the specific edge-flush button defect.

The parser handles the shared stylesheet's nested media/support conditions,
quoted values and comments. It is not a browser cascade engine. More-specific
selectors, inherited opacity, images, gradients and runtime styling still need
rendered checks. The palette check is not a whole-page contrast certificate.

`test-design.cjs` first checks the real shared source, then deliberately breaks
each contract to prove the check fails. It also tests the browser-audit algorithms
using invented geometry and content. These are unit tests, not screenshots or
browser evidence. Existing shared-component, schema, privacy and preservation
tests remain mandatory.

The full Node 24 suite runs in the existing GitHub Actions job. `check-trips.cjs`
also runs the source contracts, so the existing transactional release gate fails
before promoting a candidate whose design contracts are broken. There is no
accept-all baseline or automatic exception mechanism.

The original source audit reported **13 sub-12px declarations**. The typography
review now reports **zero**: all font-size declarations bind to shared named
roles or inherit, apart from the documented zero-size menu-glyph replacement.
The smallest readable role is 12px; reading text uses the body role. Sizes,
weights and local typography overrides are now enforced by mutation-tested
contracts, including scoped guide paragraph bindings that resist legacy stop
styles. This describes source consistency, not rendered accessibility or fit.

See [the attraction guide reading flow](attraction-guide-standard.md) for the
named sections and content-preservation contract. Generate a synthetic shared-
component review with `preview-design-standard.cjs`; real trip pages still need
browser checks across the matrix below.

### Read-only browser audit

In an **approved, available browser session**, use:

```js
const { auditRenderedUI } = require('./website/scripts/audit-rendered-ui.cjs');
const report = await page.evaluate(auditRenderedUI);
if (report.failures.length) throw new Error(JSON.stringify(report));
// Review warnings and any checks marked unverified/not-exercised as well.
```

The function does not navigate, click, focus, modify the DOM or capture images.
Use the normal browser workflow to open a state and then audit it. Reports contain
component identifiers and measurements, not page text, URLs or booking values.
Keep even those reports private when derived from a real-data preview.

It checks current-state page overflow, accessible control names, target geometry
including a spacing-exception screen, seat-button padding/insets, passenger-column
alignment, supported solid-background text contrast, text clipping and the
currently keyboard-focused control. Unsupported color/compositing cases and
ellipsis/spacing exceptions are reported for review, not silently passed. It is
not a replacement for an accessibility tree, axe, keyboard testing or a full
WCAG evaluation.

Exercise the following matrix with synthetic representative content:

| Dimension | Cases |
| --- | --- |
| Width | 320px, 390px, 768px, 1280px |
| Language/theme | English and Chinese; light and dark |
| Surfaces | Overview, arrival/routed/fallback day, Bookings, About |
| States | Collapsed/expanded hotel and flight; weather open; seat dialog; missing fields; long names/addresses |
| Input | Keyboard Tab/Shift+Tab, activation, Escape, dialog focus return; pointer/touch |
| Resilience | 200% text resizing, applicable text-spacing overrides, reduced motion |

Native dialog behavior and bilingual expansion need real-browser testing [12–13].
The current implementation session's browser interactions were policy-blocked;
this work does not retry or bypass that restriction. Actual browser results
remain **pending** until performed in an approved context.

### Visual judgment remains a release responsibility

Compare the whole component with the approved flight/hotel/timeline examples:
does it have a clear reading order, aligned edges, consistent typography, useful
emphasis, restrained spacing and a comfortable touch target? Does the expanded
state add value? Check the screen, not only an isolated button.

Screenshots can reveal regressions but cannot score taste or prove usability.
Use stable synthetic fixtures and reviewed references; investigate differences
rather than automatically accepting new snapshots. Human review should inspect
both cramped layouts and unnecessary empty space. If browser access is blocked,
report that limit; do not relabel DOM stubs or asset renders as visual QA.

Permanent rules live here and in the linked style/component standards. Changes
to the reviewed bounds or scoped exceptions must explain the design reason and
preserve accessibility and existing behavior. Do not weaken tests merely to make
a new layout pass. GitHub-side rules do not establish that the external Travel
Agent plugin has synchronized; that status remains pending until verified.

No trip Sheet, finance query, booking source, deployment destination or release
authorization changes as a result of these design rules.

## Sources

Primary pages were checked directly where available; the rules above are a
synthesis, not quotations or a claim that every source recommends our exact values.

1. Nielsen Norman Group, [5 principles of visual design](https://www.nngroup.com/articles/principles-visual-design/).
2. Nielsen Norman Group, [10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) and [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/).
3. Nielsen Norman Group, [aesthetic-usability effect](https://www.nngroup.com/articles/aesthetic-usability-effect/).
4. GOV.UK Design System, [spacing](https://design-system.service.gov.uk/styles/spacing/), [typography](https://design-system.service.gov.uk/styles/type-scale/) and [buttons](https://design-system.service.gov.uk/components/button/).
5. W3C, [contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
6. W3C, [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
7. W3C, [target size minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
8. W3C, [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).
9. W3C, [resize text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html).
10. W3C, [text spacing](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html).
11. W3C, [focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).
12. MDN, [native dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog) and [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
13. W3C Internationalization, [text size in translation](https://www.w3.org/International/articles/article-text-size/).

Supplementary platform references: [Apple HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout)
and [Material layout](https://m3.material.io/foundations/layout/understanding-layout/spacing).
They inform comparative research; platform-specific sizes are not treated as web
conformance requirements, and unverified search-summary numbers/quotes were not adopted.
