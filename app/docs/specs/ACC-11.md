# ACC-11 Multi-currency

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- A ledger can be kept in a foreign currency (export customer, import supplier, foreign bank account). Its currency cannot change once it has entries.
- Rates are rupees for one unit, by date. A voucher line takes the latest rate on or before its date; the user can change it.
- Rupee amount = currency amount x rate, always worked out by the server.
- Bills of a foreign party are tracked in that currency: receiving the full currency amount settles the bill, even at a different rate. Receiving more than is pending is refused.
- Exchange difference (AS 11 / Ind AS 21): Post Exchange Difference restates every foreign-currency balance at the rate of the chosen date. A settled bill leaves its realised gain or loss; an open balance its unrealised one. The journal goes to Exchange Gain or Loss (Indirect Expenses). Posting again on the same date finds nothing to post.
- Ledger report shows currency amount, rate and running currency balance.

## Screen
FX01 Currencies and Rates.
