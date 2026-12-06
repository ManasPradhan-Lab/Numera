# PUR-08 Vendor management (VE01 Vendors)

## What it does
Every supplier is listed with:
- its onboarding status: New, Documents received, Approved or Blocked;
- its documents, with the missing ones named and expired ones counted;
- its GST filing score (AI-08 supplier score from GSTR-2B);
- its open purchase orders, and the invoices it has sent in.

Opening a vendor shows:
- PAN, GSTIN and MSME details;
- performance over the last 12 months: bills, value, returns and their %, and late deliveries (goods receipt after the PO's delivery date);
- a profile to edit: status, category, contact person and notes;
- its documents: view, mark checked, remove or upload;
- the link to its own page (PUR-07).

## Rules
- A vendor becomes "Documents received" when it sends a document itself.
- **Approve**: only the owner or the accountant can approve. The GST certificate (not needed for an unregistered vendor), PAN and a cancelled
  cheque must be on file, or the approver ticks "approve without them".
- **Block**: needs a reason. A blocked vendor cannot be given a new purchase order (orders.ts checks vendorBlocked).
- Every change is in the audit log.

## Files
db/migrations/098_vendor_portal.sql (vendor_profile, vendor_doc), server/src/routes/vendors.ts, web/src/screens/vendors.tsx (Vendors, VendorCard),
server/src/routes/orders.ts (blocked check), tests/vendors.test.ts.
