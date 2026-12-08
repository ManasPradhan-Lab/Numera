# STP-03 Templates, copy week, auto-plan and publish (HRMS › Staff Planning)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Weekly shift templates with people needed and usual person; make a week from templates; copy last week (clashing people left open); auto-plan open shifts to free people with the role, fewest hours first; publish drafts and tell staff on WhatsApp or e-mail; push published shifts to the HRMS roster.

## Where it is
- Tables: pln_template (migration 1400_appointments_planning.sql).
- API: GET /api/pln/templates, POST /api/pln/templates, POST /api/pln/templates/generate, POST /api/pln/copy-week, POST /api/pln/auto-plan, POST /api/pln/publish, POST /api/pln/push-roster.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp03).

## Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.
