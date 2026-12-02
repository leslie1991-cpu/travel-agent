# Release handover contract

Use one evidence packet and one publisher prompt per candidate. This is a
proposed operating procedure; packet generation and private evidence transport
are not automated by this document. Follow [low-friction operations](low-friction-operations.md)
and the existing [release workflow](sheets-website-workflow.md). Do not weaken
privacy, preservation or current-source validation to make publication easier.

Leslie's explicit expectation is one paste to Work Chat, followed by completion
of the verified release. Do not provide multiple role-specific prompts for Leslie
to coordinate. If feature implementation remains unfinished, say the final
handover is not ready and retain that work in Codex. Publishing a narrower,
explicitly scoped release must not be described as completing the whole feature.
External access/source-evidence blockers remain real; consolidate them rather
than hiding them behind a generic "publish" instruction.

## Developer prepares the concrete candidate

Before handover, complete code and meaningful tests, audit **all** historical
compatibility failures together, and reproduce a clean Node 24 dependency setup.
Do not make the publisher discover missing dependencies or fix one legacy field
per attempt. Historical comparison may read trusted old representations; new
source and output remain strict. Never fabricate translations or reset the
baseline to hide losses.

Compare full source records, not only the public export. Reconcile identity with
stable IDs and exact supported keys (for example flight date/number/scope), not
translated route text. An unchanged booking with a new display label is not a
removal. Ambiguous receipt identity remains a specific blocker until resolved.
Report redundant presentation removals separately from lost unique operational
information. Do not restore intentionally removed duplicate widgets blindly.

Use existing permission for the exact approved change. Recompute and bind its
evidence to fresh digests after reviewing the actual diff; do not ask for the
same decision again solely because verification metadata changed. Additional
unexplained destructive changes remain blocked and must be listed together.

## Packet contents and privacy

The public Git packet may contain:

- Repository, PR, exact code SHA, Node version, install/test commands and lockfile
  version; CI links and results.
- Feature/data-change summary without private values, plus explicit non-goals.
- Current site/project, known live version and artifact commit, rollback version.
- Status for schema, privacy, preservation, browser and deployment checks, with
  timestamps and evidence scope.
- Opaque evidence IDs and cryptographic digests where safe; no raw documents,
  source snapshots, result histories or private data embedded in test logs.
- The original authorization scope and remaining actions for the publisher.

Keep these in a verified private evidence location:

- Full-source baseline and candidate snapshots; original paired Sheets reads,
  importer SHA, source hashes, and the provenance chain to the published build.
- Exact change report and specifically scoped approval records with before/after
  digests, change IDs and original authorization references.
- Source-only record preservation evidence and private test diagnostics.

A local Mac path is not portable evidence. Recommended transfer is one restricted
shared Drive evidence folder, **only after both operator contexts successfully
read a harmless test artifact from it**. Do not change permissions or upload
private data merely because this document recommends that process. Record which
context verified access and when. Keep artifacts immutable by digest; a corrected
packet gets a new ID. If no private transfer channel works, report that exact
access blocker before attempting release. Never fall back to public GitHub files.

The publisher verifies downloaded hashes, baseline importer/provenance and
approval scope. A public v73 archive cannot protect private records it omits.
Paired original reads plus a reproducible importer can establish full-source
provenance; keep those facts explicit rather than relabeling an arbitrary old
snapshot as the deployed source.

## Public-safe manifest template

Placeholders below are a template, not a populated certificate. An eventual
packet validator should reject unresolved placeholders, missing evidence and
contradictory statuses. Never include a private folder URL in a public manifest
unless its disclosure was explicitly reviewed.

```json
{
  "packetVersion": 1,
  "packetId": "<opaque-release-id>",
  "repo": "leslie1991-cpu/travel-agent",
  "pr": "<number>",
  "codeSha": "<full-sha>",
  "nodeVersion": "<pinned-node-24-version>",
  "dependencySetup": ["<exact-clean-install-command>"],
  "testCommands": ["<exact-command>"],
  "checks": {
    "regression": {"status": "not_run", "evidence": []},
    "ci": {"status": "not_run", "evidence": []},
    "sourceSchema": {"status": "not_run", "evidence": []},
    "privacy": {"status": "not_run", "evidence": []},
    "preservation": {"status": "not_run", "evidence": []},
    "browser": {"status": "not_run", "evidence": []}
  },
  "privateEvidence": {
    "packetId": "<private-evidence-id>",
    "manifestSha256": "<digest>",
    "baselineSha256": "<digest>",
    "candidateSha256": "<digest>",
    "provenanceVerified": false,
    "publisherAccessVerified": false,
    "approvalIds": []
  },
  "publication": {
    "projectId": "appgprj_6b0bcbe570c08191a5a73132f58478d5",
    "site": "https://leslie-emily-travel.wildalto8.chatgpt.site/",
    "knownLiveVersion": "<verified-version>",
    "knownLiveCommit": "<verified-sites-commit>",
    "rollbackVersion": "<verified-version>",
    "authorizationReference": "<specific-user-instruction>",
    "authorizationScope": "<exact-scope>",
    "allowed": false
  },
  "remainingChecks": [],
  "blockers": []
}
```

