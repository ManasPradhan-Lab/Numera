# SUB-03 Recurring billing runs (Sales › Subscriptions: SBR1 Billing Run, SBI1 Subscription Invoices)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- **Preview** first: every invoice due up to a chosen date (at most a month ahead), with its lines, renewals and totals. Nothing is posted.
- **Raise Invoices** makes a GST sales invoice per customer and date (all its subscriptions together) or one per subscription period (setting). The invoice is a normal Numera sales invoice: its own number series, place of supply, e-invoice, approval rules and lock date apply. Line text: plan, units, period, "part period" when not a full one, subscription number. One customer PO goes on the invoice when it covers one subscription.
- A period's amount = price for the period × days of the period the line runs ÷ days in the full period. Setup fees go on the first bill; coupons as a discount %.
- A term that renews is extended before its next period is billed; the next bill uses the raised price. A term that does not renew stops billing at its end and the subscription shows Expired.
- A failure (for example a locked period) stops only that customer's subscriptions in the run; it is listed and tried again next run. Nothing is billed twice: each period is recorded against its invoice.
- **Automatic**: every hour, for companies with the setting on, as the chosen user or the person who made the subscription. Past runs are listed with who ran them.
