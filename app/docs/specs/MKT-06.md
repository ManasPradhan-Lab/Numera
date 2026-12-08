# MKT-06 Tracking and results (Marketing › Campaigns: MKC1, Results and Recipients boxes)
_Written from the rules as built and tested, 8 Dec 2026._

- **Opens**: every campaign email carries a 1×1 image (`/api/mkt-pub/o/<token>`); the first load marks it opened. Mail apps that block or pre-load images under- or over-count; this is said on the screen.
- **Clicks**: every link in an email goes through `/api/mkt-pub/c/<token>/<n>`, which records the click and sends the person on (302). Only the links the message was sent with can be used (no open redirect). WhatsApp and SMS use read and delivery reports.
- **Delivery reports** from the sending service move a message to delivered, read, failed or bounced. A bounced email marks the contact "bounced" and puts the address on the do-not-contact list.
- **Results**: sent, delivered %, opened %, clicked %, click-to-open, unsubscribed within 7 days, failed and bounced, reasons for not sending, provider errors, clicks per link, A/B versions side by side.
- **Leads**: CRM leads created within the counted days after a person's message with the same email or mobile (last 10 digits), or leads tagged with the chosen CRM campaign.
- **Sales after**: posted sales vouchers to recipients who are customers in the books, dated within the counted days (default 30) after their message. Cost = message cost + other cost; return = (sales - cost) / cost.
- **Recipients** list by status (sent, opened, clicked, failed, skipped…) with CSV export.
- With the Marketing module switched off, links still take people on but nothing is recorded.
