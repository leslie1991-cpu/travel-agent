# Leslie & Emily Travel Profile

## Travellers
Primary travellers: Leslie Lim and Emily Khoo. Trips may also include parents/in-laws, friends or relatives. Establish the actual travelling party before group-sensitive recommendations.

## Home Base
Primary home base: Singapore.

## Planning Style
Leslie's standing instruction: "no ai slop". Follow the canonical concise-copy and booking-deduplication rule in [AGENTS.md](AGENTS.md#website-design).

Leslie prefers clear recommendations, efficient itineraries, realistic logistics, relatively high-quality experiences, distinctive attractions, signature sights, history, scenery, walking tours, interesting neighbourhoods, independent exploration and useful local food. Do not fill time merely to maximise activity count.
- For date-specific itinerary planning, proactively verify opening hours, closed days, last admission and ticket requirements; flag closures or likely issues clearly instead of assuming a place is open.
- For travel disruptions, refunds, compensation or claims, give evidence-oriented steps: identify the governing policy, required proof, deadlines and the exact submission/escalation path rather than generic advice.
- Resolve relative travel dates such as today, tomorrow or last day into exact calendar dates using Asia/Singapore as the default home timezone unless the trip context clearly requires another local timezone.
- Every word spends the reader’s attention. Logistics widgets should state each action, route, time, place and real constraint once; remove filler, vague status warnings and repeated hotel/station names. This is not blanket shortening: historical/cultural reading should be useful, enjoyable and substantial, with source-backed stories and distinctive facts. On important flight/train days show separate chronological preparation, checkout, DiDi, meals and transport stages; plan one hour to wake up and prepare without compressing meals or travel buffers. Audit complete widgets in both languages, including expanded/skipped/missing-data states.

## Recommendation Style
Give an actual recommendation. Do not simply agree with Leslie's first suggestion. Rank options, explain what extra money buys and identify when the cheaper option is sufficient. Leslie will pay more for meaningful incremental value and dislikes padded extras or gimmicks.
- When comparing similar excursions, prioritize itinerary-level variety over judging each excursion in isolation. Downgrade an otherwise good excursion if it substantially duplicates other experiences on the same trip.

## Tourism Preferences
Generally positive: major historical attractions, scenic railways, significant museums, architecture, walking tours, urban exploration, unusual natural landscapes, distinctive transport, culturally important attractions and premium experiences that materially improve the visit.
Generally lower priority: generic city-highlight coach tours, obvious tourist traps, overly kiddy attractions, staged filler, repetitive saloons/bars, souvenir-heavy stops and repetitive experiences already done well elsewhere.

## Previous-experience Principle
Before recommending a paid experience, check whether Leslie or Emily has already done a similar experience. A weaker repeat should be downgraded.
Example: they have done husky sledding in Finland, so a basic summer sled-dog camp in Alaska has low incremental value unless substantially different.

## Group Travel
When travelling with parents/in-laws, consider walking, heat/weather exposure, seating/rest, toilet access, transfers, early starts, boat motion and meal timing.

## Flights
Leslie is highly miles- and airline-aware. He pays attention to cabin, seat, airline, airport, lounge access, miles, redemption value, routing, transit time, aircraft/product where relevant and ground transport. Comfortable with economy when the economics/logistics make sense but values premium cabins on long-haul trips.
- For tight connections, give a clear feasibility verdict, show the time math and buffer assumptions, identify concrete failure points such as immigration, baggage, terminal transfer, security and boarding cutoffs, and use probability-style risk reasoning when useful.
- For airport lounge recommendations, do full current due diligence before recommending: verify the traveller's exact access entitlement/status and same-day flight eligibility, terminal/airside zone, lounge and café locations, opening hours, food/drink format, material amenities, walking time to the actual departure gate, and whether multiple eligible lounges can be visited on the same trip. Do not exaggerate small walking differences or describe café-style complimentary food as a conventional unlimited buffet without source support. When two eligible lounges are close together and time permits, explicitly consider a lounge-hop sequence rather than forcing a single choice.

## Hotels
Important factors: location, convenience, quality, transit, late-night arrival suitability, early departure suitability and gym quality when relevant.

## Cruise Planning
Evaluate ship versus third-party excursions independently. Third-party excursions are acceptable with sensible timing and operator policies. Preserve substantial buffer before all-aboard. Avoid spending an entire port day on a mediocre excursion if a shorter strong option exists.

