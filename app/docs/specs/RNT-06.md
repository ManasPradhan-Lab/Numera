# RNT-06 Rent billing with GST (Rental › Billing: RBL1 Rent Bills)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Rent runs **day by day** from the movements. Each delivery and return changes the quantity on hire from that day.
- Settings decide three things:
  - whether the return day is charged;
  - whether Sundays are free;
  - how a month rate becomes a day rate: calendar days of the month, or 30 days.
- **Billing cycle** per booking: monthly (calendar month), weekly, or once at the end of hire.
  - While goods are still out, only whole periods are billed.
  - An end-of-hire booking is billed once everything is back.
  - The last bill runs to the last return day.
- Bills never overlap: the next one starts the day after the last. Rent can be billed up to today, not later.
- **Each bill is a sales invoice** in the books:
  - One line per booking line for the "Hire of ‹item›" service, with SAC 9973xx and GST at the rate of the goods.
  - The description shows the dates, unit-days and rate.
  - Further lines for:
    - extra meter hours above the hours a day included;
    - the late return fee (setting: % of the day rate per day late, 0 = off, the default);
    - damage and shortage charges from the return notes;
    - the minimum hire top-up, on the last bill only.
  - Transport is billed as a charge to **Transport Charges Collected**: the booking's quote on the first bill, and challan transport in the window.
  - The invoice follows the usual GST rules (CGST+SGST or IGST by place of supply) and is ready for e-invoice.
- **Preview** shows what a bill would contain before it is posted.
- **Bill run** makes every bill due up to a date, for all bookings.
- The **To bill** list shows bookings with rent waiting. **Bills** lists invoices made, with their periods.

## Tests
tests/rent.test.ts: rnt06.flow.
