# TRY-01 Loans and credit limits (screen TL01 Loans and Limits, Finance > Treasury)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A borrowing is a term loan, cash credit, overdraft, working capital demand loan, vehicle loan or other. It has the lender, loan account number, sanctioned amount or limit, rate (fixed or floating), sanction date, security, renewal date and covenants.
- Its ledger is chosen or made: term loans under Secured Loans, cash credit and overdraft under Bank OD A/c, other borrowings under Unsecured Loans. One active borrowing per ledger.
- Term loans: tenure, moratorium (interest only) and repayment by EMI, equal principal plus interest, or bullet. The schedule is worked out monthly from the start date; the last instalment clears the balance.
- Disbursement: receipt voucher Dr bank / Cr loan, refused above the sanction.
- Instalment: payment voucher Dr loan (principal), Dr Interest on Borrowings (interest), Cr bank. Principal and interest default to the schedule row for that month; either can be typed. Principal above the outstanding is refused.
- Cash credit and overdraft: interest for a month = sum of daily debit balances x rate / 365, booked as a journal on the month end (Dr Interest on Borrowings / Cr the CC account). A month is booked once; that entry is left out when it is worked out again.
- List: outstanding from the books, unused limit, next instalment, interest this financial year, renewal due.
- Covenants: current ratio, quick ratio, debt-equity and interest coverage, "at least" or "at most", checked against Ratio Analysis (RA01) on the date: met, breached or no data.
- Summary: total borrowed, unused limits, LCs and guarantees open, investments, and what falls due in 30 days (EMIs, renewals within 60 days, LC/BG expiry, deposit maturity).

## Points for the CA panel
- Ind AS 109 / AS: processing fees are not spread over the loan (effective interest rate); confirm whether needed for this size.
- Current maturities of long-term debt (Schedule III: shown under short-term borrowings) are not yet split out on the balance sheet.
- Floating-rate changes: the schedule uses the present rate for all months.
