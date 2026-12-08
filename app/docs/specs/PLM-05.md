# PLM-05 Engineering change orders (PLM › Changes: PLE1 Change Orders)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Change orders of four kinds: BOM change (new revision copied from the released one and edited inside the order), document revision or retirement, lifecycle move, make obsolete; title, reason, priority, owner, due date, effective date, old stock disposition; apply supersedes the old revision, makes the new manufacturing BOM the default, moves open production orders not yet started, updates the standard cost from the rolled-up cost, retires documents and manufacturing BOMs of an obsolete part.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_eco, plm_eco_event (migration 1100_plm.sql).
- API: GET /api/plm/ecos, POST /api/plm/ecos, PUT /api/plm/ecos/:id, POST /api/plm/ecos/:id/apply, POST /api/plm/ecos/:id/cancel.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm04, plm05).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

## Not covered yet
- An approved order is applied by a person on or after its effective date; it is not applied automatically at midnight.
