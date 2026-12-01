# Emilie Travel style guide

## Typography

Use the shared system sans-serif stack for every view, including map labels, form controls, and charts. Chinese text uses sans-serif system fallbacks. Define font families once in the `--font-family` token in `src/index.html`. Components inherit the stack. Avoid component-specific font families and use explicit size, weight, and line-height properties to preserve that inheritance.

| Role | Use |
| --- | --- |
| Page title | Use the responsive title scale, with a tight line height and balanced wrapping. |
| Section and card heading | Use a heavier weight than the surrounding text. |
| Body | Use the main text token and a comfortable line height. |
| Supporting text and labels | Use the support and label tokens. Keep secondary details readable in both themes. |
| Times, temperatures and prices | Use tabular numerals when values sit side by side or align in a column. |

Display English itinerary times as `02:25pm` and Chinese itinerary times in 24-hour format. Keep machine-readable schedule times in 24-hour format.

## Layout and media

- Use the approved Tokyu Stay hotel disclosure for every stay: compact rounded card, hotel name and night count, recorded payment/pending status and amenity icons in the summary, with addresses and small actions inside. Show one booking cost line inside the collapsed body above the addresses, formatted like `SGD$2,000.00 ($250.00/pp/night)` or `JPY¥120,000 (¥7,500/pp/night)`. Read the prepared Sheets object, calculate per person per night dynamically and round only the final display using currency-specific minor units. Normal Chat prepares this booking cost from confirmations or user reservation evidence; it is independent of actual expenditure from the finance query. Omit the entire line when the object is absent. Preserve useful check-in, breakfast and cancellation details without duplicating booking cards. Do not show payment methods, card/gift-card details or rewards.
- The timeline continues through the final return to its hotel endpoint. Move the existing stay disclosure there with a bed icon in the rail circle; preserve hotel links, amenities and status, and avoid duplicating the hotel widget. Do not add an overnight endpoint when the source has no stay.
- Apply the approved Uji timeline to every day in every trip, including arrival, departure and fallback pages: shared time pills for suggested starts and activities; one icon in each rail circle for attractions, food, shopping, hotels or transport. Mixed journeys show their main transport, with flight/train/ferry/bus/car taking priority over walking. Keep the rail separate from the aligned note/card column. Start/dinner/end journeys share the activity rail, and grouped dinners use the same activity-card component. Missing times stay missing; retain the single-widget booking rules below.
- First-visit city profiles use one content-width “About [place]” disclosure, closed by default. The expanded profile provides readable encyclopedia-style context with bilingual paragraphs, selected facts and references. Keep the main itinerary compact, avoid duplicate profiles on later days, and label optional visits.
- Follow the "no ai slop" rule in [AGENTS.md](../AGENTS.md#website-design). Itinerary notes supplement booking cards rather than repeating their fields; keep useful exceptions and connections concise in both languages.
- Render Agent Recommendation as a short list of natural advice, following AGENTS.md; omit the fixed ahead/behind/looking-ahead headings. Existing structured Sheet fields may remain for compatibility. Do not invent filler to populate them.
- Show one flight widget for a flight on a given day. When a timeline flight matches that day's booking widget, retain its unique notes and transport context without repeating its heading or timing in another card. Keep the timeline card when there is no matching booking widget.
- The approved flight widget is the standard in both day and Bookings views: rounded collapsible card, bold flight number and route, secondary date/time line, small chevron and a light divider above each booking group. Show each reference once, then compact passenger rows with a seat icon and number and a small E-ticket button aligned at the end when available. Retain wrapping at narrow widths so names, seats and document controls remain usable. Do not repeat flight metadata in passenger rows or surrounding notes; preserve missing-value notices and source records.
- Use this compact passenger row: name, seat icon, spaced seat number/letter (for example, 12 A), then a distinct cabin icon and short Business/Economy label, followed by the E-ticket action when available. Put class on every relevant passenger row, never beside the booking reference. Omit fare codes and the word Class, and never infer missing seats or classes. Keep baggage allowance and confirmation status hidden and preserve all metadata in the source records. Show names, recorded seat icons/numbers, booking references and E-ticket buttons; use one missing-seat notice per flight. Never infer missing passenger details.
- When a journey already explains a transfer, retain useful transfer notes without adding another card for the same trip. For hotel arrivals, show the journey and then check-in; avoid a separate luggage-drop journey that duplicates arrival at the hotel.
- When a check-in stop matches the booked hotel and date, show its accommodation card once at that stop, with only incremental notes alongside it. Keep source booking records complete. Show daily walking totals once; do not repeat estimate-only walking accordions at every stop. Retain practical access, terrain, stairs and rest information.
- Keep overview metadata on one line at phone widths. Let long hotel names yield space before the night count, payment status, or temperature.
- Keep icons close to their labels. Show filled hotel amenity icons for available facilities and faded outlines for unavailable or unconfirmed facilities. Keep those amenity icons on the day cards.
- Keep map buttons compact, with a single pin icon, a light border, and width that fits the label. Omit provider names from button labels; use short actions such as Directions, Route, or Find stay. Preserve destination-search wording when a link searches for a place rather than providing a verified route.
- Keep photo attribution under Image licenses on the About page to preserve readable photo layouts. Retain the source, creator, license, and modification note where the license requires them.
- Preview layout and typography changes on both trips at phone width, in English and Chinese. Run `node scripts/check-trips.cjs` before packaging.

## Trip illustrations

- Depict a recognizable place, landmark, activity or experience on the relevant itinerary. Check the subject against a reliable visual reference before using it. Record the subject and reference in the trip sheet.
- Match the destination's season to the travel dates. Check local vegetation, foliage, blossoms and snow before adding them. Use season-neutral scenery when timing is uncertain.
- Let overview artwork share the background with the heading and metadata. Feather all four edges into the page background, keep the banner compact, and preserve text legibility at phone widths and in both themes.
