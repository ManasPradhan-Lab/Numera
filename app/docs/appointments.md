# Appointments (APT-01..06) and Staff Planning (STP-01..05)

Benchmark: "Numera appointments and staff planning benchmark.xlsx" (scripts/apt-benchmark.py) against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy.

## Appointments (Sales › Appointments, module key `appointments`, app `/app/appointments/`)
- Screens (screen key `apt`): ADB1 today at the desk, ACA1 calendar, ABK1 bookings, ATY1 appointment types, AAV1 staff hours and time off, ARS1 rooms and resources, ARP1 reports, ASE1 booking page and settings.
- Public pages, no sign-in: `#/book/<page key>` (ABP1) and `#/my-booking/<token>` (AMB1). API `/api/apt-pub/*` answers 404 when the page or the module is off.
- Free times (server/src/apt/common.ts `slotsFor`): staff hours (AAV1) or, when a person has none, the HRMS shift and roster; less weekly off, approved leave, holidays, time off, Staff Planning shifts on other work, bookings with buffers, rooms in use. Group types fill seats.
- Messages (server/src/apt/notify.ts): WhatsApp through the shared WhatsApp service (purpose `appointment`, needs an approved template outside the 24-hour window) and e-mail through Email Settings. Reminders each run every 5 minutes (`aptSweep`); each reminder is sent once (apt_notice).
- Payment (server/src/apt/pay.ts): the customer-portal gateway (CPG1). Webhook `/api/apt-pub/gateway/<hook key>` checks signature and amount; a paid booking posts a receipt on account. Unpaid "must pay" bookings are let go after 30 minutes.
- Edits need the sales permission (owner, accountant, sales).

## Staff Planning (HRMS › Staff Planning, module key `staffplan`, app `/app/staffplan/`)
- Screens (screen key `pln`): SPB1 planning board, SPO1 shift requests, SPM1 shift templates, SPY1 my schedule, SPA1 analysis, SPS1 roles and staff.
- Clash rules (server/src/pln/core.ts `conflicts`): overlap and not employed always block; leave, weekly hours and booked appointments block unless "plan anyway"; holiday, weekly off, under 11 hours' rest and role are warnings.
- Employees use `/api/me/schedule` and `/api/me/shift-requests` (allowed for the employee role).
- Publish tells staff on WhatsApp (purpose `shift`) or e-mail; Push to HRMS Roster writes published shifts that have an HRMS shift into the roster.
