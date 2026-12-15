# FLW-15 Payslips by email
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Run Payroll (PY01), posted month: "Email Payslips" lists each employee with their email and net pay. Untick anyone, then send: each gets their own payslip PDF (earnings, deductions, net pay in words, PAN, UAN, last four digits of the bank account).
- Employees with no email are listed as skipped. Each send is logged (ML02) against the payslip, and failed sends can be sent again with the PDF.
- Only the owner and accountant can send.
- Why: Zoho Payroll and greytHR email payslips every month; Numera had WhatsApp only.
