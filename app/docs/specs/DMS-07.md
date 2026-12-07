# DMS-07 Dealer returns (screen DRT1 Dealer Returns; "Send Goods Back" on the dealer's link)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel._

## What it does
- The dealer asks on their link, or the office notes it: items, quantity and reason (damaged, expired, excess, wrong item, quality). Up to 10 an hour come from a link.
- The office approves or rejects it; a rejection needs a reason, which the dealer sees.
- Make Credit Notes: Numera looks at the dealer's posted sales invoices for those items, newest first. It uses only invoice lines that still have quantity not returned. It skips invoices past the last date for a GST credit note (30 November after the end of the invoice's financial year, section 34 CGST Act). It then makes one sales return (credit note) per invoice through the normal Sales Return, at the original rate, discount and GST, with stock coming back.
- If more is asked back than was billed and is still open, nothing is made, and the office is told which items are short. The credit notes made are listed on the return and shown to the dealer.

## Not covered yet
- Quality inspection on receipt before credit; a scrap or destroy option without stock coming back; claims for transit damage from the transporter.
