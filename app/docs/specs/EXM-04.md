# EXM-04 Advance Authorisation and EPCG (screen ADV1 Advance and EPCG Licences, Sales > Exports)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Licence: kind, number (unique), issue date, duty saved, export obligation, import period and obligation date.
- EPCG: obligation defaults to 6 x duty saved within 6 years, imports within 24 months. Advance Authorisation: obligation as on the licence, exports within 18 months, imports within 12 months.
- Duty-free imports are listed against the licence (date, BOE, item, value, duty saved); for Advance, duty saved adds up from them. Imports after the import period are refused.
- Exports count when a shipping bill is linked to the licence: FOB in rupees fills the obligation; % met, shortfall and days left are shown (due soon within 90 days, overdue after the date).
- Redeem is allowed only when the obligation is met; a licence can be marked lapsed.

## Points for the CA panel
- EPCG average export obligation (over and above past average) is not tracked.
- Duty plus interest payable on a shortfall is not worked out.
