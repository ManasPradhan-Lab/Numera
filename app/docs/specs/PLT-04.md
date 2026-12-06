# PLT-04 Compliance calendar

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- CAL1 lists every return and payment due between two dates (default: the last month and the next three), grouped by month, with the status: overdue, due within 7 days, upcoming, done, or done late.
- **GST**, for each registration while it is valid:
  - Monthly filers: GSTR-1 by the 11th and GSTR-3B by the 20th of the next month.
  - QRMP filers: IFF (optional) by the 13th and PMT-06 by the 25th for the first two months of a quarter. Quarterly GSTR-1 by the 13th. Quarterly GSTR-3B by the 22nd or 24th, by state (Notification 76/2020-CT).
  - Composition: CMP-08 by the 18th after the quarter, and GSTR-4 by 30 April.
  - GSTR-9 by 31 December after the year. The line reminds that GSTR-9C is needed above ₹5 crore.
- **TDS and TCS**, once the company has a TAN or has deducted:
  - Deposits by the 7th of the next month (March by 30 April). These are marked done from the books: when nothing is left unpaid for the month, the challan reference is shown, or "Nothing to pay".
  - Form 140 (31 Jul, 31 Oct, 31 Jan, 31 May) and Form 143 (the 15th of those months), and Form 131/133 certificates 15 days after.
- **Income tax:**
  - Advance tax by 15 June (15%), 15 September (45%), 15 December (75%) and 15 March (100%).
  - The return by 31 October for companies and audited books, else 31 July.
  - The tax audit report by 30 September when the setting "Tax audit applies" is on.
- **GST notices**: every open notice's reply or appeal date from NT01. A notice that has been replied to shows as done.
- Other filings are marked done with the date and the ARN or reference, and can be undone. A filing marked done after its due date shows as "done late".
- Filter by GST, TDS and TCS, income tax or notices. Hide done. Export to Excel (CSV). Each line opens its screen.

## Points for the CA panel
- Due dates are the ones in the law. Extensions announced by CBIC or CBDT are not picked up. Should there be a place to enter an extended date?
- Which other filings should appear? For example: ROC (AOC-4, MGT-7), PF and ESI, professional tax, MSME-1, and LLP Form 8 and 11.

## Not yet
- Fetching filing status from the GST portal (needs a GST Suvidha Provider).
- Reminders by email or WhatsApp before due dates (PLT-17).
