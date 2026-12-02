# Booking layout review

Two **synthetic, local-only proposals** for the existing Booking tab. The actual
Booking tab, trip Sheets, privacy rules and deployment are unchanged. Read the
[research and design brief](../../../docs/booking-tab-proposal.md).

```sh
node website/design/booking-review/check.cjs
node website/design/booking-review/build.cjs \
  website/.private/compact-maps/city-preview/dist/booking-review
```

The existing loopback preview serves:

- `/booking-review/grouped/` — visible sections and jump links (recommended).
- `/booking-review/compact/` — collapsible sections with visible unresolved counts.

The generator reads the current shared app template; it reuses the real flight
and hotel components instead of copying their HTML. The extra CSS and interaction
code are scoped to the review. External map dependencies are omitted; example
booking/map/document actions open a demo dialog rather than navigate to a fake
booking. Existing flight seats and address-copy controls retain their behavior.
There is no email connector, source write, production build or publication step.
The generator refuses output outside `website/.private/`.

Language and theme controls work; sample values are intentionally distinct from
real bookings. Runtime/source tests cover both languages/themes, immutable data,
missing values, category grouping and attention filtering. Browser layout,
keyboard and mobile checks remain pending under the existing policy restriction.
Do not describe the mockup as the approved or released design.
