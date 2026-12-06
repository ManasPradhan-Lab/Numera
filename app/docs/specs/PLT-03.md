# PLT-03 Approval workflows

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules (AQR1, owner only)
- What needs approval: **purchase order**, **sales order**, **purchase bill**, **payment**, or **sales invoice with a discount** of a given % or more.
- From what amount (₹, total of the document; for payments, the total paid).
- Who approves: a role (owner, accountant, sales, purchase, store) or one person; and how many **different** approvers are needed (1 to 3).
- Where several rules match, the one with the highest amount applies. The older "purchase orders above ₹ limit" company setting still works alongside.

## What happens to a held entry
- **Payment, purchase bill, discounted sales invoice**: saved with its number, but as an **optional voucher**: it is outside the books (ledgers, stock, GST returns, outstanding) until approved. Changing it keeps it held.
- **Purchase or sales order**: saved with approval "pending"; it cannot be received or billed (goods receipt, delivery, invoice from it) until approved.
- **Approve**: when the needed number of different approvers have approved, the voucher becomes regular (enters the books) or the order becomes approved.
- **Reject**: needs a reason; the entry is cancelled with "Rejected: reason".
- Nobody can approve their own entry or approve twice. The owner can always approve. Every decision is kept with name, time and note, and in the audit log.
- Waiting approvals show in the alerts bell of each approver (AQ01 lists them).

## Points for the CA panel
- A held payment keeps its voucher number while outside the books: number series may show a gap in the cash/bank book until approval. Acceptable?
- Should a purchase bill's input tax credit be claimed in the month of the bill even if approval comes later (the bill date does not change)?

## Not yet
- Approval by e-mail / WhatsApp link; reminders to approvers; time limits and escalation.
- Rules by branch, party or ledger; journal vouchers.
