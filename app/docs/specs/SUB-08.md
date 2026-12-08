# SUB-08 Revenue recognition (Sales › Subscriptions: SRV1 Revenue Recognition)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- Under Ind AS 115 a subscription is a service satisfied over time: income belongs to the days of the service period, not the invoice date.
- Switched on in settings, which creates the liability ledger **Income Received in Advance** (current liabilities).
- For each month end Numera works out, line by line, the part of each subscription invoice for days after that month end (amount × days after ÷ days in the period, before GST). A month-end **true-up journal** moves the change since the last posting: Dr income / Cr Income Received in Advance (or the reverse when it falls).
- Months are posted in order; a month, or an earlier one, cannot be posted twice. Cancelling the journal frees the month.
- The screen shows the deferred balance by subscription, a waterfall of when it will be earned (next 12 months), and invoices not yet raised for periods already served (unbilled).
