# APT-05 Pay while booking, receipt and GST invoice (Sales › Appointments)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo Appointments and Planning, Zoho Bookings, Calendly and Deputy (see "Numera appointments and staff planning benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Online payment through the customer-portal gateway (Razorpay or test), required or optional; signed webhook with amount check and de-duplication; unpaid required bookings let go after 30 minutes; paid amount posted as a receipt on account to the customer ledger; GST invoice from the service item after the visit.

## Where it is
- Tables: apt_webhook, apt_booking (migration 1400_appointments_planning.sql).
- API: POST /api/apt-pub/b/:token/pay, POST /api/apt-pub/gateway/:hook, POST /api/apt/bookings/:id/post-receipt, POST /api/apt/bookings/:id/invoice.
- Screen: web/src/screens/appointments.tsx and booking.tsx. Tests: tests/appointments.test.ts (apt03, apt06.desk).

## Built to be sold on its own
All appointment code is in server/src/apt/ with its own apt_* tables (module key "appointments"). It works with only Sales on; HRMS leave and shifts, WhatsApp, the customer-portal gateway and Staff Planning are used when they are on.
