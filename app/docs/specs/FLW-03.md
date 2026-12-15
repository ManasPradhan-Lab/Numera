# FLW-03 Voucher print (VP01 Voucher Print, Accounting > Vouchers)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Receipt, payment, journal, contra and reversing journal vouchers print on A4 with the company name, address, phone, e-mail and GSTIN; voucher title, number, date and reference.
- Receipt ("Received with thanks from") and Payment Voucher ("Paid to"): party name, address and GSTIN; amount in figures and in words; mode and instrument (cheque number and date, NEFT/RTGS/UPI reference) and the bank or cash ledger; each line with the bills settled (Against / Advance / On account / New ref., bill number, bill date, amount); narration; "Subject to realisation" on receipts by cheque; signature spaces (Receiver's signature on payments, Prepared by, Checked by, For the company / Authorised Signatory).
- Receipts and payments can print a party copy and an office copy on separate pages.
- Journals and contras print the lines with debit and credit totals and the amount in words.
- Cancelled vouchers print "CANCELLED"; optional vouchers say they are not in the books.
- From the voucher screen: "Save and Print", and "Print" on any saved voucher.
- API: GET /api/vouchers/:id/print.
- Why: Tally prints every voucher and payment advice; Zoho sends a payment receipt. Numera printed only invoices and orders.

## Points for the CA panel
- Is "Received with thanks" plus the bill list enough as a receipt for customers, or should a revenue stamp note be added for cash receipts above ₹5,000?
