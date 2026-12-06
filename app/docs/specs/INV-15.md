# INV-15 Stock ageing and movement analysis

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- SA02 Stock Ageing: the closing quantity of each item on a date is matched to its latest receipts first (the oldest stock is taken to have gone out first), and each part is aged from its receipt date into 0-30, 31-60, 61-90, 91-180 and over 180 days. Receipts are opening stock, purchases, goods receipts, goods produced, sales returns and count excesses; transfers between godowns are not receipts. Values are at the item's closing rate, so the total equals closing stock.
- Items with most stock over 90 days come first. Over-90 and over-180 amounts are shown in red.
- MV01 Stock Movement for a period (default the last 90 days): opening, quantity out (sales, challans, consumption, returns to suppliers), closing, value, turns (quantity out ÷ average of opening and closing), days of cover at the period's rate of going out, and the last sale date.
- Class: Non-moving (nothing went out), Slow (turns below 0.5), Medium (0.5 to below 2), Fast (2 or more, or nothing held on average). Problem stock is listed first; both reports export to Excel.

## Points for the CA panel
- Should the class limits (0.5 and 2 turns) be settings per company or item group?
- Ageing by FIFO is used for every item, even weighted-average ones, because it reflects physical age. Is that acceptable for the inventory note in audit reports?

## Not yet
Ageing per godown or batch, ABC analysis by value, a write-down suggestion for stock over a chosen age.
