# PLT-31 Move from Tally or Busy in one step

_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel._

- **Move from Tally or Busy (MIG1)** under Settings › Setup takes every exported file at once and shows one preview: masters to add, opening balances to set, vouchers by type and by month, the date range, the opening difference that will remain, and each problem with its reason. Nothing is saved until Bring In Everything is pressed.
- **Tally**: masters XML (Gateway of Tally › Export › Masters) and Day Book XML (Day Book › Export, format XML), or one Export Data XML holding both. **Busy**: account list, item list and day book exported to Excel (.xlsx) or CSV. Numera works out what each file holds from its contents.
- Order: masters first (same rules as Import Data, IMP1), then vouchers by date. Each voucher is saved through the same checks as a hand-made one (balanced, ledgers active, date inside a financial year and after the lock date) in its own transaction, so one bad voucher does not stop the rest.
- Voucher types: Sales, Purchase, Payment, Receipt, Contra, Journal, Credit Note and Debit Note (and types named after them, such as GST Sales) come in. Orders, delivery and receipt notes, stock journals, physical stock and memorandum vouchers are left out with a note; cancelled and optional vouchers are left out.
- Invoices come in as accounting entries: the party, sales or purchase ledger and tax ledgers from Tally's accounting allocations. Stock in old invoices is not replayed; opening stock at the start date carries the stock.
- Bill-wise details: New Ref, Agst Ref, Advance and On Account come across. A receipt or payment against a bill from before the start date (part of the opening balance) is kept On Account, and the result says so.
- The original voucher number is kept as the reference number and in the narration ("Tally Sales S-1"); Numera gives its own number in its series.
- Payments brought in are history: they are not held for approval.
- Every voucher is remembered by its Tally GUID (or type, number and date for Busy): running the same files again adds nothing twice.
- **Undo Vouchers** on an earlier move cancels every voucher it brought in (kept in the edit log); masters stay.

## Points for the CA panel
- Should vouchers keep their Tally numbers as Numera's numbers (needs a separate series per year), instead of Numera's own numbering with the Tally number as reference?
- Opening bill-wise details (pending bills at the start date) are not yet carried; is On Account acceptable for the first year?
