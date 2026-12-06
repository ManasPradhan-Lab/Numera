# PLT-18 Export to Excel, PDF, JSON and XML

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **Every report** with a period bar, and the GST, TDS, banking, ageing and compliance screens, has an **Export** menu: Excel (.xlsx), CSV, JSON, and PDF (through the print dialog, Save as PDF). The Excel file has a bold, frozen header row, amounts as numbers (brackets read as minus) in Indian digit grouping, and columns sized to fit.
- **Export Data (EXP1)** under Settings › Setup takes masters and vouchers out of Numera:
  - Ledgers (group, alias, GSTIN, PAN, state, opening balance Dr/Cr, bill-wise, credit days and limit, phone, email, address, city, PIN, MSME), Items (code, HSN/SAC, unit, GST rate, service, prices, reorder level, group, opening quantity, rate and godown), Account Groups, and Vouchers for a period (line by line).
  - Formats: Excel, CSV, JSON, and **Tally XML**.
- **Tally XML** can be imported into TallyPrime (Gateway of Tally › Import › Masters, then Transactions), so books kept in Numera can go to a CA who works in Tally:
  - All Masters: your own groups, ledgers (with GSTIN, PAN, address, credit period, bill-wise and opening balance; debit balances written as negative, the way Tally expects), units, stock groups and stock items (HSN, GST rate split into CGST, SGST/UTGST and IGST, and opening stock with value and rate).
  - Numera's Share Capital group is written as Tally's Capital Account. Services are not sent as stock items (Tally keeps services as ledgers).
  - Vouchers: date, voucher type (Sales, Purchase, Receipt, Payment, Contra, Journal, Credit Note, Debit Note), number, party, reference, narration and every ledger entry with Dr/Cr. Only posted vouchers.
  - The same file reads back into Numera through Import Data, so a company can also be moved between Numera accounts.
- Exports open only the company in use and follow the user's access.

## Points for the CA panel
- Should Tally voucher export carry item lines (inventory entries) as well, or are accounting entries enough for the CA's work?
- Which reports most need a formatted PDF (letterhead, signatures) rather than the print view?

## Not yet
- Inventory details in Tally voucher XML; bill-wise allocations of each voucher.
- Scheduled exports by email.
- A PDF made on the server with the company letterhead.
