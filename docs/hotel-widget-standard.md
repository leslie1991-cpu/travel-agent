# Hotel widget standard

Use the existing Xiamen JI Hotel stay as the baseline for the shared hotel
component in day, Bookings and standalone views. These presentation changes do
not change Sheets, source records, public export permissions or release gates.

The user's requested reference has:

- The shortened hotel name and total night count in the heading.
- Keep payment labels out of every heading. The hotel name/night count is
  followed by one middle dot and the four amenity icons. Pending and not-booked
  warnings remain visible in headings.
- In Bookings, the Accommodation category already supplies the bed icon: do not
  repeat it on each nested stay heading. Keep the icon on independent hotel
  cards and the day timeline marker. Prefer one compact heading with name,
  nights and amenities when space permits; wrap naturally without clipping or
  shrinking text to force a single line.
- Suppress a standalone payment-only note already represented by the recorded
  stay payment label, in both languages. Retain mixed notes, uncertainty, unique
  conditions and the complete underlying source record. Empty note wrappers
  must not leave a divider or blank band.
- No Confirmed label and no separate stay-date range.
- One booking-cost line in the shared font family. Keep the total in its recorded
  original currency, but always show the per-person nightly comparison in SGD,
  to two decimal places. For non-SGD totals use a prevailing reference rate when
  preparing/updating the hotel, mark the result approximate (`~SGD$…/pp/night`),
  and retain the rate, date and source in the shared public reference snapshot
  `website/dist/data/hotel-exchange-rates.json`. Refresh that snapshot from its
  recorded source when preparing new conversions; daily/live FX is unnecessary.
  The API quotes units of foreign currency per SGD, so divide the original
  per-person nightly amount by the rate. Keep currency-specific minor units for
  the original total. Expose the rate/date in the amount tooltip; do not add a
  loose explanation below the widget. Missing rates show SGD estimate missing /
  新币估算缺失, never a foreign-currency amount labelled SGD. No conversion changes
  booking totals, finance formulas or actual expenditure. This supersedes the
  previous original-currency nightly comparison (Leslie, 5 December 2026).
  Append the recorded payment label on that same line, for example
  `SGD$2,000.00 (SGD$250.00/pp/night) · Prepaid`. Use the bilingual label and one middle
  dot. When no cost exists, show only the recorded payment label in the body;
  never invent an amount or a missing-price placeholder.
- Both English and local-language addresses, with their copy controls. Shorten
  display/copy text to the useful city, street number and building; omit
  redundant province, postal code and floor where the destination can be
  identified from the prepared trip places. Keep Japanese wards and local
  districts where needed for street identity. Preserve full source addresses
  and use them in map targets; leave unrecognized formats intact.
- Use the same compact Find stay / 查找住宿 action for every hotel, regardless
  of trip or map provider, without a Call hotel action. Preserve map targets.
- One compact line for check-in and check-out times, preserving from/by meaning
  while omitting the repeated dates. Keep English 12-hour and Chinese 24-hour
  formatting.
- The useful breakfast inclusion and buffet-hours detail. Omit the generic
  request to ask for price/availability and the remaining conditions from this
  reference presentation, including the cancellation disclosure.

Keep all omitted fields in their authoritative source. Never infer payment,
amenity availability, times or prices. The reference page uses the actual shared accommodation renderer. Keep pending
and not-booked states visible; omit only redundant confirmation labels.

Local review: use `/hotel-standard/` on the current private preview server.

## Hotel activities in the day timeline

Use the same accommodation disclosure at every non-skipped hotel activity
that exactly matches the day's prepared overnight stay name or display name.
Resolve canonical bilingual titles before comparison; never infer identity from
brand, a partial name or accommodation type alone. Keep the planned start on
its timeline. Do not display the generic activity duration or activity paragraph
in the standard hotel widget, including a collapsed notes section. The hotel
body retains the standard cost/payment, addresses, Find stay and check-in/out
fields above. Preserve the underlying Sheet activity text and duration; this is
a presentation rule, not a source-data deletion.
Subsequent matched hotel activities and the final return show the same complete
standard hotel widget again, including same-day returns. Do not replace them
with an anchor link. Reusing a hotel widget at another itinerary event is allowed;
the no-duplication rule applies to repeated facts inside each individual widget.
When there is no matched activity, retain the standard hotel at the final endpoint.
