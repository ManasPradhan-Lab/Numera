# VPT-04 Queries and change requests (screens VQ01, VCR1; supplier Queries and My Details tabs)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A supplier raises a query (VQ/0001) about a payment, bill, order, TDS or other, with a reference; the buyer answers on VQ01; either side can close it. At most 20 open queries per supplier.
- Bank account, contact/address and MSME (type and Udyam number) changes are requests: nothing changes in the ledger until approved on VCR1. One pending request of each kind.
- A bank change needs account number (6-18 digits), IFSC, holder and a cancelled cheque or bank letter; only the owner or accountant can approve it, after which the account is saved on the supplier ledger (used for e-payments) and the cheque marked verified. The supplier sees only the last 4 digits.
- Every approval keeps the earlier details on the request and in the edit log.

## Not covered yet
- Penny-drop verification of the bank account through a bank API (needs a paid tie-up).
