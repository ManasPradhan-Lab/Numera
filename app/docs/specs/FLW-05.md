# FLW-05 Receive Payment / Pay Bill from the invoice (IP01)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A posted sales invoice shows "Receive Payment"; a posted purchase bill shows "Pay Bill".
- It opens a Receipt (RV01) or Payment (PV01) voucher with the date today, the party line for the amount still pending on that bill marked "Against bill <number>" (the supplier's bill number for purchases), and the bank line: the bank printed on the invoice for receipts, left for the user to choose for payments. Narration "Received against …" / "Paid against bill …".
- An invoice already fully settled says so instead.
- After saving, "Save and Print" gives the receipt or payment advice (FLW-03).
- Why: Zoho's "Record Payment" on the invoice; in Numera the user had to open the receipt voucher and look up the bill.

## Points for the CA panel
- Part payments: the amount filled in is the full pending amount; the user changes it before saving.
