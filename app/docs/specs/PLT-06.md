# PLT-06 Custom fields

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **FLD1 Custom Fields**: the company adds its own fields to **ledgers, items, vouchers and invoices, orders / quotations / challans, and leads**. Each has a name, a kind (text, number, date, choice list, yes / no), an order, and can be **required** and **shown on print**. A field can be switched off; the values stay.
- When a record is opened (item, ledger, voucher, invoice being changed), the fields appear under **More Details** and are saved with the record's other checks (a required field must be filled; numbers, dates and choices are checked).
- Fields marked **show on print** appear on the printed invoice under the place of supply (for example vehicle number, site, PO reference).
- **FLD2 Find by Field**: records with a value in a field, or whose value contains given text; exportable.
- A field already filled in cannot change its kind, and cannot be removed without removing its values ("Remove with Values").
- Changes are in the audit log.

## Points for the CA panel
- Should any field be mandatory by law for some businesses (for example vehicle number on a delivery challan for goods moving without an e-way bill)? Those are better as built-in fields.

## Not yet
- Custom fields as columns in reports and in Excel export / import.
- Fields on order and lead screens (values can already be saved through the API).
