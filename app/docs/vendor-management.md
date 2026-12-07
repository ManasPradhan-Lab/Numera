# Vendor management (Vendors menu)

Manas, 7 Dec 2026: the vendor portal is to be offered both inside Numera and as a service on its own. It starts inside Numera, under its own top-level **Vendors** menu.

## How the code is kept separable
- Server code: `server/src/vms/` (new features) plus the earlier vendor portal (`routes/vendorportal.ts`, `routes/vendors.ts`, `routes/sourcing.ts`).
- Own tables: `vms_*`, `supplier_*` (migrations 450-499), plus `vendor_*` from the earlier portal.
- **Only `server/src/vms/books.ts` talks to the books** (ledgers, vouchers, bills, payments). A standalone edition swaps this file for a light supplier master and a connector to the customer's ERP (Tally, SAP Business One, Zoho Books, Busy) so the same screens and supplier login work without Numera's accounting.
- Screens: `web/src/screens/vms.tsx` (Vendors menu) and the public supplier pages.

## Plan (from the benchmark, 61 features vs SAP Ariba, Coupa, Zycus, Procol, Kissflow, Zoho, Tally)
| ID | Feature |
|---|---|
| VMS-01 | Supplier registration and onboarding |
| VMS-02 | Supplier compliance and risk |
| VMS-03 | Invoice integration (PO flip, e-invoice import) |
| VMS-04 | Three-way match and payment hold |
| VMS-05 | Tenders |
| VMS-06 | Reverse e-auctions |
| VMS-07 | Payment runs |
| VMS-08 | Early-payment discounts |
| VMS-09 | Supplier performance |
| VMS-10 | Payables dashboard |
