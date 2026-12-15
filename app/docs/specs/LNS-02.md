# LNS-02 Subsidy accounting (Finance › Loans and Subsidies: LSC1 Subsidy and Incentive Claims)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime, Zoho Books, Busy, Vyapar and subsidy consultants' trackers (see "Numera loans and subsidies benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Sanction posts Government Subsidy Receivable against other income, deferred government grants, the asset's cost or the expense it pays for; money received by receipt; a deferred capital grant released to income straight-line over the asset life; clawbacks paid back from the bank against deferred grants or a refund expense
- Treatments (Ind AS 20 / AS 12): other income on sanction; deferred income released over the asset life; reduce the asset cost; reduce the expense (interest subvention credits Interest on Borrowings).
- Receipts can come in parts; the claim is Received when the sanctioned amount is in.
- Release due = sanctioned ÷ life years × years since sanction, less what is already released.
- Clawback: the unreleased part comes out of deferred grants, the rest goes to Subsidy Refunded.

## Built to be sold on its own
All code is in server/src/lns/ with its own lns_* tables (migration 1550). It reaches the books only through server/src/lns/common.ts (ledgers, journals, receipts and payments through the voucher route, Treasury borrowings and their outstanding, booking a loan through the Treasury route).

## Not covered yet
- Scheme rules differ by state and change often: Numera records the sanction and its conditions as given, it does not decide eligibility.
- No filing on state subsidy portals or the CGTMSE portal; reference numbers are typed in.
