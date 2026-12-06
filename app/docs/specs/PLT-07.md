# PLT-07 Report builder (screen RB01, Reports > Custom)
_Written from the rules as built and tested, 6 Dec 2026._

## What it does
- Sources: ledger entries (each debit and credit of posted vouchers), invoices and bills, invoice lines (items), ledgers (with closing balance), items (with quantity in hand).
- Pick the columns (ticks), add filters (is, is not, contains, more or less than, on or before or after, blank or not), group by one or two columns (amounts are totalled and a Count is added), sort by any column ascending or descending.
- Run shows up to 5,000 rows with totals; Export gives a CSV; Print uses the landscape report print style.
- Save under a name to run again; a shared report is seen by every user of the company; only its owner (or the company owner) can delete it.

## Safety
- Only columns from fixed lists reach the SQL; every value typed by the user is a bind parameter. Unknown sources, columns or filter tests are refused, and numbers and dates are checked.
- Optional (memo) and cancelled vouchers are left out.

## Keyboard
- Ctrl+Enter runs the report; Enter moves through the fields; arrows and Enter open a saved report from the list.

## Not yet
- Charts from a report, scheduled email of a saved report, formulas between columns, sources for stock movements, payroll and fixed assets.
