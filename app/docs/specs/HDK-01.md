# HDK-01 Helpdesk tickets and inbox (Helpdesk › Tickets: HDT1 Ticket Inbox)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Logging a ticket
- Subject is required. Channel: phone, e-mail, portal, WhatsApp, web form, walk-in, other. Priority low, medium, high, urgent. Type question, incident, problem, service request, complaint.
- Customer: chosen, or found from the caller's mobile or e-mail (an earlier ticket from the same contact, else the e-mail / phone on the customer's ledger).
- Product and serial number: the service module works out the cover (under warranty, under AMC contract, or chargeable) and it is noted on the ticket.
- Numbered HD/0001 onwards (prefix can be changed in Teams and Working Hours). A ticket with an agent starts Open, else New.
- Rules (HDK-03) run first; then a team that assigns automatically picks the agent.

## Working a ticket
- **Reply to customer** (customer sees it). The first reply stamps the first response; the agent who replies takes an unassigned ticket. After the reply the ticket goes to: waiting on customer (default), open, on hold or resolved.
- **Internal note**: only staff see it.
- **Customer said**: a call or e-mail from the customer. A waiting, on-hold or resolved ticket opens again and its SLA clock restarts.
- Change priority (due times worked out again), type, team, agent, customer, category, tags. Each change is written into the conversation.
- **Merge**: a duplicate goes into another open ticket of the same customer; its messages and tags move, it shows Merged.
- **Send Engineer**: opens a service ticket (Sales › Service › TKT1) for the same customer, product and serial, once only.
- Resolve needs a resolution note or an earlier reply. Closed tickets cannot be reopened (log a new one).
- The customer box shows the ledger balance, other tickets and the last five sales invoices.

## Views
My tickets, unassigned, all open, overdue (first response or resolution past due, clock running), resolved, all. Search by number, subject, customer, contact or serial. Export to Excel (CSV).

## Who
Owner, accountant and sales users, and any user who is a member of a helpdesk team, work on tickets. Others can only look.
