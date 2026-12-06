# ACC-12 Recurring journals and deferred revenue or expense

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New screen **Recurring and Deferred Entries (RE01)** under Accounting, Planning.
- **Recurring journal:** a balanced entry (journal, payment or receipt) posted on a day of the month (1 to 28) every month, quarter, half-year or year, from a start date, until an end date, a number of times, or until stopped. Typical uses: depreciation, rent or salary provisions, standing instructions.
- **Prepaid or advance spread:** an amount paid or received in advance, spread evenly over 2 to 120 months; the last month takes the rounding so the total is exact.
  - Prepaid expense: each month Dr the expense, Cr the prepaid asset ledger. The asset ledger must be an asset and the other an expense.
  - Income received in advance: each month Dr the advance liability ledger, Cr the income. The ledgers must be a liability and an income.
- Entries are made on their own every hour (and on demand with **Post Due Now**) as the person who set the schedule up, through the normal voucher rules: balanced, lock date, financial year, user rights. The schedule is checked against the same rules when it is saved. A failed entry is shown with its reason and tried again on the next run.
- Each schedule shows its entry, next date, how many are done, status (Active, Paused, Ended) and its last entries, which open with a click. Schedules can be paused, resumed or ended.

## Points for the CA panel
- Should deferrals follow days in each month (for example 31 or 30 days) rather than equal monthly amounts?
- Should a recurring journal be able to vary its amount (for example from a formula or the last actual)?

## Not yet
- Spreading by days, and deferrals created straight from a purchase bill or sales invoice line.
