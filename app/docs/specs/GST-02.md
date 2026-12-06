# GST-02 GSTR-3B

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- G3B1 GSTR-3B for one GSTIN and month. Outward supplies are taken from the month's GSTR-1, so the two returns always agree.
- 3.1(a) taxable outward supplies: B2B (other than SEZ), B2C large and B2C others, less credit notes on them. 3.1(b) zero rated: exports and SEZ supplies, less their credit notes. 3.1(c): nil-rated supplies. 3.1(d) reverse charge and 3.1(e) non-GST show nil until those features are built.
- 3.2: inter-state supplies to unregistered buyers (B2C large and B2C others, less B2C large credit notes) and to composition dealers, by place of supply.
- 4(A): input tax from the month's purchase bills less debit notes issued to this GSTIN: from overseas suppliers as import of goods or services, the rest as all other ITC. 4(C) net ITC. Input tax in the books for the month is shown beside it.
- 5: purchases from composition dealers and nil-rated purchases, inter and intra-state. Bills from composition and unregistered suppliers now carry no GST.
- 6.1 Payment: tax payable per head; credit brought forward (the input tax ledgers' balance before the month); credit used in the Rule 88A order (IGST credit first: IGST, then CGST and SGST where their own credit falls short; then CGST credit for CGST then IGST; SGST credit for SGST then IGST; cess only for cess); cash payable; credit carried forward.
- Post Set-off Journal: dated the last day of the month, debits the output tax ledgers by the tax payable, credits the input tax ledgers by the credit used and GST Payable by the cash due. Allowed only when GSTR-1 ties to the output tax in the books and the purchase bills tie to the input tax in the books, and only once a month (cancel the journal to post again). Set-off journals are left out of the next month's figures.
- The return exports to Excel (CSV).

## Points for the CA panel
- ITC is taken from the purchase bills entered. Rule 36(4) limits it to what appears in GSTR-2B; the 2B match (GST-04) will show bills not yet in 2B. Should 3B take only matched credit once that is built?
- When IGST credit is left after IGST, Numera uses it first for CGST or SGST where their own credit falls short, to keep cash payment lowest. Is that your preference?
- Customs IGST on imports (bill of entry) is not yet entered separately; import ITC comes only from bills from overseas suppliers.

## Not yet
ITC reversals 4(B) and ineligible credit 4(D), reverse charge 3.1(d) and 4(A)(3), e-commerce supplies 3.1.1, interest and late fee 5.1, quarterly returns (QRMP), the portal JSON file, marking a month as filed.
