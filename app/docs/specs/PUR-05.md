# PUR-05 Import bill of entry

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New screen **Bill of Entry (BE01)** under Purchase, Documents.
- The overseas supplier's bill is entered first, as a purchase bill. A supplier with GST treatment "overseas" is billed with no GST.

## How it works
For each line, enter the assessable value in rupees, as on the bill of entry (CIF value at the customs exchange rate, plus landing charges if any). Then:
- **Basic Customs Duty (BCD)** = assessable value × BCD rate.
- **Social Welfare Surcharge (SWS)** = 10% of BCD, unless the line is marked exempt.
- **IGST** = (assessable value + BCD + SWS) × IGST rate. Compensation cess, if any, is worked out on the same base.

Saving posts a journal on the bill of entry date:
- Dr **Customs Duty on Imports** (under Purchase Accounts) for BCD + SWS.
- Dr **Input IGST** (and **Input Cess**) for the tax paid.
- Cr the bank it was paid from, or **Customs Duty Payable** if not paid yet.

If the supplier's bill is chosen, BCD + SWS is added to the stock value of its goods, shared by value, through landed cost (PUR-04).

IGST and cess on bills of entry dated in the return period show in **GSTR-3B table 4(A)(1) Import of goods**.

## Checks
- A bill of entry number has 6 to 8 digits. A port code has 6 characters (e.g. INNSA1).
- The same number cannot be entered twice at the same port in the same year.
- A supplier's bill can have only one bill of entry, and it must be from an overseas supplier.
- IGST rates must be GST rates.
- Cancelling a bill of entry cancels its journal and its landed cost, with a reason.

## Points for the CA panel
- IGST credit on imports should be checked against GSTR-2B (IMPG section, from ICEGATE). The 2B match does not cover bills of entry yet.
- Should BCD and SWS go to a separate ledger per port or per item group?
- From when should imports from SEZ units (IMPGSEZ) be treated separately?

## Not yet
- GSTR-2B IMPG matching, and GSTR-9 table 6E.
- Reading the bill of entry from ICEGATE (needs a paid GSP or an ICEGATE login).
- Duty drawback and export-linked schemes (EPCG, Advance Authorisation).
