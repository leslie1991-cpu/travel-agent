# Hotel widget standard

Use the existing Xiamen JI Hotel stay as the baseline for the shared hotel
component in day, Bookings and standalone views. These presentation changes do
not change Sheets, source records, public export permissions or release gates.

The user's requested reference has:

- The shortened hotel name and total night count in the heading.
- Keep payment labels out of every heading. The hotel name/night count is
  followed by one middle dot and the four amenity icons. Pending and not-booked
  warnings remain visible in headings.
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
