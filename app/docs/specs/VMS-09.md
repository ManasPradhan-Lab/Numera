# VMS-09 Supplier performance (Vendors › Performance: VSS1 Supplier Scorecard, VSC1 Corrective Actions, VSN1 Announcements; supplier's portal login: My Performance tab and Home)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Scorecard (VSS1)
Worked out for any period (default: the last 12 months) from Numera's own records. Nothing is typed in by hand.

| Measure | Weight | How it is worked out |
|---|---|---|
| On time | 30 | Goods receipts (GRN) against a PO with a delivery date: share received on or before that date |
| In full | 20 | PO lines whose delivery date falls in the period (and has passed): share received in full by that date |
| Quality | 30 | Receipt inspections (MFG-07): quantity accepted ÷ quantity inspected |
| Price | 10 | Purchase bills matched to a PO (VMS-04): share without a rate above the PO rate |
| Response | 10 | Tenders (VMS-05) and RFQs (SRC-01) closed in the period: share answered |

- A measure with no data is left out, and the other weights are scaled up to 100.
- Grade: A 85 and above, B 70 and above, C 50 and above, else D.
- Clicking a supplier shows its late deliveries (GRN, PO, days late), rejections at inspection, and corrective action requests.
- Exports to Excel (CSV).

## Corrective action requests (SCAR, VSC1)
1. A purchase user raises one from the scorecard: title, what went wrong, about (quality, delivery, price, other), a reference, and a reply-by date (default 14 days, not in the past). Numbered SCAR/0001 onwards.
2. The supplier answers from the vendor portal: root cause, corrective action, and the date it will be done. All three are needed.
3. The buyer then either **closes** it with a note on how the fix was checked, or **sends it back** with what is missing and a new reply date (default 7 days). The rounds are counted.
4. Only an answered request can be closed or sent back. Open requests past their date show as overdue.
- Every step goes to the audit trail.

## Announcements (VSN1)
- Title, message, from and to dates; for all suppliers or only those approved in one category (VMS-02 Approved Vendor List).
- Shown on the supplier's portal home page while live. The supplier marks it read by clicking; the buyer sees how many suppliers read each one.
- Take Down ends it at once.

## Supplier side (portal)
- **My Performance**: its own grade, score and each measure for the last 12 months; its corrective action requests with the answer form; debit notes we raised on it in the last year.

## Not in this version
- Supplier comments on its score; weights set by the company; trend by quarter.
