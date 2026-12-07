# PLT-32 Approval limits for POs, payments and expenses, decided from the phone

_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel._

- **Approval Rules (AQR1)**: for purchase orders, sales orders, purchase bills, payments, invoices with a discount and now **expense claims**, a rule says from what amount approval is needed, who approves (a role, a named person, **the employee's manager** for claims, or the owner) and how many different people must approve (1 to 3).
- **Amount bands**: the rule with the highest amount an entry reaches decides. Example: payments from ₹10,000 by the accountant, from ₹1,00,000 by the owner.
- A held payment or bill stays outside the books (optional) until approved; a held order cannot be received or billed; a held expense claim cannot be booked. Rejecting needs a reason: the voucher or order is cancelled, the claim goes back to the employee as Rejected with the reason.
- Nobody approves their own entry, and nobody approves the same entry twice. The owner can always decide.
- **Phone (#/m › Approve)**: every entry the person can decide, with party, amount, who asked and when; a tap shows what it holds (ledger lines, items with quantity and rate, claim lines with dates and the bills photographed by the employee) and the decisions so far. Approve or Reject (with reason) from there. Managers with the employee login see their team's claims here.
- New entries to approve and decisions are sent as phone notifications.
- **Stand-in Approvers (AQD1)**: while an approver is away, another user decides for them between two dates. Anyone can name a stand-in for themselves; the owner can do it for anyone. Overlapping dates for the same approver are refused. The decision is recorded as "Name for Approver".
- **Escalation**: an entry waiting longer than the company's limit (Company Settings › Approvals › Escalate after, default 24 hours; 0 = never) is marked Escalated and the owner is told on the phone, once. Checked every hour.
- Every rule, stand-in, decision and escalation is in the edit log.

## Points for the CA panel
- Should a stand-in be prevented from approving entries above a cap of their own?
