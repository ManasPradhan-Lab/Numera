# PLT-17 Notifications and alerts

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- The bell in the top bar shows how many alerts need attention. Clicking it lists them: errors first, then warnings, then information. Each alert opens its screen.
- Alerts are worked out when a screen changes and every 5 minutes, from the same data as the screens. Each source is read with the user's own access, so a user sees only what their role allows.
- What is checked:
  - **Filings overdue** and **due within 7 days**: from the compliance calendar (CAL1), covering the last 90 days.
  - **TDS or TCS not paid** after the due date: from TD01.
  - **Customers overdue**: the amount and the number of customers past their due dates (AR01).
  - **Micro and small suppliers beyond 45 days**: interest is payable, and the expense is not allowed until paid (AP01).
  - **Payment promises broken** (CD01).
  - **Items below reorder level** (RO01).
  - **Batches expired** in stock, and batches **expiring within 30 days** (EX02).
  - **Post-dated cheques this week**, issued and received (PD01). This one is information only.
  - **Recurring invoices** that could not be raised (RI01).
- "Later today" hides an alert for the rest of the day for that user, and it does not count on the bell. "Show again" brings it back.

## Points for the CA panel
- Which alerts matter most to your clients, and should any be sent by email or WhatsApp each morning?
- Should the MSME 45-day alert also show the interest worked out under section 16 (three times the RBI bank rate)?

## Not yet
- Email and WhatsApp delivery, and a morning summary.
- Approvals waiting (PLT-03), e-way bills expiring today, lower deduction certificates about to expire.
