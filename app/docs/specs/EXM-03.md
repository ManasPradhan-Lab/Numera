# EXM-03 Export proceeds and import payments: EDPMS and IDPMS (screen BRC1 Foreign Payments, Sales > Exports)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Export side: each shipping bill shows the amount due (the larger of invoice and FOB in foreign currency), received, still to come, realise-by date and EDPMS status.
- Enter Receipt: date, foreign currency amount, rupees credited, IRM number (required) and e-BRC number. More than is still to come is refused. When the full value is in, EDPMS closes.
- Extension: the date the AD bank extended realisation to (EDPMS status extension).
- Import side: each posted bill of entry with the supplier invoice value in foreign currency, pay-by date (BOE date + 6 months unless given) and payments with SWIFT reference. Overpaying is refused; IDPMS closes when fully paid.
- The bank receipt or payment itself is entered in Receipts or Payments as usual; this screen tracks it for the bank's reporting.

## Points for the CA panel
- Exchange difference on realisation is booked through the normal receipt entry, not here.
- Write-off of unrealised proceeds needs the AD bank's approval: only the status is kept.
