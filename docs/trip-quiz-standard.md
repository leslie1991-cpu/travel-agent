# Trip knowledge quizzes

Google Sheets owns each trip's optional `overview.quiz` object in Website Data!M2.
The shared application renders it; do not hardcode real trip questions, answers,
booking details or reading articles in application code or test fixtures.

## Question bank and themed sets

Keep the original quiz in `overview.quiz`. Additional question-bank versions use
`versionIds` containing one to nine additional stable quiz IDs, in source order.
Store each additional quiz in its own L:M configuration row: L is `quiz <id>` and
M is a complete `{id,title,questions}` JSON object with the same ten-question
contract below. This imports as `sections.quiz[id]`. Separate cells avoid growing
the overview beyond the Sheets cell-size limit; do not duplicate the primary
questions or place real questions in GitHub. Preserve the original quiz intact.

For example, `overview.quiz.versionIds` can contain `example-v2` through
`example-v10`, with a matching `quiz example-v2` row for the second version.
The version ID must match its row key. All IDs must resolve; orphan quiz
rows, duplicate version IDs and unexpected fields are rejected. Require
distinct bilingual question prompts and stable question IDs across the bank,
rather than shuffled copies. Each stored version has ten questions
and every question still has four options and a valid reading reference.

A single existing quiz remains valid without `versionIds`. Do not silently
drop configured versions or questions. Preservation blocks missing records and
reports ordering/content changes. Additional versions are additive records, so
enabling the collection does not replace Version 1's header or questions.

The visitor-facing menu uses optional `overview.quiz.themes`: five or six
prepared sets, each with `{id,title,icon,questionIds}`. `title` is bilingual;
`icon` is one of `food`, `globe`, `book`, `attraction`, `quiz`; `questionIds`
contains exactly ten distinct IDs from the existing question bank. IDs/titles
must be unique, theme IDs cannot collide with bank IDs, references must resolve,
and questions cannot repeat between themes. Unknown fields remain rejected.
Store theme selection/order in Sheets, not trip-specific renderer branches.
Use food, geography, history/culture, attractions and mixed questions; add a
second food set only with enough worthwhile material. Retain unselected bank
questions and original versions in full instead of deleting records to recategorise.

A quiz has a stable `id`, bilingual `title` and exactly ten `questions`. Each
question has a stable `id`, bilingual `prompt`, exactly four bilingual `options`,
a zero-based integer `answer` (0–3), bilingual `explanation`, and a reading
`source`. The source contains `section`, JSON-pointer `path` and bilingual `label`.
For example, a synthetic question entry could be:

```json
{
  "id": "historic-quarter",
  "prompt": ["What is this quarter known for?", "这个街区以什么闻名？"],
  "options": [["Merchant houses", "商人民居"], ["Ski slopes", "滑雪场"], ["Desert dunes", "沙丘"], ["Glaciers", "冰川"]],
  "answer": 0,
  "explanation": ["The reading describes a preserved merchant quarter.", "文章介绍了一处保留的商人街区。"],
  "source": {"section": "route 2099-01-01", "path": "/stops/0/guide/about", "label": ["Historic quarter", "历史街区"]}
}
```

The source section is `overview`, `arrival YYYY-MM-DD` or `route YYYY-MM-DD`.
Its pointer must resolve to prepared text in that section; the quiz cannot cite
itself. Unknown fields, incomplete bilingual pairs, duplicate IDs/prompts/options,
wrong question/option counts, invalid answer indices and broken references fail
schema validation. Reference validation establishes that evidence exists, not
that a question or translation is semantically correct. Review every question
against the current reading, preserving uncertainty about future services.

Use cultural, geographic, food, transport and attraction facts from the actual
trip. Avoid private bookings, passenger data, financial transactions or questions
that present unsettled plans as confirmed. Answers/explanations are intentionally
public in the client export: this is a casual knowledge quiz, not a secure exam.

## Interaction and placement

- Show the compact Launch quiz! / 开始测验！ action immediately below overview
  weather and at the beginning of Day 1. Day 0 never receives the Day 1 action.
  Do not add a version/question-count caption beside it. No configured quiz
  means no empty widget or placeholder.
- Every launch opens Choose a theme first, including when an attempt is saved.
  Use compact topic-icon buttons with Not started, Continue or Done and a score.
  Completed themes have a checkmark and tinted border/background; colour is not
  the only indicator. Selecting a theme resumes its saved attempt or results.
  A Themes action returns to this chooser without resetting anything.
- Open a native modal dialog with one question at a time, four answer buttons,
  progress and an accessible close control. Keep close/language/theme controls
  reachable while scrolling. Activating an answer by touch, click, Enter or Space
  immediately records it and advances; no separate Next or See results action.
  Move focus to the new question heading, not another answer button.
- Keep a compact numbered question bar below the answers, with distinct current
  and answered states plus accessible labels. Revisit answered questions and the
  first unanswered question; later questions stay disabled. Previous selections
  remain visible and can be changed before completion. Selecting the same option
  again also advances. Do not double-count revisions or accept stale answer events
  for another question. Remember the current question when reopening the browser.
- Answering the final outstanding question opens results. Never reveal correctness,
  explanations, answer-key styling or a running score before all ten answers.
  Completed attempts are final until Try again starts a fresh attempt.
