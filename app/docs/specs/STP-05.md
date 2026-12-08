# STP-05 Planning analysis (HRMS › Staff Planning)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Planned hours against capacity (weekly limit less leave) per person, utilisation, plan cost, by work and by role, open shifts left, absent or unmarked attendance for published shifts; CSV.

## Where it is
- Tables: (reads pln_shift, leave, attendance) (migration 1400_appointments_planning.sql).
- API: GET /api/pln/analysis.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp05).

## Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.
