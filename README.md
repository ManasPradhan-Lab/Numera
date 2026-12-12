# Numera

Keyboard-first accounting, billing, stock, GST compliance and ERP for Indian MSMEs.

- **The real app** is in `app/` (React + Fastify + PostgreSQL). It runs on the Mac at http://localhost:4310.
- **Online demo** (this site, GitHub Pages): https://manaspradhan-lab.github.io/Numera/ (desktop) and `/mobile/` (phone).
  It is the real app's screens with sample books of "Sharma Traders Pvt Ltd". There is no server here: the screens read
  answers recorded from the real app, and changes are not saved. Rebuild it with `npm run pages` in `app/`
  (steps in `app/scripts/pages.mjs`; sample books from `app/pages/seed-demo.mjs`).
- The old browser-only prototype is kept at `prototype/` (`prototype/mobile.html` for the phone).
