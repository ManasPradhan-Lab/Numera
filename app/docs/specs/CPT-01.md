# CPT-01 Customer sign-ins (Sales › Customer Portal: CPU1 Portal Sign-ins; customer side CPT2 #/customer, CIV1 #/customer-invite/‹token›)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Staff (CPU1)
- **New Invite**: customer (a ledger under Sundry Debtors), person's name, e-mail (the ledger's contact e-mail if left blank), phone, administrator or not.
- Makes a one-time link that works for 7 days. The link is shown once; send it by e-mail or WhatsApp. **New Link** makes another while the person has not signed up.
- **Disable** ends every session of that person at once. **Enable** also clears a lock.
- Up to 10 sign-ins per customer. One e-mail once per company.

## Customer
- Sets a password from the link (10 or more characters, letters and numbers). The link then stops working.
- Signs in at #/customer (or the app link /app/customer/) with e-mail and password. These sign-ins are separate from the business's users.
- An e-mail that has sign-ins at more than one company (same Numera) chooses the company.
- Five wrong passwords lock that sign-in for 15 minutes. A session lasts 12 hours and ends after 60 minutes without use.
- **My Sign-in**: change password (other sessions end). An administrator adds colleagues (invite link) and removes them.
- Every sign-in, download, payment and answer is written to the activity log (CPL1).
