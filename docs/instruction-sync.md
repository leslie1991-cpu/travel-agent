# Canonical travel instructions and plugin synchronization

## System boundaries

GitHub owns permanent operating rules and code. Google Sheets owns itinerary and
booking data; its existing finance query owns expenditure reporting. Normal Chat
and Leslie Travel Agent research, plan and update data. Codex implements and tests.
Work Chat publishes authorized changes to the existing Emilie Travel project.
These remain separate systems. This integration creates no website, trip database,
new finance query, server or additional credential.

## Canonical sources

`integrations/leslie-travel-agent/sources.json` is the explicit source catalog.

| Source | Authority |
| --- | --- |
| `rules/travel-operating-rules.md` | Shared travel workflows, source authority, preservation, authorization, commands and LEARN! |
| `Travel_Spreadsheet_Operating_Rules.md` | Inspect/write/readback and spreadsheet-specific procedures |
| `rules/website-operating-rules.md`, `website/STYLE-GUIDE.md` | Website behavior and visual rules |
| `AGENTS.md`, `website/AGENTS.md` | Repository and website development entry points |
| `website/scripts/website-schema.cjs`, `source-metadata.cjs`, `export-policy.cjs` | Executable strict source schema and export/privacy rules |
| `website/README.md`, `docs/website-migration.md` | Authoring, validation and release procedures |

The shared Website Schema in Sheets documents authoring requirements. Keep it in
step with executable schema changes; unresolved differences are blockers, not
permission to relax strict validation. The Trip Registry locates current trip
workbooks; read each current Website Data tab before trip updates.

`GPT_Instructions.txt` is a generated compatibility snapshot of shared rules,
spreadsheet procedures and website design instructions. It points to specialized
schema/release sources when needed. It is never independently edited. Profile and
history files remain personal knowledge with their original automation and readable
mirrors; historical policy notes cannot override the current canonical rules.
Those memories, real trip data and credentials are excluded from this distribution.

## What is verified about platform support

Official documentation fetched on 2026-12-01:

