# FLW-16 Pay GST from GSTR-3B
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- After the GSTR-3B set-off journal is posted (G3B1), a "Pay GST" button opens a Payment Voucher (PV01) with GST Payable debited by what is still owed on it (its credit balance) and the narration "GST paid for <period> (GSTIN …) by challan (PMT-06), CPIN: " for the challan number. The user picks the bank and saves.
- Nothing owed: it says so.
- Why: Tally and Zoho record the GST payment from the return; in Numera the user had to find GST Payable and work out the amount.
