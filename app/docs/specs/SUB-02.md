# SUB-02 Subscriptions and contracts (Sales › Subscriptions: SUB1)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- A subscription is for one customer (a Sundry Debtors ledger) with one or more plans and add-ons of the same billing period, each with a quantity and an optional agreed price.
- **Billing**: in advance (on the first day of each period) or in arrears (the day after it ends); periods from the start date, or calendar periods (month, quarter Apr-Jun..., half-year Apr-Sep / Oct-Mar, year Apr-Mar) with the first part period charged by days.
- **Term**: a number of months (a whole number of periods), or till cancelled. At the end it renews on its own unless switched off; the agreed flat and per-unit prices rise by the **escalation %** at each renewal. **Notice days** show the last day to give notice.
- **Trial** from the plan (or none): status Trial until it ends; it can be converted early (billing from that day).
- **Pause** from a day after what is already billed; nothing is billed while paused. **Resume** restarts the periods from that day and extends the term by the days paused. The days before the pause must be billed first.
- **Cancel** now, at the end of the billed period, or at the end of the term, with a reason. If days after the end are already billed, the user must say whether to give a GST credit note for them (SUB-04). A future cancellation can be withdrawn.
- An AMC contract (Sales › Service) of the same customer can be linked.
- Every step is kept in the subscription's history (who, when, what).
