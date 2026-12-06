# GST-05 ITC tracking and blocked credit

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Every item has an input tax credit type (IT01 Items): inputs, capital goods, input services, or blocked under section 17(5) (for example food and gifts, motor vehicles, works contracts for immovable property).
- On a purchase bill, the GST on a blocked item is not taken as credit: the purchase ledger and the item's stock value carry the tax as cost; only eligible tax goes to the input tax ledgers. A purchase return of such an item takes the same cost back out.
- Bills from composition dealers and unregistered suppliers carry no GST.
- GSTR-3B: table 4(A) shows all tax on purchase bills (blocked included), 4(B)(1) reverses the blocked part, 4(C) is the net. Set-off and the tie to the books use the net.
- ITC1 ITC Register, for any period: each purchase bill and debit note with eligible and blocked tax, whether the supplier has reported the bill in an uploaded GSTR-2B, and the payment position for bill-wise suppliers.
- Rule 37: a bill still unpaid more than 180 days after its date is flagged; the credit on the unpaid part is totalled as "to reverse" (credit can be re-availed when paid).
- Totals by credit type (inputs, capital goods, input services, blocked, to reverse) and filters for bills not in 2B, unpaid over 180 days and blocked. Exports to Excel (CSV).

## Points for the CA panel
- Blocked credit is set per item. Some 17(5) cases depend on use (a vehicle used for transport of goods is allowed). Should the purchase line allow overriding the item's setting?
- The Rule 37 amount is proportional to the unpaid share of the bill. Is that how you compute partial reversals?
- Credit on capital goods is taken in full on the bill. Should Numera track depreciation claimed on the tax portion (section 16(3))?

## Not yet
Posting the Rule 37 and Rule 42/43 reversal journals, re-availment on payment, common credit split for exempt supplies (Rule 42/43), ITC-04 job work, credit ledger balance check against the portal.
