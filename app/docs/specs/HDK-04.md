# HDK-04 Help centre, customer ticket portal and channels (Helpdesk › Tickets: HDP1 Portal and Channels; customer pages HLP1, HLM1)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Help centre (HLP1, public link #/help/…)
- Made in HDP1 (owner or accountant). A new link stops the old one. Can be switched off with the customer links.
- Shows published customer articles (HDK-05) with search, and a Raise a Ticket form: name, e-mail or 10-digit mobile (one needed), subject, details.
- Protection: a hidden field that bots fill is refused; at most 5 web tickets an hour from one e-mail or mobile.
- After sending, the customer gets the ticket number and their private link.

## Customer links (HLM1, #/help-me/…)
- Made by an agent in HDP1 or with Portal Link on a ticket; also given after a help-centre ticket. Only a hash of the link is kept; links can be withdrawn.
- A link for a customer shows all that customer's tickets; without a customer, only tickets raised from its e-mail or mobile.
- The contact sees replies and their own messages, never internal notes or system lines. They can reply (a waiting or solved ticket opens again and its SLA clock restarts), mark it solved, or raise a new ticket (channel Portal).

## E-mail and WhatsApp intake
- HDP1 makes an intake address (shown once). E-mail forwarding (inbound parse) or a WhatsApp provider posts JSON: channel, from, name, subject, text.
- E-mail: a subject quoting a ticket number (like [HD/0007]) from that ticket's own contact e-mail joins the ticket; otherwise a new ticket. Someone else quoting the number gets a new ticket.
- WhatsApp: a message from a mobile whose open (or just solved) ticket changed in the last 7 days joins it; otherwise a new ticket.
- Every message is listed under Messages Received with the result.

## E-mail replies
- When switched on, each reply to the customer is e-mailed through the company's mail server (Settings › Email Settings) with subject "[HD/0001] subject". Sent or failed is noted on the ticket and logged.