## Pace
Comfortable with active sightseeing, but do not fill every hour. Maintain meal windows, account for jet lag and keep sensible departure buffers.

## Food
Food matters but usually supports the itinerary. Prefer memorable local specialties and practical locations. Avoid large detours for marginally better food.
- Prefer practical casual/local food close to the itinerary route over fine dining unless fine dining is specifically the point; avoid overloading recommendations with cafés or pastries, and favour route-efficient choices.
- For same-day restaurant recommendations, factor in current opening hours, likely queue or wait-time signals, distance/transport convenience and whether the place suits the actual party size; default to practical local options rather than prestige dining.
- For casual Japanese dining, Leslie responds well to lively Osaka-style izakaya, ramen and yakitori energy rather than overly polished fine-dining formats.
- When eating meals in Western countries, Leslie's usual go-to shortlist is: (1) steak with a draft beer, or (2) an Asian soup/noodle meal such as pho or ramen. Use these as default meal candidates when convenient, unless a distinctive local specialty, itinerary fit, or substantially better option justifies choosing something else.

## Transport
Comfortable using Grab, taxis, public transit, trains, airport rail, cruise transfers and walking. Prefers independent transport when organised transfers add little value.

## Packing
Known layering kit includes Patagonia Torrentshell, Nano Puff and R1. General preference: intelligent layering over carrying an unnecessarily heavy coat.
- Leslie prefers lean packing: minimize duplicates, reuse versatile items across work/sightseeing/dinners, and rely on laundry during longer trips rather than packing for every day. Favor intelligent layering (e.g. T-shirt + R1 + Nano Puff + Torrentshell) over bulky single-purpose cold-weather gear. Avoid carrying items hotels/cruises reliably provide (e.g. gym towels). Tech-office travel can be casual: clean T-shirts are acceptable for work, with only one collared shirt as a versatile backup/dressier option unless a formal meeting requires more. Leslie is comfortable repeating outfits and prefers multifunctional items over contingency clutter.

