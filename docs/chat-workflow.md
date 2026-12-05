# Working across Codex and Work Chat

One chat owns a release. Other chats work in explicitly separate lanes. Google
Sheets owns trip content; GitHub owns application code and artwork. Work Chat
prepares Gmail evidence. Never keep independent editable copies of the same trip.

## Release owner

The Codex chat handling the current release owns integration, source/layout
cutovers, Apps Script changes, commits to the production branch and Cloudflare
publication. Record its current task and exact base commit in `current-status.md`.
Before a push, fetch and inspect the remote branch. Incorporate newer work; never
force-push over another chat. Freeze a source snapshot only for the short final
write/read-back window, then reopen ordinary Sheet editing.

Only one chat writes a workbook at a time. Record the workbook, sections, intended
change and outstanding read-back in the current-status task entry before an
integration write. Re-read affected cells immediately before writing, compare the
expected prior values, and stop that write if someone changed them. Use atomic
batches for related changes where supported. Retain a private before-image and
rollback plan. Never overwrite an entire workbook with a stale export.

## Second Codex chat

Default to review/research until assigned a bounded implementation task. Use a
separate worktree and feature branch from the named base commit, with an explicit
file list. Do not edit the release owner's checkout, change shared Sheets or Apps
Script, push the deployment branch, or deploy. Artwork tasks own the named asset
files and their catalog only. Return a commit hash, changed paths, checks and
known gaps; the release owner integrates it. Do not amend a delivered commit
while it is being reviewed.

Paste this into the second chat:

> Read AGENTS.md, docs/current-status.md and docs/chat-workflow.md in
> leslie1991-cpu/travel-agent. This chat is the second worker, not the release
> owner. Start read-only. When assigned work, use a separate feature branch and
> worktree and touch only the assigned files. Do not write Google Sheets or Apps
> Script, push feat/cloudflare-pages, or deploy. Return your commit hash, file
> list, focused checks and remaining gaps to the release owner. If ownership or
> the base commit is unclear, report that before editing.

## Coordinated itinerary patches

Use one stable producer file for all future itinerary patches (including other
trips; each new patch identifies its workbook and trip):

`/Users/leslielim/travel-agent-watercolors/website/.private/cn4-entire-review-20261205/fz-train-timetable/approved-placeholder-pending.json`

Chat 2 thread: `01a24320-2a6c-7b40-a6b4-a3c31020a049`. Chat 2 alone owns the
producer JSON. The release owner alone owns the adjacent
`main-owner-integration-status.json` receipt sidecar. These are private files,
not alternate trip-data authorities. Keep them outside Git. Do not create another
queue, write a stale export over the producer, or edit another chat's session logs.

At task start, immediately before any shared Sheet write, and before finishing,
run `node website/scripts/check-chat2-handoff.cjs`. It only reads these files and
prints IDs, hashes and dispositions; it never authorizes or performs a write.
The owner acts on approved pending changes while running, without a user relay.
Each patch carries a stable ID, explicit user decision, trip/workbook, bounded
expected original and proposed values, dependencies and evidence gaps. Existing
legacy blocks retain virtual IDs in the checker. New patches belong in
`itineraryRequests` or `uiRequests`; do not change the legacy top-level workbook
when adding a different trip. Replace producer JSON atomically, retaining other
entries. Duplicate IDs or invalid/partial JSON block pickup until repaired.

Freeze actual input bytes and hash each patch's canonical content. Completion is
keyed by ID **and digest**, with exact receipt paths and previous versions retained
in the owner sidecar's `pickup.records`; a whole-file hash or matching ID alone
never proves completion. Compare against the last verified version, then read
current Sheet stable IDs and original values immediately before the bounded merge.
Preserve conflicting newer values; return the conflict directly to Chat 2 rather
than overwriting or silently choosing a stale proposal. A matching completed patch
gets a no-repeat disposition; verify current values again if a fresh live claim is
needed. Proposals, research leads and missing feasibility stay pending, not active.

