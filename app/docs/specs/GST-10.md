# GST-10 GST notice tracking

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- NT01 GST Notices keeps every notice or letter from the department for the company's GSTINs: form, reference number, notice date, date received, section, tax period, what it is about, tax, interest and penalty proposed, and who is handling it (staff or CA).
- The same form and reference number cannot be logged twice for a GSTIN.
- The reply due date is worked out from the form, counted from the date of the notice. It can be changed to the date printed on the notice.

  | Form | What it is | Answer with | Time allowed |
  |---|---|---|---|
  | ASMT-10 | Scrutiny of returns (s. 61, r. 99) | ASMT-11 | 30 days |
  | DRC-01A | Intimation before show cause notice (r. 142(1A)) | DRC-01A Part B | 30 days |
  | DRC-01 | Show cause notice (s. 73/74/74A) | DRC-06 | 30 days |
  | DRC-01B | GSTR-1 tax more than GSTR-3B (r. 88C) | DRC-01B Part B | 7 days |
  | DRC-01C | ITC in GSTR-3B more than GSTR-2B (r. 88D) | DRC-01C Part B | 7 days |
  | REG-03 | Clarification on registration application (r. 9) | REG-04 | 7 working days |
  | REG-17 | Show cause notice for cancelling registration (r. 22) | REG-18 | 7 working days |
  | GSTR-3A | Return not filed (s. 46) | File the return | 15 days |
  | CMP-05 | Composition eligibility (r. 6(4)) | CMP-06 | 15 days |
  | ADT-01 | Audit by the department (s. 65) | Records on the date given | 15 days |
  | RFD-08 | Show cause notice on a refund (r. 92(3)) | RFD-09 | 15 days |
  | DRC-07 | Order: summary of demand | Pay (DRC-03) or appeal (APL-01) | 3 months |
  | Other | Any other notice or letter | As stated | 30 days |

  Working days skip Sundays only. Public holidays are not known to Numera, so the screen asks the user to check the notice.
- What happened since is recorded as steps, each with a date, reference and details:
  - **Reply filed**: needs the acknowledgement number or what the reply said. The notice moves to Replied.
  - **Hearing fixed**: needs the hearing date. The next hearing date is shown.
  - **More time given**: needs a new due date, later than the current one. The due date moves.
  - **Order received**: tax, interest and penalty confirmed. With a demand, the notice moves to Order passed and the due date becomes the appeal date, 3 months from the order (s. 107). With no demand, the notice closes.
  - **Paid**: amount and the DRC-03 or challan (CPIN) reference. The unpaid demand goes down.
  - **Appeal filed**: needs the APL-01 acknowledgement number.
  - **Note**: free text.
- Dates of steps cannot be before the notice or in the future (notes excepted).
- A notice is closed with a line saying how it ended. A closed notice takes no more steps until it is reopened.
- Summary at the top: open notices, overdue, due within 7 days, and demand not yet paid (proposed or confirmed, less payments).
- GQ01 GST Checks shows open notices, and orders awaiting appeal or payment, that are due within 7 days or overdue, as "Fix before filing".
- Every change is recorded in the audit log. The list exports to Excel (CSV).

## Points for the CA panel
- Are the default reply periods right for your practice? In particular DRC-01A (the time is usually set in the intimation) and ADT-01.
- Should the appeal date count from the date the order is communicated rather than its date? Numera uses the date entered on the order step.
- Should payments made on the notice also post a DRC-03 voucher to the books automatically? Today the payment is entered in the books separately.

## Not yet
- Fetching notices from the GST portal (Additional Notices and Orders). This needs a GST Suvidha Provider (paid, waiting for approval).
- Attaching the notice PDF and reply documents.
- Email or WhatsApp reminders before the due date (part of PLT-17 notifications).