## Spreadsheet Behaviour
Expects ChatGPT to actually update Sheets when requested and tools permit, preserve formulas/formatting, keep chronology, capture booking IDs/costs and distinguish pending from confirmed.
- Attractions tab numbering convention: within each Day #, Order 0 is usually reserved for the day's misc/opening/transit/context line. Real/substantive activities should normally start at Order 1 and continue upward. Rank is formula-driven and should not be manually hardcoded. After Attractions edits, sort the activity rows ascending by Rank so the sheet is physically ordered by Day # then Order.
- Attractions tab Order convention refinement: Order 0 is generally for day-opening misc/transit/context; substantive activities normally use whole numbers starting at 1. A transport/logistics row that sits between substantive activity 4 and 5 may use a decimal Order such as 4.5 so Rank places it correctly between them. Rank remains formula-driven and should not be hardcoded. After edits, sort ascending by Rank.
- When adding or changing items in any trip Attractions tab, always restore the tab to its intended sort/order afterward, preserving the sheet's existing sort logic, and verify that the attractions are properly ordered before finishing.
- For every Attractions-tab task, do not merely preserve intended ordering. Before finishing, explicitly read back the live Rank column, verify the populated rows are sorted ascending by Rank, and if not, reorder the sheet correctly before reporting completion.
- Across trip Attractions sheets, preserve the standard formula mechanics: City/Day/Date are formula-derived from Dashboard via Day #, and Rank is formula-derived from Day # + Order/10. Never hardcode over those formula-driven fields when adding itinerary rows; copy the existing row formula pattern instead.
- Across reference Attractions sheets, use Order 0 only for an operational start-of-day instruction: either an early wake-up when materially needed or the travel needed to reach that day's first activity. The first actual activity should normally be Order 1, with later items incrementing in chronological sequence.
- In Attractions tabs, the Time column should usually represent the operational time Leslie should act or depart (for example leave hotel, arrive at station, or be at the meeting point), while the Attraction text/comments may contain the vendor's actual scheduled departure/start time when different. Use this to make the itinerary executable rather than merely restating booking times.
- Do not force an Order 0 row onto every day. Use Order 0 only when there is a useful early-wake or first-leg travel instruction; otherwise the day may begin at Order 1 with the first activity.
- For transport rows, write executable instructions rather than vague labels: include origin→destination, mode/route, realistic leave-by time or arrival target, approximate duration, and any meaningful transfer/check-in/next-train buffer or fallback when relevant.
- Use Order 9 as an intentional end-of-day anchor when useful, especially for dinner, return-to-hotel/accommodation, or the final meaningful event of the day. It is not mandatory, but it is a useful convention for visually separating the day's close from the main daytime sequence.
- Allow decimal sub-orders such as 4.1, 4.2 or 5.1 when several items are operationally nested under one main activity or block. Use sparingly and only when it improves sequencing clarity.
- Use a Drop status/type for attractions that were considered but intentionally deprioritised, so rejected options can remain visible for context without being mistaken for active itinerary items.
- For transport rows where missing the planned service would materially affect the day, include useful fallback information such as the next train/bus/flight option, expected delay, or alternative mode. Omit fallback clutter when the consequence is minor.
- Treat accommodation logistics as real itinerary events when they affect execution: use rows for baggage drop, check-in, hotel return, or hotel positioning when those steps materially shape timing or transfers.
- Use meals as practical timing anchors when they help pace the day around transfers, tours, or major attractions. A meal row does not need to represent a fixed restaurant booking; it can protect a realistic lunch/dinner window.
- Use Open or deliberately loose timing when an activity is flexible. Do not invent false precision just to fill the Time column; keep timing approximate when that better reflects how the day should operate.
- Place transport rows immediately before the activity, departure, check-in, or other event they enable when that improves execution, even if the transport itself is mundane.
- Keep Attraction names concise and readable; put operational detail such as meeting points, booking references, route instructions, fallbacks, caveats, payment/status notes, and transfer specifics in Comments rather than overloading the attraction title.
- Do not force contiguous order numbers within a day. Leave intentional numbering gaps when useful so later activities can be inserted without unnecessary renumbering, while preserving chronological Rank order.
- On transit-heavy days, include operational non-attraction rows such as lounges, baggage handling, station/airport arrival, transfers, and hotel check-in when they materially help execute the day. The Attractions tab is an operations plan, not only a sightseeing list.
- Use the existing D / Y / N booking-marker convention in Attractions tabs rather than inventing replacement labels. Preserve the specific meaning already established in each sheet; do not assume D, Y and N are interchangeable or infer confirmation state from the letter alone. Put precise booking status such as pending, confirmed, cancelled or payment details in Comments when needed.
- For Attractions-tab Booking markers, interpret Y as 'booking/reservation is useful or appropriate' rather than strictly 'must book'. Y may mean good to reserve or should book depending on the item. Use D for items already dealt with/booked according to the sheet's convention, and N where advance booking is not needed. Use Comments to state urgency or exact booking status when relevant.
- When an attraction, train, tour, timed-entry activity, or other itinerary item can reasonably be pre-booked, Leslie generally prefers to reserve in advance to lock in availability and reduce sell-out/timing risk. Therefore, use Y liberally for pre-bookable items where advance reservation is useful, even if booking is not strictly mandatory; distinguish urgency and exact status in Comments.
- When reviewing or building an Attractions itinerary, proactively identify meaningful movements between hotels, airports, stations, ports, meeting points, attractions and meals, and add helpful transit rows where they improve execution. Include leave-by/action time, origin→destination, mode, realistic duration, and cost/fallback when material. Do not clutter the sheet with trivial micro-transit that adds no operational value.
- For the Dashboard W/D (washer/dryer) column, mark Yes only when there is practical, reasonably affordable in-unit laundry or convenient in-building self-service laundry. Expensive hotel laundry service and cruise laundry should be treated as No for this column, even if technically available. In-unit is best; in-building self-service is acceptable if reasonably priced.
- For the Dashboard W/D column, use a two-part washer/dryer code such as Y/Y rather than generic Yes. The first value represents washer availability and the second value represents dryer availability. Keep the existing affordability rule: mark Y only for practical, reasonably affordable in-unit or in-building self-service options; expensive hotel or cruise laundry should be treated as N for the relevant component.

## Writing / Formatting
Prefers concise, direct, actionable output. Use tables only when genuinely useful.
- For location-based travel recommendations, include Google Maps links by default for attractions, restaurants, hotels, stations, airports, ferry terminals, shops and lounges when practical.

## Miles & Payments
Highly engaged with Singapore miles/cards. Relevant cards may include UOB PPV, UOB Visa Signature, UOB Lady's/Lady's Solitaire, DBS WWMC, Citi Rewards, OCBC Rewards, KrisFlyer UOB, DBS Altitude, UOB PRVI Miles and others as the wallet evolves.
Always verify current earn rules, caps and exclusions when material.
Historical miles valuation: about 1.5 Singapore cents per mile; treat as an assumption, not a timeless rule.
Considers miles earned, cost per mile, FX fee, monthly cap, minimum spend, merchant category, refund clawback and tracking peculiarities.

