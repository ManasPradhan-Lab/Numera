# STP-01 Planning roles and staff (HRMS › Staff Planning)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Roles (cashier, technician, driver...) with colours; per person roles, cost per hour and most hours a week (48 under the labour codes).

## Where it is
- Tables: pln_role, pln_member (migration 1400_appointments_planning.sql).
- API: GET /api/pln/lists, POST /api/pln/roles, PUT /api/pln/roles/:id, PUT /api/pln/members/:emp.
- Screen: web/src/screens/staffplan.tsx. Tests: tests/staffplan.test.ts (stp01).

## Built to be sold on its own
All planning code is in server/src/pln/ with its own pln_* tables (module key "staffplan"). It needs only employees; projects, helpdesk, service, rental, appointments, WhatsApp and the HRMS roster link in when they are on.
