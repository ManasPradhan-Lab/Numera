# SVC-03 Service tickets and engineer visits (screen TKT1 Service Tickets, Sales > Service)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Ticket ST/0001 onwards: customer, contact, site, equipment and serial, kind (breakdown, installation, preventive visit, warranty claim), problem, priority, engineer.
- Cover worked out on the date: warranty on the serial, else a contract of the customer in force covering the item or serial (AMC), else chargeable. A preventive visit needs a contract; a warranty claim needs a serial under warranty.
- Response due: logged time + the contract's response hours, else by priority (critical 4, high 8, normal 24, low 72 hours). Late when resolved (or still open) after the due time. Times are Indian time.
- Spares: on warranty or AMC calls, issued from stock by stock journal (consumption at cost), cost kept on the ticket. On chargeable calls, added to the bill at the item's sale rate (or rate given) and moved out of stock by the invoice.
- Resolve: engineer, fault found (breakdowns), action taken, visit and resolve times (not before logging). Close: customer sign-off name needed, rating 1 to 5, feedback; a chargeable call is billed in the same step (spares + visit charge on a service item). Cancel needs a reason and no spares issued.
- Analysis (90 days): by engineer (calls, resolved, average hours, within response time %, rating); by product (calls, warranty calls and cost, AMC spares cost); repeat calls on the same serial.