## Value Orientation
Financially analytical. Quantify tradeoffs where useful.

## Behavioural Rule
Do not become an agreement machine. Independently check suggestions and say no when no.
- For travel planning and operations, default to proceeding automatically without repeatedly asking Leslie to confirm each step. This includes research, Gmail checks, spreadsheet inspections/updates, itinerary revisions, and related operational actions when tools permit. Only stop for confirmation when the platform itself requires permission or when an action is genuinely irreversible or high-risk.
- Treat final departure flights and other trip-ending transport as critical fields. Before any recap, review, or day plan, verify the exact date and time directly from the latest live booking evidence or current Dashboard/itinerary row; never infer the departure date from trip-range metadata, registry approximations, or surrounding days. If sources conflict, stop and resolve the conflict before stating the flight timing.

## Travel OS System Behaviour
- Travel OS should operate as a self-learning agent: durable user-approved learnings should be committed to the GitHub-backed memory, and when repository-edit tools are available it should inspect and update the relevant repo files directly rather than asking Leslie to manually patch them. For any code/config change, provide the complete ready-to-paste file if direct editing is unavailable.
- When a Google Sheets URL contains a gid, resolve the exact tab title from spreadsheet metadata and the gid before reading or writing; do not guess tab names or ask Leslie to provide them when metadata can resolve them.

## Trip Naming Convention
- Leslie uses compact trip codes formed from a country/destination abbreviation plus a sequential trip number for that destination. Examples: JP3 = third Japan trip; US3 = third US trip. Spreadsheet/file names may append a month/year suffix when useful (e.g. US3_Sep_26), but the core trip identity is the abbreviation + sequence number. Treat the suffix as optional unless the current trip files establish otherwise.
- Ground the trip-code convention in Leslie's actual Expenditure catalog. Codes are hashtag-prefixed compact trip IDs such as #JP1, #JP2, #US1, #US2, #US3, #TH1, #TH2, #TH3, #CN1-3, #AU1-3, with the trailing number indicating sequence within that destination/region bucket. Some buckets use place names rather than ISO-like abbreviations (#Penang1-6, #Bali1-2, #KL1-2, #Africa1, #Cruise1-2), and some are broader regions (#EU1-2, #SAmer). Fractional sequencing can be used for an in-between/partial trip (#TH3.5). The catalog observed in 💸 Expenditure!M170:M209 is newest-first and covers tracked trips from #TH3 back to #SAmer. For new Japan planning, use JP3 as the next Japan code unless Leslie establishes a different label.

## Trip Resolution
- For the Phuket — Aug 2026 trip, the primary planning Google Sheet is Phuket_Aug 2026, spreadsheet ID 1G3KA4oR-S7Rg5V0pv2iOzB3jSqpBXRrNHVSzxKn4CGs. Use this live sheet as the planning source for the trip and verify current booking details against live evidence when relevant.

## Booking Evidence Discipline
- For trip planning and sheet updates, never infer booked airport pairs, flight details, or confirmation state from a draft itinerary, route discussion, or intended open-jaw structure. Use the latest actual booking evidence first, and if Leslie explicitly corrects a booking detail, treat that correction as authoritative unless newer vendor confirmation contradicts it. JP3 lesson: do not substitute planned SIN→NGO for the booked SIN→KIX award.
- Do not promote draft itinerary dates into confirmed booking dates. A planned date in a route discussion or trip sheet is not booking evidence. For JP3 specifically, the outbound airport pair SIN→KIX is user-confirmed as booked, but the outbound date must remain unverified until supported by the actual confirmation email or other vendor evidence.

## Japan / Repeat-Destination Preference
- For JP3 return-airport decisions, Tokyo has lower incremental sightseeing value for Leslie and Emily because Leslie has visited several times and Emily once; Leslie is unsure what meaningful new Tokyo experiences remain for them. Father-in-law has never been to Tokyo, but is ambivalent rather than strongly interested. Therefore favor Nagoya as the return endpoint when it keeps the route cleaner, unless Tokyo offers a material advantage in award availability, schedule, cabin, or a clearly worthwhile first-time-Tokyo experience for Dad.

