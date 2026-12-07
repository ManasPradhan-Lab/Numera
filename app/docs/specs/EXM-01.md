# EXM-01 LUT and shipping bills (screen SB01 Shipping Bills and LUT, Sales > Exports)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Letter of Undertaking: one per financial year (ARN, filed on, valid 1 April to 31 March unless changed). Re-filing the same year replaces it. A note shows when the current year has none.
- Every posted export invoice (sales to an overseas or SEZ party) is listed with its currency value.
- Shipping bill: number, date (not before the invoice), 6-character port code (INNSA1), let export order date (not before the SB), FOB in foreign currency (defaults to the invoice value) and the customs exchange rate; FOB in rupees is worked out. One shipping bill per invoice and one number per port.
- Proceeds must be realised by the shipping bill date + 9 months (FEMA). The list shows what is still to come and whether it is open, due within 30 days, overdue or realised.
- Packing list (marks, description, qty, net and gross kg, size) and a certificate of origin note; the packing list prints on A4.
- Shipping bills can be tied to an Advance or EPCG licence (EXM-04).

## Points for the CA panel
- Shipping bill data is typed in; there is no ICEGATE download yet.
- Export invoices in rupees with no currency show FOB in INR.
