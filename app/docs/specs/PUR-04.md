# PUR-04 Landed cost

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- LC01 Landed Cost adds freight, duty, clearing, loading or similar costs to the stock value of goods on one or more purchase bills. Numbered LC/YY-YY/0001.
- The cost is booked first on its own voucher (transporter's bill, payment or journal debiting an expense ledger such as Freight Inward). The landed cost entry can be linked to that voucher; it then cannot add more than the voucher's expense debits not yet used. It can also be left unlinked (for example when one cash payment covers several things).
- Split across the stock lines of the chosen bills by value of goods (taxable value), by quantity, or by amounts typed (which must add up to the cost).
- No accounting entry. The expense stays in the P&L where it was booked; closing stock rises by the part still in stock, which is the cost of purchase under AS 2 (purchase price, import duty, transport, handling).
- The extra value sits on the bill's stock movements (or on the goods receipt's, when the bill was made from a GRN) and survives the bill being re-valued from the GRN.
- While a landed cost entry is live, the purchase bill cannot be changed or cancelled, and the linked cost voucher cannot be changed or cancelled. Cancel the landed cost entry first.
- Not allowed on a bill dated in the locked period, since it would change locked closing stock. Cancelling follows the same rule.
- The cost is added from the bill date. Under weighted average every unit of the item, sold or not, takes the new average; goods already sold before the cost is added are not re-costed in earlier closing stock figures.

## Points for the CA panel
- GST paid on freight (GTA under reverse charge or forward charge) stays as input tax credit, not stock cost. Is that the treatment you expect?
- Should unlinked entries be allowed at all, or should Numera insist on a linked expense voucher so the books and stock cannot drift apart?

## Not yet
Freight and other charges typed on the purchase bill itself (with GST on them), import bill of entry with customs duty and IGST (PUR-05), a landed cost register report.
