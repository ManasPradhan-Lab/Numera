# SUB-07 Mandates, collections and dunning (Sales › Subscriptions: SMD1 Mandates, SCL2 Collections and Dunning)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- **Mandate register**: UPI Autopay, e-NACH (UMRN), card, post-dated cheques or standing instruction, with the bank, the most per debit, start and end dates and status. UPI Autopay above ₹1,00,000 a debit is refused (NPCI limit without extra authentication for most categories). A subscription can be linked to one mandate of its customer.
- **Collections** lists unpaid subscription invoices with the mandate to debit, exports them for the bank or gateway, and records what came in as receipts (one receipt per customer, adjusted bill by bill against those invoices). Needs edit rights in Accounting.
- **Dunning** steps (up to 6): days after the due date and the action, a reminder or a pause of the service. A run takes the latest step each overdue invoice has reached, once per step; a pause stops the subscription from the next day. Steps can run by e-mail or be logged with a WhatsApp link; automatic runs every 6 hours when switched on.
- Not in this version: calling a payment gateway or the bank's NACH file format directly (the export is a CSV).
