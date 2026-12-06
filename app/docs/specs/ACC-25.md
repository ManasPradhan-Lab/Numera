# ACC-25 Books and trial balance

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Reports
- Day book (DB01): all vouchers for a period by date.
- Ledger (LR01): opening, entries with running balance, closing; foreign ledgers also in their currency.
- Trial balance (TB01): opening, debit, credit, closing per ledger, grouped; total debit equals total credit (tested).
All reports read one source (book_line view and trial_balance function), so figures agree everywhere. Excel (CSV) export and print on each.
