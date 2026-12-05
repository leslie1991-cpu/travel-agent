# Release handover contract

Routine Cloudflare publication follows
[the standing website publication authorization](../AGENTS.md#standing-website-publication-authorization).
A routine user change request supplies that scoped permission after required
checks; do not request a second confirmation. The existing Sites-specific project,
version and packet fields below apply when that legacy publication route is
actually requested. This clarification does not waive evidence or release checks.

Use one evidence packet and one publisher prompt per candidate. The read-only
[integration handover gate](release-handover-contract.md#machine-checked-packet) validates the v2 packet and private
evidence records. Packet generation, real checks and private evidence transport
are not performed by that validator. Follow [low-friction operations](low-friction-operations.md)
and the existing [release workflow](sheets-website-workflow.md). Do not weaken
privacy, preservation or current-source validation to make publication easier.

Leslie's explicit expectation is one paste to Work Chat, followed by completion
of the verified release. Do not provide multiple role-specific prompts for Leslie
to coordinate. If feature implementation remains unfinished, say the final
handover is not ready and retain that work in Codex. Publishing a narrower,
explicitly scoped release must not be described as completing the whole feature.
External access/source-evidence blockers remain real; consolidate them rather
than hiding them behind a generic "publish" instruction.

## Authorized hosting migration

Leslie requested Cloudflare Pages as an alternative hosting path on 4 December
2026. Follow [Cloudflare hosting](cloudflare-pages.md) for the prepared static
build, existing Google services, preview-first activation and rollback. The
existing Sites destination remains unchanged until migration is verified. This
explicit hosting choice supersedes Sites-only destination rules for that scoped
migration; it does not waive source privacy, preservation, authentication or
release checks. The Sites-specific v2 integration packet is not a Cloudflare
activation certificate. Record actual hosting evidence without fabricating a
Sites publication or calling partial integration complete.

## Prerequisite client compatibility release

An already published client may lack the Sheet-owned endpoints or support for a
new source epoch. When the source migration requires a compatible client first,
prepare that client with the **unchanged current source catalog and epoch** as
an explicitly scoped prerequisite release. Describe exactly which behavior it
enables; it does not complete itinerary editing, food activation or the six-theme
migration. Preserve real results, private source and rollback evidence.

The full-integration packet below still requires every listed feature. Do not
relax it, fabricate readiness, or claim a subset passes it. A prerequisite release
uses the existing normal release workflow, fresh source/schema/privacy/full-source
preservation checks, actual client preflight and approved browser QA, accessible
private evidence, scope-specific authorization, and live/rollback verification.
The publisher must receive these concrete facts in one scoped handover. Stop on
unresolved checks. After the compatible publication is verified, perform the
separately reviewed source migration and rerun the full integration gate when
its remaining feature prerequisites are actually satisfied.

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

## Machine-checked packet

`website/scripts/check-handover.cjs` validates the v2 packet and private evidence
index without changing source, Git or deployments. Packet generation, actual
checks and private evidence transport remain separate work. Read
[current status](current-status.md) for readiness; synthetic tests do not certify
the integration. The former v1 template is superseded and rejected.

### The gate's purpose and limits

The gate checks the entire requested integration scope, exact Git HEAD and pinned
Node 24 dependency lock, completed developer checks, matching fresh evaluated
source reads, baseline provenance, scoped approvals, accessible digest-verified
private evidence, a recorded publisher read-back, publication authorization and
known live/rollback state. It consolidates independent failures without printing
private values, untrusted property names or private file paths.

A record labelled `pass` alone is insufficient: its evidence file must exist,
match the private index's byte digest, and bind the check to the candidate SHA
and relevant source/baseline digests. Unknown packet fields, placeholders, old
commits, failed/unrun checks, unprepared source, unresolved blockers and developer
work in the publisher's remaining list all fail. The required feature scope is
explicit: quiz saves, lunch/dinner preferences, automatic trip refresh, authenticated
editor access, same-day rescheduling, whole-group skip/restore, cross-day stop moves and
six prepared quiz themes. A subset cannot silently pass as the whole task.

The `authenticated-editor-access` feature follows the actual authorized allowlist,
currently Leslie only. Its private readiness report must bind `allowlistDigest`,
`configuredEditors` (one or two) and an equal `authenticatedEditors` count to the
candidate; it must verify `unauthorizedDenied`,
`profileSelectionDoesNotGrantAccess` and `twoEditorCapabilityVerified`.
Verify every configured Google identity against the real service; retain
two-editor implementation/concurrency coverage without inventing an Emily
account or treating a display profile as authentication. Adding Emily later
requires her actual account and an independent authorized-access check. The old
`two-editor-access` assertion is rejected rather than silently reinterpreted.

This is an operational evidence validator, not an independent witness. Reports
must come from the checks actually run; never manufacture them or turn synthetic
fixtures into real evidence. The tool cannot establish the truth of a forged
report, verify that a translation means the same thing, demonstrate browser
geometry, predict new remote changes or guarantee availability. The normal
release gates, fresh publisher checks and live verification remain required.

### Run

Keep the real packet, evidence index and reports outside Git in an appropriately
restricted location. From the candidate checkout:

```sh
node website/scripts/check-handover.cjs /private/release/packet.json /private/release/evidence/index.json
```

Use the pinned Node 24 environment. The tool reads the checkout's exact HEAD and
`website/itinerary-editor/package-lock.json`. It returns `{ready,errors}` and
exit code 1 on a blocked handover. It never changes Sheets, permissions, history,
approvals, Git state, deployments or site content. There is no force/skip switch.

The source-read and known-live evidence window defaults to 30 minutes. After a
remote source change or candidate commit, refresh affected evidence honestly;
do not relabel old reports. Reuse unchanged proven baseline artifacts under the
normal provenance rules. Rebinding user authorization requires the exact scoped
comparison, never a fabricated approval or automatic baseline reset.

### Packet v2

The exact contract is implemented in the script and exercised with **synthetic**
records in `website/tests/test-handover.cjs`. The older proposed v1 manifest
is not accepted. Required root keys:

| Key | Meaning |
| --- | --- |
| `v` | `2` |
| `id`, `repo`, `pr` | Opaque packet ID, existing repository, positive PR number |
| `codeSha` | Full exact HEAD SHA |
| `nodeVersion`, `lockDigest` | Node 24 version and SHA-256 of the actual lockfile bytes |
| `implementation` | All nine required feature IDs, including separate `lunch-preferences` and `dinner-preferences`, each exact `{id,complete,sourceReady,evidenceId}`; true is required for both readiness flags |
| `checks` | Required named checks, each exact `{status,codeSha,evidenceId}`; all must pass at the candidate SHA |
| `source` | Exact `{candidateDigest,baselineDigest,candidateFileId,baselineFileId,readDigests,readAt,provenanceId,approvalIds}`; two distinct matching current evaluated reads |
| `privateEvidence` | Exact `{indexDigest,publisherReceiptId}`; byte digest of the private index and real publisher-access evidence |
| `publication` | Exact `{projectId,site,knownLiveVersion,knownLiveCommit,rollbackVersion,authorizationId,liveStateId}` |
| `remaining` | Only essential Google activation, browser QA, merge, post-merge checks, publication and live verification; no unfinished development |
| `blockers` | Must be empty; never clear actual blockers to make this field pass |

Opaque IDs use lowercase letters, digits and hyphens, beginning with a letter;
placeholders are rejected. Actual URLs/private file locations do not belong in
opaque IDs. The site/project are fixed to the existing Emilie Travel destination.
Live version labels use `v<number>`; the live commit is a full verified SHA.

Required checks are `dependencies`, `regression`, `ci`,
`historicalCompatibility`, `sourceSchema`, `privacy` and `preservation`.

### Private evidence

The index is exact `{v:1,items:[{id,file,sha256},...]}`. Files are JSON reports
beside the index, named without directory separators. Duplicate identities,
path traversal, symlink escapes, unreadable files, changed bytes and oversized
artifacts over 64 MiB fail. The index itself must match the packet's `indexDigest`. Never
commit this index or raw source evidence to GitHub. A local file's readability
is not proof that Work Chat can read it.

The candidate and baseline file IDs must also resolve to the actual full-source
JSON objects, with canonical digests computed by `itinerary-diff.cjs`. A report
asserting the hash without the underlying readable dataset is insufficient.
These private files are not public projections and are never committed.

Each report has `v:1`, the correct `type`, `status:"pass"`, `packetId` and
`codeSha`. Additional required evidence by report:

| Type | Recorded facts checked |
| --- | --- |
| `featureReadiness` | Exact `featureId`, matching candidate digest, `implementationVerified:true`, `sourcePrepared:true`; required for every feature, not just flags in the packet |
| `dependencies` | Correct `nodeVersion`, `lockDigest`, `cleanInstall:true` |
| `regression` | Correct Node version, `failureCount:0` |
| `ci` | Existing repo, positive `runId`, `conclusion:"success"` |
| `historicalCompatibility` | Correct baseline digest and `remainingFailures:0`; audit the baseline together, not one field per publication attempt |
| `sourceSchema` | Matching `candidateDigest`, exact two `readDigests`/`readAt`, `evaluatedRead:true`; formula-text reads do not qualify |
| `privacy` | Matching candidate source digest |
| `preservation` | Matching candidate/baseline digests and exact `approvalIds`, zero unapproved destructive changes and zero identity conflicts |
| `baselineProvenance` | Correct baseline digest, `fullSource:true`, `publishedSourceVerified:true`; a filtered public archive is insufficient |
| `changeApproval` | Exact source digests, nonempty SHA-256 `changeIds`, original `authorizationId`; absent approvals are valid only when none are needed |
| `publisherAccess` | Actual `publisherReadbackVerified:true` for this packet, code and source/baseline digests |
| `publicationAuthorization` | Exact existing project, `mergeAuthorized:true`, `publishAuthorized:true` within the real user's scope |
| `liveState` | Existing project, matching live version/commit/rollback, current `verifiedAt` |

Record further provenance, actual command output and original authorization
references privately. Digest verification detects altered records; it does not
authorize writing a fictional report. Preserve original evidence and scope.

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

## Final publisher handoff

Only after the pre-handover gate passes, prepare one exact publisher prompt with
packet location/ID/digest, PR and full SHA, real authorization scope, known live
version/rollback and remaining essential actions. It must contain no unresolved
placeholders or relay the user to another role-specific prompt.

The publisher verifies actual packet access, reruns final freshness/release
gates, performs real browser/Google checks, merges/publishes only within
authorization and confirms the live version and rollback. Consolidate new
external blockers in one report; never conceal failures, weaken a gate or
publish a partial feature as completion of the agreed integration.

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

Lunch/dinner preference evidence remains required independently even when both
use the combined Food Votes endpoint. One owner deployment/setup is sufficient;
verify both fixed result tables, meal scopes and retry histories. Hosting the
services together is not evidence of actual shared-write activation.
