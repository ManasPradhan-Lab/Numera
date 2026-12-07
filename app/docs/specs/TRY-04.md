# TRY-04 Deposits and investments (screen FD01 FDs and Investments, Finance > Treasury)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Kinds: fixed deposit, mutual fund, bond, shares, other. Each gets its own ledger (FDs under Deposits (Asset), the rest under Investments). Paid from a bank (payment voucher) or already in the books.
- Deposits: rate, maturity, interest added (cumulative, compounded monthly, quarterly, half-yearly or yearly, or simple) or paid out (monthly, quarterly, yearly: simple interest). Value today and at maturity are shown.
- Accrue interest up to a date (month or year end): journal Dr Interest Accrued on Deposits / Cr Interest on Deposits for the interest since the last accrual; once per period.
- Unit-based investments: units and NAV; value = units x NAV; NAV can be updated.
- Maturity, break or sale: receipt voucher Dr bank (received), Dr TDS Receivable (TDS cut), Cr the investment ledger (its book balance), Cr Interest Accrued (all accrued), and the rest to Interest on Deposits (deposits) or Profit / Loss on Sale of Investments.
- Lien marked against a loan or guarantee is noted.

## Points for the CA panel
- Current vs non-current investments and fair value (Ind AS 109 / AS 13) are not classified yet.
- Capital gains on mutual funds and shares (short / long term, grandfathering) are not worked out for income tax.
