# TDS-03 Deposits, quarterly statements and certificates

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Deposits (TD01, Deposits)
- Months with TDS (or TCS) not yet paid are listed with the amount, the due date and the interest if paid today. Due date: the 7th of the next month; tax of March by 30 April.
- Recording a payment needs the bank, the date, the 7-digit BSR code and the 5-digit challan serial from the receipt. Numera links every unpaid entry of that month to the challan and posts a payment voucher: TDS (or TCS) Payable Dr, Interest and Fee on TDS/TCS Dr, bank Cr.
- Late payment: interest of 1.5% a month or part for TDS (1% for TCS), from the date of deduction or collection to the date of payment, counted by calendar month. Numera fills it in and refuses less.
- The same challan (BSR code, date and serial) cannot be entered twice.
- Once its tax is paid, the TDS on a bill cannot change: changing the bill so that TDS changes is refused.
- Cancelling the payment voucher puts the month back to unpaid.

## Quarterly statement (TD01, Quarterly Statement)
- Form 140 (TDS on payments to residents, old 26Q) and Form 143 (TCS, old 27EQ) for each quarter. TDS due 31 July, 31 October, 31 January and 31 May; TCS by the 15th of those months.
- Shows the deductor (name, TAN, PAN), the challans of the quarter and every deductee row: PAN (PANNOTAVBL when missing), section, payment code, date, amount, rate, tax, the challan that paid it, and the flag: A for a lower deduction certificate, C for the higher rate without PAN.
- Checks before preparing: TAN set, every entry paid, entries without PAN, challans paid late without interest, challans that no longer match their entries (a bill changed or cancelled after paying).
- Exports to Excel (CSV) for the free return preparation utility, which makes the file to upload.

## Certificates
- For each party, the amount and tax of the quarter with the challans that paid it: the figures on Form 131 (TDS) or Form 133 (TCS).
- The certificate itself is downloaded from TRACES after the statement is processed.

## Points for the CA panel
- Interest counted by calendar month from the date of deduction: correct for your practice?
- Should Numera work out the late fee for a statement filed after the due date (₹200 a day, up to the tax)?

## Not yet
- Making the upload file directly (needs the file validation utility of Protean).
- Corrections to filed statements, justification reports and the TRACES default summary.
- Salary (Form 138) and non-resident (Form 144) statements.
