# SRC-03 Rate contracts and vendor contracts (screens RCT1 Rate Contracts, VCN1 Vendor Contracts, Purchase > Sourcing)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Rate contract: number RC/0001 onwards, supplier, period, items with agreed rate (per base unit) and optional maximum quantity. Two active contracts with the same supplier cannot fix a rate for the same item in overlapping periods.
- Make Purchase Order from a contract: only while it is in force, at the agreed rates; refused past the maximum quantity (counting all purchase orders to that supplier for the item in the period).
- Bought above contract rate: purchase orders and purchase bills of a period from the contract supplier, for a contract item, at a rate per base unit above the rate in force; shows the extra paid.
- Contract rate lookup: GET /api/sourcing/contract-rate for a supplier, item and date.
- Vendor contract: supplier, what it is for, kind (supply, service, AMC, lease, job work, other), period, value, notice period, renews-itself flag, note. Status: in force; ending soon (within notice + 30 days); give notice now (within the notice period); expired.
- Renew: a new contract from the day after the old one ends (new end date and value), the old one marked renewed. End: marked ended.
