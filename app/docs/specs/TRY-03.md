# TRY-03 Letters of credit and bank guarantees (screen LG01 LCs and Guarantees, Finance > Treasury)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Kind (LC or bank guarantee), bank, number (unique per kind), beneficiary, party in the books, purpose, amount and currency, issue date, expiry, claim period end, margin % and bank commission.
- On issue: payment voucher Dr Margin Money with Banks (Deposits, asset), Dr Bank Charges, Cr bank.
- Closing: expired, utilised (LC paid) or returned: receipt voucher Dr bank / Cr Margin Money (the margin comes back).
- Invoked: journal Dr Guarantees Invoked (expense) for the amount paid, Cr Margin Money up to the margin, Cr bank for the rest; any margin left over goes back to the bank.
- The list shows days left and flags those expiring within 30 days; they also show on the treasury summary.

## Points for the CA panel
- Open LCs and guarantees are contingent liabilities (Schedule III note); the note to accounts is not yet drawn from here.
- Commission for a guarantee running past the year end is expensed at once, not spread over the period.
