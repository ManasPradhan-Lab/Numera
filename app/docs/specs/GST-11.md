# GST-11 QRMP and IFF

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- A GSTIN that has opted into the Quarterly Return Monthly Payment scheme is marked Quarterly on GS01. QR01 works quarter by quarter (April to June, July to September, October to December, January to March).
- **Months 1 and 2**, for each:
  - **IFF**: B2B invoices and credit/debit notes to registered buyers in the month. It shows the count and value, a ₹50 lakh warning, a due date of the 13th of the next month, and the JSON in the portal's GSTR-1 layout for that month.
  - **PMT-06**, due the 25th of the next month, by either method:
    - Fixed sum: 35% of the tax paid in cash for the previous quarter, worked out from that quarter's figures, head by head and rounded to the rupee.
    - Self-assessment: that month's tax less that month's input credit, in the Rule 88A order.
  - **Saving a deposit** posts a payment voucher: Dr Electronic Cash Ledger (Current Assets), Cr the chosen bank or cash ledger. PMT-06 is refused for the third month of a quarter.
- **The quarter**:
  - GSTR-1 and GSTR-3B are worked out on the whole quarter. The portal files carry the quarter's last month as the return period (for example 092026). GSTR-1 is due the 13th after the quarter. GSTR-3B is due the 22nd or the 24th, depending on the state (Notification 76/2020-CT).
  - The set-off is posted once for the quarter:
    - The cash part is paid first from the PMT-06 deposits, head by head (Cr Electronic Cash Ledger).
    - The rest goes to GST Payable.
    - Deposits left over stay in the Electronic Cash Ledger, to be used later or claimed as a refund.
  - The quarter is then marked posted for all three months, so GQ01 lists later changes.
- **Monthly GSTR-3B set-off is refused** for a QRMP GSTIN, and a quarter is refused for a monthly GSTIN.

## Points for the CA panel
- Fixed sum: the first quarter after moving from monthly returns should use 100% of the last month's cash tax. Today it always uses 35% of the previous quarter. Should Numera ask which applies?
- Self-assessment for month 2: should month 1's unused deposit or credit be carried into the month 2 figure?
- No interest is worked out when deposits are short (section 50, for the self-assessment method).

## Not yet
- **IFF filing record.** Numera does not yet record which IFF was actually filed, so the quarter's GSTR-1 file still contains all B2B invoices of the quarter. If IFF was used, upload months 1 and 2 through IFF, then remove those invoices from the quarter's file.
- **Opt-in checks.** No warning yet for the ₹5 crore turnover limit, or for the opt-in/opt-out windows.
