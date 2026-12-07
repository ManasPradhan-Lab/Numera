# PUR-06 MSME 45-day payment tracking

## What it does
- **Supplier flag.** A supplier ledger (LD01) carries its MSME type (micro, small or medium) and Udyam number.
- **Payment limit.** A micro or small supplier must be paid within 15 days, or up to 45 days where there is a written agreement (MSMED Act s.15).
- **Payables Ageing (AR02).**
  - Marks MSME suppliers.
  - Shows each bill's limit.
  - Totals what is unpaid beyond the limit. Under the 45-day rule (old s.43B(h)), that amount is not deductible until it is paid.
- **Compliance Radar.** Warns 7 days before an MSME bill reaches its limit, and flags bills already past it.
- **Interest on Overdue (IN01).** Works out the interest owed on delayed MSME payments: three times the RBI bank rate, compounded monthly (s.16). It can post that interest as an expense.

## API
- `GET /api/reports/outstanding?side=payable`: msme, msmeLimit and msmeOver for each party, and totals.msmeOver.
- `GET /api/interest`.

## Tests
- acc.ageing
- interest