- [Skills](https://developers.openai.com/plugins/concepts/skills): packaged skills
  supply workflow instructions; MCP can supply live information. Merely placing a
  GitHub URL in instructions does not establish automatic retrieval.
- [Build plugins](https://learn.chatgpt.com/docs/build-plugins): apps provide data
  and actions; a workflow retrieving documents needs an appropriate app and access.
- [Import and sync plugins from GitHub](https://learn.chatgpt.com/docs/enterprise/plugin-management):
  workspace admins can configure GitHub marketplace imports, daily updates and
  **Sync now**. An existing workspace plugin can retain its ID, sharing and workspace
  settings by using `pluginId` in its marketplace entry, with the exact existing
  package name. The plugin must be in the same workspace and not managed by another
  GitHub source. Future updates then come from GitHub, and archive replacement is
  unavailable. App references and permissions must be preserved; declaring MCP
  servers can make an imported plugin desktop-only.

Package synchronization and runtime instruction retrieval are different mechanisms.
Daily package sync does not guarantee a session has today's main. Runtime retrieval
requires a suitable connected app and successful reads in that session.

The identified plugin is **Leslie Travel Agent**,
`plugin_a8870798c5b88191a40c2f415e2ea2f3`:

```text
plugin://gpt-896b364ecad352d4fb103f908c161445@openai-curated-remote?remotePluginId=plugin_a8870798c5b88191a40c2f415e2ea2f3
```

Its installed package, exact manifest name, apps, source-management state and
workspace-admin eligibility have not been inspected here. This Codex session has
no tool for inspecting/updating Plugin Creator. Local inspection found no installed
package for this plugin. These are access limits, not evidence the plugin lacks
retrieval or GitHub sync capabilities. No marketplace/package has been invented or
activated: replacing an unknown plugin would risk losing its capabilities.

## Build and verify GitHub artifacts

```sh
python3 scripts/sync_instructions.py build
python3 scripts/sync_instructions.py check
python3 scripts/sync_instructions.py status
python3 scripts/test_instruction_sync.py
```

`build` generates `GPT_Instructions.txt` and `sources.lock.json`, including SHA-256
hashes and one source digest. All inputs are allowlisted. No network request, plugin
write or synchronization assertion is performed. `check` detects edits to either
source or generated outputs. `status` also checks drift, then evaluates downstream
operator evidence. Review semantic conflicts yourself; hashes cannot detect them.

## Preferred setup: retrieve canonical sources at runtime

Plugin Creator must first inspect/export the existing plugin and preserve a private
backup of its package and capability inventory. Do not put credentials or private
memories in GitHub. Verify whether its existing GitHub app can actually read this
repository. Do not assume an arbitrary raw URL or plugin instruction is executable.

If supported, configure its existing travel workflow to:

1. Resolve `leslie1991-cpu/travel-agent` main to an exact commit SHA.
2. Read the source catalog, lock and shared rules at that SHA through authorized
   tools. Read spreadsheet procedures for data work; load specialized design,
   schema/export and release files for the corresponding task.
3. Check source hashes using byte-exact tool support where available. If hashing is
   unavailable, disclose that limit; a digest merely repeated by the assistant is
   not independent verification. Do not mix reads from changing main revisions.
4. Report the loaded revision/digest and mode when asked. If fetching fails, disclose
   the last verified snapshot revision; stop tasks needing missing rules, current
   data or access. Do not claim the fallback is current.
5. Load existing profile/history memory through its existing mechanisms. Keep tools,
   commands, Sheets/finance workflow and memory automation intact.

A session should read main again after LEARN! changes it. Never promote a feature
branch's rules to active canonical main before review/merge.

## Alternative: GitHub-managed package sync

If runtime GitHub reads are unavailable but the workspace supports documented plugin
sync, Plugin Creator/admin must export and inspect the **existing complete package**
first. Add it to GitHub only after reviewing it for secrets/private knowledge.
Package its skill instructions from the generated snapshot, retaining all existing
skills, apps, tool references, commands and memory integrations. Configure a build
check to reject package instruction drift. Do not hand-maintain another rule copy.

Prepare a marketplace entry using the plugin's actual manifest name and existing
`pluginId`. Do not substitute its display name or guess app IDs. Review the full
package and import plan before switching source management; preserve a rollback
package and document the migration constraints above. Import only the intended
existing plugin into the same workspace, then inspect its per-plugin sync report.
Use daily sync or **Sync now** after merges, followed by installed readback and a
fresh-session behavior test. Do not add a new MCP server just for instruction sync.

No package or marketplace is committed in this PR because the installed package is
not available for a capability-preserving export. Plugin Creator should prepare the
concrete package changes in a feature PR once it can inspect them.

## Fallback when neither live retrieval nor GitHub management is available

After a reviewed canonical change, generate the snapshot, give Plugin Creator the
exact main commit and `GPT_Instructions.txt` from that commit, and update only the
existing plugin's relevant instructions. Preserve its other skills/apps/memory.
Read back the installed instructions and compare the revision, source digest and
actual body with the generated artifact. Run a fresh-session behavior test. This is
an explicit snapshot install, not automatic sync. It still avoids separately writing
or maintaining the same rules. Until a supported connection is configured, installation
is a required external step and must be reported pending.

## LEARN! and evidence lifecycle

1. Classify a rule versus a personal preference/experience. Review conflicts and
   exceptions. Save a permanent rule once in its canonical source; keep memory facts
   in the existing history/profile targets and their mirrors.
2. The existing **Travel OS Learn** workflow retains history/profile automation and
   adds a `rules` target for reviewed additive shared rules. Dispatching it is an
   authorized write to main, as before. Do not use it for conflicting replacements,
   schema/code edits or unrelated user statements; use a reviewed feature PR.
3. Regenerate/check instruction artifacts and run regressions. Rules updates
   automatically change the digest; old verification becomes stale. Memory-only
   updates do not invalidate rule hashes and continue through existing mirrors.
4. Perform the configured runtime/package/snapshot synchronization externally.
   Read back the installed version and test a new session with: source authority,
   finance-query-only reporting, preservation of optional stops, Amap search labels,
   task-specific restrictions, LEARN! routing and all pre-existing capabilities.
5. Record reviewed evidence in `integrations/leslie-travel-agent/verification.json`
   on a branch. Keep raw transcripts/private data outside GitHub. Include a safe
   evidence locator or sanitized report of actual readback, not a fabricated receipt.

Initial `verification: null` means unverified. A real operator attestation has:

```text
pluginId: existing plugin ID
verification:
  sourceDigest: exact lock sourceDigest
  snapshotSha256: exact generated snapshot SHA-256
  commit: 40-character main commit from which sources were loaded
  checkedAt: ISO timestamp with timezone
  verifiedBy: actual operator
  installedReadback: true only after actual inspection
  freshSessionCheck: true only after actual behavior checks
  evidence: safe evidence locator/report including mode and capability checks
```

The checker validates completeness and matches digests. It does **not** authenticate
external evidence or inspect the plugin. Matching evidence is reported as **verified
by operator attestation**, with that limitation. Mismatched digests are **stale**.
Never enter `true` just because a file was generated, uploaded, pushed or a sync was
requested. Verification covers the recorded revision and time, not perpetual live
synchronization. Repeat after changes, failed syncs or plugin reconfiguration.

## Plugin Creator handover

Use [the exact handover prompt](plugin-creator-handover.md) after this feature PR is
merged. No trip Sheet changes, website build refresh or Sites deployment are needed
for this instruction integration. Keep restricted-access review paused.