## What can be reused and what must be fresh

| Evidence | Reuse condition / required refresh |
| --- | --- |
| Unit/regression results | Reuse at identical tested code/dependencies; changes affecting coverage require rerun |
| CI | Must cover the exact candidate or final merge commit as workflow requires |
| Baseline provenance | Reuse immutable proven artifacts with validated hashes; do not re-investigate without a changed fact |
| Existing user authorization | Reuse its real scope; bind to actual reviewed changes, never unrelated losses |
| Current source | Read afresh for final release; preserve newer edits and use matching independent reads |
| Schema/privacy/preservation | Run against actual candidate and trusted full-source baseline |
| Browser QA | Run on the actual candidate; verify source-driven changed states and shared templates |
| Post-merge build | Run required checks on the merged SHA; don't publish an untested conflict resolution |
| Live state | Verify after publication; development checks do not establish a published version |

## Paste-ready developer prompt template

```text
Prepare one reviewable release candidate in the existing travel-agent PR.
Use docs/release-handover-contract.md and the existing canonical rules.
Do the implementation, dependency preflight, relevant Node 24 regressions,
historical compatibility audit, strict fresh-source schema/privacy and
full-source preservation checks before handing over. Enumerate all failures
together. Preserve newer Sheet edits and approved/deferred content.

Prepare one versioned public-safe release manifest and a digest-verified private
evidence packet with baseline provenance and specifically scoped approvals.
Verify that the publisher can actually read the private evidence. Do not commit
raw Sheets, booking documents or private logs. Record exact SHA, CI, commands,
tested vs pending browser checks, known live version and rollback.

Do not weaken gates or repeatedly ask about previously approved scope. Ask only
about genuinely new destructive changes or unresolved decisions. Do not merge
or publish unless the user's current authorization explicitly permits it.
Return one publisher prompt with only the remaining essential actions.
```

## Paste-ready Work Chat prompt template

Replace bracketed fields before sending. This template does not itself authorize
publication or claim any current candidate has passed.

```text
Publish the verified Emilie Travel candidate described by release packet
[packet ID/location], PR [number], exact commit [SHA]. My authorization is
[reference and exact scope]. Use the existing project only:
appgprj_6b0bcbe570c08191a5a73132f58478d5
https://leslie-emily-travel.wildalto8.chatgpt.site/

First validate the packet and private evidence hashes, baseline provenance,
approval scope and your actual access. Use its pinned Node 24 setup. Reuse valid
same-commit test evidence; perform the listed remaining checks and required fresh
Registry/Schema/JP3/CN4 reads, strict schema/privacy and full-source preservation.
Keep original full-source records protected even when the public export omits
private fields. Do not change Sheets merely to pass the gate.

Do not seek a second decision for an already authorized change just because a
digest changed. Review the fresh diff and correctly bind only that scope.
Resolve stable identities without reintroducing intentional duplicate widgets.
If new destructive changes or missing evidence remain, stop and report all
blockers together with exact fields/paths and no private values.

After every gate passes, complete candidate browser QA, merge only if authorized,
run required post-merge checks, and publish to the existing site. Preserve the
known rollback [version/commit]. Verify live source content, core functions,
phone/desktop, English/Chinese and light/dark. Report the actual live version,
merged SHA, Sites commit, rollback and any remaining nonblocking limitations.
Keep restricted-access review paused and external plugin sync pending unless
independently verified. Do not create another site or database.
```

## Overnight audit handover — no publication dependency

The integration audit and implementation plan are documentation only. They
must not expand the current PR #10 release scope or trigger service activation.
After PR #10 merges, bring the documentation commits onto current main through
the normal documentation workflow. Feature work and Google setup need a separate
implementation task; do not publish diagrams/plans as if they were working sync.
