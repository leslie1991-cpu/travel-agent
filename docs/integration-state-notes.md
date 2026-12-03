# Integration implementation notes — historical snapshot

This preserves the implementation notes formerly embedded in AGENTS.md.
It is historical context, not an independent rule set or evidence of current
activation. Start with [current status](current-status.md); verify deployments
and source readiness for the task before claiming completion.

## Integration build and activation status

Follow [integration build status](sync-build-status.md). The optional
[read-only runtime feed](trip-data-feed.md) is implemented behind the real
Sheets `overview.dataFeed.endpoint`; it never writes source or exposes raw data.
Use the trusted full-source baseline and the normal strict privacy/preservation
gates. Quiz v2 uploads require exact persisted attempt/revision/hash ACKs before
clearing the outbox. Dinner per-choice intents preserve rapid/offline taps and
unrelated remote preferences. Google deployment and browser activation are
separate evidence.

The editor supports a private allowlist for Leslie and Emily, checking real
Google identity per RPC. The default path remains queue-only. An optional,
disabled-by-default same-day time editor now has a normalized source adapter,
atomic Sheet source/journal batches, exact retry recovery and compensating Undo;
follow [the transaction contract](scheduling-transactions.md). Both real
trips lack the required source preparation. A normalized flexible source adapter and shared skip/move rendering now exist
when verified replacement routes are prepared; see docs/scheduling-flexible-source.md.
Same-day source support includes retained journey meals, prepared separate dinner
choices, split-card clocks, prepared parallel branches and immutable embedded fixed
transfers. Arrival layouts, movable embedded transfers and structured cross-day integration
remain unfinished. Kernel/prototype or normalized fixture support does not
establish real-trip readiness. Direct raw-grid writes are outside the coordinated writer path;
Sheet protection does not exclude owners and ScriptLock is not a Sheet CAS.
Do not enable immediate mode before source preparation, coordination, real Google
identity/write/read-back tests and rendered browser QA pass.
Do not treat the old planning-only instruction as a prohibition on the subsequently
authorized build. Keep restricted-access review paused and external plugin sync pending.

## Current integration source preparation

The dummy foundation is now `trip-tables-preview-1`; follow
[its actual source/activation boundaries](trip-table-foundation.md).
Registry contains four real and four explicitly fictional demo profiles.
The dummy's reference-only Participants and portrait migration are written and
verified; its hidden People table is still a legacy human-display cache, never
an editable profile authority. The dummy table feed/results adapters and first
route/profile UI are implemented, not deployed or browser-verified. JP3/CN4
retain the existing production source. Do not advance real migrations before
the dummy activation, full mapping/parity and preservation gates pass.

Leslie requests one main Registry trip table, combining present/future and past
trip records with a generated Status column. Keep Past, Current and Upcoming
derived from canonical trip dates in the trip timezone; an unprepared date range
is Unknown, never guessed from a month. Preserve historical month/planner fields
and distinguish website availability from travel status. The actual main table is now Trips; the old Trip Registry and Past Trips tabs
are hidden formula-only compatibility views with exact preserved output. Keep
them derived while existing production readers use their names. Do not drop old trip rows
or switch production readers merely to hide a failed connector operation.

Leslie's instruction: "move users to Registry level". The existing shared
Registry workbook owns the canonical Users directory and shared portrait
references/metadata. Per-trip Participants contains only stable user references,
trip order and explicit participation status; readable names/photos are derived.
Do not maintain editable profile copies in each trip, infer identities from
names, infer attendance from dates or treat a selected profile as authentication.
Preserve booking-specific evidence names and existing stable IDs. Write and
verify the shared directory before removing the old trip-owned records; access
failure is not permission to discard them. The tested preview join and staging
adapter do not establish that the actual Sheet migration has occurred.

Leslie has asked to settle the Sheet architecture before further legacy-layout
integration. Follow [the workbook redesign](workbook-redesign.md): populated
synthetic prototype first, then one authoritative table contract, compatible
readers/writers and lossless migration. Prototype-prefixed tabs are outside live
imports and are not a new live trip source. Do not treat the prototype's simplified
columns as complete support or migrate away unmapped content. Keep image/artwork
files in GitHub/site assets and their content references/metadata in Sheets.

Both trip Sheets now contain stable stop IDs and explicit display-card source
bindings, plus the existing quiz endpoint. See [the integration backlog](integration-backlog.md)
for exact verified cells and remaining work. IDs and endpoint configuration do
not establish direct-save readiness or cross-device sync. Keep runtime services,
source-format cutover, source evidence, Google verification and publication as
separate gates. The lossless [source migration preflight](source-workbook-migration.md)
is staging-only; do not introduce a second live editable trip source.
Leslie explicitly permits additional tabs for the source redesign. Use focused
tabs where helpful, keeping one authoritative owner per field. The linked
Website Days/Website Stops review tabs are navigation views, not editable-source
cutover or website sync activation.
Canonical instruction packages must be generated from the reviewed Git commit
with hashes; external plugin synchronization stays pending until read-back and
behavioral verification, preserving memory automation.
