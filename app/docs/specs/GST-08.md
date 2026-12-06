# GST-08 GSTR-9 annual return data

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

G901 shows the annual return's tables for a financial year and GSTIN, built with the same rules as the monthly returns. Exports to Excel (CSV).

## How each table is built
- **Table 4** (tax payable):
  - B2C (B2C large and others), B2B, exports with tax, SEZ with tax, deemed exports.
  - Inward supplies on reverse charge.
  - Credit notes on these, deducted.
  - 4N total.
- **Table 5** (no tax payable):
  - Exports and SEZ supplies without tax (LUT).
  - Exempt, nil-rated and non-GST supplies.
  - Credit notes on these.
  - 5N total.
- **Turnover** = 4N less reverse-charge inward supplies, plus 5N.
- **Table 6** (credit availed): 6A as availed in GSTR-3B (table 4A), and 6B split into inputs, capital goods and input services by each item's credit type. Blocked credit is shown as availed, under inputs, and reversed in Table 7, the same as in GSTR-3B. Reverse charge comes next, then 6O total and 6J, the difference from 6A.
- **Table 7** (reversed):
  - 7A Rule 37: bills unpaid after 180 days, as on the earlier of today and the year end.
  - 7E Section 17(5): blocked credit.
  - 7J net credit.
- **Table 8**: credit in the uploaded GSTR-2B files of the year (bills less supplier credit notes, credit available and not reverse charge), against 6B, and the difference. The screen shows how many months of 2B are uploaded.
- **Table 9**: tax payable by head (4N), how much of it the posted set-off journals settled, and the credit of each head used. Cash paid comes through GST Payable and the electronic cash ledger.
- **Table 17**: HSN summary of outward supplies (B2B and B2C together).
- **Table 18**: HSN summary of inward supplies (bills less debit notes).

## Points for the CA panel
- **Blocked credit.** Should it be shown in 6B and reversed in 7E (as now, matching GSTR-3B), or left out of 6B? Table 6 instructions allow either if consistent.
- **Table 9.** Should it show tax paid split by the head of credit used (IGST credit paying CGST and so on), as the return form does?
- **Tables 10 to 14.** Should these be worked out from the next year's April to November entries for this year? They cover amendments and credit taken in the next year.

## Not yet
- Tables 10 to 16 (next-year amendments, late fee, demands, composition and job-work details).
- GSTR-9C reconciliation with the audited accounts.
- The portal JSON for GSTR-9.