Use the existing coordinated owner-write process, retaining protections and all
scheduling history. Reread exact physical cells and Registry pins where affected;
verify normal feed acceptance. Receipts include patch ID/digest, exact before/after
ranges, source/feed revisions, preservation checks and unresolved items. A changed
same-ID patch needs fresh review. Recheck the producer immediately before each
Sheet commit: changed overlapping inputs invalidate that batch; independent new
requests wait for the next bounded batch. After readback, recheck for additions
and process approved work before the final reply or record the concrete blocker.

For direct thread coordination use the supported local CLI:
`codex queue --thread 01a24320-2a6c-7b40-a6b4-a3c31020a049 --message '…'`.
Queue acceptance proves queued delivery, not acknowledgement or completed work.
Chat 2 acknowledges the protocol in `coordinationAck` in the same producer file.
If the shell wrapper rejects queue-specific options, use the installed underlying
Codex CLI with the same command; never bypass approval or release hooks for writes.
A stopped chat is not awakened or monitored by these instructions. No background
watcher is installed; checks run only while an agent is executing.

## Work Chat / Gmail

Leslie subsequently authorized Codex’s `sync email!` command and relevant email
intake as part of trip sync. Include it when booking changes, missing PDFs or
stale confirmations need evidence, without another command. Follow AGENTS.md and
the local personal Gmail `SYNC_EMAIL.md`, verify the account, deduplicate PDFs
into trip Drive folders and confirm live results.
The earlier disconnected-account observation below is historical evidence,
not a current connection diagnosis. No email synchronization is implied by an
cosmetic or map-only request without a booking/document dependency.

Work Chat remains the booking-evidence lane while its personal Gmail connection
is the working connection. The personal Gmail tool in this Codex session was
checked on 5 December and reported not connected. No Gmail authentication or
message retrieval was performed. Do not paste credentials, tokens or entire
mailboxes into another chat. Optional future connector setup is separate from
this workflow and should be verified before relying on it.

Use the current Registry workbook to find trips. Prepare ordinary booking values
in the existing active columns, preserve stable IDs, formulas, finance and result
history, and keep unknowns explicit. Do not rename sections, add structural fields,
change Source layout/routing pins or upload Code.gs as part of a booking update.
New fields or a hotel-identity ambiguity should be handed to the release owner.
PDFs stay in the approved document store, with prepared links in Sheets; never
commit email, private PDFs or raw source audit files to GitHub.

Paste this into Work Chat:

> Read the active Registry and authoritative trip Sheets, then use personal Gmail
> to reconcile the latest bookings and PDFs for [TRIP CODE]. Update only existing
> booking fields in the active source; preserve IDs, formulas, finance, quiz/food
> results and unrelated itinerary content. No schema/layout/routing changes,
> Code.gs uploads, GitHub edits or deployment. Check with the release-owner task
> in docs/current-status.md before writing overlapping sections; wait if they are
> temporarily frozen for a source cutover. Reread each changed cell. Return the
> workbook, exact ranges, concise before/after values, document links, confirmed
> facts and unresolved evidence. Flag structural changes for the release owner.

Codex then reads the Sheet changes itself; a pasted summary is a notification,
not a substitute for fresh source evidence. Ordinary supported Sheet edits should
need no code release. Structural changes are integrated once by the release owner.

## Hand-off receipt

Every hand-off gives the trip/task, owner, base/commit hash, workbook/sections or
file scope, actual changes, verification, deployment state and remaining work.
“Prepared”, “saved in Sheets”, “committed” and “verified live” are different states.
The recipient rereads the authoritative source and checks the receipt before
continuing. Publication is batched until Leslie asks to publish/deploy, or the release owner
observes 30 minutes without a new user message while changes are pending. Each
new message resets the window; explicit pause/no-deploy limits override it.
Only a running agent or verified message-aware runner can execute that timer.
