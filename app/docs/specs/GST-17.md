# GST-17 e-way bill Part A and B

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **Which documents.** EW01 lists sales invoices (tax invoices, export invoices, bills of supply) and delivery challans in the period. A document needs an e-way bill when it carries goods (not only services) and its value with tax is above the limit. The limit is set on CO01 and defaults to ₹50,000.
- **Part A**, in the portal's layout:
  - Supply type outward and the reason. The default is supply, export for overseas buyers, or "others" for challans. Job work, own use, line sales and exhibition can be chosen.
  - Document type: invoice, bill of supply or challan. Document number and date.
  - From and to: GSTIN, name, address, place, PIN and state. Exports go to URP with PIN 999999.
  - Values and tax by head, and the goods lines (HSN, quantity, unit, taxable value, rates).
- **Part B** is the vehicle number for road. Rail, air and ship need the transport document number. Without a vehicle, a transporter ID (GSTIN or TRANSIN) can be given, so the transporter fills Part B.
- **Checks before issue**:
  - Company and party address, city and PIN.
  - The GSTIN check character.
  - HSN on goods.
  - Distance of 1 to 4000 km.
  - Vehicle number format, for example MH12AB1234 (temporary TR… numbers are accepted).
  - Either the vehicle or the transporter ID.
- **Practice mode** gives a 12-digit e-way bill number.
- **Validity** runs from when Part B is first given: one day per 200 km, or 20 km for over-dimensional cargo. It ends at midnight IST of the last day, and the first day ends at the midnight after the day of start. For example, 840 km from 10:00 on 6 December is valid until 23:59 on 10 December.
- **While an e-way bill is active**, the invoice cannot be changed or cancelled in the books, and the challan cannot be cancelled.
- **Cancelling** is allowed within 24 hours of generation, with a reason (duplicate, order cancelled, data entry mistake, others) and a remark.

## Points for the CA panel
- Intra-state limits differ by state (for example some states use ₹1 lakh within the state). Should the limit be per state rather than one company setting?
- Should purchases from unregistered suppliers and sales returns (inward movement) get e-way bills too?

## Not yet
- Live generation through a GST Suvidha Provider (paid, waiting for approval).
- Distance worked out from PIN codes (the portal does this).
- Consolidated e-way bills for many consignments in one vehicle.
- A lock on editing a challan while its e-way bill is active. Cancelling the challan is already blocked.
