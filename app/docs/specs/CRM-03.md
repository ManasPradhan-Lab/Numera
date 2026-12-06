# CRM-03 Quote-to-order conversion

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- From a lead that is a customer, **Make Quotation** creates a normal quotation (QT01) with the lines given. The normal quotation checks apply.
- The lead moves to **Quoted**, and its value becomes the quotation's taxable value.
- The quotation is turned into a sales order (SO01) or invoice the usual way, by picking its lines.
- When any sales order, challan or invoice is made from the quotation's lines (and not cancelled), the lead is marked **Won** on that document's date, with a note in its history. The check runs whenever leads or the pipeline are opened.

## Not yet
- Revised quotations (versions) on one lead.
- Partial wins (only some lines ordered) are counted as won.
