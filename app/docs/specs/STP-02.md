# STP-02 Planning board with clashes (HRMS › Staff Planning)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Week board of people by day with open shifts; shifts for projects, helpdesk teams, service tickets, rental bookings, appointments or other; night shifts; clashes for overlap, approved leave, holiday, weekly off, appointments booked, weekly hours, 11-hour rest, role and employment dates; hard clashes block unless "plan anyway".

## Where it is
- Tables: pln_shift (migration 1400_appointments_planning.sql).
- API: GET /api/pln/board, POST /api/pln/shifts, PUT /api/pln/shifts/:id, DELETE /api/pln/shifts/:id.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp02, stp.rules).

## Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.
