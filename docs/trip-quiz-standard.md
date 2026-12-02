# Trip knowledge quizzes

Google Sheets owns each trip's optional `overview.quiz` object in Website Data!M2.
The shared application renders it; do not hardcode real trip questions, answers,
booking details or reading articles in application code or test fixtures.

## Ten versions per trip

Keep the original quiz as Version 1 in `overview.quiz`. To provide ten versions,
add `versionIds` containing the nine additional stable quiz IDs, in display order.
Store each additional quiz in its own L:M configuration row: L is `quiz <id>` and
M is a complete `{id,title,questions}` JSON object with the same ten-question
contract below. This imports as `sections.quiz[id]`. Separate cells avoid growing
the overview beyond the Sheets cell-size limit; do not duplicate the primary
questions or place real questions in GitHub. Preserve the original quiz intact.

For example, `overview.quiz.versionIds` can contain `example-v2` through
`example-v10`, with a matching `quiz example-v2` row for the second version.
The version ID must match its row key. All nine IDs must resolve; orphan quiz
rows, duplicate version IDs and unexpected fields are rejected. Require 100
distinct bilingual question prompts and stable question IDs across all ten
versions, rather than ten shuffled copies. Each version still has ten questions
and every question still has four options and a valid reading reference.

A single existing quiz remains valid without `versionIds`. Do not silently
drop configured versions or questions. Preservation blocks missing records and
reports ordering/content changes. Additional versions are additive records, so
enabling the collection does not replace Version 1's header or questions.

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
  No configured quiz means no empty widget or placeholder.
- Open a native modal dialog with one question at a time, four labelled radio
  options, progress, an explicit Next question action and an accessible close
  control. Keep the close/language/theme controls reachable while scrolling.
- Selecting an option does not navigate; Next question submits it, locks it and
  immediately advances. The last action is See results. Never reveal correctness,
  explanations, answer-key styling or a running score during the attempt.
  Repeated clicks cannot increase the score or skip an unanswered question.
- Only after all ten submissions, show the score out of ten and all ten correct
  answers, explanations and reading labels. Open the review disclosures initially
  so every correct answer is visible; users can collapse them. Include a wrong
  selection beside its correct answer, and use text labels rather than colour
  alone. Try again resets only that attempt and hides the answer key again.
- For collections, show one compact native Version selector above the question
  or results, with per-version score/in-progress status and a Next version action
  after a completed set when a later version exists. Switching versions resumes
  their independent attempts, including an unchecked selection. Retrying resets
  only the selected version. Do not fill the day/overview with ten launch buttons.
- Closing and reopening the dialog on the same page resumes its attempt.
  Language/theme changes retain progress. Different trip keys never share an
  attempt; different versions keep separate attempts, and changed quiz content
  invalidates only that version's stale attempt. Attempts stay in
  page memory, not Sheets, cookies or a tracking service; a page reload resets
  them. No leaderboard, personal data collection or scoring backend is added.
- Native Escape/focus trapping and close/backdrop dismissal return focus to the
  launch control. Use the shared type, palette and restrained spacing roles.
  Long options/explanations wrap naturally; never clip or horizontally scroll
  reading text to force a narrow layout.

## Checks and release

`test-trip-quiz.cjs` is part of the Node 24 suite. It checks strict schema and
source references, export/privacy, question preservation, scoring/locking,
all-correct/all-incorrect results, retry, per-trip isolation, stale-content reset,
bilingual markup and escaping. The source-render audit enforces launcher
placement and quiz structure through language/theme round trips. Quiz headers,
questions, answers, references and ordering participate in preservation checks.

These source/VM checks do not establish browser keyboard behaviour or layout.
Review both current quizzes at phone/desktop widths, English/Chinese and light/
dark themes, including close/reopen, Escape, radio keyboard controls, focus
return, text resizing and long answer reviews before publication. Keep trip
snapshots private and follow the existing release gate. External plugin sync
remains pending unless independently verified.
