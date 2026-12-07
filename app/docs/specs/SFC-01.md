# SFC-01 Floor production entry (screen SFE1 Floor Entry, Production > Shop Floor)
_Written from the rules as built and tested, 7 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- One entry per machine, shift, item and day (FE/0001): operator, planned minutes (shift length less break; a night shift running past midnight is counted right; with no shift, the machine's hours a day), good and rejected quantity, rejection reasons (must add up to the rejected quantity), and stoppages with reason and minutes (cannot be more than the planned time).
- Ideal output per hour is set for each machine and item (Ideal Rates) and copied onto the entry, so later rate changes do not rewrite history.
- With a production order: a production entry (stock journal) is booked on the same date: materials for everything made (good + rejected) by the bill of materials, good pieces into stock, by-products and scrap at their set rates. The order's produced quantity goes up.
- Without an order: time and output only, nothing booked.
- Cancel with a reason: the production entry is cancelled too.
- Big, simple fields so it can be filled on a tablet at the machine.
