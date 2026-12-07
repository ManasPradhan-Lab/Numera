# SAL-31 Field and van sales: beat plans, outlet calls, van stock, collections on the phone

_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- **Setup (VAN1)**: each salesman (from SM01) is linked to a login and, for van sales, a van godown of its own. A cash account "Cash with <salesman>" (cash-in-hand group) is made for money collected. Each beat's outlets get a visiting order.
- **The day on the phone (Beat tab, sales role)**: today's beats (by weekday) list outlets in visiting order with what each owes and the last bill date; done calls are marked. A login not linked to a salesman sees the quick sale instead.
- **Outlet call**: Check In saves the time and the phone's location. At the outlet: **Order** (a sales order SO), **Sell** (a sales invoice from the van godown, with the salesman on it for commission), **Collect** (receipt: cash or cheque into the salesman's cash account, UPI into the bank; set against the oldest open bills, the rest on account), then **Check Out**. With no order or sale, a reason is needed (enough stock, no money, owner away, price, competitor, shop closed, other).
- **Van day (VAN2)**: the store loads the van (stock transfer into the van godown, VD/0001 per salesman per day; more loads add to it). Day-end (owner or accountant): the cash handed over is checked first (not more than the salesman holds), booked as a contra into the chosen cash or bank account, then the goods left in the van go back by stock transfer. A shortage stays on the salesman's cash account.
- **Beat Calls (VAN3)**: every call with in/out time, map link, result, reason and amounts; by salesman: outlets planned (from beat days), visited, coverage, productive, strike rate, ordered, sold, collected, reasons, minutes a call. Amounts follow cancellations (cancelled orders, invoices or receipts drop out).
- Salesmen (sales role) may now raise sales invoices; purchase bills stay with accounts.

## Points for the CA panel
- Cheques collected are kept in the salesman's cash account until handed over (not "cheques in hand"): acceptable, or a separate account?
