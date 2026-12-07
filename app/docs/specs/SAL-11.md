# SAL-11 Custom invoice templates (PT01 Invoice Templates, Sales > Masters)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A template sets how sales invoices, credit notes and debit notes print and how their PDF looks (the PDF that is downloaded, signed or emailed): paper (A4, A5, Letter), colour (six presets from the theme), font (plain or classic), text size, logo and its position (left, right, centre), a line under the company name, standard terms (used when an invoice has none), a footer line, the signatory's name and designation, a signature picture, and whether to print all three copies by default.
- Parts that can be shown or hidden: logo, our phone and email, tagline, discount column, item description, batch numbers, HSN summary, amount in words, bank details, UPI QR, terms, custom fields, the "certified" line, signature picture, footer. The parts Rule 46 needs (names, addresses and GSTINs, invoice number and date, HSN/SAC, taxable value, tax rates and amounts, place of supply, reverse charge, signatory) cannot be hidden.
- Logo and signature: PNG or JPEG, up to 300 KB, checked by their content.
- One template is the default; a template can also be given to particular customers, whose invoices then use it. On the invoice screen (IP01) any other template can be chosen for that print.
- The designer shows a live preview on the latest sales invoice (or a sample when there is none).
- API: GET/POST /api/print-templates, PUT/DELETE /api/print-templates/:id, GET/PUT/DELETE /api/print-templates/:id/logo|signature, GET /api/print-templates/for/:voucher; POST /api/invoices/:id/pdf takes an optional template.

## Points for the CA panel
- Confirm the parts that may be hidden (bank details, HSN summary, amount in words) are acceptable for clients' invoices.

## Not yet
- Templates for quotations, orders, challans and purchase orders; free placement of blocks (drag and drop); regional-language PDF (the printed invoice already has it, PLT-10).
