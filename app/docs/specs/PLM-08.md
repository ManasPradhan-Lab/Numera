# PLM-08 PLM dashboard, product history and alerts (PLM › Overview: PLD1 PLM Dashboard)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Dashboard of parts by lifecycle, open change orders by stage, waiting for my approval, past due, approved to apply, new change requests, average days to apply, documents checked out and releases this month; full history of a part (revisions, BOMs, documents, requests, orders, where-used); PLM alerts in the app Alerts; module can be switched off without breaking manufacturing.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_part_rev, plm_eco (migration 1100_plm.sql).
- API: GET /api/plm/dashboard, GET /api/plm/alerts, GET /api/plm/parts/:id.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm08).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.
