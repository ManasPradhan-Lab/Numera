# FLW-07 Place of supply suggested from the delivery address (Ship To)
_Written from the rules as built and tested, 15 Dec 2026 (flow research against Tally, Zoho, Busy and Odoo). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- On a sales invoice (SI01) and on quotations, orders and challans, choosing a Ship To address can show a short note under it with a "Use <state>" button. Nothing changes until the user presses it.
- Goods sent to the buyer (the address has no GSTIN, or a GSTIN with the buyer's own PAN): the suggestion is the state where the delivery ends, IGST Act s.10(1)(a).
- Goods sent to another business on the buyer's direction (the address has a GSTIN with a different PAN): the suggestion is the buyer's own state, s.10(1)(b) ("bill to, ship to").
- No note when the place of supply already matches.
- Why: Tally and Zoho leave the place of supply to the user; a Pune buyer's Goa site billed as intra-state is a common error that becomes a wrong CGST/SGST split.

## Points for the CA panel
- Goods only. For services (s.12) the recipient's registered location usually decides; the note does not look at whether the lines are services.
- Delivery to the buyer's own registration in another state (same PAN, different GSTIN) is a distinct person under GST: the note suggests the delivery state, but often the invoice should be raised on that GSTIN instead. Please confirm the wording.
