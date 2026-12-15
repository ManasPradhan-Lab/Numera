# FLW-09 Receipt sent to the customer after saving (email or WhatsApp)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Receipt Voucher (RV01) has "Save and Send": it saves, opens the printed receipt (VP01) and the send box.
- On VP01 a posted receipt shows "Email or WhatsApp" (Alt+M): the email carries the receipt as a PDF (amount in figures and words, mode and cheque number, bills it settles, "subject to realisation" for cheques) and is logged; WhatsApp opens a message with the same words (or sends through the WhatsApp module when it is on).
- Only posted receipts can be sent; payment vouchers are refused.
- Why: Zoho and Vyapar send a payment receipt as soon as the payment is recorded; customers ask for it to close their own books.
