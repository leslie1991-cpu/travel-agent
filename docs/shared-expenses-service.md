# Authenticated shared expense ledger

The trip Expenses view has device storage by default. Its optional Open shared
ledger link opens a separate Google-authenticated Apps Script page using the
same expense controller and calculation module. The public travel site never
receives the shared ledger or private financial records. Google sign-in and
per-trip access control apply to every read and write RPC; the selected traveller
profile is not authorization.

The implementation is under `website/shared-expenses/`. This document describes
setup and verification, not an activated deployment. No real ledger file,
sharing change, account configuration or financial write was made during coding.

## Storage and permissions

Use one private Drive JSON file per trip, containing a validated v1 ledger whose
`tripId` matches the registered trip slug. Seed it from a verified device export,
or generate an empty ledger with `createExpenseLedger().initial(tripId, people)`
using the trip's prepared participant IDs and bilingual names. Keep that JSON
outside Git. Seed or migrate before opening the service to editors; there is no
remote reset, arbitrary file, bulk-import or generic Drive writer RPC.

Set the project's private `EXPENSE_TRIPS` Script Property to a JSON object keyed
by trip slug. Each value has exactly:

| Property | Value |
| --- | --- |
| `fileId` | Exact private Drive JSON file ID for this trip. |
| `currency` | Supported ISO currency code used for the initial balance filter. |
| `organizers` | Nonempty array of lowercase Google-account email addresses. |
| `editors` | Array of lowercase Google-account email addresses. |
| `viewers` | Array of lowercase Google-account email addresses. |

An account appears in only one role per trip. Organizers manage people, grouping
and payment reversals. Editors record, edit or void expenses, add refunds and
record repayments. Viewers read balances/history and can export a backup.
All write types are independently checked by the service regardless of visible
controls. Revocation is checked again after acquiring the save lock.

Share the private file directly with the listed Google accounts using the
corresponding Drive read/edit permission. Keep General access Restricted; the
service rejects public, link-wide or domain-wide file access. Because the web
app executes as the accessing user, each user also needs appropriate direct
Drive permission and must authorize the scopes. The manifest requests Drive
and user-email access; the code only opens the configured file and cannot create
files, change sharing, select a browser-supplied file, or write a trip workbook.

Both the active and effective Google identities must be present and equal. If
Google does not expose an identity in a particular deployment/account context,
access fails closed. Never weaken that check to use a selected traveller name,
email supplied by the client, anonymous access or an execute-as-owner fallback.

## Build and activation

1. Run `node website/shared-expenses/build.cjs`. It creates `generated/Code.gs`,
   `Ledger.gs`, `Expenses.html` and `appsscript.json`; the shared Apps Script
   ES2020 syntax gate validates the server files. Generated files are derived
   build artifacts, not independently editable sources.
2. Create a separate Apps Script project and upload that generated package.
   Do not add this service to existing quiz, food, feed or itinerary projects.
3. Configure the private file and `EXPENSE_TRIPS`, then deploy a web app as
   **User accessing the web app**, available to Google-account users. The
   manifest declares `executeAs: USER_ACCESSING`, `access: ANYONE` (Google login,
   not `ANYONE_ANONYMOUS`). Per-trip ACLs further limit the permitted accounts.
4. Exercise a synthetic ledger with organizer, editor, viewer and denied users.
   Verify two independent browser sessions receive the same saved change;
   verify stale writes fail without losing the open draft and a same-ID retry
   acknowledges a previously saved request without duplicating the expense.
5. Verify a real authorized save/read-back and the intended host's Open shared
   ledger link, then prepare the reviewed trip setting with the actual `/exec`
   endpoint. Follow the current active compact-source contract; do not edit
   frozen Website Data or put ACLs/file IDs into public trip exports.
6. Publish the compatible travel client through the existing Sites workflow
   after release checks and explicit publication authorization. Deployment,
   account authorization, actual Google saves, browser checks and Sites
   publication must be reported separately from Node/package checks.

## Save and recovery behavior

Each mutation includes its unique request ID and expected ledger revision.
The service validates it against the current file while holding a script lock,
forces the audit actor to the authenticated Google account, and writes the next
complete JSON snapshot. A successful response requires exact file read-back.
The same request ID with the same payload returns the existing state; reuse
with a different payload is rejected. Requests to a stale revision are rejected.

The lock coordinates all writes made through this service. Manual Drive edits
cannot participate in the lock: stop editing through the app before maintaining
the raw file, retain a private backup, validate the resulting ledger and reopen
the service afterward. A pre-write reread detects intervening changes but is not
a transactional guarantee against uncoordinated external file writers.

`save_unknown` means the write may have reached Drive but its acknowledgement
or read-back failed. Keep the request ID and draft unchanged and retry, or reload
the shared ledger to inspect the outcome before making another entry. Do not
blindly create a new request ID. A failed save never claims settlement or that
a bank transfer occurred.

The financial ledger remains separate from the existing Bookings finance query,
hotel booking costs, itinerary source, result tables and public export. No
automatic currency conversion or money-transfer initiation is implemented.

## Verification

Run `node website/tests/test-shared-expenses-service.cjs --package` after building
the shared client styles. Tests use synthetic identities and a mock private
Drive file to check Google identity and ACL rejection, role scope, fixed-file
selection, private sharing, wrong-trip/corrupt state, optimistic conflicts,
idempotency, actor attribution, locking, ambiguous saves and exact read-back.
They also execute the generated server engine without Node or native
`structuredClone`. These tests do not prove actual Google deployment or a
two-browser authenticated save.
