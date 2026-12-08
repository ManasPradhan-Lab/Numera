# PLM-06 Change impact (PLM › Changes: PLI1 Change Impact)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Before applying: cost per unit now and after (rolled up through every level from stock rates or unit costs), change per year on a given or last-12-months quantity, parts added, removed and changed, stock and value of removed parts and whether they are used elsewhere, open purchase orders for them, open production orders on the present BOM, assemblies above and drawings to check; warnings.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_bom, plm_eco (migration 1100_plm.sql).
- API: GET /api/plm/ecos/:id/impact.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm05, plm07).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

## Not covered yet
- Labour and overhead come from the last standard cost; routings are not costed here.
