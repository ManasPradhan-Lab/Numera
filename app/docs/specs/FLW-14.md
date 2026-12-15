# FLW-14 Salary bank advice (letter and CSV)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Run Payroll (PY01), once the salary is posted: "Bank Advice" shows a letter to the bank: debit our account (the bank the salary was paid from) with the total, and credit each employee's account and IFSC with their net pay. Amount in words, signature line.
- "Download CSV for Bank Upload": serial, beneficiary name (the name on the bank account where saved), account number, IFSC, amount, narration "Salary <month> <code>", for the bank's bulk-payment upload.
- Employees with no account number or IFSC are named with their net pay so they are paid separately.
- Only the owner and accountant can see it.
- Why: Tally prints a salary payment advice and Zoho Payroll gives a bank transfer file; Numera had one lump payment only.

## Points for the CA panel
- Banks differ in CSV layout; this is the common fields. Bank-specific formats can be added.
