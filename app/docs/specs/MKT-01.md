# MKT-01 Marketing audience (Marketing › Audience: MKA1 Contacts, MKL1 Lists and Segments)
_Written from the rules as built and tested, 8 Dec 2026. For review: mark anything that is wrong or missing._

## Contacts (MKA1)
- One contact per email and one per mobile. Mobiles are kept with the country code: 10 digits starting 6-9 get 91; a number with + keeps its code.
- Fields: name, firm, email, mobile, city, state code, language, birthday, anniversary, tags, note.
- **Bring In**: customers from the books (Sundry Debtors, or ledgers marked customer), CRM leads (tagged `lead`, its source, and `lost-lead` when lost) and contact persons. A person already there is filled in, never overwritten. Leads and contact persons need CRM switched on; customers do not.
- **Import**: CSV with a header row (name, firm, email, mobile/phone, city, state, tags, birthday). Same merge rule. Bad rows are listed with the reason and skipped. Tags and a fixed list can be given for all rows. Consent can be set for the rows only with a note of how they agreed.
- Tick contacts to add or remove a tag, or add them to a fixed list. Export to CSV.
- The contact panel shows consent per channel, sales in the last 365 days and last purchase date (when linked to a customer), the CRM lead stage, lists and every message sent.

## Lists and segments (MKL1)
- **Fixed list**: holds the people put in it.
- **Segment**: rules, all must match, worked out each time it is used. Rules: city, state, firm, tag, came from, language, lead stage, consent per channel, has email, has mobile, is a customer, added in the last N days, birthday month, **last purchase within / more than N days ago, sales in the last 365 days at least / at most ₹, amount owed at least / at most ₹** (from posted sales vouchers and the ledger balance).
- Count Now shows how many match and the first names before saving.

## Selling it alone
Marketing is a module of its own (key `marketing`): switched on or off per company in the Console. Without CRM it works on its own contacts and imports.
