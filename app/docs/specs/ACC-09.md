# ACC-09 Interest on overdue amounts

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New screen **Interest on Overdue (IN01)** under Reports, Outstanding, with two tabs.
- **From customers:** simple interest on each bill still open after its due date, at the customer's own yearly rate (new fields on Ledgers: "Interest on overdue % a year" and "Interest grace days") or the company rate (Company Settings, Accounting, "Interest on overdue bills % a year"; 0 means none). Days are counted from the day after the due date plus grace days, up to the date chosen, on a 365-day year.
- **To MSME suppliers:** for micro and small suppliers paid after the agreed days (at most 45; 15 if nothing is agreed), interest at **three times the RBI bank rate, compounded monthly**, from the day after that limit (MSMED Act section 16). The bank rate is a setting (6.25% from 5 December 2026). The screen notes that this interest is not an allowed expense for income tax (section 23).
- **Post Interest:** one click makes a journal for the party up to the chosen date. For a customer: Dr customer (a new bill "INT/date") and Cr "Interest on Late Payment Received" (Indirect Incomes). For an MSME supplier: Dr "Interest on Delayed MSME Payments" (Indirect Expenses) and Cr supplier. Missing ledgers are created. The same date cannot be posted twice for a party, and interest bills earn no further interest.
- Bill by bill detail, and export to Excel, CSV, JSON or PDF.

## Points for the CA panel
- Should GST be charged on interest billed to customers (it is a supply of the same nature as the principal supply)? Today it is posted without GST.
- Is interest on bills partly paid late (already settled) needed, or only on what is still open?

## Not yet
- Interest on amounts that were paid late and are already settled (only open bills are counted).
- Interest debit note with GST.
