# Licences and renewals (LIC-01..08)

Top menu **Compliance › Licences and Renewals** (module key `licences`, app link `/app/compliance/` shared with Labour Law, demo sign-in `compliance@numera.ai`).
Sold alone, in bundles or in the full ERP. The Labour Law module (separate thread) adds its own groups to the same Compliance menu.

| Code | Screen | What |
|---|---|---|
| LID1 | Licence Dashboard | Counts by status, needs attention, returns due, compliance score by site, by kind and authority, fees this year |
| LIR1 | Licence Register | Every licence by site: number, authority, validity, owner and back-up, capacity, conditions; files, returns, renewals and history; import from Excel; surrender / cancel |
| LRN1 | Renewals | Due to renew and not started; each renewal with document checklist, applied date and acknowledgement, inspection, fee and late fee, approval with the new validity; post fee to books |
| LIO1 | Conditions and Returns | Returns and conditions under each licence (Form V, Form 4, FSSAI D-1, factory returns, IEC update, EC reports, own); mark done with reference |
| LIS1 | Inspections and Notices | Inspections, notices, directions, show-cause, closure orders; reply due; action; penalty posted to books |
| LIF1 | Licence Fees | Fees, late fees and penalties by licence and site; prepaid fees spread by journal |
| LIT1 | Licence Settings | 35 ready Indian kinds (authority, law, usual validity, lead days, documents, returns) plus own kinds; reminder days, escalation; reminder log |

## Rules
- **Status** on a day: valid, renew now (inside the lead days), expiring (30 days or less), expired; renewal applied; *applied in time*
  (expired but the renewal was filed on or before the expiry: most Indian licensing laws keep it valid until decided); no expiry; application pending; closed.
- **Validity** left blank = valid-from plus the kind's usual months, to the day before (1 Apr + 12 months = 31 Mar).
- **Approval** of a renewal: the old period goes into the history; the new one starts the day after the old expiry unless given.
- **Fees**: a payment voucher (cash or bank) once: fee to *Licence and Registration Fees* (or the ledger chosen in settings), late fee to
  *Penalties and Compounding Fees*. A fee covering several years can go to *Prepaid Licence Fees* (Loans and Advances) and is moved to
  expense by a journal up to any date (LIF1), by days of the validity.
- **Reminders**: owners get an e-mail (company mail server) at each reminder day (default 60, 30, 15, 7, 0) and the kind's lead days;
  after expiry the back-up owner and the escalation person too, every 30 days. Without a mail server it is logged.
- **Compliance Calendar (CAL1)**: renewal start dates, expiries, licence returns and replies due show under area *Licence* (through
  `calendarSources` in `routes/compliance.ts`, only when the module is on). Alerts come from `/api/lic/alerts`.
- **Score** per site: each licence in order counts 1; each return due in the last year 1 on time, half late, 0 missed.

## Code
- `db/migrations/1300_licences.sql` (range 1300-1349), `server/src/lic/` (types.ts ready kinds, core.ts rules, common.ts the only link to
  books/users/mail, licences.ts, renewals.ts, returns.ts, dashboard.ts), `web/src/screens/licences.tsx`.
- Tests: `tests/licences.test.ts` (lic01..08). Benchmark: `scripts/lic-benchmark.py` -> "Numera licence tracker benchmark.xlsx".
