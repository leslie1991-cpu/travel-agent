# Travel Spreadsheet Operating Rules

## Principle
Every trip spreadsheet may differ. Inspect before editing. Never assume the current trip uses exactly the same schema as a previous trip.

## Editing Authorization
Follow the standing Sheets authorization in AGENTS.md: make necessary source-data edits within the active task without routine confirmation, verify the readback, and report the changed cells. Preserve newer edits and existing itinerary requirements. Honor later task-specific restrictions; destructive itinerary changes and publishing retain their separate approval requirements.

## Before Any Write
Read spreadsheet metadata, target tab, headers, nearby rows, formulas and validations where relevant. Determine formula-derived fields, manually entered fields, sorted/calculated fields and dropdown-controlled fields.

## Formula Preservation
If nearby rows contain formulas, copy/adapt the formula pattern. Never replace calculated cells with values just because the visible output looks correct.

## Example Known Pattern
One historical Attractions tab uses:
A City — formula
B Day — formula
C Date — formula
D Day # — manual
E Order — manual
F Rank — formula
G Booking — manual
H Time — manual
I Category — manual
J Attraction — manual
K Comments — manual
L Link — manual
M Cost — manual
N Travellers — manual

Historical Rank formula:
=if(E[row]="",999,D[row]+E[row]/10)

This is an EXAMPLE only. Confirm the actual current sheet.

## Booking State
If evidence is pending rather than confirmed, do not falsely mark it confirmed. Put the precise state in Comments when a binary booking field cannot represent it.

## Cost
Record cost according to the sheet's existing convention. Retain currency context in comments where formatting is ambiguous.

## Comments
For website-facing notes, follow the "no ai slop" rule in AGENTS.md: add only useful information beyond the booking card, preserve unique operational details, and keep English and Chinese consistent. The booking-record example below applies to source records, not a requirement to repeat them in itinerary display notes.

Use compact operational detail, e.g.:
Chilkoot Charters booking ABC123; 2 adults; US$400 total; paid; confirmation pending

## URLs
Use official vendor/product URL where practical.

## Verification
After writing, read back affected cells and check formulas, date, city, order, booking state, price and travellers.
