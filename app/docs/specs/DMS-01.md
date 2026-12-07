# DMS-01 Dealer ordering (screens DLR1 Dealers, DLO1 Dealer Orders, Sales > Dealers; dealer page #/dealer/<link>)
_Written from the rules as built and tested, 7 Dec 2026. Built from standard practice; to be matched to the earlier Fundflo notes once Manas shares them. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A dealer is a customer ledger (Sundry Debtors) set up as distributor, dealer or retailer, optionally under a distributor, with territory, salesman and a minimum order value. Credit limit and credit days stay on the ledger.
- The dealer gets a private link (180 days by default, can be withdrawn; only a hash of it is stored). On it they see their balance, credit left and overdue amount, order items at their own price list rates, see recent orders, report sales and claim schemes. No sign-in.
- Orders also come from salesmen on visits and from the office. Each order is priced from the dealer's price list (then default list, then item rate) and checked: over credit limit (balance + earlier orders waiting + this order), overdue bills, dealer on hold. The minimum order is enforced.
- Approving makes a sales order. An order that fails the check can only be approved by the owner with Allow; the reason is kept on the order. Reject and cancel need a reason. At most 10 link orders an hour per dealer.

## Not covered yet
- Sending a dealer's order on to their distributor (orders are with us); dealer-wise schemes applied as free goods on the order are shown from the existing Schemes (SC01) only.
