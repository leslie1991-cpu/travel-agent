# ATLAS address

`https://atlas.liftnest.workers.dev/` is the ATLAS entry point. This small Worker
forwards requests through the `TRAVEL` service binding to the existing `go`
application. It has no database, secrets, scheduled jobs, or duplicate assets.
The existing application remains the sole travel runtime and data writer.

Forward the original Request intact: its URL and Origin must agree for the
application's existing same-origin write checks. Do not rewrite it to the old
public hostname or add a second data store. Existing `go.liftnest.workers.dev`
links can continue serving the same app.

Deploy this configuration only for the explicitly requested address setup or
maintenance. Routine app releases continue through the sole release owner's
existing application deployment process. Any eventual rename of `go` must also
update this binding and Finance's `TRAVEL_RATES` binding in coordination.

Changing the account subdomain from `emilie-travel` to `liftnest` does not preserve
the former `go.emilie-travel.workers.dev` address. Browser-local drafts and
preferences also use separate storage at each hostname; shared saved data remains
in the existing authoritative services.
