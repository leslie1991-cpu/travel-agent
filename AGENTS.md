# Emilie Travel — agent instructions

Read [canonical travel rules](rules/travel-operating-rules.md) and [spreadsheet procedures](Travel_Spreadsheet_Operating_Rules.md) before trip work. Read relevant profile/history memory for preferences and experiences; do not replace its automation. `GPT_Instructions.txt` is a generated compatibility snapshot, never a separately edited policy source.

For `website/` changes, also read [website operating rules](rules/website-operating-rules.md), website/AGENTS.md, website/STYLE-GUIDE.md, website/README.md and docs/website-migration.md. Use the strict schema and export policy; do not copy their field definitions into independent instructions.

The canonical source catalog is integrations/leslie-travel-agent/sources.json. After changing a listed source, run `python3 scripts/sync_instructions.py build`, `python3 scripts/sync_instructions.py check` and `python3 scripts/test_instruction_sync.py`. Inspect semantic conflicts; digest checks cannot resolve them. Read docs/instruction-sync.md for downstream verification. Do not claim the external plugin is synchronized from a local build alone.

Work from main on feature branches; preserve unrelated work. Run relevant tests and record actual outcomes. Keep real trip data, credentials, bookings, raw Sheets and generated itineraries out of GitHub. Verify a commit is deployed before calling it live. Instruction-only work does not require site publication. Keep restricted-access review paused unless separately authorized.
