# APT-04 WhatsApp and e-mail confirmations and reminders (Sales › Appointments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Confirmation, moved and cancelled messages by WhatsApp (shared WhatsApp service, purpose "appointment") and e-mail; reminders at set hours before (default 24 and 2), each sent once and logged; staff told of new and changed bookings; send again from the desk.

## Where it is
- Tables: apt_notice (migration 1400_appointments_planning.sql).
- API: POST /api/apt/bookings/:id/notify.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt04).

## Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.
