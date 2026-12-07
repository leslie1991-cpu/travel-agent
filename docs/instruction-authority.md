# Instruction ownership and conflict resolution

Permanent rules live in reviewed GitHub commits. User instructions for the active
task take precedence; later explicit decisions supersede conflicting older
guidance. Apply approved shared-template changes globally. Ask about a genuine
unresolved conflict, not an already authorized routine change.

The [standing publication rule](../AGENTS.md#standing-website-publication-authorization)
collects routine website changes locally until Leslie says “publish” or “deploy”,
or until 30 minutes after Leslie's latest message when changes are pending.
Each new message resets that window. Both triggers are explicitly authorized;
run the existing required release checks without another confirmation or Work
Chat handover. Explicit pause/preview/draft/no-deploy limits still win. A written
inactivity rule is not an active timer: unattended execution needs a verified
runner with access to message activity, as specified in AGENTS.md.

## Required reading and owners

| Document | Owns |
| --- | --- |
| [AGENTS.md](../AGENTS.md) | Repository-wide and website roles, authorization, preservation and release requirements |
| [GPT_Instructions.txt](../GPT_Instructions.txt) | Travel Agent commands and travel research/planning practices |
| [Spreadsheet operating rules](../Travel_Spreadsheet_Operating_Rules.md) | Source inspection, formulas, write/read-back and source-data preparation |
| [Website design rules](website-design-rules.md) | Approved presentation rules and exceptions, applied across all instances |
| [STYLE-GUIDE.md](../website/STYLE-GUIDE.md) | Shared visual tokens and component styling |
| [Documentation guide](README.md) | Feature contracts, architecture and historical references |
| [Shared data ownership](shared-trip-data-architecture.md) | Shared Registry Trips/Users, trip boundaries and migration evidence |
| [Release handover](release-handover-contract.md) | Developer/publisher process, packet v2 and evidence validation |
| [Current status](current-status.md) | Reported implementation and activation boundaries; never permanent permission |

Read repository-wide instructions first, then the relevant scoped contract.
Resolve an apparent conflict in the owning document and update affected summaries
and exports in the same change. Do not maintain an independently editable copy.
Historical proposals/audits record their original evidence; their old blocker or
implementation statements do not override current verified status.

## Data and evidence priority

Google Sheets owns prepared trip content used by the renderer and Codex.
App-managed expenses, quiz results and meal votes may use the explicitly
activated D1 service described in [D1 sync](travel-d1-sync.md); source catalogs
and participants remain in Sheets. D1 is not a generic trip-content editor.
Normal Chat / Travel Agent reconciles current booking confirmations and official
sources into Sheets, verifies writes, and resolves cancellation/supersession.
The evidence ranking in GPT_Instructions.txt applies to that research process;
it does not itself authorize Codex to read Gmail or bypass Sheets with booking
details. Leslie’s authorized `sync email!` workflow also applies within trip
sync when booking/document evidence is relevant, without a separate command.
Follow AGENTS.md and verify the account before use; existing Sheet-write and
publication boundaries still apply.
Codex reports exact trip, record/key, cell and missing/conflicting field.

Actual expenditure comes only from the existing finance query. Hotel booking
costs are separate prepared stay data. Never replace or reconstruct the finance
query from emails or widget totals. Public output excludes source-only payment,
receipt, loyalty and other private metadata; preserve them privately in source.

## Website write boundaries

| Path | Allowed scope | Activation boundary |
| --- | --- | --- |
| Data feed | Read-only validated public projection | Real Google endpoint, trusted baseline and host/browser verification |
| Quiz service | Server-scored bounded progress/results in activated trip D1 scope; fixed Quiz Results tab before cutover | Explicit migration/activation and acknowledged write/read-back |
| Dinner service | Reversible preferences in activated dinner D1 scope; fixed Dinner Votes tab before cutover | Separate scope; preferences are not bookings |
| Lunch service | Reversible preferences in activated lunch D1 scope; fixed Lunch Votes tab before cutover | Isolated meal profile; never reuse dinner storage |
| Default owner editor | Fixed Schedule Requests review queue | Real Google identities for Leslie/Emily; requests are not applied changes |
| Shared expenses | Activated trip D1 ledger; fixed Shared Expenses tab before cutover; no existing finance-query writes | Family-link service authorized by Leslie; exact history import, revision-safe acknowledgement/read-back; legacy authenticated private service remains separate |
| Optional immediate editor | Narrow coordinated source/history transactions under the scheduling contracts | Existing source/constraint and preservation gates; ordinary edits may use the explicitly authorized family-link deployment without sign-in; administration stays authenticated |

See [quiz sync](quiz-results-sync.md), [food voting](dinner-voting.md),
[default scheduling](schedule-editor.md), [transactions](scheduling-transactions.md)
and [flexible scheduling](scheduling-flexible-source.md). Profile selection is
self-identification, never edit authentication. No generic content/booking/finance
writer is authorized by these service-specific exceptions. Skips affect the
whole group and retain content/history. Fixed commitments and meals are protected.

After D1 activation, legacy result tabs are frozen pre-cutover archives. There
is no automatic ongoing Sheets export. Never resume their writers or fall back
to them without reconciling all later D1 writes. [D1 sync](travel-d1-sync.md) owns
the activation, discovery and preservation contract.

## Instruction distribution and memory

[instruction-manifest.json](instruction-manifest.json) lists the core files in the
commit-bound derived plugin package. Its builder reads the manifest and all files
from the same exact Git commit; historical commits without a manifest retain the
legacy package format. Feature contracts are followed through their links.
Do not mistake generating this package for updating the installed plugin.
Follow [plugin synchronization](travel-rules-sync.md); synchronization remains
pending until read-back and behavioral verification preserve tools and memory.

LEARN! preserves the existing profile/history updater and generated mirrors.
New operating rules also require conflict review in their owning canonical file;
the memory-only workflow does not itself update plugin instructions.

Lunch and dinner preferences may share one Food Votes deployment. Their narrow
fixed-table write contracts and meal identities stay separate; combined hosting
supersedes earlier instructions requiring two Google projects. It does not expand
public write permissions or combine food voting with authenticated scheduling.
