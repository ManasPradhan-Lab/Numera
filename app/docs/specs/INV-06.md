# INV-06 Barcode

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Each unit of an item can carry its own barcode (for example the piece and the box of 10 have different barcodes). The item code also works as a barcode.
- Scanning (a scanner types the code and presses Enter) on sales invoices, purchase bills, quotations, orders, challans and goods receipts finds, in this order: a unit barcode (the line takes that unit), an item code, then a serial number (the line takes the item and ticks that serial). Scanning the same item again adds 1 to its line. A code that matches nothing is shown as not found; nothing is added.
- BL01 Barcode Labels prints Code 128 labels, three across on A4: item name, barcode, the code in text and, if wanted, the selling price for that unit. Labels use the unit's barcode, or the item code if there is none.
- The barcode drawing is checked in tests against a standard Code 128 encoder.

## Points for the CA panel
- Should the label show MRP (Legal Metrology rules for packaged goods) rather than our selling price? MRP is not yet a field on items.

## Not yet
EAN-13 and QR labels, label sizes for roll printers (50 x 25 mm), weighing-scale barcodes with price or weight inside.
