# HDK-06 Satisfaction ratings and helpdesk reports (Helpdesk › Reports: HDA1 Helpdesk Reports; rating page HLR1)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Ratings (CSAT)
- Switch: Portal and Channels (HDP1) › "Ask for a rating when a ticket is resolved" (on by default).
- When a ticket becomes Resolved, a one-ticket rating link is made (`#/rate/<token>`). With e-mail replies on and a contact e-mail, it is e-mailed with the ticket number in the subject. Links in e-mails use the app address saved from the browser when the settings are changed (or APP_URL).
- From a resolved or closed ticket, "Rating Link" makes a fresh link to send by WhatsApp or SMS; the earlier link stops working.
- The customer picks 1 to 5 stars (arrow keys work) and may add a comment. They can change it later. Ratings are taken for 30 days after the ticket was resolved, and only on resolved or closed tickets.
- A contact with a private link (HLM1) can rate their resolved tickets from that page too.
- Every rating adds a note to the ticket; 1 or 2 stars is marked "unhappy: follow up".
- The rating shows on the ticket header.

## Reports (HDA1)
- Date range (default: the last 30 days, India time) by the day a ticket was raised; merged tickets left out.
- Tiles: tickets, resolved, backlog now (all open tickets), first response in SLA %, resolved in SLA %, median first response and resolution, satisfaction (average, % rating 4 or 5, number rated).
- SLA kept: first response before its due time and not flagged late; a ticket never answered but flagged late counts as a miss. Same for resolution.
- Times are in working hours from the helpdesk calendar (holidays and 24x7 respected); resolution time leaves out time waiting on the customer or on hold.
- Raised and resolved by day (bar chart).
- Breakdown by agent, team, channel, priority or category: tickets, open, resolved, SLA %, average times, satisfaction. Export CSV.
- Backlog ageing: open tickets by age (under 1 day, 1-3, 3-7, 7-14, over 14 days) and priority.
- What customers said: count of each star and the comments, lowest first.

## Tests
`tests/helpdesk-csat.test.ts` (hdk06.calc, hdk06.flow).
