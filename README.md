# Emilie Travel and Leslie Travel Agent

One set of permanent instructions, Google Sheets for travel data, and separate
tools for planning, development and publication. This repository contains the
existing Emilie Travel application and the Travel Agent's canonical instructions.

- Start with the single root [AGENTS.md](AGENTS.md), which also covers website
  work, and [instruction ownership](docs/instruction-authority.md).
- Find feature contracts, architecture and historical records in the
  [documentation guide](docs/README.md).
- Check [current integration status](docs/current-status.md) before interpreting
  older audits or claiming a service is live.
- Use [the website developer guide](website/README.md) for import/build/release
  commands and [the style guide](website/STYLE-GUIDE.md) for shared tokens.

The shared Registry owns trip metadata and users. Each trip workbook owns its
trip content. Production uses `Website Data`; the normalized dummy workbook is a
staged replacement, not a second live source. GitHub holds images/artwork; Sheets
holds their references, captions and content. Actual expenditure comes only from
the existing finance query.

Run the regression suite from this directory with Node 24:

```sh
npm --prefix website/itinerary-editor ci --ignore-scripts --no-fund --no-audit
node website/scripts/test-website.cjs
```

Individual regressions live in `website/tests/`; the suite discovers them
automatically. Reusable synthetic data lives in `website/tests/fixtures/`.
Application tooling lives in `website/scripts/` and never imports test cases.

Documentation and instruction-package checks are part of that suite. A fast
documentation-only check is `node scripts/check-repository-docs.cjs`.
Tests do not establish Google deployment, browser QA or Sites publication.

Keep private captures, booking evidence, generated trip pages and credentials out
of Git. Preserve the existing memory files and `Travel OS Learn` workflow;
`memory/profile/README.md` and `memory/history/README.md` are generated mirrors,
not separately editable instructions. External plugin synchronization remains
pending until the installed plugin's instructions and behavior are verified.
