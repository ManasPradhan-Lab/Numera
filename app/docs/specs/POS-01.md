# POS-01 to POS-04 Counter billing, barcode scan, cash drawer and day-end, offline POS

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Counters and shifts
- A **counter** (POS2 setup) names the godown stock leaves from, the cash ledger of its drawer, and the bank ledgers that receive UPI and card money. The first counter is made with the company's Cash ledger, first bank account, first godown and a bill-wise ledger **Counter Customer (Walk-in)** under Sundry Debtors.
- A **shift** opens with the cash counted in the drawer (one open shift per counter). It is not an entry in the books: the cash is already in the Cash ledger.

## Bills (POS1)
- Scan a barcode (any unit's barcode), or type an item code or part of the name and press Enter; `3*code` adds 3. F9 saves, Esc clears.
- A bill is a **normal sales invoice** to the walk-in customer (or a chosen customer), with GST, stock and margin checks as usual, plus **one receipt voucher per way of payment** (cash to the drawer's cash ledger; UPI and card to their bank ledgers) set against the invoice.
- Cash given above the bill is change: only the bill amount goes into the books. UPI and card together cannot exceed the bill. A shortfall is allowed only for a chosen customer (on credit); a walk-in bill must be fully paid.

## Cash drawer and day-end (POS-03)
- Paid in / paid out during the shift, with a reason and the other ledger (for example an expense): a receipt or payment voucher in the drawer's cash ledger.
- **Shift (X) report** at any time; **day-end (Z) report** on closing: bills, sales, average bill, by mode (cash, UPI, card, credit), taxable value and GST, item-wise quantities, opening cash, paid in and out, cash expected.
- Closing counts notes and coins (₹500 to ₹1). Expected = opening + cash taken + paid in − paid out. A difference is booked by journal to **Cash Short and Excess** (indirect expenses); a difference over ₹100 needs a note.

## Offline (POS-04)
- The counter keeps the item catalogue (names, codes, barcodes, rates, stock) in the browser, so search and scanning work without the server.
- A bill saved while the server cannot be reached is kept in the browser with its own id and sent when the connection returns (or with the Send button). The server makes each such bill once, even if it is sent twice. Bill numbers are given when the bill reaches the server; the bill is dated the shift's date.

## Points for the CA panel
- Walk-in sales are B2C; invoices under ₹200 still get a full tax invoice here. Should small cash sales use a consolidated daily invoice (Rule 46 proviso) instead?
- Cash short and excess goes to an indirect expense ledger. Should a cashier-wise recovery ledger be offered instead?

## Not yet
- Receipt printer layout (80 mm) and cash drawer kick; weighing-scale barcodes with price inside.
- Returns at the counter (use a sales return / credit note for now).
- Desktop app with local database for long outages (EDN-03).
