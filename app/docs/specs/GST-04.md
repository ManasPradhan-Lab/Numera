# GST-04 GSTR-2B reconciliation

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- G2B1 GSTR-2B Match: the user downloads the month's GSTR-2B (JSON) from the GST portal and uploads it. Numera checks the file is for this GSTIN and the month chosen, and keeps it (a new upload for the same month replaces it).
- Bills (B2B) and supplier credit and debit notes (CDNR) are read with their taxable value, IGST, CGST, SGST, cess, ITC availability and reverse-charge flag.
- Each 2B bill is matched to a purchase bill by supplier GSTIN and bill number. Numbers are compared ignoring separators and leading zeros (KD/2026/0012 matches KD-2026-12). A supplier's credit note is matched to our debit note to that supplier with the same tax.
- Status: Matched; Mismatch (taxable value or tax differs by more than ₹1, the bill date differs, 2B says ITC not available, or reverse charge); In 2B only (no bill in the books); In books only (a bill with GST from a registered supplier that the supplier has not reported).
- Bills entered in earlier months (from the start of the previous financial year) that have not appeared in any 2B are listed too; a bill reported in another month's 2B is not listed as missing.
- Totals: input tax available as per 2B (net of supplier credit notes, excluding ITC not available and reverse charge), matched with bills, and in bills entered this month.
- The list exports to Excel (CSV).

## Points for the CA panel
- Matching tolerance is ₹1 on the total of taxable value and tax. Is that the tolerance you use, or should it be a company setting?
- Should a bill whose supplier has not reported it by the 2B of the following month be flagged for ITC reversal (Rule 37A, 30 September of the next year)?

## Not yet
Fetching 2B from the portal through a GSP, IMS accept/reject/pending actions (GST-03), matching ISD, import (IMPG) and amendment sections, suggestions for near-matches with a different number, linking 3B ITC to matched credit only.
