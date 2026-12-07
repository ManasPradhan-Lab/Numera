# SAL-10 Invoices and reminders by email and WhatsApp (ML01 Email Settings, ML02 Sent Mail; buttons on IP01 and RM01)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The owner sets the company's own mail server once (ML01): server, port, security (STARTTLS, SSL/TLS), user name and password (an "app password" for Gmail, Outlook or Zoho), the name and address mail is sent from, and a reply-to address. Quick fill for Gmail, Microsoft 365, Zoho (India) and Yahoo. The password is kept encrypted (AES-256-GCM) and never shown again. A test message checks the settings. A server name that points inside a private network (10.x, 192.168.x, localhost, the cloud metadata address 169.254.169.254) is refused when saving and again before each send (BUG-39); an office mail server on the local network is allowed only where Numera runs with NUMERA_MAIL_ALLOW_PRIVATE=1 (desktop or local install).
- On a posted sales invoice, **Email** (or Alt+M) opens a panel with the customer's address from their ledger, a copy-to field, the subject and the message; Send Email (Ctrl+Enter) sends it from Numera with the invoice PDF attached. The PDF follows the invoice's print template (SAL-11). Earlier sends of that invoice are listed in the panel. **Email App** still opens the device's own email app.
- The wording of invoice emails can be changed on ML01 with placeholders: {customer}, {number}, {date}, {total}, {due}, {due_date}, {due_line}, {upi_line}, {company}.
- Payment Reminders (RM01): **Send Email Now** emails the reminder letter at the chosen level and logs it as a reminder (channel email, follow-up date).
- Automatic sending (ML01): each new posted sales invoice is emailed once to customers with an email on their ledger (only invoices made after it is turned on); and once a day after the chosen hour (IST), overdue customers whose follow-up date has come get the reminder at the next level (friendly, second, final), at most once every N days. Automatic sends use the rights of the person who turned them on. A failed automatic send is tried again after 5 minutes, 30 minutes and 2 hours, including one that failed before it was sent (its address and wording are filled in then).
- WhatsApp: a share link (wa.me) opens WhatsApp with the message to the customer's phone; the person presses send. The share is logged. The WhatsApp Business API (paid) is not used.
- Sent Mail (ML02): every email and WhatsApp share with time, who or "Automatic", customer, invoice, address, subject and status; failed emails show the mail server's answer and can be sent again.
- API: GET/PUT/DELETE /api/mail/settings, POST /api/mail/test, GET/POST /api/mail/invoice/:id, POST /api/mail/reminder/:ledger, POST /api/mail/share, GET /api/mail/log, POST /api/mail/log/:id/retry.

## Points for the CA panel
- Rule 46 does not require an emailed invoice to be signed; an e-invoice (IRN) is the legal copy where e-invoicing applies. Confirm whether clients want the signed PDF (SAL-14) attached by default.

## Not yet
- Account statements by email; automatic WhatsApp (needs the paid Business API, not approved).
