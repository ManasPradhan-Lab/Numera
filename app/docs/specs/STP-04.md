# STP-04 My schedule, open shifts, swaps (HRMS › Staff Planning)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Employee sees published shifts, asks to take an open shift, swap to a colleague or give one up; manager approves or refuses with checks again.

## Where it is
- Tables: pln_request (migration 1400_appointments_planning.sql).
- API: GET /api/me/schedule, POST /api/me/shift-requests, GET /api/pln/requests, POST /api/pln/requests/:id/decide.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp04).

## Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.
