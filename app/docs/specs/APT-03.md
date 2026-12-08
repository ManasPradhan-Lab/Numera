# APT-03 Public booking page and the customer's own link (Sales › Appointments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Booking page #/book/<key> with no sign-in: choose the appointment, the person, a day with free times and a time; questions; mobile or e-mail; spam guard (hidden field, per-mobile and per-minute limits); confirmation link #/my-booking/<token> to see, pay, move or cancel up to the cut-off hours.

## Where it is
- Tables: apt_booking (migration 1400_appointments_planning.sql).
- API: GET /api/apt-pub/p/:key, GET /api/apt-pub/p/:key/days, GET /api/apt-pub/p/:key/slots, POST /api/apt-pub/p/:key/book, GET /api/apt-pub/b/:token, POST /api/apt-pub/b/:token/move, POST /api/apt-pub/b/:token/cancel.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt03).

## Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.
