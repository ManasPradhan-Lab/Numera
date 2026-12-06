# INV-09 Stock valuation

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- Weighted average (default): cost of all receipts up to the date (opening + purchases) / their quantity.
- FIFO: the closing quantity is valued at the latest receipts.
- Last purchase rate and standard rate (the item's purchase rate) are also available.
- Issues (sales) carry no cost of their own; negative stock is shown at nil value and flagged.
- Opening stock is entered by item and godown at cost; the Stock-in-Hand opening balance follows the total.
- The P&L and balance sheet take closing stock from this valuation once items are in use; a value entered for that exact date (after a physical count) still wins.

## Screen
ST01 Stock Summary (with item stock ledger and opening stock).
