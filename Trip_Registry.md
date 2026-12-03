# Trip Registry

Use the live shared [Registry workbook](https://docs.google.com/spreadsheets/d/10CE_xeGeBKLWTCqX4h3MOMnT9VMO1PbnBOZ8htw769M/edit).
Its `Trips` table owns registration and links to each authoritative trip workbook.
Trip dates drive Past, Current and Upcoming status in the trip timezone; do not
maintain a second trip list or cached status in this repository.

See [the Registry contract](docs/shared-trip-data-architecture.md#registry-trips) for columns and compatibility
views, [source responsibilities](docs/instruction-authority.md) for booking-data
ownership, and [current status](docs/current-status.md) for implementation limits.
Codex reads prepared Sheets; Normal Chat reconciles booking evidence into them.

The superseded August navigation notes are [preserved in Git history](https://github.com/leslie1991-cpu/travel-agent/blob/b00ec77212d0334c52df13f6268a76db4d14c8ab/Trip_Registry.md).
They contain old planning labels, not current travel or booking status.
