# DMS-05 Dealer onboarding and KYC (screen DAP1 Dealer Applications; public page #/dealer-apply/<token>)
_Written from the rules as built and tested, 7 Dec 2026. Built from standard practice. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The company makes one application link (valid 90 days; a new link stops the old one, and it can be withdrawn). It is shared on WhatsApp, the website or by field staff. No sign-in is needed to apply.
- The applicant gives the firm, contact person, a 10-digit mobile, e-mail, GSTIN (if registered), PAN, address, city, PIN, tier (distributor, dealer or retailer), area, expected monthly purchase, shop details and bank account. They can attach the GST certificate, PAN card, cancelled cheque and shop photo (PDF or photo, up to 2 MB each). Up to 20 applications an hour are taken per company, and only one open application per mobile.
- KYC checks shown to the office:
  - the GSTIN check character;
  - the PAN inside the GSTIN;
  - the state code against the GSTIN;
  - the mobile number and IFSC format;
  - whether the GSTIN is already a customer's ledger;
  - another open application with the same GSTIN or mobile;
  - the documents that are missing (no GST certificate is asked of an unregistered dealer).
- Approve: the office sets the tier, territory, credit limit and days, salesman, distributor (for a dealer who buys through one) and minimum order. Numera makes the customer ledger under Sundry Debtors, with the GSTIN, PAN, contact and bank. It then makes the dealer and places it in the territory. Failed checks block approval unless the office ticks "approve despite the checks" and writes why; the reason is kept. Missing documents do not block.
- Reject needs a reason. Every step is in the edit log.

## Not covered yet
- A GSTIN status check on the GST portal (needs a GSP, not approved); e-mail or SMS to the applicant on the decision; KYC renewal dates.
