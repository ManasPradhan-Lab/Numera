# GST-13 GST data-quality check (GQ01)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

GQ01 GST Checks runs on any period and lists what would make GSTR-1 or GSTR-3B wrong, or get it rejected, before filing. Each check is marked "Fix before filing" or "Review", explains the fix, and each row opens the ledger, item, invoice or voucher. Nothing is changed by the check itself. Exports to Excel (CSV).

## Masters
- **Company GSTIN fails the check-character test** (fix): see GST-09.
- **Party GSTIN fails the check-character test** (fix): shows how many invoices this period carry it.
- **GST registration type does not fit the GSTIN** (review): a party with a GSTIN marked unregistered, consumer or overseas; or a party marked regular, composition, SEZ or deemed export with no GSTIN (its invoices fall into B2C).
- **Party without a state** (review): place of supply, and so CGST+SGST or IGST, depends on it. Parties with a GSTIN or a foreign currency are left out.
- **Items without HSN/SAC or with too few digits** (fix): fewer digits than the CO01 setting (4 up to ₹5 crore turnover, 6 above); services always need a 6-digit SAC.
- **Items without a GST rate** (review): such items are billed at nil tax.

## Entries in the period
- **Invoice lines with no HSN** (fix): they cannot go into the HSN summary.
- **Input credit on bills from suppliers with no GSTIN** (fix): credit needs a tax invoice carrying the supplier's GSTIN (section 16(2)). Blocked and reverse-charge lines are left out.
- **Same supplier bill entered twice** (fix): bill numbers of the same supplier in the financial year that differ only in punctuation or leading zeros (KD/12 and KD-0012). Exact repeats are already refused at entry.
- **Plain vouchers posting to GST ledgers** (review): journals, payments and the like that touch input, output or RCM tax ledgers. Returns are built from invoices and notes, so these make books and returns differ. Numera's own set-off journals are left out.
- **Entries added or changed after the month's set-off was posted** (fix): invoices and notes dated in a month whose GSTR-3B set-off is posted, but entered, edited or cancelled after it. They go in the next return as amendments, or the set-off is cancelled and re-posted if not yet filed.
- **Party GSTIN changed after the invoice was made** (review): the return uses the GSTIN printed on the invoice.

## Points for the CA panel
- Which of these should block posting the GSTR-3B set-off rather than only be listed?
- Are there other checks you run by hand before filing that should be added (for example rate on the invoice different from the item's current rate, IGST on a sale within the state)?

## Not yet
- GSTIN live status and supplier filing status (needs a GST Suvidha Provider).
- Checks on e-invoice IRN and e-way bill numbers (come with GST-14 to GST-20).
