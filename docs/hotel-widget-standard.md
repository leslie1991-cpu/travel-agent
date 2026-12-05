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
- One booking-cost line in the shared font family, retaining the dynamically
  calculated per-person nightly amount and original currency. Append the recorded
  payment label on that same line, for example
  `SGD$2,000.00 ($250.00/pp/night) · Prepaid`. Use the bilingual label and one middle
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

Use the same accommodation disclosure at the first non-skipped hotel activity
that exactly matches the day's prepared overnight stay name or display name.
Resolve canonical bilingual titles before comparison; never infer identity from
brand, a partial name or accommodation type alone. Keep planned start and duration
together on the timeline outside the hotel disclosure. The hotel body retains
the standard cost/payment, addresses, Find stay and check-in/out fields above.
Put additional activity guidance in the shared, initially closed Stay notes /
住宿须知 disclosure, preserving luggage, access, provisional timing and early
room-access uncertainty. Do not append the generic activity duration and long
activity body directly after the standard hotel fields. Omit empty notes controls;
keep the complete source intact rather than guessing which mixed prose to delete.
Subsequent matched hotel activities and the final return link to this disclosure
without another full booking widget or generic hotel card. When there is no
matched activity, retain the full standard hotel widget at the final endpoint.
This supersedes the earlier generic check-in card plus full endpoint treatment.
