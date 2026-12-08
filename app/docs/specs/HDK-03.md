# HDK-03 Assignment, rules and canned replies (Helpdesk › SLA and Automation: HDR1 Rules, HDK1 Canned Replies, HDC1 Teams)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Teams
- Members are company users (any role: being in a team makes them an agent). A member can be marked away.
- Assignment: manual; round robin (each active member in turn, by name); least loaded (fewest open tickets, then by name). Escalate-to person for SLA breaches.

## Rules
- When: a ticket comes in, or the customer replies. Run top to bottom by order; each rule whose conditions all match does its actions; a later rule sees the earlier rule's changes.
- Conditions: subject or description, subject, channel, priority, type, category, customer, e-mail domain, cover; tests "contains any of" (comma-separated words), "is", "is not".
- Actions: set priority, set type, set category, send to team, assign to, add tag, add internal note. Each run is counted and noted on the ticket.

## Canned replies
- Title, text, for all teams or one. Placeholders {customer} {contact} {number} {subject} {agent} {company} are filled when inserted into a reply. Most used first.
