# WMS-02 Pack and dispatch scanning (screen PKD1 Pack and Dispatch, Inventory > Warehouse)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Scan into the open package: a unit barcode (counts the unit's factor, e.g. a box of 10), the item code or name, or a serial number (once only). Items not on the pick list, or beyond the quantity picked, are refused. The first scan opens package 1; closing a package (weight, size) makes the next scan open a new one.
- Mark packed: everything picked is packed and no package is open.
- Packing list: packages with items, quantities, serials, weights and sizes; printable.
- Confirm dispatch: vehicle or LR given, or taken from the Logistics trip the invoice went on.