- Only after all ten submissions, show the score out of ten and all ten correct
  answers, explanations and reading labels. Open the review disclosures initially
  so every correct answer is visible; users can collapse them. Include a wrong
  selection beside its correct answer, and use text labels rather than colour
  alone. Try again resets only that attempt and hides the answer key again.
- Closing and reopening the dialog on the same page resumes its attempt.
  Language/theme changes retain progress. Different trip keys never share an
  attempt. Themes and selected players keep separate attempts. Retrying resets
  just that attempt, preserves its latest/best completed score and hides feedback
  until all ten new submissions. Changed quiz content invalidates its old answers
  and scores; don't award completion for an obsolete question set.
- Native Escape/focus trapping and close/backdrop dismissal return focus to the
  launch control. Use the shared type, palette and restrained spacing roles.
  Long options/explanations wrap naturally; never clip or horizontally scroll
  reading text to force a narrow layout.

## Remembering progress on a phone

Use first-party `localStorage` for local attempts, not cookies, cache or tracking.
The optional user-authorised Sheets results service below is separate from local
answer/position storage.
Persist selected player and each trip/player/theme's answers (including an
unchecked current choice), submitted count, current question index, completion, latest/best scores,
record version and content fingerprint. Do not store names, question text,
booking data or documents in progress records. Validate restored field types,
answer ranges, prefix/order, current index, completion, scores and fingerprint; ignore malformed
or stale records without breaking the quiz. If storage is blocked/full, keep the
current in-memory attempt functional and say that it lasts for this visit only.

The [shared header profile](user-profile-standard.md) uses prepared
`overview.participants` IDs/names, plus Guest for an unselected person (the
existing `device` progress ID). Do not add a quiz-specific selector. Remember
the choice on this browser; never
infer identity from bookings or claim that selecting a name authenticates it.
Different people sharing a browser can select separate profiles, but these
profiles are not access controls. No account is introduced. Without the optional service below, the leaderboard is local to this browser.

Progress survives closing/reopening the same browser on the same origin. Clearing
site data or private-session cleanup removes it. Another phone/browser will have
its own progress. Local preview ports and the published hostname also have separate
storage. Cross-device identity requires a separately authorised authentication design;
shared result syncing uses the explicitly authorised service below. Without it, do not imply cookies or a saved player name provide that sync.

## Browser-local leaderboard

Show a compact, initially collapsed Leaderboard below the theme chooser. Rank
players by the sum of their best completed scores across current themes. Display
completed-theme count and points out of the full available total so different
coverage is explicit. Final results show an initially open leaderboard for that
same theme, scored out of ten. Ties share rank (1, 1, 3); stable source order breaks
presentation ties. Include completed zero scores, but exclude unfinished first
attempts and players without a completed result. Use a clear empty state.

Read existing validated trip/player/theme progress, including retained bests during
retakes. Better retakes replace one theme's best; never add every attempt together.
Exclude stale source fingerprints and removed profiles, and preserve trip isolation.
Reading rankings must not switch profiles or write scores. Use prepared bilingual
participant names and escape them; do not introduce another name list or write
scores to trip-content Sheets cells, the trip export or GitHub. The explicitly
authorised service below may write only to its fixed Quiz Results tab. Highlight the selected player and use
semantic table headers/caption with shared typography, compact padding and no
horizontal scrolling. Show no leaderboard or scores on question screens.

Label rankings as this browser's results. People playing on separate phones do
not share a leaderboard; selecting a name is not authentication. With blocked
storage, rank only the current visit's in-memory records. Shared rankings require the user-authorised optional service described below.

## Optional shared results

[Quiz-results sync](quiz-results-sync.md) documents the explicitly authorised
website → Quiz Results exception. Strict optional `overview.quiz.sync` contains
only `endpoint`, a real deployed Google Apps Script `/exec` URL. The service uses
current prepared players, themes and question keys, writes fixed results rows,
computes scores itself, preserves retake bests and returns minimal shared summaries.
Local answer storage remains the fallback; device-only attempts stay unshared.
Show shared completion/progress on the chooser and acknowledged server scores on
the leaderboard, including prepared players with no completed quizzes. Never
label unread remote state as unplayed or a failed/opaque request as synced.
No deployment/transport verification means no activation claim. Do not add a
placeholder endpoint or expose OAuth credentials. See the dedicated document for
headers, outbox replay, identity limits and exact activation/release gates.

## Checks and release

`test-trip-quiz.cjs` is part of the Node 24 suite. It checks strict schema and
source references, export/privacy, question preservation, scoring/revision,
all-correct/all-incorrect results, retry, per-trip isolation, stale-content reset,
bilingual markup and escaping. Also test theme references/preservation, chooser-first
launch, no count caption, completed-state labels, simulated reloads, unchecked-choice
resume, automatic advancement, prior-answer edits, question navigation, stale-event
protection, latest/best scores, trip/theme/player isolation and blocked/corrupt storage.
The source-render audit enforces launcher
placement and quiz structure through language/theme round trips. Quiz headers,
questions, answers, references and ordering participate in preservation checks.

These source/VM checks do not establish browser keyboard behaviour or layout.
Review both current quizzes at phone/desktop widths, English/Chinese and light/
dark themes, including close/reopen, Escape, answer-button keyboard controls, question-bar navigation, focus
return, reload/player switching, text resizing and long answer reviews before publication. Keep trip
snapshots private and follow the existing release gate. External plugin sync
remains pending unless independently verified.
