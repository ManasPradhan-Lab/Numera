# GST-07 Composition scheme

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- A GSTIN is under composition when its registration type on GS01 is Composition. Everything below follows from that, per GSTIN.
- **Sales** are bills of supply: no tax is charged on any line, the item's GST rate is kept for reporting only (shown as "—" on the print), and the print carries "Composition taxable person, not eligible to collect tax on supplies".
- **Inter-state sales are refused** (section 10(2)(c)): the place of supply must be the dealer's own state.
- **Sales returns** of a bill of supply carry no tax either.
- **Purchases**: the supplier's GST is charged as on the bill, but no credit is taken. The tax goes into the purchase cost and the stock value (the same treatment as blocked credit), including tax on freight and other charges on the bill.
- **Reverse charge**: on items marked reverse charge, the dealer owes the tax at the normal rate. It is credited to "X Payable (RCM)" and, with no credit, also goes into cost.
- **CMP-08 (CMP1)**, for each quarter (April to June, July to September, October to December, January to March):
  - **Category and rate.** The category is set on CO01 Settings, and the rate follows rule 7:
    - Trader: 1% of the turnover of taxable supplies. Exempt and nil-rated sales are left out.
    - Manufacturer: 1% of the turnover in the state.
    - Restaurant: 5%.
    - Services under section 10(2A): 6%.
    - In each case the tax is split half CGST and half SGST.
  - **Turnover** is bills of supply less credit notes in the quarter. It includes freight and other charges billed. A line with a 0% item rate counts as exempt or nil-rated.
  - **Table 3** shows three rows:
    - Row 1: outward supplies, including exempt supplies, with the tax on turnover.
    - Row 2: inward supplies under reverse charge, net of debit notes.
    - Row 3: the total payable.
  - **Due date** is the 18th of the month after the quarter.
  - **Posting** makes one journal dated the last day of the quarter:
    - Dr Composition Tax (Indirect Expenses), because composition tax cannot be collected and is a cost.
    - Dr each "X Payable (RCM)".
    - Cr GST Payable for the cash to pay.
  - The quarter is then marked posted, and posting again is refused. Entries in the quarter made or changed afterwards are listed on GQ01 GST Checks.
- GSTR-1 and GSTR-3B are refused for a composition GSTIN, with a pointer to CMP-08.

## Points for the CA panel
- Traders: is "turnover of taxable supplies" right to exclude exempt and nil-rated sales, as rule 7 now reads? Should non-taxable supplies such as sale of land be handled separately?
- Should a composition dealer's purchase tax go to a separate "GST on purchases (no credit)" ledger rather than into the purchase account?
- Supplies under 10(2A) beside goods: should a dealer be able to set the category per item rather than per company?

## Not yet
- GSTR-4 annual return and the opening/closing ITC reversal on opting in or out (ITC-03 / ITC-01).
- Interest for late payment of CMP-08.
- Portal JSON for CMP-08 (filed online today; the screen gives the figures to key in).
- The ₹1.5 crore (₹75 lakh in special category states) turnover limit warning.
