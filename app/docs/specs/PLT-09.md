# PLT-09 Tally and Excel import

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- **Import Data (IMP1)** under Settings › Setup brings in masters and opening balances. It always shows a preview first: each row says Add, Set opening, Already there or Problem, with the reason. Nothing is saved until Import is pressed.
- **Ledgers from Excel (.xlsx) or CSV**: Name, Group, Alias, GSTIN, PAN, Opening Balance with Dr/Cr, Credit Days, Credit Limit, Bill-wise, Phone, Email, Address, City, PIN. Common column names (Ledger Name, Under, Party, Mobile, Pincode…) are recognised; a template can be downloaded. Words such as Debtors, Customers, Creditors, Suppliers, Bank and Capital Account are read as Numera's groups.
- **Items from Excel or CSV**: Name, Code, HSN/SAC, Unit, GST Rate, Service, Sale Rate, Purchase Rate, Reorder Level, Group, Opening Qty with Opening Rate or Opening Value, Godown. Units as people write them (Bags, Kg, Nos, Box, Ltr…) become GST unit codes (UQC); an unknown unit becomes OTH with a note. A code starting 99 is a service (SAC). The GST rate must be one of the notified rates. Item groups are created as needed.
- **Tally masters (XML)**: export from Tally with Gateway of Tally › Export › Masters, format XML. Groups of your own come across under Tally's groups, which match Numera's (Capital Account is Share Capital). Ledgers bring their group, alias, GSTIN, PAN, address, PIN, bill-wise flag, credit period and opening balance; Tally writes debit balances as negative, and this is reversed correctly. Stock items bring group, unit, HSN, IGST rate (as the GST rate) and opening stock with its value and godown. Tally's Profit & Loss A/c is left out. UTF-16 files, which Tally often writes, are read.
- A ledger or item already in Numera (same name) is left as it is. The one exception: a ledger whose opening balance is zero gets the opening from the file (Set opening), for example Cash.
- Each row is saved through the same checks as a hand-made entry (GSTIN and PAN format, PAN matching the GSTIN, PIN code, HSN, GST rate, lock date for opening stock). A row that is refused is reported and the rest still go in.
- The preview shows the opening difference that will remain (total of all opening debits less credits), which the Trial Balance shows until all ledgers are in.
- Every import is listed under Earlier Imports, and every record it adds or changes is in the audit trail.

## Points for the CA panel
- When a ledger already exists with a different opening balance, should the import offer to replace it, or keep it as it is (current rule)?
- Should vouchers (day book) from Tally also be imported for the current year, or only masters and opening balances?

## Not yet
- Tally vouchers and bill-wise opening details (pending bills).
- Busy and Vyapar exports.
- Undo of a whole import.
