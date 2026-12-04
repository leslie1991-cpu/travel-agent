# Canonical rules and external plugin synchronization

GitHub is the source of permanent rules and code. Google Sheets is the trip-data
interface; the existing finance query is the sole actual-expenditure source.
Keep the website and Leslie Travel Agent separate. Do not create another
application, database, receipt dashboard or independently evolving rule set.

Read AGENTS.md and docs/instruction-authority.md first for ownership and conflict resolution, then GPT_Instructions.txt and
Travel_Spreadsheet_Operating_Rules.md for travel operations, and
website/STYLE-GUIDE.md and website/README.md for application/data contracts.
Preserve travel memories and their existing automation.

Normal Chat / Travel Agent owns Gmail, evidence, cancellation/supersession
checks, planning/research, booking/insurance preparation, financial source
interpretation and source Sheet updates/read-back. Codex owns prepared live
Sheet imports, schemas, code/UI, tests, privacy/preservation and PRs. Codex must
not retrieve email, request Gmail access or reconstruct missing bookings; report
trip, hotel key, cell and field to Normal Chat. Routine requested website changes
may be published by Codex to the existing Cloudflare host after required checks
under AGENTS.md’s standing website publication authorization. Work Chat handles
the legacy Sites workflow only when specifically requested.

Actual expenditure from the existing finance query is independent of hotel
booking/planning cost from prepared stays.<hotel>.cost. Booking cost includes
active rooms after booking discounts, intended guests, verified nights and
original currency; do not deduct gift-card purchase discounts again. They need
not reconcile. Never feed booking totals into the expenditure dashboard or
expose payment methods, card/gift-card data, rewards, receipts or raw emails.

## Synchronization procedure

External Leslie Travel Agent plugin synchronization is **pending / unverified**.
Repository edits alone do not establish that the plugin has loaded them.

1. After the reviewed rules are merged, record the exact commit SHA and changed
   canonical files. Have Normal Chat / Plugin Creator inspect the installed
   plugin's current capabilities and memory automation before modifying it.
2. Verify whether the plugin can retrieve the current GitHub canonical files
   dynamically. If supported, configure that lookup at the start of relevant
   work, with a visible version and a failure path that reports unavailable
   rules. Do not silently fall back to stale instructions.
3. If dynamic retrieval is unsupported, retain a minimal bootstrap plus a
   versioned instruction bundle sourced from those canonical files. Record the
   Git SHA, import time, plugin version and changed sections in the handback.
   The bundle is a derived copy; make permanent rule edits in GitHub first.
4. Read back the configured plugin instructions and verify its loaded version,
   financial-source separation, missing-cost behavior, responsibilities and
   unchanged memory automation. Only then record synchronization as verified.
5. LEARN! updates the canonical rules and reports downstream synchronization
   status. Do not claim completion based solely on saving GitHub files, sending
   a handover prompt or receiving a proposed plugin edit.

No plugin capabilities or memories were modified by this documentation change.

## Reproducible derived package

`website/scripts/build-travel-rules.cjs` exports `build(repositoryRoot, exactSHA)`
and `verify(package, repositoryRoot)`. It reads canonical files from the exact
Git object, not an uncommitted working copy, and records SHA-256/byte counts.
The package files are listed in docs/instruction-manifest.json at that same
commit, including the permanent website design rules moved out of AGENTS.md.
Historical commits without a manifest retain the original five-file package.
Do not omit a newly extracted rule file from the manifest.
Keep generated packages private or as derived release artifacts, not a second
editable instruction set. Size is reported without truncation; the installed
plugin's instruction/context limits remain unverified.

For dynamic retrieval, Plugin Creator must first prove that the installed plugin
can fetch GitHub. Resolve the current reviewed main commit once, then retrieve all
canonical files at that same SHA and follow referenced contracts as needed.
Record the loaded SHA. If retrieval fails, report unavailable canonical rules;
do not silently call an older copy current. Keep existing tools/memory automation.
If dynamic retrieval is unavailable, import the reproducible derived package and
verify its hashes/version after read-back. Do not manually edit that derived copy.

This builder does not connect to or update the installed plugin, establish
dynamic retrieval support, or make synchronization verified. Those checks remain
pending for plugin `plugin_a8870798c5b88191a40c2f415e2ea2f3`.
