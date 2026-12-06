# GST-01 GSTR-1 and GSTR-1A

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- G101 GSTR-1 builds the return for one GSTIN and one month from the sales invoices, credit notes and delivery challans as issued (each document keeps the GSTIN it was issued from). Cancelled and optional documents are left out, but cancelled invoices are counted in table 13.
- Table 4A (with 6B and 6C): invoices to buyers with a GSTIN, rate-wise, with place of supply. SEZ buyers are marked SEWP (with tax) or SEWOP (under LUT); deemed exports DE.
- Table 5 (B2C large): inter-state invoices to buyers without a GSTIN above ₹1,00,000 (Company Settings, from 1 Aug 2024).
- Table 6A: exports, WPAY or WOPAY. Supplies under LUT keep the rate that would apply, with nil tax, as the return asks.
- Table 7 (B2C others): the rest of the sales to buyers without a GSTIN, by place of supply and rate, less credit notes on such sales.
- Table 8: nil-rated lines (0% items), split inter/intra-state and registered/unregistered buyers. They are not repeated in table 4A.
- Table 9B: credit notes to registered buyers (CDNR), and to unregistered buyers where the original was a B2C large invoice or an export (CDNUR), with the original invoice number and date.
- Freight, packing and similar charges on an invoice are reported with the main goods: same rate and HSN.
- Table 12 HSN summary, split into a B2B tab (registered buyers) and a B2C tab (everyone else, exports included), by HSN, unit and rate; credit notes reduce it. Services (SAC 99…) are reported with unit NA and no quantity.
- Table 13: invoice, credit note and delivery challan series used in the month, with from and to numbers, total, cancelled and net issued.
- Checks: lines without an HSN, HSN shorter than the required digits (4 or 6, Company Settings), and sales vouchers entered with output tax but without invoice lines (they cannot be reported until entered as invoices).
- Tie: when the company has one GSTIN, the net tax in GSTR-1 is compared with the output CGST, SGST, IGST and cess ledgers for the month; any difference is shown.
- The summary and HSN tables export to Excel (CSV).

## Points for the CA panel
- Items at 0% are all reported as nil rated. Should items carry a flag for exempt and non-GST supplies, so table 8 is split three ways?
- Exports go on the B2C tab of the HSN summary. Please confirm this is how you report them.
- Credit notes on nil-rated lines are not reported in table 8 (the table has no place for them). Is that your practice?

## Not yet
GSTR-1A and table 9A/10/11 amendments, reverse-charge supplies (4B), e-commerce supplies (14, 15), advances (11), the portal JSON file (GST-12), marking a month as filed and locking it.
