# MKT-03 Message templates (Marketing › Campaigns: MKT1 Templates)
_Written from the rules as built and tested, 8 Dec 2026._

- Merge fields: {{name}}, {{first_name}}, {{firm}}, {{city}}, {{email}}, {{phone}}, {{company}}, {{sender}}, {{unsubscribe_url}}. An unknown field is refused when saving.
- **Email**: subject, preview line, blocks (heading, text, button, image, line) moved up and down. Links must be https. Every email gets a footer with the sender, postal address and unsubscribe link, and a plain-text part.
- **SMS**: kind (promotional, service implicit, service explicit, transactional), header (promotional: 6 digits; others: 6 letters), DLT template ID (15-25 digits). Characters and parts are counted: GSM 160 / 153 per part, Unicode (Hindi etc.) 70 / 67. At most 6 parts. The text must match the DLT template word for word.
- **WhatsApp**: template name as approved by Meta (lower case, digits, _), category (marketing, utility, authentication), approval state, language, up to 3 buttons (quick reply or link). Fields fill {{1}}, {{2}}… in the order they appear.
- Preview for a sample person (or a chosen contact) with warnings: no postal address, SMS without DLT ID or header, missing DLT entity ID, WhatsApp template not approved.
- Templates can be put away (hidden, kept for old campaigns).
