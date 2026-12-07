# PUR-21 MSME 45-day tracker (section 43B(h), now section 37 of the Income-tax Act 2025)

_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: please confirm the section reference under the Income-tax Act 2025._

- **Who is covered**: suppliers marked Micro or Small in the ledger, registered on Udyam for manufacturing or services. A supplier registered as a **trader** is outside the rule (Udyam for retail and wholesale trade is for priority lending only); medium enterprises are outside it too. The ledger form now asks what the Udyam registration is for.
- **Due date**: bill date plus the agreed credit days, at most 45; 15 days when nothing is agreed (MSMED Act section 15). Bill-wise suppliers are tracked by bill; others first-in-first-out.
- **MSME Payments (MSM1)**: every open bill with due date, days left, status (In time, Due soon within 7 days, Late) and interest so far at three times the RBI bank rate with monthly rests (section 16; set the bank rate in Company Settings). Supplier checks: suppliers whose MSME status is not known, micro/small without a Udyam number, and traders. "Save as Checked" records what was found on the Udyam portal and the date.
- **Reminders**: the owner and accountant get a phone notification 7, 3 and 1 days before a bill's due date and when it is late (days set in Company Settings › Payables), each only once per bill. Alerts show "due within 7 days" and "beyond 45 days".
- **Tax Disallowance (MSM2)** for a financial year: bills of the year unpaid at year end whose due date has passed are disallowed; bills due after year end are disallowed if not paid by the due date, "Paid in time" if paid by then, and "Pay by due date" while there is still time. Shows the tax it costs at the rate entered (default 25.17%). Disallowed amounts are allowed in the year paid; MSMED interest is never allowed (section 23). Export to Excel for the tax audit report (Form 3CD).
- **MSME Form I (MSM3)**: amounts due beyond 45 days on 30 September and 31 March, by supplier, with the date due since and a reason for delay typed in and kept; due with the MCA by 31 October and 30 April. For companies; others see it for follow-up.

## Points for the CA panel
- Default tax rate 25.17% (domestic company, section 115BAA) for the "tax it costs" figure: should it read the company's own regime?
