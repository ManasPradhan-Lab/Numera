# APT-01 Appointment types, staff hours and resources (Sales › Appointments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Appointment types with duration, buffers before and after, price with GST rate and SAC, linked service item, pay online (none, optional, required), place (office, online, customer site), group seats, who gives it (customer picks, round-robin, least busy), notice and how far ahead, questions to ask; staff weekly hours per day with breaks, time off; rooms and equipment with how many at once.

## Where it is
- Tables: apt_setting, apt_type, apt_type_staff, apt_type_resource, apt_hours, apt_block, apt_resource (migration 1400_appointments_planning.sql).
- API: GET /api/apt/settings, PUT /api/apt/settings, POST /api/apt/settings/new-link, GET /api/apt/lists, GET /api/apt/types, POST /api/apt/types, PUT /api/apt/types/:id, GET /api/apt/hours, PUT /api/apt/hours/:emp, POST /api/apt/blocks, POST /api/apt/resources.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt01, apt.rules).

## Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.
