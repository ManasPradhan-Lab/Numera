# SUB-04 Plan changes with proration (Sales › Subscriptions: SUB1 › Change Plans)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- A change gives the new set of plans and quantities and when it takes effect: **today**, **from the next period**, or **from the renewal**.
- Today, when the current period is already billed: for each plan that costs more, a **part-period invoice** for the extra × days left ÷ days in the period; for each plan that costs less or is dropped, a **GST credit note** (Numera's sales return against that invoice, section 34) for that share of the days left, by quantity on the original invoice line. A change cannot be back-dated into a billed period.
- From the next period or renewal: nothing is charged or credited now; the new lines start that day.
- Cancelling with credit gives a credit note for all billed days after the end. Credits already given are taken into account, so a day is never credited twice.
- Not in this version: refund of money (the credit stays on the customer's account), credits for tiered plans worked out by bands (taken in proportion).
