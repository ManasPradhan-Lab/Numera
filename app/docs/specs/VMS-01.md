# VMS-01 Supplier registration and onboarding (Vendors › Supplier Onboarding: VON1 Supplier Applications, VRL1 Registration Links and Settings; public pages #/supplier-register/<token> and #/supplier-application/<token>)
_Written from the rules as built and tested, 7 Dec 2026. Benchmarked against SAP Ariba SLP, Coupa, Zycus, Procol, Kissflow and Zoho Procurement (see "Numera vendor management benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Links.** One open registration link per company (for the website or WhatsApp; valid 180 days; a new one stops the old one) and personal invites for a named firm (valid 30 days, used once). Links can be withdrawn. No sign-in is needed to register.
- **Form.** Firm, constitution, contact person, 10-digit mobile, e-mail (required: orders and payment advice go there), address, GSTIN, PAN (taken from the GSTIN if not given), Udyam number with micro/small/medium, categories supplied (from the company's list), products, last year's turnover, years in business, capacity, certifications, client references, bank account (holder, number, IFSC, bank, branch), documents (GST certificate, PAN, cancelled cheque, Udyam certificate, ISO, other; PDF or photo up to 2 MB; expiry date for Udyam and ISO), acceptance of the code of conduct and a related-party / conflict-of-interest declaration. Up to 30 applications an hour per company; one open application per mobile, GSTIN or PAN.
- **Status link.** The supplier gets its own link showing the steps done and waiting. If the application is sent back, the same link shows the form filled in to correct and send again.
- **Checks shown to the approvers:** GSTIN check character; PAN inside the GSTIN; state against the GSTIN; mobile format; Udyam format and type (micro/small get the 45-day note); bank account digits, IFSC format and the account holder's name against the firm's name (words in common); an existing supplier with the same GSTIN, PAN or bank account; another open application with the same mobile, GSTIN, PAN or bank account; related party declared; code of conduct accepted; documents missing (GST certificate only if registered, Udyam certificate only if MSME).
- **Approvals.** Setting: 1 step (owner or accountant), 2 steps (purchase check by purchase/accountant/owner, then finance approval by accountant/owner; the default) or 3 steps (then owner). Each step must be a different person from the earlier steps. Failed checks block a step unless "approve despite the checks" is ticked with a reason (kept in the history). A supplier already in the books with the same GSTIN, PAN or bank account cannot be approved again at all. Send back needs what to correct; reject needs a reason.
- **Last approval** makes the supplier ledger under Sundry Creditors (bill-wise, GSTIN, PAN, state, MSME type and Udyam number, contact, bank, credit days: 45 by default for micro and small, and never more than 45 for them, MSMED Act s.15), the vendor profile marked approved with its categories, copies the documents to the vendor's documents as verified, and, unless unticked, makes the supplier's portal login and invite for the e-mail given.
- **Settings:** approval steps, the categories offered and the code of conduct text.
- Every step is in the edit log and in the application history.

## Built to be sold on its own later
All vendor-management code is in server/src/vms/ and uses its own tables. Only server/src/vms/books.ts touches the books (making the supplier ledger, finding duplicates). A standalone edition replaces that file with its own supplier master and a connector to the customer's ERP.

## Not covered yet
- Live GSTIN status from the GST portal and bank account verification by a small test payment (penny drop) need a GSP / bank API: planned in VMS-02 in practice mode.
- E-mail or SMS to the supplier on each decision (the status link shows it).
- Document expiry alerts and yearly re-KYC: VMS-02.
