# Integration handover readiness gate

Leslie expects one paste to Work Chat and completion of the verified release,
not a relay of unfinished development. `website/scripts/check-handover.cjs`
implements a read-only pre-handover check. **Current PR #11 is not ready for the
complete integration handover**: production skip/move and source prerequisites
remain unfinished. Passing this tool's synthetic tests does not certify PR #11.

## The gate's purpose and limits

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
explicit: quiz saves, dinner preferences, automatic trip refresh, two-editor
access, same-day rescheduling, whole-group skip/restore, cross-day stop moves and
six prepared quiz themes. A subset cannot silently pass as the whole task.

This is an operational evidence validator, not an independent witness. Reports
must come from the checks actually run; never manufacture them or turn synthetic
fixtures into real evidence. The tool cannot establish the truth of a forged
report, verify that a translation means the same thing, demonstrate browser
geometry, predict new remote changes or guarantee availability. The normal
release gates, fresh publisher checks and live verification remain required.

## Run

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

## Packet v2

The exact contract is implemented in the script and exercised with **synthetic**
records in `website/scripts/test-handover.cjs`. The older proposed v1 manifest
is not accepted. Required root keys:

| Key | Meaning |
| --- | --- |
| `v` | `2` |
| `id`, `repo`, `pr` | Opaque packet ID, existing repository, positive PR number |
| `codeSha` | Full exact HEAD SHA |
| `nodeVersion`, `lockDigest` | Node 24 version and SHA-256 of the actual lockfile bytes |
| `implementation` | All eight required feature IDs, each exact `{id,complete,sourceReady,evidenceId}`; true is required for both readiness flags |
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

## Private evidence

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

## One final prompt

Only after the pre-handover gate passes, prepare one exact publisher prompt with
packet location/ID/digest, PR and full SHA, real authorization scope, known live
version/rollback and the remaining essential actions. It must not contain
unresolved placeholders or tell Leslie to obtain another role-specific prompt.

The publisher verifies actual access to the packet, reruns final freshness and
release gates, performs real browser/Google checks, merges/publishes only within
authorization, and confirms the real live version and rollback. Consolidate new
external blockers in one report. Never publish a partial feature as if it
completed the agreed integration, weaken a gate, or conceal a failed check.
