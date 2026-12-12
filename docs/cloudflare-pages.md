# Cloudflare hosting and trip-result runtime

Leslie requested an alternative to Work Chat publishing on 4 December 2026.
The existing Worker, now named `go`, serves static assets and same-origin
trip-result APIs through `website/worker/index.mjs`. The Google feed remains the
source of trip content, participants, question catalogs, restaurant choices,
rates and finance; the authenticated editor retains its existing responsibilities.
As of 7 December 2026, `emilie-travel-sync` D1 exists with schemas but is empty,
unbound and not activated. Existing Google expense/quiz/vote services remain
authoritative until each selected scope is imported and activated. Preparing
this integration does not establish that the new runtime or D1 service is live.

See [the D1 architecture and owner cutover runbook](travel-d1-sync.md) for the
freeze/drain/final-snapshot procedure, exact history preservation and independent
scope activation. Binding the database, importing histories and deploying code
are separate operations. After D1 accepts writes, a static deployment rollback
or old Sites link cannot safely return authority to stale Sheets.

## Routine publication authorization

Leslie's 5 December standing instruction includes publication of routine requested
website/UI changes to the existing Worker after required checks, without a second
confirmation. Follow [the canonical rule](../AGENTS.md#standing-website-publication-authorization),
respect explicit preview/draft/no-deployment limits, isolate unrelated work and
verify the actual live receipt/routes. This permission does not make a local
preview a deployment or waive missing release checks.

## Automatic deployment route

Use the existing native Cloudflare Workers Git integration as the single
deployment route. After validating a routine requested change, commit and push
it to the configured production branch (`feat/cloudflare-pages` during migration).
Cloudflare then executes the guarded Wrangler build and publishes only if it
succeeds. No Work Chat handover, manual Code.gs upload or second GitHub deployment
workflow is needed for these website changes. Native Git credentials already
belong to the existing integration; a local Cloudflare API token is not required
to trigger a Git build.

Verify that the push creates a Workers Builds check for the exact commit, then
verify the actual live `build-info.json`, routes and affected served client.
Do not infer automatic activation from historical manually retried builds alone.
If the Git integration fails, retain the last successful deployment and report
the actual build/check error. Do not create a duplicate deployment authority as
a workaround. Switching production tracking to `main` still requires the
coordinated branch-setting change described below.

## Data and build

The production command, `node website/scripts/build-cloudflare.cjs --native-china`,
fetches the public Registry catalog and Japan/Penang projections through the
existing read-only Google feed, and China through its active D1 runtime. The
Google reader uses its independently activated D1 Registry and typed booking
authorities; the build flag does not activate them. No Google
credentials, raw Sheet exports or private preservation baselines belong in the
Cloudflare environment. The Google feed retains its independent full-source
schema, privacy and preservation checks in restricted Google storage.

The build checks public response identity, digests, freshness, schema, privacy,
stable Registry membership and referenced assets. It exports only tracked public
assets plus generated HTML/JSON to ignored `website/cloudflare-dist`. Drafts stay excluded unless explicitly selected under the blank-draft visibility
exception below; the fictional demo stays excluded. Public archive labels retain their existing
behavior; no historical planner is invented. A failed build retains the previous
output, and Cloudflare retains its previous successful deployment.

The read-only `?v=1&catalog=1` addition requires one reviewed upgrade of the
existing feed, preserving URL, manifest/scopes, properties, private state and
results. It exposes public trip/archive metadata only. It does not initialize
services, grant access, enable editing or alter Sheets. Supported content edits
subsequently reach the app through the existing feed without a hosting rebuild.
Code/schema/reader changes still require appropriate review and validation.

## Explicit per-trip whole-runtime build reads

Version preview URLs are disabled with `preview_urls: false`; the production
`workers.dev` route remains enabled. Preserve this setting in private release
configs. Re-enabling previews can expose retained older Worker versions and their
versioned credentials, so it requires an explicit security review. A successful
upload alone does not establish production deployment or live verification.

The checked-in Wrangler build command selects `--native-china`. This accepts no
endpoint argument: it pins China to
`https://go.emilie-travel.workers.dev/api/trips/china/runtime` through the existing
validated `tripRuntimeAuthorities` option. An unavailable or invalid native runtime
blocks the build without reading China's archived Google content or editor.
Use this production command for manual builds too. Calling the builder without
arguments retains its legacy Google-only behavior for compatibility; it is not
the production command after China's authority cutover. This selection does not
change Worker flags, secrets, source data or server authority.

The same builder supports an explicit programmatic `tripRuntimeAuthorities` map.
Current activation/deployment receipts in `docs/current-status.md` remain the
authority for what has actually been activated and published.

```js
await build({
  url: existingGoogleFeed,
  output: privateBuildDirectory,
  tripRuntimeAuthorities: {
    [selectedStableTripKey]: selectedOrigin + '/api/trips/' + selectedStableTripKey + '/runtime'
  }
});
```

Values must be explicit absolute HTTPS URLs whose path is exactly that trip's
same-origin runtime route, without credentials, query, fragment or port. All
selected keys must exist in the twice-checked current Google public catalog.
The builder snapshots and validates the map before its first read. Omission or
an empty map preserves the existing Google build behavior/receipt format.
The catalog and every unselected trip, including selected blank drafts, retain
their existing source route; this does not activate native global Registry.

For each selected trip, the builder uses the strict full-runtime client and
existing public export/schema/privacy/timing/bilingual/booking checks. It verifies
the route's exact `ok:true` native envelope and canonical runtime checksum. It
never reads that trip's Google content feed or invokes its Google `getEditor`.
A native read, identity, checksum or validation failure stops the build; there is
no Google fallback. It does not compile or expose the private trip-source packet.
The server must independently verify its coherent source/catalog authority binding.

Existing source `scheduleEditor` fields and corresponding controls are retained.
No scheduling options are fabricated for the native trip: its entry is absent
from `schedule-options.json`, and its read receipt explicitly records
`unavailable_pending_d1_writer`. The owner-mounted runtime must keep those
controls discoverable with an honest unavailable state and prevent Google source
writes after cutover. A completed full-runtime build does not activate a D1
itinerary writer or complete new editor design.

A build with any selected native trip records
`sourceAuthority: validated-public-mixed-trip-authorities` and a `tripAuthorities`
map identifying `d1-whole-trip` or `google-feed` for every trip. Native read evidence
contains the accepted catalog revision/version/checksums, source public metadata,
optional source provenance, and successful read observation time. Source provenance
may describe an older unchanged source; it is preserved and never relabelled as
fresh source evidence. `sourceVerifiedAt` includes the actual verified native read
time alongside existing Google response observations. The source digest includes
all per-trip read receipts and both catalog observations' stable content.

The same builder-owned output rules and `--verify-live` flow accept either legacy
Google-only or mixed-authority receipts. Mixed candidate validation checks the
per-trip authority map, native runtime digest/catalog checksum and absent legacy
options before any public verification request. Successful live verification
still certifies exact static bytes only; actual native runtime/source binding and
client behavior require the normal separate acceptance checks. Failed builds
retain the last good output across either authority format.

## Existing travel-agent project

After the first successful deployment, Leslie renamed this existing Worker to
`go` and the account subdomain to `emilie-travel`. Its free public address is
https://go.emilie-travel.workers.dev/. The root Wrangler configuration follows
the new Worker name and explicitly enables workers.dev. References below to the
original `travel-agent` project describe the initial setup, not a second Worker.

Leslie created a Workers Git build at Cloudflare account
`9c33ee24fa6a59f3b2f1da51c87b5319`, service `travel-agent`. Its initial
`npx wrangler deploy` failed because the repository had neither generated HTML
nor a Wrangler asset directory. Reuse that project; no second Pages project is
required. Cloudflare Workers Static Assets supports this static application.

The root `wrangler.jsonc` sets the existing project name, the isolated static
output, `website/worker/index.mjs` entry point and a custom build command.
`ASSETS` serves the generated site; `run_worker_first: ["/api/*"]` routes API
requests through the Worker. The D1 runtime expects `TRAVEL_DB`, but a live
binding has not yet been installed. The private management CLI does not bind or
deploy it. The build command installs pinned dependencies, runs
the regression/release-wrapper suite, then fetches the validated public Google
feed and renders the site. The Google catalog prerequisite must be installed
before a hosting build can succeed. Do not fall back to a raw Sheet export.

In the existing project's **Settings → Build**, use:

| Setting | Value |
| --- | --- |
| Repository | `leslie1991-cpu/travel-agent` |
| Migration production branch | `feat/cloudflare-pages` |
| Root directory | Repository root |
| Separate build command | Empty; Wrangler's custom build performs it |
| Deploy command | `npx wrangler deploy` |
| Build variable `NODE_VERSION` | `24` (also pinned by `.node-version`) |
| Build variable `EMILIE_FEED_ENDPOINT` | Existing stable Emilie Travel Feed `/exec` URL |

First verify the generated workers.dev URL while the Sites link remains the
family entry point. After the reviewed migration is merged, change production
tracking to protected `main`. Required CI must guard main. Static builds run the
required tests again using build compute rather than a model conversation.
The Cloudflare command uses `--quiet`: each regression reports its name and
status, and failures retain a bounded output tail. Feed retrieval/rendering logs
identify their stage without printing private source data or endpoint values.
Only the exact feed `busy` envelope receives bounded read retries (five attempts,
2/4/8/16-second waits); source/schema/privacy failures still stop immediately.
No paid plan, custom domain purchase or new Google project is required by this
implementation. Existing external services retain their own quotas.

For historical reference, a static-only Cloudflare Pages alternative used
framework None, repository root, build output `website/cloudflare-dist`, the same
two build environment variables, and this build command. It does not provide the
current Worker's D1 APIs and is not a second deployment authority:

```sh
npm --prefix website/itinerary-editor ci --ignore-scripts --no-audit --no-fund && node website/scripts/test-website.cjs && node website/scripts/build-cloudflare.cjs
```

A public-feed failure must fail the build and preserve the previous successful
deployment. The builder must never invent or relabel cached data as a fresh read.

## Reusable publication check and recovery

### Check local tools before opening a fresh source window

For an owner-operated local release, install the repository-pinned release tools
once using Node24:

```sh
npm ci --prefix website/release-toolchain --ignore-scripts --no-audit --no-fund
node website/scripts/build-cloudflare.cjs --preflight
```

The lockfile pins Wrangler and its native esbuild dependency. Reuse this installed
toolchain for later releases while its manifest/lock remains unchanged; do not
install an unpinned `npx` tool or repair a shared package cache in the middle of a
release. The owner release command uses this installation's
`node_modules/wrangler/bin/wrangler.js`, with inherited `ESBUILD_BINARY_PATH`
cleared so upload uses the same pinned native dependency. This does not change
the hosted Git build/deployment authority or any Worker binding.

`--preflight` checks Node24, exact repository manifest/lock bytes, installed package
versions, Wrangler's actual esbuild resolution, native executable version and an
actual tiny esbuild compilation. Unexpected nested bundler installs are rejected,
even when their version label matches. Each
subprocess has a ten-second timeout. Probes receive no Google/Cloudflare
credentials, perform no network request or app/source write, and never repair or
retry a failed executable. A killed process, mismatched install or missing package
returns `state:blocked` and exit1 **before source capture or upload**. A successful
probe returns `state:ready`; this certifies only the local bundler observation,
not Worker startup, credentials, a full app build or release readiness.

An existing private installation may be used with `--toolchain-dir /private/tools`;
its package.json and package-lock.json must exactly match the repository copies.
Copy those two files and run the same `npm ci --prefix /private/tools` command
when preparing it. Keep that installation across releases. Append
`--receipt /private/release/toolchain-check-1.json` to retain an immutable private
observation. A failing installation is not evidence that Google, Cloudflare or
the source itself is inaccessible; diagnose its exact failing stage separately.

Order the normal local release as follows: tool preflight, required exact-code
checks, fresh source acceptance/build, preview acceptance, one owner publication,
then the GET-only check below and affected runtime/browser acceptance. Reuse
unchanged evidence under the [handover reuse rules](release-handover-contract.md#what-can-be-reused-and-what-must-be-fresh).
Do not repeat a completed source transaction merely because a later tool step
failed, retime expired source observations, skip required CI, or retry a write
with an uncertain acknowledgement. This is a shorter execution order, not an
exception to preservation, privacy, review or source freshness.

### Check local release integration before a fresh source capture

For an app-code release, reuse the existing native tool probe and four short local
checks before opening the source window:

```sh
node website/scripts/build-cloudflare.cjs --preflight-release --toolchain-dir /private/tools --previous-version /private/verified-predecessor-version.json --receipt /private/release/prechecks-1.json
```

The predecessor is the existing successful management version GET receipt, already
matched to the verified live deployment by the sole publisher. This command reads
that private receipt locally; it neither contacts Cloudflare nor establishes that
an arbitrary file is the current deployment. It accepts the management response
with `success:true` and `result.resources.script_runtime`. Keep it outside Git.

After the unchanged native tool checks, this mode compares both raw and parsed
asset headers with the builder's generated header contract. A known header change
(such as adding `/build-info.json` `Cache-Control: no-store`) blocks early with
`generated_headers_changed`; malformed or unsupported shapes block with
`invalid_or_missing`. The digest of the complete expected runtime retains every
other setting. Review the exact header delta and update the owner's strict
comparison before capture/upload; never normalize away unknown differences or
retry an uncertain upload. This check does not replace the actual old/new version,
settings, bindings, source and deployment checks after upload.

It then runs the existing documentation checker, results-poll, native-selection
and static-publication journeys, in order. These catch the stale assertions and
unindexed documentation that delayed the prior release. Each subprocess is
limited to ten seconds, receives no inherited credentials or Node options, and
stops the sequence on failure without repair or retry. The receipt records stage,
outcome, timing and digests, excluding process output and private runtime values.
Plain `--preflight` remains the native tool probe only.

A pass is an early integration observation, **not** full CI or release approval.
Run required exact-candidate CI and reviews as usual. Supported source-only
refreshes with identical application/dependency bytes may reuse their valid code
test evidence under the existing handover rules; do not add this extra test run to
every content save or repeat it after a pass unless code, dependencies or the
verified predecessor changed. Source acceptance and actual publication checks
must still be fresh.

### Dispatch an approved small release without avoidable gaps

The existing builder exports two offline helpers for inspecting a prepared
output and comparing actual parsed `trips.json` models:

```js
const {inspectPreparedBuild, comparePublicModels} = require('../website/scripts/build-cloudflare.cjs');
const prepared = inspectPreparedBuild('/private/release/cloudflare-dist');
const comparison = comparePublicModels(beforeData, afterData);
```

`inspectPreparedBuild(outputDirectory)` reuses the candidate gate used by the
GET-only publication verifier. It checks receipt/model identities and returns
compact code/source digests plus generated-file paths, SHA-256 hashes and byte
sizes. It returns `state:prepared_build_verified`, `methods:[]`, `remoteWrites:0`
and `liveVerified:false`; it does not return file contents or make requests.
This observation does not certify a source save, runtime, browser or live release.

`comparePublicModels(beforeData, afterData)` requires the builder's real
`registry`, `pastTrips` and `trips` fields, unique trip identities and exact
Registry coverage of trip keys. Unknown top-level fields are rejected. Its
whole-model and per-field digests report metadata changes as well as Registry,
archive and individual trip changes, including additions and removals. Output
contains identities, counts and digests, without model values. The comparison
does not approve changes or infer that reordered content is acceptable; retain
the existing source, preservation and review gates.

Prepare tool preflight, required exact-code review, fixed configuration and
release inputs before beginning the fresh source capture. Run the final asset
and candidate checks against the actual newly built output afterwards; earlier
code review cannot certify generated bytes. Apply the existing
[handover evidence rules](release-handover-contract.md#what-can-be-reused-and-what-must-be-fresh)
to decide which observations remain valid.

Once the required gates and owner authorization are satisfied, the small local
release default is one awaited orchestration chain through the existing pinned
Wrangler upload, deployment and independent post-publication checks. In the agent
workflow, keep these already approved operations in one `functions.exec` call,
with dependent steps awaited sequentially and independent static/runtime GET
verification dispatched together after deployment acknowledgement. Complete
required review before its affected mutation. Preserve each existing one-shot
intent and immutable receipt, exact artifact and metadata binding, current
revision/CAS checks, and stop-on-failure behavior. An unknown write outcome stops
the chain for read-only reconciliation; it never triggers an automatic repeat.
Use the existing [builder verification CLI](../website/scripts/build-cloudflare.cjs)
and applicable runtime acceptance checks rather than adding another release
framework, scheduler or deployment authority.

After an accepted deploy, the first management GET can still show the exact
previous deployment. This occurred on the `f45ca11` release: one upload and one
deployment succeeded, then a later read confirmed the new version at100%.
Use [the bounded deployment readback helper](../website/scripts/cloudflare-deployment-readback.cjs)
in the existing owner orchestration instead of repeating that write or failing
the release on that first stale observation:

```js
const {latestDeployment, reconcileDeployment} = require('./cloudflare-deployment-readback.cjs');
const observation = await reconcileDeployment({
  expectedVersion: acceptedUploadedVersion,
  previous: latestDeployment(immutablePredeployRead),
  readLatest: async ({signal}) => latestDeployment(await existingPinnedManagementGET({signal}))
});
// Preserve observation in a new private receipt. Continue only on
// deployment_verified, then verify exact static bytes, runtime and bindings.
```

The caller retains the existing authenticated, account/Worker-pinned GET; the
helper receives no credentials or upload/deploy function. It waits only while
observing the exact prior deployment ID and traffic allocation, for at most
30seconds and16reads by default. A different/mixed deployment, malformed reply
or failed read stops reconciliation; it never overwrites another release.
Reads have an independent deadline even when a client ignores abort. Pending
or failed verification requires owner read-only reconciliation, without any
automatic upload/deployment retry. A deployment acknowledgement or successful
readback alone does not certify the static assets, D1 binding, runtime or browser.

Measure delivery from the actual start of fresh source capture to the last
required actual verification. Record code preparation and review separately,
and distinguish build/network work from owner analysis or dispatch gaps inside
that delivery window. A first fresh trial at `38d7dca` built in 187.268 seconds
but completed verification in 336.792 seconds, exceeding a five-minute target by
36.792 seconds despite passing its code and release gates. A documented gap
between deployment acknowledgement and starting postchecks alone consumed
29 seconds. That observation motivates prompt dispatch; it does not prove a
latency improvement or guarantee a five-minute release. Retain actual operation
timestamps and outcomes, including misses, without moving the clock boundary or
claiming a deadline action that did not occur.

### Verify the actual publication

After publication, use the existing builder's GET-only check against the **exact
prepared build directory**, rather than writing a new acceptance script:

```sh
node website/scripts/build-cloudflare.cjs \
  --verify-live https://go.emilie-travel.workers.dev/ \
  --output /private/release/cloudflare-dist \
  --receipt /private/release/publication-check-1.json
```

The receipt directory must already exist, be private to the operator, and be
outside Git. Receipts are created once with private permissions; an existing
receipt is never replaced. Use a new filename for a later observation. Omitting
`--receipt` prints the same result without saving it. This command neither builds
nor deploys, reads Google, changes source, nor writes personal results.

The check first verifies the local source/snapshot/options identities against
`build-info.json`, then compares the served receipt, trip data, scheduling options,
home page and every Registry trip page with the exact prepared bytes. It reads
the served receipt again at the end to detect an intervening release. Responses
are bounded and redirects are rejected; errors never print response bodies or
transport diagnostics.

| Result | Meaning and next action |
| --- | --- |
| `live_verified` (exit 0) | All checked static files match the pinned candidate. No static redeployment is needed. |
| `different_release` (exit 1) | The first served receipt identifies different code or source. The owner reviews the actual deployment; this is not permission to overwrite a newer release. |
| `verification_failed` (exit 1) | A request failed, content differed, or the release changed during verification. Inspect the recorded checks before taking action. A failed check does not prove deployment failed. |

After a deployment command loses its acknowledgement, run this check **before
considering another deployment**. Repeating these GETs is safe; they never replay
an uncertain source, D1 or deployment write. Private operation claims and actual
source/D1 readback still govern those writes. An invalid local candidate or
invalid arguments stop before public requests and produce no success receipt.

Keep the stages explicit in the owner's existing tracker: source saved/read back,
feed accepted, static publication verified, and affected runtime/browser checks.
`live_verified` certifies only static publication against the supplied artifact;
it does not certify source-write acknowledgement, release authorization, database
state, client saves, browser layout, or the latest current Google content. It
does not replace any required source, privacy, preservation or release checks.

## Migration acceptance

Before switching the family link, verify the actual Cloudflare build and receipt:
Japan/China, bilingual/light/dark, phone/desktop, cards/photos, maps, profiles,
six quiz themes, actual Google service CORS/redirect behavior, and automatic
source refresh with last-good recovery. Preserve optional content and real
result histories. Confirm authentication behavior on the separate Google editor.
Never invent personal scores/votes to claim a working save. Real-trip editing
and PNG7 activation retain their existing source readiness restrictions.

Changing hosting origin starts a separate browser-local storage namespace.
Acknowledged shared results remain in their authoritative store (Google before
scope cutover, D1 after activation); unsynced local progress, preferences
and check-in state do not automatically move between origins. Keep the old host
available while users finish pending saves. Do not claim local-state migration.

## Explicit blank-draft visibility

Leslie requested that PNG7 appear on the site on 4 December. A separately opted-in
blank draft may now be displayed without becoming a prepared trip or joining any
write service. The feed's private `TABLE_PUBLIC_DRAFTS` list is the visibility
switch; the Registry still owns its identity, dates and workbook mapping. The
public catalog's optional `drafts` array contains public display metadata only.
Unselected drafts and the fictional demo remain excluded.

Each selected draft is read twice from its current compact workbook and shared
profile directory. The existing blank-source compiler checks every section and
refuses populated content that needs the full prepared-trip reader. Only the
calendar, approved participant portraits and generic empty-state messages are
rendered. There are no invented stops, bookings, restaurants or quiz questions.
The normal public response digest/privacy/release and static-asset checks still
apply. A draft does not acquire result writers or itinerary editing. Preparing
real content requires the ordinary reviewed source enrollment; no future source
content may be silently discarded by this blank-calendar projection.

This is an explicit exception for read-only visibility, not a change to the
default provisioning lifecycle or authorization to publish every draft.

Record the actual Cloudflare deployment URL, code SHA, public source digest,
hosting QA and previous successful deployment in the existing status/evidence
record. `build-info.json` exposes the public build identity; it is not a browser
QA or publication authorization certificate. Restricted documents retain their
existing permissions. Migration does not remove privacy/preservation gates or
certify unfinished bidirectional integration.

## Limits checked

The official [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
list 20,000 static assets on Free and 25 MiB per asset. Reviewed tracked assets
contain 251 files, about 50.1 MiB combined, with a maximum of about 2.48 MiB per
file. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
serve generated assets alongside the current Worker entry point. Check the account's build
minute allowance separately; Pages' 500-build allowance does not describe this
Workers Git project. See [custom builds](https://developers.cloudflare.com/workers/wrangler/custom-builds/).


## Exact-candidate regression shards

### Published JavaScript size

The Cloudflare static writer optimizes only the two executable inline script
bodies after the portable renderer has finished. The pinned build-only
`esbuild-wasm` dependency avoids introducing another native executable into this
step. It preserves script order, attributes, top-level globals, legal comments,
embedded trip JSON, HTML and CSS; it adds no startup requests or browser dependency.
Readable source and the portable Apps Script renderer remain unchanged. A failed
transformation stops before the atomic output swap, retaining the prior build.
All Cloudflare builds use this same deterministic transformation; there is no
publisher-only optional variant with the same release identity.

The quiz prerequisite checker compares the complete served script sequence with
either exact locally derived readable output or exact locally derived optimized
output. It never optimizes or executes remote scripts to make them match. An
altered or mixed sequence still fails. `test-browser-page-optimization.cjs`
executes an actual static-writer artifact with synthetic data, alongside the
strict client and publication checks. Size/Node measurements do not establish
phone rendering speed or real-user save acceptance.

The default `node website/scripts/test-website.cjs` remains the complete sequential
local regression suite followed by the release wrapper. GitHub CI divides the
same dynamically discovered files into five deterministic shards using
`--shard 1/5` through `5/5`. The measured dominant generated structural Google
regression runs alone in shard 1; the remaining sorted files are divided modulo
four among the other shards. If that expected heavy test is missing or renamed,
the CI selection fails closed until its deliberate replacement is reviewed.
New tests join ordinary discovery automatically. Each shard has its own checkout and runs files
sequentially, including the existing release-wrapper checks. Tests that build
shared generated Apps Script packages must not run concurrently in one checkout.
Every checkout retains full Git history, Node 24 and the committed dependency
installation. No test family, privacy check or wrapper is excluded.

The final required job remains `regression`. It requires successful matrix jobs,
downloads their timing receipts and runs the existing runner with
`--verify-shards <directory> --timings <aggregate.json>`. It recomputes discovery
and shard membership from its own checkout. Missing, duplicate, incomplete,
failed or stale reports fail the gate. Every discovered file must pass exactly
once, with passing wrappers, the actual checkout SHA, GitHub run/attempt, exact
Node version and matching lockfile/installed-package context. The aggregate
artifact retains the usual run/attempt name; individual shard artifacts add the
shard number. Its elapsed time is the maximum shard process duration, excluding
queueing, setup and aggregation; it is not complete deployment time.

A publisher that previously assumed exactly one workflow job must explicitly
adopt the stable aggregate `regression` result and its complete coverage evidence
before using this workflow for a later release. Five shard successes alone do
not certify the complete suite. Historical single-job receipts remain historical;
they must not be relabelled as aggregate execution. This CI-only change does not
modify or relax any frozen application's existing publication gate.

A future publisher can explicitly adopt this shape with the existing pure
`validateCI` export in `website/scripts/regression-shards.cjs`. It accepts one
shape only: the unmodified GitHub REST run object, the jobs array from the
attempt-specific REST jobs response, the five parsed downloaded shard files,
and the parsed downloaded aggregate. It does not fetch or mutate anything:

```js
const gate = require('./website/scripts/regression-shards.cjs');
const evidence = gate.validateCI(
  { run, jobs, reports, downloadedAggregate },
  { tests: gate.discover(exactCheckoutWebsite), expected: {
    codeSha, runId, runAttempt, repository, workflowId,
    workflowPath: '.github/workflows/website-ci.yml', dependencyDigest
  } }
);
```

Pin the expected SHA, run/attempt, repository and numeric workflow identity from
trusted publisher inputs. Discover test names in the exact candidate checkout;
compute the dependency digest independently against its committed lock and
verified installed packages, using the same `inputContext` recipe. Do not copy
those expectations from downloaded assertions. Capture REST run and
`/actions/runs/<runId>/attempts/<attempt>/jobs` responses completely; pagination
must not hide jobs. The helper requires exactly five successful matrix jobs and
the stable final job, their actual test/privacy/coverage and artifact steps,
matching commit/run/attempt identities, every wrapper and full coverage. It
recomputes the aggregate and compares the entire downloaded aggregate.

The returned Node version is the actual consistent Node 24 version recorded by
CI artifacts; a local Node 24.13 check must not be represented as CI 24.22.
This check does not adopt the gate into any frozen old publisher automatically,
certify publication, permit write retries, or replace source, runtime, settings,
privacy, asset or browser acceptance checks. Missing or stale evidence blocks
this CI check only; it is not permission to rerun an uncertain deployment.

The initial three-shard run passed all 249 files, three real release wrappers
and the aggregate, but took 344 seconds end to end. Its largest test took
178 seconds and shared a shard with 134 seconds of other tests. Repartitioning
those measured times predicts about 213 seconds of CI with five isolated shards
and the heavy test alone, compared with 246 seconds using four such shards.
These are predictions from one run; a reviewed actual five-shard run is required
to measure the result. This does not
promise that code edits, CI queues, source capture and publication all finish
within five minutes.
