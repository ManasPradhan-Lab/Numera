# RNT-02 Quotes, bookings and availability (Rental › Bookings: RBK1 Quotes and Bookings, RAV1 Availability Calendar)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Quote**: customer, site name, address and contact, hire dates, billing (monthly, weekly or at the end of hire), transport charge, deposit and lines (item, quantity, rate per day, week or month).
  - A blank rate takes the customer's agreed rate, or else the list rate.
  - "Best Price" shows the cheapest mix for the dates and picks the single period that fits best.
  - The deposit, when left blank, is the deposit per unit × quantity.
  - The estimate is quantity × rate × days ÷ period length (week 7, month 30), plus transport.
  - A quote holds no stock.
- **Hold**: keeps the stock for the set number of days (default 3). It is checked first. When it lapses it holds nothing.
- **Confirm**: keeps the stock from the start date to the end date, plus the days kept back after return.
  - **Stock check**: free quantity day by day = owned (units not in repair or retired; hired-in units only until they go back; or quantity owned) less other holds and confirmed or running bookings. Goods still out on an overdue hire stay held until they come back. Kit parts count too. A shortage names the item, the day, what is free and which bookings hold it.
  - **Customer checks**: GSTIN or PAN on file (KYC); balance plus this hire within the credit limit, if one is set. Only an owner or accountant can confirm past a failed check, and must give a reason. It goes to the audit trail.
- **Change**: quotes, holds and confirmed bookings can be changed. Holds and confirmed bookings are checked again.
- **Change end date** (extend or shorten): stock is checked for the added days. A hire cannot end before goods last moved.
- **Cancel**: a reason is needed. Not possible once goods have gone out.
- **Availability Calendar**: free quantity of each item for each day, 2 weeks to 3 months, by category. Partly booked days are amber and none free is red. The bookings holding each item are listed.
- **Print Agreement**: booking, items, rates, estimate, deposit and your terms, with signature lines.
- The list shows quotes, holds, confirmed bookings, those starting in 7 days, goods on hire and overdue returns. It exports to Excel (CSV).

## Tests
tests/rent.test.ts: rnt02.flow.
