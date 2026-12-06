# PLT-15 Global search

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- The search box in the top bar (Ctrl K) finds screens by code or name, as before. From two characters on, it also finds records of the company. Results are grouped:
  - **Ledgers**: by name, alias, GSTIN or PAN. Opens the ledger account (LR01).
  - **Items**: by name, item code, or HSN/SAC from the start. Opens Items (IT01).
  - **Vouchers and invoices**: by voucher number, the party's bill or reference number, or an exact amount. Commas are allowed, so 5,900 finds an invoice of ₹5,900, or a voucher with a line of that amount. An invoice opens its print view; other vouchers open in their entry screen.
  - **Orders and challans**: quotations, orders, challans, goods receipts and rejections, by number.
  - **GST notices**: by reference, form or subject.
- Arrow keys move through the results and Enter opens the selected one. A screen code typed in full still opens that screen at once.
- Results only come from the company that is open. Search text is treated as plain text, never as a query.

## Points for the CA panel
- Should search also find vouchers by party name and by narration?

## Not yet
- Searching inside narrations, item descriptions and attached documents.
- Recent searches.
