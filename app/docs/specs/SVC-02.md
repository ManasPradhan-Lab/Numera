# SVC-02 Warranty registration and claims (screen WAR1 Warranty, Sales > Service)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Register from Sales: every serial sold on a posted sales invoice whose item carries warranty months (Items master) is registered from the invoice date: ends on sale date + months - 1 day, customer and invoice kept. Running it again registers only new sales.
- Add by hand: item, serial, customer, date sold or installed, months (from the item by default), for sales before Numera. One warranty per item and serial.
- State: active, ending soon (30 days), expired, void (needs a reason).
- Claims: service tickets on the serial while under warranty are warranty calls (no charge); claims and parts cost show on each warranty and by product in service analysis.
