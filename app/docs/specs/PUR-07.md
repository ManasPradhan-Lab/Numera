# PUR-07 Vendor portal

## What it does
A supplier gets a private link: VE01 > vendor > Vendor's Own Page > Make Link, valid 180 days. A new link replaces the old one. The link uses the
same portal_link table as the customer portal and is opened at `/#/supplier/<token>`, with no sign-in. The supplier sees:
- what the business owes it, bill by bill, with payments made on account shown separately;
- purchase orders from the last year (approved ones only), with items, quantities and delivery dates;
- the bills the business has booked (by the supplier's bill number) and the payments made to it;
- the invoices it sent and their status (received, booked, or returned with the reason);
- its onboarding documents and which ones are still needed.

The supplier can:
- **Send an invoice**: number, date, total, optional purchase order, and the file (PDF/JPG/PNG/WEBP, at most 5 MB). A returned invoice can be
  sent again with the same number and replaces the returned copy.
- **Send a document**: GST certificate, PAN, cancelled cheque, Udyam, agreement, ISO or other, with an optional expiry date.

## Business side: VUP1 Bills from Vendors
- Open the file.
- **Read with AI**: the invoice is read into a draft purchase bill in Scan Purchase Bills (AI-01) for checking and posting.
- **Mark Booked**: links the purchase bill with the same supplier bill number. It is refused if there is none yet.
- **Return** with a reason (the supplier sees it), and **Reopen**.

## Safety
- Only a SHA-256 hash of the token is stored. Links expire and can be withdrawn.
- A customer's link does not open the supplier page.
- A file's type is checked from its first bytes, not from the name or the browser's claim.
- Files are served only to signed-in users of the company, with nosniff and a sandboxing CSP.
- Limits per link and day: 20 invoices and 15 documents. The same bill number cannot be sent twice unless it was returned.

## Files
db/migrations/098_vendor_portal.sql (vendor_upload), server/src/routes/vendors.ts (public routes under /api/portal/s/*, listed in PORTAL_OPEN),
web/src/screens/vendors.tsx (SupplierPortal, VendorBills), tests/vendors.test.ts.
