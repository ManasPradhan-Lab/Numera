# APT-02 Free times that respect HR leave, holidays, shifts and rooms (Sales › Appointments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Free start times per day from staff hours (or the HRMS shift and roster when no own hours), less approved leave, holidays, weekly offs, time off, planned shifts on other work, existing bookings with buffers and resources in use; slot step; notice and booking window; group seats left.

## Where it is
- Tables: apt_booking (migration 1400_appointments_planning.sql).
- API: GET /api/apt/slots, GET /api/apt/calendar.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt02, apt.rules).

## Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.
