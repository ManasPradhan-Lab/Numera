# RNT-01 Rental items, units and rates (Rental › Assets: RIT1 Rental Items and Rates, RUN1 Units Board, RST1 Rental Settings)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Rental items** (owner, accountant or sales): name, code, category, unit, and how it is tracked:
  - **numbered units**: each machine has its own unit number, serial or engine number, depot, hour meter, cost, purchase date and asset code;
  - **counted quantity**: props, plates and pipes are hired by count from the quantity owned.
- **Rates**: by day, week and month, plus an extra-hour rate for machines with set hours a day (for example 8). At least one rate is needed.
- **Customer rates**: a customer's agreed rates replace the list rates for that customer.
- **Cheapest mix**: for a hire of N days Numera finds the cheapest mix of month (30 days), week and day rates. A week or month may cover fewer days when that is cheaper. Example: 23 days at ₹1,000 a day, ₹5,000 a week or ₹15,000 a month is charged one month (₹15,000).
- **Minimum hire** in days, **deposit per unit**, and **replacement value** (charged when one is lost, RNT-04).
- **Kits**: an item can take other items with it (a genset with a cable set). Booking the kit holds the parts too.
- **Units hired in** from another rental firm (cross-hire): supplier, monthly hire cost, and the date it goes back. After that date it is not counted as available.
- **Units Board**: every unit as available, on hire (customer, booking, site, due date), in repair or retired. A unit on hire cannot be sent to repair or retired until it comes back.
- **Settings**:
  - days a unit is kept back after a return (cleaning, checks);
  - month rate shared over the days of each calendar month, or over 30 days;
  - whether the day of return is charged (default yes: both days counted);
  - Sundays free;
  - late fee as a % of the day rate;
  - how many days a hold lasts;
  - the terms printed on the rental agreement.

## GST
- Hire of goods without an operator is a supply of service: SAC 9973 (997313 construction machinery, 997314 office machines and computers, 997319 other machinery). Default 997319.
- It is taxed at the same rate as a sale of those goods. The item keeps that rate, default 18%.
- When first billed (RNT-06), a service item "Hire of ‹name›" with this SAC and rate is made in Items. Rent invoices use it.

## Tests
tests/rent.test.ts: rnt01.rules, rnt01.flow.
