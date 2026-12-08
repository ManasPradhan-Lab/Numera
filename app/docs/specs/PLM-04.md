# PLM-04 Change requests (PLM › Changes: PLR1 Change Requests)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Anyone in the company raises a change request on a part (defect or field failure, cost reduction, improvement, customer, supplier, compliance) with priority and the complaint or CAPA it came from; engineering accepts, rejects with a reason or reopens; one click turns it into a change order.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_ecr (migration 1100_plm.sql).
- API: GET /api/plm/ecrs, POST /api/plm/ecrs, POST /api/plm/ecrs/:id/decide, POST /api/plm/ecrs/:id/convert.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm07).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

## Not covered yet
- Suppliers cannot raise requests from the supplier portal yet.
