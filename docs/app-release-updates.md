# ATLAS web releases and update notice

`website/app-release.json` sets the initial branded release (`1.0.0`) and the default bump (`patch`). Production release preparation advances the last **verified deployed** version: patch by default, minor for an explicitly selected compatible feature release, or major for an explicitly selected breaking release. Minor and major reset the lower numbers. Do not infer a bump from a diff or commit message.

A distinct production artifact, including a rendered data refresh, gets a new version. The artifact identity combines the exact code SHA, public snapshot digest and scheduling-options digest. Retrying the same frozen artifact reuses its planned version. Preparing a release never changes the source version, shared state or the deployed app.

The sole release owner must integrate this into its actual preparation path **before rendering, freezing and review**:

1. Read and verify the current deployment and its `/build-info.json` through the existing predecessor checks. `previousRelease(info)` extracts the predecessor release; a verified older build without release metadata starts the branded sequence at `1.0.0`.
2. Use `appReleaseFingerprint(prepared, codeSha)` and `prepareAppRelease({releaseId, previous, bump})` from `website/scripts/prepare-app-release.cjs`. Save that plan once in the existing private release package, retaining and reconciling any conflicting pending plan.
3. Pass `appRelease`, `previousAppRelease`, `requirePreparedAppRelease: true` and the explicit `releaseBump` to the existing builder's `write(prepared, output, options)`. It binds the plan to the artifact, puts the same version in every footer and the build receipt, then the ordinary freeze/review/publication gates apply. Never rewrite the candidate after freezing.
4. Reuse the original frozen plan on retries; check the actual deployment outcome before another publication. Preserve the owner’s existing single-writer and predecessor fences.

The optional CLI prepares a private plan without deploying:

```sh
node website/scripts/prepare-app-release.cjs --release-id ARTIFACT_SHA256 --previous VERIFIED_BUILD_INFO_JSON --bump patch --output PRIVATE_PENDING_PLAN_JSON
```

The native build wrapper accepts `EMILIE_APP_RELEASE_FILE`, `EMILIE_APP_RELEASE_PREVIOUS_FILE` and `EMILIE_APP_RELEASE_BUMP`; the files must come from the same verified owner preparation. The production build CLI refuses to run without a frozen plan or verified predecessor file; with a predecessor it prepares the next version before rendering. Direct programmatic production publishers must enable `requirePreparedAppRelease: true`, which refuses an unprepared plan. Library-only preview/test rendering can use the initial version. These guards do not prove that the existing private production publisher has enabled the hook; verify its actual invocation before claiming activation.

The update banner separately detects **app code** changes using the exact code SHA embedded in each generated page and a same-origin, uncached build receipt. A live itinerary-feed change does not masquerade as new app code. Checks run initially, when the visible page gains focus, and once per minute while visible. An offline or invalid response leaves the app and pending work untouched. A rollback to the running code removes the offer.

Only **Update ATLAS** reloads the page. It checks again for open forms/dialogs, active source operations, itinerary drafts, pending quiz/vote/expense saves and preference writes. While any are held, the notice asks the user to finish saving or close the form. The detector never clears storage, submits work or reloads automatically. The existing header Refresh keeps its data-sync behavior.
