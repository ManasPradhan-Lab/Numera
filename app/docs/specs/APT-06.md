# APT-06 Front desk, calendar and reports (Sales › Appointments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Today at the desk (check in, done, no-show, move, cancel with reason), calendar by staff and week or day, bookings list with filters and CSV, new booking at the counter for a customer or walk-in; reports by type, staff and day with no-show rate and value.

## Where it is
- Tables: apt_booking (migration 1400_appointments_planning.sql).
- API: GET /api/apt/dashboard, GET /api/apt/bookings, POST /api/apt/bookings, POST /api/apt/bookings/:id/move, POST /api/apt/bookings/:id/status, GET /api/apt/reports.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt06.desk, apt06.reports).

## Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.