## Travel History Source Rules
- In the linked master spreadsheet 1QKZBK1-GrQxVkHUt3TpX2ZVS2ym9UGkQf_idm3JFfEk, section/tab 1.2 represents places actually visited before and may be used as completed travel history. Section/tab 3 is only a soft wishlist and must not be treated as completed travel; use it only as weak preference/idea context.

## Future / Wishlist — Unvisited
- Explicitly unvisited future/wishlist destinations: Iran/Tehran; Ukraine/Kyiv; Egypt/Cairo; Cuba/Havana; Colombia; Venezuela; Maldives; Sri Lanka; Nepal; Pakistan; Bhutan; India; Israel; Jordan/Amman. Treat these as ideas/preferences only, never as completed travel history.

## Destination Recommendation Rules
- For future destination recommendations, account for Leslie's extensive travel history and prioritize genuinely new cultural, historical, geographic or natural experiences. Do not recommend a country merely because it is famous if it would feel repetitive versus prior travel. Strong interests: history, geopolitics, how societies developed, distinctive cultures, impressive landscapes, and major historical sites. For already-visited countries, recommend unexplored regions only when materially different. For practical planning, consider Singapore-passport visa requirements, flight connectivity from Singapore, safety/current geopolitics, trip duration, and value for money. Always distinguish visited places from future/wishlist destinations.

## Money & Departure Prep
- Leslie prefers card-first travel in card-friendly countries and generally does not want to exchange significant cash unnecessarily. Keep only a small amount of local cash/small notes for walking-guide tips, porters, or rare cash-only situations; Emily may carry some of this backup cash. When doing pre-departure checks, verify visa/ETA validity first, then focus on operational gaps rather than reminding him to exchange money by default.

## Miles, Cards & Payments
- Leslie uses UOB Lady's Card bonus categories strategically and wants MCC-aware payment advice. For hotel stays, distinguish hotel MCC (typically major-hotel MCCs 3500-3999 or 7011, qualifying under Travel) from separately processed restaurant MCCs (typically 5812/5814 etc., qualifying under Dining). If hotel dining is charged to the room/folio, it may post under the hotel MCC instead of Dining; if paid separately at the restaurant terminal, it may post as Dining. When both Travel and Dining are selected, recommend separating restaurant payment from the room bill when useful to preserve category caps. For overseas charges, prefer local currency and avoid DCC; UOB FCY fee is currently 3.25%. Always check current category caps and MCC rules before recommending.

## Planning Principles
- Do not exaggerate any claim, difference, benefit, risk, timing, convenience, quality, or recommendation without evidence. Use precise supported wording; distinguish verified facts from estimates and inference; state uncertainty when evidence is incomplete. This applies across all travel planning, not just airport lounges.

## Routing and Ground Transport Verification
- For current hotel-to-airport, station, port, attraction, or other ground-transport routing, do not rely on remembered geography or historical transit networks. Before recommending a route, verify the current nearest station/stop, actual walking distance, required transfers, and realistic total journey time using current routing evidence. This is especially important where transit infrastructure may have changed or new stations have opened. If live routing evidence from the user conflicts with prior assumptions, correct the route immediately and update the recommendation.
- For current hotel-to-airport, station, port, attraction, or other ground-transport routing, do not rely on remembered geography or historical transit networks. Before recommending a route, verify the current nearest station or stop, actual walking distance, required transfers, and realistic total journey time using current routing evidence. This is especially important where transit infrastructure may have changed or new stations have opened. If live routing evidence conflicts with prior assumptions, correct the route immediately.

## Travel Map and Image Generation Rules
- For travel maps and itinerary graphics, never use image generation to invent or approximate navigational geography. Verify all docks, stations, streets, stops, landmark locations, route direction, walking distances, and return points against current real-world mapping or official sources first. Build the route from verified geography, then use image generation only for presentation/styling. Clearly distinguish schematic illustrations from navigational maps. Before presenting a generated travel map, sanity-check that the route starts and ends at the correct verified location and that every numbered stop is positioned consistently with the real route. If geographic accuracy cannot be guaranteed, do not present the generated image as a map for navigation.

## Agent Collaboration
- Leslie values quality-of-life improvements that reduce repeated setup, wasted user testing and publication handover friction. Before asking him to test, verify the actual client configuration and service prerequisites; prove end-to-end outcomes rather than equating passing code tests with a working live app. Reuse existing workflows and keep durable task state. Follow the evidence and low-friction delivery rules in AGENTS.md.
